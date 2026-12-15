import { Account, Category, CompanyRole, CreditCard, Transaction } from '../types';
import { BOOTSTRAP_MASTER_EMAIL, isBootstrapMasterEmail } from '../config/platform';
import { generateId, toISODate } from './finance';

export const VALIDATION_LIMITS = {
  ID_MAX_LENGTH: 128,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  OPTIONAL_ID_REGEX: /^(|[a-zA-Z0-9_-]+)$/,
  COLOR_REGEX: /^#[0-9a-fA-F]{6}$/,
  ISO_DATE_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ICON_REGEX: /^[a-z0-9-]+$/,
  PIN_HASH_REGEX: /^(|[a-f0-9]{64})$/,
  PROFILE_NAME_MAX: 60,
  EMAIL_MAX: 128,
  EMAIL_LABEL_MAX: 60,
  PHONE_MAX: 30,
  SYSTEM_NAME_MAX: 80,
  EMAIL_REGEX: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,
  ACCOUNT_NAME_MAX: 80,
  ACCOUNT_TYPE_MAX: 50,
  PIX_KEY_MAX: 140,
  CARD_NAME_MAX: 80,
  CATEGORY_NAME_MAX: 60,
  CATEGORY_ICON_MAX: 60,
  TX_DESCRIPTION_MAX: 200,
  TX_RECURRENCE_TAG_MAX: 120,
  MAX_AMOUNT: 999999999,
  MIN_BALANCE: -999999999,
} as const;

export const MASTER_OWNER_EMAIL = BOOTSTRAP_MASTER_EMAIL;

export function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmailFormat(raw: unknown): boolean {
  const email = normalizeEmail(raw);
  return email.length >= 5 && email.length <= VALIDATION_LIMITS.EMAIL_MAX && VALIDATION_LIMITS.EMAIL_REGEX.test(email);
}

export function isMasterOwnerEmail(email?: string | null): boolean {
  return isBootstrapMasterEmail(email);
}

export function sanitizePhone(raw: unknown): string {
  return String(raw || '').trim().slice(0, VALIDATION_LIMITS.PHONE_MAX);
}

export function isValidPhone(raw: unknown): boolean {
  const cleaned = sanitizePhone(raw);
  const digits = cleaned.replace(/\D/g, '');
  return cleaned.length >= 8 && cleaned.length <= VALIDATION_LIMITS.PHONE_MAX && digits.length >= 10 && digits.length <= 15;
}

export function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function sanitizeId(raw: unknown, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, VALIDATION_LIMITS.ID_MAX_LENGTH);
  if (cleaned.length >= 1 && VALIDATION_LIMITS.ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return generateId(fallbackPrefix);
}

export function sanitizeOptionalId(raw: unknown): string {
  if (!raw) return '';
  const cleaned = String(raw)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, VALIDATION_LIMITS.ID_MAX_LENGTH);
  return VALIDATION_LIMITS.OPTIONAL_ID_REGEX.test(cleaned) ? cleaned : '';
}

export function sanitizeColor(raw: unknown, fallback = '#6366f1'): string {
  const s = String(raw || '').trim();
  if (VALIDATION_LIMITS.COLOR_REGEX.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

export function sanitizeIcon(raw: unknown, fallback = 'tag'): string {
  const tokens = String(raw || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => VALIDATION_LIMITS.ICON_REGEX.test(t) && t !== 'fa-solid' && t !== 'fa-regular' && t !== 'fa-brands');
  const candidate = (tokens[0] || fallback).slice(0, VALIDATION_LIMITS.CATEGORY_ICON_MAX);
  return VALIDATION_LIMITS.ICON_REGEX.test(candidate) ? candidate : fallback;
}

export function sanitizeISODate(raw: unknown): string {
  const s = String(raw || '').trim();
  return VALIDATION_LIMITS.ISO_DATE_REGEX.test(s) ? s : toISODate(new Date());
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export interface CloudAccountPayload {
  id: string;
  ownerId: string;
  name: string;
  type: string;
  initialBalance: number;
  pixKey: string;
  color: string;
  archived: boolean;
}

export interface CloudCardPayload {
  id: string;
  ownerId: string;
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  archived: boolean;
}

export interface CloudCategoryPayload {
  id: string;
  ownerId: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  archived: boolean;
}

export interface CloudTransactionPayload {
  id: string;
  ownerId: string;
  type: 'expense' | 'income';
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  targetType: 'account' | 'card';
  targetId: string;
  status: 'paid' | 'pending';
  recurrenceTag: string;
  installmentGroupId: string;
  isInstallmentParent: boolean;
  isInstallmentChild: boolean;
  isTransfer: boolean;
  transferGroupId: string;
  transferRole: '' | 'origin' | 'destination';
  transferPeerAccountId: string;
  createdByProfileId: string;
  createdByName: string;
}

export function sanitizeAccountForCloud(account: Account, ownerId: string): CloudAccountPayload {
  return {
    id: sanitizeId(account.id, 'acc'),
    ownerId,
    name: (String(account.name || 'Conta').trim() || 'Conta').slice(0, VALIDATION_LIMITS.ACCOUNT_NAME_MAX),
    type: (String(account.type || 'Conta Corrente').trim() || 'Conta Corrente').slice(
      0,
      VALIDATION_LIMITS.ACCOUNT_TYPE_MAX
    ),
    initialBalance: clampNumber(
      account.initialBalance,
      VALIDATION_LIMITS.MIN_BALANCE,
      VALIDATION_LIMITS.MAX_AMOUNT,
      0
    ),
    pixKey: String(account.pixKey || '').trim().slice(0, VALIDATION_LIMITS.PIX_KEY_MAX),
    color: sanitizeColor(account.color, '#4f46e5'),
    archived: !!account.archived,
  };
}

export function sanitizeCardForCloud(card: CreditCard, ownerId: string): CloudCardPayload {
  return {
    id: sanitizeId(card.id, 'card'),
    ownerId,
    name: (String(card.name || 'Cartão').trim() || 'Cartão').slice(0, VALIDATION_LIMITS.CARD_NAME_MAX),
    limit: clampNumber(card.limit, 0.01, VALIDATION_LIMITS.MAX_AMOUNT, 1000),
    closingDay: Math.round(clampNumber(card.closingDay, 1, 31, 10)),
    dueDay: Math.round(clampNumber(card.dueDay, 1, 31, 15)),
    color: sanitizeColor(card.color, '#7c3aed'),
    archived: !!card.archived,
  };
}

export function sanitizeCategoryForCloud(category: Category, ownerId: string): CloudCategoryPayload {
  return {
    id: sanitizeId(category.id, 'cat'),
    ownerId,
    name: (String(category.name || 'Geral').trim() || 'Geral').slice(0, VALIDATION_LIMITS.CATEGORY_NAME_MAX),
    type: category.type === 'income' ? 'income' : 'expense',
    icon: sanitizeIcon(category.icon, 'tag'),
    color: sanitizeColor(category.color, '#6366f1'),
    archived: !!category.archived,
  };
}

export function sanitizeTransactionForCloud(tx: Transaction, ownerId: string): CloudTransactionPayload {
  const role =
    tx.transferRole === 'origin' || tx.transferRole === 'destination' ? tx.transferRole : '';

  return {
    id: sanitizeId(tx.id, 'tx'),
    ownerId,
    type: tx.type === 'income' ? 'income' : 'expense',
    description: (String(tx.description || 'Lançamento').trim() || 'Lançamento').slice(
      0,
      VALIDATION_LIMITS.TX_DESCRIPTION_MAX
    ),
    amount: clampNumber(tx.amount, 0.01, VALIDATION_LIMITS.MAX_AMOUNT, 0.01),
    date: sanitizeISODate(tx.date),
    categoryId: sanitizeOptionalId(tx.categoryId),
    targetType: tx.targetType === 'card' ? 'card' : 'account',
    targetId: sanitizeId(tx.targetId, 'acc'),
    status: tx.status === 'pending' ? 'pending' : 'paid',
    recurrenceTag: String(tx.recurrenceTag || '').trim().slice(0, VALIDATION_LIMITS.TX_RECURRENCE_TAG_MAX),
    installmentGroupId: sanitizeOptionalId(tx.installmentGroupId),
    isInstallmentParent: !!tx.isInstallmentParent,
    isInstallmentChild: !!tx.isInstallmentChild,
    isTransfer: !!tx.isTransfer,
    transferGroupId: sanitizeOptionalId(tx.transferGroupId),
    transferRole: role,
    transferPeerAccountId: sanitizeOptionalId(tx.transferPeerAccountId),
    createdByProfileId: sanitizeOptionalId(tx.createdByProfileId),
    createdByName: String(tx.createdByName || '')
      .trim()
      .slice(0, VALIDATION_LIMITS.PROFILE_NAME_MAX),
  };
}

export interface CloudPlatformAdminPayload {
  email: string;
  label: string;
  active: boolean;
  addedByUid: string;
  addedByEmail: string;
}

export function sanitizePlatformAdminForCloud(
  rawEmail: string,
  label: string,
  active: boolean,
  addedByUid: string,
  addedByEmail: string
): CloudPlatformAdminPayload {
  const email = normalizeEmail(rawEmail).slice(0, VALIDATION_LIMITS.EMAIL_MAX);
  if (!isValidEmailFormat(email)) {
    throw new Error('Informe um e-mail Gmail válido.');
  }
  const actorEmail = normalizeEmail(addedByEmail).slice(0, VALIDATION_LIMITS.EMAIL_MAX);
  if (!isValidEmailFormat(actorEmail)) {
    throw new Error('E-mail do administrador inválido.');
  }
  return {
    email,
    label: String(label || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_LABEL_MAX),
    active: !!active,
    addedByUid: sanitizeId(addedByUid, 'uid'),
    addedByEmail: actorEmail,
  };
}

export interface CloudAllowedEmailPayload {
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

export function sanitizeAllowedEmailForCloud(
  rawEmail: string,
  label: string,
  systemId: string,
  role: CompanyRole,
  active: boolean,
  addedByUid: string,
  addedByEmail: string
): CloudAllowedEmailPayload {
  const email = normalizeEmail(rawEmail).slice(0, VALIDATION_LIMITS.EMAIL_MAX);
  if (!isValidEmailFormat(email)) {
    throw new Error('Informe um e-mail Gmail válido.');
  }
  const actorEmail = normalizeEmail(addedByEmail).slice(0, VALIDATION_LIMITS.EMAIL_MAX);
  if (!isValidEmailFormat(actorEmail)) {
    throw new Error('E-mail do administrador inválido.');
  }
  return {
    email,
    label: String(label || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_LABEL_MAX),
    systemId: sanitizeOptionalId(systemId),
    role: role === 'admin' ? 'admin' : 'member',
    active,
    phone: '',
    onboardingCompleted: false,
    addedByUid: sanitizeId(addedByUid, 'uid'),
    addedByEmail: actorEmail,
  };
}

export interface CloudSharedSystemPayload {
  id: string;
  name: string;
  active: boolean;
  isSeedData: boolean;
  createdByUid: string;
  createdByEmail: string;
}

export function sanitizeSharedSystemForCloud(
  id: string,
  name: string,
  active: boolean,
  isSeedData: boolean,
  createdByUid: string,
  createdByEmail: string = MASTER_OWNER_EMAIL
): CloudSharedSystemPayload {
  const cleanName = String(name || '').trim().slice(0, VALIDATION_LIMITS.SYSTEM_NAME_MAX);
  if (!cleanName) {
    throw new Error('Informe um nome para a empresa.');
  }
  const cleanEmail = normalizeEmail(createdByEmail).slice(0, VALIDATION_LIMITS.EMAIL_MAX);
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('E-mail do criador inválido.');
  }
  return {
    id: sanitizeId(id, 'sys'),
    name: cleanName,
    active: !!active,
    isSeedData: !!isSeedData,
    createdByUid: sanitizeId(createdByUid, 'uid'),
    createdByEmail: cleanEmail,
  };
}
