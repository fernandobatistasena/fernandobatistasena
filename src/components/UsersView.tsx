import React, { useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  Crown,
  Loader2,
  MailCheck,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AllowedEmail, CompanyRole, PlatformAdmin, SharedSystem } from '../types';
import { isBootstrapMasterEmail } from '../config/platform';
import { isValidEmailFormat, normalizeEmail } from '../utils/validation';

interface UsersViewProps {
  isMasterOwner: boolean;
  userEmail: string;
  masterOwnerEmail: string;
  sharedSystems: SharedSystem[];
  activeSystemId: string;
  currentCompanyName: string | null;
  allowedEmails: AllowedEmail[];
  platformAdmins?: PlatformAdmin[];
  onCreateSystem: (name: string, adminEmail?: string, adminLabel?: string) => Promise<SharedSystem | null>;
  onRenameSystem: (systemId: string, name: string) => Promise<boolean>;
  onToggleSystemActive: (system: SharedSystem) => Promise<void>;
  onDeleteSystem: (system: SharedSystem) => Promise<void>;
  onSelectActiveSystem: (systemId: string) => void;
  onAddAllowedEmail: (
    email: string,
    label: string,
    systemId: string,
    role: CompanyRole
  ) => Promise<boolean>;
  onUpdateAllowedEmailSystem: (entry: AllowedEmail, systemId: string) => Promise<void>;
  onUpdateAllowedEmailRole: (entry: AllowedEmail, role: CompanyRole) => Promise<void>;
  onToggleAllowedEmail: (entry: AllowedEmail) => Promise<void>;
  onDeleteAllowedEmail: (entry: AllowedEmail) => Promise<void>;
  onAddPlatformAdmin?: (email: string, label: string) => Promise<boolean>;
  onTogglePlatformAdmin?: (admin: PlatformAdmin) => Promise<void>;
  onDeletePlatformAdmin?: (admin: PlatformAdmin) => Promise<void>;
}

export const UsersView: React.FC<UsersViewProps> = ({
  isMasterOwner,
  userEmail,
  masterOwnerEmail,
  sharedSystems,
  activeSystemId,
  currentCompanyName,
  allowedEmails,
  platformAdmins = [],
  onCreateSystem,
  onRenameSystem,
  onToggleSystemActive,
  onDeleteSystem,
  onSelectActiveSystem,
  onAddAllowedEmail,
  onUpdateAllowedEmailSystem,
  onUpdateAllowedEmailRole,
  onToggleAllowedEmail,
  onDeleteAllowedEmail,
  onAddPlatformAdmin,
  onTogglePlatformAdmin,
  onDeletePlatformAdmin,
}) => {
  // Master: Create company form state
  const [newSystemName, setNewSystemName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [systemError, setSystemError] = useState<string | null>(null);
  const [isCreatingSystem, setIsCreatingSystem] = useState(false);

  // Master: Rename company inline state
  const [editingSystemId, setEditingSystemId] = useState<string | null>(null);
  const [editingSystemName, setEditingSystemName] = useState('');

  // Master & Admin: Add user email form state
  const [newEmail, setNewEmail] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newEmailSystemId, setNewEmailSystemId] = useState('');
  const [newEmailRole, setNewEmailRole] = useState<CompanyRole>('admin');
  const [companyFilterId, setCompanyFilterId] = useState<string>('all');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  // Master: Platform Admins form state
  const [newMasterEmail, setNewMasterEmail] = useState('');
  const [newMasterLabel, setNewMasterLabel] = useState('');
  const [masterError, setMasterError] = useState<string | null>(null);
  const [isSavingMaster, setIsSavingMaster] = useState(false);

  const normalizedCurrentUser = normalizeEmail(userEmail);

  const isAnyPlatformAdminEmail = (candidateEmail: string): boolean => {
    const clean = normalizeEmail(candidateEmail);
    if (!clean) return false;
    if (isBootstrapMasterEmail(clean)) return true;
    return platformAdmins.some((admin) => admin.email === clean);
  };

  const filteredMasterEmails = useMemo(() => {
    if (companyFilterId === 'all') return allowedEmails;
    if (companyFilterId === 'individual') return allowedEmails.filter((e) => !e.systemId);
    return allowedEmails.filter((e) => e.systemId === companyFilterId);
  }, [allowedEmails, companyFilterId]);

  const handleSubmitSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSystemName.trim();
    if (!trimmed) {
      setSystemError('Digite o nome da empresa ou cliente.');
      return;
    }
    if (sharedSystems.some((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setSystemError('Já existe uma empresa com este nome.');
      return;
    }

    const cleanAdminEmail = normalizeEmail(newAdminEmail);
    if (cleanAdminEmail) {
      if (!isValidEmailFormat(cleanAdminEmail)) {
        setSystemError('Digite um e-mail Gmail válido para o administrador principal.');
        return;
      }
      if (isAnyPlatformAdminEmail(cleanAdminEmail)) {
        setSystemError('Um e-mail Master da plataforma não deve ser cadastrado como administrador de cliente.');
        return;
      }
    }

    setSystemError(null);
    setIsCreatingSystem(true);
    try {
      const created = await onCreateSystem(trimmed, cleanAdminEmail || undefined, newAdminLabel.trim());
      if (created) {
        setNewSystemName('');
        setNewAdminEmail('');
        setNewAdminLabel('');
        setNewEmailSystemId(created.id);
        setNewEmailRole('member');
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
      setEmailError('Digite um endereço de e-mail Gmail válido.');
      return;
    }

    if (isAnyPlatformAdminEmail(cleanEmail)) {
      setEmailError(
        isMasterOwner
          ? 'Este e-mail já é Master da plataforma e possui acesso permanente.'
          : 'Este e-mail não está disponível para vínculo nesta empresa.'
      );
      return;
    }

    if (!isMasterOwner) {
      const existingInCompany = allowedEmails.find((item) => item.email === cleanEmail);
      if (existingInCompany && existingInCompany.role === 'admin') {
        setEmailError('Este e-mail já é Administrador desta empresa.');
        return;
      }
    }

    const targetSystemId = isMasterOwner ? newEmailSystemId : activeSystemId;
    const targetRole: CompanyRole = isMasterOwner
      ? targetSystemId
        ? newEmailRole
        : 'member'
      : 'member';

    setEmailError(null);
    setIsSavingEmail(true);
    try {
      const ok = await onAddAllowedEmail(cleanEmail, newLabel.trim(), targetSystemId, targetRole);
      if (ok) {
        setNewEmail('');
        setNewLabel('');
      }
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleSubmitMasterAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddPlatformAdmin) return;
    const clean = normalizeEmail(newMasterEmail);
    if (!isValidEmailFormat(clean)) {
      setMasterError('Digite um e-mail Gmail válido.');
      return;
    }
    if (isBootstrapMasterEmail(clean)) {
      setMasterError('O proprietário bootstrap já é Master permanente.');
      return;
    }
    if (allowedEmails.some((entry) => entry.email === clean)) {
      setMasterError('Este e-mail já está vinculado como usuário de uma empresa. Remova-o da lista de clientes primeiro.');
      return;
    }

    setMasterError(null);
    setIsSavingMaster(true);
    try {
      const ok = await onAddPlatformAdmin(clean, newMasterLabel.trim());
      if (ok) {
        setNewMasterEmail('');
        setNewMasterLabel('');
      }
    } finally {
      setIsSavingMaster(false);
    }
  };

  const getSystemName = (systemId: string) => {
    if (!systemId) return 'Individual (ambiente próprio)';
    return sharedSystems.find((s) => s.id === systemId)?.name || 'Empresa removida';
  };

  // ============================================================================
  // VISÃO DO ADMINISTRADOR DA EMPRESA (CLIENTE) — NÃO EXIBE MASTER NEM OUTRAS EMPRESAS
  // ============================================================================
  if (!isMasterOwner) {
    const activeMembersCount = allowedEmails.filter((item) => item.active).length;

    return (
      <section id="tab-users" className="tab-content space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Usuários — {currentCompanyName || 'Minha Empresa'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Libere e gerencie os e-mails Gmail da sua equipe e familiares com acesso aos dados desta empresa.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Usuários Secundários Autorizados
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Todos os usuários desta lista acessam exclusivamente os dados de {currentCompanyName || 'sua empresa'}.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
              {activeMembersCount} ativo(s)
            </span>
          </div>

          <form onSubmit={handleSubmitEmail} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5">
              <input
                type="email"
                required
                maxLength={128}
                placeholder="E-mail Gmail (ex.: esposa@gmail.com)"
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
                placeholder="Nome / função (ex.: Esposa, Financeiro)"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isSavingEmail}
                className="w-full h-full px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                {isSavingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>Adicionar Usuário</span>
              </button>
            </div>
          </form>

          {emailError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{emailError}</p>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
            {allowedEmails.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-slate-400 text-center">
                Nenhum usuário encontrado nesta empresa.
              </div>
            ) : (
              allowedEmails.map((entry) => {
                const isAdmin = entry.role === 'admin';
                const isSelf = entry.email === normalizedCurrentUser;

                return (
                  <div
                    key={entry.email}
                    className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isAdmin ? (
                        <Shield className="w-4 h-4 text-indigo-500 shrink-0" />
                      ) : entry.active ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Ban className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {entry.email}
                          </p>
                          {isSelf && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              Você
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isAdmin
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {isAdmin ? 'Administrador' : 'Secundário'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {entry.label || (isAdmin ? 'Administrador Principal da Empresa' : 'Usuário Secundário')}
                          {entry.phone ? ` · ${entry.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    {isAdmin ? (
                      <span className="text-[10px] font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 self-start sm:self-auto">
                        Acesso Principal
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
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

                        {entry.systemId && entry.onboardingCompleted ? (
                          <button
                            type="button"
                            aria-disabled="true"
                            title="Exclusão bloqueada: usuário com vínculo ativo. Use Bloquear."
                            onClick={() => void onDeleteAllowedEmail(entry)}
                            className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Remover usuário"
                            onClick={() => void onDeleteAllowedEmail(entry)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    );
  }

  // ============================================================================
  // VISÃO MASTER (DESENVOLVEDOR / PROPRIETÁRIO DA PLATAFORMA)
  // ============================================================================
  const additionalPlatformAdmins = platformAdmins.filter((a) => !isBootstrapMasterEmail(a.email));

  return (
    <section id="tab-users" className="tab-content space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Empresas & Controle de Acesso
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Novos clientes que entrarem com Google pela primeira vez criam seu próprio ambiente de Administrador automaticamente pelo Onboard. Acompanhe, gerencie ou suspenda empresas e acessos abaixo.
        </p>
      </div>

      {/* Card 1: Empresas / Clientes */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Empresas / Clientes (Bancos Isolados)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Não é necessário pré-liberar clientes: o primeiro acesso pelo Onboard já cria a empresa como Administrador. Você também pode criar ou ajustar empresas manualmente aqui.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
            {sharedSystems.length} empresa(s)
          </span>
        </div>

        <form onSubmit={handleSubmitSystem} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Nome da empresa (ex.: Empresa do Thales)"
              value={newSystemName}
              onChange={(e) => {
                setNewSystemName(e.target.value);
                if (systemError) setSystemError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="email"
              maxLength={128}
              placeholder="Gmail do Administrador Principal (opcional)"
              value={newAdminEmail}
              onChange={(e) => {
                setNewAdminEmail(e.target.value);
                if (systemError) setSystemError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              maxLength={60}
              placeholder="Nome do Admin"
              value={newAdminLabel}
              onChange={(e) => setNewAdminLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isCreatingSystem}
              className="w-full h-full px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {isCreatingSystem ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>Criar Empresa</span>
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
              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Meu Ambiente Pessoal (Master)
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  Exclusivo de {userEmail || masterOwnerEmail} — invisível para clientes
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
            <div className="px-3.5 py-4 text-xs text-slate-400 text-center">
              Nenhuma empresa criada ainda. Preencha o nome acima e o Gmail do administrador principal para começar.
            </div>
          ) : (
            sharedSystems.map((sys) => {
              const linked = allowedEmails.filter((e) => e.systemId === sys.id);
              const admins = linked.filter((e) => e.role === 'admin');
              const members = linked.filter((e) => e.role !== 'admin');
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
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              sys.active
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                            }`}
                          >
                            {sys.active ? 'Ativa' : 'Suspensa'}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {linked.length} usuário(s)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {admins.length > 0
                            ? `Admin: ${admins
                                .map((a) =>
                                  `${a.label ? `${a.label} (${a.email})` : a.email}${a.phone ? ` · ${a.phone}` : ''}`
                                )
                                .join(', ')}`
                            : 'Sem administrador principal definido'}
                          {members.length > 0 ? ` · ${members.length} secundário(s)` : ''}
                        </p>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                        onClick={() => void onToggleSystemActive(sys)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          sys.active
                            ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                            : 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10'
                        }`}
                      >
                        {sys.active ? 'Suspender' : 'Reativar'}
                      </button>

                      <button
                        type="button"
                        title="Renomear empresa"
                        onClick={() => {
                          setEditingSystemId(sys.id);
                          setEditingSystemName(sys.name);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {linked.length > 0 ? (
                        <button
                          type="button"
                          aria-disabled="true"
                          title={`Exclusão bloqueada: possui ${linked.length} usuário(s) vinculado(s). Use Suspender.`}
                          onClick={() => void onDeleteSystem(sys)}
                          className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Excluir empresa (apenas se não houver movimentações)"
                          onClick={() => void onDeleteSystem(sys)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Card 2: Usuários por Empresa */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Usuários Gmail por Empresa
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Vincule cada Gmail à empresa correta e defina se é Administrador Principal ou Usuário Secundário.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <select
              aria-label="Filtrar por empresa"
              value={companyFilterId}
              onChange={(e) => setCompanyFilterId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="all">Todas ({allowedEmails.length})</option>
              {sharedSystems.map((sys) => (
                <option key={sys.id} value={sys.id}>
                  {sys.name} ({allowedEmails.filter((e) => e.systemId === sys.id).length})
                </option>
              ))}
              <option value="individual">
                Sem empresa ({allowedEmails.filter((e) => !e.systemId).length})
              </option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSubmitEmail} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-3">
            <input
              type="email"
              required
              maxLength={128}
              placeholder="ex.: cliente@gmail.com"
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
              placeholder="Nome / identificação"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Empresa vinculada"
              value={newEmailSystemId}
              onChange={(e) => setNewEmailSystemId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="">Individual</option>
              {sharedSystems.map((sys) => (
                <option key={sys.id} value={sys.id}>
                  {sys.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Nível de acesso"
              value={newEmailSystemId ? newEmailRole : 'member'}
              disabled={!newEmailSystemId}
              onChange={(e) => setNewEmailRole(e.target.value === 'admin' ? 'admin' : 'member')}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 disabled:opacity-60 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="admin">Admin Principal</option>
              <option value="member">Secundário</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSavingEmail}
              className="w-full h-full px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {isSavingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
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
              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{masterOwnerEmail}</p>
                <p className="text-[11px] text-slate-400">
                  Proprietário Master (Bootstrap) — invisível nas listas dos clientes
                </p>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              Master
            </span>
          </div>

          {filteredMasterEmails.length === 0 ? (
            <div className="px-3.5 py-4 text-xs text-slate-400 text-center">
              Nenhum e-mail encontrado neste filtro.
            </div>
          ) : (
            filteredMasterEmails.map((entry) => (
              <div
                key={entry.email}
                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {entry.active ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Ban className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {entry.email}
                      </p>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          entry.role === 'admin'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {entry.role === 'admin' ? 'Admin' : 'Secundário'}
                      </span>
                      {entry.onboardingCompleted && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                          Onboard OK
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {entry.label ? `${entry.label} · ` : ''}
                      {entry.phone ? `${entry.phone} · ` : ''}
                      {getSystemName(entry.systemId)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={`Empresa de ${entry.email}`}
                    value={entry.systemId}
                    onChange={(e) => void onUpdateAllowedEmailSystem(entry, e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="">Individual</option>
                    {sharedSystems.map((sys) => (
                      <option key={sys.id} value={sys.id}>
                        {sys.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Nível de ${entry.email}`}
                    value={entry.systemId ? entry.role : 'member'}
                    disabled={!entry.systemId}
                    onChange={(e) =>
                      void onUpdateAllowedEmailRole(entry, e.target.value === 'admin' ? 'admin' : 'member')
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Secundário</option>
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

                  {(entry.systemId && (entry.role === 'admin' || entry.onboardingCompleted)) ? (
                    <button
                      type="button"
                      aria-disabled="true"
                      title="Exclusão bloqueada: usuário vinculado a uma empresa. Desvincule ou bloqueie."
                      onClick={() => void onDeleteAllowedEmail(entry)}
                      className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      title="Remover da lista"
                      onClick={() => void onDeleteAllowedEmail(entry)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Card 3: Administradores da Plataforma (Master) */}
      {onAddPlatformAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Administradores da Plataforma (Master)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Delegue acesso global de gestão da plataforma a sócios ou equipe técnica sem depender apenas da variável de ambiente.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 self-start sm:self-auto">
              {additionalPlatformAdmins.filter((a) => a.active).length + 1} Master(s)
            </span>
          </div>

          <form onSubmit={handleSubmitMasterAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5">
              <input
                type="email"
                required
                maxLength={128}
                placeholder="E-mail Google do novo Master"
                value={newMasterEmail}
                onChange={(e) => {
                  setNewMasterEmail(e.target.value);
                  if (masterError) setMasterError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="sm:col-span-4">
              <input
                type="text"
                maxLength={60}
                placeholder="Nome / função (ex.: Sócio, CTO)"
                value={newMasterLabel}
                onChange={(e) => setNewMasterLabel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isSavingMaster}
                className="w-full h-full px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                {isSavingMaster ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Adicionar Master</span>
              </button>
            </div>
          </form>

          {masterError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{masterError}</p>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{masterOwnerEmail}</p>
                  <p className="text-[11px] text-slate-400">Proprietário Bootstrap (permanente)</p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                Bootstrap
              </span>
            </div>

            {additionalPlatformAdmins.map((admin) => {
              const isSelf = admin.email === normalizedCurrentUser;
              return (
                <div
                  key={admin.email}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck
                      className={`w-4 h-4 shrink-0 ${admin.active ? 'text-amber-500' : 'text-slate-400'}`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {admin.email}
                        </p>
                        {isSelf && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            Você
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {admin.label || 'Master da Plataforma'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                        admin.active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                      }`}
                    >
                      {admin.active ? 'Ativo' : 'Suspenso'}
                    </span>

                    {!isSelf && onTogglePlatformAdmin && (
                      <button
                        type="button"
                        onClick={() => void onTogglePlatformAdmin(admin)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {admin.active ? 'Suspender' : 'Reativar'}
                      </button>
                    )}

                    {!isSelf && onDeletePlatformAdmin && (
                      <button
                        type="button"
                        title="Remover Master"
                        onClick={() => void onDeletePlatformAdmin(admin)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
