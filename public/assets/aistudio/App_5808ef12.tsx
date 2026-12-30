/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FormEvent, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { BookOpen, Building2, KeyRound, UserCheck, Users } from 'lucide-react';
import {
  clearDaftarAuthSession,
  EMAIL_AUTH_CONSOLE_URL,
  isSyntheticEmail,
  isWorkerEmail,
  provisionWorkerAuth,
  revokeWorkerAuth,
  setOwnerSession,
  signInBusiness,
  signInWorker,
  signUpBusiness,
  updateOwnerPassword,
  waitForAuthSetup,
} from './bizAuth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceBar } from './components/WorkspaceBar';
import { installDaftarBridge } from './daftarBridge';
import { auth, googleProvider } from './firebase';
import {
  acceptWorkspaceInvite,
  ensureUserAndWorkspace,
  renameWorkspace,
} from './workspaceService';

interface ActiveWorkspace {
  workspaceId: string;
  workspaceName: string;
  role: 'owner' | 'editor';
}

type AuthMode = 'login' | 'signup' | 'worker';

function getPendingInvite(): { ws: string; inv: string } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const ws = params.get('ws')?.trim() || '';
    const inv = params.get('inv')?.trim() || '';
    if (ws && inv) return { ws, inv };
  } catch {
    // ignore URL parsing errors
  }
  return null;
}

function clearInviteParams() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('ws');
    url.searchParams.delete('inv');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

function DaftarimShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<ActiveWorkspace | null>(null);
  const [bootError, setBootError] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [bizInput, setBizInput] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [pw2Input, setPw2Input] = useState('');
  const [workerCodeInput, setWorkerCodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [showConsoleLink, setShowConsoleLink] = useState(false);
  const [signInBusy, setSignInBusy] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<{ ws: string; inv: string } | null>(() =>
    getPendingInvite()
  );
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [exitConfirm, setExitConfirm] = useState(false);
  const scriptLoadedRef = useRef(false);
  const exitConfirmRef = useRef(false);
  const allowingExitRef = useRef(false);

  useEffect(() => {
    exitConfirmRef.current = exitConfirm;
  }, [exitConfirm]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const userUid = user?.uid ?? null;
  const wsId = workspace?.workspaceId ?? null;
  const wsName = workspace?.workspaceName ?? '';
  const wsRole = workspace?.role ?? 'editor';

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      document.body.classList.remove('gated', 'wk');
      setWorkspace(null);
      return;
    }

    let cancelled = false;
    setBootError('');
    (async () => {
      try {
        await waitForAuthSetup();
        if (cancelled || !auth.currentUser) return;
        const ws = await ensureUserAndWorkspace(auth.currentUser);
        if (cancelled) return;
        setWorkspace((prev) =>
          prev &&
          prev.workspaceId === ws.workspaceId &&
          prev.workspaceName === ws.workspaceName &&
          prev.role === ws.role
            ? prev
            : ws
        );
      } catch (err) {
        if (cancelled) return;
        if (isWorkerEmail(user.email)) {
          const msg = err instanceof Error ? err.message : 'Xodim kodingiz bekor qilingan.';
          clearDaftarAuthSession();
          setAuthMode('worker');
          setAuthError(msg);
          await signOut(auth);
          return;
        }
        setBootError('Bulutli bazaga ulanib bo‘lmadi. Qayta urinib ko‘ring.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, userUid]);

  const handleSignOut = async () => {
    window.__daftarUnsub?.();
    clearDaftarAuthSession();
    await signOut(auth);
    window.location.reload();
  };

  // Install bridge, cloud auth hooks, and load Daftarim engine once workspace is ready
  useEffect(() => {
    if (!user || !wsId || pendingInvite) return;

    const bizLoginName = (user.displayName || wsName || '').trim();
    const isWorker = isWorkerEmail(user.email);
    window.__daftarIsCloudAuth = true;
    window.__daftarIsWorker = isWorker;
    window.__daftarUid = user.uid;
    if (!isWorker) {
      // Ensure returning owner stays permanently signed in without seeing the legacy #gate screen
      try {
        const existing = localStorage.getItem('sess');
        if (!existing) {
          setOwnerSession(bizLoginName);
        }
      } catch {
        // ignore storage errors
      }
    }
    window.__daftarSignOut = handleSignOut;
    window.__daftarProvisionWorker =
      wsRole === 'owner'
        ? async (workerName: string, code: string, oldAuthUid?: string) => {
            const targetBiz = bizLoginName || localStorage.getItem('shop_name') || wsName;
            return provisionWorkerAuth(wsId, targetBiz, workerName, code, oldAuthUid);
          }
        : undefined;
    window.__daftarRevokeWorker =
      wsRole === 'owner'
        ? async (authUid: string) => {
            await revokeWorkerAuth(wsId, authUid);
          }
        : undefined;
    window.__daftarUpdatePassword =
      wsRole === 'owner' && isSyntheticEmail(user.email)
        ? async (newPassword: string) => {
            await updateOwnerPassword(newPassword);
          }
        : undefined;
    window.__daftarRenameWorkspace =
      wsRole === 'owner'
        ? async (newName: string) => {
            const saved = await renameWorkspace(user.uid, wsId, newName);
            setWorkspace((prev) => (prev ? { ...prev, workspaceName: saved } : prev));
          }
        : undefined;

    const cleanupBridge = installDaftarBridge(wsId, user);

    if (!scriptLoadedRef.current) {
      scriptLoadedRef.current = true;
      const script = document.createElement('script');
      script.src = '/daftarim-core.js';
      script.async = false;
      script.onerror = () => {
        setBootError('Ilova skripti yuklanmadi. Sahifani qayta yangilang.');
      };
      document.body.appendChild(script);
    }

    return () => {
      cleanupBridge();
    };
  }, [userUid, wsId, wsRole, wsName, pendingInvite]);

  // Keep phone back button navigating inside Daftarim; ask Ha/Yo‘q before exiting
  useEffect(() => {
    if (!user || !wsId || pendingInvite) return;

    const pushGuard = () => {
      try {
        window.history.pushState({ daftarGuard: true }, '', window.location.href);
      } catch {
        // ignore history API errors
      }
    };

    const ensureGuard = () => {
      if (allowingExitRef.current) return;
      try {
        if (!window.history.state?.daftarGuard) {
          pushGuard();
        }
      } catch {
        // ignore history API errors
      }
    };

    ensureGuard();

    const onInteract = () => ensureGuard();
    window.addEventListener('pointerdown', onInteract, { passive: true });
    window.addEventListener('click', onInteract, { passive: true });
    window.addEventListener('touchstart', onInteract, { passive: true });

    const onPopState = () => {
      if (allowingExitRef.current) return;

      // 0) If exit confirmation modal is already open, close it (same as "Yo‘q")
      if (exitConfirmRef.current) {
        setExitConfirm(false);
        pushGuard();
        return;
      }

      // 1) Close top React modal (Qurilmalar va jamoa) if open
      if (window.__daftarCloseWsModal && window.__daftarCloseWsModal()) {
        pushGuard();
        return;
      }

      // 2) Navigate back inside Daftarim screens/overlays/tabs
      if (window.__daftarGoBack && window.__daftarGoBack()) {
        pushGuard();
        return;
      }

      // 3) Already on root home screen -> ask before exiting
      setExitConfirm(true);
      pushGuard();
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('click', onInteract);
      window.removeEventListener('touchstart', onInteract);
    };
  }, [userUid, wsId, pendingInvite]);

  const handleConfirmExit = () => {
    allowingExitRef.current = true;
    setExitConfirm(false);
    try {
      if (window.history.length > 2) {
        window.history.go(-2);
      } else {
        window.history.back();
      }
    } catch {
      window.history.back();
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setShowConsoleLink(false);

    const cleanBiz = bizInput.trim();
    if (!cleanBiz) {
      setAuthError('Business nomini yozing.');
      return;
    }

    if (authMode === 'signup') {
      if (pwInput.length < 6) {
        setAuthError('Parol kamida 6 belgidan iborat bo‘lishi kerak.');
        return;
      }
      if (pwInput !== pw2Input) {
        setAuthError('Parollar bir xil emas.');
        return;
      }
    }

    setSignInBusy(true);
    try {
      if (authMode === 'signup') {
        await signUpBusiness(cleanBiz, pwInput);
      } else if (authMode === 'login') {
        await signInBusiness(cleanBiz, pwInput);
      } else {
        await signInWorker(cleanBiz, workerCodeInput);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Kirishda xatolik yuz berdi.';
      setAuthError(message);
      setShowConsoleLink(message.includes('Firebase Console'));
    } finally {
      setSignInBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSignInBusy(true);
    setAuthError('');
    setShowConsoleLink(false);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('Google orqali kirish bekor qilindi yoki brauzer oynani blokladi.');
    } finally {
      setSignInBusy(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!user || !pendingInvite) return;
    setInviteBusy(true);
    setInviteError('');
    try {
      await acceptWorkspaceInvite(pendingInvite.ws, pendingInvite.inv, user);
      clearDaftarAuthSession();
      clearInviteParams();
      setPendingInvite(null);
      window.location.reload();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Taklifni qabul qilib bo‘lmadi.');
    } finally {
      setInviteBusy(false);
    }
  };

  if (!authReady || (user && !workspace && !bootError)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
        <div className="w-12 h-12 rounded-2xl bg-[var(--main)] text-white flex items-center justify-center mb-3 shadow-md">
          <BookOpen className="w-6 h-6" />
        </div>
        <p className="text-sm text-[var(--mute)]">Yuklanmoqda…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--ink)]">
        <div className="w-full max-w-[410px] bg-[var(--card)] border border-[var(--line)] rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8b4dff] to-[#d946a8] text-white flex items-center justify-center shrink-0 shadow-md">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-[var(--main)] m-0 leading-tight">
                Daftarim
              </h1>
              <p className="text-xs text-[var(--mute)] m-0">
                Nasiya va qarz daftari · Barcha qurilmalarda sinxron
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--bg)] border border-[var(--line)] mb-5">
            {(
              [
                ['login', 'Kirish'],
                ['signup', 'Sign up'],
                ['worker', 'Xodim'],
              ] as Array<[AuthMode, string]>
            ).map(([mode, label]) => {
              const active = authMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAuthMode(mode);
                    setAuthError('');
                    setShowConsoleLink(false);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold border-0 transition-colors ${
                    active
                      ? 'bg-[var(--main)] text-white shadow-sm'
                      : 'bg-transparent text-[var(--mute)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {pendingInvite && (
            <div className="rounded-2xl border border-amber-400/60 bg-amber-500/10 p-3 mb-4 text-xs text-[var(--ink)] flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Sizda umumiy daftar taklifi bor. Kirgach qo‘shilishingiz mumkin.</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
            <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[var(--main)]" />
                Business nomi
              </span>
              <input
                type="text"
                autoComplete="username"
                value={bizInput}
                onChange={(e) => setBizInput(e.target.value)}
                placeholder="Masalan, Baraka do‘koni"
                className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm min-h-0"
              />
            </label>

            {authMode === 'worker' ? (
              <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[var(--main)]" />
                  Xodim kodi
                </span>
                <input
                  type="text"
                  autoComplete="off"
                  value={workerCodeInput}
                  onChange={(e) => setWorkerCodeInput(e.target.value)}
                  placeholder="Masalan, A7K2M9"
                  className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm min-h-0 uppercase tracking-wider font-mono"
                />
              </label>
            ) : (
              <>
                <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[var(--main)]" />
                    Parol {authMode === 'signup' ? '(kamida 6 belgi)' : ''}
                  </span>
                  <input
                    type="password"
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    value={pwInput}
                    onChange={(e) => setPwInput(e.target.value)}
                    placeholder="••••••"
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm min-h-0"
                  />
                </label>

                {authMode === 'signup' && (
                  <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                    <span>Parolni takrorlang</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={pw2Input}
                      onChange={(e) => setPw2Input(e.target.value)}
                      placeholder="••••••"
                      className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm min-h-0"
                    />
                  </label>
                )}
              </>
            )}

            {authError && (
              <div className="rounded-xl border border-red-300 bg-red-500/10 text-[var(--debt)] text-xs p-3 leading-relaxed">
                <div>{authError}</div>
                {showConsoleLink && (
                  <a
                    href={EMAIL_AUTH_CONSOLE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block mt-1.5 underline font-semibold text-[var(--main)]"
                  >
                    Firebase Console’da ochish →
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={signInBusy}
              className="w-full py-3 px-4 mt-1 rounded-2xl font-semibold text-sm text-white border-0 bg-gradient-to-br from-[#7c3aed] to-[#5b2bd9] shadow-md disabled:opacity-60"
            >
              {signInBusy
                ? 'Tekshirilmoqda…'
                : authMode === 'signup'
                  ? 'Ro‘yxatdan o‘tish'
                  : 'Kirish'}
            </button>
          </form>

          <p className="text-[11px] text-[var(--mute)] text-center mt-3 mb-0 leading-relaxed">
            {authMode === 'worker'
              ? 'Business egasi bergan nomi va kodingiz bilan kiring.'
              : 'Bir nechta telefonda bir xil Business nomi va parol bilan kirsangiz, barcha yozuvlar jonli sinxron ishlaydi.'}
          </p>

          <div className="mt-4 pt-3 border-t border-[var(--line)]">
            <button
              type="button"
              disabled={signInBusy}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-2.5 px-3 rounded-xl text-xs font-medium text-[var(--mute)] border border-[var(--line)] bg-transparent disabled:opacity-60"
            >
              Google akkaunt bilan kirish (eski daftar uchun)
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-[var(--bg)] text-[var(--ink)]">
        <div className="w-full max-w-[400px] bg-[var(--card)] border border-[var(--line)] rounded-3xl p-6 text-center shadow-lg">
          <h2 className="text-lg font-bold text-[var(--main)] mb-2">Ulanish xatosi</h2>
          <p className="text-sm text-[var(--mute)] mb-4">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 rounded-2xl bg-[var(--main)] text-white font-semibold border-0"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  if (pendingInvite && workspace) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-[var(--bg)] text-[var(--ink)]">
        <div className="w-full max-w-[400px] bg-[var(--card)] border border-[var(--line)] rounded-3xl p-6 shadow-xl">
          <h2 className="text-xl font-bold text-[var(--main)] mb-2">Guruh taklifi</h2>
          {isSyntheticEmail(user.email) ? (
            <p className="text-sm text-[var(--mute)] mb-4">
              Email orqali taklifni qabul qilish uchun Google akkaunt bilan kiring.
            </p>
          ) : (
            <p className="text-sm text-[var(--mute)] mb-4">
              <b>{user.email}</b> sifatida umumiy daftarga qo‘shilishni xohlaysizmi?
            </p>
          )}
          {inviteError && (
            <div className="rounded-xl border border-red-300 bg-red-500/10 text-[var(--debt)] text-xs p-3 mb-4">
              {inviteError}
            </div>
          )}
          {!isSyntheticEmail(user.email) && (
            <button
              type="button"
              disabled={inviteBusy}
              onClick={() => void handleAcceptInvite()}
              className="w-full py-3 rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#5b2bd9] text-white font-semibold border-0 mb-2.5 disabled:opacity-60"
            >
              {inviteBusy ? 'Qo‘shilmoqda…' : 'Qo‘shilish'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              clearInviteParams();
              setPendingInvite(null);
            }}
            className="w-full py-3 rounded-2xl border border-[var(--line)] bg-transparent text-sm text-[var(--ink)]"
          >
            O‘z daftarimni ochish
          </button>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  return (
    <>
      <WorkspaceBar
        user={user}
        workspaceId={workspace.workspaceId}
        workspaceName={workspace.workspaceName}
        role={workspace.role}
        onSignOut={() => void handleSignOut()}
        onWorkspaceChanged={() => window.location.reload()}
      />
      <main id="app">Yuklanmoqda…</main>
      <button id="fab" type="button" aria-label="Qo‘shimcha">
        ›
      </button>
      <div id="menu" hidden />
      <div id="gate">
        <p>Yuklanmoqda…</p>
      </div>
      {exitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-dialog-title"
          className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-5"
          onClick={() => setExitConfirm(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-3xl bg-[var(--card)] border border-[var(--line)] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="exit-dialog-title"
              className="text-lg font-bold text-[var(--ink)] m-0 mb-2"
            >
              Saytdan chiqmoqchimisiz?
            </h2>
            <p className="text-xs text-[var(--mute)] m-0 mb-5">
              Barcha ma’lumotlaringiz saqlangan, keyin qaytib kirsangiz darhol ochiladi.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setExitConfirm(false)}
                className="w-full py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] text-sm font-semibold"
              >
                Yo‘q
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="w-full py-3 rounded-2xl border-0 bg-[var(--debt)] text-white text-sm font-semibold shadow-sm"
              >
                Ha
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DaftarimShell />
    </ErrorBoundary>
  );
}
