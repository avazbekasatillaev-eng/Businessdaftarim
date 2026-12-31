import type { AllPermKey } from './daftarEngine';
import { authFetch } from './firebase';

export interface WorkerSessionData {
  token: string;
  workspaceId: string;
  workspaceName: string;
  workerRecordId: string;
  workerName: string;
  perms: Record<AllPermKey, boolean>;
}

export interface SnapshotRow {
  recordId: string;
  kind: string;
  payload: Record<string, unknown>;
  updatedBy: string;
  clientAt: number;
  updatedAt?: string;
}

export async function syncBootstrapToSql(
  workspaceId: string,
  workspaceName: string,
  role: 'owner' | 'editor',
): Promise<boolean> {
  if (!workspaceId) return false;
  try {
    const res = await authFetch('/api/sync/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, workspaceName, role }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncRecordToSql(
  workspaceId: string,
  recordId: string,
  kind: string,
  payload: Record<string, unknown>,
  clientAt?: number,
): Promise<boolean> {
  if (!workspaceId || !recordId) return false;
  try {
    const res = await authFetch('/api/sync/record', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId,
        recordId,
        kind,
        payload,
        clientAt: clientAt || Date.now(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncBatchToSql(
  workspaceId: string,
  items: Array<{
    recordId: string;
    kind: string;
    payload: Record<string, unknown>;
    clientAt: number;
  }>,
): Promise<boolean> {
  if (!workspaceId || items.length === 0) return true;
  try {
    const res = await authFetch('/api/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, items }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchWorkspaceSnapshots(workspaceId: string): Promise<SnapshotRow[]> {
  if (!workspaceId) return [];
  try {
    const res = await authFetch(`/api/sync/workspace/${encodeURIComponent(workspaceId)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { snapshots?: SnapshotRow[] };
    return Array.isArray(data.snapshots) ? data.snapshots : [];
  } catch {
    return [];
  }
}

const WORKER_HINT_KEY = 'daftarim_worker_hint_v1';

export function hasWorkerSessionHint(): boolean {
  try {
    return localStorage.getItem(WORKER_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setWorkerSessionHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(WORKER_HINT_KEY, '1');
    else localStorage.removeItem(WORKER_HINT_KEY);
  } catch {
    // ignore
  }
}

export async function workerLogin(code: string, bizName: string): Promise<WorkerSessionData> {
  const res = await fetch('/api/worker/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Daftarim' },
    body: JSON.stringify({ code, bizName }),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Xodim kirish serveri bu manzilda ulanmagan. Iltimos, businessdaftarim.ai.studio havolasidan kiring.',
    );
  }
  const data = (await res.json().catch(() => ({}))) as Partial<WorkerSessionData> & {
    error?: string;
  };
  if (!res.ok || !data.token || !data.workspaceId || !data.workerRecordId) {
    throw new Error(data.error || 'Kirishda xatolik yuz berdi.');
  }
  setWorkerSessionHint(true);
  return data as WorkerSessionData;
}

export async function fetchWorkerSession(): Promise<WorkerSessionData | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch('/api/worker/session', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Daftarim' },
      signal: controller.signal,
    });
    if (!res.ok) {
      if (res.status === 401) setWorkerSessionHint(false);
      return null;
    }
    const data = (await res.json()) as Partial<WorkerSessionData>;
    if (!data.token || !data.workspaceId || !data.workerRecordId) return null;
    setWorkerSessionHint(true);
    return data as WorkerSessionData;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function workerLogout(): Promise<void> {
  setWorkerSessionHint(false);
  try {
    await fetch('/api/worker/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Daftarim' },
    });
  } catch {
    // ignore
  }
}

export async function fetchWorkerRecords(token: string): Promise<{
  snapshots: SnapshotRow[];
  workerName?: string;
  perms?: Record<AllPermKey, boolean>;
  unauthorized?: boolean;
} | null> {
  try {
    const res = await fetch('/api/worker/records', {
      method: 'GET',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'Daftarim',
      },
    });
    if (res.status === 401) {
      setWorkerSessionHint(false);
      return { snapshots: [], unauthorized: true };
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      snapshots?: SnapshotRow[];
      workerName?: string;
      perms?: Record<AllPermKey, boolean>;
    };
    return {
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      workerName: data.workerName,
      perms: data.perms,
    };
  } catch {
    return null;
  }
}

export async function saveWorkerRecord(
  token: string,
  recordId: string,
  kind: string,
  payload: Record<string, unknown>,
  clientAt?: number,
): Promise<void> {
  const res = await fetch('/api/worker/record', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Requested-With': 'Daftarim',
    },
    body: JSON.stringify({
      recordId,
      kind,
      payload,
      clientAt: clientAt || Date.now(),
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Saqlashda xatolik yuz berdi');
  }
}

