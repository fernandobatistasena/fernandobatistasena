/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  consumeGoogleRedirectResult,
  getFirebaseAuthErrorCode,
  isInsideIframe,
  logoutUser,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from './firebase';
import {
  AccessDeniedReason,
  Account,
  AllowedEmail,
  AppState,
  Category,
  CompanyRole,
  ConfirmState,
  CreditCard,
  SharedSystem,
  TabName,
  ToastItem,
  Transaction,
  WorkspaceTarget,
} from './types';
import {
  formatBRL,
  generateId,
  getTargetName,
  loadInitialState,
  STORAGE_KEY,
  THEME_KEY,
} from './utils/finance';
import {
  isMasterOwnerEmail,
  isValidEmailFormat,
  MASTER_OWNER_EMAIL,
  normalizeEmail,
} from './utils/validation';
import { createSeedData } from './utils/seedData';
import {
  checkUserEmailAccess,
  clearSeedInCloud,
  completeUserOnboardingInCloud,
  createSharedSystemInCloud,
  createTransactionsInCloud,
  deleteAccountFromCloud,
  deleteAllowedEmailFromCloud,
  deleteCardFromCloud,
  deleteCategoryFromCloud,
  deleteSharedSystemInCloud,
  deleteTransactionsInCloud,
  getSharedSystemById,
  initializePersonalWorkspaceIfNeeded,
  patchTransactionStatusInCloud,
  renameSharedSystemInCloud,
  replaceWorkspaceInCloud,
  saveAccountToCloud,
  saveAllowedEmailToCloud,
  saveCardToCloud,
  saveCategoryToCloud,
  selfRegisterAdminWithWorkspaceInCloud,
  subscribeAllowedEmails,
  subscribeCompanyAllowedEmails,
  subscribeSharedSystems,
  subscribeWorkspaceFinanceData,
  toggleSharedSystemActiveInCloud,
  updateCompanyMemberInCloud,
  updateTransactionInCloud,
  updateTransferPairInCloud,
} from './services/firestoreSync';
import { AuthScreen } from './components/AuthScreen';
import { AccessDeniedScreen } from './components/AccessDeniedScreen';
import { WelcomeOnboardingScreen } from './components/WelcomeOnboardingScreen';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { IncomeEntriesView } from './components/IncomeEntriesView';
import { PayablesView } from './components/PayablesView';
import { AccountsCardsView } from './components/AccountsCardsView';
import { TransfersView } from './components/TransfersView';
import { CategoriesView } from './components/CategoriesView';
import { ReportsView } from './components/ReportsView';
import { UsersView } from './components/UsersView';
import { BackupView } from './components/BackupView';
import {
  AccountModal,
  CardModal,
  CategoryModal,
  ConfirmModal,
  PayBillModal,
  PixZoomModal,
  ToastContainer,
  TransactionModal,
  TransactionModalConfig,
  TransactionSaveAction,
} from './components/Modals';

const ACTIVE_SYSTEM_KEY_PREFIX = 'fsena_active_system_';

const EMPTY_APP_STATE: AppState = {
  isSeedData: false,
  accounts: [],
  cards: [],
  categories: [],
  transactions: [],
};

export default function App() {
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [currentTab, setCurrentTab] = useState<TabName>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return savedTheme === 'dark' || (!savedTheme && prefersDark);
  });

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [accessStatus, setAccessStatus] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const [deniedReason, setDeniedReason] = useState<AccessDeniedReason>('not-listed');
  const [userRole, setUserRole] = useState<'master' | CompanyRole>('member');
  const [isSwitchingGoogleAccount, setIsSwitchingGoogleAccount] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInNewTabHint, setShowOpenInNewTabHint] = useState<boolean>(false);
  const [, setFatalError] = useState<Error | null>(null);

  const [appState, setAppState] = useState<AppState>(EMPTY_APP_STATE);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmail[]>([]);
  const [sharedSystems, setSharedSystems] = useState<SharedSystem[]>([]);
  const [activeSystemId, setActiveSystemId] = useState<string>('');
  const [boundSystemName, setBoundSystemName] = useState<string | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [isNewSelfOnboard, setIsNewSelfOnboard] = useState<boolean>(false);
  const [onboardingName, setOnboardingName] = useState<string>('');
  const [onboardingPhone, setOnboardingPhone] = useState<string>('');
  const [onboardingCompanyName, setOnboardingCompanyName] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // Modals state
  const [txModalConfig, setTxModalConfig] = useState<TransactionModalConfig>({
    isOpen: false,
    txId: null,
  });
  const [payBillTx, setPayBillTx] = useState<Transaction | null>(null);
  const [accountModalState, setAccountModalState] = useState<{ isOpen: boolean; account: Account | null }>({
    isOpen: false,
    account: null,
  });
  const [pixZoomAccount, setPixZoomAccount] = useState<Account | null>(null);
  const [cardModalState, setCardModalState] = useState<{ isOpen: boolean; card: CreditCard | null }>({
    isOpen: false,
    card: null,
  });
  const [categoryModalState, setCategoryModalState] = useState<{ isOpen: boolean; category: Category | null }>({
    isOpen: false,
    category: null,
  });

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const surfaceFatalError = useCallback((err: unknown) => {
    const wrapped = err instanceof Error ? err : new Error(String(err));
    setFatalError(() => {
      throw wrapped;
    });
  }, []);

  const showConfirm = useCallback((title: string, message: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ title, message, resolve });
    });
  }, []);

  const handleConfirmResult = (ok: boolean) => {
    if (confirmState) {
      confirmState.resolve(ok);
      setConfirmState(null);
    }
  };

  // Sync theme to <html> element
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  const mapAuthErrorToMessage = useCallback((err: unknown): string => {
    const code = getFirebaseAuthErrorCode(err);
    const inIframe = isInsideIframe();

    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      if (inIframe) {
        setShowOpenInNewTabHint(true);
        return 'O navegador bloqueou a janela de seleção de conta Google neste painel. Permita pop-ups para este site ou abra o app em uma nova aba.';
      }
      return 'O navegador bloqueou o pop-up do Google. Use o botão de redirecionamento abaixo para escolher seu e-mail.';
    }
    if (code === 'auth/popup-closed-by-user') {
      if (inIframe) {
        setShowOpenInNewTabHint(true);
      }
      return 'A janela de login foi fechada antes de concluir. Se a lista de e-mails não abriu, permita pop-ups ou abra em uma nova aba.';
    }
    if (code === 'auth/cancelled-popup-request') {
      return 'Outra tentativa de login estava em andamento. Clique novamente para abrir a seleção de conta Google.';
    }
    if (code === 'auth/unauthorized-domain') {
      return `O domínio "${window.location.hostname}" não está autorizado no Firebase Authentication. Adicione-o em Firebase Console > Authentication > Settings > Authorized domains.`;
    }
    if (code === 'auth/network-request-failed') {
      return 'Falha de conexão ao abrir o login do Google. Verifique sua internet e tente novamente.';
    }
    return `Não foi possível entrar com sua conta Google${code ? ` (${code})` : ''}. Tente novamente.`;
  }, []);

  // Listen to Firebase Auth state & consume any pending redirect sign-in
  useEffect(() => {
    let active = true;

    void consumeGoogleRedirectResult().catch((err) => {
      if (!active) return;
      setAuthError(mapAuthErrorToMessage(err));
    });

    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      setAccessStatus('checking');
      setCloudReady(false);
      if (user) {
        setAuthError(null);
        setShowOpenInNewTabHint(false);
      } else {
        setUserRole('member');
        setAllowedEmails([]);
        setSharedSystems([]);
        setActiveSystemId('');
        setBoundSystemName(null);
        setNeedsOnboarding(false);
        setIsNewSelfOnboard(false);
        setOnboardingName('');
        setOnboardingPhone('');
        setOnboardingCompanyName(null);
        setAppState(EMPTY_APP_STATE);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [mapAuthErrorToMessage]);

  // Step 1: Verify Gmail authorization & subscribe to owner management lists
  useEffect(() => {
    if (!authReady || !currentUser) return;

    let cancelled = false;
    let unsubAllowedEmails: (() => void) | null = null;
    let unsubSharedSystems: (() => void) | null = null;

    const verifyAccess = async () => {
      try {
        const access = await checkUserEmailAccess(currentUser.email, currentUser.emailVerified);
        if (cancelled) return;

        if (!access.allowed) {
          setUserRole('member');
          setNeedsOnboarding(false);
          setIsNewSelfOnboard(false);
          setOnboardingName('');
          setOnboardingPhone('');
          setOnboardingCompanyName(null);
          setDeniedReason(access.reason);
          setAccessStatus('denied');
          return;
        }

        setUserRole(access.role);
        setIsNewSelfOnboard(access.isNewSelfOnboard);
        setOnboardingCompanyName(access.systemName);
        setOnboardingName(access.label || currentUser.displayName || '');
        setOnboardingPhone(access.phone || '');
        setNeedsOnboarding(access.role !== 'master' && !access.onboardingCompleted);

        if (access.role === 'master') {
          let rememberedSystemId = '';
          try {
            rememberedSystemId = localStorage.getItem(`${ACTIVE_SYSTEM_KEY_PREFIX}${currentUser.uid}`) || '';
          } catch {
            // ignore storage errors
          }
          setActiveSystemId(rememberedSystemId);

          unsubAllowedEmails = subscribeAllowedEmails((items) => {
            if (!cancelled) {
              setAllowedEmails(items);
            }
          });
          unsubSharedSystems = subscribeSharedSystems((items) => {
            if (!cancelled) {
              setSharedSystems(items);
            }
          });
        } else {
          setActiveSystemId(access.systemId);
          setAllowedEmails([]);
        }

        setAccessStatus('allowed');
      } catch (err) {
        if (!cancelled) {
          surfaceFatalError(err);
        }
      }
    };

    void verifyAccess();

    return () => {
      cancelled = true;
      if (unsubAllowedEmails) unsubAllowedEmails();
      if (unsubSharedSystems) unsubSharedSystems();
    };
  }, [authReady, currentUser, surfaceFatalError]);

  // Step 1b: Keep Company Admin's team list synced once active company workspace is ready
  useEffect(() => {
    if (
      !authReady ||
      !currentUser ||
      accessStatus !== 'allowed' ||
      needsOnboarding ||
      userRole !== 'admin' ||
      !activeSystemId
    ) {
      return;
    }

    const unsub = subscribeCompanyAllowedEmails(activeSystemId, (items) => {
      setAllowedEmails(items);
    });
    return () => unsub();
  }, [authReady, currentUser, accessStatus, needsOnboarding, userRole, activeSystemId]);

  const activeWorkspace: WorkspaceTarget = useMemo(() => {
    if (activeSystemId) {
      return { collection: 'systems', id: activeSystemId };
    }
    return { collection: 'users', id: currentUser?.uid || '' };
  }, [activeSystemId, currentUser?.uid]);

  // Step 2: Connect to the active workspace (personal /users/{uid} OR shared /systems/{systemId})
  useEffect(() => {
    if (!authReady || !currentUser || accessStatus !== 'allowed' || needsOnboarding) return;

    let cancelled = false;
    let unsubListeners: (() => void) | null = null;
    setCloudReady(false);
    setAppState(EMPTY_APP_STATE);

    const connectWorkspace = async () => {
      try {
        if (activeWorkspace.collection === 'users') {
          setBoundSystemName(null);
          const localFallback = loadInitialState();
          const migratedLocal = await initializePersonalWorkspaceIfNeeded(currentUser.uid, localFallback);
          if (cancelled) return;

          if (localFallback) {
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch {
              // ignore storage errors
            }
          }

          if (migratedLocal && !localFallback?.isSeedData) {
            showToast('Seus lançamentos locais foram migrados para a nuvem!');
          }
        } else {
          const sys = await getSharedSystemById(activeWorkspace.id);
          if (cancelled) return;

          if (!sys) {
            if (isMasterOwnerEmail(currentUser.email)) {
              try {
                localStorage.removeItem(`${ACTIVE_SYSTEM_KEY_PREFIX}${currentUser.uid}`);
              } catch {
                // ignore storage errors
              }
            }
            setBoundSystemName(null);
            setActiveSystemId('');
            return;
          }
          setBoundSystemName(sys.name);
        }

        let loadedRoot = false;
        let loadedAcc = false;
        let loadedCards = false;
        let loadedCats = false;
        let loadedTxs = false;

        const checkReady = () => {
          if (!cancelled && loadedRoot && loadedAcc && loadedCards && loadedCats && loadedTxs) {
            setCloudReady(true);
          }
        };

        unsubListeners = subscribeWorkspaceFinanceData(activeWorkspace, {
          onWorkspaceFlags: (isSeedData) => {
            loadedRoot = true;
            setAppState((prev) => ({ ...prev, isSeedData }));
            checkReady();
          },
          onAccounts: (accounts) => {
            loadedAcc = true;
            setAppState((prev) => ({ ...prev, accounts }));
            checkReady();
          },
          onCards: (cards) => {
            loadedCards = true;
            setAppState((prev) => ({ ...prev, cards }));
            checkReady();
          },
          onCategories: (categories) => {
            loadedCats = true;
            setAppState((prev) => ({ ...prev, categories }));
            checkReady();
          },
          onTransactions: (transactions) => {
            loadedTxs = true;
            setAppState((prev) => ({ ...prev, transactions }));
            checkReady();
          },
        });
      } catch (err) {
        if (!cancelled) {
          surfaceFatalError(err);
        }
      }
    };

    void connectWorkspace();

    return () => {
      cancelled = true;
      if (unsubListeners) {
        unsubListeners();
      }
    };
  }, [authReady, currentUser, accessStatus, needsOnboarding, activeWorkspace, showToast, surfaceFatalError]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setShowOpenInNewTabHint(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(mapAuthErrorToMessage(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setAuthError(mapAuthErrorToMessage(err));
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    const ok = await showConfirm(
      'Sair da Conta',
      'Seus dados estão salvos com segurança na nuvem. Deseja desconectar deste aparelho?'
    );
    if (!ok) return;
    await logoutUser();
  };

  const handleSwitchDeniedGoogleAccount = async () => {
    setIsSwitchingGoogleAccount(true);
    try {
      await logoutUser();
      await handleGoogleSignIn();
    } finally {
      setIsSwitchingGoogleAccount(false);
    }
  };

  const handleSignOutDenied = async () => {
    await logoutUser();
  };

  const handleCompleteOnboarding = async (name: string, phone: string) => {
    if (!currentUser?.email) return;
    if (isNewSelfOnboard) {
      const created = await selfRegisterAdminWithWorkspaceInCloud(
        currentUser.uid,
        currentUser.email,
        name,
        phone
      );
      setActiveSystemId(created.systemId);
      setBoundSystemName(created.systemName);
      setOnboardingCompanyName(created.systemName);
      setOnboardingName(created.label);
      setOnboardingPhone(created.phone);
      setUserRole('admin');
      setIsNewSelfOnboard(false);
      setNeedsOnboarding(false);
      showToast(`Boas-vindas, ${created.label}! Seu ambiente foi criado como Administrador.`);
      return;
    }

    const saved = await completeUserOnboardingInCloud(currentUser.email, name, phone);
    setOnboardingName(saved.label);
    setOnboardingPhone(saved.phone);
    setNeedsOnboarding(false);
    showToast(`Boas-vindas, ${saved.label}! Ambiente liberado.`);
  };

  const handleSelectTab = (tab: TabName) => {
    setCurrentTab(tab);
    setIsMobileSidebarOpen(false);
  };

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const isMasterOwner = isMasterOwnerEmail(currentUser?.email);
  const canManageUsers = isMasterOwner || (userRole === 'admin' && !!activeSystemId);

  const activeSystemName = useMemo(() => {
    if (!activeSystemId) return null;
    return sharedSystems.find((s) => s.id === activeSystemId)?.name || boundSystemName;
  }, [activeSystemId, sharedSystems, boundSystemName]);

  const handleChangeActiveSystem = (systemId: string, switchToDashboard = false) => {
    if (!currentUser || !isMasterOwner) return;
    try {
      const key = `${ACTIVE_SYSTEM_KEY_PREFIX}${currentUser.uid}`;
      if (systemId) {
        localStorage.setItem(key, systemId);
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
    setActiveSystemId(systemId);
    if (switchToDashboard) {
      setCurrentTab('dashboard');
    }
    const label = systemId
      ? sharedSystems.find((s) => s.id === systemId)?.name || 'Empresa'
      : 'Meu Ambiente Pessoal';
    showToast(`Alternado para: ${label}`, 'info');
  };

  const handleCreateSystem = async (
    name: string,
    adminEmail?: string,
    adminLabel?: string
  ): Promise<SharedSystem | null> => {
    if (!currentUser || !isMasterOwner) return null;
    const cleanAdmin = normalizeEmail(adminEmail);
    if (cleanAdmin && (!isValidEmailFormat(cleanAdmin) || isMasterOwnerEmail(cleanAdmin))) {
      showToast('E-mail do administrador inválido.', 'error');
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
    const linkedEmails = allowedEmails.filter((e) => e.systemId === system.id);
    const linkedMsg =
      linkedEmails.length > 0
        ? ` Os ${linkedEmails.length} e-mail(s) vinculado(s) perderão o vínculo com esta empresa.`
        : '';
    const ok = await showConfirm(
      'Excluir Empresa',
      `Deseja excluir a empresa "${system.name}" e todos os lançamentos/contas salvos no banco dela?${linkedMsg}`
    );
    if (!ok) return;

    try {
      await deleteSharedSystemInCloud(system.id, linkedEmails);
      if (activeSystemId === system.id) {
        try {
          localStorage.removeItem(`${ACTIVE_SYSTEM_KEY_PREFIX}${currentUser.uid}`);
        } catch {
          // ignore storage errors
        }
        setActiveSystemId('');
      }
      showToast(`Empresa "${system.name}" excluída.`);
    } catch (err) {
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
    if (isMasterOwnerEmail(normalized)) return false;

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

    // Administrador da Empresa: só pode adicionar/reativar usuários secundários dentro da própria empresa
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
    const ok = await showConfirm(
      'Remover Usuário',
      `Deseja remover "${entry.email}" da lista? Esta conta Gmail não conseguirá mais entrar no sistema.`
    );
    if (!ok) return;
    try {
      await deleteAllowedEmailFromCloud(entry.email);
      showToast(`${entry.email} removido da lista de acesso.`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Seed actions
  const handleClearSeed = async () => {
    if (!currentUser) return;
    const ok = await showConfirm(
      'Limpar Dados de Exemplo',
      'Isso apagará todas as transações, contas e cartões fictícios para você começar do zero (mantendo apenas as categorias padrão). Continuar?'
    );
    if (!ok) return;

    try {
      await clearSeedInCloud(activeWorkspace, {
        id: generateId('acc'),
        name: 'Conta Principal',
        type: 'Conta Corrente',
        initialBalance: 0,
        pixKey: '',
        color: '#4f46e5',
      });
      showToast('Dados de exemplo removidos! Sistema pronto para uso.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleRestoreSeed = async () => {
    if (!currentUser) return;
    const seeded = createSeedData();
    try {
      await replaceWorkspaceInCloud(activeWorkspace, seeded, true);
      showToast('Dados de exemplo carregados!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Transaction actions
  const handleToggleTransactionStatus = async (txId: string) => {
    if (!currentUser) return;
    const target = appState.transactions.find((t) => t.id === txId);
    if (!target || target.isTransfer) return;
    const nextStatus = target.status === 'paid' ? 'pending' : 'paid';
    try {
      await patchTransactionStatusInCloud(activeWorkspace, txId, { status: nextStatus });
      showToast(`Status alterado para ${nextStatus === 'paid' ? 'Pago/Recebido' : 'Pendente'}.`, 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!currentUser) return;
    const targetTx = appState.transactions.find((t) => t.id === txId);
    if (!targetTx) return;

    try {
      if (targetTx.isTransfer && targetTx.transferGroupId) {
        const ok = await showConfirm(
          'Excluir Transferência',
          'Deseja excluir esta transferência? O lançamento será removido tanto da conta de origem quanto da conta de destino.'
        );
        if (!ok) return;
        const idsToDelete = appState.transactions
          .filter((t) => t.transferGroupId === targetTx.transferGroupId)
          .map((t) => t.id);
        await deleteTransactionsInCloud(activeWorkspace, idsToDelete);
      } else if (targetTx.isInstallmentParent && targetTx.installmentGroupId) {
        const ok = await showConfirm(
          'Excluir Compra Parcelada',
          'Deseja excluir este lançamento e todas as parcelas vinculadas a ele em Contas a Pagar?'
        );
        if (!ok) return;
        const idsToDelete = appState.transactions
          .filter((t) => t.installmentGroupId === targetTx.installmentGroupId)
          .map((t) => t.id);
        await deleteTransactionsInCloud(activeWorkspace, idsToDelete);
      } else {
        const ok = await showConfirm('Excluir Lançamento', 'Deseja realmente excluir este lançamento permanentemente?');
        if (!ok) return;
        await deleteTransactionsInCloud(activeWorkspace, [txId]);
      }
      showToast('Lançamento excluído.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAllOpenPayables = async () => {
    if (!currentUser) return;
    const openPayables = appState.transactions.filter(
      (tx) => tx.type === 'expense' && !tx.isTransfer && tx.status === 'pending'
    );
    if (openPayables.length === 0) {
      showToast('Não há contas a pagar em aberto para excluir.', 'info');
      return;
    }

    const ok = await showConfirm(
      'Excluir Todas as Contas em Aberto',
      `Tem certeza que deseja excluir permanentemente todas as ${openPayables.length} conta(s) a pagar em aberto? As contas já pagas serão mantidas.`
    );
    if (!ok) return;

    try {
      await deleteTransactionsInCloud(
        activeWorkspace,
        openPayables.map((tx) => tx.id)
      );
      showToast(`${openPayables.length} conta(s) em aberto excluída(s) com sucesso!`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleOpenPayBill = (txId: string) => {
    const tx = appState.transactions.find((t) => t.id === txId);
    if (!tx) return;
    if (appState.accounts.length === 0) {
      showToast('Cadastre pelo menos uma conta bancária antes de realizar a baixa.', 'error');
      return;
    }
    setPayBillTx(tx);
  };

  const handleConfirmPayBill = async (txId: string, accountId: string, paymentDate: string) => {
    if (!currentUser) return;
    const acc = appState.accounts.find((a) => a.id === accountId);
    if (!acc) {
      showToast('Selecione uma conta válida para o pagamento.', 'error');
      return;
    }
    const existing = appState.transactions.find((t) => t.id === txId);
    if (!existing) return;

    try {
      await patchTransactionStatusInCloud(activeWorkspace, txId, {
        status: 'paid',
        targetType: 'account',
        targetId: acc.id,
        date: paymentDate || existing.date,
      });
      setPayBillTx(null);
      showToast(`Baixa realizada! Pago via ${acc.name}.`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleReversePayment = async (txId: string) => {
    if (!currentUser) return;
    const tx = appState.transactions.find((t) => t.id === txId);
    if (!tx) return;

    const sourceName = getTargetName(tx, appState.accounts, appState.cards);
    const ok = await showConfirm(
      'Estornar Pagamento',
      `Deseja estornar "${tx.description}" (${formatBRL(tx.amount)})? A conta voltará para "Pendente" e o valor será devolvido ao saldo de ${sourceName}.`
    );
    if (!ok) return;

    try {
      await patchTransactionStatusInCloud(activeWorkspace, txId, { status: 'pending' });
      showToast(`Pagamento de "${tx.description}" estornado com sucesso!`, 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleSaveTransactions = async (
    action: TransactionSaveAction,
    savedDate: string,
    toastMsg: string
  ) => {
    if (!currentUser) return;
    try {
      if (action.kind === 'create') {
        await createTransactionsInCloud(activeWorkspace, action.items);
      } else if (action.kind === 'update') {
        await updateTransactionInCloud(activeWorkspace, action.item);
      } else if (action.kind === 'update-transfer') {
        await updateTransferPairInCloud(activeWorkspace, action.items);
      }
      const [savedY, savedM] = savedDate.split('-').map(Number);
      setSelectedYear(savedY);
      setSelectedMonth(savedM - 1);
      setTxModalConfig({ isOpen: false, txId: null });
      showToast(toastMsg);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Account actions
  const handleSaveAccount = async (account: Account, isEdit: boolean) => {
    if (!currentUser) return;
    try {
      await saveAccountToCloud(activeWorkspace, account, isEdit);
      setAccountModalState({ isOpen: false, account: null });
      if (isEdit) {
        showToast(account.pixKey ? 'Conta atualizada com QR Code Pix!' : 'Conta atualizada!');
      } else {
        showToast(account.pixKey ? 'Conta criada com QR Code Pix gerado!' : 'Conta criada!');
      }
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAccount = async (accId: string) => {
    if (!currentUser) return;
    const ok = await showConfirm(
      'Excluir Conta',
      'A conta será removida. Lançamentos vinculados permanecerão no histórico.'
    );
    if (!ok) return;
    try {
      await deleteAccountFromCloud(activeWorkspace, accId);
      showToast('Conta excluída.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Card actions
  const handleSaveCard = async (card: CreditCard, isEdit: boolean) => {
    if (!currentUser) return;
    try {
      await saveCardToCloud(activeWorkspace, card, isEdit);
      setCardModalState({ isOpen: false, card: null });
      showToast(isEdit ? 'Cartão atualizado!' : 'Cartão adicionado!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!currentUser) return;
    const ok = await showConfirm('Excluir Cartão', 'Deseja remover este cartão de crédito?');
    if (!ok) return;
    try {
      await deleteCardFromCloud(activeWorkspace, cardId);
      showToast('Cartão excluído.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Category actions
  const handleSaveCategory = async (category: Category, isEdit: boolean) => {
    if (!currentUser) return;
    try {
      await saveCategoryToCloud(activeWorkspace, category, isEdit);
      setCategoryModalState({ isOpen: false, category: null });
      showToast(isEdit ? 'Categoria atualizada!' : 'Categoria criada!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!currentUser) return;
    const ok = await showConfirm('Excluir Categoria', 'Deseja excluir esta categoria?');
    if (!ok) return;
    try {
      await deleteCategoryFromCloud(activeWorkspace, catId);
      showToast('Categoria excluída.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleRestoreBackupState = async (newState: AppState) => {
    if (!currentUser) return;
    try {
      await replaceWorkspaceInCloud(activeWorkspace, newState, false);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-indigo-600 dark:text-indigo-400"></i>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Carregando 3K Finance...</p>
      </div>
    );
  }

  if (!currentUser) {
    const localData = loadInitialState();
    const hasLocalDataToMigrate = !!localData && !localData.isSeedData && localData.transactions.length > 0;
    return (
      <AuthScreen
        onSignIn={handleGoogleSignIn}
        onSignInRedirect={!isInsideIframe() ? handleGoogleRedirectSignIn : undefined}
        isSigningIn={isSigningIn}
        errorMsg={authError}
        showOpenInNewTabHint={showOpenInNewTabHint}
        hasLocalDataToMigrate={hasLocalDataToMigrate}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
      />
    );
  }

  if (accessStatus === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <i className="fa-solid fa-shield-halved fa-pulse text-2xl text-indigo-600 dark:text-indigo-400"></i>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Verificando autorização da conta...</p>
      </div>
    );
  }

  if (accessStatus === 'denied') {
    return (
      <AccessDeniedScreen
        userEmail={currentUser.email}
        reason={deniedReason}
        isSwitching={isSwitchingGoogleAccount}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onSwitchAccount={() => void handleSwitchDeniedGoogleAccount()}
        onSignOut={() => void handleSignOutDenied()}
      />
    );
  }

  if (needsOnboarding) {
    return (
      <WelcomeOnboardingScreen
        userEmail={currentUser.email || ''}
        initialName={onboardingName}
        initialPhone={onboardingPhone}
        companyName={onboardingCompanyName || activeSystemName}
        role={userRole === 'admin' ? 'admin' : 'member'}
        isNewSelfOnboard={isNewSelfOnboard}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onComplete={handleCompleteOnboarding}
        onSignOut={handleSignOutDenied}
      />
    );
  }

  if (!cloudReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <i className="fa-solid fa-cloud-arrow-down fa-bounce text-2xl text-sky-600 dark:text-sky-400"></i>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Sincronizando seus dados na nuvem...</p>
      </div>
    );
  }

  const pendingPayablesCount = appState.transactions.filter(
    (tx) => tx.type === 'expense' && !tx.isTransfer && tx.status === 'pending'
  ).length;
  const usersBadgeCount = isMasterOwner
    ? sharedSystems.length
    : allowedEmails.filter((item) => item.active).length;
  const isEmptyData = appState.transactions.length === 0 && appState.accounts.length === 0;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        pendingPayablesCount={pendingPayablesCount}
        isMasterOwner={isMasterOwner}
        canManageUsers={canManageUsers}
        usersBadgeCount={usersBadgeCount}
        sharedSystems={sharedSystems}
        activeSystemId={activeSystemId}
        activeSystemName={activeSystemName}
        onChangeActiveSystem={(id) => handleChangeActiveSystem(id, false)}
        isSeedData={appState.isSeedData}
        isEmptyData={isEmptyData}
        onClearSeed={handleClearSeed}
        onRestoreSeed={handleRestoreSeed}
        userEmail={currentUser.email}
        userDisplayName={onboardingName || currentUser.displayName}
        userPhotoURL={currentUser.photoURL}
        onLogout={handleLogout}
      />

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Header
          currentTab={currentTab}
          selectedMonth={selectedMonth}
          selectedYear={selectedYear}
          onChangeMonth={setSelectedMonth}
          onChangeYear={setSelectedYear}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onQuickAdd={() => {
            if (currentTab === 'transfers') {
              if (appState.accounts.length < 2) {
                showToast('Cadastre pelo menos 2 contas para realizar uma transferência entre elas.', 'info');
                return;
              }
              setTxModalConfig({ isOpen: true, txId: null, isTransferMode: true });
            } else {
              setTxModalConfig({
                isOpen: true,
                txId: null,
                fixedType: currentTab === 'income-entries' ? 'income' : 'expense',
              });
            }
          }}
          activeSystemName={activeSystemName}
          isMasterOwner={isMasterOwner}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {currentTab === 'dashboard' && (
            <DashboardView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              isDark={isDark}
              onSwitchTab={handleSelectTab}
            />
          )}

          {currentTab === 'transactions' && (
            <TransactionsView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddExpense={() => setTxModalConfig({ isOpen: true, txId: null, fixedType: 'expense' })}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={handleDeleteTransaction}
              onToggleStatus={handleToggleTransactionStatus}
            />
          )}

          {currentTab === 'income-entries' && (
            <IncomeEntriesView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddIncome={() => setTxModalConfig({ isOpen: true, txId: null, fixedType: 'income' })}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={handleDeleteTransaction}
              onToggleStatus={handleToggleTransactionStatus}
            />
          )}

          {currentTab === 'payables' && (
            <PayablesView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddPayable={() => setTxModalConfig({ isOpen: true, txId: null, isPayableMode: true })}
              onDeleteAllOpen={handleDeleteAllOpenPayables}
              onOpenPayBill={handleOpenPayBill}
              onReversePayment={handleReversePayment}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {currentTab === 'accounts' && (
            <AccountsCardsView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onOpenTransferModal={() => {
                if (appState.accounts.length < 2) {
                  showToast('Cadastre pelo menos 2 contas para realizar uma transferência entre elas.', 'info');
                  return;
                }
                setTxModalConfig({ isOpen: true, txId: null, isTransferMode: true });
              }}
              onOpenAccountModal={(accId) => {
                const found = accId ? appState.accounts.find((a) => a.id === accId) || null : null;
                setAccountModalState({ isOpen: true, account: found });
              }}
              onDeleteAccount={handleDeleteAccount}
              onOpenPixZoomModal={(acc) => setPixZoomAccount(acc)}
              onOpenCardModal={(cardId) => {
                const found = cardId ? appState.cards.find((c) => c.id === cardId) || null : null;
                setCardModalState({ isOpen: true, card: found });
              }}
              onDeleteCard={handleDeleteCard}
            />
          )}

          {currentTab === 'transfers' && (
            <TransfersView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddTransfer={() => {
                if (appState.accounts.length < 2) {
                  showToast('Cadastre pelo menos 2 contas para realizar uma transferência entre elas.', 'info');
                  return;
                }
                setTxModalConfig({ isOpen: true, txId: null, isTransferMode: true });
              }}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {currentTab === 'categories' && (
            <CategoriesView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onOpenCategoryModal={(catId) => {
                const found = catId ? appState.categories.find((c) => c.id === catId) || null : null;
                setCategoryModalState({ isOpen: true, category: found });
              }}
              onDeleteCategory={handleDeleteCategory}
            />
          )}

          {currentTab === 'reports' && (
            <ReportsView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              isDark={isDark}
              onShowToast={showToast}
            />
          )}

          {currentTab === 'users' && canManageUsers && (
            <UsersView
              isMasterOwner={isMasterOwner}
              userEmail={currentUser.email || ''}
              masterOwnerEmail={MASTER_OWNER_EMAIL}
              sharedSystems={sharedSystems}
              activeSystemId={activeSystemId}
              currentCompanyName={activeSystemName}
              allowedEmails={allowedEmails}
              onCreateSystem={handleCreateSystem}
              onRenameSystem={handleRenameSystem}
              onToggleSystemActive={handleToggleSystemActive}
              onDeleteSystem={handleDeleteSystem}
              onSelectActiveSystem={(id) => handleChangeActiveSystem(id, true)}
              onAddAllowedEmail={handleAddAllowedEmail}
              onUpdateAllowedEmailSystem={handleUpdateAllowedEmailSystem}
              onUpdateAllowedEmailRole={handleUpdateAllowedEmailRole}
              onToggleAllowedEmail={handleToggleAllowedEmail}
              onDeleteAllowedEmail={handleDeleteAllowedEmail}
            />
          )}

          {currentTab === 'users' && !canManageUsers && (
            <DashboardView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              isDark={isDark}
              onSwitchTab={handleSelectTab}
            />
          )}

          {currentTab === 'backup' && (
            <BackupView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onRestoreState={handleRestoreBackupState}
              onShowToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Modais */}
      <TransactionModal
        config={txModalConfig}
        appState={appState}
        onClose={() => setTxModalConfig({ isOpen: false, txId: null })}
        onSave={handleSaveTransactions}
        onShowToast={showToast}
      />

      <PayBillModal
        tx={payBillTx}
        accounts={appState.accounts}
        transactions={appState.transactions}
        onClose={() => setPayBillTx(null)}
        onConfirmPay={handleConfirmPayBill}
      />

      <AccountModal
        isOpen={accountModalState.isOpen}
        editingAccount={accountModalState.account}
        onClose={() => setAccountModalState({ isOpen: false, account: null })}
        onSave={handleSaveAccount}
      />

      <PixZoomModal
        account={pixZoomAccount}
        onClose={() => setPixZoomAccount(null)}
        onShowToast={showToast}
      />

      <CardModal
        isOpen={cardModalState.isOpen}
        editingCard={cardModalState.card}
        onClose={() => setCardModalState({ isOpen: false, card: null })}
        onSave={handleSaveCard}
        onShowToast={showToast}
      />

      <CategoryModal
        isOpen={categoryModalState.isOpen}
        editingCategory={categoryModalState.category}
        onClose={() => setCategoryModalState({ isOpen: false, category: null })}
        onSave={handleSaveCategory}
      />

      <ConfirmModal confirmState={confirmState} onResult={handleConfirmResult} />

      <ToastContainer toasts={toasts} />
    </div>
  );
}
