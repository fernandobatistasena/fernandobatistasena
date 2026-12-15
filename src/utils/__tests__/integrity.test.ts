import { describe, expect, it } from 'vitest';
import { Account, AllowedEmail, Category, CreditCard, SharedSystem, Transaction } from '../../types';
import {
  checkAccountDeletionIntegrity,
  checkAllowedEmailDeletionIntegrity,
  checkCardDeletionIntegrity,
  checkCategoryDeletionIntegrity,
  checkSystemDeletionIntegrity,
} from '../integrity';

describe('referential integrity validators', () => {
  const accounts: Account[] = [
    { id: 'acc_linked', name: 'Nubank', type: 'Corrente', initialBalance: 0, color: '#8b5cf6' },
    { id: 'acc_peer', name: 'Itaú', type: 'Corrente', initialBalance: 0, color: '#f97316', archived: true },
    { id: 'acc_free', name: 'Caixa Livre', type: 'Carteira', initialBalance: 0, color: '#10b981' },
  ];

  const cards: CreditCard[] = [
    { id: 'card_used', name: 'Visa', limit: 2000, closingDay: 10, dueDay: 17, color: '#2563eb' },
    { id: 'card_free', name: 'Mastercard', limit: 1500, closingDay: 5, dueDay: 12, color: '#7c3aed' },
  ];

  const categories: Category[] = [
    { id: 'cat_used', name: 'Alimentação', type: 'expense', icon: 'utensils', color: '#f97316', archived: true },
    { id: 'cat_free', name: 'Viagens', type: 'expense', icon: 'plane', color: '#06b6d4' },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx_1',
      type: 'expense',
      description: 'Compra no débito',
      amount: 120,
      date: '2025-06-01',
      categoryId: 'cat_used',
      targetType: 'account',
      targetId: 'acc_linked',
      status: 'paid',
    },
    {
      id: 'tx_2',
      type: 'expense',
      description: 'Compra no cartão',
      amount: 350,
      date: '2025-06-02',
      categoryId: 'cat_used',
      targetType: 'card',
      targetId: 'card_used',
      status: 'pending',
    },
    {
      id: 'tx_3',
      type: 'expense',
      description: 'Transferência entre contas',
      amount: 200,
      date: '2025-06-03',
      categoryId: '',
      targetType: 'account',
      targetId: 'acc_linked',
      status: 'paid',
      isTransfer: true,
      transferRole: 'origin',
      transferPeerAccountId: 'acc_peer',
    },
  ];

  it('blocks deleting accounts with direct transactions or transfer peer references, even when archived', () => {
    const directRes = checkAccountDeletionIntegrity(accounts[0], transactions);
    expect(directRes.allowed).toBe(false);
    expect(directRes.linkedCount).toBe(2);

    const archivedPeerRes = checkAccountDeletionIntegrity(accounts[1], transactions);
    expect(archivedPeerRes.allowed).toBe(false);
    expect(archivedPeerRes.linkedCount).toBe(1);

    const freeRes = checkAccountDeletionIntegrity(accounts[2], transactions);
    expect(freeRes.allowed).toBe(true);
    expect(freeRes.linkedCount).toBe(0);
  });

  it('blocks deleting credit cards and categories that have linked transactions', () => {
    const usedCard = checkCardDeletionIntegrity(cards[0], transactions);
    expect(usedCard.allowed).toBe(false);
    expect(usedCard.linkedCount).toBe(1);

    expect(checkCardDeletionIntegrity(cards[1], transactions).allowed).toBe(true);

    const usedCat = checkCategoryDeletionIntegrity(categories[0], transactions);
    expect(usedCat.allowed).toBe(false);
    expect(usedCat.linkedCount).toBe(2);

    expect(checkCategoryDeletionIntegrity(categories[1], transactions).allowed).toBe(true);
  });

  it('blocks deleting companies with linked users or cloud movements', () => {
    const sys: SharedSystem = {
      id: 'sys_1',
      name: 'Empresa Teste',
      active: true,
      isSeedData: false,
      createdByUid: 'uid_1',
      createdByEmail: 'admin@empresa.com',
    };
    const emails: AllowedEmail[] = [
      {
        email: 'admin@empresa.com',
        label: 'Admin',
        systemId: 'sys_1',
        role: 'admin',
        active: true,
        phone: '11999999999',
        onboardingCompleted: true,
        addedByUid: 'uid_1',
        addedByEmail: 'admin@empresa.com',
      },
    ];

    expect(checkSystemDeletionIntegrity(sys, emails, 0).allowed).toBe(false);
    expect(checkSystemDeletionIntegrity(sys, [], 1).allowed).toBe(false);
    expect(checkSystemDeletionIntegrity(sys, [], 0).allowed).toBe(true);
  });

  it('blocks deleting bound company admins and onboarded company members while allowing unused invites', () => {
    const adminEntry: AllowedEmail = {
      email: 'dono@empresa.com',
      label: 'Dono',
      systemId: 'sys_1',
      role: 'admin',
      active: true,
      phone: '11999999999',
      onboardingCompleted: true,
      addedByUid: 'uid_1',
      addedByEmail: 'dono@empresa.com',
    };
    const onboardedMember: AllowedEmail = {
      ...adminEntry,
      email: 'equipe@empresa.com',
      role: 'member',
      onboardingCompleted: true,
    };
    const unusedInvite: AllowedEmail = {
      ...adminEntry,
      email: 'convite@empresa.com',
      role: 'member',
      onboardingCompleted: false,
    };

    expect(checkAllowedEmailDeletionIntegrity(adminEntry).allowed).toBe(false);
    expect(checkAllowedEmailDeletionIntegrity(onboardedMember).allowed).toBe(false);
    expect(checkAllowedEmailDeletionIntegrity(unusedInvite).allowed).toBe(true);
  });
});
