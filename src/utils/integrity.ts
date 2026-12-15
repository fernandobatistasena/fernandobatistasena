import { Account, AllowedEmail, Category, CreditCard, SharedSystem, Transaction } from '../types';

export interface IntegrityCheckResult {
  allowed: boolean;
  linkedCount: number;
  reason: string;
}

export function countAccountRelationships(accountId: string, transactions: Transaction[]): number {
  if (!accountId) return 0;
  let count = 0;
  for (const tx of transactions) {
    if ((tx.targetType === 'account' && tx.targetId === accountId) || (tx.isTransfer && tx.transferPeerAccountId === accountId)) {
      count += 1;
    }
  }
  return count;
}

export function checkAccountDeletionIntegrity(
  account: Account | undefined,
  transactions: Transaction[]
): IntegrityCheckResult {
  if (!account) {
    return { allowed: false, linkedCount: 0, reason: 'Conta bancária não encontrada.' };
  }
  const linkedCount = countAccountRelationships(account.id, transactions);
  if (linkedCount > 0) {
    return {
      allowed: false,
      linkedCount,
      reason: `A conta "${account.name}" possui ${linkedCount} lançamento(s) vinculado(s) e não pode ser apagada.`,
    };
  }
  return { allowed: true, linkedCount: 0, reason: '' };
}

export function countCardRelationships(cardId: string, transactions: Transaction[]): number {
  if (!cardId) return 0;
  let count = 0;
  for (const tx of transactions) {
    if (tx.targetType === 'card' && tx.targetId === cardId) {
      count += 1;
    }
  }
  return count;
}

export function checkCardDeletionIntegrity(
  card: CreditCard | undefined,
  transactions: Transaction[]
): IntegrityCheckResult {
  if (!card) {
    return { allowed: false, linkedCount: 0, reason: 'Cartão de crédito não encontrado.' };
  }
  const linkedCount = countCardRelationships(card.id, transactions);
  if (linkedCount > 0) {
    return {
      allowed: false,
      linkedCount,
      reason: `O cartão "${card.name}" possui ${linkedCount} lançamento(s) vinculado(s) e não pode ser apagado.`,
    };
  }
  return { allowed: true, linkedCount: 0, reason: '' };
}

export function countCategoryRelationships(categoryId: string, transactions: Transaction[]): number {
  if (!categoryId) return 0;
  let count = 0;
  for (const tx of transactions) {
    if (tx.categoryId === categoryId) {
      count += 1;
    }
  }
  return count;
}

export function checkCategoryDeletionIntegrity(
  category: Category | undefined,
  transactions: Transaction[]
): IntegrityCheckResult {
  if (!category) {
    return { allowed: false, linkedCount: 0, reason: 'Categoria não encontrada.' };
  }
  const linkedCount = countCategoryRelationships(category.id, transactions);
  if (linkedCount > 0) {
    return {
      allowed: false,
      linkedCount,
      reason: `A categoria "${category.name}" possui ${linkedCount} lançamento(s) vinculado(s) e não pode ser apagada.`,
    };
  }
  return { allowed: true, linkedCount: 0, reason: '' };
}

export function checkSystemDeletionIntegrity(
  system: SharedSystem | undefined,
  allowedEmails: AllowedEmail[],
  cloudMovementCount = 0
): IntegrityCheckResult {
  if (!system) {
    return { allowed: false, linkedCount: 0, reason: 'Empresa não encontrada.' };
  }
  const linkedUsers = allowedEmails.filter((entry) => entry.systemId === system.id).length;
  const linkedCount = linkedUsers + Math.max(0, cloudMovementCount);

  if (linkedUsers > 0) {
    return {
      allowed: false,
      linkedCount,
      reason: `A empresa "${system.name}" possui ${linkedUsers} usuário(s) vinculado(s) e não pode ser apagada. Use "Suspender" para bloquear o acesso.`,
    };
  }
  if (cloudMovementCount > 0) {
    return {
      allowed: false,
      linkedCount,
      reason: `A empresa "${system.name}" possui movimentações financeiras registradas e não pode ser apagada. Use "Suspender" para preservar os dados.`,
    };
  }
  return { allowed: true, linkedCount: 0, reason: '' };
}

export function checkAllowedEmailDeletionIntegrity(
  entry: AllowedEmail | undefined,
  transactions: Transaction[] = []
): IntegrityCheckResult {
  if (!entry) {
    return { allowed: false, linkedCount: 0, reason: 'Usuário não encontrado.' };
  }
  if (entry.systemId && entry.role === 'admin') {
    return {
      allowed: false,
      linkedCount: 1,
      reason: `"${entry.email}" é Administrador vinculado a uma empresa e não pode ser apagado. Desvincule da empresa ou use "Bloquear".`,
    };
  }
  const linkedTxs = transactions.filter((tx) => tx.createdByProfileId === entry.email).length;
  if (linkedTxs > 0) {
    return {
      allowed: false,
      linkedCount: linkedTxs,
      reason: `"${entry.email}" possui ${linkedTxs} lançamento(s) associado(s) e não pode ser apagado. Use "Bloquear" para revogar o acesso.`,
    };
  }
  if (entry.systemId && entry.onboardingCompleted) {
    return {
      allowed: false,
      linkedCount: 1,
      reason: `"${entry.email}" possui vínculo ativo com a empresa após concluir o Onboard e não pode ser apagado. Use "Bloquear" ou desvincule primeiro.`,
    };
  }
  return { allowed: true, linkedCount: 0, reason: '' };
}
