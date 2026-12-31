import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  ensureWorkspaceMembership,
  findWorkerCodeConflict,
  findWorkersByCode,
  getOrCreateUser,
  getWorkspaceSnapshot,
  isWorkspaceMember,
  listRegisteredMembers,
  listWorkspaceSnapshots,
  upsertWorkspaceSnapshot,
  upsertWorkspaceSnapshotsBatch,
} from './src/db/users.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '5mb' }));

// Worker session signing key (reads SESSION_SECRET env var, falls back to per-process CSPRNG)
const WORKER_SESSION_SECRET =
  process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');
const WORKER_COOKIE = 'daftarim_ws';
const WORKER_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface WorkerSessionPayload {
  wid: string;
  wname: string;
  rid: string;
  rname: string;
  codeHash: string;
  exp: number;
}

const DEFAULT_WORKER_PERMS = {
  a: false,
  b: false,
  k: false,
  v: false,
  p: false,
  s: false,
  y: true,
  yCost: false,
  ySell: false,
  yExp: false,
  yStat: false,
  yAccept: false,
};

type WorkerPerms = typeof DEFAULT_WORKER_PERMS;

const extractWorkerPerms = (payload: Record<string, unknown> | undefined): WorkerPerms => {
  const offObj =
    payload?.off && typeof payload.off === 'object'
      ? (payload.off as Record<string, unknown>)
      : undefined;
  const raw = (
    offObj?.perms && typeof offObj.perms === 'object'
      ? offObj.perms
      : payload?.perms && typeof payload.perms === 'object'
        ? payload.perms
        : {}
  ) as Record<string, unknown>;
  return {
    a: Boolean(raw.a),
    b: Boolean(raw.b),
    k: Boolean(raw.k),
    v: Boolean(raw.v),
    p: Boolean(raw.p),
    s: Boolean(raw.s),
    y: raw.y !== false,
    yCost: Boolean(raw.yCost),
    ySell: Boolean(raw.ySell),
    yExp: Boolean(raw.yExp),
    yStat: Boolean(raw.yStat),
    yAccept: Boolean(raw.yAccept),
  };
};

const hashCode = (raw: string) =>
  crypto.createHash('sha256').update(raw.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex').slice(0, 24);

const signWorkerToken = (payload: WorkerSessionPayload): string => {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', WORKER_SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
};

const verifyWorkerToken = (token: string): WorkerSessionPayload | null => {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac('sha256', WORKER_SESSION_SECRET)
    .update(data)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as WorkerSessionPayload;
    if (!parsed.wid || !parsed.rid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const parseCookieToken = (req: Request): string => {
  const header = req.headers.cookie || '';
  const match = header
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${WORKER_COOKIE}=`));
  if (!match) return '';
  return decodeURIComponent(match.slice(WORKER_COOKIE.length + 1));
};

const getWorkerTokenFromReq = (req: Request): { token: string; fromCookie: boolean } => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer.split('.').length === 2) {
      return { token: bearer, fromCookie: false };
    }
  }
  const cookieToken = parseCookieToken(req);
  if (cookieToken) {
    return { token: cookieToken, fromCookie: true };
  }
  return { token: '', fromCookie: false };
};

const checkCookieCsrf = (req: Request): boolean => {
  if (req.headers['x-requested-with'] === 'Daftarim') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      return new URL(origin).host === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  return false;
};

const isHttpsRequest = (req: Request): boolean => {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || xfProto === 'https';
};

const setWorkerCookie = (req: Request, res: Response, token: string) => {
  const base = `${WORKER_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${Math.floor(WORKER_TTL_MS / 1000)}`;
  res.setHeader(
    'Set-Cookie',
    isHttpsRequest(req) ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`,
  );
};

const clearWorkerCookie = (req: Request, res: Response) => {
  const base = `${WORKER_COOKIE}=; HttpOnly; Path=/; Max-Age=0`;
  res.setHeader(
    'Set-Cookie',
    isHttpsRequest(req) ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`,
  );
};

const resolveAuthenticatedWorker = async (req: Request) => {
  const { token, fromCookie } = getWorkerTokenFromReq(req);
  if (!token) return null;
  const session = verifyWorkerToken(token);
  if (!session) return null;
  const workerSnap = await getWorkspaceSnapshot(session.wid, session.rid);
  if (!workerSnap) return null;
  const payload = (workerSnap.payload || {}) as Record<string, unknown>;
  if (workerSnap.kind !== 'x' && payload.k !== 'x') return null;
  const currentCode = typeof payload.code === 'string' ? payload.code : '';
  if (!currentCode || hashCode(currentCode) !== session.codeHash) return null;
  const perms = extractWorkerPerms(payload);
  return {
    token,
    fromCookie,
    session,
    workerName: String(payload.n || session.rname || 'Xodim'),
    perms,
  };
};

// Health check (does not eagerly probe database)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Worker ultra-easy login by code (optional business name) — independent of Firestore rules
app.post('/api/worker/login', async (req, res) => {
  try {
    const body = req.body as { code?: unknown; bizName?: unknown };
    const code = typeof body.code === 'string' ? body.code.trim().slice(0, 64) : '';
    const bizName = typeof body.bizName === 'string' ? body.bizName.trim().slice(0, 120) : '';

    if (!bizName) {
      res.status(400).json({ error: 'Kompaniya (Business) nomini kiriting.' });
      return;
    }
    if (code.replace(/[^A-Za-z0-9]/g, '').length < 4) {
      res.status(400).json({ error: 'Xodim kodini kiriting (kamida 4 belgi).' });
      return;
    }

    const matches = await findWorkersByCode(code, bizName);
    if (matches.length === 0) {
      res.status(404).json({
        error: 'Kompaniya nomi yoki xodim kodi noto‘g‘ri. Rahbardan aniq nom va kodni tekshiring.',
      });
      return;
    }
    if (matches.length > 1) {
      res.status(409).json({
        error: 'Bu kod bir nechta xodimga biriktirilgan. Rahbar har bir xodimga alohida kod berishi kerak.',
      });
      return;
    }

    const match = matches[0];
    const perms = extractWorkerPerms(match.payload);
    const workerName = String(match.payload.n || 'Xodim');
    const token = signWorkerToken({
      wid: match.workspaceId,
      wname: match.workspaceName || bizName || 'Daftarim Business',
      rid: match.recordId,
      rname: workerName,
      codeHash: hashCode(code),
      exp: Date.now() + WORKER_TTL_MS,
    });
    setWorkerCookie(req, res, token);
    res.json({
      token,
      workspaceId: match.workspaceId,
      workspaceName: match.workspaceName || bizName || 'Daftarim Business',
      workerRecordId: match.recordId,
      workerName,
      perms,
    });
  } catch (error) {
    console.error('Worker login failed:', error);
    res.status(500).json({ error: 'Kirishda xatolik yuz berdi. Qayta urinib ko‘ring.' });
  }
});

// Restore worker session from HttpOnly cookie or Bearer token
app.get('/api/worker/session', async (req, res) => {
  try {
    const authW = await resolveAuthenticatedWorker(req);
    if (!authW) {
      res.status(401).json({ error: 'No active worker session' });
      return;
    }
    res.json({
      token: authW.token,
      workspaceId: authW.session.wid,
      workspaceName: authW.session.wname,
      workerRecordId: authW.session.rid,
      workerName: authW.workerName,
      perms: authW.perms,
    });
  } catch (error) {
    console.error('Worker session check failed:', error);
    res.status(500).json({ error: 'Session check failed' });
  }
});

app.post('/api/worker/logout', (req, res) => {
  clearWorkerCookie(req, res);
  res.json({ ok: true });
});

// Read workspace snapshots for an authenticated worker (redacts other workers' codes)
app.get('/api/worker/records', async (req, res) => {
  try {
    const authW = await resolveAuthenticatedWorker(req);
    if (!authW) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const allSnaps = await listWorkspaceSnapshots(authW.session.wid);
    const filtered = allSnaps
      .filter((s) => {
        if (s.kind === 'x') {
          return s.recordId === authW.session.rid || authW.perms.b;
        }
        return true;
      })
      .map((s) => {
        if (s.kind === 'x' && s.recordId !== authW.session.rid) {
          const safePayload = { ...(s.payload as Record<string, unknown>) };
          delete safePayload.code;
          return { ...s, payload: safePayload };
        }
        return s;
      });
    res.json({
      snapshots: filtered,
      workerName: authW.workerName,
      perms: authW.perms,
    });
  } catch (error) {
    console.error('Worker records read failed:', error);
    res.status(500).json({ error: 'Failed to load records' });
  }
});

// Persist a permitted record written by an authenticated worker
app.post('/api/worker/record', async (req, res) => {
  try {
    const authW = await resolveAuthenticatedWorker(req);
    if (!authW) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (authW.fromCookie && !checkCookieCsrf(req)) {
      res.status(403).json({ error: 'CSRF check failed' });
      return;
    }

    const body = req.body as {
      recordId?: unknown;
      kind?: unknown;
      payload?: unknown;
      clientAt?: unknown;
    };
    const recordId = typeof body.recordId === 'string' ? body.recordId.trim().slice(0, 128) : '';
    const kind = typeof body.kind === 'string' ? body.kind.trim().slice(0, 16) : 'c';
    const clientAt =
      typeof body.clientAt === 'number' && Number.isFinite(body.clientAt)
        ? Math.floor(body.clientAt)
        : Date.now();

    if (
      !recordId ||
      !/^[A-Za-z0-9_-]+$/.test(recordId) ||
      !body.payload ||
      typeof body.payload !== 'object' ||
      Array.isArray(body.payload)
    ) {
      res.status(400).json({ error: 'Invalid record payload' });
      return;
    }

    const p = authW.perms;

    // Special strict path: workers may ONLY append positive earned work to their OWN record
    if (kind === 'x') {
      if (recordId !== authW.session.rid) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const existing = await getWorkspaceSnapshot(authW.session.wid, authW.session.rid);
      if (!existing || existing.kind !== 'x') {
        res.status(403).json({ error: 'Worker record not found' });
        return;
      }
      const oldPayload = (existing.payload || {}) as Record<string, unknown>;
      const prevOps = Array.isArray(oldPayload.ops)
        ? (oldPayload.ops as Array<Record<string, unknown>>)
        : [];
      const incoming = body.payload as Record<string, unknown>;
      const nextOpsRaw = Array.isArray(incoming.ops)
        ? (incoming.ops as Array<Record<string, unknown>>)
        : [];
      if (nextOpsRaw.length <= prevOps.length) {
        res.status(403).json({ error: 'Faqat yangi bajarilgan ish qo‘shish mumkin' });
        return;
      }
      const addedRaw = nextOpsRaw.slice(prevOps.length);
      const addedSafe: Array<Record<string, unknown>> = [];
      for (const op of addedRaw) {
        const a = Number(op?.a);
        if (
          !op ||
          typeof op !== 'object' ||
          !Number.isFinite(a) ||
          a <= 0 ||
          op.av ||
          op.avq ||
          op.fp ||
          op.fine ||
          op.x
        ) {
          res.status(403).json({ error: 'Faqat ijobiy ish haqi yozish mumkin' });
          return;
        }
        addedSafe.push({
          a: Math.round(a * 100) / 100,
          u: op.u === 'USD' ? 'USD' : 'UZS',
          c: typeof op.c === 'string' ? op.c.trim().slice(0, 200) : '',
          d: typeof op.d === 'string' ? op.d.trim().slice(0, 32) : '',
          m: 'Naqd',
        });
      }
      const mergedSelfPayload: Record<string, unknown> = {
        ...oldPayload,
        ops: [...prevOps, ...addedSafe],
        at: clientAt,
      };
      await upsertWorkspaceSnapshot(
        authW.session.wid,
        recordId,
        'x',
        mergedSelfPayload,
        `worker:${authW.session.rid}`,
        clientAt,
      );
      res.json({ ok: true });
      return;
    }

    const allowed =
      (recordId === 'yordamchi' && p.y) ||
      (recordId === 'rasxod-shablon' && (p.y || p.yExp)) ||
      (recordId.startsWith('kassa-') && p.k) ||
      ((recordId === 'brak' || recordId === 'sozlama' || recordId === 'kategoriyalar') && p.k) ||
      (recordId.startsWith('sotuv-') && p.v) ||
      ((recordId === 'mahsulot' || recordId === 'aksesuar' || recordId.startsWith('buyurtma-')) &&
        (p.p || (recordId === 'mahsulot' && p.v))) ||
      ((kind === 'm' || kind === 't') && (p.b || (kind === 'm' && p.v)));

    if (!allowed) {
      res.status(403).json({ error: 'Bu bo‘limga ruxsat berilmagan' });
      return;
    }

    let finalPayload = body.payload as Record<string, unknown>;

    // For yordamchi reports, enforce sub-permissions (yAccept / yCost / ySell / yExp)
    if (recordId === 'yordamchi') {
      const existing = await getWorkspaceSnapshot(authW.session.wid, 'yordamchi');
      const prevOps = Array.isArray((existing?.payload as Record<string, unknown> | undefined)?.ops)
        ? (((existing!.payload as Record<string, unknown>).ops) as Array<Record<string, unknown>>)
        : [];
      const nextOpsRaw = Array.isArray(finalPayload.ops)
        ? (finalPayload.ops as Array<Record<string, unknown>>)
        : [];
      if (!p.yAccept) {
        const nextById = new Map(nextOpsRaw.map((o) => [String(o.id || ''), o]));
        const preserved = prevOps.map((oldOp) => {
          const id = String(oldOp.id || '');
          const candidate = nextById.get(id);
          if (!candidate) return oldOp;
          return {
            ...oldOp,
            ...(p.yCost ? { matPrices: candidate.matPrices } : {}),
            ...(p.ySell ? { sellPrices: candidate.sellPrices } : {}),
            ...(p.yExp ? { itemExpenses: candidate.itemExpenses } : {}),
          };
        });
        const prevIds = new Set(prevOps.map((o) => String(o.id || '')));
        const added = nextOpsRaw
          .filter((o) => !prevIds.has(String(o.id || '')))
          .map((o) => ({
            ...o,
            workerId: authW.session.rid,
            workerName: authW.workerName,
            accepted: false,
            matPrices: p.yCost ? o.matPrices || {} : {},
            sellPrices: p.ySell ? o.sellPrices || {} : {},
            itemExpenses: p.yExp ? o.itemExpenses || {} : {},
          }));
        finalPayload = { ...finalPayload, ops: [...preserved, ...added] };
      }
    }

    await upsertWorkspaceSnapshot(
      authW.session.wid,
      recordId,
      kind,
      finalPayload,
      `worker:${authW.session.rid}`,
      clientAt,
    );
    res.json({ ok: true });
  } catch (error) {
    console.error('Worker record write failed:', error);
    res.status(500).json({ error: 'Saqlashda xatolik yuz berdi' });
  }
});

// Sync authenticated user and workspace membership into durable PostgreSQL
app.post('/api/sync/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = String(req.user!.name || email.split('@')[0] || 'User').slice(0, 120);
    const body = req.body as { workspaceId?: unknown; workspaceName?: unknown; role?: unknown };
    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim().slice(0, 128) : '';
    const workspaceName = typeof body.workspaceName === 'string' ? body.workspaceName.trim().slice(0, 120) : 'Daftarim Business';
    const role = body.role === 'editor' ? 'editor' : 'owner';

    const userRow = await getOrCreateUser(uid, email, displayName);
    if (workspaceId && /^[A-Za-z0-9_-]+$/.test(workspaceId)) {
      await ensureWorkspaceMembership(workspaceId, workspaceName, uid, userRow.id, role);
    }
    res.json({ ok: true, uid: userRow.uid });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sync failed';
    if (message === 'Forbidden workspace access') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    console.error('Sync bootstrap failed:', error);
    res.status(500).json({ error: message });
  }
});

// Persist a single record snapshot for cross-device durability & audit
app.post('/api/sync/record', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = String(req.user!.name || email.split('@')[0] || 'User').slice(0, 120);
    const body = req.body as {
      workspaceId?: unknown;
      recordId?: unknown;
      kind?: unknown;
      payload?: unknown;
      clientAt?: unknown;
    };

    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim().slice(0, 128) : '';
    const recordId = typeof body.recordId === 'string' ? body.recordId.trim().slice(0, 128) : '';
    const kind = typeof body.kind === 'string' ? body.kind.trim().slice(0, 16) : 'c';
    const clientAt = typeof body.clientAt === 'number' && Number.isFinite(body.clientAt) ? Math.floor(body.clientAt) : Date.now();

    if (
      !workspaceId ||
      !recordId ||
      !/^[A-Za-z0-9_-]+$/.test(workspaceId) ||
      !/^[A-Za-z0-9_-]+$/.test(recordId) ||
      !body.payload ||
      typeof body.payload !== 'object' ||
      Array.isArray(body.payload)
    ) {
      res.status(400).json({ error: 'Invalid record payload' });
      return;
    }

    const userRow = await getOrCreateUser(uid, email, displayName);
    const allowed = await isWorkspaceMember(workspaceId, userRow.id);
    if (!allowed) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const recordPayload = body.payload as Record<string, unknown>;
    if (kind === 'x' && typeof recordPayload.code === 'string' && recordPayload.code.trim()) {
      const conflict = await findWorkerCodeConflict(workspaceId, recordId, recordPayload.code);
      if (conflict) {
        res.status(409).json({
          error: `Bu kod allaqachon «${conflict.name}» xodimga biriktirilgan. Boshqa kod tanlang.`,
        });
        return;
      }
    }

    await upsertWorkspaceSnapshot(
      workspaceId,
      recordId,
      kind,
      recordPayload,
      uid,
      clientAt,
    );
    res.json({ ok: true });
  } catch (error) {
    console.error('Sync record failed:', error);
    const message = error instanceof Error ? error.message : 'Sync failed';
    res.status(500).json({ error: message });
  }
});

// Persist multiple record snapshots in ONE single transaction (fast Android & web sync)
app.post('/api/sync/batch', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = String(req.user!.name || email.split('@')[0] || 'User').slice(0, 120);
    const body = req.body as {
      workspaceId?: unknown;
      items?: unknown;
    };

    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim().slice(0, 128) : '';
    if (!workspaceId || !/^[A-Za-z0-9_-]+$/.test(workspaceId) || !Array.isArray(body.items)) {
      res.status(400).json({ error: 'Invalid batch payload' });
      return;
    }

    const userRow = await getOrCreateUser(uid, email, displayName);
    const allowed = await isWorkspaceMember(workspaceId, userRow.id);
    if (!allowed) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const validItems = body.items
      .slice(0, 200)
      .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object' && !Array.isArray(raw)))
      .map((raw) => {
        const recordId = typeof raw.recordId === 'string' ? raw.recordId.trim().slice(0, 128) : '';
        const kind = typeof raw.kind === 'string' ? raw.kind.trim().slice(0, 16) : 'c';
        const clientAt =
          typeof raw.clientAt === 'number' && Number.isFinite(raw.clientAt)
            ? Math.floor(raw.clientAt)
            : Date.now();
        const payload =
          raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload)
            ? (raw.payload as Record<string, unknown>)
            : null;
        if (!recordId || !/^[A-Za-z0-9_-]+$/.test(recordId) || !payload) return null;
        return { recordId, kind, payload, clientAt };
      })
      .filter((x): x is { recordId: string; kind: string; payload: Record<string, unknown>; clientAt: number } => x !== null);

    await upsertWorkspaceSnapshotsBatch(workspaceId, validItems, uid);
    res.json({ ok: true, count: validItems.length });
  } catch (error) {
    console.error('Sync batch failed:', error);
    const message = error instanceof Error ? error.message : 'Sync failed';
    res.status(500).json({ error: message });
  }
});

// Read durable snapshots for a workspace the user belongs to
app.get('/api/sync/workspace/:workspaceId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = String(req.user!.name || email.split('@')[0] || 'User').slice(0, 120);
    const workspaceId = String(req.params.workspaceId || '').trim();
    if (!workspaceId || !/^[A-Za-z0-9_-]+$/.test(workspaceId)) {
      res.status(400).json({ error: 'Invalid workspace ID' });
      return;
    }

    const userRow = await getOrCreateUser(uid, email, displayName);
    const allowed = await isWorkspaceMember(workspaceId, userRow.id);
    if (!allowed) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const [snapshots, members] = await Promise.all([
      listWorkspaceSnapshots(workspaceId),
      listRegisteredMembers(workspaceId),
    ]);
    res.json({ snapshots, members });
  } catch (error) {
    console.error('Fetch workspace snapshots failed:', error);
    const message = error instanceof Error ? error.message : 'Sync failed';
    res.status(500).json({ error: message });
  }
});

const port = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('service-worker.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('version.json')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Daftarim server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
