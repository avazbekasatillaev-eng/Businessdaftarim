import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCheck,
  Download,
  FileText,
  Film,
  Mic,
  Paperclip,
  Reply,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { avatarHue } from '../lib/daftarEngine';
import {
  deleteChatMessageApi,
  fetchChatAttachmentObjectUrl,
  fetchChatMessages,
  fetchChatThreads,
  markChatReadApi,
  sendChatMessage,
  type ChatAuthContext,
  type ChatMessageRow,
  type ChatMsgType,
  type ChatThreadSummary,
} from '../lib/chatClient';
import type { DaftarRecord } from '../lib/types';

interface ChatViewProps {
  workspaceId: string;
  businessName: string;
  isOwner: boolean;
  workerToken?: string | null;
  workers: DaftarRecord[];
  initialWorkerId?: string | null;
  onBack: () => void;
  onUnreadChange?: (count: number) => void;
  onNotify: (msg: string) => void;
}

const MAX_CLIENT_BYTES = 8 * 1024 * 1024;

function formatTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mo} ${hh}:${mm}`;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSec(sec: number | null | undefined): string {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi'));
    reader.readAsDataURL(blob);
  });
}

function AttachmentMedia({
  ctx,
  msg,
  onOpenImage,
}: {
  ctx: ChatAuthContext;
  msg: ChatMessageRow;
  onOpenImage: (url: string, name: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!msg.attachmentId) return;
    let active = true;
    void fetchChatAttachmentObjectUrl(ctx, msg.attachmentId).then((res) => {
      if (!active) return;
      if (res) setUrl(res);
      else setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [ctx.workspaceId, ctx.workerToken, msg.attachmentId]);

  if (!msg.attachmentId) return null;
  if (failed) {
    return (
      <div className="text-[11.5px] opacity-75 italic py-1">
        Faylni yuklab bo‘lmadi
      </div>
    );
  }
  if (!url) {
    return (
      <div className="text-[11.5px] opacity-70 py-2 px-3 rounded-lg bg-black/15">
        Yuklanmoqda...
      </div>
    );
  }

  if (msg.msgType === 'image') {
    return (
      <button
        type="button"
        className="bare block overflow-hidden rounded-xl max-w-[240px] cursor-pointer"
        onClick={() => onOpenImage(url, msg.attachmentName || 'rasm')}
      >
        <img
          src={url}
          alt={msg.attachmentName || 'rasm'}
          className="w-full max-h-[260px] object-cover block"
        />
      </button>
    );
  }

  if (msg.msgType === 'video') {
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className="w-full max-w-[260px] max-h-[260px] rounded-xl bg-black block"
      />
    );
  }

  if (msg.msgType === 'voice') {
    return (
      <div className="flex flex-col gap-1 min-w-[210px] max-w-[260px]">
        <audio src={url} controls preload="metadata" className="w-full h-9" />
        <span className="text-[10.5px] opacity-75">
          🎤 Ovozli xabar {msg.durationSec ? `· ${formatSec(msg.durationSec)}` : ''}
        </span>
      </div>
    );
  }

  return (
    <a
      href={url}
      download={msg.attachmentName || 'file'}
      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/20 hover:bg-black/30 transition no-underline text-inherit max-w-[250px]"
    >
      <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
        <FileText className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold truncate">{msg.attachmentName || 'Fayl'}</div>
        <div className="text-[10.5px] opacity-75">{formatBytes(msg.attachmentSize)}</div>
      </div>
      <Download className="w-4 h-4 shrink-0 opacity-80" />
    </a>
  );
}

export function ChatView({
  workspaceId,
  businessName,
  isOwner,
  workerToken,
  workers,
  initialWorkerId,
  onBack,
  onUnreadChange,
  onNotify,
}: ChatViewProps) {
  const ctx = useMemo<ChatAuthContext>(
    () => ({ workspaceId, workerToken: isOwner ? null : workerToken }),
    [workspaceId, workerToken, isOwner],
  );

  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(
    isOwner ? initialWorkerId || null : initialWorkerId || null,
  );
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessageRow | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<BlobPart[]>([]);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recCancelRef = useRef(false);
  const recStartRef = useRef(0);

  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    const res = await fetchChatThreads(ctx);
    setThreads(res.threads);
    onUnreadChange?.(res.totalUnread);
  }, [ctx, onUnreadChange]);

  useEffect(() => {
    void loadThreads();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void loadThreads();
    }, 6000);
    return () => clearInterval(t);
  }, [loadThreads]);

  const loadMessages = useCallback(
    async (wid: string, silent = false) => {
      if (!silent) setLoadingMsgs(true);
      try {
        const list = await fetchChatMessages(ctx, wid);
        setMessages(list);
        await markChatReadApi(ctx, wid);
        void loadThreads();
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [ctx, loadThreads],
  );

  useEffect(() => {
    if (!selectedWorkerId) return;
    void loadMessages(selectedWorkerId);
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadMessages(selectedWorkerId, true);
      }
    }, 4000);
    return () => clearInterval(t);
  }, [selectedWorkerId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedWorkerId]);

  // Clean up recorder on unmount
  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        recCancelRef.current = true;
        mediaRecRef.current.stop();
      }
    };
  }, []);

  const mergedThreads = useMemo(() => {
    const byId = new Map<string, ChatThreadSummary>();
    for (const w of workers) {
      byId.set(w.id, {
        workerRecordId: w.id,
        workerName: w.n || 'Xodim',
        lastMessageText: '',
        lastMessageType: null,
        lastMessageSenderRole: null,
        lastMessageAt: null,
        unreadCount: 0,
        totalCount: 0,
      });
    }
    for (const t of threads) {
      byId.set(t.workerRecordId, {
        ...t,
        workerName: byId.get(t.workerRecordId)?.workerName || t.workerName || 'Xodim',
      });
    }
    const q = search.trim().toLowerCase();
    return Array.from(byId.values())
      .filter((t) => !q || t.workerName.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
        if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
        if (a.lastMessageAt && b.lastMessageAt) return b.lastMessageAt.localeCompare(a.lastMessageAt);
        if (a.lastMessageAt) return -1;
        if (b.lastMessageAt) return 1;
        return a.workerName.localeCompare(b.workerName);
      });
  }, [workers, threads, search]);

  const activeWorkerName = useMemo(() => {
    if (!selectedWorkerId) return '';
    return (
      workers.find((w) => w.id === selectedWorkerId)?.n ||
      threads.find((t) => t.workerRecordId === selectedWorkerId)?.workerName ||
      'Xodim'
    );
  }, [selectedWorkerId, workers, threads]);

  const handleSendText = async () => {
    const clean = draft.trim();
    if (!clean || !selectedWorkerId || sending) return;
    setSending(true);
    try {
      const msg = await sendChatMessage(ctx, selectedWorkerId, {
        msgType: 'text',
        text: clean,
        replyToId: replyTo?.id,
        replyPreview: replyTo
          ? replyTo.text || (replyTo.msgType === 'voice' ? '🎤 Ovozli xabar' : replyTo.attachmentName || replyTo.msgType)
          : undefined,
      });
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      setReplyTo(null);
      void loadThreads();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xabar yuborilmadi');
    } finally {
      setSending(false);
    }
  };

  const handlePickFile = async (e: ChangeEvent<HTMLInputElement>, msgType: ChatMsgType) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachOpen(false);
    if (!file || !selectedWorkerId) return;
    if (file.size > MAX_CLIENT_BYTES) {
      onNotify('Fayl hajmi 8 MB dan oshmasligi kerak.');
      return;
    }
    setSending(true);
    try {
      const base64 = await blobToBase64(file);
      const mime = file.type || (msgType === 'image' ? 'image/jpeg' : msgType === 'video' ? 'video/mp4' : 'application/octet-stream');
      const msg = await sendChatMessage(ctx, selectedWorkerId, {
        msgType,
        text: draft.trim(),
        replyToId: replyTo?.id,
        replyPreview: replyTo?.text || replyTo?.attachmentName || undefined,
        attachment: {
          mimeType: mime,
          fileName: file.name || 'file',
          dataBase64: base64,
        },
      });
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      setReplyTo(null);
      void loadThreads();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fayl yuborilmadi');
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    if (recording || !selectedWorkerId) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify('Bu qurilmada ovoz yozish qo‘llab-quvvatlanmaydi.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      recChunksRef.current = [];
      recCancelRef.current = false;
      recStartRef.current = Date.now();
      setRecSeconds(0);
      setRecording(true);

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (recTimerRef.current) clearInterval(recTimerRef.current);
        setRecording(false);
        const dur = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        if (recCancelRef.current || recChunksRef.current.length === 0) {
          recChunksRef.current = [];
          return;
        }
        const rawMime = (rec.mimeType || chosenMime || 'audio/webm').split(';')[0];
        const blob = new Blob(recChunksRef.current, { type: rawMime });
        if (blob.size > MAX_CLIENT_BYTES) {
          onNotify('Ovozli xabar juda katta (maks 8 MB).');
          return;
        }
        setSending(true);
        try {
          const base64 = await blobToBase64(blob);
          const ext = rawMime.includes('mp4') ? 'm4a' : rawMime.includes('ogg') ? 'ogg' : 'webm';
          const msg = await sendChatMessage(ctx, selectedWorkerId, {
            msgType: 'voice',
            text: '',
            durationSec: dur,
            replyToId: replyTo?.id,
            replyPreview: replyTo?.text || replyTo?.attachmentName || undefined,
            attachment: {
              mimeType: rawMime,
              fileName: `voice_${Date.now()}.${ext}`,
              dataBase64: base64,
            },
          });
          setMessages((prev) => [...prev, msg]);
          setReplyTo(null);
          void loadThreads();
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Ovozli xabar yuborilmadi');
        } finally {
          setSending(false);
        }
      };

      mediaRecRef.current = rec;
      rec.start();
      recTimerRef.current = setInterval(() => {
        setRecSeconds(Math.floor((Date.now() - recStartRef.current) / 1000));
      }, 250);
    } catch {
      onNotify('Mikrofonga ruxsat berilmadi.');
    }
  };

  const stopVoiceRecording = (cancel: boolean) => {
    recCancelRef.current = cancel;
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      mediaRecRef.current.stop();
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (confirmDelId !== msgId) {
      setConfirmDelId(msgId);
      setTimeout(() => setConfirmDelId((cur) => (cur === msgId ? null : cur)), 3500);
      return;
    }
    try {
      await deleteChatMessageApi(ctx, msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setConfirmDelId(null);
      void loadThreads();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'O‘chirib bo‘lmadi');
    }
  };

  // ---- OWNER: THREAD LIST VIEW ----
  if (isOwner && !selectedWorkerId) {
    return (
      <div className="space-y-2.5">
        <div className="top">
          <button type="button" onClick={onBack}>← Orqaga</button>
          <h1>Xodimlardan xabar</h1>
          <span className="w-[38px]" />
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--mute)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Xodim qidirish..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: 34, marginBottom: 0 }}
          />
        </div>

        {mergedThreads.length === 0 ? (
          <div className="card2 text-center py-8">
            <b className="block mb-1">Xodimlar topilmadi</b>
            <small>Avval Baza → Xodimlar bo‘limida xodim qo‘shing.</small>
          </div>
        ) : (
          <div className="space-y-1.5">
            {mergedThreads.map((t) => {
              const hue = avatarHue(t.workerName || 'X');
              return (
                <button
                  key={t.workerRecordId}
                  type="button"
                  className="item w-full text-left"
                  style={
                    t.unreadCount > 0
                      ? {
                          borderColor: 'rgba(106, 53, 232, 0.7)',
                          background: 'rgba(106, 53, 232, 0.08)',
                        }
                      : undefined
                  }
                  onClick={() => setSelectedWorkerId(t.workerRecordId)}
                >
                  <i style={{ background: `hsl(${hue} 55% 42%)` }}>
                    {(t.workerName || 'X')[0]?.toUpperCase()}
                  </i>
                  <span className="who min-w-0">
                    <b className="truncate">{t.workerName}</b>
                    <small className="truncate">
                      {t.lastMessageAt
                        ? `${t.lastMessageSenderRole === 'owner' ? 'Siz: ' : ''}${t.lastMessageText}`
                        : 'Hali xabar yo‘q — yozishni boshlang'}
                    </small>
                  </span>
                  <span className="r flex flex-col items-end gap-1 shrink-0">
                    {t.lastMessageAt && (
                      <small className="text-[10.5px]">{formatTime(t.lastMessageAt)}</small>
                    )}
                    {t.unreadCount > 0 && (
                      <span className="inline-flex items-center justify-center rounded-full bg-[var(--main)] text-white font-bold text-[11px] min-w-[20px] h-[20px] px-1.5">
                        {t.unreadCount}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---- TELEGRAM-STYLE CONVERSATION VIEW ----
  const headerTitle = isOwner ? activeWorkerName : `Rahbar · ${businessName || 'Daftarim'}`;
  const headerHue = avatarHue(headerTitle);

  return (
    <div className="flex flex-col" style={{ height: 'calc(100dvh - 155px)', minHeight: 420 }}>
      {/* Chat Header */}
      <div
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-2xl mb-2 shrink-0"
        style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
      >
        <button
          type="button"
          className="bare px-2 py-1 text-[15px] font-bold text-[var(--ink)]"
          onClick={() => {
            if (isOwner && !initialWorkerId) {
              setSelectedWorkerId(null);
            } else {
              onBack();
            }
          }}
        >
          ←
        </button>
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-white shrink-0 text-[14px]"
          style={{ background: `hsl(${headerHue} 55% 42%)` }}
        >
          {(headerTitle || 'X')[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <b className="block text-[14px] leading-tight truncate">{headerTitle}</b>
          <small className="text-[11px] text-[var(--mute)]">
            {isOwner ? 'Xodim bilan yozishma' : 'Rahbar bilan to‘g‘ridan-to‘g‘ri chat'}
          </small>
        </div>
      </div>

      {/* Messages area */}
      <div
        className="flex-1 overflow-y-auto px-2 py-2.5 space-y-2 rounded-2xl"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(106,53,232,0.08), transparent 45%), var(--bg)',
          border: '1px solid var(--line)',
        }}
      >
        {loadingMsgs && messages.length === 0 ? (
          <div className="text-center py-10 text-[13px] text-[var(--mute)]">
            Xabarlar yuklanmoqda...
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-10 px-4">
            <div className="text-[28px] mb-1">💬</div>
            <b className="block text-[14px]">Xabarlar yo‘q</b>
            <small>Matn, ovozli xabar, rasm, video yoki fayl yuborishingiz mumkin.</small>
          </div>
        ) : (
          messages.map((m) => {
            const mine = isOwner ? m.senderRole === 'owner' : m.senderRole === 'worker';
            const readByPeer = isOwner ? m.readByWorker : m.readByOwner;
            const canDelete = isOwner || mine;
            return (
              <div
                key={m.id}
                className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`relative rounded-2xl px-3 py-2 max-w-[84%] shadow-sm ${
                    mine ? 'text-white rounded-br-md' : 'text-[var(--ink)] rounded-bl-md'
                  }`}
                  style={
                    mine
                      ? { background: 'linear-gradient(135deg, #6a35e8, #2f6fe0)' }
                      : { background: 'var(--card)', border: '1px solid var(--line)' }
                  }
                >
                  {m.replyPreview && (
                    <div
                      className="text-[11px] px-2 py-1 mb-1.5 rounded-lg truncate"
                      style={{
                        background: mine ? 'rgba(255,255,255,0.16)' : 'rgba(106,53,232,0.12)',
                        borderLeft: `2px solid ${mine ? '#fff' : 'var(--main)'}`,
                      }}
                    >
                      {m.replyPreview}
                    </div>
                  )}

                  {m.attachmentId && (
                    <div className={m.text ? 'mb-1.5' : ''}>
                      <AttachmentMedia
                        ctx={ctx}
                        msg={m}
                        onOpenImage={(url, name) => setLightbox({ url, name })}
                      />
                    </div>
                  )}

                  {m.text && (
                    <div className="text-[13.5px] leading-snug whitespace-pre-wrap break-words">
                      {m.text}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] opacity-80">
                    <button
                      type="button"
                      className="bare text-inherit opacity-75 hover:opacity-100 p-0.5"
                      title="Javob berish"
                      onClick={() => setReplyTo(m)}
                    >
                      <Reply className="w-3 h-3" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        className="bare text-inherit opacity-75 hover:opacity-100 p-0.5"
                        title={confirmDelId === m.id ? 'Yana bosing' : 'O‘chirish'}
                        onClick={() => void handleDeleteMessage(m.id)}
                      >
                        {confirmDelId === m.id ? (
                          <span className="font-bold text-[9.5px]">Ha?</span>
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    <span>{formatTime(m.createdAt)}</span>
                    {mine &&
                      (readByPeer ? (
                        <CheckCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5 opacity-75" />
                      ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply preview bar */}
      {replyTo && (
        <div
          className="mt-1.5 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[12px] shrink-0"
          style={{ background: 'var(--card)', border: '1px solid var(--main)' }}
        >
          <span className="truncate">
            <b className="v">Javob:</b>{' '}
            {replyTo.text || (replyTo.msgType === 'voice' ? '🎤 Ovozli xabar' : replyTo.attachmentName || replyTo.msgType)}
          </span>
          <button type="button" className="bare p-0.5" onClick={() => setReplyTo(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Attachment menu popover */}
      {attachOpen && (
        <div
          className="mt-1.5 p-2 rounded-2xl grid grid-cols-3 gap-1.5 shrink-0"
          style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
        >
          <button
            type="button"
            className="flex flex-col items-center gap-1 py-2 rounded-xl text-[12px] font-semibold"
            onClick={() => imgInputRef.current?.click()}
          >
            <Camera className="w-5 h-5 text-[#10b981]" />
            Rasm
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-1 py-2 rounded-xl text-[12px] font-semibold"
            onClick={() => vidInputRef.current?.click()}
          >
            <Film className="w-5 h-5 text-[#f59e0b]" />
            Video
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-1 py-2 rounded-xl text-[12px] font-semibold"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileText className="w-5 h-5 text-[#6a35e8]" />
            Fayl
          </button>
        </div>
      )}

      {/* Hidden file pickers */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={(e) => void handlePickFile(e, 'image')}
      />
      <input
        ref={vidInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        hidden
        onChange={(e) => void handlePickFile(e, 'video')}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
        hidden
        onChange={(e) => void handlePickFile(e, 'file')}
      />

      {/* Composer bar */}
      <div
        className="mt-2 px-2 py-1.5 rounded-2xl flex items-center gap-1.5 shrink-0"
        style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
      >
        {recording ? (
          <>
            <button
              type="button"
              className="bare px-2.5 py-2 rounded-xl text-[#f43f5e] font-semibold text-[13px]"
              onClick={() => stopVoiceRecording(true)}
            >
              Bekor
            </button>
            <div className="flex-1 flex items-center justify-center gap-2 text-[13.5px] font-mono font-bold text-[#f43f5e]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e] animate-pulse" />
              {formatSec(recSeconds)}
            </div>
            <button
              type="button"
              className="p rounded-xl flex items-center gap-1 px-3"
              style={{ minHeight: 38, flex: 'none' }}
              onClick={() => stopVoiceRecording(false)}
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Yuborish
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="bare p-2 rounded-xl text-[var(--mute)] hover:text-[var(--ink)] shrink-0"
              aria-label="Fayl biriktirish"
              disabled={sending}
              onClick={() => setAttachOpen((v) => !v)}
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <input
              type="text"
              placeholder={sending ? 'Yuborilmoqda...' : 'Xabar yozing...'}
              value={draft}
              disabled={sending}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendText();
                }
              }}
              style={{
                marginBottom: 0,
                border: 'none',
                background: 'transparent',
                minHeight: 38,
                padding: '6px 4px',
              }}
            />
            {draft.trim() ? (
              <button
                type="button"
                className="p rounded-xl shrink-0 flex items-center justify-center"
                style={{ width: 40, height: 38, minHeight: 38, padding: 0, flex: 'none' }}
                disabled={sending}
                aria-label="Yuborish"
                onClick={() => void handleSendText()}
              >
                <Send className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                className="p rounded-xl shrink-0 flex items-center justify-center"
                style={{ width: 40, height: 38, minHeight: 38, padding: 0, flex: 'none' }}
                disabled={sending}
                aria-label="Ovozli xabar yozish"
                onClick={() => void startVoiceRecording()}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Image lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-3"
          onClick={() => setLightbox(null)}
        >
          <div className="w-full max-w-[600px] flex justify-between items-center mb-2 text-white">
            <span className="text-[13px] truncate">{lightbox.name}</span>
            <div className="flex items-center gap-3">
              <a
                href={lightbox.url}
                download={lightbox.name}
                className="text-white text-[13px] flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Download className="w-4 h-4" /> Yuklab olish
              </a>
              <button type="button" className="bare text-white" onClick={() => setLightbox(null)}>
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>
          <img
            src={lightbox.url}
            alt={lightbox.name}
            className="max-w-full max-h-[82dvh] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
