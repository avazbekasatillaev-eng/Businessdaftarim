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
): Promise<void> {
  if (!workspaceId) return;
  try {
    await authFetch('/api/sync/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, workspaceName, role }),
    });
  } catch {
    // Non-blocking mirror: Firestore remains the real-time source of truth
  }
}

export async function syncRecordToSql(
  workspaceId: string,
  recordId: string,
  kind: string,
  payload: Record<string, unknown>,
  clientAt?: number,
): Promise<void> {
  if (!workspaceId || !recordId) return;
  try {
    await authFetch('/api/sync/record', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId,
        recordId,
        kind,
        payload,
        clientAt: clientAt || Date.now(),
      }),
    });
  } catch {
    // Non-blocking mirror: Firestore handles real-time sync across devices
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

export async function workerLogin(code: string, bizName?: string): Promise<WorkerSessionData> {
  const res = await fetch('/api/worker/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Daftarim' },
    body: JSON.stringify({ code, ...(bizName ? { bizName } : {}) }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<WorkerSessionData> & {
    error?: string;
  };
  if (!res.ok || !data.token || !data.workspaceId || !data.workerRecordId) {
    throw new Error(data.error || 'Kirishda xatolik yuz berdi.');
  }
  return data as WorkerSessionData;
}

export async function fetchWorkerSession(): Promise<WorkerSessionData | null> {
  try {
    const res = await fetch('/api/worker/session', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Daftarim' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<WorkerSessionData>;
    if (!data.token || !data.workspaceId || !data.workerRecordId) return null;
    return data as WorkerSessionData;
  } catch {
    return null;
  }
}

export async function workerLogout(): Promise<void> {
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

