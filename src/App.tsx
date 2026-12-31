import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  generateWorkerCode,
  getPendingYordamchiCount,
  getPersonalDoc,
  getWorkerPerms,
  type AllPermKey,
  type BazaTab,
  type InvoiceData,
  type PageKey,
  type ToolKey,
} from './lib/daftarEngine';
import { getSavedBizName, getSavedWorkerCode, isWorkerEmail } from './lib/bizAuth';
import { auth } from './lib/firebase';
import {
  fetchChatThreads,
} from './lib/chatClient';
import {
  fetchWorkerRecords,
  fetchWorkerSession,
  fetchWorkspaceSnapshots,
  hasWorkerSessionHint,
  saveWorkerRecord,
  syncBatchToSql,
  syncBootstrapToSql,
  syncRecordToSql,
  workerLogout,
  type SnapshotRow,
  type WorkerSessionData,
} from './lib/syncClient';
import {
  acceptInvite,
  bootstrapUserAndWorkspace,
  joinWorkspaceByWorkerAccess,
  listJoinedWorkspaces,
  saveRecord,
  subscribeInvites,
  subscribeMembers,
  subscribeRecords,
  subscribeUserWorkspaces,
} from './lib/firestore';
import { makeId } from './lib/format';
import type {
  DaftarRecord,
  JoinedWorkspace,
  WorkspaceInvite,
  WorkspaceMember,
} from './lib/types';
import { AgentsView } from './components/AgentsView';
import { AsosiyView } from './components/AsosiyView';
import { BazaView } from './components/BazaView';
import { CashboxView } from './components/CashboxView';
import { ChatView } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InvoiceView } from './components/InvoiceView';
import { PersonDetailView } from './components/PersonDetailView';
import { ProductsView } from './components/ProductsView';
import { ProfitLossView } from './components/ProfitLossView';
import { ReportView, type ReportKey } from './components/ReportView';
import { SalesView, type PrefillSale } from './components/SalesView';
import { SignInView } from './components/SignInView';
import { ToolsView } from './components/ToolsView';
import { WorkerDetailView } from './components/WorkerDetailView';
import { WorkspaceBar } from './components/WorkspaceBar';
import { YordamchiView } from './components/YordamchiView';

const LAST_WS_KEY = 'daftarim_active_ws_v1';
const LAST_WS_META_KEY = 'daftarim_ws_meta_v1';
const RECORDS_CACHE_PREFIX = 'daftarim_recs_v1_';
const THEME_KEY = 'theme';

function readCachedWsMeta(): { id: string; name: string; role: 'owner' | 'editor' } | null {
  try {
    const raw = localStorage.getItem(LAST_WS_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: string; name?: string; role?: string };
    if (parsed.id && parsed.name) {
      return {
        id: parsed.id,
        name: parsed.name,
        role: parsed.role === 'editor' ? 'editor' : 'owner',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function readCachedRecords(wsId: string): DaftarRecord[] {
  if (!wsId) return [];
  try {
    const raw = localStorage.getItem(`${RECORDS_CACHE_PREFIX}${wsId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DaftarRecord[]) : [];
  } catch {
    return [];
  }
}

function writeCachedRecords(wsId: string, list: DaftarRecord[]): void {
  if (!wsId) return;
  try {
    localStorage.setItem(`${RECORDS_CACHE_PREFIX}${wsId}`, JSON.stringify(list.slice(0, 300)));
  } catch {
    // ignore quota errors
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'permission-denied') return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied') ||
    msg.includes('permission_denied')
  );
}

export function App() {
  const initialMeta = useMemo(() => readCachedWsMeta(), []);
  const [authReady, setAuthReady] = useState(true);
  const [cachedBootActive, setCachedBootActive] = useState(() => Boolean(initialMeta?.id));
  const [user, setUser] = useState<User | null>(null);
  const [workerSession, setWorkerSession] = useState<WorkerSessionData | null>(null);
  const [workspaceId, setWorkspaceId] = useState(() => initialMeta?.id || '');
  const [workspaceName, setWorkspaceName] = useState(() => initialMeta?.name || 'Daftarim Business');
  const [role, setRole] = useState<'owner' | 'editor'>(() => initialMeta?.role || 'owner');
  const [workspaces, setWorkspaces] = useState<JoinedWorkspace[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [records, setRecords] = useState<DaftarRecord[]>(() =>
    initialMeta?.id ? readCachedRecords(initialMeta.id) : [],
  );
  const recordsRef = useRef<DaftarRecord[]>([]);
  useEffect(() => {
    recordsRef.current = records;
  }, [records]);
  const [bootError, setBootError] = useState('');
  const [bootAttempt, setBootAttempt] = useState(0);

  // Navigation state
  const [page, setPage] = useState<PageKey>('a');
  const [bazaTab, setBazaTab] = useState<BazaTab>('m');
  const [openPersonId, setOpenPersonId] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [reportKey, setReportKey] = useState<ReportKey | null>(null);
  const [tool, setTool] = useState<ToolKey>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prefillSale, setPrefillSale] = useState<PrefillSale | null>(null);
  const [chatTargetWorkerId, setChatTargetWorkerId] = useState<string | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Add person modal
  const [addKind, setAddKind] = useState<'m' | 't' | 'x' | null>(null);
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addTg, setAddTg] = useState('');
  const [addBd, setAddBd] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  // Theme state (default dark matching screenshots)
  const [theme, setTheme] = useState<'dark' | 'light' | ''>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  // Toast notification
  const [toast, setToast] = useState('');
  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (theme) {
      document.documentElement.setAttribute('data-theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      if (theme) localStorage.setItem(THEME_KEY, theme);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // ignore
    }
  }, [theme]);

  // Auth listener (Firebase owner OR cookie-backed server worker session)
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setUser(u);
      if (u) {
        setWorkerSession(null);
        setBootError('');
        setCachedBootActive(false);
        setAuthReady(true);
      } else if (hasWorkerSessionHint()) {
        const ws = await fetchWorkerSession();
        if (!active) return;
        if (ws) {
          setWorkerSession(ws);
          setWorkspaceId(ws.workspaceId);
          setWorkspaceName(ws.workspaceName);
          setRole('editor');
          try {
            localStorage.setItem(
              LAST_WS_META_KEY,
              JSON.stringify({ id: ws.workspaceId, name: ws.workspaceName, role: 'editor' }),
            );
          } catch {
            // ignore
          }
        } else {
          setWorkerSession(null);
          setWorkspaceId('');
          setRecords([]);
          setMembers([]);
          setInvites([]);
          setWorkspaces([]);
          try {
            localStorage.removeItem(LAST_WS_META_KEY);
          } catch {
            // ignore
          }
        }
        setCachedBootActive(false);
        setAuthReady(true);
      } else {
        setWorkerSession(null);
        setWorkspaceId('');
        setRecords([]);
        setMembers([]);
        setInvites([]);
        setWorkspaces([]);
        try {
          localStorage.removeItem(LAST_WS_META_KEY);
        } catch {
          // ignore
        }
        setCachedBootActive(false);
        setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleWorkerSessionLogin = useCallback((ws: WorkerSessionData) => {
    setWorkerSession(ws);
    setWorkspaceId(ws.workspaceId);
    setWorkspaceName(ws.workspaceName);
    setRole('editor');
    setCachedBootActive(false);
    try {
      localStorage.setItem(
        LAST_WS_META_KEY,
        JSON.stringify({ id: ws.workspaceId, name: ws.workspaceName, role: 'editor' }),
      );
    } catch {
      // ignore
    }
    const firstAllowed =
      (['y', 'a', 'b', 'k', 'v', 'p', 's'] as Array<Exclude<PageKey, 'my' | 'ord' | 'chat' | 'ai'>>).find(
        (k) => ws.perms[k],
      ) || 'my';
    setPage(firstAllowed);
  }, []);

  // Bootstrap workspace after login
  useEffect(() => {
    if (!user) return;
    let active = true;
    const boot = async () => {
      setBootError('');
      try {
        const params = new URLSearchParams(window.location.search);
        const invWs = params.get('inviteWs');
        const invId = params.get('inviteId');
        let preferredWs = '';
        try {
          preferredWs = localStorage.getItem(LAST_WS_KEY) || '';
        } catch {
          // ignore
        }

        if (isWorkerEmail(user.email)) {
          let joinedList: JoinedWorkspace[] = [];
          try {
            joinedList = await listJoinedWorkspaces(user.uid);
          } catch {
            joinedList = [];
          }
          if (!active) return;

          const savedBiz = getSavedBizName();
          const savedCode = getSavedWorkerCode();
          let editorWs = joinedList.find((w) => w.role === 'editor');

          if (!editorWs && savedBiz && savedCode) {
            editorWs = await joinWorkspaceByWorkerAccess(savedBiz, savedCode);
            if (!active) return;
          } else if (!editorWs) {
            throw new Error(
              'Business nomi yoki xodim kodi topilmadi. Business egasidan nomi va kodni tekshiring.',
            );
          }

          setWorkspaceId(editorWs.workspaceId);
          setWorkspaceName(editorWs.workspaceName || savedBiz || 'Daftarim Business');
          setRole('editor');
          try {
            localStorage.setItem(LAST_WS_KEY, editorWs.workspaceId);
          } catch {
            // ignore
          }
          return;
        }

        let profile: { activeWorkspaceId?: string } | null = null;
        try {
          profile = await bootstrapUserAndWorkspace(user);
        } catch (fsErr) {
          if (!isPermissionDeniedError(fsErr)) throw fsErr;
          // Live Firestore rules may block password-auth emailVerified:false accounts —
          // fall back transparently to verified Express + Cloud SQL PostgreSQL workspace.
          console.warn('Firestore bootstrap denied, using Cloud SQL workspace fallback');
        }
        if (!active) return;

        let joinedList: JoinedWorkspace[] = [];
        try {
          joinedList = await listJoinedWorkspaces(user.uid);
        } catch {
          joinedList = [];
        }
        if (!active) return;

        const validPreferred =
          preferredWs && joinedList.some((w) => w.workspaceId === preferredWs)
            ? preferredWs
            : '';

        let chosenId = validPreferred || profile?.activeWorkspaceId || user.uid;
        const matched = joinedList.find((w) => w.workspaceId === chosenId);
        let chosenName = matched?.workspaceName || user.displayName || getSavedBizName() || 'Daftarim Business';
        let chosenRole: 'owner' | 'editor' = matched?.role || 'owner';

        if (invWs && invId) {
          try {
            const joined = await acceptInvite(invWs, invId);
            chosenId = joined.workspaceId;
            chosenName = joined.workspaceName;
            chosenRole = 'editor';
            window.history.replaceState({}, '', window.location.pathname);
            notify(`“${joined.workspaceName}” daftariga qo‘shildingiz`);
          } catch {
            // ignore expired invite
          }
        }

        if (!profile) {
          let sqlOk = await syncBootstrapToSql(chosenId, chosenName, chosenRole);
          if (!sqlOk && active) {
            await new Promise((r) => setTimeout(r, 1200));
            sqlOk = await syncBootstrapToSql(chosenId, chosenName, chosenRole);
          }
          if (!active) return;
          if (!sqlOk) {
            console.warn('Cloud SQL bootstrap retry failed; continuing with local cache');
          }
        } else {
          void syncBootstrapToSql(chosenId, chosenName, chosenRole);
        }
        setWorkspaceId(chosenId);
        setWorkspaceName(chosenName);
        setRole(chosenRole);
        try {
          localStorage.setItem(LAST_WS_KEY, chosenId);
          localStorage.setItem(
            LAST_WS_META_KEY,
            JSON.stringify({ id: chosenId, name: chosenName, role: chosenRole }),
          );
        } catch {
          // ignore
        }
      } catch (err) {
        if (!active) return;
        setBootError(
          isPermissionDeniedError(err)
            ? 'Server ruxsati kutilmoqda. Qayta urinib ko‘ring yoki Chiqish tugmasini bosing.'
            : (err instanceof Error ? err.message : '') || 'Ulanishda xatolik yuz berdi',
        );
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [user, notify, bootAttempt]);

  // Firestore subscriptions
  useEffect(() => {
    if (!user) return;
    return subscribeUserWorkspaces(
      user.uid,
      (list) => {
        setWorkspaces(list);
        const cur = list.find((w) => w.workspaceId === workspaceId);
        if (cur) {
          setWorkspaceName(cur.workspaceName);
          setRole(cur.role);
        }
      },
      () => {},
    );
  }, [user, workspaceId]);

  const mapSnapshotsToRecords = (snapshots: SnapshotRow[]): DaftarRecord[] =>
    snapshots.map((s) => {
      const p = (s.payload || {}) as Record<string, unknown>;
      return {
        ...p,
        id: s.recordId,
        k: typeof p.k === 'string' && p.k ? p.k : s.kind || 'c',
        ops: Array.isArray(p.ops) ? (p.ops as Record<string, unknown>[]) : [],
        at: typeof p.at === 'number' ? p.at : s.clientAt || Date.now(),
      } as DaftarRecord;
    });

  // Server-backed worker records polling (no Firestore rules required!)
  useEffect(() => {
    if (!workerSession || user) return;
    let active = true;
    const cached = readCachedRecords(workerSession.workspaceId);
    if (cached.length > 0 && recordsRef.current.length === 0) {
      setRecords(cached);
    }
    const load = async () => {
      const res = await fetchWorkerRecords(workerSession.token);
      if (!active || !res) return;
      if (res.unauthorized) {
        setWorkerSession(null);
        setWorkspaceId('');
        setRecords([]);
        notify('Sessiya tugadi. Qayta kiring.');
        return;
      }
      const mapped = mapSnapshotsToRecords(res.snapshots);
      setRecords(mapped);
      writeCachedRecords(workerSession.workspaceId, mapped);
      if (res.perms && res.workerName) {
        setWorkerSession((prev) =>
          prev &&
          (prev.workerName !== res.workerName ||
            JSON.stringify(prev.perms) !== JSON.stringify(res.perms))
            ? { ...prev, workerName: res.workerName!, perms: res.perms! }
            : prev,
        );
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [workerSession?.token, workerSession?.workspaceId, user, notify]);

  useEffect(() => {
    if (!workspaceId || !user) return;
    let active = true;
    let sqlFallbackTimer: ReturnType<typeof setInterval> | null = null;
    const cached = readCachedRecords(workspaceId);
    if (cached.length > 0 && recordsRef.current.length === 0) {
      setRecords(cached);
    }

    const loadFromSql = async () => {
      const snaps = await fetchWorkspaceSnapshots(workspaceId);
      if (!active || !snaps) return;
      if (snaps.length > 0 || recordsRef.current.length === 0) {
        const mapped = mapSnapshotsToRecords(snaps);
        setRecords(mapped);
        writeCachedRecords(workspaceId, mapped);
      }
    };

    const startSqlFallback = () => {
      if (sqlFallbackTimer) return;
      void loadFromSql();
      sqlFallbackTimer = setInterval(() => {
        if (document.visibilityState === 'visible') void loadFromSql();
      }, 10000);
    };

    // Always kick off fast SQL read if cache is empty so first load never waits on denied Firestore
    if (cached.length === 0) {
      void loadFromSql();
    }

    const unsubRecs = subscribeRecords(
      workspaceId,
      (list) => {
        setRecords(list);
        writeCachedRecords(workspaceId, list);
      },
      () => {
        startSqlFallback();
      },
    );
    const unsubMems = subscribeMembers(workspaceId, setMembers, () => {});
    const unsubInvs =
      role === 'owner' ? subscribeInvites(workspaceId, setInvites, () => {}) : () => {};
    return () => {
      active = false;
      if (sqlFallbackTimer) clearInterval(sqlFallbackTimer);
      unsubRecs();
      unsubMems();
      unsubInvs();
    };
  }, [workspaceId, user, role]);

  const handleSaveRecord = useCallback(
    async (id: string, payload: Record<string, unknown>) => {
      if (!workspaceId) return;
      const prev = recordsRef.current.find((r) => r.id === id);
      const merged: Record<string, unknown> = {
        ...(prev || {}),
        ...payload,
      };
      const safe = {
        ...merged,
        k: typeof merged.k === 'string' && merged.k ? merged.k : prev?.k || 'c',
        ops: Array.isArray(payload.ops)
          ? (payload.ops as Record<string, unknown>[])
          : Array.isArray(prev?.ops)
            ? (prev.ops as Record<string, unknown>[])
            : [],
      } as Partial<DaftarRecord> & { k: string; ops: Record<string, unknown>[] };
      const now = Date.now();
      if (workerSession && !user) {
        await saveWorkerRecord(
          workerSession.token,
          id,
          safe.k,
          safe as unknown as Record<string, unknown>,
          now,
        );
        // Optimistically update local records so UI responds instantly
        setRecords((list) => {
          const nextRec = { ...safe, id, at: now } as DaftarRecord;
          const idx = list.findIndex((r) => r.id === id);
          if (idx >= 0) {
            const copy = [...list];
            copy[idx] = nextRec;
            return copy;
          }
          return [...list, nextRec];
        });
        return;
      }
      // Optimistically update local state & cache so UI updates instantly
      setRecords((list) => {
        const nextRec = { ...safe, id, at: now } as DaftarRecord;
        const idx = list.findIndex((r) => r.id === id);
        const updated =
          idx >= 0 ? list.map((item, i) => (i === idx ? nextRec : item)) : [...list, nextRec];
        writeCachedRecords(workspaceId, updated);
        return updated;
      });
      try {
        await saveRecord(workspaceId, id, safe);
      } catch (err) {
        if (!isPermissionDeniedError(err)) {
          throw err;
        }
        // Fallback smoothly to Cloud SQL mirror when Firestore rules reject password-auth writes
      }
      const ok = await syncRecordToSql(
        workspaceId,
        id,
        safe.k,
        safe as unknown as Record<string, unknown>,
        now,
      );
      if (!ok) {
        // Retry once quietly so worker login & cross-device mirror stay in sync
        setTimeout(() => {
          void syncRecordToSql(
            workspaceId,
            id,
            safe.k,
            safe as unknown as Record<string, unknown>,
            now,
          );
        }, 1500);
      }
    },
    [workspaceId, workerSession, user],
  );

  const handleSwitchWorkspace = (wsId: string) => {
    setWorkspaceId(wsId);
    setOpenPersonId(null);
    setInvoice(null);
    setReportKey(null);
    setTool(null);
    const found = workspaces.find((w) => w.workspaceId === wsId);
    if (found) {
      setWorkspaceName(found.workspaceName);
      setRole(found.role);
    }
    try {
      localStorage.setItem(LAST_WS_KEY, wsId);
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    try {
      try {
        localStorage.removeItem(LAST_WS_META_KEY);
        localStorage.removeItem(LAST_WS_KEY);
      } catch {
        // ignore
      }
      setBootError('');
      setCachedBootActive(false);
      if (workerSession && !user) {
        await workerLogout();
        setWorkerSession(null);
        setWorkspaceId('');
        setRecords([]);
      } else {
        await signOut(auth);
      }
      setOpenPersonId(null);
      setInvoice(null);
      setReportKey(null);
      setTool(null);
      setMenuOpen(false);
    } catch {
      notify('Chiqib bo‘lmadi');
    }
  };

  const handleNavigate = (next: PageKey) => {
    setPage(next);
    if (next === 'chat' && isOwner) {
      setChatTargetWorkerId(null);
    }
    setOpenPersonId(null);
    setInvoice(null);
    setReportKey(null);
    setTool(null);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleOpenChatWithWorker = (workerId: string) => {
    setChatTargetWorkerId(workerId);
    setOpenPersonId(null);
    setInvoice(null);
    setReportKey(null);
    setTool(null);
    setPage('chat');
    window.scrollTo({ top: 0 });
  };

  const handleOpenBazaTab = (tab: BazaTab) => {
    setOpenPersonId(null);
    setInvoice(null);
    setReportKey(null);
    setTool(null);
    setPage('b');
    if (tab === 'me') {
      const p = getPersonalDoc(records);
      setBazaTab('me');
      setOpenPersonId(p.id);
    } else {
      setBazaTab(tab);
    }
    window.scrollTo({ top: 0 });
  };

  const handleCreatePerson = async () => {
    if (!addKind || !addName.trim()) {
      notify('Ismni kiriting');
      return;
    }
    setAddBusy(true);
    try {
      const id = makeId(addKind);
      const workerCodeNew = addKind === 'x' ? generateWorkerCode(records) : '';
      const payload: Record<string, unknown> = {
        k: addKind,
        n: addName.trim(),
        ph: addPhone.trim(),
        ops: [],
        at: Date.now(),
        ...(addTg.trim() ? { tg: addTg.trim() } : {}),
        ...(addBd ? { bd: addBd } : {}),
        ...(workerCodeNew ? { code: workerCodeNew } : {}),
      };
      await handleSaveRecord(id, payload);
      setAddKind(null);
      setAddName('');
      setAddPhone('');
      setAddTg('');
      setAddBd('');
      notify('Qo‘shildi');
      setOpenPersonId(id);
    } finally {
      setAddBusy(false);
    }
  };

  // Worker RBAC & Yordamchi notification count (#12, #13)
  const isOwner = useMemo(
    () => Boolean(user && !workerSession && !isWorkerEmail(user.email)),
    [user, workerSession],
  );
  const workerCode = useMemo(
    () => (isOwner || workerSession ? '' : getSavedWorkerCode().toUpperCase()),
    [isOwner, workerSession],
  );
  const currentWorker = useMemo(() => {
    if (isOwner) return undefined;
    if (workerSession) {
      return records.find((r) => r.id === workerSession.workerRecordId);
    }
    if (!workerCode) return undefined;
    return records.find((r) => r.k === 'x' && String(r.code || '').toUpperCase() === workerCode);
  }, [isOwner, workerSession, workerCode, records]);
  const workerPerms = useMemo<Record<AllPermKey, boolean>>(
    () =>
      isOwner
        ? {
            a: true,
            b: true,
            k: true,
            v: true,
            p: true,
            s: true,
            y: true,
            yCost: true,
            ySell: true,
            yExp: true,
            yStat: true,
            yAccept: true,
          }
        : workerSession
          ? workerSession.perms
          : getWorkerPerms(currentWorker),
    [isOwner, workerSession, currentWorker],
  );
  const pendingYordamchiCount = useMemo(() => getPendingYordamchiCount(records), [records]);

  const mirroredSqlKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isOwner || role !== 'owner' || !workspaceId || !workspaceName || records.length === 0) {
      return;
    }
    let cancelled = false;
    const savedBiz = getSavedBizName();
    const effectiveBizName =
      savedBiz && (!workspaceName || workspaceName === 'Asosiy daftar' || workspaceName === 'Daftarim Business')
        ? savedBiz
        : workspaceName;

    // Debounce & send ALL unsynced records in ONE single batch HTTP request (fast on Android!)
    const timer = setTimeout(() => {
      const mirrorAll = async () => {
        const pending: Array<{
          key: string;
          recordId: string;
          kind: string;
          payload: Record<string, unknown>;
          clientAt: number;
        }> = [];
        for (const r of records) {
          const opsLen = Array.isArray(r.ops) ? r.ops.length : 0;
          const sqlKey = `${workspaceId}:${r.id}:${r.at || 0}:${opsLen}:${r.code || ''}:${r.n || ''}:${JSON.stringify(r.off || {})}`;
          if (!mirroredSqlKeysRef.current.has(sqlKey)) {
            pending.push({
              key: sqlKey,
              recordId: r.id,
              kind: r.k || 'c',
              payload: r as unknown as Record<string, unknown>,
              clientAt: typeof r.at === 'number' ? r.at : Date.now(),
            });
          }
        }
        if (pending.length === 0 || cancelled) return;
        const bootOk = await syncBootstrapToSql(workspaceId, effectiveBizName, role);
        if (!bootOk || cancelled) return;
        // Prioritize worker records first so worker logins work immediately
        pending.sort((a, b) => (a.kind === 'x' ? -1 : b.kind === 'x' ? 1 : 0));
        const ok = await syncBatchToSql(
          workspaceId,
          pending.map(({ recordId, kind, payload, clientAt }) => ({
            recordId,
            kind,
            payload,
            clientAt,
          })),
        );
        if (ok) {
          pending.forEach((p) => mirroredSqlKeysRef.current.add(p.key));
        }
      };
      void mirrorAll();
    }, 900);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOwner, role, workspaceId, workspaceName, records]);

  // Owner polls PostgreSQL for new worker-submitted records (e.g. Yordamchi reports) & merges into Firestore
  useEffect(() => {
    if (!isOwner || !user || !workspaceId) return;
    let active = true;
    const pullWorkerWrites = async () => {
      const snaps = await fetchWorkspaceSnapshots(workspaceId);
      if (!active || snaps.length === 0) return;
      for (const s of snaps) {
        if (!s.updatedBy?.startsWith('worker:')) continue;
        const local = recordsRef.current.find((r) => r.id === s.recordId);
        const localAt = typeof local?.at === 'number' ? local.at : 0;
        if (s.clientAt > localAt) {
          const p = (s.payload || {}) as Record<string, unknown>;
          const safe = {
            ...p,
            k: typeof p.k === 'string' && p.k ? p.k : s.kind || 'c',
            ops: Array.isArray(p.ops) ? (p.ops as Record<string, unknown>[]) : [],
            at: s.clientAt,
          } as Partial<DaftarRecord> & { k: string; ops: Record<string, unknown>[] };
          await saveRecord(workspaceId, s.recordId, safe).catch(() => {});
        }
      }
    };
    void pullWorkerWrites();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void pullWorkerWrites();
    }, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOwner, user, workspaceId]);

  // Poll unread Telegram-style chat messages quietly for owner & worker
  useEffect(() => {
    if (!workspaceId || (!user && !workerSession)) return;
    let active = true;
    const pollUnread = async () => {
      const res = await fetchChatThreads({
        workspaceId,
        workerToken: isOwner ? null : workerSession?.token || null,
      });
      if (active) setUnreadChatCount(res.totalUnread);
    };
    void pollUnread();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void pollUnread();
    }, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [workspaceId, user, workerSession?.token, isOwner]);

  useEffect(() => {
    if ((!user && !workerSession) || isOwner || !workspaceId) return;
    const allowedPage = (k: PageKey) =>
      k === 'my' || k === 'chat'
        ? true
        : k === 'ai'
          ? false
          : k === 'ord'
            ? workerPerms.p
            : workerPerms[k];
    if (!allowedPage(page)) {
      const firstAllowed =
        (['y', 'a', 'b', 'k', 'v', 'p', 's'] as Array<Exclude<PageKey, 'my' | 'ord' | 'chat' | 'ai'>>).find(
          (k) => workerPerms[k],
        ) || 'my';
      setPage(firstAllowed);
    }
  }, [user, workerSession, isOwner, workspaceId, workerPerms, page]);

  // Phone / Laptop Back button navigation — stays inside app instead of exiting!
  const navStateRef = useRef({
    page,
    openPersonId,
    invoice,
    reportKey,
    tool,
    menuOpen,
    addKind,
    isOwner,
    workerPerms,
  });
  useEffect(() => {
    navStateRef.current = {
      page,
      openPersonId,
      invoice,
      reportKey,
      tool,
      menuOpen,
      addKind,
      isOwner,
      workerPerms,
    };
  }, [page, openPersonId, invoice, reportKey, tool, menuOpen, addKind, isOwner, workerPerms]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state || !window.history.state.daftarim) {
      window.history.replaceState({ daftarim: true, depth: 0 }, '');
      window.history.pushState({ daftarim: true, depth: 1 }, '');
    }
    const onPopState = () => {
      const s = navStateRef.current;
      // Always re-push a sentinel so Back never leaves the SPA abruptly
      if (s.menuOpen) {
        setMenuOpen(false);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      if (s.addKind) {
        setAddKind(null);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      if (s.invoice) {
        setInvoice(null);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      if (s.reportKey) {
        setReportKey(null);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      if (s.tool) {
        setTool(null);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      if (s.openPersonId) {
        setOpenPersonId(null);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      const homePage: PageKey = s.isOwner ? 'a' : s.workerPerms.y ? 'y' : 'my';
      if (s.page !== homePage) {
        setPage(homePage);
        window.history.pushState({ daftarim: true, depth: 1 }, '');
        return;
      }
      // At home root: keep sentinel in place so accidental Back tap doesn't kick user out
      window.history.pushState({ daftarim: true, depth: 1 }, '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (!user && !workerSession && !(cachedBootActive && workspaceId)) {
    return <SignInView onWorkerSessionLogin={handleWorkerSessionLogin} />;
  }

  if (!workspaceId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] text-[var(--ink)] px-4 text-center">
        {bootError ? (
          <>
            <p className="text-[var(--debt)] mb-4 text-sm max-w-[340px] leading-relaxed">{bootError}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="daftar-primary-btn px-4 py-2 rounded-xl"
                onClick={() => {
                  setBootError('');
                  setBootAttempt((n) => n + 1);
                }}
              >
                Qayta urinish
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] text-sm cursor-pointer"
                onClick={() => void handleSignOut()}
              >
                Chiqish
              </button>
            </div>
          </>
        ) : (
          <p className="text-[var(--mute)] text-sm">Daftar yuklanmoqda...</p>
        )}
      </div>
    );
  }

  // Resolve active person for detail views
  const activePerson =
    openPersonId === 'shaxsiy'
      ? getPersonalDoc(records)
      : openPersonId
        ? records.find((r) => r.id === openPersonId) || null
        : null;

  const navItems: Array<{ key: PageKey; label: string; icon: React.ReactNode }> = [
    {
      key: 'a',
      label: 'Asosiy',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      ),
    },
    {
      key: 'b',
      label: 'Baza',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
        </svg>
      ),
    },
    {
      key: 'k',
      label: 'Kassa',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 10h18M16 14.5h2" />
        </svg>
      ),
    },
    {
      key: 'v',
      label: 'Sotuv',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="20" r="1.5" />
          <circle cx="17" cy="20" r="1.5" />
          <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 7H6" />
        </svg>
      ),
    },
    {
      key: 'ord',
      label: 'Buyurtma',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      ),
    },
    {
      key: 'p',
      label: 'Mahsulot',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3 4 7.5v9L12 21l8-4.5v-9z" />
          <path d="M4 7.5 12 12l8-4.5M12 12v9" />
        </svg>
      ),
    },
    {
      key: 's',
      label: 'Statistika',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19V11M12 19V5M19 19v-7" />
        </svg>
      ),
    },
    {
      key: 'y',
      label: 'Yordamchi',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      ),
    },
  ];
  const workerPersonalNavItem: { key: PageKey; label: string; icon: React.ReactNode } = {
    key: 'my',
    label: 'Shaxsiy',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
      </svg>
    ),
  };
  const visibleNavItems = isOwner
    ? navItems
    : [
        ...navItems.filter((item) =>
          item.key === 'my' || item.key === 'chat' || item.key === 'ai'
            ? false
            : item.key === 'ord'
              ? workerPerms.p
              : workerPerms[item.key],
        ),
        workerPersonalNavItem,
      ];

  return (
    <ErrorBoundary>
      <div id="app-shell">
        <WorkspaceBar
          user={user}
          workerName={workerSession?.workerName}
          workspaceId={workspaceId}
          workspaceName={workspaceName}
          role={role}
          workspaces={workspaces}
          members={members}
          invites={invites}
          onSwitchWorkspace={handleSwitchWorkspace}
          onSignOut={() => void handleSignOut()}
          onNotify={notify}
        />

        <div id="app">
          <main>
            {invoice ? (
              <InvoiceView
                invoice={invoice}
                onClose={() => setInvoice(null)}
                onOpenPerson={(id) => {
                  setInvoice(null);
                  setOpenPersonId(id);
                }}
                onNotify={notify}
              />
            ) : reportKey ? (
              <ReportView
                reportKey={reportKey}
                records={records}
                onBack={() => setReportKey(null)}
                onNotify={notify}
              />
            ) : tool ? (
              <ToolsView
                tool={tool}
                workspaceId={workspaceId}
                workspaceName={workspaceName}
                records={records}
                theme={theme}
                onThemeChange={setTheme}
                onSaveRecord={handleSaveRecord}
                onClose={() => setTool(null)}
                onOpenInvoice={(inv) => {
                  setTool(null);
                  setInvoice(inv);
                }}
                onSignOut={() => void handleSignOut()}
                onNotify={notify}
              />
            ) : activePerson ? (
              activePerson.k === 'x' ? (
                <WorkerDetailView
                  workspaceId={workspaceId}
                  worker={activePerson}
                  allRecords={records}
                  isOwner={isOwner}
                  businessName={workspaceName}
                  unreadChatCount={isOwner ? 0 : unreadChatCount}
                  onOpenChat={handleOpenChatWithWorker}
                  onSaveRecord={handleSaveRecord}
                  onBack={() => setOpenPersonId(null)}
                  onNotify={notify}
                />
              ) : (
                <PersonDetailView
                  workspaceId={workspaceId}
                  person={activePerson}
                  onSaveRecord={handleSaveRecord}
                  onBack={() => {
                    setOpenPersonId(null);
                    if (bazaTab === 'me') setBazaTab('m');
                  }}
                  onOpenInvoice={setInvoice}
                  onStartSaleForCustomer={() => {
                    setOpenPersonId(null);
                    setPage('v');
                  }}
                  onNotify={notify}
                />
              )
            ) : (
              <>
                {page === 'a' && (
                  <AsosiyView
                    workspaceName={workspaceName}
                    records={records}
                    unreadChatCount={unreadChatCount}
                    onOpenSettings={() => setTool('set')}
                    onOpenBazaTab={handleOpenBazaTab}
                    onOpenPerson={(id) => setOpenPersonId(id)}
                    onNavigate={handleNavigate}
                    onNotify={notify}
                  />
                )}
                {page === 'b' && (
                  <BazaView
                    tab={bazaTab}
                    records={records}
                    pendingYordamchiCount={pendingYordamchiCount}
                    onOpenYordamchi={() => handleNavigate('y')}
                    onTabChange={handleOpenBazaTab}
                    onSelectPerson={(id) => setOpenPersonId(id)}
                    onAddNew={(kind) => {
                      setAddKind(kind);
                      setAddName('');
                      setAddPhone('');
                      setAddTg('');
                      setAddBd('');
                    }}
                    onOpenReport={(k) => setReportKey(k)}
                  />
                )}
                {page === 'k' && (
                  <CashboxView
                    workspaceId={workspaceId}
                    records={records}
                    onSaveRecord={handleSaveRecord}
                    onOpenReport={(k) => setReportKey(k)}
                    onNotify={notify}
                  />
                )}
                {page === 'v' && (
                  <SalesView
                    records={records}
                    prefill={prefillSale}
                    onClearPrefill={() => setPrefillSale(null)}
                    onSaveRecord={handleSaveRecord}
                    onOpenInvoice={setInvoice}
                    onOpenReport={(k) => setReportKey(k)}
                    onOpenAddCustomer={() => {
                      setAddKind('m');
                      setAddName('');
                      setAddPhone('');
                      setAddTg('');
                      setAddBd('');
                    }}
                    onNotify={notify}
                  />
                )}
                {(page === 'p' || page === 'ord') && (
                  <ProductsView
                    key={page}
                    initialTab={page === 'ord' ? 'orders' : 'stock'}
                    viewMode={page === 'ord' ? 'orders' : 'stock'}
                    records={records}
                    onSaveRecord={handleSaveRecord}
                    onOpenInvoice={setInvoice}
                    onOpenReport={(k) => setReportKey(k)}
                    onOpenProfitTab={() => handleNavigate('s')}
                    onConvertOrderToSale={(prefill) => {
                      setPrefillSale(prefill);
                      setPage('v');
                    }}
                    onNotify={notify}
                  />
                )}
                {page === 's' && (
                  <ProfitLossView
                    records={records}
                    onOpenPerson={(id) => setOpenPersonId(id)}
                    onOpenReport={(k) => setReportKey(k)}
                  />
                )}
                {page === 'y' && (
                  <YordamchiView
                    records={records}
                    isOwner={isOwner}
                    perms={workerPerms}
                    currentWorkerId={currentWorker?.id || workerSession?.workerRecordId}
                    currentWorkerName={
                      currentWorker?.n ||
                      workerSession?.workerName ||
                      user?.displayName ||
                      (isOwner ? 'Rahbar' : 'Xodim')
                    }
                    onSaveRecord={handleSaveRecord}
                    onNotify={notify}
                  />
                )}
                {page === 'my' && !isOwner && (
                  currentWorker ? (
                    <WorkerDetailView
                      workspaceId={workspaceId}
                      worker={currentWorker}
                      allRecords={records}
                      isOwner={false}
                      businessName={workspaceName}
                      unreadChatCount={unreadChatCount}
                      onOpenChat={handleOpenChatWithWorker}
                      onSaveRecord={handleSaveRecord}
                      onBack={() => handleNavigate(workerPerms.y ? 'y' : 'my')}
                      onNotify={notify}
                    />
                  ) : (
                    <div className="card2 text-center py-6">
                      <b className="block mb-1">Xodim profili topilmadi</b>
                      <small>
                        Ushbu kod bo‘yicha profil topilmadi. Business egasidan tekshirishni so‘rang.
                      </small>
                    </div>
                  )
                )}
                {page === 'chat' && (
                  <ChatView
                    workspaceId={workspaceId}
                    businessName={workspaceName}
                    isOwner={isOwner}
                    workerToken={workerSession?.token || null}
                    workers={records.filter((r) => r.k === 'x')}
                    initialWorkerId={
                      isOwner
                        ? chatTargetWorkerId
                        : currentWorker?.id || workerSession?.workerRecordId || null
                    }
                    onBack={() => handleNavigate(isOwner ? 'a' : 'my')}
                    onUnreadChange={setUnreadChatCount}
                    onNotify={notify}
                  />
                )}
                {page === 'ai' && isOwner && (
                  <AgentsView
                    workspaceId={workspaceId}
                    workspaceName={workspaceName}
                    records={records}
                    onSaveRecord={handleSaveRecord}
                    onBack={() => handleNavigate('a')}
                    onNotify={notify}
                  />
                )}
              </>
            )}
          </main>

          {/* Floating bottom navigation capsule (7 tabs for owner, filtered by perms for workers) */}
          <nav className="daftar-nav" aria-label="Asosiy bo‘limlar">
            {visibleNavItems.map((item) => {
              const active = !invoice && !reportKey && !tool && !activePerson && page === item.key;
              const badge =
                item.key === 'y' || item.key === 'b' ? pendingYordamchiCount : 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={active ? 'on' : ''}
                  style={{ position: 'relative' }}
                  onClick={() => handleNavigate(item.key)}
                >
                  {item.icon}
                  {badge > 0 && (
                    <span
                      className="inline-flex items-center justify-center rounded-full bg-[#f43f5e] text-white font-bold"
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: '18%',
                        minWidth: 16,
                        height: 16,
                        fontSize: 9.5,
                        padding: '0 4px',
                        boxShadow: '0 1px 4px rgba(244,63,94,0.5)',
                      }}
                    >
                      {badge}
                    </span>
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Add Person modal */}
          {addKind && (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setAddKind(null);
              }}
            >
              <div className="w-full max-w-[460px] bg-[var(--card)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] p-4 shadow-2xl">
                <div className="top">
                  <b className="text-[17px]">
                    {addKind === 'm'
                      ? 'Klent qo‘shish'
                      : addKind === 't'
                        ? 'Ta’minotchi qo‘shish'
                        : 'Xodim qo‘shish'}
                  </b>
                  <button type="button" onClick={() => setAddKind(null)}>✕</button>
                </div>
                <label>
                  Ism
                  <input
                    autoFocus
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="To‘liq ism"
                  />
                </label>
                <label>
                  Telefon
                  <input
                    type="tel"
                    value={addPhone}
                    onChange={(e) => setAddPhone(e.target.value)}
                    placeholder="+998..."
                  />
                </label>
                <label>
                  Telegram (ixtiyoriy)
                  <input
                    value={addTg}
                    onChange={(e) => setAddTg(e.target.value)}
                    placeholder="@username"
                  />
                </label>
                <label>
                  Tug‘ilgan kuni (ixtiyoriy)
                  <input
                    type="date"
                    value={addBd}
                    onChange={(e) => setAddBd(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="p w-full mt-2"
                  onClick={() => void handleCreatePerson()}
                  disabled={addBusy}
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating left-edge purple chevron FAB */}
        <button
          id="fab"
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Qo‘shimcha vositalar"
        >
          ›
        </button>

        {/* Side menu overlay */}
        {menuOpen && (
          <div
            id="menu"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMenuOpen(false);
            }}
          >
            {([
              ['calc', '🧮', 'Kalkulyator'],
              ['buy', '🛒', 'Bozorlik'],
              ['todo', '✅', 'Vazifalar'],
              ['sms', '💬', 'SMS jo‘natma'],
              ['tel', '📞', 'Qo‘ng‘iroq'],
              ['backup', '💾', 'Zaxira nusxa'],
              ['nakl', '🧾', 'Nakladnoy'],
              ['gws', '☁️', 'Google Workspace'],
              ['set', '⚙️', 'Sozlamalar'],
            ] as Array<[Exclude<ToolKey, null>, string, string]>).map(([k, icon, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setInvoice(null);
                  setReportKey(null);
                  setOpenPersonId(null);
                  setTool(k);
                }}
              >
                <i>{icon}</i>
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Toast notification */}
        {toast && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] px-4 py-2 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-semibold shadow-lg">
            {toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
