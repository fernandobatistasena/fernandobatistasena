import React from 'react';
import { Cloud, Database, ExternalLink, Loader2, LogIn, Moon, Rocket, Sun } from 'lucide-react';
import { APP_BRAND } from '../config/platform';
import { GoogleIcon } from './Icons';

interface AuthScreenProps {
  onSignIn: () => void;
  onSignInRedirect?: () => void;
  isSigningIn: boolean;
  errorMsg: string | null;
  showOpenInNewTabHint?: boolean;
  hasLocalDataToMigrate: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onSignIn,
  onSignInRedirect,
  isSigningIn,
  errorMsg,
  showOpenInNewTabHint = false,
  hasLocalDataToMigrate,
  isDark,
  onToggleTheme,
}) => {
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '#';
  const logoUrl = `${import.meta.env.BASE_URL}assets/aistudio/3k_finance_b0c68614.jpeg`;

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

      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xl p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-40 h-40 rounded-3xl bg-white border border-slate-200/80 dark:border-slate-700/70 shadow-sm overflow-hidden flex items-center justify-center">
            <img
              src={logoUrl}
              alt={APP_BRAND.name}
              className="w-full h-full object-cover origin-center scale-[1.45]"
            />
          </div>
          <div>
            <h1 className="sr-only">{APP_BRAND.name}</h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Gestão Financeira Inteligente na Nuvem
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-start gap-2.5">
            <Cloud className="w-4 h-4 text-sky-500 mt-0.5 shrink-0" />
            <span>Sincronização automática em tempo real entre computador e celular.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Rocket className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
            <span>Primeiro acesso automático: entre com seu Gmail para criar seu ambiente na hora.</span>
          </div>
        </div>

        {hasLocalDataToMigrate && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <Database className="w-4 h-4 mt-0.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Encontramos lançamentos locais neste navegador. Ao entrar pela primeira vez, eles serão importados para sua
              nuvem automaticamente.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 space-y-2.5">
            <p>{errorMsg}</p>
            {showOpenInNewTabHint && (
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir em nova aba para entrar</span>
              </a>
            )}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onSignIn}
            className="w-full py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-indigo-600/25 flex items-center justify-center gap-3 transition-all cursor-pointer"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Conectando...</span>
              </>
            ) : (
              <>
                <GoogleIcon className="w-4 h-4" />
                <span>Entrar com Gmail (Google)</span>
              </>
            )}
          </button>

          {onSignInRedirect && (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignInRedirect}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Usar login na mesma página (caso o pop-up não abra)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
