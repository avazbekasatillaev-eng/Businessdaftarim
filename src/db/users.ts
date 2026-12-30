import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, workspaceMembers, workspaces, workspaceSnapshots } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName, updatedAt: new Date() },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function ensureWorkspaceMembership(
  workspaceId: string,
  workspaceName: string,
  uid: string,
  userId: number,
  role: 'owner' | 'editor',
) {
  try {
    await db
      .insert(workspaces)
      .values({ id: workspaceId, ownerUid: uid, name: workspaceName || 'Daftarim Business' })
      .onConflictDoUpdate({
        target: workspaces.id,
        set: {
          name: workspaceName || 'Daftarim Business',
          updatedAt: new Date(),
        },
      });

    await db
      .insert(workspaceMembers)
      .values({ workspaceId, userId, role })
      .onConflictDoNothing();
  } catch (error) {
    console.error('Database workspace upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function isWorkspaceMember(workspaceId: string, userId: number): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
        ),
      )
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    console.error('Database membership check failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function upsertWorkspaceSnapshot(
  workspaceId: string,
  recordId: string,
  kind: string,
  payload: Record<string, unknown>,
  updatedBy: string,
  clientAt: number,
) {
  try {
    await db
      .insert(workspaceSnapshots)
      .values({
        workspaceId,
        recordId,
        kind,
        payload,
        updatedBy,
        clientAt,
      })
      .onConflictDoUpdate({
        target: [workspaceSnapshots.workspaceId, workspaceSnapshots.recordId],
        set: {
          kind,
          payload,
          updatedBy,
          clientAt,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database snapshot upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function listWorkspaceSnapshots(workspaceId: string) {
  try {
    return await db
      .select({
        recordId: workspaceSnapshots.recordId,
        kind: workspaceSnapshots.kind,
        payload: workspaceSnapshots.payload,
        updatedBy: workspaceSnapshots.updatedBy,
        clientAt: workspaceSnapshots.clientAt,
        updatedAt: workspaceSnapshots.updatedAt,
      })
      .from(workspaceSnapshots)
      .where(eq(workspaceSnapshots.workspaceId, workspaceId));
  } catch (error) {
    console.error('Database snapshot list failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function listRegisteredMembers(workspaceId: string) {
  try {
    return await db
      .select({
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: workspaceMembers.role,
        createdAt: workspaceMembers.createdAt,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId));
  } catch (error) {
    console.error('Database members list failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export interface MatchedWorkerRow {
  workspaceId: string;
  workspaceName: string;
  recordId: string;
  payload: Record<string, unknown>;
}

const normalizeCode = (raw: string) =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

const normalizeBizName = (raw: string) =>
  raw.trim().toLowerCase().replace(/\s+/g, ' ');

export async function findWorkersByCode(
  code: string,
  bizName?: string,
): Promise<MatchedWorkerRow[]> {
  try {
    const cleanCode = normalizeCode(code);
    if (cleanCode.length < 4) return [];

    const rows = await db
      .select({
        workspaceId: workspaces.id,
        workspaceName: workspaces.name,
        recordId: workspaceSnapshots.recordId,
        payload: workspaceSnapshots.payload,
      })
      .from(workspaceSnapshots)
      .innerJoin(workspaces, eq(workspaceSnapshots.workspaceId, workspaces.id))
      .where(eq(workspaceSnapshots.kind, 'x'));

    const cleanBiz = bizName ? normalizeBizName(bizName) : '';
    return rows.filter((r) => {
      const p = (r.payload || {}) as Record<string, unknown>;
      const rowCode = typeof p.code === 'string' ? normalizeCode(p.code) : '';
      if (!rowCode || rowCode !== cleanCode) return false;
      if (cleanBiz) {
        const wsNorm = normalizeBizName(r.workspaceName || '');
        return wsNorm === cleanBiz || wsNorm.includes(cleanBiz) || cleanBiz.includes(wsNorm);
      }
      return true;
    }) as MatchedWorkerRow[];
  } catch (error) {
    console.error('Database worker lookup failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function getWorkspaceSnapshot(
  workspaceId: string,
  recordId: string,
) {
  try {
    const rows = await db
      .select({
        recordId: workspaceSnapshots.recordId,
        kind: workspaceSnapshots.kind,
        payload: workspaceSnapshots.payload,
        updatedBy: workspaceSnapshots.updatedBy,
        clientAt: workspaceSnapshots.clientAt,
        updatedAt: workspaceSnapshots.updatedAt,
      })
      .from(workspaceSnapshots)
      .where(
        and(
          eq(workspaceSnapshots.workspaceId, workspaceId),
          eq(workspaceSnapshots.recordId, recordId),
        ),
      )
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database snapshot read failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

