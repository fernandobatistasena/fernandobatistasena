import React from 'react';
import { Info, Loader2, Lock, Moon, Sun } from 'lucide-react';
import { APP_BRAND } from '../config/platform';
import { AccessDeniedReason } from '../types';
import { GoogleIcon } from './Icons';

interface AccessDeniedScreenProps {
  userEmail: string | null;
  reason: AccessDeniedReason;
  isSwitching: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
}

export const AccessDeniedScreen: React.FC<AccessDeniedScreenProps> = ({
  userEmail,
  reason,
  isSwitching,
  isDark,
  onToggleTheme,
  onSwitchAccount,
  onSignOut,
}) => {
  const logoUrl = `${import.meta.env.BASE_URL}assets/aistudio/3k_finance_b0c68614.jpeg`;

  const description =
    reason === 'system-disabled'
      ? 'O acesso desta empresa está temporariamente suspenso pelo administrador da plataforma.'
      : reason === 'disabled'
      ? 'Este e-mail Gmail está temporariamente bloqueado pelo administrador.'
      : reason === 'unverified'
      ? 'Sua conta Google precisa ter um e-mail verificado para acessar este aplicativo.'
      : `Este e-mail Gmail ainda não foi liberado para acessar o ${APP_BRAND.name}.`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 relative">
      <button
        type="button"
        title="Alternar Tema"
        onClick={onToggleTheme}
        className="absolute top-5 right-5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-colors"
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xl p-8 space-y-6 text-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-24 h-24 rounded-3xl bg-white border border-slate-200/80 dark:border-slate-700/70 shadow-sm overflow-hidden flex items-center justify-center">
            <img
              src={logoUrl}
              alt={APP_BRAND.name}
              className="w-full h-full object-cover origin-center scale-[1.45]"
            />
          </div>

          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Acesso Restrito</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
          </div>
        </div>

        {userEmail && (
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-xs">
            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Conta conectada</p>
            <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 break-all">{userEmail}</p>
          </div>
        )}

        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 text-left">
          <Info className="w-4 h-4 mt-0.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            Solicite ao proprietário do sistema a liberação deste Gmail ou entre utilizando outra conta Google autorizada.
          </span>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isSwitching}
            onClick={onSwitchAccount}
            className="w-full py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-indigo-600/25 flex items-center justify-center gap-2.5 transition-all cursor-pointer"
          >
            {isSwitching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Abrindo seleção de conta...</span>
              </>
            ) : (
              <>
                <GoogleIcon className="w-4 h-4" />
                <span>Entrar com outro Gmail</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isSwitching}
            onClick={onSignOut}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            Sair desta conta
          </button>
        </div>
      </div>
    </div>
  );
};
