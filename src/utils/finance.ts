import { Account, AppState, CreditCard, Transaction, UserProfile } from '../types';

export const STORAGE_KEY = 'fsenafinance_v1_data';
export const THEME_KEY = 'fsenafinance_v1_theme';
export const ACTIVE_PROFILE_KEY_PREFIX = 'fsenafinance_v1_profile_';

export async function hashProfilePin(pin: string): Promise<string> {
  const normalized = pin.trim();
  if (!normalized) return '';
  const data = new TextEncoder().encode(`fsena_pin_v1:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const MONTH_NAMES_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const MONTH_NAMES_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatBRL(value: number): string {
  const num = Number(value) || 0;
  return num.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateBR(isoDateStr: string): string {
  if (!isoDateStr || !isoDateStr.includes('-')) return isoDateStr || '';
  const [y, m, d] = isoDateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function toISODate(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildClampedISODate(year: number, monthIndex: number, day: number): string {
  const normalizedMonth = new Date(year, monthIndex, 1);
  const targetYear = normalizedMonth.getFullYear();
  const targetMonth = normalizedMonth.getMonth();
  const lastDayOfMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), lastDayOfMonth);
  return toISODate(new Date(targetYear, targetMonth, safeDay));
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

export function loadInitialState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
      return null;
    }
    return {
      isSeedData: !!parsed.isSeedData,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      accounts: parsed.accounts || [],
      cards: parsed.cards || [],
      categories: parsed.categories || [],
      transactions: parsed.transactions || [],
    };
  } catch {
    return null;
  }
}

export function getTransactionsForMonth(
  transactions: Transaction[],
  month: number,
  year: number
): Transaction[] {
  return transactions.filter((tx) => {
    if (!tx.date) return false;
    const [yStr, mStr] = tx.date.split('-');
    return parseInt(yStr, 10) === year && parseInt(mStr, 10) - 1 === month;
  });
}

export function getTargetName(
  tx: Transaction,
  accounts: Account[],
  cards: CreditCard[]
): string {
  if (tx.targetType === 'card') {
    const card = cards.find((c) => c.id === tx.targetId);
    return card ? `💳 ${card.name}` : 'Cartão removido';
  }
  const acc = accounts.find((a) => a.id === tx.targetId);
  return acc ? acc.name : 'Conta removida';
}

export function getAccountCurrentBalance(
  accountId: string,
  accounts: Account[],
  transactions: Transaction[]
): number {
  const acc = accounts.find((a) => a.id === accountId);
  if (!acc) return 0;

  let balance = Number(acc.initialBalance) || 0;
  transactions.forEach((tx) => {
    if (tx.targetType === 'account' && tx.targetId === accountId && tx.status === 'paid') {
      if (tx.type === 'income') balance += Number(tx.amount);
      else if (tx.type === 'expense') balance -= Number(tx.amount);
    }
  });
  return balance;
}

export function getCardStats(
  card: CreditCard,
  transactions: Transaction[],
  month: number,
  year: number
): {
  totalUsed: number;
  available: number;
  monthInvoiceTotal: number;
  monthItems: Transaction[];
} {
  let totalUsed = 0;
  let monthInvoiceTotal = 0;
  const monthItems: Transaction[] = [];

  transactions.forEach((tx) => {
    if (tx.targetType === 'card' && tx.targetId === card.id && !tx.isInstallmentParent && !tx.isTransfer) {
      const val = tx.type === 'expense' ? Number(tx.amount) : -Number(tx.amount);
      const [yStr, mStr] = tx.date.split('-');
      const txYear = parseInt(yStr, 10);
      const txMonth = parseInt(mStr, 10) - 1;

      if (txYear > year || (txYear === year && txMonth >= month)) {
        totalUsed += val;
      }
      if (txMonth === month && txYear === year) {
        monthInvoiceTotal += val;
        monthItems.push(tx);
      }
    }
  });

  const available = Math.max(0, Number(card.limit) - Math.max(0, totalUsed));
  return {
    totalUsed: Math.max(0, totalUsed),
    available,
    monthInvoiceTotal: Math.max(0, monthInvoiceTotal),
    monthItems,
  };
}

export function resolveTransactionAuthor(
  tx: Transaction,
  profiles: UserProfile[]
): { id: string; name: string; color: string } | null {
  if (tx.createdByProfileId) {
    const found = profiles.find((p) => p.id === tx.createdByProfileId);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        color: found.avatarColor || '#4f46e5',
      };
    }
    if (tx.createdByName) {
      return {
        id: tx.createdByProfileId,
        name: tx.createdByName,
        color: '#64748b',
      };
    }
  }
  if (tx.createdByName) {
    return {
      id: '',
      name: tx.createdByName,
      color: '#64748b',
    };
  }
  return null;
}
