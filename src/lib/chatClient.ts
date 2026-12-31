import { auth } from './firebase';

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

export interface ChatAuthContext {
  workspaceId: string;
  workerToken?: string | null;
}

export type AgentKind = 'ops' | 'stats' | 'tasks';

export interface PendingFinanceAction {
  id: string;
  type: 'cash_in' | 'cash_out' | 'order';
  summary: string;
  amount: number;
  currency: 'UZS' | 'USD';
  category: string;
  note: string;
  date: string;
  customer?: string;
  itemName?: string;
  qty?: number;
  unitPrice?: number;
  when?: string;
}

export interface StatHighlight {
  label: string;
  value: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface PendingTaskAction {
  id: string;
  title: string;
  workerName: string;
  due: string;
}

export interface PresentationSlide {
  heading: string;
  bullets: string[];
  metricLabel: string;
  metricValue: string;
  accent: string;
  narration: string;
}

export interface PresentationDeck {
  title: string;
  subtitle: string;
  slides: PresentationSlide[];
}

export interface AgentRunResult {
  reply: string;
  transcript: string;
  pendingActions: PendingFinanceAction[];
  highlights: StatHighlight[];
  pendingTasks: PendingTaskAction[];
  presentation: PresentationDeck | null;
}

async function buildChatHeaders(ctx: ChatAuthContext, extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Daftarim',
    ...(extra || {}),
  };
  if (ctx.workerToken) {
    headers.Authorization = `Bearer ${ctx.workerToken}`;
  } else {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

const wsQuery = (ctx: ChatAuthContext) =>
  ctx.workerToken ? '' : `?workspaceId=${encodeURIComponent(ctx.workspaceId)}`;

export async function fetchChatThreads(
  ctx: ChatAuthContext,
): Promise<{ threads: ChatThreadSummary[]; totalUnread: number }> {
  try {
    const headers = await buildChatHeaders(ctx);
    const res = await fetch(`/api/chat/threads${wsQuery(ctx)}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (!res.ok) return { threads: [], totalUnread: 0 };
    const data = (await res.json()) as { threads?: ChatThreadSummary[]; totalUnread?: number };
    return {
      threads: Array.isArray(data.threads) ? data.threads : [],
      totalUnread: typeof data.totalUnread === 'number' ? data.totalUnread : 0,
    };
  } catch {
    return { threads: [], totalUnread: 0 };
  }
}

export async function fetchChatMessages(
  ctx: ChatAuthContext,
  workerRecordId: string,
): Promise<ChatMessageRow[]> {
  const headers = await buildChatHeaders(ctx);
  const res = await fetch(
    `/api/chat/messages/${encodeURIComponent(workerRecordId)}${wsQuery(ctx)}`,
    {
      method: 'GET',
      credentials: 'include',
      headers,
    },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { messages?: ChatMessageRow[] };
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function sendChatMessage(
  ctx: ChatAuthContext,
  workerRecordId: string,
  payload: {
    msgType: ChatMsgType;
    text: string;
    durationSec?: number;
    replyToId?: string;
    replyPreview?: string;
    attachment?: {
      mimeType: string;
      fileName: string;
      dataBase64: string;
    };
  },
): Promise<ChatMessageRow> {
  const headers = await buildChatHeaders(ctx, { 'Content-Type': 'application/json' });
  const res = await fetch(
    `/api/chat/messages/${encodeURIComponent(workerRecordId)}${wsQuery(ctx)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ ...payload, workspaceId: ctx.workspaceId }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as { message?: ChatMessageRow; error?: string };
  if (!res.ok || !data.message) {
    throw new Error(data.error || 'Xabar yuborilmadi');
  }
  return data.message;
}

export async function deleteChatMessageApi(
  ctx: ChatAuthContext,
  messageId: string,
): Promise<void> {
  const headers = await buildChatHeaders(ctx);
  const res = await fetch(
    `/api/chat/messages/${encodeURIComponent(messageId)}${wsQuery(ctx)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers,
    },
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Xabar o‘chirilmadi');
  }
}

export async function markChatReadApi(
  ctx: ChatAuthContext,
  workerRecordId: string,
): Promise<void> {
  try {
    const headers = await buildChatHeaders(ctx, { 'Content-Type': 'application/json' });
    await fetch(
      `/api/chat/read/${encodeURIComponent(workerRecordId)}${wsQuery(ctx)}`,
      {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ workspaceId: ctx.workspaceId }),
      },
    );
  } catch {
    // ignore
  }
}

const attachmentBlobCache = new Map<string, string>();

export async function fetchChatAttachmentObjectUrl(
  ctx: ChatAuthContext,
  attachmentId: string,
): Promise<string | null> {
  const key = `${ctx.workspaceId}:${attachmentId}`;
  const cached = attachmentBlobCache.get(key);
  if (cached) return cached;
  try {
    const headers = await buildChatHeaders(ctx);
    const res = await fetch(
      `/api/chat/attachment/${encodeURIComponent(attachmentId)}${wsQuery(ctx)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers,
      },
    );
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    attachmentBlobCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export async function callAgentApi(payload: {
  workspaceId: string;
  agent: AgentKind;
  message: string;
  audioBase64?: string;
  audioMime?: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  contextSnapshot: Record<string, unknown>;
}): Promise<AgentRunResult> {
  const user = auth.currentUser;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'Daftarim',
  };
  if (user) {
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }
  const res = await fetch('/api/agents/chat', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AgentRunResult> & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Agent javob bera olmadi');
  }
  return {
    reply: data.reply || '',
    transcript: data.transcript || '',
    pendingActions: Array.isArray(data.pendingActions) ? data.pendingActions : [],
    highlights: Array.isArray(data.highlights) ? data.highlights : [],
    pendingTasks: Array.isArray(data.pendingTasks) ? data.pendingTasks : [],
    presentation: data.presentation || null,
  };
}
