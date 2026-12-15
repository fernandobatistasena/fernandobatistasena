import { describe, expect, it } from 'vitest';
import { parseAndValidateBackupJson } from '../backup';
import {
  formatPhoneInput,
  isValidEmailFormat,
  isValidPhone,
  normalizeEmail,
  sanitizeAccountForCloud,
  sanitizeAllowedEmailForCloud,
  sanitizeCategoryForCloud,
  sanitizeIcon,
  sanitizePlatformAdminForCloud,
  VALIDATION_LIMITS,
} from '../validation';

describe('validation & sanitization', () => {
  it('normalizes and validates email formats', () => {
    expect(normalizeEmail('  User.Name+Tag@Gmail.COM ')).toBe('user.name+tag@gmail.com');
    expect(isValidEmailFormat('cliente@empresa.com.br')).toBe(true);
    expect(isValidEmailFormat('invalido')).toBe(false);
    expect(isValidEmailFormat('sem@dominio')).toBe(false);
  });

  it('validates and masks Brazilian phone numbers', () => {
    expect(formatPhoneInput('11987654321')).toBe('(11) 98765-4321');
    expect(isValidPhone('(11) 98765-4321')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });

  it('sanitizes legacy FontAwesome icons and modern icon keys cleanly', () => {
    expect(sanitizeIcon('fa-solid fa-utensils')).toBe('fa-utensils');
    expect(sanitizeIcon('utensils')).toBe('utensils');
    expect(sanitizeIcon('!!! @@#', 'tag')).toBe('tag');
    expect(VALIDATION_LIMITS.ICON_REGEX.test(sanitizeIcon('fa-solid fa-car'))).toBe(true);
  });

  it('sanitizes accounts and categories including archived flag and bounds', () => {
    const acc = sanitizeAccountForCloud(
      {
        id: 'acc 1',
        name: '  Conta Corrente  ',
        type: 'Corrente',
        initialBalance: 999999999999,
        pixKey: 'pix@empresa.com',
        color: '#abc',
        archived: true,
      },
      'sys_1'
    );
    expect(acc.id).toBe('acc_1');
    expect(acc.ownerId).toBe('sys_1');
    expect(acc.initialBalance).toBe(VALIDATION_LIMITS.MAX_AMOUNT);
    expect(acc.color).toBe('#aabbcc');
    expect(acc.archived).toBe(true);

    const cat = sanitizeCategoryForCloud(
      {
        id: 'cat_1',
        name: 'Alimentação',
        type: 'expense',
        icon: 'fa-solid fa-utensils',
        color: 'invalid',
        archived: true,
      },
      'sys_1'
    );
    expect(cat.icon).toBe('fa-utensils');
    expect(cat.color).toBe('#6366f1');
    expect(cat.archived).toBe(true);
  });

  it('validates allowlist and platform admin payloads', () => {
    const admin = sanitizePlatformAdminForCloud('Socio@Gmail.com', 'Sócio', true, 'uid_1', 'Master@Gmail.com');
    expect(admin.email).toBe('socio@gmail.com');
    expect(admin.active).toBe(true);

    expect(() =>
      sanitizeAllowedEmailForCloud('not-an-email', 'Teste', 'sys_1', 'member', true, 'uid_1', 'master@gmail.com')
    ).toThrow();
  });
});

describe('backup JSON parser & validator', () => {
  it('parses valid backup payloads and preserves archived flags & cross-references', () => {
    const raw = JSON.stringify({
      accounts: [
        {
          id: 'acc original',
          name: 'Nubank PJ',
          type: 'Corrente',
          initialBalance: 1200,
          pixKey: 'cnpj',
          color: '#7c3aed',
          archived: true,
        },
        {
          id: 'acc_dest',
          name: 'Itaú',
          type: 'Corrente',
          initialBalance: 0,
          pixKey: '',
          color: '#ea580c',
        },
      ],
      cards: [
        {
          id: 'card_1',
          name: 'Visa',
          limit: 5000,
          closingDay: 10,
          dueDay: 17,
          color: '#2563eb',
        },
      ],
      categories: [
        {
          id: 'cat_old',
          name: 'Marketing',
          type: 'expense',
          icon: 'fa-solid fa-bullhorn',
          color: '#ec4899',
          archived: true,
        },
      ],
      transactions: [
        {
          id: 'tx_1',
          type: 'expense',
          description: 'Anúncios',
          amount: 250.5,
          date: '2025-05-10',
          categoryId: 'cat_old',
          targetType: 'account',
          targetId: 'acc original',
          status: 'paid',
          isTransfer: true,
          transferRole: 'origin',
          transferPeerAccountId: 'acc_dest',
        },
      ],
    });

    const parsed = parseAndValidateBackupJson(raw);
    expect(parsed.accounts).toHaveLength(2);
    expect(parsed.accounts[0].id).toBe('acc_original');
    expect(parsed.accounts[0].archived).toBe(true);
    expect(parsed.categories[0].icon).toBe('fa-bullhorn');
    expect(parsed.categories[0].archived).toBe(true);
    expect(parsed.transactions[0].targetId).toBe('acc_original');
    expect(parsed.transactions[0].transferPeerAccountId).toBe('acc_dest');
    expect(parsed.isSeedData).toBe(false);
  });

  it('rejects empty, malformed, missing-collection, negative-amount, and oversized backups', () => {
    expect(() => parseAndValidateBackupJson('')).toThrow();
    expect(() => parseAndValidateBackupJson('{not json')).toThrow();
    expect(() => parseAndValidateBackupJson(JSON.stringify({ accounts: [] }))).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          accounts: [],
          cards: 'corrupted',
          categories: [],
          transactions: [],
        })
      )
    ).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          accounts: [],
          cards: [],
          categories: [],
          transactions: [{ id: 'tx_bad', amount: -10, description: 'Inválida', targetId: 'acc_1' }],
        })
      )
    ).toThrow();

    const oversizedAccounts = Array.from({ length: 5001 }, (_, idx) => ({ id: `acc_${idx}`, name: `Conta ${idx}` }));
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          accounts: oversizedAccounts,
          cards: [],
          categories: [],
          transactions: [],
        })
      )
    ).toThrow();
  });
});
