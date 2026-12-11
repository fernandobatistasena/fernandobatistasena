import React, { useState } from 'react';
import { AppState } from '../types';
import {
  formatBRL,
  formatDateBR,
  getTargetName,
  getTransactionsForMonth,
  resolveTransactionAuthor,
  toISODate,
} from '../utils/finance';

interface PayablesViewProps {
  appState: AppState;
  selectedMonth: number;
  selectedYear: number;
  isAdmin?: boolean;
  onAddPayable: () => void;
  onDeleteAllOpen: () => void;
  onOpenPayBill: (txId: string) => void;
  onReversePayment: (txId: string) => void;
  onEditTransaction: (txId: string) => void;
  onDeleteTransaction: (txId: string) => void;
}

export const PayablesView: React.FC<PayablesViewProps> = ({
  appState,
  selectedMonth,
  selectedYear,
  isAdmin = true,
  onAddPayable,
  onDeleteAllOpen,
  onOpenPayBill,
  onReversePayment,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [allPeriods, setAllPeriods] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');

  const todayStr = toISODate(new Date());
  const pendingCountTotal = appState.transactions.filter(
    (tx) => tx.type === 'expense' && !tx.isTransfer && tx.status === 'pending'
  ).length;

  const allExpensesInScope = (
    allPeriods
      ? appState.transactions.filter((tx) => tx.type === 'expense' && !tx.isInstallmentParent && !tx.isTransfer)
      : getTransactionsForMonth(appState.transactions, selectedMonth, selectedYear).filter(
          (tx) => tx.type === 'expense' && !tx.isInstallmentParent && !tx.isTransfer
        )
  ).filter((tx) => userFilter === 'all' || tx.createdByProfileId === userFilter);

  let openTotal = 0;
  let openCount = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  let upcomingTotal = 0;
  let upcomingCount = 0;
  let paidTotal = 0;
  let paidCount = 0;

  allExpensesInScope.forEach((tx) => {
    const amt = Number(tx.amount);
    if (tx.status === 'pending') {
      openTotal += amt;
      openCount++;
      if (tx.date <= todayStr) {
        overdueTotal += amt;
        overdueCount++;
      } else {
        upcomingTotal += amt;
        upcomingCount++;
      }
    } else if (tx.status === 'paid') {
      paidTotal += amt;
      paidCount++;
    }
  });

  const filtered = allExpensesInScope
    .filter((tx) => {
      if (search.trim() && !tx.description.toLowerCase().includes(search.trim().toLowerCase())) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (tx.status === 'pending' && statusFilter !== 'paid') {
        if (urgencyFilter === 'overdue' && tx.date > todayStr) return false;
        if (urgencyFilter === 'upcoming' && tx.date <= todayStr) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (statusFilter === 'paid') return b.date.localeCompare(a.date);
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return a.status === 'pending' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });

  return (
    <section id="tab-payables" className="tab-content space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Contas a Pagar</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gerencie vencimentos em aberto, parcelas de cartão, realize baixas escolhendo a conta pagadora ou estorne
            pagamentos
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {pendingCountTotal > 0 && isAdmin && (
            <button
              id="deleteAllOpenPayablesBtn"
              type="button"
              onClick={onDeleteAllOpen}
              className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-rose-600 text-slate-700 hover:text-white dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-rose-600 dark:hover:text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors shadow-xs"
            >
              <i className="fa-solid fa-trash-can"></i> Excluir Todas em Aberto
            </button>
          )}
          <button
            type="button"
            onClick={onAddPayable}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs"
          >
            <i className="fa-solid fa-plus"></i> Nova Conta a Pagar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total em Aberto</span>
          <p id="kpiPayablesTotal" className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {formatBRL(openTotal)}
          </p>
          <p id="kpiPayablesCount" className="text-[11px] text-slate-500 mt-1">
            {openCount} conta(s) em aberto
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-rose-500">Vencidas / Vence Hoje</span>
          <p id="kpiPayablesOverdue" className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {formatBRL(overdueTotal)}
          </p>
          <p id="kpiPayablesOverdueCount" className="text-[11px] text-slate-500 mt-1">
            {overdueCount} conta(s) vencida(s) ou hoje
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">A Vencer (Futuras)</span>
          <p id="kpiPayablesUpcoming" className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {formatBRL(upcomingTotal)}
          </p>
          <p id="kpiPayablesUpcomingCount" className="text-[11px] text-slate-500 mt-1">
            {upcomingCount} conta(s) a vencer
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Total Pago
          </span>
          <p id="kpiPayablesPaid" className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatBRL(paidTotal)}
          </p>
          <p id="kpiPayablesPaidCount" className="text-[11px] text-slate-500 mt-1">
            {paidCount} conta(s) baixada(s)
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input
              type="text"
              id="payablesSearch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conta a pagar..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            id="payablesStatusFilter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm font-medium rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="pending">Em Aberto (Pendentes)</option>
            <option value="paid">Contas Pagas</option>
            <option value="all">Todas (Abertas + Pagas)</option>
          </select>

          <select
            id="payablesUrgencyFilter"
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value)}
            disabled={statusFilter === 'paid'}
            className={`px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
              statusFilter === 'paid' ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            <option value="all">Qualquer Vencimento</option>
            <option value="overdue">Somente Vencidas / Hoje</option>
            <option value="upcoming">Somente a Vencer</option>
          </select>

          {appState.profiles.length > 1 && (
            <select
              aria-label="Filtrar por usuário"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Todos os Usuários</option>
              {appState.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Usuário: {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-xl shrink-0">
          <input
            type="checkbox"
            id="payablesAllPeriods"
            checked={allPeriods}
            onChange={(e) => setAllPeriods(e.target.checked)}
            className="rounded text-indigo-600 focus:ring-indigo-500"
          />
          <span>Mostrar todos os meses</span>
        </label>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Vencimento / Data</th>
                <th className="py-3.5 px-4">Situação</th>
                <th className="py-3.5 px-4">Descrição</th>
                <th className="py-3.5 px-4">Categoria</th>
                <th className="py-3.5 px-4">Conta / Cartão</th>
                <th className="py-3.5 px-4 text-right">Valor</th>
                <th className="py-3.5 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody id="payablesTableBody" className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((tx) => {
                const cat = appState.categories.find((c) => c.id === tx.categoryId) || {
                  name: 'Sem Categoria',
                  icon: 'fa-tag',
                  color: '#64748b',
                };
                const isPaid = tx.status === 'paid';
                const isOverdue = !isPaid && tx.date < todayStr;
                const isDueToday = !isPaid && tx.date === todayStr;
                const author = resolveTransactionAuthor(tx, appState.profiles);

                return (
                  <tr key={tx.id} className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors">
                    <td
                      className={`py-3.5 px-4 whitespace-nowrap text-xs font-bold ${
                        isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {formatDateBR(tx.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {isPaid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <i className="fa-solid fa-circle-check"></i> Paga
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                          <i className="fa-solid fa-circle-exclamation"></i> Atrasada
                        </span>
                      ) : isDueToday ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                          <i className="fa-solid fa-bell"></i> Vence Hoje
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          <i className="fa-regular fa-clock"></i> A Vencer
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{tx.description}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        {tx.recurrenceTag && (
                          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                            <i className="fa-solid fa-repeat mr-1"></i>
                            {tx.recurrenceTag}
                          </span>
                        )}
                        {author && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: author.color }}
                            ></span>
                            {author.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium"
                        style={{ backgroundColor: `${cat.color}18`, color: cat.color }}
                      >
                        <i className={`fa-solid ${cat.icon} text-[10px]`}></i> {cat.name}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                      {getTargetName(tx, appState.accounts, appState.cards)}
                    </td>
                    <td
                      className={`py-3.5 px-4 whitespace-nowrap text-right font-bold ${
                        isPaid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatBRL(tx.amount)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {isPaid ? (
                          <button
                            type="button"
                            onClick={() => onReversePayment(tx.id)}
                            title="Estornar pagamento (voltar para Pendente)"
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-semibold transition-colors inline-flex items-center gap-1 shadow-xs"
                          >
                            <i className="fa-solid fa-rotate-left"></i> Estornar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenPayBill(tx.id)}
                            title="Dar baixa e escolher conta pagadora"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors inline-flex items-center gap-1 shadow-xs"
                          >
                            <i className="fa-solid fa-check"></i> Pagar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx.id)}
                          title="Editar"
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors"
                        >
                          <i className="fa-solid fa-pen text-xs"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          title="Excluir"
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <i className="fa-solid fa-trash text-xs"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div id="emptyPayablesState" className="py-12 text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-3 text-xl">
              <i className="fa-solid fa-check-double"></i>
            </div>
            <h3 className="font-semibold text-slate-800 dark:text-slate-200">Nenhuma conta encontrada neste filtro</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">Altere o filtro de situação ou cadastre uma nova conta a pagar.</p>
            <button
              type="button"
              onClick={onAddPayable}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              + Nova Conta a Pagar
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
