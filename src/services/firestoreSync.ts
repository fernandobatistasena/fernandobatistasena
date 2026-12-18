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
import { createFirestoreError, db, handleFirestoreError, OperationType } from '../firebase';
import { isBootstrapMasterEmail } from '../config/platform';
import {
  Account,
  AccessDeniedReason,
  AllowedEmail,
  AppState,
  Category,
  CompanyRole,
  CreditCard,
  PlatformAdmin,
  SharedSystem,
  Transaction,
  WorkspaceTarget,
} from '../types';
import { generateId } from '../utils/finance';
import {
  countAccountRelationships,
  countCardRelationships,
  countCategoryRelationships,
} from '../utils/integrity';
import { createCleanWorkspaceData, createSeedData } from '../utils/seedData';
import {
  isMasterOwnerEmail,
  isValidEmailFormat,
  isValidPhone,
  MASTER_OWNER_EMAIL,
  normalizeEmail,
  sanitizeAccountForCloud,
  sanitizeAllowedEmailForCloud,
  sanitizeCardForCloud,
  sanitizeCategoryForCloud,
  sanitizeId,
  sanitizePhone,
  sanitizePlatformAdminForCloud,
  sanitizeSharedSystemForCloud,
  sanitizeTransactionForCloud,
  VALIDATION_LIMITS,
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

function workspacePath(target: WorkspaceTarget): string {
  return `${target.collection}/${target.id}`;
}

function subcollectionPath(
  target: WorkspaceTarget,
  sub: 'accounts' | 'cards' | 'categories' | 'transactions'
): string {
  return `${target.collection}/${target.id}/${sub}`;
}

function workspaceDocRef(target: WorkspaceTarget) {
  return doc(db, target.collection, target.id);
}

function workspaceSubCollection(
  target: WorkspaceTarget,
  sub: 'accounts' | 'cards' | 'categories' | 'transactions'
) {
  return collection(db, target.collection, target.id, sub);
}

function workspaceSubDoc(
  target: WorkspaceTarget,
  sub: 'accounts' | 'cards' | 'categories' | 'transactions',
  docId: string
) {
  return doc(db, target.collection, target.id, sub, docId);
}

function mapDocToAccount(data: Record<string, unknown>, docId: string): Account {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    type: String(data.type || 'Conta Corrente'),
    initialBalance: Number(data.initialBalance) || 0,
    pixKey: String(data.pixKey || ''),
    color: String(data.color || '#4f46e5'),
    archived: !!data.archived,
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
    archived: !!data.archived,
  };
}

function mapDocToCategory(data: Record<string, unknown>, docId: string): Category {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    type: data.type === 'income' ? 'income' : 'expense',
    icon: String(data.icon || 'tag'),
    color: String(data.color || '#6366f1'),
    archived: !!data.archived,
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

export async function initializePersonalWorkspaceIfNeeded(
  uid: string,
  localFallbackState: AppState | null
): Promise<boolean> {
  const target: WorkspaceTarget = { collection: 'users', id: uid };
  const path = workspacePath(target);
  const userRef = workspaceDocRef(target);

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

  await writeFullWorkspaceCollections(target, initialState, false);
  return !!localFallbackState;
}

export async function ensureCompanyStarterDataIfEmpty(target: WorkspaceTarget): Promise<boolean> {
  if (target.collection !== 'systems' || !target.id) return false;

  try {
    const [accSnap, cardSnap, catSnap, txSnap] = await Promise.all([
      getDocs(query(workspaceSubCollection(target, 'accounts'), where('ownerId', '==', target.id), limit(1))),
      getDocs(query(workspaceSubCollection(target, 'cards'), where('ownerId', '==', target.id), limit(1))),
      getDocs(query(workspaceSubCollection(target, 'categories'), where('ownerId', '==', target.id), limit(1))),
      getDocs(query(workspaceSubCollection(target, 'transactions'), where('ownerId', '==', target.id), limit(1))),
    ]);

    if (!accSnap.empty || !cardSnap.empty || !catSnap.empty || !txSnap.empty) {
      return false;
    }

    const starterState = createCleanWorkspaceData();
    await writeFullWorkspaceCollections(target, starterState, true);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, workspacePath(target));
  }
}

async function writeFullWorkspaceCollections(
  target: WorkspaceTarget,
  state: AppState,
  includeCategories: boolean
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  const accIdMap = new Map<string, string>();
  const cardIdMap = new Map<string, string>();
  const catIdMap = new Map<string, string>();

  state.accounts.forEach((acc) => {
    const clean = sanitizeAccountForCloud(acc, target.id);
    accIdMap.set(acc.id, clean.id);
    const ref = workspaceSubDoc(target, 'accounts', clean.id);
    ops.push((batch) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  state.cards.forEach((card) => {
    const clean = sanitizeCardForCloud(card, target.id);
    cardIdMap.set(card.id, clean.id);
    const ref = workspaceSubDoc(target, 'cards', clean.id);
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
      const clean = sanitizeCategoryForCloud(cat, target.id);
      catIdMap.set(cat.id, clean.id);
      const ref = workspaceSubDoc(target, 'categories', clean.id);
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
      target.id
    );
    const ref = workspaceSubDoc(target, 'transactions', clean.id);
    ops.push((batch) =>
      batch.set(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.WRITE, workspacePath(target));
  }
}

export interface WorkspaceListeners {
  onWorkspaceFlags: (isSeedData: boolean) => void;
  onAccounts: (accounts: Account[]) => void;
  onCards: (cards: CreditCard[]) => void;
  onCategories: (categories: Category[]) => void;
  onTransactions: (transactions: Transaction[]) => void;
  onError?: (error: Error) => void;
}

export function subscribeWorkspaceFinanceData(
  target: WorkspaceTarget,
  callbacks: WorkspaceListeners
): () => void {
  const rootRef = workspaceDocRef(target);
  const accQuery = query(workspaceSubCollection(target, 'accounts'), where('ownerId', '==', target.id));
  const cardQuery = query(workspaceSubCollection(target, 'cards'), where('ownerId', '==', target.id));
  const catQuery = query(workspaceSubCollection(target, 'categories'), where('ownerId', '==', target.id));
  const txQuery = query(workspaceSubCollection(target, 'transactions'), where('ownerId', '==', target.id));

  const forwardSnapshotError = (error: unknown, op: OperationType, path: string) => {
    const wrapped = createFirestoreError(error, op, path);
    if (callbacks.onError) {
      callbacks.onError(wrapped);
    } else {
      throw wrapped;
    }
  };

  const unsubRoot = onSnapshot(
    rootRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callbacks.onWorkspaceFlags(!!data.isSeedData);
      } else {
        callbacks.onWorkspaceFlags(false);
      }
    },
    (error) => {
      forwardSnapshotError(error, OperationType.GET, workspacePath(target));
    }
  );

  const unsubAccounts = onSnapshot(
    accQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToAccount(d.data(), d.id));
      callbacks.onAccounts(items);
    },
    (error) => {
      forwardSnapshotError(error, OperationType.LIST, subcollectionPath(target, 'accounts'));
    }
  );

  const unsubCards = onSnapshot(
    cardQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToCard(d.data(), d.id));
      callbacks.onCards(items);
    },
    (error) => {
      forwardSnapshotError(error, OperationType.LIST, subcollectionPath(target, 'cards'));
    }
  );

  const unsubCategories = onSnapshot(
    catQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToCategory(d.data(), d.id));
      callbacks.onCategories(items);
    },
    (error) => {
      forwardSnapshotError(error, OperationType.LIST, subcollectionPath(target, 'categories'));
    }
  );

  const unsubTransactions = onSnapshot(
    txQuery,
    (snap) => {
      const items = snap.docs.map((d) => mapDocToTransaction(d.data(), d.id));
      callbacks.onTransactions(items);
    },
    (error) => {
      forwardSnapshotError(error, OperationType.LIST, subcollectionPath(target, 'transactions'));
    }
  );

  return () => {
    unsubRoot();
    unsubAccounts();
    unsubCards();
    unsubCategories();
    unsubTransactions();
  };
}

export async function saveAccountToCloud(
  target: WorkspaceTarget,
  account: Account,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizeAccountForCloud(account, target.id);
  const path = `${subcollectionPath(target, 'accounts')}/${clean.id}`;
  const ref = workspaceSubDoc(target, 'accounts', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        type: clean.type,
        initialBalance: clean.initialBalance,
        pixKey: clean.pixKey,
        color: clean.color,
        archived: clean.archived,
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

export async function setAccountArchivedInCloud(
  target: WorkspaceTarget,
  accountId: string,
  archived: boolean
): Promise<void> {
  const cleanId = sanitizeId(accountId, 'acc');
  const path = `${subcollectionPath(target, 'accounts')}/${cleanId}`;
  try {
    await updateDoc(workspaceSubDoc(target, 'accounts', cleanId), {
      archived: !!archived,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchWorkspaceTransactionsForIntegrityCheck(target: WorkspaceTarget): Promise<Transaction[]> {
  const path = subcollectionPath(target, 'transactions');
  try {
    const snap = await getDocs(query(workspaceSubCollection(target, 'transactions'), where('ownerId', '==', target.id)));
    return snap.docs.map((d) => mapDocToTransaction(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAccountFromCloud(target: WorkspaceTarget, accountId: string): Promise<void> {
  const cleanId = sanitizeId(accountId, 'acc');
  const existingTxs = await fetchWorkspaceTransactionsForIntegrityCheck(target);
  const linkedCount = countAccountRelationships(cleanId, existingTxs);
  if (linkedCount > 0) {
    throw new Error(
      `Exclusão bloqueada: esta conta possui ${linkedCount} lançamento(s) vinculado(s) no banco de dados.`
    );
  }

  const path = `${subcollectionPath(target, 'accounts')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(workspaceSubDoc(target, 'accounts', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCardToCloud(
  target: WorkspaceTarget,
  card: CreditCard,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizeCardForCloud(card, target.id);
  const path = `${subcollectionPath(target, 'cards')}/${clean.id}`;
  const ref = workspaceSubDoc(target, 'cards', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        limit: clean.limit,
        closingDay: clean.closingDay,
        dueDay: clean.dueDay,
        color: clean.color,
        archived: clean.archived,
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

export async function setCardArchivedInCloud(
  target: WorkspaceTarget,
  cardId: string,
  archived: boolean
): Promise<void> {
  const cleanId = sanitizeId(cardId, 'card');
  const path = `${subcollectionPath(target, 'cards')}/${cleanId}`;
  try {
    await updateDoc(workspaceSubDoc(target, 'cards', cleanId), {
      archived: !!archived,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCardFromCloud(target: WorkspaceTarget, cardId: string): Promise<void> {
  const cleanId = sanitizeId(cardId, 'card');
  const existingTxs = await fetchWorkspaceTransactionsForIntegrityCheck(target);
  const linkedCount = countCardRelationships(cleanId, existingTxs);
  if (linkedCount > 0) {
    throw new Error(
      `Exclusão bloqueada: este cartão possui ${linkedCount} lançamento(s) vinculado(s) no banco de dados.`
    );
  }

  const path = `${subcollectionPath(target, 'cards')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(workspaceSubDoc(target, 'cards', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryToCloud(
  target: WorkspaceTarget,
  category: Category,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizeCategoryForCloud(category, target.id);
  const path = `${subcollectionPath(target, 'categories')}/${clean.id}`;
  const ref = workspaceSubDoc(target, 'categories', clean.id);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        name: clean.name,
        type: clean.type,
        icon: clean.icon,
        color: clean.color,
        archived: clean.archived,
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

export async function setCategoryArchivedInCloud(
  target: WorkspaceTarget,
  categoryId: string,
  archived: boolean
): Promise<void> {
  const cleanId = sanitizeId(categoryId, 'cat');
  const path = `${subcollectionPath(target, 'categories')}/${cleanId}`;
  try {
    await updateDoc(workspaceSubDoc(target, 'categories', cleanId), {
      archived: !!archived,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryFromCloud(target: WorkspaceTarget, categoryId: string): Promise<void> {
  const cleanId = sanitizeId(categoryId, 'cat');
  const existingTxs = await fetchWorkspaceTransactionsForIntegrityCheck(target);
  const linkedCount = countCategoryRelationships(cleanId, existingTxs);
  if (linkedCount > 0) {
    throw new Error(
      `Exclusão bloqueada: esta categoria possui ${linkedCount} lançamento(s) vinculado(s) no banco de dados.`
    );
  }

  const path = `${subcollectionPath(target, 'categories')}/${cleanId}`;
  try {
    await commitBatchOps([(b) => b.delete(workspaceSubDoc(target, 'categories', cleanId))], OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransactionsInCloud(target: WorkspaceTarget, txs: Transaction[]): Promise<void> {
  const path = subcollectionPath(target, 'transactions');
  const ops = txs.map((tx) => {
    const clean = sanitizeTransactionForCloud(tx, target.id);
    const ref = workspaceSubDoc(target, 'transactions', clean.id);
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

export async function updateTransactionInCloud(target: WorkspaceTarget, tx: Transaction): Promise<void> {
  const clean = sanitizeTransactionForCloud(tx, target.id);
  const path = `${subcollectionPath(target, 'transactions')}/${clean.id}`;
  const ref = workspaceSubDoc(target, 'transactions', clean.id);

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

export async function updateTransferPairInCloud(
  target: WorkspaceTarget,
  transferLegs: Transaction[]
): Promise<void> {
  const path = subcollectionPath(target, 'transactions');
  const ops = transferLegs.map((tx) => {
    const clean = sanitizeTransactionForCloud(tx, target.id);
    const ref = workspaceSubDoc(target, 'transactions', clean.id);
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
  target: WorkspaceTarget,
  txId: string,
  patch: {
    status: 'paid' | 'pending';
    targetType?: 'account' | 'card';
    targetId?: string;
    date?: string;
  }
): Promise<void> {
  const cleanId = sanitizeId(txId, 'tx');
  const path = `${subcollectionPath(target, 'transactions')}/${cleanId}`;
  const ref = workspaceSubDoc(target, 'transactions', cleanId);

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

export async function deleteTransactionsInCloud(target: WorkspaceTarget, txIds: string[]): Promise<void> {
  const path = subcollectionPath(target, 'transactions');
  const ops = txIds.map((id) => {
    const cleanId = sanitizeId(id, 'tx');
    const ref = workspaceSubDoc(target, 'transactions', cleanId);
    return (batch: ReturnType<typeof writeBatch>) => batch.delete(ref);
  });

  if (ops.length > 0) {
    await commitBatchOps(ops, OperationType.DELETE, path);
  }
}

async function deleteAllDocsInSubcollections(
  target: WorkspaceTarget,
  subs: Array<'accounts' | 'cards' | 'categories' | 'transactions'>
): Promise<void> {
  const refsToDelete: DocumentReference[] = [];

  for (const sub of subs) {
    const path = subcollectionPath(target, sub);
    try {
      const q = query(workspaceSubCollection(target, sub), where('ownerId', '==', target.id));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => refsToDelete.push(d.ref));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (refsToDelete.length > 0) {
    const ops = refsToDelete.map((ref) => (batch: ReturnType<typeof writeBatch>) => batch.delete(ref));
    await commitBatchOps(ops, OperationType.DELETE, workspacePath(target));
  }
}

export async function clearSeedInCloud(target: WorkspaceTarget, defaultAccount: Account): Promise<void> {
  await deleteAllDocsInSubcollections(target, ['accounts', 'cards', 'transactions']);

  const cleanAcc = sanitizeAccountForCloud(defaultAccount, target.id);
  const accPath = `${subcollectionPath(target, 'accounts')}/${cleanAcc.id}`;
  try {
    await setDoc(workspaceSubDoc(target, 'accounts', cleanAcc.id), {
      ...cleanAcc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, accPath);
  }

  try {
    await updateDoc(workspaceDocRef(target), {
      isSeedData: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, workspacePath(target));
  }
}

export async function replaceWorkspaceInCloud(
  target: WorkspaceTarget,
  nextState: AppState,
  isSeedData: boolean
): Promise<void> {
  await deleteAllDocsInSubcollections(target, ['accounts', 'cards', 'categories', 'transactions']);
  await writeFullWorkspaceCollections(target, nextState, true);

  try {
    await updateDoc(workspaceDocRef(target), {
      isSeedData,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, workspacePath(target));
  }
}

// ======================================================
// Platform Admins & Access Control (Allowed Emails)
// ======================================================

function mapDocToPlatformAdmin(data: Record<string, unknown>, docId: string): PlatformAdmin {
  return {
    email: normalizeEmail(data.email || docId),
    label: String(data.label || ''),
    active: data.active === true,
    addedByUid: String(data.addedByUid || ''),
    addedByEmail: normalizeEmail(data.addedByEmail || MASTER_OWNER_EMAIL),
  };
}

export async function ensureBootstrapPlatformAdminInCloud(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!isBootstrapMasterEmail(normalized)) return;

  const path = `platform_admins/${normalized}`;
  const ref = doc(db, 'platform_admins', normalized);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    const clean = sanitizePlatformAdminForCloud(
      normalized,
      String(displayName || 'Proprietário Master').trim() || 'Proprietário Master',
      true,
      uid,
      normalized
    );
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribePlatformAdmins(
  onChange: (items: PlatformAdmin[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, 'platform_admins'), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToPlatformAdmin(d.data(), d.id))
        .sort((a, b) => a.email.localeCompare(b.email));
      onChange(items);
    },
    (error) => {
      const wrapped = createFirestoreError(error, OperationType.LIST, 'platform_admins');
      if (onError) onError(wrapped);
      else throw wrapped;
    }
  );
}

export async function savePlatformAdminToCloud(
  uid: string,
  actorEmail: string,
  rawEmail: string,
  label: string,
  active: boolean,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizePlatformAdminForCloud(rawEmail, label, active, uid, actorEmail);
  const path = `platform_admins/${clean.email}`;
  const ref = doc(db, 'platform_admins', clean.email);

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

export async function deletePlatformAdminFromCloud(rawEmail: string): Promise<void> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized) || isBootstrapMasterEmail(normalized)) return;
  const path = `platform_admins/${normalized}`;
  try {
    await deleteDoc(doc(db, 'platform_admins', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type EmailAccessCheckResult =
  | {
      allowed: true;
      isNewSelfOnboard: boolean;
      systemId: string;
      role: 'master' | CompanyRole;
      systemName: string | null;
      label: string;
      phone: string;
      onboardingCompleted: boolean;
    }
  | { allowed: false; reason: AccessDeniedReason };

export async function checkUserEmailAccess(
  email?: string | null,
  emailVerified?: boolean
): Promise<EmailAccessCheckResult> {
  const normalized = normalizeEmail(email);
  if (!normalized || !emailVerified) {
    return { allowed: false, reason: 'unverified' };
  }
  if (isMasterOwnerEmail(normalized)) {
    return {
      allowed: true,
      isNewSelfOnboard: false,
      systemId: '',
      role: 'master',
      systemName: null,
      label: '',
      phone: '',
      onboardingCompleted: true,
    };
  }
  if (!isValidEmailFormat(normalized)) {
    return { allowed: false, reason: 'not-listed' };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'platform_admins', normalized));
    if (adminSnap.exists() && adminSnap.data().active === true) {
      return {
        allowed: true,
        isNewSelfOnboard: false,
        systemId: '',
        role: 'master',
        systemName: null,
        label: String(adminSnap.data().label || ''),
        phone: '',
        onboardingCompleted: true,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `platform_admins/${normalized}`);
  }

  const path = `allowed_emails/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'allowed_emails', normalized));
    if (!snap.exists()) {
      return {
        allowed: true,
        isNewSelfOnboard: true,
        systemId: '',
        role: 'admin',
        systemName: null,
        label: '',
        phone: '',
        onboardingCompleted: false,
      };
    }
    const data = snap.data();
    if (data.active !== true) {
      return { allowed: false, reason: 'disabled' };
    }
    const systemId = data.systemId ? String(data.systemId) : '';
    const role: CompanyRole = data.role === 'admin' ? 'admin' : 'member';
    let systemName: string | null = null;

    if (systemId) {
      const sysSnap = await getDoc(doc(db, 'systems', systemId));
      if (!sysSnap.exists() || sysSnap.data().active === false) {
        return { allowed: false, reason: 'system-disabled' };
      }
      systemName = sysSnap.data().name ? String(sysSnap.data().name) : null;
    }

    return {
      allowed: true,
      isNewSelfOnboard: false,
      systemId,
      role,
      systemName,
      label: String(data.label || ''),
      phone: String(data.phone || ''),
      onboardingCompleted: data.onboardingCompleted === true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function mapDocToAllowedEmail(data: Record<string, unknown>, docId: string): AllowedEmail {
  return {
    email: normalizeEmail(data.email || docId),
    label: String(data.label || ''),
    systemId: data.systemId ? String(data.systemId) : '',
    role: data.role === 'admin' ? 'admin' : 'member',
    active: data.active === true,
    phone: String(data.phone || ''),
    onboardingCompleted: data.onboardingCompleted === true,
    addedByUid: String(data.addedByUid || ''),
    addedByEmail: normalizeEmail(data.addedByEmail || MASTER_OWNER_EMAIL),
  };
}

function mapDocToSharedSystem(data: Record<string, unknown>, docId: string): SharedSystem {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    active: data.active !== false,
    isSeedData: !!data.isSeedData,
    createdByUid: String(data.createdByUid || ''),
    createdByEmail: normalizeEmail(data.createdByEmail || MASTER_OWNER_EMAIL),
  };
}

export function subscribeAllowedEmails(
  onChange: (items: AllowedEmail[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, 'allowed_emails'), limit(300));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToAllowedEmail(d.data(), d.id))
        .filter((item) => !isMasterOwnerEmail(item.email))
        .sort((a, b) => a.email.localeCompare(b.email));
      onChange(items);
    },
    (error) => {
      const wrapped = createFirestoreError(error, OperationType.LIST, 'allowed_emails');
      if (onError) onError(wrapped);
      else throw wrapped;
    }
  );
}

export function subscribeCompanyAllowedEmails(
  systemId: string,
  onChange: (items: AllowedEmail[]) => void,
  onError?: (error: Error) => void
): () => void {
  const cleanId = sanitizeId(systemId, 'sys');
  const q = query(collection(db, 'allowed_emails'), where('systemId', '==', cleanId), limit(200));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToAllowedEmail(d.data(), d.id))
        .filter((item) => !isMasterOwnerEmail(item.email))
        .sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return a.email.localeCompare(b.email);
        });
      onChange(items);
    },
    (error) => {
      const wrapped = createFirestoreError(error, OperationType.LIST, 'allowed_emails');
      if (onError) onError(wrapped);
      else throw wrapped;
    }
  );
}

export async function saveAllowedEmailToCloud(
  uid: string,
  actorEmail: string,
  rawEmail: string,
  label: string,
  systemId: string,
  role: CompanyRole,
  active: boolean,
  isEdit: boolean
): Promise<void> {
  const clean = sanitizeAllowedEmailForCloud(rawEmail, label, systemId, role, active, uid, actorEmail);
  const path = `allowed_emails/${clean.email}`;
  const ref = doc(db, 'allowed_emails', clean.email);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        label: clean.label,
        systemId: clean.systemId,
        role: clean.role,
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

export async function updateCompanyMemberInCloud(
  rawEmail: string,
  label: string,
  active: boolean
): Promise<void> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized)) {
    throw new Error('Informe um e-mail Gmail válido.');
  }
  const path = `allowed_emails/${normalized}`;
  try {
    await updateDoc(doc(db, 'allowed_emails', normalized), {
      label: String(label || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_LABEL_MAX),
      active: !!active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeUserOnboardingInCloud(
  rawEmail: string,
  rawName: string,
  rawPhone: string
): Promise<{ label: string; phone: string }> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized)) {
    throw new Error('Conta Gmail inválida.');
  }
  const cleanName = String(rawName || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_LABEL_MAX);
  if (!cleanName) {
    throw new Error('Informe seu nome para continuar.');
  }
  const cleanPhone = sanitizePhone(rawPhone);
  if (!isValidPhone(cleanPhone)) {
    throw new Error('Informe um número de celular válido com DDD.');
  }

  const path = `allowed_emails/${normalized}`;
  try {
    await updateDoc(doc(db, 'allowed_emails', normalized), {
      label: cleanName,
      phone: cleanPhone,
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });
    return { label: cleanName, phone: cleanPhone };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function selfRegisterAdminWithWorkspaceInCloud(
  uid: string,
  rawEmail: string,
  rawName: string,
  rawPhone: string
): Promise<{ systemId: string; systemName: string; label: string; phone: string }> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized) || isMasterOwnerEmail(normalized)) {
    throw new Error('Conta Gmail inválida para onboarding.');
  }
  const cleanName = String(rawName || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_LABEL_MAX);
  if (!cleanName) {
    throw new Error('Informe seu nome para continuar.');
  }
  const cleanPhone = sanitizePhone(rawPhone);
  if (!isValidPhone(cleanPhone)) {
    throw new Error('Informe um número de celular válido com DDD.');
  }

  const systemId = generateId('sys');
  const workspaceName = `Empresa - ${cleanName}`.slice(0, VALIDATION_LIMITS.SYSTEM_NAME_MAX);
  const cleanSystem = sanitizeSharedSystemForCloud(
    systemId,
    workspaceName,
    true,
    false,
    uid,
    normalized
  );

  const batch = writeBatch(db);
  batch.set(doc(db, 'systems', cleanSystem.id), {
    ...cleanSystem,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'allowed_emails', normalized), {
    email: normalized,
    label: cleanName,
    systemId: cleanSystem.id,
    role: 'admin',
    active: true,
    phone: cleanPhone,
    onboardingCompleted: true,
    addedByUid: cleanSystem.createdByUid,
    addedByEmail: normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `systems/${cleanSystem.id}`);
  }

  const starterState = createCleanWorkspaceData();
  await writeFullWorkspaceCollections({ collection: 'systems', id: cleanSystem.id }, starterState, true);

  return {
    systemId: cleanSystem.id,
    systemName: cleanSystem.name,
    label: cleanName,
    phone: cleanPhone,
  };
}

export async function deleteAllowedEmailFromCloud(rawEmail: string): Promise<void> {
  const normalized = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(normalized)) return;
  const path = `allowed_emails/${normalized}`;
  const ref = doc(db, 'allowed_emails', normalized);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const systemId = data.systemId ? String(data.systemId) : '';
      const role = data.role === 'admin' ? 'admin' : 'member';
      const onboardingCompleted = data.onboardingCompleted === true;
      if (systemId && (role === 'admin' || onboardingCompleted)) {
        throw new Error(
          'Exclusão bloqueada: este usuário possui vínculo ativo com uma empresa. Use "Bloquear" ou desvincule primeiro.'
        );
      }
    }
    await deleteDoc(ref);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Exclusão bloqueada:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSharedSystems(
  onChange: (items: SharedSystem[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, 'systems'), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToSharedSystem(d.data(), d.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      onChange(items);
    },
    (error) => {
      const wrapped = createFirestoreError(error, OperationType.LIST, 'systems');
      if (onError) onError(wrapped);
      else throw wrapped;
    }
  );
}

export async function getSharedSystemById(systemId: string): Promise<SharedSystem | null> {
  const cleanId = sanitizeId(systemId, 'sys');
  const path = `systems/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'systems', cleanId));
    if (!snap.exists()) return null;
    return mapDocToSharedSystem(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createSharedSystemInCloud(uid: string, name: string): Promise<SharedSystem> {
  const systemId = generateId('sys');
  const clean = sanitizeSharedSystemForCloud(systemId, name, true, false, uid);
  const path = `systems/${clean.id}`;
  const ref = doc(db, 'systems', clean.id);

  try {
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const starterState = createCleanWorkspaceData();
  await writeFullWorkspaceCollections({ collection: 'systems', id: clean.id }, starterState, true);

  return {
    id: clean.id,
    name: clean.name,
    active: clean.active,
    isSeedData: clean.isSeedData,
    createdByUid: clean.createdByUid,
    createdByEmail: clean.createdByEmail,
  };
}

export async function renameSharedSystemInCloud(systemId: string, name: string): Promise<void> {
  const cleanId = sanitizeId(systemId, 'sys');
  const cleanName = String(name || '').trim().slice(0, 80);
  if (!cleanName) throw new Error('Informe um nome para a empresa.');
  const path = `systems/${cleanId}`;
  try {
    await updateDoc(doc(db, 'systems', cleanId), {
      name: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSharedSystemActiveInCloud(systemId: string, active: boolean): Promise<void> {
  const cleanId = sanitizeId(systemId, 'sys');
  const path = `systems/${cleanId}`;
  try {
    await updateDoc(doc(db, 'systems', cleanId), {
      active: !!active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getSharedSystemMovementCountInCloud(systemId: string): Promise<number> {
  const cleanId = sanitizeId(systemId, 'sys');
  const target: WorkspaceTarget = { collection: 'systems', id: cleanId };
  try {
    const [txSnap, cardSnap] = await Promise.all([
      getDocs(query(workspaceSubCollection(target, 'transactions'), where('ownerId', '==', cleanId), limit(1))),
      getDocs(query(workspaceSubCollection(target, 'cards'), where('ownerId', '==', cleanId), limit(1))),
    ]);
    return txSnap.size + cardSnap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, workspacePath(target));
  }
}

export async function deleteSharedSystemInCloud(
  systemId: string,
  _linkedEmails: AllowedEmail[]
): Promise<void> {
  const cleanId = sanitizeId(systemId, 'sys');
  const target: WorkspaceTarget = { collection: 'systems', id: cleanId };

  const [emailSnap, movementCount] = await Promise.all([
    getDocs(query(collection(db, 'allowed_emails'), where('systemId', '==', cleanId), limit(1))),
    getSharedSystemMovementCountInCloud(cleanId),
  ]);

  if (!emailSnap.empty || movementCount > 0) {
    throw new Error(
      'Exclusão bloqueada: esta empresa possui usuários ou movimentações vinculadas. Use "Suspender" para bloquear o acesso.'
    );
  }

  await deleteAllDocsInSubcollections(target, ['accounts', 'cards', 'categories', 'transactions']);

  const path = workspacePath(target);
  try {
    await deleteDoc(workspaceDocRef(target));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
