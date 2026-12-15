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

export type CompanyRole = 'admin' | 'member';
export type AccessDeniedReason = 'unverified' | 'not-listed' | 'disabled' | 'system-disabled';

export interface SharedSystem {
  id: string;
  name: string;
  active: boolean;
  isSeedData: boolean;
  createdByUid: string;
  createdByEmail: string;
}

export interface PlatformAdmin {
  email: string;
  label: string;
  active: boolean;
  addedByUid: string;
  addedByEmail: string;
}

export interface AllowedEmail {
  email: string;
  label: string;
  systemId: string;
  role: CompanyRole;
  active: boolean;
  phone: string;
  onboardingCompleted: boolean;
  addedByUid: string;
  addedByEmail: string;
}

export interface WorkspaceTarget {
  collection: 'users' | 'systems';
  id: string;
}

export interface Account {
  id: string;
  name: string;
  type: string;
  initialBalance: number;
  pixKey?: string;
  color: string;
  archived?: boolean;
}

export interface CreditCard {
  id: string;
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  archived?: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  archived?: boolean;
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
