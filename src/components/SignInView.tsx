import { type FormEvent, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { BookOpen, Building2, KeyRound, UserCheck, Users } from 'lucide-react';
import {
  EMAIL_AUTH_CONSOLE_URL,
  getSavedBizName,
  signInBusiness,
  signUpBusiness,
} from '../lib/bizAuth';
import { auth, googleProvider } from '../lib/firebase';
import { workerLogin, type WorkerSessionData } from '../lib/syncClient';

type AuthMode = 'login' | 'signup' | 'worker';

interface SignInViewProps {
  hasPendingInvite?: boolean;
  onWorkerSessionLogin?: (session: WorkerSessionData) => void;
}

export function SignInView({ hasPendingInvite, onWorkerSessionLogin }: SignInViewProps) {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const urlBiz = params?.get('biz') || '';
  const urlMode = params?.get('mode') === 'worker' || params?.get('code') ? 'worker' : 'login';

  const [authMode, setAuthMode] = useState<AuthMode>(urlMode);
  const [bizInput, setBizInput] = useState(urlMode === 'worker' ? urlBiz : urlBiz || getSavedBizName());
  const [pwInput, setPwInput] = useState('');
  const [pw2Input, setPw2Input] = useState('');
  const [workerCodeInput, setWorkerCodeInput] = useState(params?.get('code') || '');
  const [authError, setAuthError] = useState('');
  const [showConsoleLink, setShowConsoleLink] = useState(false);
  const [signInBusy, setSignInBusy] = useState(false);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setShowConsoleLink(false);

    const cleanBiz = bizInput.trim();
    if (!cleanBiz) {
      setAuthError(
        authMode === 'worker'
          ? 'Kompaniya (Business) nomini kiriting.'
          : 'Business nomini yozing.',
      );
      return;
    }

    if (authMode === 'login' && !pwInput) {
      setAuthError('Parolni kiriting.');
      return;
    }

    if (authMode === 'worker') {
      const cleanCode = workerCodeInput.trim();
      if (cleanCode.replace(/[^A-Za-z0-9]/g, '').length < 4) {
        setAuthError('Xodim kodini kiriting (masalan: 12345678).');
        return;
      }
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
        const cleanedCode = workerCodeInput.replace(/\s+/g, '').trim();
        const session = await workerLogin(cleanedCode, cleanBiz);
        try {
          if (session.workspaceName) localStorage.setItem('daftarim_biz_name_v1', session.workspaceName);
          localStorage.setItem('daftarim_last_biz', cleanBiz);
        } catch {
          // ignore
        }
        onWorkerSessionLogin?.(session);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Kirishda xatolik yuz berdi.';
      setAuthError(message);
      setShowConsoleLink(message.includes('Firebase Console'));
    } finally {
      setSignInBusy(false);
    }
  }

  async function handleGoogleSignIn() {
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
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--ink)]">
      <div className="w-full max-w-[420px] bg-[var(--card)] border border-[var(--line)] rounded-3xl p-6 shadow-xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8b4dff] to-[#d946a8] text-white flex items-center justify-center shrink-0 shadow-md">
            <BookOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--main)] m-0 leading-tight">
              Daftarim Business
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
                  if (mode === 'worker' && !urlBiz) setBizInput('');
                  setAuthError('');
                  setShowConsoleLink(false);
                }}
                className={`py-2 px-2 rounded-xl text-xs font-semibold border-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--main)] text-white shadow-sm'
                    : 'bg-transparent text-[var(--mute)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {hasPendingInvite && (
          <div className="rounded-2xl border border-amber-400/60 bg-amber-500/10 p-3 mb-4 text-xs text-[var(--ink)] flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>Sizda umumiy daftar taklifi bor. Kirgach qo‘shilishingiz mumkin.</span>
          </div>
        )}

        <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
          {authMode === 'worker' ? (
            <>
              <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[var(--main)]" aria-hidden="true" />
                  Kompaniya (Business) nomi (majburiy)
                </span>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    required
                    autoFocus={!bizInput}
                    autoComplete="organization"
                    value={bizInput}
                    onChange={(e) => setBizInput(e.target.value)}
                    placeholder="Masalan, Takoma"
                    className="w-full m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 pr-9 text-sm focus:border-[var(--main)] focus:outline-none"
                  />
                  {bizInput && (
                    <button
                      type="button"
                      onClick={() => setBizInput('')}
                      aria-label="Tozalash"
                      className="bare absolute right-2 text-xs px-1.5 py-0.5 text-[var(--mute)]"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </label>

              <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[var(--main)]" aria-hidden="true" />
                  Xodim kodi (majburiy)
                </span>
                <input
                  type="text"
                  required
                  autoFocus={Boolean(bizInput)}
                  autoComplete="off"
                  value={workerCodeInput}
                  onChange={(e) => setWorkerCodeInput(e.target.value)}
                  placeholder="Masalan, 12345678"
                  className="m-0 border-2 border-[var(--main)]/60 bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-3 text-lg text-center uppercase tracking-widest font-mono font-bold focus:border-[var(--main)] focus:outline-none"
                />
              </label>
            </>
          ) : (
            <>
              <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[var(--main)]" aria-hidden="true" />
                  Business nomi
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  value={bizInput}
                  onChange={(e) => setBizInput(e.target.value)}
                  placeholder="Masalan, Baraka do‘koni"
                  className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm focus:border-[var(--main)] focus:outline-none"
                />
              </label>
              <label className="text-xs font-medium text-[var(--mute)] flex flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--main)]" aria-hidden="true" />
                  Parol {authMode === 'signup' ? '(kamida 6 belgi)' : ''}
                </span>
                <input
                  type="password"
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  value={pwInput}
                  onChange={(e) => setPwInput(e.target.value)}
                  placeholder="••••••"
                  className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm focus:border-[var(--main)] focus:outline-none"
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
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] rounded-xl px-3.5 py-2.5 text-sm focus:border-[var(--main)] focus:outline-none"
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
            className="daftar-primary-btn w-full py-3 px-4 mt-1 rounded-2xl font-semibold text-sm border-0 disabled:opacity-60 cursor-pointer"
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
            ? 'Kompaniya (Business) nomi va sizga berilgan xodim kodini kiriting.'
            : 'Bir nechta telefonda bir xil Business nomi va parol bilan kirsangiz, barcha yozuvlar jonli sinxron ishlaydi.'}
        </p>

        <div className="mt-4 pt-3 border-t border-[var(--line)]">
          <button
            type="button"
            disabled={signInBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold text-[var(--ink)] border border-[var(--line)] bg-[var(--bg)] hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            Google akkaunt bilan kirish
          </button>
        </div>
      </div>
    </div>
  );
}
