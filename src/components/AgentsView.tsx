import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  ListTodo,
  Mic,
  Pause,
  Play,
  Send,
  Sparkles,
  Square,
  Volume2,
  Wallet,
} from 'lucide-react';
import {
  akTotal,
  allSales,
  bal,
  cu,
  dmy,
  fmt,
  getOps,
  getPeopleByKind,
  getProds,
  holat,
  kassaAll,
  ordersList,
  r2,
  stampRu,
  uid,
  workerAdvDue,
  workerDueFines,
  ymd,
  type RawOp,
} from '../lib/daftarEngine';
import {
  callAgentApi,
  type AgentKind,
  type PendingFinanceAction,
  type PendingTaskAction,
  type PresentationDeck,
  type StatHighlight,
} from '../lib/chatClient';
import type { DaftarRecord } from '../lib/types';

interface AgentsViewProps {
  workspaceId: string;
  workspaceName: string;
  records: DaftarRecord[];
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  transcript?: string;
  error?: boolean;
  pendingActions?: PendingFinanceAction[];
  highlights?: StatHighlight[];
  pendingTasks?: PendingTaskAction[];
  presentation?: PresentationDeck | null;
}

const AGENT_META: Record<
  AgentKind,
  { label: string; short: string; desc: string; examples: string[] }
> = {
  ops: {
    label: 'Kirim-chiqim va buyurtma',
    short: 'Kirim & Buyurtma',
    desc: 'Istalgan tilda gaplashing: kassa yozuvi yoki buyurtmani tayyorlab, saqlashdan oldin sizga tasdiqlatadi.',
    examples: [
      'Bugun 500 ming so‘m arenda chiqim yoz',
      'Azizga 20 ta ko‘ylak 150 mingdan buyurtma och',
      'Запиши приход 1.5 млн от клиента',
    ],
  },
  stats: {
    label: 'Statistika agenti',
    short: 'Statistika',
    desc: 'Savdo, qarz, ombor, tan narx, marja va xodimlar oyligini o‘qib aniq tahlil va maslahat beradi.',
    examples: [
      'Hozirgi moliyaviy holatimni tahlil qil',
      'Kimdan eng ko‘p qarz qolgan?',
      'Analyze my cashflow and give 3 tips',
    ],
  },
  tasks: {
    label: 'Topshiriq va taqdimot',
    short: 'Vazifa & Video',
    desc: 'Xodimlarga topshiriq yaratadi va biznesingiz asosida tayyor slayd/video taqdimot yasab beradi.',
    examples: [
      'Biznes natijalari haqida video taqdimot yasab ber',
      'Sanobarga ertagacha 30 ta dazmol vazifasini qo‘sh',
      'Создай презентацию отчета по продажам',
    ],
  },
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    reader.onerror = () => reject(new Error('Audioni o‘qib bo‘lmadi'));
    reader.readAsDataURL(blob);
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function drawSlideToCanvas(
  canvas: HTMLCanvasElement,
  deck: PresentationDeck,
  slideIdx: number,
  progressInSlide: number,
  workspaceName: string,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const slide = deck.slides[slideIdx];
  if (!slide) return;
  const accent = slide.accent || '#6a35e8';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f1024');
  bg.addColorStop(0.6, '#171936');
  bg.addColorStop(1, '#0b0c1b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Accent glow
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.18, 20, W * 0.85, H * 0.18, 460);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const fade = Math.min(1, progressInSlide * 4);
  ctx.save();
  ctx.globalAlpha = fade;

  // Brand + deck title header
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(workspaceName || 'Daftarim Business', 72, 68);
  ctx.fillStyle = accent;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${slideIdx + 1} / ${deck.slides.length}`, W - 72, 68);
  ctx.textAlign = 'left';

  // Slide heading
  const yShift = (1 - fade) * 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  const headLines = wrapCanvasText(ctx, slide.heading || deck.title, 740, 2);
  headLines.forEach((line, i) => {
    ctx.fillText(line, 72, 165 + yShift + i * 60);
  });

  // Accent bar
  const barY = 165 + headLines.length * 60 - 24;
  ctx.fillStyle = accent;
  ctx.fillRect(72, barY, 120, 6);

  // Bullets
  let by = barY + 64;
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const bullet of slide.bullets.slice(0, 4)) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(84, by - 9, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    const blines = wrapCanvasText(ctx, bullet, 650, 2);
    blines.forEach((ln, li) => {
      ctx.fillText(ln, 108, by + li * 36);
    });
    by += blines.length * 36 + 24;
  }

  // Right metric glass card
  if (slide.metricValue || slide.metricLabel) {
    const cx = W - 400;
    const cy = 210;
    const cw = 328;
    const ch = 220;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = `${accent}aa`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText((slide.metricLabel || 'Ko‘rsatkich').slice(0, 28), cx + 28, cy + 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px system-ui, -apple-system, sans-serif';
    const valLines = wrapCanvasText(ctx, slide.metricValue || '', cw - 56, 2);
    valLines.forEach((vl, vi) => {
      ctx.fillText(vl, cx + 28, cy + 132 + vi * 48);
    });
  }

  // Narration subtitle bar
  if (slide.narration) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.roundRect(72, H - 122, W - 144, 72, 16);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    const narLines = wrapCanvasText(ctx, slide.narration, W - 190, 2);
    narLines.forEach((nl, ni) => {
      ctx.fillText(nl, 96, H - 86 + ni * 28 - (narLines.length > 1 ? 6 : 0));
    });
  }

  ctx.restore();

  // Bottom progress bar
  const totalSlides = Math.max(1, deck.slides.length);
  const overall = (slideIdx + progressInSlide) / totalSlides;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, H - 8, W, 8);
  ctx.fillStyle = accent;
  ctx.fillRect(0, H - 8, W * overall, 8);
}

function PresentationPlayer({
  deck,
  workspaceName,
  onNotify,
}: {
  deck: PresentationDeck;
  workspaceName: string;
  onNotify: (msg: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const slide = deck.slides[idx] || deck.slides[0];

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setIdx((cur) => {
        if (cur + 1 >= deck.slides.length) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, 5200);
    return () => clearInterval(timer);
  }, [playing, deck.slides.length]);

  const speakSlide = () => {
    if (!slide?.narration || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('Ovozli o‘qish bu brauzerda mavjud emas.');
      return;
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(slide.narration);
    utt.rate = 0.96;
    window.speechSynthesis.speak(utt);
  };

  const exportVideo = async () => {
    if (exporting) return;
    if (typeof MediaRecorder === 'undefined') {
      onNotify('Video eksport bu qurilmada qo‘llab-quvvatlanmaydi.');
      return;
    }
    setExporting(true);
    setExportPct(0);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const stream = canvas.captureStream(30);
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 })
        : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mime || 'video/webm' }));
        };
      });

      recorder.start();
      const msPerSlide = 4200;
      const totalMs = deck.slides.length * msPerSlide;
      const startedAt = performance.now();

      await new Promise<void>((resolve) => {
        const step = () => {
          const elapsed = performance.now() - startedAt;
          const clamped = Math.min(elapsed, totalMs);
          const sIdx = Math.min(deck.slides.length - 1, Math.floor(clamped / msPerSlide));
          const inSlide = Math.min(1, (clamped - sIdx * msPerSlide) / msPerSlide);
          drawSlideToCanvas(canvas, deck, sIdx, inSlide, workspaceName);
          setExportPct(Math.round((clamped / totalMs) * 100));
          if (elapsed < totalMs) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(deck.title || 'daftarim-taqdimot').replace(/[^a-zA-Z0-9_-]+/g, '_')}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      onNotify('Video taqdimot yuklab olindi!');
    } catch {
      onNotify('Video yaratishda xatolik yuz berdi.');
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  if (!slide) return null;

  return (
    <div
      className="rounded-2xl overflow-hidden mt-2"
      style={{ border: `1.5px solid ${slide.accent || 'var(--main)'}`, background: '#111226' }}
    >
      <div className="p-3.5 text-white relative">
        <div className="flex items-center justify-between text-[10.5px] opacity-75 mb-1.5">
          <span className="font-semibold truncate pr-2">{deck.title}</span>
          <span className="shrink-0 font-mono">
            {idx + 1}/{deck.slides.length}
          </span>
        </div>

        <b className="block text-[16px] leading-snug mb-2">{slide.heading}</b>

        {(slide.metricValue || slide.metricLabel) && (
          <div
            className="rounded-xl px-3 py-2 mb-2.5 flex items-center justify-between gap-2"
            style={{ background: `${slide.accent || '#6a35e8'}28`, border: `1px solid ${slide.accent || '#6a35e8'}80` }}
          >
            <small className="text-white/80 text-[11px]">{slide.metricLabel}</small>
            <b className="text-[14.5px] text-white shrink-0">{slide.metricValue}</b>
          </div>
        )}

        <ul className="space-y-1 text-[12.5px] text-white/90 pl-4 list-disc">
          {slide.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>

        {slide.narration && (
          <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-white/75 italic flex items-start justify-between gap-2">
            <span>{slide.narration}</span>
            <button
              type="button"
              className="bare text-white/85 shrink-0 p-1"
              title="Ovozli o‘qish"
              onClick={speakSlide}
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="px-2.5 py-2 bg-black/35 flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="bare px-2 py-1 rounded-lg text-white bg-white/10"
            disabled={idx === 0}
            onClick={() => setIdx((n) => Math.max(0, n - 1))}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="bare px-2.5 py-1 rounded-lg text-white bg-white/15 flex items-center gap-1 text-[11.5px] font-semibold"
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'To‘xtatish' : 'Ko‘rish'}
          </button>
          <button
            type="button"
            className="bare px-2 py-1 rounded-lg text-white bg-white/10"
            disabled={idx >= deck.slides.length - 1}
            onClick={() => setIdx((n) => Math.min(deck.slides.length - 1, n + 1))}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          className="bare px-2.5 py-1.5 rounded-lg text-white font-semibold text-[11.5px] flex items-center gap-1"
          style={{ background: slide.accent || '#6a35e8' }}
          disabled={exporting}
          onClick={() => void exportVideo()}
        >
          {exporting ? (
            <>
              <Film className="w-3.5 h-3.5 animate-pulse" /> {exportPct}%
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" /> Video yuklab olish
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function AgentsView({
  workspaceId,
  workspaceName,
  records,
  onSaveRecord,
  onBack,
  onNotify,
}: AgentsViewProps) {
  const [agent, setAgent] = useState<AgentKind>('ops');
  const [threads, setThreads] = useState<Record<AgentKind, AgentMessage[]>>({
    ops: [],
    stats: [],
    tasks: [],
  });
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRef = useRef(false);
  const startRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const msgs = threads[agent];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, agent]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recRef.current && recRef.current.state !== 'inactive') {
        cancelRef.current = true;
        recRef.current.stop();
      }
    };
  }, []);

  // Build live compact business snapshot for grounded AI answers
  const contextSnapshot = useMemo(() => {
    const h = holat(records);
    const kOps = kassaAll(records).filter((o) => !o.x && cu(o) === 'UZS');
    const kIn = r2(kOps.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
    const kOut = r2(kOps.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const prods = getProds(records);
    const stockVal = Math.round(prods.reduce((s, o) => s + o.q * (o.c || 0), 0));
    const akVal = akTotal(records);
    const sales = allSales(records);
    const salesTotal = r2(sales.reduce((s, sl) => s + Number(sl.total || 0), 0));
    const orders = ordersList(records);
    const openOrders = orders.filter((o) => (o.st || 0) < 2);
    const clients = getPeopleByKind(records, 'm')
      .map((p) => ({ name: p.n, debtUzs: bal(p, 'UZS') }))
      .filter((c) => c.debtUzs !== 0)
      .sort((a, b) => Math.abs(b.debtUzs) - Math.abs(a.debtUzs))
      .slice(0, 8);
    const suppliers = getPeopleByKind(records, 't')
      .map((p) => ({ name: p.n, debtUzs: bal(p, 'UZS') }))
      .filter((c) => c.debtUzs !== 0)
      .sort((a, b) => Math.abs(b.debtUzs) - Math.abs(a.debtUzs))
      .slice(0, 8);
    const workers = getPeopleByKind(records, 'x').map((w) => ({
      name: w.n,
      salaryDue: bal(w, 'UZS'),
      advanceDue: workerAdvDue(w),
      finesDue: workerDueFines(w),
    }));
    const catTotals: Record<string, number> = {};
    kOps.filter((o) => Number(o.a ?? 0) < 0).forEach((o) => {
      const key = o.g || 'Boshqa';
      catTotals[key] = r2((catTotals[key] || 0) + Math.abs(Number(o.a ?? 0)));
    });
    return {
      businessName: workspaceName,
      currency: 'UZS',
      cashbox: { inflow: kIn, outflow: kOut, balance: r2(kIn - kOut) },
      debts: {
        customersOweUs: h.mj,
        weOweSuppliers: h.tm,
        personalBalance: h.hand,
        workerSalariesDue: h.xd,
        netWorth: h.own,
        totalAssets: h.have,
      },
      inventory: {
        productCount: prods.length,
        goodsValue: stockVal,
        accessoriesValue: akVal,
        totalWarehouse: stockVal + akVal,
        topProducts: prods.slice(0, 10).map((p) => ({ name: p.n, qty: p.q, cost: p.c, sell: p.s })),
      },
      sales: {
        receiptCount: sales.length,
        totalRevenue: salesTotal,
      },
      orders: {
        total: orders.length,
        openCount: openOrders.length,
        openRecent: openOrders.slice(0, 6).map((o) => ({ name: o.name, when: o.when, note: o.note })),
      },
      topExpenseCategories: Object.entries(catTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([category, amount]) => ({ category, amount })),
      topCustomersWithDebt: clients,
      topSuppliersWithDebt: suppliers,
      employees: workers,
    };
  }, [records, workspaceName]);

  const sendToAgent = async (opts: { text?: string; audioBase64?: string; audioMime?: string; label?: string }) => {
    const cleanText = (opts.text || '').trim();
    if (!cleanText && !opts.audioBase64) return;
    const currentAgent = agent;
    const userMsg: AgentMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: cleanText || opts.label || '🎤 Ovozli xabar',
    };
    const history = threads[currentAgent].slice(-6).map((m) => ({
      role: m.role,
      text: m.transcript || m.text,
    }));

    setThreads((prev) => ({
      ...prev,
      [currentAgent]: [...prev[currentAgent], userMsg],
    }));
    setDraft('');
    setBusy(true);

    try {
      const res = await callAgentApi({
        workspaceId,
        agent: currentAgent,
        message: cleanText,
        audioBase64: opts.audioBase64,
        audioMime: opts.audioMime,
        history,
        contextSnapshot,
      });
      const aiMsg: AgentMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        transcript: res.transcript || undefined,
        pendingActions: res.pendingActions,
        highlights: res.highlights,
        pendingTasks: res.pendingTasks,
        presentation: res.presentation,
      };
      setThreads((prev) => ({
        ...prev,
        [currentAgent]: [...prev[currentAgent], aiMsg],
      }));
    } catch (err) {
      const errMsg: AgentMessage = {
        id: `e_${Date.now()}`,
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Agent bilan bog‘lanib bo‘lmadi.',
        error: true,
      };
      setThreads((prev) => ({
        ...prev,
        [currentAgent]: [...prev[currentAgent], errMsg],
      }));
    } finally {
      setBusy(false);
    }
  };

  const startRecording = async () => {
    if (recording || busy) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify('Bu qurilmada ovoz yozish qo‘llab-quvvatlanmaydi.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
          MediaRecorder.isTypeSupported(m),
        ) || '';
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      cancelRef.current = false;
      startRef.current = Date.now();
      setRecSec(0);
      setRecording(true);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        setRecording(false);
        const dur = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        if (cancelRef.current || chunksRef.current.length === 0) return;
        const rawMime = (rec.mimeType || mime || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: rawMime });
        if (blob.size > 6 * 1024 * 1024) {
          onNotify('Ovozli xabar juda katta (maks 6 MB).');
          return;
        }
        try {
          const b64 = await blobToBase64(blob);
          await sendToAgent({
            audioBase64: b64,
            audioMime: rawMime,
            label: `🎤 Ovozli buyruq (${dur} s)`,
          });
        } catch {
          onNotify('Ovozli xabarni yuborib bo‘lmadi.');
        }
      };
      recRef.current = rec;
      rec.start();
      timerRef.current = setInterval(() => {
        setRecSec(Math.floor((Date.now() - startRef.current) / 1000));
      }, 250);
    } catch {
      onNotify('Mikrofonga ruxsat berilmadi.');
    }
  };

  const stopRecording = (cancel: boolean) => {
    cancelRef.current = cancel;
    if (recRef.current && recRef.current.state !== 'inactive') {
      recRef.current.stop();
    }
  };

  const confirmFinanceAction = async (act: PendingFinanceAction) => {
    if (confirmedIds[act.id]) return;
    try {
      const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(act.date) ? act.date : ymd();
      if (act.type === 'cash_in' || act.type === 'cash_out') {
        const docId = `kassa-${targetDate.slice(0, 7)}`;
        const existingDoc = records.find((r) => r.id === docId);
        const signedAmt = act.type === 'cash_in' ? Math.abs(act.amount) : -Math.abs(act.amount);
        const entry: RawOp = {
          a: r2(signedAmt),
          u: act.currency || 'UZS',
          g: act.category || (act.type === 'cash_in' ? 'Umumiy kirimlar' : 'Boshqa'),
          m: 'Naqd',
          c: act.note || act.summary,
          d: dmy(targetDate),
        };
        await onSaveRecord(docId, {
          k: 'c',
          n: '',
          ph: '',
          ops: [...getOps(existingDoc), entry],
          at: Date.now(),
        });
        onNotify(act.type === 'cash_in' ? 'Kirim kassaga saqlandi!' : 'Chiqim kassaga saqlandi!');
      } else {
        const whenDate = /^\d{4}-\d{2}-\d{2}$/.test(act.when || '') ? act.when! : targetDate;
        const docId = `buyurtma-${whenDate.slice(0, 7)}`;
        const existingDoc = records.find((r) => r.id === docId);
        const qty = act.qty && act.qty > 0 ? act.qty : 1;
        const price =
          act.unitPrice && act.unitPrice > 0
            ? act.unitPrice
            : act.amount > 0
              ? r2(act.amount / qty)
              : 0;
        const entry: RawOp = {
          id: uid(),
          name: act.customer || act.summary || 'Buyurtma',
          phone: '',
          src: 'm',
          when: whenDate,
          addr: '',
          note: act.note || act.summary,
          st: 0,
          items: [{ n: act.itemName || act.summary || 'Buyurtma', q: qty, price }],
          made: stampRu(),
        };
        await onSaveRecord(docId, {
          k: 'o',
          n: '',
          ph: '',
          ops: [...getOps(existingDoc), entry],
          at: Date.now(),
        });
        onNotify('Yangi buyurtma saqlandi!');
      }
      setConfirmedIds((prev) => ({ ...prev, [act.id]: true }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Saqlashda xatolik');
    }
  };

  const confirmTaskAction = async (task: PendingTaskAction) => {
    if (confirmedIds[task.id]) return;
    try {
      const doc = records.find((r) => r.id === 'todo') ?? { id: 'todo', k: 'l', n: '', ph: '', ops: [] };
      const label = [
        task.title,
        task.workerName ? `(Xodim: ${task.workerName})` : '',
        task.due ? `· ${task.due}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      await onSaveRecord('todo', {
        k: 'l',
        ops: [...getOps(doc), { n: label, done: false }],
        at: Date.now(),
      });
      setConfirmedIds((prev) => ({ ...prev, [task.id]: true }));
      onNotify('Vazifa ro‘yxatga qo‘shildi!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Vazifa saqlanmadi');
    }
  };

  const meta = AGENT_META[agent];

  return (
    <div className="flex flex-col" style={{ height: 'calc(100dvh - 155px)', minHeight: 450 }}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
        <button type="button" onClick={onBack}>← Orqaga</button>
        <div className="flex items-center gap-1.5 font-extrabold text-[16px]">
          <Sparkles className="w-4 h-4 text-[var(--main)]" />
          Agentlar
        </div>
        <span className="w-[56px]" />
      </div>

      {/* 3 Agent Switcher */}
      <div className="grid grid-cols-3 gap-1.5 mb-2 shrink-0">
        <button
          type="button"
          className={`bare rounded-xl px-1.5 py-2 flex flex-col items-center gap-1 text-[11px] font-bold transition ${
            agent === 'ops' ? 'text-white' : 'text-[var(--ink)]'
          }`}
          style={{
            background: agent === 'ops' ? 'linear-gradient(135deg, #6a35e8, #2f6fe0)' : 'var(--card)',
            border: `1px solid ${agent === 'ops' ? 'transparent' : 'var(--line)'}`,
          }}
          onClick={() => setAgent('ops')}
        >
          <Wallet className="w-4 h-4" />
          <span className="truncate w-full text-center">Kirim & Buyurtma</span>
        </button>

        <button
          type="button"
          className={`bare rounded-xl px-1.5 py-2 flex flex-col items-center gap-1 text-[11px] font-bold transition ${
            agent === 'stats' ? 'text-white' : 'text-[var(--ink)]'
          }`}
          style={{
            background: agent === 'stats' ? 'linear-gradient(135deg, #10b981, #0ea5e9)' : 'var(--card)',
            border: `1px solid ${agent === 'stats' ? 'transparent' : 'var(--line)'}`,
          }}
          onClick={() => setAgent('stats')}
        >
          <BarChart3 className="w-4 h-4" />
          <span className="truncate w-full text-center">Statistika</span>
        </button>

        <button
          type="button"
          className={`bare rounded-xl px-1.5 py-2 flex flex-col items-center gap-1 text-[11px] font-bold transition ${
            agent === 'tasks' ? 'text-white' : 'text-[var(--ink)]'
          }`}
          style={{
            background: agent === 'tasks' ? 'linear-gradient(135deg, #ec4899, #f59e0b)' : 'var(--card)',
            border: `1px solid ${agent === 'tasks' ? 'transparent' : 'var(--line)'}`,
          }}
          onClick={() => setAgent('tasks')}
        >
          <ListTodo className="w-4 h-4" />
          <span className="truncate w-full text-center">Vazifa & Video</span>
        </button>
      </div>

      {/* Chat stream */}
      <div
        className="flex-1 overflow-y-auto px-2 py-2.5 space-y-2.5 rounded-2xl"
        style={{
          background: 'var(--bg)',
          border: '1px solid var(--line)',
        }}
      >
        {msgs.length === 0 ? (
          <div className="p-3 space-y-3">
            <div className="text-center py-2">
              <b className="block text-[15px] mb-1">{meta.label}</b>
              <small className="block max-w-[340px] mx-auto leading-relaxed">{meta.desc}</small>
            </div>
            <div className="space-y-1.5">
              {meta.examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="w-full text-left px-3 py-2 rounded-xl text-[12.5px] font-medium"
                  style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
                  onClick={() => void sendToAgent({ text: ex })}
                >
                  “{ex}”
                </button>
              ))}
            </div>
          </div>
        ) : (
          msgs.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`rounded-2xl px-3.5 py-2.5 max-w-[90%] text-[13.5px] leading-snug ${
                  m.role === 'user'
                    ? 'text-white rounded-br-md'
                    : m.error
                      ? 'text-[#f43f5e] rounded-bl-md'
                      : 'text-[var(--ink)] rounded-bl-md'
                }`}
                style={
                  m.role === 'user'
                    ? { background: 'linear-gradient(135deg, #6a35e8, #2f6fe0)' }
                    : {
                        background: m.error ? 'rgba(244,63,94,0.1)' : 'var(--card)',
                        border: `1px solid ${m.error ? 'rgba(244,63,94,0.5)' : 'var(--line)'}`,
                      }
                }
              >
                {m.transcript && (
                  <div className="text-[11px] opacity-75 italic mb-1.5 pb-1 border-b border-white/10">
                    🎤 “{m.transcript}”
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words">{m.text}</div>

                {/* Stats highlights */}
                {m.highlights && m.highlights.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                    {m.highlights.map((h, i) => (
                      <div
                        key={i}
                        className="rounded-xl px-2.5 py-1.5"
                        style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                      >
                        <small className="block text-[10px] text-[var(--mute)] truncate">{h.label}</small>
                        <b
                          className={`block text-[13px] truncate ${
                            h.tone === 'good' ? 'g' : h.tone === 'bad' ? 'd' : ''
                          }`}
                        >
                          {h.value}
                        </b>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pending cashbox / order confirmations */}
                {m.pendingActions && m.pendingActions.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {m.pendingActions.map((act) => {
                      const done = Boolean(confirmedIds[act.id]);
                      const isOrder = act.type === 'order';
                      return (
                        <div
                          key={act.id}
                          className="rounded-xl p-2.5"
                          style={{
                            background: 'var(--bg)',
                            border: `1.5px solid ${done ? '#10b981' : isOrder ? '#2f6fe0' : 'var(--main)'}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                              {isOrder
                                ? '📦 Buyurtma'
                                : act.type === 'cash_in'
                                  ? '↓ Kirim'
                                  : '↑ Chiqim'}
                            </span>
                            <b
                              className={`text-[13px] ${
                                act.type === 'cash_in' ? 'g' : act.type === 'cash_out' ? 'd' : 'v'
                              }`}
                            >
                              {fmt(act.amount, act.currency)}
                            </b>
                          </div>
                          <b className="block text-[13px]">{act.summary}</b>
                          <small className="block text-[11px] mt-0.5">
                            {act.category} · {act.date}
                            {act.customer ? ` · ${act.customer}` : ''}
                            {act.qty ? ` · ${act.qty} ta` : ''}
                          </small>
                          <button
                            type="button"
                            className={`w-full mt-2 font-bold text-[12.5px] flex items-center justify-center gap-1.5 ${
                              done ? '' : 'p'
                            }`}
                            style={{
                              minHeight: 34,
                              padding: '5px 10px',
                              borderColor: done ? '#10b981' : undefined,
                              color: done ? '#10b981' : undefined,
                            }}
                            disabled={done}
                            onClick={() => void confirmFinanceAction(act)}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {done ? 'Saqlandi' : 'Tasdiqlash va saqlash'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pending employee tasks */}
                {m.pendingTasks && m.pendingTasks.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {m.pendingTasks.map((t) => {
                      const done = Boolean(confirmedIds[t.id]);
                      return (
                        <div
                          key={t.id}
                          className="rounded-xl p-2.5"
                          style={{
                            background: 'var(--bg)',
                            border: `1.5px solid ${done ? '#10b981' : '#f59e0b'}`,
                          }}
                        >
                          <b className="block text-[13px]">{t.title}</b>
                          <small className="block text-[11px] mt-0.5">
                            {t.workerName ? `Xodim: ${t.workerName}` : 'Umumiy vazifa'}
                            {t.due ? ` · Muddat: ${t.due}` : ''}
                          </small>
                          <button
                            type="button"
                            className={`w-full mt-2 font-bold text-[12.5px] flex items-center justify-center gap-1.5 ${
                              done ? '' : 'p'
                            }`}
                            style={{
                              minHeight: 34,
                              padding: '5px 10px',
                              borderColor: done ? '#10b981' : undefined,
                              color: done ? '#10b981' : undefined,
                            }}
                            disabled={done}
                            onClick={() => void confirmTaskAction(t)}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {done ? 'Vazifa qo‘shildi' : 'Vazifa sifatida qo‘shish'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Interactive Presentation & Video Exporter */}
                {m.presentation && (
                  <PresentationPlayer
                    deck={m.presentation}
                    workspaceName={workspaceName}
                    onNotify={onNotify}
                  />
                )}
              </div>
            </div>
          ))
        )}

        {busy && (
          <div className="flex justify-start">
            <div
              className="rounded-2xl px-3.5 py-2 text-[13px] text-[var(--mute)]"
              style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
            >
              Agent o‘ylamoqda...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Text + Voice Input Bar */}
      <div
        className="mt-2 px-2 py-1.5 rounded-2xl flex items-center gap-1.5 shrink-0"
        style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
      >
        {recording ? (
          <>
            <button
              type="button"
              className="bare px-2.5 py-2 text-[#f43f5e] font-semibold text-[13px]"
              onClick={() => stopRecording(true)}
            >
              Bekor
            </button>
            <div className="flex-1 flex items-center justify-center gap-2 font-mono font-bold text-[#f43f5e] text-[13.5px]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e] animate-pulse" />
              0:{String(recSec).padStart(2, '0')}
            </div>
            <button
              type="button"
              className="p rounded-xl flex items-center gap-1 px-3"
              style={{ minHeight: 38, flex: 'none' }}
              onClick={() => stopRecording(false)}
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Yuborish
            </button>
          </>
        ) : (
          <>
            <input
              type="text"
              placeholder="Istalgan tilda yozing yoki mikrofonni bosing..."
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendToAgent({ text: draft });
                }
              }}
              style={{
                marginBottom: 0,
                border: 'none',
                background: 'transparent',
                minHeight: 38,
                padding: '6px 6px',
              }}
            />
            {draft.trim() ? (
              <button
                type="button"
                className="p rounded-xl shrink-0 flex items-center justify-center"
                style={{ width: 40, height: 38, minHeight: 38, padding: 0, flex: 'none' }}
                disabled={busy}
                aria-label="Yuborish"
                onClick={() => void sendToAgent({ text: draft })}
              >
                <Send className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                className="p rounded-xl shrink-0 flex items-center justify-center"
                style={{ width: 40, height: 38, minHeight: 38, padding: 0, flex: 'none' }}
                disabled={busy}
                aria-label="Ovozli buyruq"
                onClick={() => void startRecording()}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
