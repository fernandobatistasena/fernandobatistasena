import React, { useState } from 'react';
import { AllowedEmail, SharedSystem } from '../types';
import { isMasterOwnerEmail, isValidEmailFormat, normalizeEmail } from '../utils/validation';

interface UsersViewProps {
  masterOwnerEmail: string;
  sharedSystems: SharedSystem[];
  activeSystemId: string;
  allowedEmails: AllowedEmail[];
  onCreateSystem: (name: string) => Promise<SharedSystem | null>;
  onRenameSystem: (systemId: string, name: string) => Promise<boolean>;
  onDeleteSystem: (system: SharedSystem) => Promise<void>;
  onSelectActiveSystem: (systemId: string) => void;
  onAddAllowedEmail: (email: string, label: string, systemId: string) => Promise<boolean>;
  onUpdateAllowedEmailSystem: (entry: AllowedEmail, systemId: string) => Promise<void>;
  onToggleAllowedEmail: (entry: AllowedEmail) => Promise<void>;
  onDeleteAllowedEmail: (entry: AllowedEmail) => Promise<void>;
}

export const UsersView: React.FC<UsersViewProps> = ({
  masterOwnerEmail,
  sharedSystems,
  activeSystemId,
  allowedEmails,
  onCreateSystem,
  onRenameSystem,
  onDeleteSystem,
  onSelectActiveSystem,
  onAddAllowedEmail,
  onUpdateAllowedEmailSystem,
  onToggleAllowedEmail,
  onDeleteAllowedEmail,
}) => {
  const [newSystemName, setNewSystemName] = useState('');
  const [systemError, setSystemError] = useState<string | null>(null);
  const [isCreatingSystem, setIsCreatingSystem] = useState(false);

  const [editingSystemId, setEditingSystemId] = useState<string | null>(null);
  const [editingSystemName, setEditingSystemName] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newEmailSystemId, setNewEmailSystemId] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  const handleSubmitSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSystemName.trim();
    if (!trimmed) {
      setSystemError('Digite o nome do sistema ou grupo.');
      return;
    }
    if (sharedSystems.some((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setSystemError('Já existe um sistema com este nome.');
      return;
    }

    setSystemError(null);
    setIsCreatingSystem(true);
    try {
      const created = await onCreateSystem(trimmed);
      if (created) {
        setNewSystemName('');
        setNewEmailSystemId(created.id);
      }
    } finally {
      setIsCreatingSystem(false);
    }
  };

  const handleSaveRename = async (systemId: string) => {
    const trimmed = editingSystemName.trim();
    if (!trimmed) return;
    const ok = await onRenameSystem(systemId, trimmed);
    if (ok) {
      setEditingSystemId(null);
      setEditingSystemName('');
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(newEmail);
    if (!isValidEmailFormat(cleanEmail)) {
      setEmailError('Digite um endereço de e-mail válido.');
      return;
    }
    if (isMasterOwnerEmail(cleanEmail)) {
      setEmailError('O e-mail do proprietário master já possui acesso permanente a tudo.');
      return;
    }

    setEmailError(null);
    setIsSavingEmail(true);
    try {
      const ok = await onAddAllowedEmail(cleanEmail, newLabel.trim(), newEmailSystemId);
      if (ok) {
        setNewEmail('');
        setNewLabel('');
      }
    } finally {
      setIsSavingEmail(false);
    }
  };

  const getSystemName = (systemId: string) => {
    if (!systemId) return 'Individual (ambiente próprio)';
    return sharedSystems.find((s) => s.id === systemId)?.name || 'Sistema removido';
  };

  return (
    <section id="tab-users" className="tab-content space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Sistemas & Controle de Acesso (Gmail)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Crie sistemas compartilhados e amarre quais e-mails Gmail acessam os mesmos dados, isolados de outros grupos.
        </p>
      </div>

      {/* Card 1: Sistemas Compartilhados */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-layer-group"></i>
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sistemas / Ambientes Compartilhados
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                E-mails vinculados ao mesmo sistema compartilham contas, cartões, categorias e lançamentos.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
            {sharedSystems.length} sistema(s)
          </span>
        </div>

        <form onSubmit={handleSubmitSystem} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-9">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Nome do sistema (ex.: Talão da Massa, Empresa X, Casa)"
              value={newSystemName}
              onChange={(e) => {
                setNewSystemName(e.target.value);
                if (systemError) setSystemError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={isCreatingSystem}
              className="w-full h-full px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <i className={`fa-solid ${isCreatingSystem ? 'fa-spinner fa-spin' : 'fa-plus'}`}></i>
              <span>Criar Sistema</span>
            </button>
          </div>
        </form>

        {systemError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{systemError}</p>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
          {/* Ambiente Pessoal do Master */}
          <div className="px-3.5 py-3 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <i className="fa-solid fa-user-shield text-indigo-500 text-xs shrink-0"></i>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Meu Ambiente Pessoal
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  Exclusivo de {masterOwnerEmail}
                </p>
              </div>
            </div>
            {activeSystemId === '' ? (
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                Em uso agora
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelectActiveSystem('')}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold cursor-pointer"
              >
                Voltar para o Pessoal
              </button>
            )}
          </div>

          {sharedSystems.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
              Nenhum sistema compartilhado criado ainda. Crie um acima para amarrar 2 ou mais e-mails aos mesmos dados.
            </div>
          ) : (
            sharedSystems.map((sys) => {
              const linked = allowedEmails.filter((e) => e.systemId === sys.id);
              const isCurrent = activeSystemId === sys.id;
              const isEditing = editingSystemId === sys.id;

              return (
                <div
                  key={sys.id}
                  className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900"
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2 max-w-sm">
                        <input
                          type="text"
                          maxLength={80}
                          value={editingSystemName}
                          onChange={(e) => setEditingSystemName(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-indigo-400 text-xs text-slate-800 dark:text-slate-100 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(sys.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSystemId(null);
                            setEditingSystemName('');
                          }}
                          className="px-2 py-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{sys.name}</p>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {linked.length} e-mail(s) vinculado(s)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {linked.length > 0
                            ? linked.map((e) => e.email).join(', ')
                            : 'Nenhum Gmail vinculado ainda — selecione este sistema abaixo.'}
                        </p>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isCurrent ? (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          Em uso agora
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectActiveSystem(sys.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Acessar dados
                        </button>
                      )}

                      <button
                        type="button"
                        title="Renomear sistema"
                        onClick={() => {
                          setEditingSystemId(sys.id);
                          setEditingSystemName(sys.name);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <i className="fa-solid fa-pen text-xs"></i>
                      </button>

                      <button
                        type="button"
                        title="Excluir sistema"
                        onClick={() => void onDeleteSystem(sys)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <i className="fa-solid fa-trash text-xs"></i>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Card 2: E-mails Gmail Liberados */}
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
                Escolha em qual sistema cada Gmail vai entrar. Qualquer outro Gmail será bloqueado.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
            {allowedEmails.filter((item) => item.active).length + 1} liberado(s)
          </span>
        </div>

        <form onSubmit={handleSubmitEmail} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <input
              type="email"
              required
              maxLength={128}
              placeholder="ex.: fsenaanalytics@gmail.com"
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              maxLength={60}
              placeholder="Nome / identificação (opcional)"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Sistema vinculado"
              value={newEmailSystemId}
              onChange={(e) => setNewEmailSystemId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="">Individual (ambiente próprio)</option>
              {sharedSystems.map((sys) => (
                <option key={sys.id} value={sys.id}>
                  Sistema: {sys.name}
                </option>
              ))}
            </select>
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
                <p className="text-[11px] text-slate-400">
                  Proprietário Master — ambiente pessoal + acesso a todos os sistemas
                </p>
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
                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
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
                    <p className="text-[11px] text-slate-400 truncate">
                      {entry.label ? `${entry.label} · ` : ''}
                      {getSystemName(entry.systemId)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={`Sistema de ${entry.email}`}
                    value={entry.systemId}
                    onChange={(e) => void onUpdateAllowedEmailSystem(entry, e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="">Individual (próprio)</option>
                    {sharedSystems.map((sys) => (
                      <option key={sys.id} value={sys.id}>
                        {sys.name}
                      </option>
                    ))}
                  </select>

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
