import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  CalendarCheck,
  CalendarX,
  ChevronDown,
  CreditCard,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Account, AppState } from '../types';
import { formatBRL, formatDateBR, getAccountCurrentBalance, getCardStats } from '../utils/finance';
import { countAccountRelationships, countCardRelationships } from '../utils/integrity';
import { buildPixEMVPayload, renderQRCodeToCanvas } from '../utils/pix';
import { PixIcon } from './Icons';

interface PixQrCanvasProps {
  pixKey: string;
  accountName: string;
  size: number;
  id?: string;
}

const PixQrCanvas: React.FC<PixQrCanvasProps> = ({ pixKey, accountName, size, id }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (canvasRef.current && pixKey.trim()) {
      const payload = buildPixEMVPayload(pixKey, accountName);
      renderQRCodeToCanvas(canvasRef.current, payload, size);
    }
  }, [pixKey, accountName, size]);

  return <canvas ref={canvasRef} id={id} width={size} height={size} className="block rounded-xs" />;
};

interface AccountsCardsViewProps {
  appState: AppState;
  selectedMonth: number;
  selectedYear: number;
  onOpenTransferModal: () => void;
  onOpenAccountModal: (accId?: string) => void;
  onArchiveAccount?: (accId: string) => void;
  onDeleteAccount: (accId: string) => void;
  onReactivateAccount?: (accId: string) => void;
  onOpenPixZoomModal: (acc: Account) => void;
  onOpenCardModal: (cardId?: string) => void;
  onArchiveCard?: (cardId: string) => void;
  onDeleteCard: (cardId: string) => void;
  onReactivateCard?: (cardId: string) => void;
}

export const AccountsCardsView: React.FC<AccountsCardsViewProps> = ({
  appState,
  selectedMonth,
  selectedYear,
  onOpenTransferModal,
  onOpenAccountModal,
  onArchiveAccount,
  onDeleteAccount,
  onReactivateAccount,
  onOpenPixZoomModal,
  onOpenCardModal,
  onArchiveCard,
  onDeleteCard,
  onReactivateCard,
}) => {
  const [showArchivedAccounts, setShowArchivedAccounts] = useState(false);
  const [showArchivedCards, setShowArchivedCards] = useState(false);

  const activeAccounts = appState.accounts.filter((a) => !a.archived);
  const archivedAccounts = appState.accounts.filter((a) => a.archived);
  const activeCards = appState.cards.filter((c) => !c.archived);
  const archivedCards = appState.cards.filter((c) => c.archived);

  return (
    <section id="tab-accounts" className="tab-content space-y-6">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Contas Bancárias & Carteiras</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saldos atualizados automaticamente pelos lançamentos, transferências e QR Code Pix rápido
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenTransferModal}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" /> Transferir entre Contas
            </button>
            <button
              type="button"
              onClick={() => onOpenAccountModal()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nova Conta
            </button>
          </div>
        </div>

        <div id="accountsGrid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeAccounts.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-400">
              Nenhuma conta bancária ativa cadastrada.
            </div>
          ) : (
            activeAccounts.map((acc) => {
              const bal = getAccountCurrentBalance(acc.id, appState.accounts, appState.transactions);
              const hasPix = !!(acc.pixKey && acc.pixKey.trim());
              const linkedCount = countAccountRelationships(acc.id, appState.transactions);
              const hasTxs = linkedCount > 0;

              return (
                <div
                  key={acc.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4 relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: acc.color }}></div>
                  <div className="flex items-start justify-between pl-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {acc.type}
                      </span>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white mt-0.5">{acc.name}</h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Editar conta"
                        onClick={() => onOpenAccountModal(acc.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {hasTxs ? (
                        <>
                          {onArchiveAccount && (
                            <button
                              type="button"
                              title={`Arquivar conta (${linkedCount} lançamento(s) vinculado(s) preservados)`}
                              onClick={() => onArchiveAccount(acc.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-disabled="true"
                            title={`Exclusão bloqueada: possui ${linkedCount} lançamento(s) vinculado(s)`}
                            onClick={() => onDeleteAccount(acc.id)}
                            className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          title="Excluir conta"
                          onClick={() => onDeleteAccount(acc.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="pl-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block">Saldo Atual</span>
                      <span
                        className={`text-xl font-extrabold ${
                          bal >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600'
                        }`}
                      >
                        {formatBRL(bal)}
                      </span>
                      {hasPix && (
                        <span
                          className="text-[10px] text-slate-400 flex items-center gap-1 truncate mt-1 max-w-[160px]"
                          title={acc.pixKey}
                        >
                          <PixIcon className="w-3 h-3 text-teal-600 shrink-0" />
                          <span className="truncate">{acc.pixKey}</span>
                        </span>
                      )}
                    </div>

                    {hasPix ? (
                      <button
                        type="button"
                        onClick={() => onOpenPixZoomModal(acc)}
                        title={`Clique para ampliar ou copiar Chave Pix: ${acc.pixKey}`}
                        className="group flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-slate-200 dark:border-slate-700 shadow-xs hover:ring-2 hover:ring-teal-500 transition-all shrink-0 cursor-pointer"
                      >
                        <PixQrCanvas id={`qr_acc_${acc.id}`} pixKey={acc.pixKey!} accountName={acc.name} size={64} />
                        <span className="text-[9px] font-bold uppercase tracking-wider text-teal-600 group-hover:text-teal-700 flex items-center gap-0.5">
                          <PixIcon className="w-2.5 h-2.5" /> Pix
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenAccountModal(acc.id)}
                        title="Cadastrar chave Pix nesta conta"
                        className="w-[74px] h-[74px] rounded-xl border border-dashed border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 flex flex-col items-center justify-center gap-1 text-[10px] text-slate-400 hover:text-teal-600 transition-colors shrink-0 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                        <span className="font-medium leading-tight text-center">+ Pix QR</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {archivedAccounts.length > 0 && (
          <div className="bg-white/70 dark:bg-slate-900/70 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowArchivedAccounts((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Archive className="w-3.5 h-3.5 text-amber-500" />
                Contas Arquivadas ({archivedAccounts.length})
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showArchivedAccounts ? 'rotate-180' : ''}`}
              />
            </button>
            {showArchivedAccounts && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {archivedAccounts.map((acc) => {
                  const bal = getAccountCurrentBalance(acc.id, appState.accounts, appState.transactions);
                  return (
                    <div
                      key={acc.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs opacity-85"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: acc.color }}
                        ></span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {acc.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {acc.type} · Saldo preservado: {formatBRL(bal)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {onReactivateAccount && (
                          <button
                            type="button"
                            onClick={() => onReactivateAccount(acc.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Reativar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Cartões de Crédito</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Controle de limite disponível, fechamento e fatura do mês selecionado
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCardModal()}
            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <CreditCard className="w-4 h-4" /> Novo Cartão
          </button>
        </div>

        <div id="cardsGrid" className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeCards.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-400">
              Nenhum cartão de crédito ativo cadastrado.
            </div>
          ) : (
            activeCards.map((card) => {
              const stats = getCardStats(card, appState.transactions, selectedMonth, selectedYear);
              const usedPct = card.limit > 0 ? Math.min(100, Math.round((stats.totalUsed / card.limit) * 100)) : 0;
              const linkedCount = countCardRelationships(card.id, appState.transactions);
              const hasTxs = linkedCount > 0;

              return (
                <div
                  key={card.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col"
                >
                  <div
                    className="p-5 text-white relative"
                    style={{ background: `linear-gradient(135deg, ${card.color}, #1e1b4b)` }}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2.5">
                        <CreditCard className="w-5 h-5 opacity-90" />
                        <h3 className="font-bold text-base">{card.name}</h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Editar cartão"
                          onClick={() => onOpenCardModal(card.id)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {hasTxs ? (
                          <>
                            {onArchiveCard && (
                              <button
                                type="button"
                                title={`Arquivar cartão (${linkedCount} lançamento(s) vinculado(s) preservados)`}
                                onClick={() => onArchiveCard(card.id)}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-amber-500/80 text-white cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-disabled="true"
                              title={`Exclusão bloqueada: possui ${linkedCount} lançamento(s) vinculado(s)`}
                              onClick={() => onDeleteCard(card.id)}
                              className="p-1.5 rounded-lg bg-white/10 text-white/40 cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            title="Excluir cartão"
                            onClick={() => onDeleteCard(card.id)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="opacity-75 block text-[11px]">Fatura do Mês Selecionado</span>
                        <span className="text-xl font-extrabold tracking-tight">{formatBRL(stats.monthInvoiceTotal)}</span>
                      </div>
                      <div className="text-right">
                        <span className="opacity-75 block text-[11px]">Limite Disponível</span>
                        <span className="text-base font-bold text-emerald-300">{formatBRL(stats.available)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                        <span>
                          Limite Utilizado: {formatBRL(stats.totalUsed)} ({usedPct}%)
                        </span>
                        <span>Total: {formatBRL(card.limit)}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            usedPct >= 90 ? 'bg-rose-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${usedPct}%` }}
                        ></div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1">
                        <CalendarX className="w-3.5 h-3.5" /> Fechamento:{' '}
                        <strong>Dia {String(card.closingDay).padStart(2, '0')}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarCheck className="w-3.5 h-3.5" /> Vencimento:{' '}
                        <strong>Dia {String(card.dueDay).padStart(2, '0')}</strong>
                      </span>
                    </div>

                    <div className="pt-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Lançamentos nesta fatura ({stats.monthItems.length})
                      </p>
                      {stats.monthItems.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Sem compras nesta fatura.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                          {stats.monthItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/60 last:border-0"
                            >
                              <span className="truncate text-slate-700 dark:text-slate-300">
                                {formatDateBR(item.date).slice(0, 5)} - {item.description}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white shrink-0 ml-2">
                                {formatBRL(item.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {archivedCards.length > 0 && (
          <div className="bg-white/70 dark:bg-slate-900/70 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowArchivedCards((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Archive className="w-3.5 h-3.5 text-amber-500" />
                Cartões Arquivados ({archivedCards.length})
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showArchivedCards ? 'rotate-180' : ''}`}
              />
            </button>
            {showArchivedCards && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {archivedCards.map((card) => {
                  const stats = getCardStats(card, appState.transactions, selectedMonth, selectedYear);
                  return (
                    <div
                      key={card.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs opacity-85"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: card.color }}
                        ></span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {card.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Limite: {formatBRL(card.limit)} · Fatura do mês: {formatBRL(stats.monthInvoiceTotal)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {onReactivateCard && (
                          <button
                            type="button"
                            onClick={() => onReactivateCard(card.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Reativar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
