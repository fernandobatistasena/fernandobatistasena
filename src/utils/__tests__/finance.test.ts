import { describe, expect, it } from 'vitest';
import { Account, CreditCard, Transaction } from '../../types';
import {
  buildClampedISODate,
  generateId,
  getAccountCurrentBalance,
  getCardStats,
  getTargetName,
  getTransactionsForMonth,
} from '../finance';
import { VALIDATION_LIMITS } from '../validation';

describe('finance utilities', () => {
  describe('generateId', () => {
    it('generates unique cryptographically strong IDs respecting Firestore ID rules', () => {
      const seen = new Set<string>();
      for (let i = 0; i < 250; i += 1) {
        const id = generateId('tx');
        expect(id.startsWith('tx_')).toBe(true);
        expect(id.length).toBeLessThanOrEqual(VALIDATION_LIMITS.ID_MAX_LENGTH);
        expect(VALIDATION_LIMITS.ID_REGEX.test(id)).toBe(true);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
    });

    it('sanitizes invalid prefix characters safely', () => {
      const id = generateId('bad prefix!@#');
      expect(id.startsWith('badprefix_')).toBe(true);
      expect(VALIDATION_LIMITS.ID_REGEX.test(id)).toBe(true);
    });
  });

  describe('buildClampedISODate', () => {
    it('clamps end-of-month dates on leap and non-leap years', () => {
      expect(buildClampedISODate(2024, 1, 31)).toBe('2024-02-29');
      expect(buildClampedISODate(2025, 1, 31)).toBe('2025-02-28');
      expect(buildClampedISODate(2025, 3, 31)).toBe('2025-04-30');
    });

    it('rolls over month indices greater than 11 into the following year', () => {
      expect(buildClampedISODate(2025, 12, 15)).toBe('2026-01-15');
      expect(buildClampedISODate(2025, 13, 31)).toBe('2026-02-28');
    });
  });

  describe('getAccountCurrentBalance', () => {
    const accounts: Account[] = [
      { id: 'acc_1', name: 'Conta Principal', type: 'Corrente', initialBalance: 1000, pixKey: '', color: '#059669' },
      { id: 'acc_2', name: 'Reserva', type: 'Poupança', initialBalance: 500, pixKey: '', color: '#2563eb', archived: true },
    ];

    const transactions: Transaction[] = [
      {
        id: 'tx_1',
        type: 'income',
        description: 'Venda',
        amount: 450,
        date: '2025-05-05',
        categoryId: 'cat_1',
        targetType: 'account',
        targetId: 'acc_1',
        status: 'paid',
        recurrenceTag: null,
      },
      {
        id: 'tx_2',
        type: 'expense',
        description: 'Aluguel',
        amount: 300,
        date: '2025-05-06',
        categoryId: 'cat_2',
        targetType: 'account',
        targetId: 'acc_1',
        status: 'paid',
        recurrenceTag: null,
      },
      {
        id: 'tx_3',
        type: 'expense',
        description: 'Conta pendente',
        amount: 999,
        date: '2025-05-07',
        categoryId: 'cat_2',
        targetType: 'account',
        targetId: 'acc_1',
        status: 'pending',
        recurrenceTag: null,
      },
      {
        id: 'tx_tr_out',
        type: 'expense',
        description: 'Transferência para Reserva',
        amount: 200,
        date: '2025-05-08',
        categoryId: '',
        targetType: 'account',
        targetId: 'acc_1',
        status: 'paid',
        recurrenceTag: null,
        isTransfer: true,
        transferRole: 'origin',
        transferPeerAccountId: 'acc_2',
      },
      {
        id: 'tx_tr_in',
        type: 'income',
        description: 'Transferência recebida',
        amount: 200,
        date: '2025-05-08',
        categoryId: '',
        targetType: 'account',
        targetId: 'acc_2',
        status: 'paid',
        recurrenceTag: null,
        isTransfer: true,
        transferRole: 'destination',
        transferPeerAccountId: 'acc_1',
      },
    ];

    it('computes balances including archived accounts, transfers, and ignoring pending items', () => {
      expect(getAccountCurrentBalance('acc_1', accounts, transactions)).toBe(950);
      expect(getAccountCurrentBalance('acc_2', accounts, transactions)).toBe(700);
      expect(getAccountCurrentBalance('missing', accounts, transactions)).toBe(0);
    });

    it('resolves target names even when the linked account is archived', () => {
      expect(getTargetName(transactions[4], accounts, [])).toBe('Reserva');
    });
  });

  describe('getCardStats & getTransactionsForMonth', () => {
    const card: CreditCard = {
      id: 'card_1',
      name: 'Nubank',
      limit: 2000,
      closingDay: 10,
      dueDay: 17,
      color: '#7c3aed',
    };

    const txs: Transaction[] = [
      {
        id: 'tx_prev',
        type: 'expense',
        description: 'Mês anterior',
        amount: 500,
        date: '2025-04-12',
        categoryId: 'cat_1',
        targetType: 'card',
        targetId: 'card_1',
        status: 'paid',
        recurrenceTag: null,
      },
      {
        id: 'tx_cur',
        type: 'expense',
        description: 'Parcela 1/2',
        amount: 300,
        date: '2025-05-12',
        categoryId: 'cat_1',
        targetType: 'card',
        targetId: 'card_1',
        status: 'paid',
        recurrenceTag: null,
        isInstallmentChild: true,
      },
      {
        id: 'tx_parent',
        type: 'expense',
        description: 'Parent oculto',
        amount: 600,
        date: '2025-05-12',
        categoryId: 'cat_1',
        targetType: 'card',
        targetId: 'card_1',
        status: 'paid',
        recurrenceTag: null,
        isInstallmentParent: true,
      },
      {
        id: 'tx_next',
        type: 'expense',
        description: 'Parcela 2/2',
        amount: 300,
        date: '2025-06-12',
        categoryId: 'cat_1',
        targetType: 'card',
        targetId: 'card_1',
        status: 'paid',
        recurrenceTag: null,
        isInstallmentChild: true,
      },
    ];

    it('calculates current invoice, future committed limit, and ignores installment parents', () => {
      const stats = getCardStats(card, txs, 4, 2025); // May 2025 (0-indexed 4)
      expect(stats.monthInvoiceTotal).toBe(300);
      expect(stats.totalUsed).toBe(600);
      expect(stats.available).toBe(1400);
      expect(stats.monthItems.map((item) => item.id)).toEqual(['tx_cur']);
    });

    it('filters transactions strictly by year and 0-indexed month', () => {
      const mayTxs = getTransactionsForMonth(txs, 4, 2025);
      expect(mayTxs.map((t) => t.id)).toEqual(['tx_cur', 'tx_parent']);
    });
  });
});
