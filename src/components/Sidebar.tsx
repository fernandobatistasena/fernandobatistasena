import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Landmark,
  LogOut,
  PieChart,
  Tags,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { APP_BRAND } from '../config/platform';
import { SharedSystem, TabName } from '../types';

interface SidebarProps {
  currentTab: TabName;
  onSelectTab: (tab: TabName) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  pendingPayablesCount: number;
  isMasterOwner: boolean;
  canManageUsers: boolean;
  usersBadgeCount: number;
  sharedSystems: SharedSystem[];
  activeSystemId: string;
  activeSystemName: string | null;
  onChangeActiveSystem: (systemId: string) => void;
  isSeedData: boolean;
  isEmptyData: boolean;
  onClearSeed: () => void;
  onRestoreSeed: () => void;
  userEmail?: string | null;
  userDisplayName?: string | null;
  userPhotoURL?: string | null;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpenMobile,
  onCloseMobile,
  pendingPayablesCount,
  isMasterOwner,
  canManageUsers,
  usersBadgeCount,
  sharedSystems,
  activeSystemId,
  activeSystemName,
  onChangeActiveSystem,
  isSeedData,
  isEmptyData,
  onClearSeed,
  onRestoreSeed,
  userEmail,
  userDisplayName,
  userPhotoURL,
  onLogout,
}) => {
  const navBtnClass = (tab: TabName, isPayables = false) => {
    const baseLayout = isPayables ? 'justify-between' : 'gap-3';
    if (currentTab === tab) {
      return `nav-btn w-full flex items-center ${baseLayout} px-4 py-3 rounded-xl text-sm font-semibold transition-all bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300`;
    }
    return `nav-btn w-full flex items-center ${baseLayout} px-4 py-3 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all`;
  };

  return (
    <>
      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transform ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 transition-transform duration-200 ease-in-out flex flex-col justify-between overflow-y-auto`}
      >
        <div>
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 dark:border-slate-700/70 overflow-hidden shadow-xs shrink-0">
                <img
                  src={`${import.meta.env.BASE_URL}assets/aistudio/3k_finance_b0c68614.jpeg`}
                  alt={APP_BRAND.name}
                  className="w-full h-full object-cover origin-[50%_29%] scale-[2.35]"
                />
              </div>
              <div className="leading-tight">
                <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white block">
                  {APP_BRAND.shortName}
                </span>
                <span className="block text-[10px] uppercase tracking-[0.22em] text-emerald-600 dark:text-emerald-400 font-bold -mt-0.5">
                  {APP_BRAND.subtitle}
                </span>
              </div>
            </div>
            <button
              id="closeSidebarBtn"
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Seletor de Sistema / Ambiente */}
          {isMasterOwner && sharedSystems.length > 0 && (
            <div className="px-4 pt-3 pb-1">
              <label
                htmlFor="activeSystemSelect"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Sistema Ativo
              </label>
              <select
                id="activeSystemSelect"
                value={activeSystemId}
                onChange={(e) => onChangeActiveSystem(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="">Meu Ambiente Pessoal</option>
                {sharedSystems.map((sys) => (
                  <option key={sys.id} value={sys.id}>
                    {sys.name}
                    {!sys.active ? ' (Suspensa)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isMasterOwner && activeSystemName && (
            <div className="px-4 pt-3 pb-1">
              <div className="px-3 py-2 rounded-xl bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                  Empresa Conectada
                </p>
                <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200 truncate mt-0.5">
                  {activeSystemName}
                </p>
              </div>
            </div>
          )}

          {/* Menu de Navegação */}
          <nav className="p-4 space-y-1.5" id="mainNav">
            <button type="button" onClick={() => onSelectTab('dashboard')} className={navBtnClass('dashboard')}>
              <PieChart className="w-4 h-4 shrink-0" />
              <span>Visão Geral</span>
            </button>
            <button type="button" onClick={() => onSelectTab('transactions')} className={navBtnClass('transactions')}>
              <TrendingDown className="w-4 h-4 shrink-0" />
              <span>Gastos do dia</span>
            </button>
            <button type="button" onClick={() => onSelectTab('income-entries')} className={navBtnClass('income-entries')}>
              <TrendingUp className="w-4 h-4 shrink-0" />
              <span>Entradas do dia</span>
            </button>
            <button type="button" onClick={() => onSelectTab('payables')} className={navBtnClass('payables', true)}>
              <span className="flex items-center gap-3">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Contas a Pagar</span>
              </span>
              {pendingPayablesCount > 0 && (
                <span
                  id="sidebarPayablesBadge"
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                >
                  {pendingPayablesCount}
                </span>
              )}
            </button>
            <button type="button" onClick={() => onSelectTab('accounts')} className={navBtnClass('accounts')}>
              <Landmark className="w-4 h-4 shrink-0" />
              <span>Contas & Cartões</span>
            </button>
            <button type="button" onClick={() => onSelectTab('transfers')} className={navBtnClass('transfers')}>
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Transferências</span>
            </button>
            <button type="button" onClick={() => onSelectTab('categories')} className={navBtnClass('categories')}>
              <Tags className="w-4 h-4 shrink-0" />
              <span>Categorias</span>
            </button>
            <button type="button" onClick={() => onSelectTab('reports')} className={navBtnClass('reports')}>
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Relatórios</span>
            </button>
            {canManageUsers && (
              <button type="button" onClick={() => onSelectTab('users')} className={navBtnClass('users', true)}>
                <span className="flex items-center gap-3">
                  {isMasterOwner ? <Building2 className="w-4 h-4 shrink-0" /> : <Users className="w-4 h-4 shrink-0" />}
                  <span>{isMasterOwner ? 'Empresas & Acessos' : 'Usuários'}</span>
                </span>
                {usersBadgeCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {usersBadgeCount}
                  </span>
                )}
              </button>
            )}
            <button type="button" onClick={() => onSelectTab('backup')} className={navBtnClass('backup')}>
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Exportar & Backup</span>
            </button>
          </nav>
        </div>

        {/* Rodapé Sidebar */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {isSeedData && (
            <div
              id="seedBanner"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/50 text-xs"
            >
              <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" /> Modo Demonstração
              </p>
              <p className="text-amber-700/90 dark:text-amber-400/80 mb-2 leading-relaxed">
                Dados fictícios carregados para teste.
              </p>
              <button
                id="clearSeedBtn"
                type="button"
                onClick={onClearSeed}
                className="w-full py-1.5 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium transition-colors text-center shadow-sm"
              >
                Limpar Dados de Exemplo
              </button>
            </div>
          )}

          {!isSeedData && isEmptyData && (
            <div id="restoreSeedBanner" className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs">
              <p className="text-slate-600 dark:text-slate-400 mb-2">Deseja popular novamente com dados fictícios?</p>
              <button
                id="restoreSeedBtn"
                type="button"
                onClick={onRestoreSeed}
                className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition-colors"
              >
                Carregar Dados de Exemplo
              </button>
            </div>
          )}

          {userEmail && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {userPhotoURL ? (
                  <img
                    src={userPhotoURL}
                    alt={userDisplayName || 'Usuário'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                    {(userDisplayName || userEmail || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {userDisplayName || 'Conta Google'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{userEmail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Sair da conta"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Nuvem Sincronizada
            </span>
            <span>{APP_BRAND.version}</span>
          </div>
        </div>
      </aside>

      {isOpenMobile && (
        <div
          id="sidebarBackdrop"
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 lg:hidden"
        />
      )}
    </>
  );
};
