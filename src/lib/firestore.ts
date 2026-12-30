import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { cleanWorkerCode, getSavedBizName, isSyntheticEmail, workerAccessKey, workerToEmail } from './bizAuth';
import { makeId } from './format';
import {
  clampStr,
  isValidFirestoreId,
  LIMITS,
  sanitizeEmail,
  type DaftarFileDoc,
  type DaftarRecord,
  type JoinedWorkspace,
  type UserProfile,
  type WorkspaceInvite,
  type WorkspaceMember,
} from './types';

function requireUid(): { uid: string; email: string; displayName: string } {
  const u = auth.currentUser;
  if (!u || !u.uid || !u.email) {
    throw new Error('Avval Google akkauntingiz bilan kiring.');
  }
  return {
    uid: u.uid,
    email: sanitizeEmail(u.email),
    displayName: clampStr(u.displayName || u.email.split('@')[0], LIMITS.DISPLAY_NAME_MAX),
  };
}

export function sanitizeRecordPayload(
  input: Partial<DaftarRecord> & { k: string; ops: Record<string, unknown>[] },
  uid: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    k: clampStr(input.k, LIMITS.K_MAX) || 'c',
    ops: (input.ops ?? [])
      .slice(0, LIMITS.OPS_MAX)
      .filter((item) => item && typeof item === 'object' && !Array.isArray(item)),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  if (typeof input.n === 'string') payload.n = clampStr(input.n, LIMITS.N_MAX);
  if (typeof input.ph === 'string') payload.ph = clampStr(input.ph, LIMITS.PH_MAX);
  if (typeof input.at === 'number' && Number.isFinite(input.at)) payload.at = input.at;
  if (typeof input.tk === 'string') payload.tk = clampStr(input.tk, LIMITS.TK_MAX);
  if (typeof input.img === 'string' && input.img.length <= LIMITS.IMG_MAX) payload.img = input.img;
  if (typeof input.tg === 'string') payload.tg = clampStr(input.tg, LIMITS.TG_MAX);
  if (typeof input.bd === 'string') payload.bd = clampStr(input.bd, LIMITS.BD_MAX);
  if (typeof input.ph2 === 'string') payload.ph2 = clampStr(input.ph2, LIMITS.PH2_MAX);
  if (typeof input.adr === 'string') payload.adr = clampStr(input.adr, LIMITS.ADR_MAX);
  if (typeof input.pas === 'string') payload.pas = clampStr(input.pas, LIMITS.PAS_MAX);
  if (typeof input.info === 'string') payload.info = clampStr(input.info, LIMITS.INFO_MAX);
  if (Array.isArray(input.files)) {
    payload.files = input.files
      .slice(0, LIMITS.FILES_MAX)
      .filter((f) => f && typeof f === 'object');
  }
  if (typeof input.biz === 'string') payload.biz = clampStr(input.biz, LIMITS.BIZ_MAX);
  if (typeof input.pw === 'string') payload.pw = clampStr(input.pw, LIMITS.PW_MAX);
  if (input.off && typeof input.off === 'object' && !Array.isArray(input.off)) {
    payload.off = input.off;
  }
  if (typeof input.code === 'string') payload.code = clampStr(input.code, LIMITS.CODE_MAX);
  if (typeof input.authUid === 'string' && isValidFirestoreId(input.authUid)) {
    payload.authUid = input.authUid;
  }
  if (Array.isArray(input.brak)) {
    payload.brak = input.brak
      .slice(0, LIMITS.BRAK_MAX)
      .filter((b) => b && typeof b === 'object');
  }

  return payload;
}

export async function bootstrapUserAndWorkspace(user: User): Promise<UserProfile> {
  const uid = user.uid;
  const email = sanitizeEmail(user.email ?? '');
  const fallbackBiz = isSyntheticEmail(email) ? getSavedBizName() : '';
  const displayName = clampStr(user.displayName || fallbackBiz || email.split('@')[0], LIMITS.DISPLAY_NAME_MAX);
  const userPath = `users/${uid}`;

  let snap;
  try {
    snap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    // Verify active workspace is still accessible; otherwise ensure a personal workspace exists
    if (existing.activeWorkspaceId && isValidFirestoreId(existing.activeWorkspaceId)) {
      return existing;
    }
  }

  const wsId = isValidFirestoreId(uid) ? uid : makeId('ws');
  const wsName = displayName || 'Asosiy daftar';
  const batch = writeBatch(db);

  const wsRef = doc(db, 'workspaces', wsId);
  const memberRef = doc(db, 'workspaces', wsId, 'members', uid);
  const joinedRef = doc(db, 'users', uid, 'joined', wsId);
  const userRef = doc(db, 'users', uid);

  batch.set(wsRef, {
    ownerId: uid,
    name: wsName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef, {
    uid,
    workspaceId: wsId,
    email,
    displayName,
    role: 'owner',
    createdAt: serverTimestamp(),
  });
  batch.set(joinedRef, {
    ownerId: uid,
    workspaceId: wsId,
    workspaceName: wsName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  if (snap.exists()) {
    batch.update(userRef, {
      activeWorkspaceId: wsId,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(userRef, {
      ownerId: uid,
      email,
      displayName,
      activeWorkspaceId: wsId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  return {
    ownerId: uid,
    email,
    displayName,
    activeWorkspaceId: wsId,
  };
}

export async function listJoinedWorkspaces(uid: string): Promise<JoinedWorkspace[]> {
  const path = `users/${uid}/joined`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as JoinedWorkspace);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function setActiveWorkspace(workspaceId: string): Promise<void> {
  const { uid } = requireUid();
  if (!isValidFirestoreId(workspaceId)) throw new Error('Noto‘g‘ri ish joyi ID');
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeWorkspaceId: workspaceId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createWorkspace(name: string): Promise<JoinedWorkspace> {
  const { uid, email, displayName } = requireUid();
  const cleanName = clampStr(name, LIMITS.WORKSPACE_NAME_MAX);
  if (!cleanName) throw new Error('Ish joyi nomini kiriting');

  const wsId = makeId('ws');
  const batch = writeBatch(db);

  batch.set(doc(db, 'workspaces', wsId), {
    ownerId: uid,
    name: cleanName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'workspaces', wsId, 'members', uid), {
    uid,
    workspaceId: wsId,
    email,
    displayName,
    role: 'owner',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'joined', wsId), {
    ownerId: uid,
    workspaceId: wsId,
    workspaceName: cleanName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), {
    activeWorkspaceId: wsId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${wsId}`);
  }

  return {
    ownerId: uid,
    workspaceId: wsId,
    workspaceName: cleanName,
    role: 'owner',
  };
}

export async function renameWorkspace(workspaceId: string, name: string): Promise<void> {
  const { uid } = requireUid();
  const cleanName = clampStr(name, LIMITS.WORKSPACE_NAME_MAX);
  if (!cleanName) throw new Error('Ish joyi nomini kiriting');

  const batch = writeBatch(db);
  batch.update(doc(db, 'workspaces', workspaceId), {
    name: cleanName,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'joined', workspaceId), {
    workspaceName: cleanName,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function updateDisplayName(displayName: string): Promise<void> {
  const { uid } = requireUid();
  const clean = clampStr(displayName, LIMITS.DISPLAY_NAME_MAX);
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveRecord(
  workspaceId: string,
  recordId: string,
  data: Partial<DaftarRecord> & { k: string; ops: Record<string, unknown>[] },
): Promise<void> {
  const { uid } = requireUid();
  if (!isValidFirestoreId(workspaceId) || !isValidFirestoreId(recordId)) {
    throw new Error('Noto‘g‘ri yozuv ID');
  }
  const path = `workspaces/${workspaceId}/records/${recordId}`;
  const payload = sanitizeRecordPayload(data, uid);
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'records', recordId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteRecord(workspaceId: string, recordId: string): Promise<void> {
  requireUid();
  const path = `workspaces/${workspaceId}/records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'records', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function uploadDaftarFile(
  workspaceId: string,
  fileId: string,
  name: string,
  mimeType: 'image/jpeg' | 'application/pdf',
  dataUrl: string,
  size: number,
): Promise<void> {
  const { uid } = requireUid();
  if (size <= 0 || size > LIMITS.FILE_SIZE_MAX) {
    throw new Error('Fayl hajmi 650 KB dan oshmasligi kerak');
  }
  if (dataUrl.length > LIMITS.FILE_DATA_URL_MAX) {
    throw new Error('Fayl ma’lumoti juda katta');
  }
  const path = `workspaces/${workspaceId}/files/${fileId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'files', fileId), {
      workspaceId,
      name: clampStr(name, LIMITS.FILE_NAME_MAX) || 'fayl',
      mimeType,
      dataUrl,
      size,
      uploadedBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function getDaftarFile(
  workspaceId: string,
  fileId: string,
): Promise<DaftarFileDoc | null> {
  requireUid();
  const path = `workspaces/${workspaceId}/files/${fileId}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId, 'files', fileId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<DaftarFileDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteDaftarFile(workspaceId: string, fileId: string): Promise<void> {
  requireUid();
  const path = `workspaces/${workspaceId}/files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'files', fileId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createInvite(
  workspaceId: string,
  workspaceName: string,
  inviteeEmail: string,
): Promise<WorkspaceInvite> {
  const { uid } = requireUid();
  const email = sanitizeEmail(inviteeEmail);
  if (!email.includes('@') || email.length < 5) {
    throw new Error('To‘g‘ri Gmail manzilini kiriting');
  }
  const inviteId = makeId('inv');
  const cleanWsName = clampStr(workspaceName, LIMITS.WORKSPACE_NAME_MAX) || 'Daftarim';
  const path = `workspaces/${workspaceId}/invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'invites', inviteId), {
      workspaceId,
      workspaceName: cleanWsName,
      email,
      role: 'editor',
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return {
    id: inviteId,
    workspaceId,
    workspaceName: cleanWsName,
    email,
    role: 'editor',
    createdBy: uid,
  };
}

export async function deleteInvite(workspaceId: string, inviteId: string): Promise<void> {
  requireUid();
  const path = `workspaces/${workspaceId}/invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function acceptInvite(workspaceId: string, inviteId: string): Promise<JoinedWorkspace> {
  const { uid, email, displayName } = requireUid();
  if (!isValidFirestoreId(workspaceId) || !isValidFirestoreId(inviteId)) {
    throw new Error('Noto‘g‘ri taklifnoma ma’lumoti');
  }

  const invitePath = `workspaces/${workspaceId}/invites/${inviteId}`;
  let invSnap;
  try {
    invSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, invitePath);
  }

  if (!invSnap.exists()) {
    throw new Error('Taklifnoma topilmadi yoki muddati tugagan');
  }

  const invData = invSnap.data() as Omit<WorkspaceInvite, 'id'>;
  if (sanitizeEmail(invData.email) !== email) {
    throw new Error(`Bu taklifnoma ${invData.email} manzili uchun yaratilgan`);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'workspaces', workspaceId, 'members', uid), {
    uid,
    workspaceId,
    email,
    displayName,
    role: 'editor',
    inviteId,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'joined', workspaceId), {
    ownerId: uid,
    workspaceId,
    workspaceName: clampStr(invData.workspaceName, LIMITS.WORKSPACE_NAME_MAX) || 'Daftarim',
    role: 'editor',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), {
    activeWorkspaceId: workspaceId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/members/${uid}`);
  }

  // Delete consumed invite separately after joining succeeds
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'invites', inviteId));
  } catch {
    // Non-fatal: membership already granted
  }

  return {
    ownerId: uid,
    workspaceId,
    workspaceName: invData.workspaceName,
    role: 'editor',
  };
}

export async function removeMember(workspaceId: string, memberUid: string): Promise<void> {
  const { uid } = requireUid();
  const path = `workspaces/${workspaceId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberUid));
    if (memberUid === uid) {
      await deleteDoc(doc(db, 'users', uid, 'joined', workspaceId));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeUserWorkspaces(
  uid: string,
  onData: (list: JoinedWorkspace[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'users', uid, 'joined'), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as JoinedWorkspace)),
    (err) => onError?.(err),
  );
}

export function subscribeRecords(
  workspaceId: string,
  onData: (records: DaftarRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'workspaces', workspaceId, 'records'), limit(500));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DaftarRecord, 'id'>),
        })),
      ),
    (err) => onError?.(err),
  );
}

export function subscribeMembers(
  workspaceId: string,
  onData: (members: WorkspaceMember[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'workspaces', workspaceId, 'members'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as WorkspaceMember)),
    (err) => onError?.(err),
  );
}

export function subscribeInvites(
  workspaceId: string,
  onData: (invites: WorkspaceInvite[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'workspaces', workspaceId, 'invites'), limit(50));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorkspaceInvite, 'id'>),
        })),
      ),
    (err) => onError?.(err),
  );
}

export async function registerWorkerAccess(
  workspaceId: string,
  workspaceName: string,
  workerRecordId: string,
  workerName: string,
  code: string,
): Promise<void> {
  const cleanCode = cleanWorkerCode(code);
  if (!workspaceId || !workspaceName.trim() || !workerRecordId || cleanCode.length < 4) return;
  const u = auth.currentUser;
  if (!u) return;
  const key = workerAccessKey(workspaceName, cleanCode);
  const expectedEmail = workerToEmail(workspaceName, cleanCode);
  try {
    await setDoc(doc(db, 'workerAccess', key), {
      workspaceId,
      workspaceName: clampStr(workspaceName, LIMITS.WORKSPACE_NAME_MAX) || 'Daftarim Business',
      workerRecordId,
      workerName: clampStr(workerName || 'Xodim', LIMITS.DISPLAY_NAME_MAX),
      expectedEmail,
      updatedBy: u.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal: worker login uses the Express + Cloud SQL backend (/api/worker/login)
    console.warn(`workerAccess/${key} sync skipped:`, err instanceof Error ? err.message : err);
  }
}

export async function removeWorkerAccess(workspaceName: string, code: string): Promise<void> {
  const cleanCode = cleanWorkerCode(code);
  if (!workspaceName.trim() || cleanCode.length < 4) return;
  const key = workerAccessKey(workspaceName, cleanCode);
  try {
    await deleteDoc(doc(db, 'workerAccess', key));
  } catch {
    // Non-fatal if doc already absent
  }
}

export async function joinWorkspaceByWorkerAccess(
  bizName: string,
  code: string,
): Promise<JoinedWorkspace> {
  const u = auth.currentUser;
  if (!u || !u.email) {
    throw new Error('Kirish amalga oshmadi.');
  }
  const cleanCode = cleanWorkerCode(code);
  const key = workerAccessKey(bizName, cleanCode);
  const accessSnap = await getDoc(doc(db, 'workerAccess', key));
  if (!accessSnap.exists()) {
    throw new Error(
      'Business nomi yoki xodim kodi topilmadi. Business egasidan nomi va kodni tekshiring.',
    );
  }
  const data = accessSnap.data() as {
    workspaceId: string;
    workspaceName: string;
    workerRecordId: string;
    workerName: string;
    expectedEmail: string;
  };
  const wsId = data.workspaceId;
  const wsName = clampStr(data.workspaceName || bizName, LIMITS.WORKSPACE_NAME_MAX);
  const displayName = clampStr(data.workerName || 'Xodim', LIMITS.DISPLAY_NAME_MAX);
  const email = sanitizeEmail(u.email);

  const userRef = doc(db, 'users', u.uid);
  const userSnap = await getDoc(userRef);
  const batch = writeBatch(db);

  batch.set(doc(db, 'workspaces', wsId, 'members', u.uid), {
    uid: u.uid,
    workspaceId: wsId,
    email,
    displayName,
    role: 'editor',
    accessKey: key,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', u.uid, 'joined', wsId), {
    ownerId: u.uid,
    workspaceId: wsId,
    workspaceName: wsName,
    role: 'editor',
    joinedAt: serverTimestamp(),
  });
  if (userSnap.exists()) {
    batch.update(userRef, {
      displayName,
      activeWorkspaceId: wsId,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(userRef, {
      ownerId: u.uid,
      email,
      displayName,
      activeWorkspaceId: wsId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  return {
    ownerId: u.uid,
    workspaceId: wsId,
    workspaceName: wsName,
    role: 'editor',
  };
}


