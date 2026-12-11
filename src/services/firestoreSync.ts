import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Account, AllowedEmail, AppState, Category, CreditCard, Transaction } from '../types';
import { createSeedData } from '../utils/seedData';
import {
  isMasterOwnerEmail,
  isValidEmailFormat,
  MASTER_OWNER_EMAIL,
  normalizeEmail,
  sanitizeAccountForCloud,
  sanitizeAllowedEmailForCloud,
  sanitizeCardForCloud,
  sanitizeCategoryForCloud,
  sanitizeId,
  sanitizeTransactionForCloud,
} from '../utils/validation';

const BATCH_CHUNK_SIZE = 400;

async function commitBatchOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  operationType: OperationType,
  path: string
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((apply) => apply(batch));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, operationType, path);
    }
  }
}

function userPath(uid: string): string {
  return `users/${uid}`;
}

function subcollectionPath(
  uid: string,
  sub: 'accounts' | 'cards' | 'categories' | 'transactions'
): string {
  return `users/${uid}/${sub}`;
}

function mapDocToAccount(data: Record<string, unknown>, docId: string): Account {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    type: String(data.type || 'Conta Corrente'),
    initialBalance: Number(data.initialBalance) || 0,
    pixKey: String(data.pixKey || ''),
    color: String(data.color || '#4f46e5'),
  };
}

function mapDocToCard(data: Record<string, unknown>, docId: string): CreditCard {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    limit: Number(data.limit) || 0,
    closingDay: Number(data.closingDay) || 10,
    dueDay: Number(data.dueDay) || 15,
    color: String(data.color || '#7c3aed'),
  };
}

function mapDocToCategory(data: Record<string, unknown>, docId: string): Category {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    type: data.type === 'income' ? 'income' : 'expense',
    icon: String(data.icon || 'fa-tag'),
    color: String(data.color || '#6366f1'),
  };
}

function mapDocToTransaction(data: Record<string, unknown>, docId: string): Transaction {
  const role =
    data.transferRole === 'origin' || data.transferRole === 'destination'
      ? data.transferRole
      : undefined;

  return {
    id: String(data.id || docId),
    type: data.type === 'income' ? 'income' : 'expense',
    description: String(data.description || ''),
    amount: Number(data.amount) || 0,
    date: String(data.date || ''),
    categoryId: String(data.categoryId || ''),
    targetType: data.targetType === 'card' ? 'card' : 'account',
    targetId: String(data.targetId || ''),
    status: data.status === 'pending' ? 'pending' : 'paid',
    recurrenceTag: data.recurrenceTag ? String(data.recurrenceTag) : null,
    installmentGroupId: data.installmentGroupId ? String(data.installmentGroupId) : undefined,
    isInstallmentParent: !!data.isInstallmentParent,
    isInstallmentChild: !!data.isInstallmentChild,
    isTransfer: !!data.isTransfer,
    transferGroupId: data.transferGroupId ? String(data.transferGroupId) : undefined,
    transferRole: role,
    transferPeerAccountId: data.transferPeerAccountId ? String(data.transferPeerAccountId) : undefined,
    createdByProfileId: data.createdByProfileId ? String(data.createdByProfileId) : '',
    createdByName: data.createdByName ? String(data.createdByName) : '',
  };
}

export async function initializeUserWorkspaceIfNeeded(
  uid: string,
  localFallbackState: AppState | null
): Promise<boolean> {
  const path = userPath(uid);
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    return false;
  }

  const initialState = localFallbackState || createSeedData();

  try {
    await setDoc(userRef, {
      uid,
      isSeedData: !!initialState.isSeedData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await writeFullWorkspaceCollections(uid, initialState, false);
  return !!localFallbackState;
}

async function writeFullWorkspaceCollections(
  uid: string,
  state: AppState,
  includeCategories: boolean
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  // Map old IDs -> sanitized IDs so references remain intact even for imported backups
  const accIdMap = new Map<string, string>();
  const cardIdMap = new Map<string, string>();
  const catIdMap = new Map<string, string>();

  state.accounts.forEach((acc) => {
    const clean = sanitizeAccountForCloud(acc, uid);
    accIdMap.set(acc.id, clean.id);
    const ref = doc(db, 'users', uid, 'accounts', clean.id);
    ops.push((batch) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  state.cards.forEach((card) => {
    const clean = sanitizeCardForCloud(card, uid);
    cardIdMap.set(card.id, clean.id);
    const ref = doc(db, 'users', uid, 'cards', clean.id);
    ops.push((batch) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  if (includeCategories || state.categories.length > 0) {
    state.categories.forEach((cat) => {
      const clean = sanitizeCategoryForCloud(cat, uid);
      catIdMap.set(cat.id, clean.id);
      const ref = doc(db, 'users', uid, 'categories', clean.id);
      ops.push((batch) =>
        batch.set(ref, {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  }

  state.transactions.forEach((tx) => {
    const mappedTargetId =
      tx.targetType === 'card'
        ? cardIdMap.get(tx.targetId) || tx.targetId
        : accIdMap.get(tx.targetId) || tx.targetId;
    const mappedCatId = tx.categoryId ? catIdMap.get(tx.categoryId) || tx.categoryId : '';
    const mappedPeerId = tx.transferPeerAccountId
      ? accIdMap.get(tx.transferPeerAccountId) || tx.transferPeerAccountId
      : '';

    const clean = sanitizeTransactionForCloud(
      {
        ...tx,
        targetId: mappedTargetId,
        categoryId: mappedCatId,
        transferPeerAccountId: mappedPeerId,
      },
      uid
    );
    const ref = doc(db, 'users', uid, 'transactions', clean.id);
    ops.push((batch) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.WRITE, userPath(uid));
  }
}

export interface WorkspaceListeners {
  onWorkspaceFlags: (isSeedData: boolean) => void;
  onAccounts: (accounts: Account[]) => void;
  onCards: (cards: CreditCard[]) => void;
  onCategories: (categories: Category[]) => void;
  onTransactions: (transactions: Transaction[]) => void;
}

export function subscribeUserFinanceData(uid: string, callbacks: WorkspaceListeners): () => void {
  const userRef = doc(db, 'users', uid);
  const accQuery = query(collection(db, 'users', uid, 'accounts'), where('ownerId', '==', uid));
  const cardQuery = query(collection(db, 'users', uid, 'cards'), where('ownerId', '==', uid));
  const catQuery = query(collection(db, 'users', uid, 'categories'), where('ownerId', '==', uid));
  const txQuery = query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid));

  const unsubUser = onSnapshot(
    userRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callbacks.onWorkspaceFlags(!!data.isSeedData);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, userPath(uid));
    }
  );

  const unsubAccounts = onSnapshot(
    accQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToAccount(d.data(), d.id));
      callbacks.onAccounts(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, subcollectionPath(uid, 'accounts'));
    }
  );

  const unsubCards = onSnapshot(
    cardQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToCard(d.data(), d.id));
      callbacks.onCards(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, subcollectionPath(uid, 'cards'));
    }
  );

  const unsubCategories = onSnapshot(
    catQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToCategory(d.data(), d.id));
      callbacks.onCategories(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, subcollectionPath(uid, 'categories'));
    }
  );

  const unsubTransactions = onSnapshot(
    txQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToTransaction(d.data(), d.id));
      callbacks.onTransactions(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, subcollectionPath(uid, 'transactions'));
    }
  );

  return () => {
    unsubUser();
    unsubAccounts();
    unsubCards();
    unsubCategories();
    unsubTransactions();
  };
}

export async function saveAccountToCloud(uid: string, account: Account, isEdit: boolean): Promise<void> {
  const clean = sanitizeAccountForCloud(account, uid);
  const path = `${subcollectionPath(uid, 'accounts')}/${clean.id}`;
  const ref = doc(db, 'users', uid, 'accounts', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        type: clean.type,
        initialBalance: clean.initialBalance,
        pixKey: clean.pixKey,
        color: clean.color,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAccountFromCloud(uid: string, accountId: string): Promise<void> {
  const cleanId = sanitizeId(accountId, 'acc');
  const path = `${subcollectionPath(uid, 'accounts')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(doc(db, 'users', uid, 'accounts', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCardToCloud(uid: string, card: CreditCard, isEdit: boolean): Promise<void> {
  const clean = sanitizeCardForCloud(card, uid);
  const path = `${subcollectionPath(uid, 'cards')}/${clean.id}`;
  const ref = doc(db, 'users', uid, 'cards', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        limit: clean.limit,
        closingDay: clean.closingDay,
        dueDay: clean.dueDay,
        color: clean.color,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCardFromCloud(uid: string, cardId: string): Promise<void> {
  const cleanId = sanitizeId(cardId, 'card');
  const path = `${subcollectionPath(uid, 'cards')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(doc(db, 'users', uid, 'cards', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryToCloud(uid: string, category: Category, isEdit: boolean): Promise<void> {
  const clean = sanitizeCategoryForCloud(category, uid);
  const path = `${subcollectionPath(uid, 'categories')}/${clean.id}`;
  const ref = doc(db, 'users', uid, 'categories', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        type: clean.type,
        icon: clean.icon,
        color: clean.color,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCategoryFromCloud(uid: string, categoryId: string): Promise<void> {
  const cleanId = sanitizeId(categoryId, 'cat');
  const path = `${subcollectionPath(uid, 'categories')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(doc(db, 'users', uid, 'categories', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransactionsInCloud(uid: string, txs: Transaction[]): Promise<void> {
  const path = subcollectionPath(uid, 'transactions');
  const ops = txs.map((tx) => {
    const clean = sanitizeTransactionForCloud(tx, uid);
    const ref = doc(db, 'users', uid, 'transactions', clean.id);
    return (batch: ReturnType<typeof writeBatch>) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.CREATE, path);
  }
}

export async function updateTransactionInCloud(uid: string, tx: Transaction): Promise<void> {
  const clean = sanitizeTransactionForCloud(tx, uid);
  const path = `${subcollectionPath(uid, 'transactions')}/${clean.id}`;
  const ref = doc(db, 'users', uid, 'transactions', clean.id);

  try {
    await updateDoc(ref, {
      type: clean.type,
      description: clean.description,
      amount: clean.amount,
      date: clean.date,
      categoryId: clean.categoryId,
      targetType: clean.targetType,
      targetId: clean.targetId,
      status: clean.status,
      createdByProfileId: clean.createdByProfileId,
      createdByName: clean.createdByName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTransferPairInCloud(uid: string, transferLegs: Transaction[]): Promise<void> {
  const path = subcollectionPath(uid, 'transactions');
  const ops = transferLegs.map((tx) => {
    const clean = sanitizeTransactionForCloud(tx, uid);
    const ref = doc(db, 'users', uid, 'transactions', clean.id);
    return (batch: ReturnType<typeof writeBatch>) =>
      batch.update(ref, {
        description: clean.description,
        amount: clean.amount,
        date: clean.date,
        targetId: clean.targetId,
        transferPeerAccountId: clean.transferPeerAccountId,
        createdByProfileId: clean.createdByProfileId,
        createdByName: clean.createdByName,
        updatedAt: serverTimestamp(),
      });
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.UPDATE, path);
  }
}

export async function patchTransactionStatusInCloud(
  uid: string,
  txId: string,
  patch: {
    status: 'paid' | 'pending';
    targetType?: 'account' | 'card';
    targetId?: string;
    date?: string;
  }
): Promise<void> {
  const cleanId = sanitizeId(txId, 'tx');
  const path = `${subcollectionPath(uid, 'transactions')}/${cleanId}`;
  const ref = doc(db, 'users', uid, 'transactions', cleanId);

  const payload: Record<string, unknown> = {
    status: patch.status,
    updatedAt: serverTimestamp(),
  };
  if (patch.targetType) payload.targetType = patch.targetType;
  if (patch.targetId) payload.targetId = sanitizeId(patch.targetId, 'acc');
  if (patch.date) payload.date = patch.date;

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransactionsInCloud(uid: string, txIds: string[]): Promise<void> {
  const path = subcollectionPath(uid, 'transactions');
  const ops = txIds.map((id) => {
    const cleanId = sanitizeId(id, 'tx');
    const ref = doc(db, 'users', uid, 'transactions', cleanId);
    return (batch: ReturnType<typeof writeBatch>) => batch.delete(ref);
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.DELETE, path);
  }
}

async function deleteAllDocsInSubcollections(
  uid: string,
  subs: Array<'accounts' | 'cards' | 'categories' | 'transactions'>
): Promise<void> {
  const refsToDelete: DocumentReference[] = [];

  for (const sub of subs) {
    const path = subcollectionPath(uid, sub);
    try {
      const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => refsToDelete.push(d.ref));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (refsToDelete.length > 0) {
    const ops = refsToDelete.map((ref) => (batch: ReturnType<typeof writeBatch>) => batch.delete(ref));
    await commitBatchOps(ops, OperationType.DELETE, userPath(uid));
  }
}

export async function clearSeedInCloud(uid: string, defaultAccount: Account): Promise<void> {
  await deleteAllDocsInSubcollections(uid, ['accounts', 'cards', 'transactions']);

  const cleanAcc = sanitizeAccountForCloud(defaultAccount, uid);
  const accPath = `${subcollectionPath(uid, 'accounts')}/${cleanAcc.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'accounts', cleanAcc.id), {
      ...cleanAcc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, accPath);
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      isSeedData: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath(uid));
  }
}

export async function replaceWorkspaceInCloud(
  uid: string,
  nextState: AppState,
  isSeedData: boolean
): Promise<void> {
  await deleteAllDocsInSubcollections(uid, ['accounts', 'cards', 'categories', 'transactions']);
  await writeFullWorkspaceCollections(uid, nextState, true);

  try {
    await updateDoc(doc(db, 'users', uid), {
      isSeedData,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath(uid));
  }
}

export type EmailAccessCheckResult =
  | { allowed: true }
  | { allowed: false; reason: 'unverified' | 'not-listed' | 'disabled' };

export async function checkUserEmailAccess(
  email?: string | null,
  emailVerified?: boolean
): Promise<EmailAccessCheckResult> {
  const normalized = normalizeEmail(email);
  if (!normalized || !emailVerified) {
    return { allowed: false, reason: 'unverified' };
  }
  if (isMasterOwnerEmail(normalized)) {
    return { allowed: true };
  }
  if (!isValidEmailFormat(normalized)) {
    return { allowed: false, reason: 'not-listed' };
  }

  const path = `allowed_emails/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'allowed_emails', normalized));
    if (!snap.exists()) {
      return { allowed: false, reason: 'not-listed' };
    }
    const data = snap.data();
    if (data.active !== true) {
      return { allowed: false, reason: 'disabled' };
    }
    return { allowed: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function mapDocToAllowedEmail(data: Record<string, unknown>, docId: string): AllowedEmail {
  return {
    email: normalizeEmail(data.email || docId),
    label: String(data.label || ''),
    active: data.active === true,
    addedByUid: String(data.addedByUid || ''),
    addedByEmail: normalizeEmail(data.addedByEmail || MASTER_OWNER_EMAIL),
  };
}

export function subscribeAllowedEmails(onChange: (items: AllowedEmail[]) => void): () => void {
  const q = query(
    collection(db, 'allowed_emails'),
    where('addedByEmail', '==', MASTER_OWNER_EMAIL),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToAllowedEmail(d.data(), d.id))
        .sort((a, b) => a.email.localeCompare(b.email));
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'allowed_emails');
    }
  );
}

export async function saveAllowedEmailToCloud(
  uid: string,
  rawEmail: string,
  label: string,
  active: boolean,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizeAllowedEmailForCloud(rawEmail, label, active, uid);
  const path = `allowed_emails/${clean.email}`;
  const ref = doc(db, 'allowed_emails', clean.email);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        label: clean.label,
        active: clean.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAllowedEmailFromCloud(rawEmail: string): Promise<void> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized)) return;
  const path = `allowed_emails/${normalized}`;
  try {
    await deleteDoc(doc(db, 'allowed_emails', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

