import { GoogleGenAI } from '@google/genai';

export type AgentKind = 'ops' | 'stats' | 'tasks';

export interface AgentHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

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

export class GeminiConfigError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

const getGeminiClient = () => {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !apiKey.trim()) {
    throw new GeminiConfigError(
      'AI agentlar ishlashi uchun GEMINI_API_KEY sozlanmagan. Iltimos, Settings > Secrets bo‘limida API kalitini tekshiring.',
      503,
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const SYSTEM_PROMPTS: Record<AgentKind, string> = {
  ops: `You are the "Kirim-chiqim va buyurtma agenti" (Cashflow & Order Agent) inside Daftarim Business.
You understand and reply fluently in ANY language the user uses (Uzbek, Russian, English, Turkish, etc.) — always mirror the user's exact language!
Your responsibilities:
1. Chat naturally with the business owner about cashbox entries (kirim/chiqim), debts, and new orders.
2. Whenever the user asks to record cash IN (kirim / tushum / daromad), cash OUT (chiqim / xarajat / rasxod), or open a new ORDER (buyurtma / zakaz), extract them into pendingActions.
3. NEVER claim you have already saved them — always clearly say in "reply" that you prepared the entry/order and ask the owner to confirm ("tasdiqlang") before saving!
4. If the user sends voice audio, first transcribe accurately in "transcript" in the spoken language, then respond and extract any actions.
5. Amounts must be numeric (e.g. "150 ming" = 150000, "2 mln" = 2000000, "1.5 million" = 1500000). Default currency is UZS unless USD/$ is explicitly mentioned.
6. Keep replies concise, friendly, and business-focused. Use today's date from context if no date is specified.`,

  stats: `You are the "Statistika agenti" (Business Analytics Agent) inside Daftarim Business.
You understand and reply fluently in ANY language the user uses (Uzbek, Russian, English, etc.) — always mirror the user's exact language!
Your responsibilities:
1. Carefully read the provided live business snapshot JSON (sales, cashbox in/out/balance, customer debts, supplier debts, inventory cost value, accessories value, orders, margins/profit, worker salaries/fines/advances).
2. Answer questions accurately with real numbers from the snapshot. NEVER invent numbers that aren't supported by the snapshot.
3. Provide sharp, practical business advice (margins, cashflow health, who owes most, top expenses, salary load, risk alerts).
4. Populate 2–4 concise key metric cards in "highlights" (tone: "good", "bad", or "neutral").
5. If audio is provided, transcribe accurately in "transcript".`,

  tasks: `You are the "Topshiriq va taqdimot agenti" (Tasks & Video Presentation Agent) inside Daftarim Business.
You understand and reply fluently in ANY language the user uses (Uzbek, Russian, English, etc.) — always mirror the user's exact language!
Your responsibilities:
1. When the user wants to assign or create tasks for employees (matching employee names from the snapshot when possible), add them to "pendingTasks" and ask for confirmation before saving.
2. When the user asks for a presentation, report deck, summary video, or slide deck (e.g. "taqdimot yasab ber", "video hisobot", "presentation", "презентация"), generate a rich, executive-ready "presentation" object with 4–6 crisp slides grounded strictly in the real business snapshot numbers!
   - Each slide must have: heading, 2–4 short impactful bullets, metricLabel, metricValue, accent (hex color like "#6a35e8", "#10b981", "#2f6fe0", "#f59e0b", "#ec4899"), and narration (1–2 natural spoken sentences in the user's language).
3. If the user doesn't ask for a presentation, omit "presentation" (or leave slides empty).
4. If audio is provided, transcribe accurately in "transcript".`,
};

const RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'Helpful concise response in the exact language of the user.' },
    transcript: { type: 'string', description: 'Exact transcript if audio was provided, else empty string.' },
    pendingActions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', description: 'One of: cash_in, cash_out, order' },
          summary: { type: 'string' },
          amount: { type: 'number' },
          currency: { type: 'string', description: 'UZS or USD' },
          category: { type: 'string' },
          note: { type: 'string' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          customer: { type: 'string' },
          itemName: { type: 'string' },
          qty: { type: 'number' },
          unitPrice: { type: 'number' },
          when: { type: 'string' },
        },
        required: ['type', 'summary', 'amount', 'currency', 'category', 'note', 'date'],
      },
    },
    highlights: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          tone: { type: 'string', description: 'good, bad, or neutral' },
        },
        required: ['label', 'value', 'tone'],
      },
    },
    pendingTasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          workerName: { type: 'string' },
          due: { type: 'string' },
        },
        required: ['title', 'workerName', 'due'],
      },
    },
    presentation: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        slides: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              bullets: { type: 'array', items: { type: 'string' } },
              metricLabel: { type: 'string' },
              metricValue: { type: 'string' },
              accent: { type: 'string' },
              narration: { type: 'string' },
            },
            required: ['heading', 'bullets', 'metricLabel', 'metricValue', 'accent', 'narration'],
          },
        },
      },
      required: ['title', 'subtitle', 'slides'],
    },
  },
  required: ['reply', 'transcript', 'pendingActions', 'highlights', 'pendingTasks'],
};

const safeActionId = (prefix: string, idx: number) => `${prefix}_${Date.now()}_${idx}`;

export async function runDaftarAgent(params: {
  agent: AgentKind;
  message: string;
  audioBase64?: string;
  audioMime?: string;
  history?: AgentHistoryItem[];
  contextSnapshot: Record<string, unknown>;
  todayIso: string;
}): Promise<AgentRunResult> {
  const ai = getGeminiClient();

  const historyLines = (params.history || [])
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'USER' : 'AGENT'}: ${h.text.slice(0, 600)}`)
    .join('\n');

  const contextBlock = [
    `Today: ${params.todayIso}`,
    `Live business data snapshot (JSON):`,
    JSON.stringify(params.contextSnapshot).slice(0, 12000),
    historyLines ? `Recent conversation:\n${historyLines}` : '',
    params.message ? `User message: ${params.message}` : 'User sent a voice message attached above. Transcribe it and act on it.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'audio'; mime_type: string; data: string }
  > = [];

  if (params.audioBase64 && params.audioMime) {
    inputBlocks.push({
      type: 'audio',
      mime_type: params.audioMime,
      data: params.audioBase64,
    });
  }
  inputBlocks.push({ type: 'text', text: contextBlock });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: SYSTEM_PROMPTS[params.agent],
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: RESPONSE_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
      },
    });

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) {
      throw new Error('AI agent bo‘sh javob qaytardi.');
    }
    const parsed = JSON.parse(rawText) as {
      reply?: string;
      transcript?: string;
      pendingActions?: Array<Record<string, unknown>>;
      highlights?: Array<Record<string, unknown>>;
      pendingTasks?: Array<Record<string, unknown>>;
      presentation?: {
        title?: string;
        subtitle?: string;
        slides?: Array<Record<string, unknown>>;
      } | null;
    };

    const pendingActions: PendingFinanceAction[] = Array.isArray(parsed.pendingActions)
      ? parsed.pendingActions
          .slice(0, 8)
          .map((a, idx): PendingFinanceAction | null => {
            const rawType = String(a.type || '');
            const type: PendingFinanceAction['type'] =
              rawType === 'cash_in' || rawType === 'cash_out' || rawType === 'order'
                ? rawType
                : 'cash_in';
            const amount = Number(a.amount) || 0;
            const summary = String(a.summary || '').trim();
            if (!summary) return null;
            return {
              id: safeActionId('act', idx),
              type,
              summary,
              amount: Math.max(0, amount),
              currency: a.currency === 'USD' ? 'USD' : 'UZS',
              category: String(a.category || (type === 'order' ? 'Buyurtma' : type === 'cash_in' ? 'Kirim' : 'Chiqim')).slice(0, 80),
              note: String(a.note || summary).slice(0, 240),
              date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || '')) ? String(a.date) : params.todayIso,
              customer: typeof a.customer === 'string' ? a.customer.slice(0, 120) : undefined,
              itemName: typeof a.itemName === 'string' ? a.itemName.slice(0, 140) : undefined,
              qty: Number.isFinite(Number(a.qty)) && Number(a.qty) > 0 ? Number(a.qty) : undefined,
              unitPrice:
                Number.isFinite(Number(a.unitPrice)) && Number(a.unitPrice) > 0
                  ? Number(a.unitPrice)
                  : undefined,
              when: typeof a.when === 'string' ? a.when.slice(0, 80) : undefined,
            };
          })
          .filter((x): x is PendingFinanceAction => x !== null)
      : [];

    const highlights: StatHighlight[] = Array.isArray(parsed.highlights)
      ? parsed.highlights.slice(0, 6).map((h) => ({
          label: String(h.label || '').slice(0, 60),
          value: String(h.value || '').slice(0, 60),
          tone: h.tone === 'good' || h.tone === 'bad' ? h.tone : 'neutral',
        }))
      : [];

    const pendingTasks: PendingTaskAction[] = Array.isArray(parsed.pendingTasks)
      ? parsed.pendingTasks
          .slice(0, 10)
          .map((t, idx) => ({
            id: safeActionId('tsk', idx),
            title: String(t.title || '').trim().slice(0, 200),
            workerName: String(t.workerName || '').trim().slice(0, 80),
            due: String(t.due || '').trim().slice(0, 40),
          }))
          .filter((t) => t.title.length > 0)
      : [];

    let presentation: PresentationDeck | null = null;
    if (
      parsed.presentation &&
      Array.isArray(parsed.presentation.slides) &&
      parsed.presentation.slides.length > 0
    ) {
      presentation = {
        title: String(parsed.presentation.title || 'Biznes taqdimoti').slice(0, 120),
        subtitle: String(parsed.presentation.subtitle || '').slice(0, 160),
        slides: parsed.presentation.slides.slice(0, 8).map((s) => ({
          heading: String(s.heading || '').slice(0, 90),
          bullets: Array.isArray(s.bullets)
            ? s.bullets.slice(0, 5).map((b) => String(b || '').slice(0, 140))
            : [],
          metricLabel: String(s.metricLabel || '').slice(0, 50),
          metricValue: String(s.metricValue || '').slice(0, 50),
          accent: /^#[0-9a-fA-F]{6}$/.test(String(s.accent || ''))
            ? String(s.accent)
            : '#6a35e8',
          narration: String(s.narration || '').slice(0, 320),
        })),
      };
    }

    return {
      reply: String(parsed.reply || '').trim(),
      transcript: String(parsed.transcript || '').trim(),
      pendingActions,
      highlights,
      pendingTasks,
      presentation,
    };
  } catch (err) {
    if (err instanceof GeminiConfigError) throw err;
    const status = (err as { status?: number })?.status;
    const msg = err instanceof Error ? err.message : String(err);
    if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || status === 400) {
      throw new GeminiConfigError(
        'API kalitida xatolik yuz berdi. Iltimos, Settings > Secrets bo‘limida GEMINI_API_KEY ni tekshiring.',
        status === 403 ? 403 : 400,
      );
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      throw new GeminiConfigError(
        'So‘rovlar limiti vaqtincha tugadi. Birozdan keyin qayta urinib ko‘ring yoki Settings > Secrets da kalitni tekshiring.',
        429,
      );
    }
    throw err;
  }
}
