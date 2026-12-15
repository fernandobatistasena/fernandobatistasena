import React, { useState } from 'react';
import { Archive, ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AppState } from '../types';
import { formatBRL, getTransactionsForMonth } from '../utils/finance';
import { countCategoryRelationships } from '../utils/integrity';
import { CategoryIcon } from './Icons';

interface CategoriesViewProps {
  appState: AppState;
  selectedMonth: number;
  selectedYear: number;
  onOpenCategoryModal: (catId?: string) => void;
  onArchiveCategory?: (catId: string) => void;
  onDeleteCategory: (catId: string) => void;
  onReactivateCategory?: (catId: string) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  appState,
  selectedMonth,
  selectedYear,
  onOpenCategoryModal,
  onArchiveCategory,
  onDeleteCategory,
  onReactivateCategory,
}) => {
  const [showArchived, setShowArchived] = useState(false);

  const monthTxs = getTransactionsForMonth(appState.transactions, selectedMonth, selectedYear);

  const totalByCat: Record<string, number> = {};
  monthTxs.forEach((tx) => {
    if (tx.isInstallmentParent || tx.isTransfer) return;
    totalByCat[tx.categoryId] = (totalByCat[tx.categoryId] || 0) + Number(tx.amount);
  });

  const activeCategories = appState.categories.filter((c) => !c.archived);
  const archivedCategories = appState.categories.filter((c) => c.archived);

  return (
    <section id="tab-categories" className="tab-content space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Categorias</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Gerencie suas categorias de receitas e despesas</p>
        </div>
        <button
          type="button"
          onClick={() => onOpenCategoryModal()}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 self-start sm:self-auto shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Nova Categoria
        </button>
      </div>

      <div id="categoriesGrid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {activeCategories.length === 0 ? (
          <div className="col-span-full p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-400">
            Nenhuma categoria ativa cadastrada.
          </div>
        ) : (
          activeCategories.map((cat) => {
            const monthTotal = totalByCat[cat.id] || 0;
            const isIncome = cat.type === 'income';
            const linkedCount = countCategoryRelationships(cat.id, appState.transactions);
            const hasTxs = linkedCount > 0;

            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm shadow-xs"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon icon={cat.icon} className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{cat.name}</h3>
                      <span
                        className={`text-[11px] font-medium ${
                          isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isIncome ? 'Receita' : 'Despesa'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Editar categoria"
                      onClick={() => onOpenCategoryModal(cat.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {hasTxs ? (
                      <>
                        {onArchiveCategory && (
                          <button
                            type="button"
                            title={`Arquivar categoria (${linkedCount} lançamento(s) vinculado(s))`}
                            onClick={() => onArchiveCategory(cat.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-disabled="true"
                          title={`Exclusão bloqueada: possui ${linkedCount} lançamento(s) vinculado(s)`}
                          onClick={() => onDeleteCategory(cat.id)}
                          className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        title="Excluir categoria"
                        onClick={() => onDeleteCategory(cat.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Movimentado no mês</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{formatBRL(monthTotal)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {archivedCategories.length > 0 && (
        <div className="bg-white/70 dark:bg-slate-900/70 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Archive className="w-3.5 h-3.5 text-amber-500" />
              Categorias Arquivadas ({archivedCategories.length})
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showArchived ? 'rotate-180' : ''}`} />
          </button>
          {showArchived && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {archivedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs opacity-85"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon icon={cat.icon} className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{cat.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {cat.type === 'income' ? 'Receita' : 'Despesa'} · No mês: {formatBRL(totalByCat[cat.id] || 0)}
                      </p>
                    </div>
                  </div>
                  {onReactivateCategory && (
                    <button
                      type="button"
                      onClick={() => onReactivateCategory(cat.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reativar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
