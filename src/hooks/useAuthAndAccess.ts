import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS, isBootstrapMasterEmail } from '../config/platform';
import {
  auth,
  consumeGoogleRedirectResult,
  getFirebaseAuthErrorCode,
  isInsideIframe,
  logoutUser,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../firebase';
import {
  checkUserEmailAccess,
  completeUserOnboardingInCloud,
  ensureBootstrapPlatformAdminInCloud,
  selfRegisterAdminWithWorkspaceInCloud,
  subscribeAllowedEmails,
  subscribeCompanyAllowedEmails,
  subscribePlatformAdmins,
  subscribeSharedSystems,
} from '../services/firestoreSync';
import { AccessDeniedReason, AllowedEmail, CompanyRole, PlatformAdmin, SharedSystem, TabName } from '../types';

interface UseAuthAndAccessParams {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  showConfirm: (title: string, message: string) => Promise<boolean>;
  surfaceFatalError: (err: unknown) => void;
  setCurrentTab: (tab: TabName) => void;
  onResetWorkspaceState: () => void;
}

export function useAuthAndAccess({
  showToast,
  showConfirm,
  surfaceFatalError,
  setCurrentTab,
  onResetWorkspaceState,
}: UseAuthAndAccessParams) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [accessStatus, setAccessStatus] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const [deniedReason, setDeniedReason] = useState<AccessDeniedReason>('not-listed');
  const [userRole, setUserRole] = useState<'master' | CompanyRole>('member');
  const [isSwitchingGoogleAccount, setIsSwitchingGoogleAccount] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInNewTabHint, setShowOpenInNewTabHint] = useState<boolean>(false);

  const [platformAdmins, setPlatformAdmins] = useState<PlatformAdmin[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmail[]>([]);
  const [sharedSystems, setSharedSystems] = useState<SharedSystem[]>([]);
  const [activeSystemId, setActiveSystemId] = useState<string>('');
  const [boundSystemName, setBoundSystemName] = useState<string | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [isNewSelfOnboard, setIsNewSelfOnboard] = useState<boolean>(false);
  const [onboardingName, setOnboardingName] = useState<string>('');
  const [onboardingPhone, setOnboardingPhone] = useState<string>('');
  const [onboardingCompanyName, setOnboardingCompanyName] = useState<string | null>(null);

  const readRememberedSystemId = useCallback((uid: string): string => {
    try {
      return (
        localStorage.getItem(`${STORAGE_KEYS.activeSystemPrefix}${uid}`) ||
        localStorage.getItem(`${LEGACY_STORAGE_KEYS.activeSystemPrefix}${uid}`) ||
        ''
      );
    } catch {
      return '';
    }
  }, []);

  const clearRememberedSystem = useCallback((uid: string) => {
    try {
      localStorage.removeItem(`${STORAGE_KEYS.activeSystemPrefix}${uid}`);
      localStorage.removeItem(`${LEGACY_STORAGE_KEYS.activeSystemPrefix}${uid}`);
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistRememberedSystem = useCallback(
    (uid: string, systemId: string) => {
      try {
        if (systemId) {
          localStorage.setItem(`${STORAGE_KEYS.activeSystemPrefix}${uid}`, systemId);
        } else {
          clearRememberedSystem(uid);
        }
      } catch {
        // ignore storage errors
      }
    },
    [clearRememberedSystem]
  );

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

  useEffect(() => {
    let active = true;

    void consumeGoogleRedirectResult().catch((err) => {
      if (!active) return;
      const code = getFirebaseAuthErrorCode(err);
      if (
        code === 'auth/missing-initial-state' ||
        code === 'auth/no-auth-event' ||
        code === 'auth/web-storage-unsupported'
      ) {
        return;
      }
      setAuthError(mapAuthErrorToMessage(err));
    });

    let resolvedAuth = false;
    const authFallbackTimer = setTimeout(() => {
      if (!active || resolvedAuth) return;
      setCurrentUser(auth.currentUser);
      setAuthReady(true);
    }, 8000);

    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        resolvedAuth = true;
        clearTimeout(authFallbackTimer);
        setCurrentUser(user);
        setAuthReady(true);
        setAccessStatus('checking');
        onResetWorkspaceState();
        if (user) {
          setAuthError(null);
          setShowOpenInNewTabHint(false);
        } else {
          setUserRole('member');
          setPlatformAdmins([]);
          setAllowedEmails([]);
          setSharedSystems([]);
          setActiveSystemId('');
          setBoundSystemName(null);
          setNeedsOnboarding(false);
          setIsNewSelfOnboard(false);
          setOnboardingName('');
          setOnboardingPhone('');
          setOnboardingCompanyName(null);
        }
      },
      (err) => {
        resolvedAuth = true;
        clearTimeout(authFallbackTimer);
        if (!active) return;
        setCurrentUser(null);
        setAuthReady(true);
        setAuthError(mapAuthErrorToMessage(err));
      }
    );

    return () => {
      active = false;
      clearTimeout(authFallbackTimer);
      unsub();
    };
  }, [mapAuthErrorToMessage, onResetWorkspaceState]);

  useEffect(() => {
    if (!authReady || !currentUser) return;

    let cancelled = false;
    let unsubAllowedEmails: (() => void) | null = null;
    let unsubSharedSystems: (() => void) | null = null;
    let unsubPlatformAdmins: (() => void) | null = null;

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
          if (currentUser.email && isBootstrapMasterEmail(currentUser.email)) {
            void ensureBootstrapPlatformAdminInCloud(
              currentUser.uid,
              currentUser.email,
              currentUser.displayName
            ).catch(() => {
              // Non-fatal: bootstrap access works even before platform_admins doc is seeded
            });
          }

          setActiveSystemId(readRememberedSystemId(currentUser.uid));

          unsubPlatformAdmins = subscribePlatformAdmins(
            (items) => {
              if (!cancelled) setPlatformAdmins(items);
            },
            (err) => {
              if (!cancelled) surfaceFatalError(err);
            }
          );
          unsubAllowedEmails = subscribeAllowedEmails(
            (items) => {
              if (!cancelled) setAllowedEmails(items);
            },
            (err) => {
              if (!cancelled) surfaceFatalError(err);
            }
          );
          unsubSharedSystems = subscribeSharedSystems(
            (items) => {
              if (!cancelled) setSharedSystems(items);
            },
            (err) => {
              if (!cancelled) surfaceFatalError(err);
            }
          );
        } else {
          setActiveSystemId(access.systemId);
          setAllowedEmails([]);
          setPlatformAdmins([]);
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
      if (unsubPlatformAdmins) unsubPlatformAdmins();
      if (unsubAllowedEmails) unsubAllowedEmails();
      if (unsubSharedSystems) unsubSharedSystems();
    };
  }, [authReady, currentUser, readRememberedSystemId, surfaceFatalError]);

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

    const unsub = subscribeCompanyAllowedEmails(
      activeSystemId,
      (items) => {
        setAllowedEmails(items);
      },
      (err) => {
        surfaceFatalError(err);
      }
    );
    return () => unsub();
  }, [authReady, currentUser, accessStatus, needsOnboarding, userRole, activeSystemId, surfaceFatalError]);

  const isMasterOwner = userRole === 'master';
  const canManageUsers = isMasterOwner || (userRole === 'admin' && !!activeSystemId);

  const activeSystemName = useMemo(() => {
    if (!activeSystemId) return null;
    return sharedSystems.find((s) => s.id === activeSystemId)?.name || boundSystemName;
  }, [activeSystemId, sharedSystems, boundSystemName]);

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

  const handleChangeActiveSystem = (systemId: string, switchToDashboard = false) => {
    if (!currentUser || !isMasterOwner) return;
    persistRememberedSystem(currentUser.uid, systemId);
    setActiveSystemId(systemId);
    if (switchToDashboard) {
      setCurrentTab('dashboard');
    }
    const label = systemId
      ? sharedSystems.find((s) => s.id === systemId)?.name || 'Empresa'
      : 'Meu Ambiente Pessoal';
    showToast(`Alternado para: ${label}`, 'info');
  };

  return {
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
    boundSystemName,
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
  };
}
