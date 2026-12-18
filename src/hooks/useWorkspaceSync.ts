import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ensureCompanyStarterDataIfEmpty,
  getSharedSystemById,
  initializePersonalWorkspaceIfNeeded,
  subscribeWorkspaceFinanceData,
} from '../services/firestoreSync';
import { AppState, WorkspaceTarget } from '../types';
import { clearStoredWorkspaceData, loadInitialState } from '../utils/finance';

export const EMPTY_APP_STATE: AppState = {
  isSeedData: false,
  accounts: [],
  cards: [],
  categories: [],
  transactions: [],
};

interface UseWorkspaceSyncParams {
  authReady: boolean;
  currentUser: User | null;
  accessStatus: 'checking' | 'allowed' | 'denied';
  needsOnboarding: boolean;
  isMasterOwner: boolean;
  activeSystemId: string;
  setActiveSystemId: (id: string) => void;
  setBoundSystemName: (name: string | null) => void;
  clearRememberedSystem: (uid: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  surfaceFatalError: (err: unknown) => void;
}

export function useWorkspaceSync({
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
}: UseWorkspaceSyncParams) {
  const [appState, setAppState] = useState<AppState>(EMPTY_APP_STATE);
  const [cloudReady, setCloudReady] = useState<boolean>(false);

  const resetWorkspaceState = useCallback(() => {
    setCloudReady(false);
    setAppState(EMPTY_APP_STATE);
  }, []);

  const activeWorkspace: WorkspaceTarget = useMemo(() => {
    if (activeSystemId) {
      return { collection: 'systems', id: activeSystemId };
    }
    return { collection: 'users', id: currentUser?.uid || '' };
  }, [activeSystemId, currentUser?.uid]);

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
            clearStoredWorkspaceData();
          }

          if (migratedLocal && !localFallback?.isSeedData) {
            showToast('Seus lançamentos locais foram migrados para a nuvem!');
          }
        } else {
          const sys = await getSharedSystemById(activeWorkspace.id);
          if (cancelled) return;

          if (!sys) {
            if (isMasterOwner) {
              clearRememberedSystem(currentUser.uid);
            }
            setBoundSystemName(null);
            setActiveSystemId('');
            return;
          }
          setBoundSystemName(sys.name);

          // Idempotently ensure starter collections exist if an onboarding batch was interrupted
          await ensureCompanyStarterDataIfEmpty(activeWorkspace);
          if (cancelled) return;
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
          onError: (err) => {
            if (!cancelled) {
              surfaceFatalError(err);
            }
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
  }, [
    authReady,
    currentUser,
    accessStatus,
    needsOnboarding,
    isMasterOwner,
    activeWorkspace,
    setActiveSystemId,
    setBoundSystemName,
    clearRememberedSystem,
    showToast,
    surfaceFatalError,
  ]);

  return {
    appState,
    cloudReady,
    activeWorkspace,
    resetWorkspaceState,
  };
}
