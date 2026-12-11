/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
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
  Account,
  AppState,
  Category,
  ConfirmState,
  CreditCard,
  TabName,
  ToastItem,
  Transaction,
  UserProfile,
} from './types';
import {
  ACTIVE_PROFILE_KEY_PREFIX,
  formatBRL,
  generateId,
  getTargetName,
  loadInitialState,
  STORAGE_KEY,
  THEME_KEY,
} from './utils/finance';
import { createSeedData } from './utils/seedData';
import {
  clearSeedInCloud,
  createTransactionsInCloud,
  deleteAccountFromCloud,
  deleteCardFromCloud,
  deleteCategoryFromCloud,
  deleteTransactionsInCloud,
  deleteUserProfileFromCloud,
  initializeUserWorkspaceIfNeeded,
  patchTransactionStatusInCloud,
  replaceWorkspaceInCloud,
  saveAccountToCloud,
  saveCardToCloud,
  saveCategoryToCloud,
  saveUserProfileToCloud,
  subscribeUserFinanceData,
  updateTransactionInCloud,
  updateTransferPairInCloud,
} from './services/firestoreSync';
import { AuthScreen } from './components/AuthScreen';
import { ProfileSelectorScreen } from './components/ProfileSelectorScreen';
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
  UserProfileModal,
} from './components/Modals';

const EMPTY_APP_STATE: AppState = {
  isSeedData: false,
  profiles: [],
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
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInNewTabHint, setShowOpenInNewTabHint] = useState<boolean>(false);
  const [, setFatalError] = useState<Error | null>(null);

  const [appState, setAppState] = useState<AppState>(EMPTY_APP_STATE);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [isSwitchingProfile, setIsSwitchingProfile] = useState<boolean>(false);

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
  const [profileModalState, setProfileModalState] = useState<{ isOpen: boolean; profile: UserProfile | null }>({
    isOpen: false,
    profile: null,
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
      if (user) {
        setAuthError(null);
        setShowOpenInNewTabHint(false);
      } else {
        setCloudReady(false);
        setActiveProfileId(null);
        setIsSwitchingProfile(false);
        setAppState(EMPTY_APP_STATE);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [mapAuthErrorToMessage]);

  // Initialize workspace & attach real-time Firestore listeners once signed in
  useEffect(() => {
    if (!authReady || !currentUser) return;

    let cancelled = false;
    let unsubListeners: (() => void) | null = null;

    const setupCloudWorkspace = async () => {
      try {
        const localFallback = loadInitialState();
        const migratedLocal = await initializeUserWorkspaceIfNeeded(
          currentUser.uid,
          localFallback,
          currentUser.displayName
        );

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

        let loadedUser = false;
        let loadedProfiles = false;
        let loadedAcc = false;
        let loadedCards = false;
        let loadedCats = false;
        let loadedTxs = false;

        const checkReady = () => {
          if (
            !cancelled &&
            loadedUser &&
            loadedProfiles &&
            loadedAcc &&
            loadedCards &&
            loadedCats &&
            loadedTxs
          ) {
            setCloudReady(true);
          }
        };

        unsubListeners = subscribeUserFinanceData(currentUser.uid, {
          onWorkspaceFlags: (isSeedData) => {
            loadedUser = true;
            setAppState((prev) => ({ ...prev, isSeedData }));
            checkReady();
          },
          onProfiles: (profiles) => {
            loadedProfiles = true;
            setAppState((prev) => ({ ...prev, profiles }));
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

    void setupCloudWorkspace();

    return () => {
      cancelled = true;
      if (unsubListeners) {
        unsubListeners();
      }
    };
  }, [authReady, currentUser, showToast, surfaceFatalError]);

  // Resolve active in-app user profile once profiles load from Firestore
  useEffect(() => {
    if (!cloudReady || !currentUser || appState.profiles.length === 0) return;

    const activeProfs = appState.profiles.filter((p) => p.active);

    if (activeProfileId) {
      const stillValid = activeProfs.find((p) => p.id === activeProfileId);
      if (!stillValid) {
        setActiveProfileId(null);
        try {
          localStorage.removeItem(`${ACTIVE_PROFILE_KEY_PREFIX}${currentUser.uid}`);
        } catch {
          // ignore storage errors
        }
        showToast('O usuário selecionado foi desativado ou removido.', 'info');
      }
      return;
    }

    if (activeProfs.length === 0) {
      const fallbackAdmin = appState.profiles.find((p) => p.role === 'admin') || appState.profiles[0];
      if (fallbackAdmin) setActiveProfileId(fallbackAdmin.id);
      return;
    }

    try {
      const rememberedId = localStorage.getItem(`${ACTIVE_PROFILE_KEY_PREFIX}${currentUser.uid}`);
      if (rememberedId && activeProfs.some((p) => p.id === rememberedId)) {
        setActiveProfileId(rememberedId);
        return;
      }
    } catch {
      // ignore storage errors
    }

    if (activeProfs.length === 1 && !activeProfs[0].pinHash) {
      setActiveProfileId(activeProfs[0].id);
    }
  }, [cloudReady, currentUser, appState.profiles, activeProfileId, showToast]);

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

  const activeProfile =
    appState.profiles.find((p) => p.id === activeProfileId && p.active) ||
    (appState.profiles.every((p) => !p.active) ? appState.profiles[0] || null : null);
  const isAdmin = activeProfile?.role === 'admin';

  // Profile management actions
  const handleSelectProfile = (profile: UserProfile, rememberDevice: boolean) => {
    if (!currentUser) return;
    try {
      const storageKey = `${ACTIVE_PROFILE_KEY_PREFIX}${currentUser.uid}`;
      if (rememberDevice) {
        localStorage.setItem(storageKey, profile.id);
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch {
      // ignore storage errors
    }
    setActiveProfileId(profile.id);
    setIsSwitchingProfile(false);
    showToast(`Conectado como ${profile.name}`, 'info');
  };

  const handleSaveProfile = async (profile: UserProfile, isEdit: boolean) => {
    if (!currentUser || !isAdmin) {
      showToast('Apenas o Administrador pode gerenciar usuários.', 'error');
      return;
    }
    try {
      await saveUserProfileToCloud(currentUser.uid, profile, isEdit);
      setProfileModalState({ isOpen: false, profile: null });
      showToast(isEdit ? 'Usuário atualizado com sucesso!' : `Usuário "${profile.name}" adicionado!`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleToggleProfileActive = async (profile: UserProfile) => {
    if (!currentUser || !isAdmin) {
      showToast('Apenas o Administrador pode alterar o status de usuários.', 'error');
      return;
    }
    if (profile.id === activeProfile?.id && profile.active) {
      showToast('Troque para outro usuário antes de desativar o perfil em uso.', 'info');
      return;
    }
    const activeAdmins = appState.profiles.filter((p) => p.role === 'admin' && p.active);
    if (profile.role === 'admin' && profile.active && activeAdmins.length <= 1) {
      showToast('É necessário manter pelo menos um administrador ativo.', 'error');
      return;
    }
    try {
      await saveUserProfileToCloud(currentUser.uid, { ...profile, active: !profile.active }, true);
      showToast(profile.active ? `${profile.name} foi desativado.` : `${profile.name} foi reativado.`, 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteProfile = async (profile: UserProfile) => {
    if (!currentUser || !isAdmin) {
      showToast('Apenas o Administrador pode excluir usuários.', 'error');
      return;
    }
    if (profile.id === activeProfile?.id) {
      showToast('Você não pode excluir o usuário conectado no momento.', 'error');
      return;
    }
    const totalAdmins = appState.profiles.filter((p) => p.role === 'admin');
    if (profile.role === 'admin' && totalAdmins.length <= 1) {
      showToast('Não é possível excluir o único administrador do sistema.', 'error');
      return;
    }

    const ok = await showConfirm(
      'Excluir Usuário',
      `Deseja remover "${profile.name}" do controle de usuários? Os lançamentos já registrados em seu nome serão mantidos no histórico.`
    );
    if (!ok) return;

    try {
      await deleteUserProfileFromCloud(currentUser.uid, profile.id);
      showToast(`Usuário "${profile.name}" removido.`);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Seed actions
  const handleClearSeed = async () => {
    if (!currentUser) return;
    if (!isAdmin) {
      showToast('Apenas administradores podem limpar os dados de exemplo.', 'error');
      return;
    }
    const ok = await showConfirm(
      'Limpar Dados de Exemplo',
      'Isso apagará todas as transações, contas e cartões fictícios para você começar do zero (mantendo apenas as categorias padrão). Continuar?'
    );
    if (!ok) return;

    try {
      await clearSeedInCloud(currentUser.uid, {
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
    if (!currentUser || !isAdmin) return;
    const seeded = createSeedData();
    try {
      await replaceWorkspaceInCloud(currentUser.uid, seeded, true);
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
      await patchTransactionStatusInCloud(currentUser.uid, txId, { status: nextStatus });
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
        await deleteTransactionsInCloud(currentUser.uid, idsToDelete);
      } else if (targetTx.isInstallmentParent && targetTx.installmentGroupId) {
        const ok = await showConfirm(
          'Excluir Compra Parcelada',
          'Deseja excluir este lançamento e todas as parcelas vinculadas a ele em Contas a Pagar?'
        );
        if (!ok) return;
        const idsToDelete = appState.transactions
          .filter((t) => t.installmentGroupId === targetTx.installmentGroupId)
          .map((t) => t.id);
        await deleteTransactionsInCloud(currentUser.uid, idsToDelete);
      } else {
        const ok = await showConfirm('Excluir Lançamento', 'Deseja realmente excluir este lançamento permanentemente?');
        if (!ok) return;
        await deleteTransactionsInCloud(currentUser.uid, [txId]);
      }
      showToast('Lançamento excluído.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAllOpenPayables = async () => {
    if (!currentUser) return;
    if (!isAdmin) {
      showToast('Apenas administradores podem excluir contas em aberto em massa.', 'error');
      return;
    }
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
        currentUser.uid,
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
      await patchTransactionStatusInCloud(currentUser.uid, txId, {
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
      await patchTransactionStatusInCloud(currentUser.uid, txId, { status: 'pending' });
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
        await createTransactionsInCloud(currentUser.uid, action.items);
      } else if (action.kind === 'update') {
        await updateTransactionInCloud(currentUser.uid, action.item);
      } else if (action.kind === 'update-transfer') {
        await updateTransferPairInCloud(currentUser.uid, action.items);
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
      await saveAccountToCloud(currentUser.uid, account, isEdit);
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
      await deleteAccountFromCloud(currentUser.uid, accId);
      showToast('Conta excluída.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Card actions
  const handleSaveCard = async (card: CreditCard, isEdit: boolean) => {
    if (!currentUser) return;
    try {
      await saveCardToCloud(currentUser.uid, card, isEdit);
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
      await deleteCardFromCloud(currentUser.uid, cardId);
      showToast('Cartão excluído.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  // Category actions
  const handleSaveCategory = async (category: Category, isEdit: boolean) => {
    if (!currentUser) return;
    try {
      await saveCategoryToCloud(currentUser.uid, category, isEdit);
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
      await deleteCategoryFromCloud(currentUser.uid, catId);
      showToast('Categoria excluída.');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleRestoreBackupState = async (newState: AppState) => {
    if (!currentUser) return;
    if (!isAdmin) {
      showToast('Apenas administradores podem restaurar backups completos.', 'error');
      return;
    }
    try {
      await replaceWorkspaceInCloud(currentUser.uid, newState, false);
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-indigo-600 dark:text-indigo-400"></i>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Carregando FSena Finance...</p>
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

  if (!cloudReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <i className="fa-solid fa-cloud-arrow-down fa-bounce text-2xl text-sky-600 dark:text-sky-400"></i>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Sincronizando seus dados na nuvem...</p>
      </div>
    );
  }

  if (isSwitchingProfile || !activeProfile) {
    return (
      <>
        <ProfileSelectorScreen
          profiles={appState.profiles}
          userEmail={currentUser.email}
          userDisplayName={currentUser.displayName}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onSelectProfile={handleSelectProfile}
          onLogoutGoogle={handleLogout}
          canCancelSwitch={isSwitchingProfile && !!activeProfile}
          onCancelSwitch={() => setIsSwitchingProfile(false)}
        />
        <ConfirmModal confirmState={confirmState} onResult={handleConfirmResult} />
        <ToastContainer toasts={toasts} />
      </>
    );
  }

  const pendingPayablesCount = appState.transactions.filter(
    (tx) => tx.type === 'expense' && !tx.isTransfer && tx.status === 'pending'
  ).length;
  const activeProfilesCount = appState.profiles.filter((p) => p.active).length;
  const isEmptyData = appState.transactions.length === 0 && appState.accounts.length === 0;

  const editingProfileObj = profileModalState.profile;
  const isEditingLastActiveAdmin =
    !!editingProfileObj &&
    editingProfileObj.role === 'admin' &&
    editingProfileObj.active &&
    appState.profiles.filter((p) => p.role === 'admin' && p.active).length <= 1;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        pendingPayablesCount={pendingPayablesCount}
        activeProfilesCount={activeProfilesCount}
        activeProfile={activeProfile}
        onSwitchProfile={() => setIsSwitchingProfile(true)}
        isAdmin={isAdmin}
        isSeedData={appState.isSeedData}
        isEmptyData={isEmptyData}
        onClearSeed={handleClearSeed}
        onRestoreSeed={handleRestoreSeed}
        userEmail={currentUser.email}
        userDisplayName={currentUser.displayName}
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
          activeProfile={activeProfile}
          onSwitchProfile={() => setIsSwitchingProfile(true)}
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
              isAdmin={isAdmin}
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

          {currentTab === 'users' && (
            <UsersView
              appState={appState}
              activeProfile={activeProfile}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              isAdmin={isAdmin}
              onAddProfile={() => setProfileModalState({ isOpen: true, profile: null })}
              onEditProfile={(profile) => setProfileModalState({ isOpen: true, profile })}
              onToggleProfileActive={handleToggleProfileActive}
              onDeleteProfile={handleDeleteProfile}
              onSwitchToProfile={(profile) => {
                if (profile.pinHash) {
                  setIsSwitchingProfile(true);
                } else {
                  handleSelectProfile(profile, true);
                }
              }}
            />
          )}

          {currentTab === 'backup' && (
            <BackupView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              isAdmin={isAdmin}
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
        activeProfile={activeProfile}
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

      <UserProfileModal
        isOpen={profileModalState.isOpen}
        editingProfile={profileModalState.profile}
        isLastActiveAdmin={isEditingLastActiveAdmin}
        onClose={() => setProfileModalState({ isOpen: false, profile: null })}
        onSave={handleSaveProfile}
        onShowToast={showToast}
      />

      <ConfirmModal confirmState={confirmState} onResult={handleConfirmResult} />

      <ToastContainer toasts={toasts} />
    </div>
  );
}
