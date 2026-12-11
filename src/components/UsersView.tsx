import React, { useState } from 'react';
import { AllowedEmail } from '../types';
import { isMasterOwnerEmail, isValidEmailFormat, normalizeEmail } from '../utils/validation';

interface UsersViewProps {
  masterOwnerEmail: string;
  allowedEmails: AllowedEmail[];
  onAddAllowedEmail: (email: string, label: string) => Promise<boolean>;
  onToggleAllowedEmail: (entry: AllowedEmail) => Promise<void>;
  onDeleteAllowedEmail: (entry: AllowedEmail) => Promise<void>;
}

export const UsersView: React.FC<UsersViewProps> = ({
  masterOwnerEmail,
  allowedEmails,
  onAddAllowedEmail,
  onToggleAllowedEmail,
  onDeleteAllowedEmail,
}) => {
  const [newEmail, setNewEmail] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(newEmail);
    if (!isValidEmailFormat(cleanEmail)) {
      setEmailError('Digite um endereço de e-mail válido.');
      return;
    }
    if (isMasterOwnerEmail(cleanEmail)) {
      setEmailError('O e-mail do proprietário master já possui acesso permanente.');
      return;
    }

    setEmailError(null);
    setIsSavingEmail(true);
    try {
      const ok = await onAddAllowedEmail(cleanEmail, newLabel.trim());
      if (ok) {
        setNewEmail('');
        setNewLabel('');
      }
    } finally {
      setIsSavingEmail(false);
    }
  };

  return (
    <section id="tab-users" className="tab-content space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Controle de Acesso (Gmail)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Libere ou bloqueie quais contas Google (Gmail) podem acessar o sistema. O próprio e-mail autenticado já funciona como usuário.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-envelope-circle-check"></i>
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                E-mails Gmail Liberados para Acesso
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Qualquer outro Gmail que tentar entrar será bloqueado automaticamente.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
            {allowedEmails.filter((item) => item.active).length + 1} liberado(s)
          </span>
        </div>

        <form onSubmit={handleSubmitEmail} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <input
              type="email"
              required
              maxLength={128}
              placeholder="ex.: pessoa@gmail.com"
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              maxLength={60}
              placeholder="Nome / identificação (opcional)"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSavingEmail}
              className="w-full h-full px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <i className={`fa-solid ${isSavingEmail ? 'fa-spinner fa-spin' : 'fa-plus'}`}></i>
              <span>Liberar</span>
            </button>
          </div>
        </form>

        {emailError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{emailError}</p>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <i className="fa-solid fa-crown text-amber-500 text-xs shrink-0"></i>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{masterOwnerEmail}</p>
                <p className="text-[11px] text-slate-400">Proprietário Master — acesso permanente</p>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              Master
            </span>
          </div>

          {allowedEmails.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
              Nenhum outro Gmail liberado além do proprietário master.
            </div>
          ) : (
            allowedEmails.map((entry) => (
              <div
                key={entry.email}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <i
                    className={`fa-solid ${
                      entry.active ? 'fa-circle-check text-emerald-500' : 'fa-ban text-rose-500'
                    } text-xs shrink-0`}
                  ></i>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {entry.email}
                    </p>
                    {entry.label && (
                      <p className="text-[11px] text-slate-400 truncate">{entry.label}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      entry.active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                    }`}
                  >
                    {entry.active ? 'Liberado' : 'Bloqueado'}
                  </span>

                  <button
                    type="button"
                    onClick={() => void onToggleAllowedEmail(entry)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {entry.active ? 'Bloquear' : 'Liberar'}
                  </button>

                  <button
                    type="button"
                    title="Remover da lista"
                    onClick={() => void onDeleteAllowedEmail(entry)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <i className="fa-solid fa-trash text-xs"></i>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
