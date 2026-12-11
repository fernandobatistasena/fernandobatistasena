import React, { useState } from 'react';
import { UserProfile } from '../types';
import { hashProfilePin } from '../utils/finance';

interface ProfileSelectorScreenProps {
  profiles: UserProfile[];
  userEmail?: string | null;
  userDisplayName?: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onSelectProfile: (profile: UserProfile, rememberDevice: boolean) => void;
  onLogoutGoogle: () => void;
  canCancelSwitch?: boolean;
  onCancelSwitch?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ProfileSelectorScreen: React.FC<ProfileSelectorScreenProps> = ({
  profiles,
  userEmail,
  userDisplayName,
  isDark,
  onToggleTheme,
  onSelectProfile,
  onLogoutGoogle,
  canCancelSwitch = false,
  onCancelSwitch,
}) => {
  const activeProfiles = profiles.filter((p) => p.active);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [pinTarget, setPinTarget] = useState<UserProfile | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState('');
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const logoUrl = `${import.meta.env.BASE_URL}assets/aistudio/FSENA_01b72fda.jpeg`;

  const handleCardClick = (profile: UserProfile) => {
    if (profile.pinHash) {
      setPinTarget(profile);
      setPinValue('');
      setPinError('');
      return;
    }
    onSelectProfile(profile, rememberDevice);
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTarget || !pinTarget.pinHash) return;

    const cleanPin = pinValue.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinError('Digite o PIN de 4 dígitos.');
      return;
    }

    setIsVerifyingPin(true);
    try {
      const hashed = await hashProfilePin(cleanPin);
      if (hashed !== pinTarget.pinHash) {
        setPinError('PIN incorreto. Tente novamente.');
        setPinValue('');
        return;
      }
      const verifiedProfile = pinTarget;
      setPinTarget(null);
      setPinValue('');
      setPinError('');
      onSelectProfile(verifiedProfile, rememberDevice);
    } finally {
      setIsVerifyingPin(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        {canCancelSwitch && onCancelSwitch && (
          <button
            type="button"
            onClick={onCancelSwitch}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-colors"
          >
            Voltar
          </button>
        )}
        <button
          type="button"
          title="Alternar Tema"
          onClick={onToggleTheme}
          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-colors"
        >
          <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`}></i>
        </button>
      </div>

      <div className="max-w-2xl w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-[#f4f5f7] border border-slate-200/80 dark:border-slate-700/70 overflow-hidden shadow-xs">
            <img
              src={logoUrl}
              alt="FSena Finance"
              className="w-full h-full object-cover origin-[50%_29%] scale-[2.75]"
            />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Quem está usando agora?
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Selecione seu usuário para registrar lançamentos com seu nome neste mesmo acesso Google.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {activeProfiles.map((profile) => {
            const isAdmin = profile.role === 'admin';
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => handleCardClick(profile)}
                className="group text-left p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 transition-all flex items-center gap-4 shadow-xs cursor-pointer"
              >
                <div
                  className="w-12 h-12 rounded-2xl text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform"
                  style={{ backgroundColor: profile.avatarColor || '#4f46e5' }}
                >
                  {getInitials(profile.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{profile.name}</p>
                    {profile.pinHash && (
                      <span
                        title="Protegido por PIN"
                        className="text-slate-400 group-hover:text-indigo-500 text-xs shrink-0"
                      >
                        <i className="fa-solid fa-lock"></i>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                        isAdmin
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isAdmin ? 'Administrador' : 'Usuário'}
                    </span>
                    {profile.pinHash && <span className="text-[10px] text-slate-400">PIN de 4 dígitos</span>}
                  </div>
                </div>
                <i className="fa-solid fa-chevron-right text-xs text-slate-300 group-hover:text-indigo-500 transition-colors"></i>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span>Manter este usuário conectado neste aparelho</span>
          </label>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
            {userEmail && (
              <span className="text-slate-400 truncate max-w-[200px]" title={userDisplayName || userEmail}>
                <i className="fa-brands fa-google mr-1"></i>
                {userEmail}
              </span>
            )}
            <button
              type="button"
              onClick={onLogoutGoogle}
              className="text-rose-600 dark:text-rose-400 hover:underline font-semibold shrink-0"
            >
              Sair da conta Google
            </button>
          </div>
        </div>
      </div>

      {/* Modal de PIN */}
      {pinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xs w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl text-white font-bold text-sm flex items-center justify-center shrink-0"
                  style={{ backgroundColor: pinTarget.avatarColor || '#4f46e5' }}
                >
                  {getInitials(pinTarget.name)}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{pinTarget.name}</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Digite seu PIN de 4 dígitos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinTarget(null);
                  setPinValue('');
                  setPinError('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleVerifyPin} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                autoFocus
                value={pinValue}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setPinValue(digits);
                  if (pinError) setPinError('');
                }}
                placeholder="••••"
                className="w-full text-center tracking-[0.6em] text-xl font-extrabold px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              {pinError && <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">{pinError}</p>}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPinTarget(null);
                    setPinValue('');
                    setPinError('');
                  }}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingPin || pinValue.length !== 4}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white"
                >
                  {isVerifyingPin ? 'Verificando...' : 'Entrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
