import { User } from 'firebase/auth';
import { TransactionModalConfig, TransactionSaveAction } from '../components/Modals';
import {
  clearSeedInCloud,
  createTransactionsInCloud,
  deleteAccountFromCloud,
  deleteCardFromCloud,
  deleteCategoryFromCloud,
  deleteTransactionsInCloud,
  patchTransactionStatusInCloud,
  replaceWorkspaceInCloud,
  saveAccountToCloud,
  saveCardToCloud,
  saveCategoryToCloud,
  setAccountArchivedInCloud,
  setCardArchivedInCloud,
  setCategoryArchivedInCloud,
  updateTransactionInCloud,
  updateTransferPairInCloud,
} from '../services/firestoreSync';
import { Account, AppState, Category, CreditCard, Transaction, WorkspaceTarget } from '../types';
import { formatBRL, generateId, getTargetName } from '../utils/finance';
import {
  checkAccountDeletionIntegrity,
  checkCardDeletionIntegrity,
  checkCategoryDeletionIntegrity,
} from '../utils/integrity';
import { createSeedData } from '../utils/seedData';

interface UseFinanceActionsParams {
  currentUser: User | null;
  activeWorkspace: WorkspaceTarget;
  appState: AppState;
  setSelectedMonth: (month: number) => void;
  setSelectedYear: (year: number) => void;
  setTxModalConfig: (config: TransactionModalConfig) => void;
  setPayBillTx: (tx: Transaction | null) => void;
  setAccountModalState: (state: { isOpen: boolean; account: Account | null }) => void;
  setCardModalState: (state: { isOpen: boolean; card: CreditCard | null }) => void;
  setCategoryModalState: (state: { isOpen: boolean; category: Category | null }) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  showConfirm: (title: string, message: string) => Promise<boolean>;
  surfaceFatalError: (err: unknown) => void;
}

export function useFinanceActions({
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
}: UseFinanceActionsParams) {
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
    const usableAccounts = appState.accounts.filter((a) => !a.archived);
    if (usableAccounts.length === 0) {
      showToast('Cadastre ou reative uma conta bancária antes de realizar a baixa.', 'error');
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

  const handleArchiveAccount = async (accId: string) => {
    if (!currentUser) return;
    const acc = appState.accounts.find((a) => a.id === accId);
    if (!acc || acc.archived) return;
    const ok = await showConfirm(
      'Arquivar Conta',
      `Deseja arquivar a conta "${acc.name}"? Ela sairá das seleções de novos lançamentos, mantendo todo o histórico e saldo preservados.`
    );
    if (!ok) return;
    try {
      await setAccountArchivedInCloud(activeWorkspace, accId, true);
      showToast('Conta arquivada! O histórico foi preservado e você pode reativá-la quando quiser.', 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteAccount = async (accId: string) => {
    if (!currentUser) return;
    const acc = appState.accounts.find((a) => a.id === accId);
    const integrity = checkAccountDeletionIntegrity(acc, appState.transactions);

    if (!integrity.allowed) {
      showToast(
        acc?.archived
          ? integrity.reason
          : `${integrity.reason} Se não for mais utilizá-la, use a opção Arquivar.`,
        'error'
      );
      return;
    }

    const ok = await showConfirm(
      'Excluir Conta',
      'Esta conta não possui lançamentos vinculados e será excluída permanentemente. Deseja continuar?'
    );
    if (!ok) return;
    try {
      await deleteAccountFromCloud(activeWorkspace, accId);
      showToast('Conta excluída.');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Exclusão bloqueada:')) {
        showToast(err.message, 'error');
        return;
      }
      surfaceFatalError(err);
    }
  };

  const handleReactivateAccount = async (accId: string) => {
    if (!currentUser) return;
    try {
      await setAccountArchivedInCloud(activeWorkspace, accId, false);
      showToast('Conta reativada!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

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

  const handleArchiveCard = async (cardId: string) => {
    if (!currentUser) return;
    const card = appState.cards.find((c) => c.id === cardId);
    if (!card || card.archived) return;
    const ok = await showConfirm(
      'Arquivar Cartão',
      `Deseja arquivar o cartão "${card.name}"? Ele não aparecerá em novas compras, mantendo faturas e parcelas históricas intactas.`
    );
    if (!ok) return;
    try {
      await setCardArchivedInCloud(activeWorkspace, cardId, true);
      showToast('Cartão arquivado! Você pode reativá-lo quando quiser.', 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!currentUser) return;
    const card = appState.cards.find((c) => c.id === cardId);
    const integrity = checkCardDeletionIntegrity(card, appState.transactions);

    if (!integrity.allowed) {
      showToast(
        card?.archived
          ? integrity.reason
          : `${integrity.reason} Se não for mais utilizá-lo, use a opção Arquivar.`,
        'error'
      );
      return;
    }

    const ok = await showConfirm(
      'Excluir Cartão',
      'Este cartão não possui lançamentos vinculados e será excluído permanentemente. Deseja continuar?'
    );
    if (!ok) return;
    try {
      await deleteCardFromCloud(activeWorkspace, cardId);
      showToast('Cartão excluído.');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Exclusão bloqueada:')) {
        showToast(err.message, 'error');
        return;
      }
      surfaceFatalError(err);
    }
  };

  const handleReactivateCard = async (cardId: string) => {
    if (!currentUser) return;
    try {
      await setCardArchivedInCloud(activeWorkspace, cardId, false);
      showToast('Cartão reativado!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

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

  const handleArchiveCategory = async (catId: string) => {
    if (!currentUser) return;
    const cat = appState.categories.find((c) => c.id === catId);
    if (!cat || cat.archived) return;
    const ok = await showConfirm(
      'Arquivar Categoria',
      `Deseja arquivar a categoria "${cat.name}"? Ela sairá de novos lançamentos mantendo seus relatórios históricos íntegros.`
    );
    if (!ok) return;
    try {
      await setCategoryArchivedInCloud(activeWorkspace, catId, true);
      showToast('Categoria arquivada! Você pode reativá-la na seção de arquivadas.', 'info');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!currentUser) return;
    const cat = appState.categories.find((c) => c.id === catId);
    const integrity = checkCategoryDeletionIntegrity(cat, appState.transactions);

    if (!integrity.allowed) {
      showToast(
        cat?.archived
          ? integrity.reason
          : `${integrity.reason} Se não for mais utilizá-la, use a opção Arquivar.`,
        'error'
      );
      return;
    }

    const ok = await showConfirm('Excluir Categoria', 'Deseja excluir esta categoria permanentemente?');
    if (!ok) return;
    try {
      await deleteCategoryFromCloud(activeWorkspace, catId);
      showToast('Categoria excluída.');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Exclusão bloqueada:')) {
        showToast(err.message, 'error');
        return;
      }
      surfaceFatalError(err);
    }
  };

  const handleReactivateCategory = async (catId: string) => {
    if (!currentUser) return;
    try {
      await setCategoryArchivedInCloud(activeWorkspace, catId, false);
      showToast('Categoria reativada!');
    } catch (err) {
      surfaceFatalError(err);
    }
  };

  const handleRestoreBackupState = async (newState: AppState): Promise<void> => {
    if (!currentUser) return;
    await replaceWorkspaceInCloud(activeWorkspace, newState, false);
  };

  return {
    handleClearSeed,
    handleRestoreSeed,
    handleToggleTransactionStatus,
    handleDeleteTransaction,
    handleDeleteAllOpenPayables,
    handleOpenPayBill,
    handleConfirmPayBill,
    handleReversePayment,
    handleSaveTransactions,
    handleSaveAccount,
    handleArchiveAccount,
    handleDeleteAccount,
    handleReactivateAccount,
    handleSaveCard,
    handleArchiveCard,
    handleDeleteCard,
    handleReactivateCard,
    handleSaveCategory,
    handleArchiveCategory,
    handleDeleteCategory,
    handleReactivateCategory,
    handleRestoreBackupState,
  };
}
