import React from 'react';
import { AppState, UserProfile } from '../types';
import { formatBRL, getTransactionsForMonth, MONTH_NAMES_FULL } from '../utils/finance';

interface UsersViewProps {
  appState: AppState;
  activeProfile: UserProfile | null;
  selectedMonth: number;
  selectedYear: number;
  isAdmin: boolean;
  onAddProfile: () => void;
  onEditProfile: (profile: UserProfile) => void;
  onToggleProfileActive: (profile: UserProfile) => void;
  onDeleteProfile: (profile: UserProfile) => void;
  onSwitchToProfile: (profile: UserProfile) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UsersView: React.FC<UsersViewProps> = ({
  appState,
  activeProfile,
  selectedMonth,
  selectedYear,
  isAdmin,
  onAddProfile,
  onEditProfile,
  onToggleProfileActive,
  onDeleteProfile,
  onSwitchToProfile,
}) => {
  const monthTxs = getTransactionsForMonth(appState.transactions, selectedMonth, selectedYear).filter(
    (t) => !t.isInstallmentParent && !t.isTransfer
  );
  const activeAdminsCount = appState.profiles.filter((p) => p.role === 'admin' && p.active).length;
  const totalAdminsCount = appState.profiles.filter((p) => p.role === 'admin').length;

  return (
    <section id="tab-users" className="tab-content space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Controle de Usuários</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cadastre 2 ou mais pessoas para usar o sistema compartilhando a mesma conta Gmail com separação por usuário
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={onAddProfile}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 self-start sm:self-auto shadow-xs"
          >
            <i className="fa-solid fa-user-plus"></i> Novo Usuário
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 self-start sm:self-auto">
            <i className="fa-solid fa-lock"></i> Somente Administrador pode gerenciar usuários
          </span>
        )}
      </div>

      {/* Onboarding CTA quando ainda há apenas 1 usuário */}
      {appState.profiles.length < 2 && isAdmin && (
        <div className="p-5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 text-lg">
              <i className="fa-solid fa-users"></i>
            </div>
            <div>
              <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                Compartilhe este mesmo Gmail com uma 2ª pessoa
              </h3>
              <p className="text-xs text-indigo-900/80 dark:text-indigo-300/80 mt-0.5 leading-relaxed">
                Crie o perfil da segunda pessoa (ex.: cônjuge ou sócio). Ao entrar no sistema, cada pessoa escolhe seu
                perfil (com PIN opcional de 4 dígitos) e todos os gastos e entradas mostram quem lançou.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onAddProfile}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0 self-start sm:self-auto shadow-xs"
          >
            + Adicionar 2ª Pessoa
          </button>
        </div>
      )}

      {/* Cards dos Perfis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {appState.profiles.map((profile) => {
          const isCurrent = activeProfile?.id === profile.id;
          const isProfileAdmin = profile.role === 'admin';
          const isLastActiveAdmin = isProfileAdmin && profile.active && activeAdminsCount <= 1;
          const isLastAdmin = isProfileAdmin && totalAdminsCount <= 1;

          const profileTxs = monthTxs.filter((tx) => tx.createdByProfileId === profile.id);
          const monthIncome = profileTxs
            .filter((t) => t.type === 'income')
            .reduce((s, t) => s + Number(t.amount), 0);
          const monthExpense = profileTxs
            .filter((t) => t.type === 'expense')
            .reduce((s, t) => s + Number(t.amount), 0);

          return (
            <div
              key={profile.id}
              className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border shadow-xs space-y-4 transition-all ${
                isCurrent
                  ? 'border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-500/20'
                  : 'border-slate-200/80 dark:border-slate-800'
              } ${!profile.active ? 'opacity-70' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs"
                    style={{ backgroundColor: profile.avatarColor || '#4f46e5' }}
                  >
                    {getInitials(profile.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">{profile.name}</h3>
                      {isCurrent && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          Conectado agora
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          isProfileAdmin
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isProfileAdmin ? 'Administrador' : 'Usuário Padrão'}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          profile.active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {profile.active ? 'Ativo' : 'Desativado'}
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <i className={`fa-solid ${profile.pinHash ? 'fa-lock text-amber-500' : 'fa-lock-open'}`}></i>
                        {profile.pinHash ? 'PIN ativo' : 'Sem PIN'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Resumo mensal deste usuário */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Entradas ({MONTH_NAMES_FULL[selectedMonth].slice(0, 3)})
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    +{formatBRL(monthIncome)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Gastos ({MONTH_NAMES_FULL[selectedMonth].slice(0, 3)})
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    -{formatBRL(monthExpense)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Lançamentos</p>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                    {profileTxs.length} item(ns)
                  </p>
                </div>
              </div>

              {/* Ações */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  {!isCurrent && profile.active ? (
                    <button
                      type="button"
                      onClick={() => onSwitchToProfile(profile)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <i className="fa-solid fa-right-to-bracket"></i> Entrar neste perfil
                    </button>
                  ) : isCurrent ? (
                    <span className="text-[11px] font-medium text-slate-400">
                      Novos lançamentos sairão no nome de {profile.name}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-400">Perfil desativado para acesso</span>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditProfile(profile)}
                      title="Editar Usuário"
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <i className="fa-solid fa-pen mr-1"></i> Editar
                    </button>
                    <button
                      type="button"
                      disabled={isLastActiveAdmin}
                      onClick={() => onToggleProfileActive(profile)}
                      title={
                        isLastActiveAdmin
                          ? 'Mantenha pelo menos um administrador ativo'
                          : profile.active
                          ? 'Desativar usuário'
                          : 'Reativar usuário'
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className={`fa-solid ${profile.active ? 'fa-user-slash' : 'fa-user-check'} mr-1`}></i>
                      {profile.active ? 'Desativar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      disabled={isCurrent || isLastAdmin}
                      onClick={() => onDeleteProfile(profile)}
                      title={
                        isCurrent
                          ? 'Você não pode excluir o perfil em uso'
                          : isLastAdmin
                          ? 'Não é possível excluir o único administrador'
                          : 'Excluir usuário'
                      }
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fa-solid fa-trash text-xs"></i>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Explicação das permissões */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="space-y-1.5">
          <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <i className="fa-solid fa-shield-halved text-indigo-500"></i> Administrador
          </p>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
            Acesso total ao sistema: cria, edita, desativa ou exclui usuários, redefine PINs, limpa dados de demonstração,
            restaura backups JSON e executa exclusões em massa.
          </p>
        </div>
        <div className="space-y-1.5">
          <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <i className="fa-solid fa-user text-emerald-500"></i> Usuário Padrão
          </p>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
            Acesso completo às movimentações diárias: lança despesas, entradas, contas a pagar, cartões, transferências,
            baixas/estornos e exporta relatórios e planilhas em seu próprio nome.
          </p>
        </div>
      </div>
    </section>
  );
};
