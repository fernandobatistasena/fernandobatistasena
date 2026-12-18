/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { CloudDownload, Loader2, ShieldCheck } from 'lucide-react';
import { APP_BRAND } from './config/platform';
import { isInsideIframe } from './firebase';
import { useAdminActions } from './hooks/useAdminActions';
import { useAuthAndAccess } from './hooks/useAuthAndAccess';
import { useFeedback } from './hooks/useFeedback';
import { useFinanceActions } from './hooks/useFinanceActions';
import { useTheme } from './hooks/useTheme';
import { useWorkspaceSync } from './hooks/useWorkspaceSync';
import { Account, Category, CreditCard, TabName, Transaction } from './types';
import { loadInitialState } from './utils/finance';
import { MASTER_OWNER_EMAIL } from './utils/validation';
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
} from './components/Modals';

function StallSafeLoadingScreen({
  icon,
  message,
  onRetry,
  onSignOut,
}: {
  icon: ReactNode;
  message: string;
  onRetry: () => void;
  onSignOut?: () => void;
}) {
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setStalled(true), 6000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3 text-center">
      {icon}
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{message}</p>
      {stalled && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Recarregar aplicativo
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              Sair da conta
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [currentTab, setCurrentTab] = useState<TabName>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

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

  const { isDark, toggleTheme } = useTheme();
  const { toasts, showToast, confirmState, showConfirm, handleConfirmResult, surfaceFatalError } =
    useFeedback();

  const resetWorkspaceRef = useRef<() => void>(() => {});
  const onResetWorkspaceState = useCallback(() => {
    resetWorkspaceRef.current();
  }, []);

  const {
    currentUser,
    authReady,
    accessStatus,
    deniedReason,
    userRole,
    isMasterOwner,
    canManageUsers,
    platformAdmins,
    allowedEmails,
    sharedSystems,
    activeSystemId,
    setActiveSystemId,
    setBoundSystemName,
    activeSystemName,
    needsOnboarding,
    isNewSelfOnboard,
    onboardingName,
    onboardingPhone,
    onboardingCompanyName,
    isSigningIn,
    isSwitchingGoogleAccount,
    authError,
    showOpenInNewTabHint,
    clearRememberedSystem,
    handleGoogleSignIn,
    handleGoogleRedirectSignIn,
    handleLogout,
    handleSwitchDeniedGoogleAccount,
    handleSignOutDenied,
    handleCompleteOnboarding,
    handleChangeActiveSystem,
  } = useAuthAndAccess({
    showToast,
    showConfirm,
    surfaceFatalError,
    setCurrentTab,
    onResetWorkspaceState,
  });

  const { appState, cloudReady, activeWorkspace, resetWorkspaceState } = useWorkspaceSync({
    authReady,
    currentUser,
    accessStatus,
    needsOnboarding,
    isMasterOwner,
    activeSystemId,
    setActiveSystemId,
    setBoundSystemName,
    clearRememberedSystem,
    showToast,
    surfaceFatalError,
  });

  resetWorkspaceRef.current = resetWorkspaceState;

  const adminActions = useAdminActions({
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
  });

  const financeActions = useFinanceActions({
    currentUser,
    activeWorkspace,
    appState,
    setSelectedMonth,
    setSelectedYear,
    setTxModalConfig,
    setPayBillTx,
    setAccountModalState,
    setCardModalState,
    setCategoryModalState,
    showToast,
    showConfirm,
    surfaceFatalError,
  });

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

  const openTransferModalChecked = () => {
    const activeAccountsCount = appState.accounts.filter((a) => !a.archived).length;
    if (activeAccountsCount < 2) {
      showToast('Cadastre pelo menos 2 contas ativas para realizar uma transferência entre elas.', 'info');
      return;
    }
    setTxModalConfig({ isOpen: true, txId: null, isTransferMode: true });
  };

  if (!authReady) {
    return (
      <StallSafeLoadingScreen
        icon={<Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400" />}
        message={`Carregando ${APP_BRAND.name}...`}
        onRetry={() => window.location.reload()}
      />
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
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (accessStatus === 'checking') {
    return (
      <StallSafeLoadingScreen
        icon={<ShieldCheck className="w-7 h-7 animate-pulse text-indigo-600 dark:text-indigo-400" />}
        message="Verificando autorização da conta..."
        onRetry={() => window.location.reload()}
        onSignOut={() => void handleSignOutDenied()}
      />
    );
  }

  if (accessStatus === 'denied') {
    return (
      <AccessDeniedScreen
        userEmail={currentUser.email}
        reason={deniedReason}
        isSwitching={isSwitchingGoogleAccount}
        isDark={isDark}
        onToggleTheme={toggleTheme}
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
        onToggleTheme={toggleTheme}
        onComplete={handleCompleteOnboarding}
        onSignOut={handleSignOutDenied}
      />
    );
  }

  if (!cloudReady) {
    return (
      <StallSafeLoadingScreen
        icon={<CloudDownload className="w-7 h-7 animate-bounce text-sky-600 dark:text-sky-400" />}
        message="Sincronizando seus dados na nuvem..."
        onRetry={() => window.location.reload()}
        onSignOut={() => void handleSignOutDenied()}
      />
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
        onClearSeed={financeActions.handleClearSeed}
        onRestoreSeed={financeActions.handleRestoreSeed}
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
              openTransferModalChecked();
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
          onToggleTheme={toggleTheme}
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
              onDeleteTransaction={financeActions.handleDeleteTransaction}
              onToggleStatus={financeActions.handleToggleTransactionStatus}
            />
          )}

          {currentTab === 'income-entries' && (
            <IncomeEntriesView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddIncome={() => setTxModalConfig({ isOpen: true, txId: null, fixedType: 'income' })}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={financeActions.handleDeleteTransaction}
              onToggleStatus={financeActions.handleToggleTransactionStatus}
            />
          )}

          {currentTab === 'payables' && (
            <PayablesView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddPayable={() => setTxModalConfig({ isOpen: true, txId: null, isPayableMode: true })}
              onDeleteAllOpen={financeActions.handleDeleteAllOpenPayables}
              onOpenPayBill={financeActions.handleOpenPayBill}
              onReversePayment={financeActions.handleReversePayment}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={financeActions.handleDeleteTransaction}
            />
          )}

          {currentTab === 'accounts' && (
            <AccountsCardsView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onOpenTransferModal={openTransferModalChecked}
              onOpenAccountModal={(accId) => {
                const found = accId ? appState.accounts.find((a) => a.id === accId) || null : null;
                setAccountModalState({ isOpen: true, account: found });
              }}
              onArchiveAccount={financeActions.handleArchiveAccount}
              onDeleteAccount={financeActions.handleDeleteAccount}
              onReactivateAccount={financeActions.handleReactivateAccount}
              onOpenPixZoomModal={(acc) => setPixZoomAccount(acc)}
              onOpenCardModal={(cardId) => {
                const found = cardId ? appState.cards.find((c) => c.id === cardId) || null : null;
                setCardModalState({ isOpen: true, card: found });
              }}
              onArchiveCard={financeActions.handleArchiveCard}
              onDeleteCard={financeActions.handleDeleteCard}
              onReactivateCard={financeActions.handleReactivateCard}
            />
          )}

          {currentTab === 'transfers' && (
            <TransfersView
              appState={appState}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onAddTransfer={openTransferModalChecked}
              onEditTransaction={(txId) => setTxModalConfig({ isOpen: true, txId })}
              onDeleteTransaction={financeActions.handleDeleteTransaction}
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
              onArchiveCategory={financeActions.handleArchiveCategory}
              onDeleteCategory={financeActions.handleDeleteCategory}
              onReactivateCategory={financeActions.handleReactivateCategory}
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
              platformAdmins={platformAdmins}
              onCreateSystem={adminActions.handleCreateSystem}
              onRenameSystem={adminActions.handleRenameSystem}
              onToggleSystemActive={adminActions.handleToggleSystemActive}
              onDeleteSystem={adminActions.handleDeleteSystem}
              onSelectActiveSystem={(id) => handleChangeActiveSystem(id, true)}
              onAddAllowedEmail={adminActions.handleAddAllowedEmail}
              onUpdateAllowedEmailSystem={adminActions.handleUpdateAllowedEmailSystem}
              onUpdateAllowedEmailRole={adminActions.handleUpdateAllowedEmailRole}
              onToggleAllowedEmail={adminActions.handleToggleAllowedEmail}
              onDeleteAllowedEmail={adminActions.handleDeleteAllowedEmail}
              onAddPlatformAdmin={adminActions.handleAddPlatformAdmin}
              onTogglePlatformAdmin={adminActions.handleTogglePlatformAdmin}
              onDeletePlatformAdmin={adminActions.handleDeletePlatformAdmin}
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
              onRestoreState={financeActions.handleRestoreBackupState}
              onShowToast={showToast}
            />
          )}
        </main>
      </div>

      <TransactionModal
        config={txModalConfig}
        appState={appState}
        onClose={() => setTxModalConfig({ isOpen: false, txId: null })}
        onSave={financeActions.handleSaveTransactions}
        onShowToast={showToast}
      />

      <PayBillModal
        tx={payBillTx}
        accounts={appState.accounts}
        transactions={appState.transactions}
        onClose={() => setPayBillTx(null)}
        onConfirmPay={financeActions.handleConfirmPayBill}
      />

      <AccountModal
        isOpen={accountModalState.isOpen}
        editingAccount={accountModalState.account}
        onClose={() => setAccountModalState({ isOpen: false, account: null })}
        onSave={financeActions.handleSaveAccount}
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
        onSave={financeActions.handleSaveCard}
        onShowToast={showToast}
      />

      <CategoryModal
        isOpen={categoryModalState.isOpen}
        editingCategory={categoryModalState.category}
        onClose={() => setCategoryModalState({ isOpen: false, category: null })}
        onSave={financeActions.handleSaveCategory}
      />

      <ConfirmModal confirmState={confirmState} onResult={handleConfirmResult} />

      <ToastContainer toasts={toasts} />
    </div>
  );
}
