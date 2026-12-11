export type TabName =
  | 'dashboard'
  | 'transactions'
  | 'income-entries'
  | 'payables'
  | 'accounts'
  | 'transfers'
  | 'categories'
  | 'reports'
  | 'users'
  | 'backup';

export type TransactionType = 'expense' | 'income';
export type TransactionStatus = 'paid' | 'pending';
export type UserRole = 'admin' | 'member';

export interface UserProfile {
  id: string;
  name: string;
  role: UserRole;
  avatarColor: string;
  pinHash?: string;
  active: boolean;
}

export interface Account {
  id: string;
  name: string;
  type: string;
  initialBalance: number;
  pixKey?: string;
  color: string;
}

export interface CreditCard {
  id: string;
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  targetType: 'account' | 'card';
  targetId: string;
  status: TransactionStatus;
  recurrenceTag?: string | null;
  installmentGroupId?: string;
  isInstallmentParent?: boolean;
  isInstallmentChild?: boolean;
  isTransfer?: boolean;
  transferGroupId?: string;
  transferRole?: 'origin' | 'destination';
  transferPeerAccountId?: string;
  createdByProfileId?: string;
  createdByName?: string;
}

export interface AppState {
  isSeedData: boolean;
  profiles: UserProfile[];
  accounts: Account[];
  cards: CreditCard[];
  categories: Category[];
  transactions: Transaction[];
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ConfirmState {
  title: string;
  message: string;
  resolve: (ok: boolean) => void;
}
