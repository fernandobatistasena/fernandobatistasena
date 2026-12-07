import React from 'react';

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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 relative">
      <button
        type="button"
        title="Alternar Tema"
        onClick={onToggleTheme}
        className="absolute top-5 right-5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-colors"
      >
        <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`}></i>
      </button>

      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xl p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-center shadow-xs p-2.5">
            <svg viewBox="0 0 100 100" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="fsenaAuthBlue" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#081b33" />
                  <stop offset="55%" stopColor="#134e8e" />
                  <stop offset="100%" stopColor="#2980b9" />
                </linearGradient>
                <linearGradient id="fsenaAuthSilver" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#64748b" />
                  <stop offset="50%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#f8fafc" />
                </linearGradient>
              </defs>
              <path d="M16 42 C22 27, 36 24, 66 24 L56 36 C36 36, 28 38, 24 44 Z" fill="url(#fsenaAuthBlue)" />
              <path d="M12 58 L46 58 L38 69 L8 69 Z" fill="url(#fsenaAuthBlue)" />
              <path d="M26 88 C38 74, 48 54, 56 36 L66 24 C59 48, 46 72, 26 88 Z" fill="url(#fsenaAuthBlue)" />
              <path
                d="M36 90 C56 76, 70 50, 77 22 L62 22 L89 8 L94 34 L85 26 C77 56, 61 80, 36 90 Z"
                fill="url(#fsenaAuthSilver)"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              FSENA <span className="text-sky-600 dark:text-sky-400 font-bold">FINANCE</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Controle Financeiro Pessoal na Nuvem
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-start gap-2.5">
            <i className="fa-solid fa-cloud text-sky-500 mt-0.5"></i>
            <span>Sincronização automática em tempo real entre computador e celular.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <i className="fa-solid fa-shield-halved text-emerald-500 mt-0.5"></i>
            <span>Seus lançamentos ficam salvos com segurança vinculados à sua conta Google.</span>
          </div>
        </div>

        {hasLocalDataToMigrate && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <i className="fa-solid fa-database mt-0.5 text-amber-600 dark:text-amber-400"></i>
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
                <i className="fa-solid fa-arrow-up-right-from-square"></i>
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
                <i className="fa-solid fa-spinner fa-spin"></i>
                <span>Conectando...</span>
              </>
            ) : (
              <>
                <i className="fa-brands fa-google text-base"></i>
                <span>Entrar com Google</span>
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
              <i className="fa-solid fa-arrow-right-to-bracket"></i>
              <span>Usar login na mesma página (caso o pop-up não abra)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
