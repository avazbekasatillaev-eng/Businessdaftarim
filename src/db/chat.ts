import { and, asc, desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from './index.ts';
import { chatAttachments, chatMessages, workspaceSnapshots } from './schema.ts';

export type ChatSenderRole = 'owner' | 'worker';
export type ChatMsgType = 'text' | 'voice' | 'image' | 'video' | 'file';

export interface ChatThreadSummary {
  workerRecordId: string;
  workerName: string;
  lastMessageText: string;
  lastMessageType: ChatMsgType | null;
  lastMessageSenderRole: ChatSenderRole | null;
  lastMessageAt: string | null;
  unreadCount: number;
  totalCount: number;
}

export interface ChatMessageRow {
  id: string;
  workspaceId: string;
  workerRecordId: string;
  senderRole: ChatSenderRole;
  senderName: string;
  msgType: ChatMsgType;
  text: string;
  attachmentId: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  durationSec: number | null;
  readByOwner: boolean;
  readByWorker: boolean;
  replyToId: string | null;
  replyPreview: string | null;
  createdAt: string;
}

const mapMsgRow = (r: typeof chatMessages.$inferSelect): ChatMessageRow => ({
  id: r.id,
  workspaceId: r.workspaceId,
  workerRecordId: r.workerRecordId,
  senderRole: r.senderRole === 'owner' ? 'owner' : 'worker',
  senderName: r.senderName,
  msgType: (['text', 'voice', 'image', 'video', 'file'].includes(r.msgType)
    ? r.msgType
    : 'text') as ChatMsgType,
  text: r.text,
  attachmentId: r.attachmentId,
  attachmentName: r.attachmentName,
  attachmentMime: r.attachmentMime,
  attachmentSize: r.attachmentSize,
  durationSec: r.durationSec,
  readByOwner: r.readByOwner,
  readByWorker: r.readByWorker,
  replyToId: r.replyToId,
  replyPreview: r.replyPreview,
  createdAt: r.createdAt.toISOString(),
});

const previewForMessage = (msg: typeof chatMessages.$inferSelect): string => {
  if (msg.text && msg.text.trim()) return msg.text.trim().slice(0, 90);
  if (msg.msgType === 'voice') return '🎤 Ovozli xabar';
  if (msg.msgType === 'image') return '📷 Rasm';
  if (msg.msgType === 'video') return '🎬 Video';
  if (msg.msgType === 'file') return `📎 ${msg.attachmentName || 'Fayl'}`;
  return '';
};

export async function listChatThreads(
  workspaceId: string,
  viewerRole: ChatSenderRole,
  onlyWorkerRecordId?: string,
): Promise<{ threads: ChatThreadSummary[]; totalUnread: number }> {
  const [workerSnaps, msgs] = await Promise.all([
    db
      .select({
        recordId: workspaceSnapshots.recordId,
        kind: workspaceSnapshots.kind,
        payload: workspaceSnapshots.payload,
      })
      .from(workspaceSnapshots)
      .where(
        onlyWorkerRecordId
          ? and(
              eq(workspaceSnapshots.workspaceId, workspaceId),
              eq(workspaceSnapshots.recordId, onlyWorkerRecordId),
            )
          : and(
              eq(workspaceSnapshots.workspaceId, workspaceId),
              eq(workspaceSnapshots.kind, 'x'),
            ),
      ),
    db
      .select()
      .from(chatMessages)
      .where(
        onlyWorkerRecordId
          ? and(
              eq(chatMessages.workspaceId, workspaceId),
              eq(chatMessages.workerRecordId, onlyWorkerRecordId),
            )
          : eq(chatMessages.workspaceId, workspaceId),
      )
      .orderBy(desc(chatMessages.createdAt)),
  ]);

  const map = new Map<string, ChatThreadSummary>();
  for (const w of workerSnaps) {
    const p = (w.payload || {}) as Record<string, unknown>;
    if (w.kind !== 'x' && p.k !== 'x') continue;
    map.set(w.recordId, {
      workerRecordId: w.recordId,
      workerName: String(p.n || 'Xodim'),
      lastMessageText: '',
      lastMessageType: null,
      lastMessageSenderRole: null,
      lastMessageAt: null,
      unreadCount: 0,
      totalCount: 0,
    });
  }

  let totalUnread = 0;
  for (const m of msgs) {
    let entry = map.get(m.workerRecordId);
    if (!entry) {
      entry = {
        workerRecordId: m.workerRecordId,
        workerName: m.senderRole === 'worker' ? m.senderName || 'Xodim' : 'Xodim',
        lastMessageText: '',
        lastMessageType: null,
        lastMessageSenderRole: null,
        lastMessageAt: null,
        unreadCount: 0,
        totalCount: 0,
      };
      map.set(m.workerRecordId, entry);
    }
    entry.totalCount += 1;
    if (!entry.lastMessageAt) {
      entry.lastMessageAt = m.createdAt.toISOString();
      entry.lastMessageText = previewForMessage(m);
      entry.lastMessageType = (['text', 'voice', 'image', 'video', 'file'].includes(m.msgType)
        ? m.msgType
        : 'text') as ChatMsgType;
      entry.lastMessageSenderRole = m.senderRole === 'owner' ? 'owner' : 'worker';
    }
    const isUnreadForViewer =
      viewerRole === 'owner'
        ? m.senderRole === 'worker' && !m.readByOwner
        : m.senderRole === 'owner' && !m.readByWorker;
    if (isUnreadForViewer) {
      entry.unreadCount += 1;
      totalUnread += 1;
    }
  }

  const threads = Array.from(map.values()).sort((a, b) => {
    if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
    if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
    if (a.lastMessageAt && b.lastMessageAt) {
      return b.lastMessageAt.localeCompare(a.lastMessageAt);
    }
    if (a.lastMessageAt) return -1;
    if (b.lastMessageAt) return 1;
    return a.workerName.localeCompare(b.workerName);
  });

  return { threads, totalUnread };
}

export async function listChatMessages(
  workspaceId: string,
  workerRecordId: string,
  limitCount = 200,
): Promise<ChatMessageRow[]> {
  const safeLimit = Math.max(1, Math.min(300, limitCount));
  const rows = await db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.workspaceId, workspaceId),
        eq(chatMessages.workerRecordId, workerRecordId),
      ),
    )
    .orderBy(asc(chatMessages.createdAt))
    .limit(safeLimit);

  return rows.map(mapMsgRow);
}

export async function insertChatMessage(input: {
  workspaceId: string;
  workerRecordId: string;
  senderRole: ChatSenderRole;
  senderName: string;
  msgType: ChatMsgType;
  text: string;
  durationSec?: number | null;
  replyToId?: string | null;
  replyPreview?: string | null;
  attachment?: {
    mimeType: string;
    fileName: string;
    size: number;
    dataBase64: string;
  } | null;
}): Promise<ChatMessageRow> {
  const msgId = `m_${crypto.randomUUID().replace(/-/g, '')}`;
  let attachmentId: string | null = null;
  let attachmentName: string | null = null;
  let attachmentMime: string | null = null;
  let attachmentSize: number | null = null;

  if (input.attachment) {
    attachmentId = `a_${crypto.randomUUID().replace(/-/g, '')}`;
    attachmentName = input.attachment.fileName;
    attachmentMime = input.attachment.mimeType;
    attachmentSize = input.attachment.size;
    await db.insert(chatAttachments).values({
      id: attachmentId,
      workspaceId: input.workspaceId,
      workerRecordId: input.workerRecordId,
      mimeType: attachmentMime,
      fileName: attachmentName,
      size: attachmentSize,
      dataBase64: input.attachment.dataBase64,
    });
  }

  const [created] = await db
    .insert(chatMessages)
    .values({
      id: msgId,
      workspaceId: input.workspaceId,
      workerRecordId: input.workerRecordId,
      senderRole: input.senderRole,
      senderName: input.senderName.slice(0, 120),
      msgType: input.msgType,
      text: input.text.slice(0, 4000),
      attachmentId,
      attachmentName,
      attachmentMime,
      attachmentSize,
      durationSec: input.durationSec ?? null,
      readByOwner: input.senderRole === 'owner',
      readByWorker: input.senderRole === 'worker',
      replyToId: input.replyToId ? input.replyToId.slice(0, 80) : null,
      replyPreview: input.replyPreview ? input.replyPreview.slice(0, 140) : null,
    })
    .returning();

  return mapMsgRow(created);
}

export async function markChatThreadRead(
  workspaceId: string,
  workerRecordId: string,
  viewerRole: ChatSenderRole,
): Promise<void> {
  if (viewerRole === 'owner') {
    await db
      .update(chatMessages)
      .set({ readByOwner: true })
      .where(
        and(
          eq(chatMessages.workspaceId, workspaceId),
          eq(chatMessages.workerRecordId, workerRecordId),
          eq(chatMessages.senderRole, 'worker'),
          eq(chatMessages.readByOwner, false),
        ),
      );
  } else {
    await db
      .update(chatMessages)
      .set({ readByWorker: true })
      .where(
        and(
          eq(chatMessages.workspaceId, workspaceId),
          eq(chatMessages.workerRecordId, workerRecordId),
          eq(chatMessages.senderRole, 'owner'),
          eq(chatMessages.readByWorker, false),
        ),
      );
  }
}

export async function getChatMessageById(messageId: string) {
  const [row] = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.id, messageId))
    .limit(1);
  return row ?? null;
}

export async function deleteChatMessage(messageId: string, workspaceId: string) {
  const [existing] = await db
    .select()
    .from(chatMessages)
    .where(and(eq(chatMessages.id, messageId), eq(chatMessages.workspaceId, workspaceId)))
    .limit(1);
  if (!existing) return null;

  await db
    .delete(chatMessages)
    .where(and(eq(chatMessages.id, messageId), eq(chatMessages.workspaceId, workspaceId)));

  if (existing.attachmentId) {
    await db
      .delete(chatAttachments)
      .where(
        and(
          eq(chatAttachments.id, existing.attachmentId),
          eq(chatAttachments.workspaceId, workspaceId),
        ),
      );
  }
  return existing;
}

export async function getChatAttachment(attachmentId: string, workspaceId: string) {
  const [row] = await db
    .select()
    .from(chatAttachments)
    .where(
      and(
        eq(chatAttachments.id, attachmentId),
        eq(chatAttachments.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  return row ?? null;
}
