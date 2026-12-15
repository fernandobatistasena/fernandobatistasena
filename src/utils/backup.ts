import { Account, AppState, Category, CreditCard, Transaction } from '../types';
import { generateId } from './finance';
import {
  sanitizeColor,
  sanitizeIcon,
  sanitizeId,
  sanitizeISODate,
  sanitizeOptionalId,
  VALIDATION_LIMITS,
} from './validation';

const MAX_ITEMS_PER_COLLECTION = 5000;

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Item inválido em "${label}".`);
  }
  return value as Record<string, unknown>;
}

export function parseAndValidateBackupJson(rawText: string): AppState {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('O arquivo de backup está vazio.');
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo não contém um JSON válido.');
  }

  const parsed = assertRecord(parsedRaw, 'raiz');

  if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.categories) || !Array.isArray(parsed.transactions)) {
    throw new Error('Estrutura de backup inválida: faltam contas, categorias ou transações.');
  }

  const rawCards = parsed.cards === undefined ? [] : parsed.cards;
  if (!Array.isArray(rawCards)) {
    throw new Error('Estrutura de backup inválida: lista de cartões corrompida.');
  }

  if (
    parsed.accounts.length > MAX_ITEMS_PER_COLLECTION ||
    rawCards.length > MAX_ITEMS_PER_COLLECTION ||
    parsed.categories.length > MAX_ITEMS_PER_COLLECTION ||
    parsed.transactions.length > MAX_ITEMS_PER_COLLECTION
  ) {
    throw new Error(`Backup excede o limite de ${MAX_ITEMS_PER_COLLECTION} registros por coleção.`);
  }

  const accIdMap = new Map<string, string>();
  const cardIdMap = new Map<string, string>();
  const catIdMap = new Map<string, string>();

  const accounts: Account[] = parsed.accounts.map((item) => {
    const rec = assertRecord(item, 'accounts');
    const rawId = String(rec.id || '').trim();
    const id = sanitizeId(rawId, 'acc');
    if (rawId) accIdMap.set(rawId, id);
    const bal = Number(rec.initialBalance);
    return {
      id,
      name: (String(rec.name || 'Conta').trim() || 'Conta').slice(0, VALIDATION_LIMITS.ACCOUNT_NAME_MAX),
      type: (String(rec.type || 'Conta Corrente').trim() || 'Conta Corrente').slice(
        0,
        VALIDATION_LIMITS.ACCOUNT_TYPE_MAX
      ),
      initialBalance: Number.isFinite(bal) ? bal : 0,
      pixKey: String(rec.pixKey || '').trim().slice(0, VALIDATION_LIMITS.PIX_KEY_MAX),
      color: sanitizeColor(rec.color, '#4f46e5'),
      archived: !!rec.archived,
    };
  });

  const cards: CreditCard[] = rawCards.map((item) => {
    const rec = assertRecord(item, 'cards');
    const rawId = String(rec.id || '').trim();
    const id = sanitizeId(rawId, 'card');
    if (rawId) cardIdMap.set(rawId, id);
    const limitVal = Number(rec.limit);
    const closingDay = Math.min(31, Math.max(1, Math.round(Number(rec.closingDay) || 10)));
    const dueDay = Math.min(31, Math.max(1, Math.round(Number(rec.dueDay) || 15)));
    return {
      id,
      name: (String(rec.name || 'Cartão').trim() || 'Cartão').slice(0, VALIDATION_LIMITS.CARD_NAME_MAX),
      limit: Number.isFinite(limitVal) && limitVal > 0 ? limitVal : 1000,
      closingDay,
      dueDay,
      color: sanitizeColor(rec.color, '#7c3aed'),
      archived: !!rec.archived,
    };
  });

  const categories: Category[] = parsed.categories.map((item) => {
    const rec = assertRecord(item, 'categories');
    const rawId = String(rec.id || '').trim();
    const id = sanitizeId(rawId, 'cat');
    if (rawId) catIdMap.set(rawId, id);
    return {
      id,
      name: (String(rec.name || 'Geral').trim() || 'Geral').slice(0, VALIDATION_LIMITS.CATEGORY_NAME_MAX),
      type: rec.type === 'income' ? 'income' : 'expense',
      icon: sanitizeIcon(rec.icon, 'tag'),
      color: sanitizeColor(rec.color, '#6366f1'),
      archived: !!rec.archived,
    };
  });

  const transactions: Transaction[] = parsed.transactions.map((item) => {
    const rec = assertRecord(item, 'transactions');
    const amountVal = Number(rec.amount);
    if (!Number.isFinite(amountVal) || amountVal <= 0) {
      throw new Error('Backup contém transação com valor inválido.');
    }

    const targetType = rec.targetType === 'card' ? 'card' : 'account';
    const rawTargetId = String(rec.targetId || '').trim();
    const targetId =
      targetType === 'card'
        ? cardIdMap.get(rawTargetId) || sanitizeId(rawTargetId, 'card')
        : accIdMap.get(rawTargetId) || sanitizeId(rawTargetId, 'acc');

    const rawCatId = String(rec.categoryId || '').trim();
    const categoryId = rawCatId ? catIdMap.get(rawCatId) || sanitizeOptionalId(rawCatId) : '';

    const rawPeerId = String(rec.transferPeerAccountId || '').trim();
    const transferPeerAccountId = rawPeerId ? accIdMap.get(rawPeerId) || sanitizeOptionalId(rawPeerId) : '';

    const transferRole =
      rec.transferRole === 'origin' || rec.transferRole === 'destination' ? rec.transferRole : undefined;

    return {
      id: sanitizeId(rec.id || generateId('tx'), 'tx'),
      type: rec.type === 'income' ? 'income' : 'expense',
      description: (String(rec.description || 'Lançamento').trim() || 'Lançamento').slice(
        0,
        VALIDATION_LIMITS.TX_DESCRIPTION_MAX
      ),
      amount: Math.min(VALIDATION_LIMITS.MAX_AMOUNT, amountVal),
      date: sanitizeISODate(rec.date),
      categoryId,
      targetType,
      targetId,
      status: rec.status === 'pending' ? 'pending' : 'paid',
      recurrenceTag: rec.recurrenceTag
        ? String(rec.recurrenceTag).trim().slice(0, VALIDATION_LIMITS.TX_RECURRENCE_TAG_MAX)
        : null,
      installmentGroupId: sanitizeOptionalId(rec.installmentGroupId) || undefined,
      isInstallmentParent: !!rec.isInstallmentParent,
      isInstallmentChild: !!rec.isInstallmentChild,
      isTransfer: !!rec.isTransfer,
      transferGroupId: sanitizeOptionalId(rec.transferGroupId) || undefined,
      transferRole,
      transferPeerAccountId: transferPeerAccountId || undefined,
      createdByProfileId: sanitizeOptionalId(rec.createdByProfileId) || undefined,
      createdByName: rec.createdByName
        ? String(rec.createdByName).trim().slice(0, VALIDATION_LIMITS.PROFILE_NAME_MAX)
        : undefined,
    };
  });

  return {
    isSeedData: false,
    accounts,
    cards,
    categories,
    transactions,
  };
}
