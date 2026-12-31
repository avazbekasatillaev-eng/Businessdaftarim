import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, FIREBASE_PROJECT_ID } from './firebase';

export const EMAIL_AUTH_CONSOLE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;

const SYNTHETIC_DOMAINS = ['@daftarimbusiness.local', '@daftarim.local'] as const;

export function bizSlug(raw: string): string {
  const lower = raw.trim().toLowerCase();
  const ascii = lower
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (ascii.length >= 2) return ascii;
  // Deterministic fallback hash for Cyrillic or non-Latin names
  let h = 2166136261;
  for (let i = 0; i < lower.length; i++) {
    h ^= lower.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `b${(h >>> 0).toString(36)}`;
}

export function cleanWorkerCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function workerAccessKey(bizName: string, code: string): string {
  return `${bizSlug(bizName)}__${cleanWorkerCode(code).toLowerCase()}`;
}

export function businessNameToEmail(bizName: string): string {
  return `biz.${bizSlug(bizName)}@daftarimbusiness.local`;
}

export function workerToEmail(bizName: string, code: string): string {
  const c = cleanWorkerCode(code).toLowerCase();
  return `wrk.${bizSlug(bizName)}.${c}@daftarimbusiness.local`;
}

export function isSyntheticEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return SYNTHETIC_DOMAINS.some((d) => lower.endsWith(d));
}

export function isWorkerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower.startsWith('wrk.') && isSyntheticEmail(lower);
}

export function getSavedWorkerCode(): string {
  try {
    return localStorage.getItem('daftarim_worker_code') || '';
  } catch {
    return '';
  }
}

export function getSavedBizName(): string {
  try {
    return localStorage.getItem('daftarim_last_biz') || '';
  } catch {
    return '';
  }
}

export function clearDaftarAuthSession(): void {
  try {
    localStorage.removeItem('sess');
    localStorage.removeItem('pendingWorker');
    sessionStorage.removeItem('sess');
    sessionStorage.removeItem('pendingWorker');
    localStorage.removeItem('daftarim_worker_code');
  } catch {
    // ignore storage errors
  }
}

export function setOwnerSession(bizName: string): void {
  try {
    localStorage.setItem('sess', JSON.stringify({ role: 'owner', biz: bizName }));
    localStorage.setItem('daftarim_last_biz', bizName);
    localStorage.removeItem('daftarim_worker_code');
  } catch {
    // ignore storage errors
  }
}

export function setWorkerSession(bizName: string, code: string): void {
  try {
    localStorage.setItem('sess', JSON.stringify({ role: 'worker', biz: bizName, code }));
    localStorage.setItem('daftarim_last_biz', bizName);
    localStorage.setItem('daftarim_worker_code', code.trim().toUpperCase());
  } catch {
    // ignore storage errors
  }
}

function mapAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Login/parol bilan kirish Firebase Console → Authentication → Sign-in method bo‘limida yoqilmagan. Hozircha Google orqali kiring.',
    );
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('Bu Business nomi allaqachon ro‘yxatdan o‘tgan. “Kirish” bo‘limidan kiring.');
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return new Error('Business nomi yoki parol noto‘g‘ri.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Parol kamida 6 belgidan iborat bo‘lishi kerak.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Internet aloqasini tekshiring.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('Bu sayt manzili Firebase ruxsat etilgan domenlar ro‘yxatida yo‘q.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Juda ko‘p urinish. Bir oz kutib qayta urinib ko‘ring.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Business nomi noto‘g‘ri formatda. Boshqa nom kiriting.');
  }
  if (code) {
    return new Error(`Kirishda xatolik (${code}). Qayta urinib ko‘ring.`);
  }
  return err instanceof Error ? err : new Error('Kirishda xatolik yuz berdi.');
}

async function ensureLocalPersistence() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // ignore if restricted
  }
}

export async function signUpBusiness(bizName: string, password: string): Promise<void> {
  const cleanName = bizName.trim();
  if (!cleanName) throw new Error('Business nomini kiriting.');
  if (password.length < 6) throw new Error('Parol kamida 6 belgidan iborat bo‘lishi kerak.');

  try {
    await ensureLocalPersistence();
    const email = businessNameToEmail(cleanName);
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: cleanName });
    setOwnerSession(cleanName);
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function signInBusiness(bizName: string, password: string): Promise<void> {
  const cleanName = bizName.trim();
  if (!cleanName) throw new Error('Business nomini kiriting.');
  if (!password) throw new Error('Parolni kiriting.');

  try {
    await ensureLocalPersistence();
    const email = businessNameToEmail(cleanName);
    await signInWithEmailAndPassword(auth, email, password);
    setOwnerSession(cleanName);
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function signInWorker(
  bizName: string,
  code: string,
  verifyAndJoin?: (biz: string, cleanCode: string) => Promise<void>,
): Promise<void> {
  const cleanName = bizName.trim();
  const cleanCode = cleanWorkerCode(code);
  if (!cleanName || cleanCode.length < 4) {
    throw new Error('Business nomi va xodim kodini to‘liq kiriting.');
  }
  try {
    await ensureLocalPersistence();
    const email = workerToEmail(cleanName, cleanCode);
    const pw = `${cleanCode}-daftarim-v1`;
    setWorkerSession(cleanName, cleanCode);
    try {
      await signInWithEmailAndPassword(auth, email, pw);
    } catch (err) {
      const errCode = (err as { code?: string })?.code ?? '';
      if (errCode === 'auth/user-not-found' || errCode === 'auth/invalid-credential') {
        try {
          await createUserWithEmailAndPassword(auth, email, pw);
        } catch (createErr) {
          const createCode = (createErr as { code?: string })?.code ?? '';
          if (createCode === 'auth/email-already-in-use') {
            // Try legacy password fallback for accounts created before v1
            await signInWithEmailAndPassword(auth, email, `${cleanCode}-daftarim`);
          } else {
            throw createErr;
          }
        }
      } else {
        throw err;
      }
    }
    if (verifyAndJoin) {
      try {
        await verifyAndJoin(cleanName, cleanCode);
      } catch (joinErr) {
        clearDaftarAuthSession();
        await signOut(auth).catch(() => {});
        throw joinErr;
      }
    }
  } catch (err) {
    throw mapAuthError(err);
  }
}
