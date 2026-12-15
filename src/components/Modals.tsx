import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Info,
  QrCode,
  X,
} from 'lucide-react';
import {
  Account,
  AppState,
  Category,
  ConfirmState,
  CreditCard,
  ToastItem,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types';
import {
  buildClampedISODate,
  formatBRL,
  formatDateBR,
  generateId,
  getAccountCurrentBalance,
  toISODate,
} from '../utils/finance';
import { buildPixEMVPayload, renderQRCodeToCanvas } from '../utils/pix';
import { VALIDATION_LIMITS } from '../utils/validation';
import { CATEGORY_ICON_OPTIONS, CategoryIcon, normalizeCategoryIconKey, PixIcon } from './Icons';

/* ===================================================================== */
/* 1. MODAL DE TRANSAÇÃO / TRANSFERÊNCIA / CONTA A PAGAR                 */
/* ===================================================================== */
export interface TransactionModalConfig {
  isOpen: boolean;
  txId: string | null;
  fixedType?: TransactionType;
  isPayableMode?: boolean;
  isTransferMode?: boolean;
}

export type TransactionSaveAction =
  | { kind: 'create'; items: Transaction[] }
  | { kind: 'update'; item: Transaction }
  | { kind: 'update-transfer'; items: Transaction[] };

interface TransactionModalProps {
  config: TransactionModalConfig;
  appState: AppState;
  onClose: () => void;
  onSave: (
    action: TransactionSaveAction,
    savedDate: string,
    toastMsg: string
  ) => void;
  onShowToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  config,
  appState,
  onClose,
  onSave,
  onShowToast,
}) => {
  const [txId, setTxId] = useState('');
  const [txMode, setTxMode] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [categoryId, setCategoryId] = useState('');
  const [targetRaw, setTargetRaw] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [installments, setInstallments] = useState(1);
  const [isCardInstallment, setIsCardInstallment] = useState(false);
  const [cardInstallmentsCount, setCardInstallmentsCount] = useState(2);
  const [transferFromId, setTransferFromId] = useState('');
  const [transferToId, setTransferToId] = useState('');

  useEffect(() => {
    if (!config.isOpen) return;

    setIsCardInstallment(false);
    setCardInstallmentsCount(2);
    setInstallments(1);

    const activeAccounts = appState.accounts.filter((a) => !a.archived);
    const usableAccounts = activeAccounts.length > 0 ? activeAccounts : appState.accounts;
    const activeCards = appState.cards.filter((c) => !c.archived);
    const activeCategories = appState.categories.filter((c) => !c.archived);
    const usableCategories = activeCategories.length > 0 ? activeCategories : appState.categories;

    const defaultFrom = usableAccounts[0]?.id || '';
    const defaultTo = usableAccounts[1]?.id || usableAccounts[0]?.id || '';

    const getDefaultTarget = (typeForTarget: TransactionType) => {
      if (usableAccounts.length > 0) return `account:${usableAccounts[0].id}`;
      if (typeForTarget !== 'income' && activeCards.length > 0) return `card:${activeCards[0].id}`;
      return '';
    };

    const getDefaultCategory = (typeForCat: TransactionType) => {
      const matching = usableCategories.filter((c) => c.type === typeForCat);
      return matching[0]?.id || usableCategories[0]?.id || '';
    };

    if (config.txId) {
      const tx = appState.transactions.find((t) => t.id === config.txId);
      if (!tx) return;

      if (tx.isTransfer) {
        const originTx =
          tx.transferRole === 'origin'
            ? tx
            : appState.transactions.find(
                (t) => t.transferGroupId === tx.transferGroupId && t.transferRole === 'origin'
              ) || tx;
        setTxId(originTx.id);
        setTxMode('transfer');
        setDescription(originTx.description);
        setAmount(String(originTx.amount));
        setDate(originTx.date);
        setTransferFromId(originTx.targetId);
        setTransferToId(originTx.transferPeerAccountId || defaultTo);
      } else {
        setTxId(tx.id);
        setTxMode(tx.type);
        setDescription(tx.description);
        setAmount(String(tx.amount));
        setDate(tx.date);
        setCategoryId(tx.categoryId);
        setTargetRaw(`${tx.targetType}:${tx.targetId}`);
        setStatus(tx.status);
      }
    } else if (config.isTransferMode) {
      setTxId('');
      setTxMode('transfer');
      setDescription('');
      setAmount('');
      setDate(toISODate(new Date()));
      setTransferFromId(defaultFrom);
      setTransferToId(defaultTo);
    } else if (config.isPayableMode) {
      setTxId('');
      setTxMode('expense');
      setDescription('');
      setAmount('');
      setDate(toISODate(new Date()));
      setStatus('pending');
      setCategoryId(getDefaultCategory('expense'));
      setTargetRaw(getDefaultTarget('expense'));
    } else if (config.fixedType === 'income') {
      setTxId('');
      setTxMode('income');
      setDescription('');
      setAmount('');
      setDate(toISODate(new Date()));
      setStatus('paid');
      setCategoryId(getDefaultCategory('income'));
      setTargetRaw(getDefaultTarget('income'));
    } else {
      setTxId('');
      setTxMode('expense');
      setDescription('');
      setAmount('');
      setDate(toISODate(new Date()));
      setStatus('paid');
      setCategoryId(getDefaultCategory('expense'));
      setTargetRaw(getDefaultTarget('expense'));
    }
  }, [config, appState.transactions, appState.accounts, appState.cards, appState.categories]);

  if (!config.isOpen) return null;

  const isPayableMode = !!config.isPayableMode && !txId;
  const isTransfer = txMode === 'transfer';
  const isCardTarget = targetRaw.startsWith('card:');
  const showCardInstallmentOption = !txId && !isPayableMode && txMode === 'expense' && isCardTarget;
  const showStatusField = !isTransfer && (isPayableMode || !!txId);

  const activeCategories = appState.categories.filter((c) => !c.archived);
  const matchingActiveCats =
    txMode === 'transfer' ? [] : activeCategories.filter((c) => c.type === txMode);
  const baseCats = matchingActiveCats.length > 0 ? matchingActiveCats : activeCategories;
  const currentEditingCat =
    txId && categoryId ? appState.categories.find((c) => c.id === categoryId) : undefined;
  const categoryOptions =
    currentEditingCat && !baseCats.some((c) => c.id === currentEditingCat.id)
      ? [currentEditingCat, ...baseCats]
      : baseCats;

  const selectableAccounts = appState.accounts.filter(
    (a) =>
      !a.archived ||
      (txId &&
        (targetRaw === `account:${a.id}` || transferFromId === a.id || transferToId === a.id))
  );

  const selectableCards = appState.cards.filter(
    (c) => !c.archived || (txId && targetRaw === `card:${c.id}`)
  );

  const modalTitle = txId
    ? isTransfer
      ? 'Editar Transferência'
      : txMode === 'income'
      ? 'Editar Receita'
      : 'Editar Despesa'
    : config.isTransferMode
    ? 'Transferência entre Contas'
    : isPayableMode
    ? 'Nova Conta a Pagar'
    : txMode === 'income'
    ? 'Nova Entrada (Receita)'
    : 'Novo Gasto Realizado';

  const numericAmount = parseFloat(amount) || 0;
  const safeCardCount = Math.max(2, Math.min(60, cardInstallmentsCount || 2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawDesc = description.trim();
    const parsedAmount = parseFloat(amount);

    if (isNaN(parsedAmount) || parsedAmount <= 0 || !date) {
      onShowToast('Informe um valor e data válidos.', 'error');
      return;
    }

    if (txMode === 'transfer') {
      if (!transferFromId || !transferToId) {
        onShowToast('Selecione as contas de origem e destino.', 'error');
        return;
      }
      if (transferFromId === transferToId) {
        onShowToast('A conta de destino deve ser diferente da conta de origem.', 'error');
        return;
      }

      const fromAcc = appState.accounts.find((a) => a.id === transferFromId);
      const toAcc = appState.accounts.find((a) => a.id === transferToId);
      const finalDesc =
        rawDesc || `Transferência: ${fromAcc?.name || 'Origem'} → ${toAcc?.name || 'Destino'}`;

      if (txId) {
        const existingOrigin = appState.transactions.find((t) => t.id === txId);
        const updatedLegs = appState.transactions
          .filter((t) => existingOrigin?.transferGroupId && t.transferGroupId === existingOrigin.transferGroupId)
          .map((t) => {
            if (t.transferRole === 'origin') {
              return {
                ...t,
                description: finalDesc,
                amount: parsedAmount,
                date,
                targetId: transferFromId,
                transferPeerAccountId: transferToId,
              };
            }
            return {
              ...t,
              description: finalDesc,
              amount: parsedAmount,
              date,
              targetId: transferToId,
              transferPeerAccountId: transferFromId,
            };
          });
        onSave({ kind: 'update-transfer', items: updatedLegs }, date, 'Transferência atualizada com sucesso!');
        return;
      }

      const transferGroupId = generateId('trfgrp');
      const originTx: Transaction = {
        id: generateId('tx'),
        type: 'expense',
        description: finalDesc,
        amount: parsedAmount,
        date,
        categoryId: '',
        targetType: 'account',
        targetId: transferFromId,
        status: 'paid',
        isTransfer: true,
        transferGroupId,
        transferRole: 'origin',
        transferPeerAccountId: transferToId,
      };
      const destTx: Transaction = {
        id: generateId('tx'),
        type: 'income',
        description: finalDesc,
        amount: parsedAmount,
        date,
        categoryId: '',
        targetType: 'account',
        targetId: transferToId,
        status: 'paid',
        isTransfer: true,
        transferGroupId,
        transferRole: 'destination',
        transferPeerAccountId: transferFromId,
      };
      onSave(
        { kind: 'create', items: [originTx, destTx] },
        date,
        `Transferência de ${formatBRL(parsedAmount)} realizada (${fromAcc?.name} → ${toAcc?.name})!`
      );
      return;
    }

    if (!rawDesc || !targetRaw) {
      onShowToast('Preencha todos os campos obrigatórios corretamente.', 'error');
      return;
    }

    const [targetType, targetId] = targetRaw.split(':') as ['account' | 'card', string];

    if (txId) {
      const existingTx = appState.transactions.find((t) => t.id === txId);
      if (!existingTx) return;
      const updatedTx: Transaction = {
        ...existingTx,
        type: txMode,
        description: rawDesc,
        amount: parsedAmount,
        date,
        categoryId,
        targetType,
        targetId,
        status,
      };
      onSave({ kind: 'update', item: updatedTx }, date, 'Lançamento atualizado com sucesso!');
      return;
    }

    if (showCardInstallmentOption && isCardInstallment) {
      const count = safeCardCount;
      const cardObj = appState.cards.find((c) => c.id === targetId);
      const [baseY, baseM, baseD] = date.split('-').map(Number);
      const groupId = generateId('instgrp');

      const newItems: Transaction[] = [
        {
          id: generateId('tx'),
          type: 'expense',
          description: `${rawDesc} (${count}x no cartão)`,
          amount: parsedAmount,
          date,
          categoryId,
          targetType: 'card',
          targetId,
          status: 'paid',
          recurrenceTag: `Compra parcelada em ${count}x`,
          installmentGroupId: groupId,
          isInstallmentParent: true,
        },
      ];

      const baseInstallment = Math.floor((parsedAmount / count) * 100) / 100;
      const firstInstallment = Number((parsedAmount - baseInstallment * (count - 1)).toFixed(2));
      const monthOffsetStart = cardObj && cardObj.closingDay && baseD >= cardObj.closingDay ? 1 : 0;
      const dueDay = cardObj && cardObj.dueDay ? cardObj.dueDay : baseD;

      for (let i = 0; i < count; i++) {
        const instAmount = i === 0 ? firstInstallment : baseInstallment;
        const instDate = buildClampedISODate(baseY, baseM - 1 + monthOffsetStart + i, dueDay);
        newItems.push({
          id: generateId('tx'),
          type: 'expense',
          description: `${rawDesc} (${i + 1}/${count})`,
          amount: instAmount,
          date: instDate,
          categoryId,
          targetType: 'card',
          targetId,
          status: 'pending',
          recurrenceTag: `Parcela ${i + 1}/${count} • Fatura`,
          installmentGroupId: groupId,
          isInstallmentChild: true,
        });
      }

      onSave(
        { kind: 'create', items: newItems },
        date,
        `Gasto total lançado no dia e ${count} parcelas enviadas para Contas a Pagar!`
      );
      return;
    }

    const installmentsCount = isPayableMode ? Math.max(1, Math.min(60, installments || 1)) : 1;
    const [baseY, baseM, baseD] = date.split('-').map(Number);
    const created: Transaction[] = [];

    for (let i = 0; i < installmentsCount; i++) {
      const iterDateStr = buildClampedISODate(baseY, baseM - 1 + i, baseD);
      created.push({
        id: generateId('tx'),
        type: txMode,
        description: installmentsCount > 1 ? `${rawDesc} (${i + 1}/${installmentsCount})` : rawDesc,
        amount: parsedAmount,
        date: iterDateStr,
        categoryId,
        targetType,
        targetId,
        status: i === 0 ? status : 'pending',
        recurrenceTag: installmentsCount > 1 ? `Parcela ${i + 1}/${installmentsCount}` : null,
      });
    }

    onSave(
      { kind: 'create', items: created },
      date,
      installmentsCount > 1 ? `${installmentsCount} parcelas lançadas com sucesso!` : 'Lançamento adicionado!'
    );
  };

  return (
    <div
      id="transactionModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 id="txModalTitle" className="font-bold text-base text-slate-900 dark:text-white">
            {modalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Descrição
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.TX_DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isTransfer
                    ? 'Ex: Pix PicPay para C6 Bank, Reserva... (opcional)'
                    : txMode === 'income'
                    ? 'Ex: Salário, Venda, Rendimentos, Pix Recebido...'
                    : 'Ex: Supermercado, Combustível, Restaurante...'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Valor (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Data *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {!isTransfer ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Categoria *
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.archived ? `${c.name} (Arquivada)` : c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {txMode === 'income' ? 'Conta de Destino *' : 'Conta ou Cartão *'}
                  </label>
                  <select
                    value={targetRaw}
                    onChange={(e) => setTargetRaw(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {selectableAccounts.length > 0 && (
                      <optgroup label="Contas Bancárias / Carteira">
                        {selectableAccounts.map((a) => (
                          <option key={`account:${a.id}`} value={`account:${a.id}`}>
                            {a.archived ? `${a.name} (Arquivada)` : a.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {txMode !== 'income' && selectableCards.length > 0 && (
                      <optgroup label="Cartões de Crédito">
                        {selectableCards.map((c) => (
                          <option key={`card:${c.id}`} value={`card:${c.id}`}>
                            Cartão: {c.archived ? `${c.name} (Arquivado)` : c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" /> Conta de Origem (Sai) *
                  </label>
                  <select
                    value={transferFromId}
                    onChange={(e) => {
                      const nextFromId = e.target.value;
                      setTransferFromId(nextFromId);
                      if (transferToId === nextFromId) {
                        const firstValidDest = selectableAccounts.find((a) => a.id !== nextFromId);
                        setTransferToId(firstValidDest?.id || '');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {selectableAccounts.map((acc) => {
                      const bal = getAccountCurrentBalance(acc.id, appState.accounts, appState.transactions);
                      return (
                        <option key={acc.id} value={acc.id}>
                          {acc.archived ? `${acc.name} (Arquivada)` : acc.name} ({formatBRL(bal)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" /> Conta de Destino (Entra) *
                  </label>
                  <select
                    value={transferToId}
                    onChange={(e) => setTransferToId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {selectableAccounts
                      .filter((acc) => acc.id !== transferFromId)
                      .map((acc) => {
                        const bal = getAccountCurrentBalance(acc.id, appState.accounts, appState.transactions);
                        return (
                          <option key={acc.id} value={acc.id}>
                            {acc.archived ? `${acc.name} (Arquivada)` : acc.name} ({formatBRL(bal)})
                          </option>
                        );
                      })}
                  </select>
                </div>

                <div className="sm:col-span-2 p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 text-[11px] text-sky-800 dark:text-sky-300 flex items-center gap-2.5">
                  <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>
                    O valor será debitado da conta de origem e creditado na conta de destino sem alterar seus
                    indicadores mensais de receitas ou despesas.
                  </span>
                </div>
              </>
            )}

            {showCardInstallmentOption && (
              <div className="sm:col-span-2 p-3 rounded-xl bg-violet-50/80 dark:bg-violet-950/30 border border-violet-200/80 dark:border-violet-800/50 space-y-2.5">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isCardInstallment}
                    onChange={(e) => setIsCardInstallment(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600"
                  />
                  <span>Compra parcelada?</span>
                </label>

                {isCardInstallment && (
                  <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Quantas parcelas? *
                      </label>
                      <input
                        type="number"
                        min="2"
                        max="60"
                        value={cardInstallmentsCount}
                        onChange={(e) => setCardInstallmentsCount(parseInt(e.target.value, 10) || 2)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="text-[11px] text-violet-800 dark:text-violet-300 leading-relaxed">
                      {numericAmount > 0 ? (
                        <>
                          <strong>
                            {safeCardCount}x de {formatBRL(numericAmount / safeCardCount)}
                          </strong>{' '}
                          irão direto para Contas a Pagar. O total ({formatBRL(numericAmount)}) cai nos gastos do dia.
                        </>
                      ) : (
                        'O valor total cai no gasto do dia e as parcelas vão direto para Contas a Pagar.'
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {showStatusField && (
              <div className={isPayableMode ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="paid">Pago / Recebido</option>
                  <option value="pending">Pendente</option>
                </select>
              </div>
            )}

            {isPayableMode && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Qtd. de Parcelas *
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={installments}
                  onChange={(e) => setInstallments(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
          </div>

          {isPayableMode && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Para 2 ou mais parcelas, os vencimentos dos próximos meses serão gerados automaticamente como "Pendente".
            </p>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-5 py-2 rounded-xl text-xs font-semibold text-white shadow-sm cursor-pointer ${
                isTransfer
                  ? 'bg-sky-600 hover:bg-sky-700'
                  : txMode === 'income'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {isTransfer
                ? 'Confirmar Transferência'
                : txMode === 'income'
                ? 'Salvar Receita'
                : 'Salvar Despesa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 2. MODAL DE BAIXA DE CONTA A PAGAR                                    */
/* ===================================================================== */
interface PayBillModalProps {
  tx: Transaction | null;
  accounts: Account[];
  transactions: Transaction[];
  onClose: () => void;
  onConfirmPay: (txId: string, accountId: string, paymentDate: string) => void;
}

export const PayBillModal: React.FC<PayBillModalProps> = ({
  tx,
  accounts,
  transactions,
  onClose,
  onConfirmPay,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [paymentDate, setPaymentDate] = useState(toISODate(new Date()));

  const selectableAccounts = accounts.filter(
    (a) => !a.archived || (tx?.targetType === 'account' && tx.targetId === a.id)
  );

  useEffect(() => {
    if (!tx) return;
    setPaymentDate(toISODate(new Date()));
    const activeAccounts = accounts.filter((a) => !a.archived);
    if (tx.targetType === 'account' && activeAccounts.some((a) => a.id === tx.targetId)) {
      setSelectedAccountId(tx.targetId);
    } else {
      setSelectedAccountId(activeAccounts[0]?.id || accounts[0]?.id || '');
    }
  }, [tx, accounts]);

  if (!tx) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId) return;
    onConfirmPay(tx.id, selectedAccountId, paymentDate);
  };

  return (
    <div
      id="payBillModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Baixar / Pagar Conta
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{tx.description}</p>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Vencimento: {formatDateBR(tx.date)}</span>
              <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">{formatBRL(tx.amount)}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              De qual conta saiu o pagamento? *
            </label>
            <select
              required
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {selectableAccounts.map((acc) => {
                const currentBal = getAccountCurrentBalance(acc.id, accounts, transactions);
                return (
                  <option key={acc.id} value={acc.id}>
                    {acc.archived ? `${acc.name} (Arquivada)` : acc.name} (Saldo: {formatBRL(currentBal)})
                  </option>
                );
              })}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              O valor será debitado automaticamente do saldo da conta selecionada.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Data do Pagamento
            </label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Confirmar Baixa
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 3. MODAL DE CONTA BANCÁRIA (COM CHAVE PIX & PREVIEW DE QR CODE)       */
/* ===================================================================== */
interface AccountModalProps {
  isOpen: boolean;
  editingAccount: Account | null;
  onClose: () => void;
  onSave: (account: Account, isEdit: boolean) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  editingAccount,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState('Conta Corrente');
  const [initialBalance, setInitialBalance] = useState('0');
  const [pixKey, setPixKey] = useState('');
  const [color, setColor] = useState('#4f46e5');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingAccount) {
      setName(editingAccount.name);
      setType(editingAccount.type);
      setInitialBalance(String(editingAccount.initialBalance));
      setPixKey(editingAccount.pixKey || '');
      setColor(editingAccount.color);
    } else {
      setName('');
      setType('Conta Corrente');
      setInitialBalance('0');
      setPixKey('');
      setColor('#4f46e5');
    }
  }, [isOpen, editingAccount]);

  useEffect(() => {
    if (isOpen && pixKey.trim() && previewCanvasRef.current) {
      const payload = buildPixEMVPayload(pixKey.trim(), name.trim() || '3K FINANCE');
      renderQRCodeToCanvas(previewCanvasRef.current, payload, 60);
    }
  }, [isOpen, pixKey, name]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        id: editingAccount ? editingAccount.id : generateId('acc'),
        name: name.trim(),
        type,
        initialBalance: parseFloat(initialBalance) || 0,
        pixKey: pixKey.trim(),
        color,
        archived: editingAccount?.archived ?? false,
      },
      !!editingAccount
    );
  };

  return (
    <div
      id="accountModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            {editingAccount ? 'Editar Conta' : 'Nova Conta'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nome da Conta *
            </label>
            <input
              type="text"
              required
              maxLength={VALIDATION_LIMITS.ACCOUNT_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: PicPay, C6 Bank, Nubank..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Conta Corrente">Conta Corrente</option>
                <option value="Carteira">Carteira / Dinheiro</option>
                <option value="Investimentos">Investimentos</option>
                <option value="Poupança">Poupança</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Saldo Inicial (R$)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              <PixIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" /> Chave Pix (gera QR Code no card)
            </label>
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.PIX_KEY_MAX}
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="CPF, CNPJ, E-mail, Telefone ou Chave Aleatória"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            {pixKey.trim() && (
              <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex items-center gap-3">
                <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0">
                  <canvas ref={previewCanvasRef} width={60} height={60} className="block" />
                </div>
                <div className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">QR Code Pix pronto!</p>
                  <p className="truncate">Ele ficará visível no canto inferior direito do card desta conta.</p>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Cor de Identificação
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 p-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              Salvar Conta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 3B. MODAL AMPLIADO DE QR CODE PIX DA CONTA                            */
/* ===================================================================== */
interface PixZoomModalProps {
  account: Account | null;
  onClose: () => void;
  onShowToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const PixZoomModal: React.FC<PixZoomModalProps> = ({ account, onClose, onShowToast }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const payload = account?.pixKey ? buildPixEMVPayload(account.pixKey, account.name) : '';

  useEffect(() => {
    if (account && payload && canvasRef.current) {
      renderQRCodeToCanvas(canvasRef.current, payload, 200);
    }
  }, [account, payload]);

  if (!account || !account.pixKey) return null;

  const copyText = (text: string, msg: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => onShowToast(msg))
      .catch(() => onShowToast('Não foi possível copiar automaticamente.', 'error'));
  };

  return (
    <div
      id="pixQrZoomModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xs w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6 text-center space-y-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <PixIcon className="w-3.5 h-3.5" /> Receber via Pix
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h3 className="font-bold text-base text-slate-900 dark:text-white">{account.name}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all select-all">{account.pixKey}</p>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 inline-block mx-auto shadow-xs">
          <canvas ref={canvasRef} width={200} height={200} className="block" />
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => copyText(account.pixKey!, 'Chave Pix copiada para a área de transferência!')}
            className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copiar Chave Pix
          </button>
          <button
            type="button"
            onClick={() => copyText(payload, 'Código Pix Copia e Cola copiado!')}
            className="w-full py-2 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" /> Copiar Código Pix (Copia e Cola)
          </button>
        </div>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 4. MODAL DE CARTÃO DE CRÉDITO                                         */
/* ===================================================================== */
interface CardModalProps {
  isOpen: boolean;
  editingCard: CreditCard | null;
  onClose: () => void;
  onSave: (card: CreditCard, isEdit: boolean) => void;
  onShowToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CardModal: React.FC<CardModalProps> = ({
  isOpen,
  editingCard,
  onClose,
  onSave,
  onShowToast,
}) => {
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [color, setColor] = useState('#7c3aed');

  useEffect(() => {
    if (!isOpen) return;
    if (editingCard) {
      setName(editingCard.name);
      setLimit(String(editingCard.limit));
      setClosingDay(String(editingCard.closingDay));
      setDueDay(String(editingCard.dueDay));
      setColor(editingCard.color);
    } else {
      setName('');
      setLimit('');
      setClosingDay('');
      setDueDay('');
      setColor('#7c3aed');
    }
  }, [isOpen, editingCard]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLimit = parseFloat(limit);
    const parsedClosing = parseInt(closingDay, 10);
    const parsedDue = parseInt(dueDay, 10);

    if (!name.trim() || isNaN(parsedLimit) || parsedLimit <= 0) {
      onShowToast('Informe um nome e limite válido.', 'error');
      return;
    }

    onSave(
      {
        id: editingCard ? editingCard.id : generateId('card'),
        name: name.trim(),
        limit: parsedLimit,
        closingDay: parsedClosing,
        dueDay: parsedDue,
        color,
        archived: editingCard?.archived ?? false,
      },
      !!editingCard
    );
  };

  return (
    <div
      id="cardModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            {editingCard ? 'Editar Cartão' : 'Novo Cartão de Crédito'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nome do Cartão *
            </label>
            <input
              type="text"
              required
              maxLength={VALIDATION_LIMITS.CARD_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Nubank Ultravioleta, XP Visa..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Limite Total (R$) *
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="5000.00"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dia de Fechamento *
              </label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
                placeholder="Ex: 25"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dia de Vencimento *
              </label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Ex: 5"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Cor do Cartão
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 p-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            />
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white cursor-pointer"
            >
              Salvar Cartão
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 5. MODAL DE CATEGORIA                                                 */
/* ===================================================================== */
interface CategoryModalProps {
  isOpen: boolean;
  editingCategory: Category | null;
  onClose: () => void;
  onSave: (category: Category, isEdit: boolean) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  editingCategory,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [icon, setIcon] = useState('utensils');
  const [color, setColor] = useState('#6366f1');

  useEffect(() => {
    if (!isOpen) return;
    if (editingCategory) {
      setName(editingCategory.name);
      setType(editingCategory.type);
      setIcon(normalizeCategoryIconKey(editingCategory.icon));
      setColor(editingCategory.color);
    } else {
      setName('');
      setType('expense');
      setIcon('utensils');
      setColor('#6366f1');
    }
  }, [isOpen, editingCategory]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        id: editingCategory ? editingCategory.id : generateId('cat'),
        name: name.trim(),
        type,
        icon,
        color,
        archived: editingCategory?.archived ?? false,
      },
      !!editingCategory
    );
  };

  return (
    <div
      id="categoryModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nome da Categoria *
            </label>
            <input
              type="text"
              required
              maxLength={VALIDATION_LIMITS.CATEGORY_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Assinaturas, Pets, Viagens..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Ícone</label>
              <div className="flex items-center gap-2">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: color }}
                >
                  <CategoryIcon icon={icon} className="w-4 h-4" />
                </div>
                <select
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CATEGORY_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Cor</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-10 p-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              Salvar Categoria
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 6. MODAL DE CONFIRMAÇÃO CUSTOMIZADO                                   */
/* ===================================================================== */
interface ConfirmModalProps {
  confirmState: ConfirmState | null;
  onResult: (ok: boolean) => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ confirmState, onResult }) => {
  if (!confirmState) return null;

  return (
    <div
      id="confirmModal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">{confirmState.title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{confirmState.message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => onResult(false)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onResult(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
};

/* ===================================================================== */
/* 7. TOAST CONTAINER                                                    */
/* ===================================================================== */
export const ToastContainer: React.FC<{ toasts: ToastItem[] }> = ({ toasts }) => {
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-slate-800 dark:bg-slate-700 text-white',
  };

  const renderIcon = (type: ToastItem['type']) => {
    if (type === 'success') return <CheckCircle2 className="w-4 h-4 shrink-0" />;
    if (type === 'error') return <AlertCircle className="w-4 h-4 shrink-0" />;
    return <Info className="w-4 h-4 shrink-0" />;
  };

  return (
    <div id="toastContainer" className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold transition-all duration-300 ${
            colors[toast.type] || colors.info
          }`}
        >
          {renderIcon(toast.type)}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
};
