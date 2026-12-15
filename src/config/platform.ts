export const APP_BRAND = {
  name: '3K Finance',
  shortName: '3K',
  subtitle: 'FINANCE',
  version: 'v3.1',
  storagePrefix: '3kfinance',
} as const;

export const LEGACY_STORAGE_KEYS = {
  data: 'fsenafinance_v1_data',
  theme: 'fsenafinance_v1_theme',
  activeSystemPrefix: 'fsena_active_system_',
} as const;

export const STORAGE_KEYS = {
  data: `${APP_BRAND.storagePrefix}_v1_data`,
  theme: `${APP_BRAND.storagePrefix}_v1_theme`,
  activeSystemPrefix: `${APP_BRAND.storagePrefix}_active_system_`,
} as const;

function readEnvMasterEmail(): string {
  try {
    const raw = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_MASTER_EMAIL;
    return String(raw || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Bootstrap master owner email configured via VITE_MASTER_EMAIL.
 * Additional platform admins are managed dynamically in Firestore `/platform_admins`.
 */
export const BOOTSTRAP_MASTER_EMAIL = readEnvMasterEmail() || 'fernandobatistasena@gmail.com';

export function isBootstrapMasterEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return !!normalized && !!BOOTSTRAP_MASTER_EMAIL && normalized === BOOTSTRAP_MASTER_EMAIL;
}
