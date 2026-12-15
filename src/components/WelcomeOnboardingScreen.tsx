import React, { useState } from 'react';
import { ArrowRight, Loader2, Moon, Sun } from 'lucide-react';
import { APP_BRAND } from '../config/platform';
import { CompanyRole } from '../types';
import { formatPhoneInput, isValidPhone, VALIDATION_LIMITS } from '../utils/validation';

interface WelcomeOnboardingScreenProps {
  userEmail: string;
  initialName: string;
  initialPhone: string;
  companyName: string | null;
  role: CompanyRole;
  isNewSelfOnboard?: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onComplete: (name: string, phone: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const WelcomeOnboardingScreen: React.FC<WelcomeOnboardingScreenProps> = ({
  userEmail,
  initialName,
  initialPhone,
  companyName,
  role,
  isNewSelfOnboard = false,
  isDark,
  onToggleTheme,
  onComplete,
  onSignOut,
}) => {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone ? formatPhoneInput(initialPhone) : '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const logoUrl = `${import.meta.env.BASE_URL}assets/aistudio/3k_finance_b0c68614.jpeg`;
  const isAdmin = role === 'admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Por favor, informe seu nome.');
      return;
    }
    if (!isValidPhone(phone)) {
      setErrorMsg('Informe um número de celular válido com DDD (ex.: (11) 99999-9999).');
      return;
    }

    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onComplete(cleanName, phone.trim());
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar seus dados. Tente novamente.'
      );
      setIsSaving(false);
    }
  };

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
          <div className="w-24 h-24 rounded-3xl bg-white border border-slate-200/80 dark:border-slate-700/70 shadow-sm overflow-hidden flex items-center justify-center">
            <img
              src={logoUrl}
              alt={APP_BRAND.name}
              className="w-full h-full object-cover origin-center scale-[1.45]"
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Boas-vindas ao {APP_BRAND.name}!
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {isNewSelfOnboard
                ? 'Primeiro acesso! Informe seu nome e celular para criar seu ambiente como Administrador:'
                : isAdmin
                ? `Seu ambiente${companyName ? ` (${companyName})` : ''} já está criado como Administrador. Confirme seus dados para começar:`
                : `Seu acesso${companyName ? ` à empresa ${companyName}` : ''} já está liberado. Complete seus dados para entrar:`}
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Conta Gmail conectada
            </p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">
              {userEmail}
            </p>
            {companyName && (
              <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold truncate mt-0.5">
                {companyName}
              </p>
            )}
          </div>
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
              isAdmin
                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
            }`}
          >
            {isAdmin ? 'Administrador' : 'Acesso Liberado'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="onboardingNameInput"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Nome *
            </label>
            <input
              id="onboardingNameInput"
              type="text"
              required
              autoFocus
              maxLength={VALIDATION_LIMITS.EMAIL_LABEL_MAX}
              placeholder="Seu nome completo"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="onboardingPhoneInput"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Celular *
            </label>
            <input
              id="onboardingPhoneInput"
              type="tel"
              required
              maxLength={VALIDATION_LIMITS.PHONE_MAX}
              placeholder="(00) 00000-0000"
              value={phone}
              onChange={(e) => {
                setPhone(formatPhoneInput(e.target.value));
                if (errorMsg) setErrorMsg(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Preparando seu ambiente...</span>
              </>
            ) : (
              <>
                <span>Acessar Meu Ambiente</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="text-center pt-1">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSignOut()}
            className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            Entrar com outra conta Google
          </button>
        </div>
      </div>
    </div>
  );
};
