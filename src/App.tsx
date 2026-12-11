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
  AllowedEmail,
  AppState,
  Category,
  ConfirmState,
  CreditCard,
  TabName,
  ToastItem,
  Transaction,
} from './types';
import {
  formatBRL,
  generateId,
  getTargetName,
  loadInitialState,
  STORAGE_KEY,
  THEME_KEY,
} from './utils/finance';
import { isMasterOwnerEmail, MASTER_OWNER_EMAIL, normalizeEmail } from './utils/validation';
import { createSeedData } from './utils/seedData';
import {
  checkUserEmailAccess,
  clearSeedInCloud,
  createTransactionsInCloud,
  deleteAccountFromCloud,
  deleteAllowedEmailFromCloud,
  deleteCardFromCloud,
  deleteCategoryFromCloud,
  deleteTransactionsInCloud,
  initializeUserWorkspaceIfNeeded,
  patchTransactionStatusInCloud,
  replaceWorkspaceInCloud,
  saveAccountToCloud,
  saveAllowedEmailToCloud,
  saveCardToCloud,
  saveCategoryToCloud,
  subscribeAllowedEmails,
  subscribeUserFinanceData,
  updateTransactionInCloud,
  updateTransferPairInCloud,
} from './services/firestoreSync';
import { AuthScreen } from './components/AuthScreen';
import { AccessDeniedScreen } from './components/AccessDeniedScreen';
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
  const [deniedReason, setDeniedReason] = useState<'unverified' | 'not-listed' | 'disabled'>('not-listed');
  const [isSwitchingGoogleAccount, setIsSwitchingGoogleAccount] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInNewTabHint, setShowOpenInNewTabHint] = useState<boolean>(false);
  const [, setFatalError] = useState<Error | null>(null);

  const [appState, setAppState] = useState<AppState>(EMPTY_APP_STATE);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmail[]>([]);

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
        setAllowedEmails([]);
        setAppState(EMPTY_APP_STATE);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [mapAuthErrorToMessage]);

  // Verify Gmail authorization, initialize workspace, & attach real-time Firestore listeners
  useEffect(() => {
    if (!authReady || !currentUser) return;

    let cancelled = false;
    let unsubListeners: (() => void) | null = null;
    let unsubAllowedEmails: (() => void) | null = null;

    const setupCloudWorkspace = async () => {
      try {
        const access = await checkUserEmailAccess(currentUser.email, currentUser.emailVerified);
        if (cancelled) return;

        if (!access.allowed) {
          setDeniedReason(access.reason);
          setAccessStatus('denied');
          return;
        }

        setAccessStatus('allowed');

        if (isMasterOwnerEmail(currentUser.email)) {
          unsubAllowedEmails = subscribeAllowedEmails((items) => {
            if (!cancelled) {
              setAllowedEmails(items);
            }
          });
        }

        const localFallback = loadInitialState();
        const migratedLocal = await initializeUserWorkspaceIfNeeded(
          currentUser.uid,
          localFallback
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
        let loadedAcc = false;
        let loadedCards = false;
        let loadedCats = false;
        let loadedTxs = false;

        const checkReady = () => {
          if (
            !cancelled &&
            loadedUser &&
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
      if (unsubAllowedEmails) {
        unsubAllowedEmails();
      }
    };
  }, [authReady, currentUser, showToast, surfaceFatalError]);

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

  const handleAddAllowedEmail = async (email: string, label: string): Promise<boolean> => {
    if (!currentUser || !isMasterOwner) return false;
    const normalized = normalizeEmail(email);
    const existing = allowedEmails.find((item) => item.email === normalized);
    try {
      await saveAllowedEmailToCloud(
        currentUser.uid,
        normalized,
        label || existing?.label || '',
        true,
        !!existing
      );
      showToast(existing ? `Acesso de ${normalized} atualizado e liberado!` : `${normalized} liberado para acessar o sistema!`);
      return true;
    } catch (err) {
      surfaceFatalError(err);
      return false;
    }
  };

  const handleToggleAllowedEmail = async (entry: AllowedEmail): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    try {
      await saveAllowedEmailToCloud(currentUser.uid, entry.email, entry.label, !entry.active, true);
      showToast(entry.active ? `Acesso de ${entry.email} bloqueado.` : `Acesso de ${entry.email} liberado!`, 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAllowedEmail = async (entry: AllowedEmail): Promise<void> => {
    if (!currentUser || !isMasterOwner) return;
    const ok = await showConfirm(
      'Remover E-mail Liberado',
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
    if (!currentUser) return;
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
  const allowedEmailsCount = allowedEmails.filter((item) => item.active).length + 1;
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
        allowedEmailsCount={allowedEmailsCount}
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

          {currentTab === 'users' && isMasterOwner && (
            <UsersView
              masterOwnerEmail={MASTER_OWNER_EMAIL}
              allowedEmails={allowedEmails}
              onAddAllowedEmail={handleAddAllowedEmail}
              onToggleAllowedEmail={handleToggleAllowedEmail}
              onDeleteAllowedEmail={handleDeleteAllowedEmail}
            />
          )}

          {currentTab === 'users' && !isMasterOwner && (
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
