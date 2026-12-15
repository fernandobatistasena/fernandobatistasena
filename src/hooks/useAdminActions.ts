import { User } from 'firebase/auth';
import { isBootstrapMasterEmail } from '../config/platform';
import {
  createSharedSystemInCloud,
  deleteAllowedEmailFromCloud,
  deletePlatformAdminFromCloud,
  deleteSharedSystemInCloud,
  getSharedSystemMovementCountInCloud,
  renameSharedSystemInCloud,
  saveAllowedEmailToCloud,
  savePlatformAdminToCloud,
  toggleSharedSystemActiveInCloud,
  updateCompanyMemberInCloud,
} from '../services/firestoreSync';
import { AllowedEmail, CompanyRole, PlatformAdmin, SharedSystem } from '../types';
import { checkAllowedEmailDeletionIntegrity, checkSystemDeletionIntegrity } from '../utils/integrity';
import { isValidEmailFormat, MASTER_OWNER_EMAIL, normalizeEmail } from '../utils/validation';

interface UseAdminActionsParams {
  currentUser: User | null;
  isMasterOwner: boolean;
  canManageUsers: boolean;
  activeSystemId: string;
  allowedEmails: AllowedEmail[];
  sharedSystems: SharedSystem[];
  platformAdmins: PlatformAdmin[];
  setActiveSystemId: (id: string) => void;
  setBoundSystemName: (name: string | null) => void;
  clearRememberedSystem: (uid: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  showConfirm: (title: string, message: string) => Promise<boolean>;
  surfaceFatalError: (err: unknown) => void;
}

export function useAdminActions({
  currentUser,
  isMasterOwner,
  canManageUsers,
  activeSystemId,
  allowedEmails,
  sharedSystems,
  platformAdmins,
  setActiveSystemId,
  setBoundSystemName,
  clearRememberedSystem,
  showToast,
  showConfirm,
  surfaceFatalError,
}: UseAdminActionsParams) {
  const isPlatformAdminEmail = (candidateEmail: string): boolean => {
    const clean = normalizeEmail(candidateEmail);
    return isBootstrapMasterEmail(clean) || platformAdmins.some((a) => a.email === clean);
  };

  const handleCreateSystem = async (
    name: string,
    adminEmail?: string,
    adminLabel?: string
  ): Promise<SharedSystem | null> => {
    if (!currentUser || !isMasterOwner) return null;
    const cleanAdmin = normalizeEmail(adminEmail);
    if (cleanAdmin && (!isValidEmailFormat(cleanAdmin) || isPlatformAdminEmail(cleanAdmin))) {
      showToast('E-mail do administrador inválido ou reservado a Master da plataforma.', 'error');
      return null;
    }

    try {
      const created = await createSharedSystemInCloud(currentUser.uid, name);
      if (cleanAdmin) {
        const existing = allowedEmails.find((item) => item.email === cleanAdmin);
        await saveAllowedEmailToCloud(
          currentUser.uid,
          currentUser.email || MASTER_OWNER_EMAIL,
          cleanAdmin,
          adminLabel || existing?.label || '',
          created.id,
          'admin',
          true,
          !!existing
        );
        showToast(`Empresa "${created.name}" criada e ${cleanAdmin} definido como Administrador!`);
      } else {
        showToast(`Empresa "${created.name}" criada! Agora vincule o administrador abaixo.`);
      }
      return created;
    } catch (err) {
      surfaceFatalError(err);
      return null;
    }
  };

  const handleRenameSystem = async (systemId: string, name: string): Promise<boolean> => {
    if (!currentUser || !isMasterOwner) return false;
    try {
      await renameSharedSystemInCloud(systemId, name);
      if (activeSystemId === systemId) {
        setBoundSystemName(name);
      }
      showToast('Nome da empresa atualizado!');
      return true;
    } catch (err) {
      surfaceFatalError(err);
      return false;
    }
  };

  const handleToggleSystemActive = async (system: SharedSystem): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    const nextActive = !system.active;
    if (!nextActive) {
      const ok = await showConfirm(
        'Suspender Empresa',
        `Deseja suspender o acesso de "${system.name}"? Todos os usuários desta empresa ficarão temporariamente bloqueados até você reativar.`
      );
      if (!ok) return;
    }
    try {
      await toggleSharedSystemActiveInCloud(system.id, nextActive);
      showToast(
        nextActive ? `Empresa "${system.name}" reativada!` : `Empresa "${system.name}" suspensa.`,
        'info'
      );
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteSystem = async (system: SharedSystem): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    const preCheck = checkSystemDeletionIntegrity(system, allowedEmails, 0);
    if (!preCheck.allowed) {
      showToast(preCheck.reason, 'error');
      return;
    }

    try {
      const movementCount = await getSharedSystemMovementCountInCloud(system.id);
      const fullCheck = checkSystemDeletionIntegrity(system, allowedEmails, movementCount);
      if (!fullCheck.allowed) {
        showToast(fullCheck.reason, 'error');
        return;
      }

      const ok = await showConfirm(
        'Excluir Empresa',
        `Esta empresa não possui usuários nem movimentações vinculadas. Deseja excluir "${system.name}" permanentemente?`
      );
      if (!ok) return;

      await deleteSharedSystemInCloud(system.id, []);
      if (activeSystemId === system.id) {
        clearRememberedSystem(currentUser.uid);
        setActiveSystemId('');
      }
      showToast(`Empresa "${system.name}" excluída.`);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Exclusão bloqueada:')) {
        showToast(err.message, 'error');
        return;
      }
      surfaceFatalError(err);
    }
  };

  const handleAddAllowedEmail = async (
    email: string,
    label: string,
    systemId: string,
    role: CompanyRole
  ): Promise<boolean> => {
    if (!currentUser || !canManageUsers) return false;
    const normalized = normalizeEmail(email);
    if (isPlatformAdminEmail(normalized)) return false;

    const existing = allowedEmails.find((item) => item.email === normalized);

    if (isMasterOwner) {
      const targetSystemId = systemId;
      const targetRole: CompanyRole = targetSystemId ? role : 'member';
      try {
        await saveAllowedEmailToCloud(
          currentUser.uid,
          currentUser.email || MASTER_OWNER_EMAIL,
          normalized,
          label || existing?.label || '',
          targetSystemId,
          targetRole,
          true,
          !!existing
        );
        showToast(
          existing
            ? `Acesso de ${normalized} atualizado!`
            : `${normalized} liberado para acessar o sistema!`
        );
        return true;
      } catch (err) {
        surfaceFatalError(err);
        return false;
      }
    }

    if (!activeSystemId) return false;
    if (existing) {
      if (existing.role === 'admin') {
        showToast('Este e-mail já é Administrador desta empresa.', 'error');
        return false;
      }
      try {
        await updateCompanyMemberInCloud(normalized, label || existing.label, true);
        showToast(`Usuário ${normalized} atualizado e liberado!`);
        return true;
      } catch (err) {
        surfaceFatalError(err);
        return false;
      }
    }

    try {
      await saveAllowedEmailToCloud(
        currentUser.uid,
        currentUser.email || '',
        normalized,
        label,
        activeSystemId,
        'member',
        true,
        false
      );
      showToast(`${normalized} adicionado à equipe da empresa!`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        showToast(
          'Não foi possível adicionar este e-mail. Ele pode já estar vinculado a outra empresa.',
          'error'
        );
        return false;
      }
      surfaceFatalError(err);
      return false;
    }
  };

  const handleUpdateAllowedEmailSystem = async (
    entry: AllowedEmail,
    systemId: string
  ): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    const nextRole: CompanyRole = systemId ? entry.role : 'member';
    try {
      await saveAllowedEmailToCloud(
        currentUser.uid,
        currentUser.email || MASTER_OWNER_EMAIL,
        entry.email,
        entry.label,
        systemId,
        nextRole,
        entry.active,
        true
      );
      const sysName = systemId
        ? sharedSystems.find((s) => s.id === systemId)?.name || 'Empresa'
        : 'Individual';
      showToast(`${entry.email} vinculado a: ${sysName}`, 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleUpdateAllowedEmailRole = async (
    entry: AllowedEmail,
    role: CompanyRole
  ): Promise<void> => {
    if (!currentUser || !isMasterOwner || !entry.systemId) return;
    try {
      await saveAllowedEmailToCloud(
        currentUser.uid,
        currentUser.email || MASTER_OWNER_EMAIL,
        entry.email,
        entry.label,
        entry.systemId,
        role,
        entry.active,
        true
      );
      showToast(
        `${entry.email} definido como ${role === 'admin' ? 'Administrador Principal' : 'Usuário Secundário'}.`,
        'info'
      );
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleToggleAllowedEmail = async (entry: AllowedEmail): Promise<void> => {
    if (!currentUser || !canManageUsers) return;
    try {
      if (isMasterOwner) {
        await saveAllowedEmailToCloud(
          currentUser.uid,
          currentUser.email || MASTER_OWNER_EMAIL,
          entry.email,
          entry.label,
          entry.systemId,
          entry.role,
          !entry.active,
          true
        );
      } else {
        if (entry.role !== 'member') return;
        await updateCompanyMemberInCloud(entry.email, entry.label, !entry.active);
      }
      showToast(
        entry.active ? `Acesso de ${entry.email} bloqueado.` : `Acesso de ${entry.email} liberado!`,
        'info'
      );
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAllowedEmail = async (entry: AllowedEmail): Promise<void> => {
    if (!currentUser || !canManageUsers) return;
    if (!isMasterOwner && entry.role !== 'member') return;
    const integrity = checkAllowedEmailDeletionIntegrity(entry);
    if (!integrity.allowed) {
      showToast(integrity.reason, 'error');
      return;
    }

    const ok = await showConfirm(
      'Remover Usuário',
      `Deseja remover "${entry.email}" da lista? Esta conta Gmail não conseguirá mais entrar no sistema.`
    );
    if (!ok) return;
    try {
      await deleteAllowedEmailFromCloud(entry.email);
      showToast(`${entry.email} removido da lista de acesso.`);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Exclusão bloqueada:')) {
        showToast(err.message, 'error');
        return;
      }
      surfaceFatalError(err);
    }
  };

  const handleAddPlatformAdmin = async (email: string, label: string): Promise<boolean> => {
    if (!currentUser || !isMasterOwner) return false;
    const normalized = normalizeEmail(email);
    if (!isValidEmailFormat(normalized) || isBootstrapMasterEmail(normalized)) return false;

    const existing = platformAdmins.find((a) => a.email === normalized);
    try {
      await savePlatformAdminToCloud(
        currentUser.uid,
        currentUser.email || MASTER_OWNER_EMAIL,
        normalized,
        label || existing?.label || 'Master da Plataforma',
        true,
        !!existing
      );
      showToast(
        existing
          ? `Administrador Master ${normalized} atualizado!`
          : `${normalized} adicionado como Administrador Master!`
      );
      return true;
    } catch (err) {
      surfaceFatalError(err);
      return false;
    }
  };

  const handleTogglePlatformAdmin = async (admin: PlatformAdmin): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    if (isBootstrapMasterEmail(admin.email) || admin.email === normalizeEmail(currentUser.email)) return;
    try {
      await savePlatformAdminToCloud(
        currentUser.uid,
        currentUser.email || MASTER_OWNER_EMAIL,
        admin.email,
        admin.label,
        !admin.active,
        true
      );
      showToast(
        admin.active ? `Master ${admin.email} suspenso.` : `Master ${admin.email} reativado!`,
        'info'
      );
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeletePlatformAdmin = async (admin: PlatformAdmin): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    if (isBootstrapMasterEmail(admin.email) || admin.email === normalizeEmail(currentUser.email)) return;
    const ok = await showConfirm(
      'Remover Administrador Master',
      `Deseja remover "${admin.email}" dos administradores da plataforma?`
    );
    if (!ok) return;
    try {
      await deletePlatformAdminFromCloud(admin.email);
      showToast(`${admin.email} removido dos Administradores Master.`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  return {
    handleCreateSystem,
    handleRenameSystem,
    handleToggleSystemActive,
    handleDeleteSystem,
    handleAddAllowedEmail,
    handleUpdateAllowedEmailSystem,
    handleUpdateAllowedEmailRole,
    handleToggleAllowedEmail,
    handleDeleteAllowedEmail,
    handleAddPlatformAdmin,
    handleTogglePlatformAdmin,
    handleDeletePlatformAdmin,
  };
}
