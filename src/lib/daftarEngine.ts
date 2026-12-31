import type { DaftarRecord } from './types';

export type Cur = 'UZS' | 'USD';
export type PageKey = 'a' | 'b' | 'k' | 'v' | 'p' | 'ord' | 's' | 'y' | 'my' | 'chat' | 'ai';
export type BazaTab = 'm' | 't' | 'me' | 'x';
export type ProdTab = 'stock' | 'have' | 'orders' | 'hist' | 'aks';
export type StatTab = 'f' | 'k' | 'm' | 't' | 'me' | 'x' | 'p' | 'tm';
export type ToolKey = 'calc' | 'buy' | 'todo' | 'sms' | 'tel' | 'backup' | 'nakl' | 'set' | 'gws' | null;

export type PermKey = 'a' | 'b' | 'k' | 'v' | 'p' | 's' | 'y';
export type YordamchiSubPermKey = 'yCost' | 'ySell' | 'yExp' | 'yStat' | 'yAccept';
export type AllPermKey = PermKey | YordamchiSubPermKey;

export const ALL_PERM_ITEMS: Array<{ key: PermKey; label: string; desc: string }> = [
  { key: 'a', label: 'Asosiy', desc: 'Umumiy ko‘rsatkichlar' },
  { key: 'b', label: 'Baza', desc: 'Mijoz, ta’minotchi, xodimlar' },
  { key: 'k', label: 'Kassa', desc: 'Kirim, chiqim, brak, skaner' },
  { key: 'v', label: 'Sotuv', desc: 'Yangi sotuv va cheklar' },
  { key: 'p', label: 'Mahsulot', desc: 'Ombor, buyurtma, aksessuar' },
  { key: 's', label: 'Statistika', desc: 'Statistika va tahlil' },
  { key: 'y', label: 'Yordamchi', desc: 'Material va bichilgan ish kiritish' },
];

export const YORDAMCHI_SUB_PERMS: Array<{ key: YordamchiSubPermKey; label: string; desc: string }> = [
  { key: 'yCost', label: 'Material va bitish narxi', desc: '1 kg narx va avtomatik tannarxni ko‘rish/kiritish' },
  { key: 'ySell', label: 'Sotilish narxi', desc: 'Yuk ustida sotish narxini ko‘rish/kiritish' },
  { key: 'yExp', label: 'Rasxodlar', desc: 'Har bir yuk bo‘yicha xarajat qo‘shish/ko‘rish' },
  { key: 'yStat', label: 'Foyda va statistika', desc: 'Marja, sof foyda va qisqa statistikani ko‘rish' },
  { key: 'yAccept', label: 'Qabul qilish', desc: 'Xabarlarni qabul qilib tarixga o‘tkazish' },
];

export interface YordamchiExpense {
  id: string;
  label: string;
  amount: number;
}

export interface YordamchiItem {
  id: string;
  material: string;
  kg: number;
  work: string;
  qty: number;
  matPrice?: number;
}

export interface YordamchiReport {
  id: string;
  workerId?: string;
  workerName: string;
  d: string;
  items: YordamchiItem[];
  accepted?: boolean;
  acceptedAt?: string;
  matPrices?: Record<string, number>;
  sellPrices?: Record<string, number>;
  itemExpenses?: Record<string, YordamchiExpense[]>;
}

export interface RawOp {
  a?: number;
  h?: number;
  u?: string;
  c?: string;
  d?: string;
  m?: string;
  g?: string;
  x?: number;
  fine?: number;
  fp?: number;
  z?: number;
  av?: number;
  avq?: number;
  kid?: string;
  ref?: string;
  goods?: number;
  wid?: string;
  srv?: number;
  n?: string;
  q?: number;
  s?: number;
  w?: number;
  code?: string;
  who?: string;
  total?: number;
  debt?: number;
  cid?: string;
  phone?: string;
  prev?: number | null;
  next?: number | null;
  no?: number;
  items?: SaleItem[];
  log?: AkLog[];
  id?: string;
  col?: string;
  t?: number;
  done?: boolean;
  sup?: string;
  autoC?: number;
  autoS?: number;
  // brak extra fields
  bName?: string;
  bQty?: number;
  bUnit?: string;
  bPrice?: number;
  bCustom?: number;
  // order fields
  name?: string;
  src?: 'm' | 'a';
  when?: string;
  addr?: string;
  map?: string;
  note?: string;
  st?: number;
  made?: string;
  // yordamchi fields
  workerId?: string;
  workerName?: string;
  yItems?: YordamchiItem[];
  accepted?: boolean;
  acceptedAt?: string;
  matPrices?: Record<string, number>;
  sellPrices?: Record<string, number>;
  itemExpenses?: Record<string, YordamchiExpense[]>;
}

export interface SaleItem {
  n: string;
  q: number;
  price: number;
  c?: number;
  u?: string;
}

export interface AkLog {
  t: 'in' | 'out' | 'fix';
  q: number;
  p?: number;
  d: string;
  c?: string;
}

export interface ProdRow {
  n: string;
  q: number;
  c: number;
  s: number;
  u: string;
  w?: number;
  code?: string;
}

export interface AkRow {
  id: string;
  n: string;
  u: string;
  log: AkLog[];
}

export interface CatRow {
  n: string;
  col: string;
  t: 1 | -1;
}

export interface BrakEntry {
  t: string;
  q: number;
  d: string;
}

export interface InvoiceData {
  no: number;
  d: string;
  pid: string;
  who: string;
  phone: string;
  role: string;
  kind: string;
  items: SaleItem[];
  note?: string;
  total: number;
  paid?: number;
  debt?: number;
  u: Cur;
  prev?: number | null;
  next?: number | null;
}

declare global {
  interface Window {
    jspdf?: {
      jsPDF: new (opts?: Record<string, unknown>) => {
        setFont: (name: string, style?: string) => void;
        setFontSize: (n: number) => void;
        setDrawColor: (r: number, g?: number, b?: number) => void;
        setLineWidth: (w: number) => void;
        setTextColor: (r: number, g?: number, b?: number) => void;
        line: (x1: number, y1: number, x2: number, y2: number) => void;
        text: (text: string, x: number, y: number, opts?: Record<string, unknown>) => void;
        addImage: (data: string, fmt: string, x: number, y: number, w: number, h: number) => void;
        addPage: () => void;
        setPage: (n: number) => void;
        getNumberOfPages: () => number;
        lastAutoTable?: { finalY: number };
        autoTable: (opts: Record<string, unknown>) => void;
        output: (type: string) => Blob;
        save: (name: string) => void;
      };
    };
    ExcelJS?: {
      Workbook: new () => {
        addImage: (opts: { base64: string; extension: string }) => number;
        addWorksheet: (name: string, opts?: Record<string, unknown>) => {
          columns: Array<{ width?: number; header?: string; key?: string }>;
          rowCount: number;
          mergeCells: (r1: number, c1: number, r2: number, c2: number) => void;
          addRow: (row: unknown[]) => {
            number: number;
            font?: Record<string, unknown>;
            getCell: (i: number) => {
              alignment?: Record<string, unknown>;
              font?: Record<string, unknown>;
              numFmt?: string;
              fill?: Record<string, unknown>;
              border?: Record<string, unknown>;
            };
            eachCell: (
              opts: { includeEmpty?: boolean } | ((cell: Record<string, unknown>) => void),
              cb?: (cell: Record<string, unknown>) => void,
            ) => void;
          };
          addImage: (imgId: number, opts: Record<string, unknown>) => void;
        };
        xlsx: { writeBuffer: () => Promise<ArrayBuffer> };
      };
    };
    JsBarcode?: (el: HTMLElement | SVGElement | HTMLCanvasElement, value: string, opts?: Record<string, unknown>) => void;
    QRCode?: new (el: HTMLElement, opts: { text: string; width: number; height: number }) => void;
  }
}

export const T_LABEL: Record<string, [string, string, string, string]> = {
  m: ['Mijozlar', 'Bizga qarz', 'Nasiya berdim', 'To‘lov oldim'],
  t: ['Ta’minotchilar', 'Biz qarzdormiz', 'Tovar oldim', 'To‘lov qildim'],
  x: ['Xodimlar', 'Berilishi kerak', 'Ish haqi yozish', 'Pul berdim'],
};

export const PAY_METHODS = ['Naqd', 'Karta', 'Terminal', 'Bank hisob'];
export const UNITS = ['dona', 'kg', 'metr', 'litr', 'pochka', 'karobka'];
export const ORDER_STATUS = ['Yangi', 'Kutilmoqda', 'Qabul qilingan', 'Bajarilgan', 'Bekor'];
export const MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr',
];
export const WEEKDAYS = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
export const PALETTE = ['#6a35e8', '#0e9f6e', '#d97706', '#2f6fe0', '#d946a8', '#8a84a8'];
export const CAT_COLORS = [
  '#ff5722', '#e53935', '#d81b60', '#8e5be8', '#4a5fd8', '#2f6fe0',
  '#1e9be0', '#14a5b8', '#0f8f83', '#43a047', '#8bc34a', '#c0b81e',
  '#f5a623', '#f57c00', '#6d5560', '#5d86a8', '#90a4ae',
];

export const DEFAULT_CATS: CatRow[] = [
  { n: 'Umumiy kirimlar', col: '#0f8f83', t: 1 },
  { n: 'Savdo', col: '#43a047', t: 1 },
  { n: 'Oziq ovqat', col: '#f57c00', t: -1 },
  { n: 'Transport', col: '#2f6fe0', t: -1 },
  { n: 'Ijara', col: '#8e5be8', t: -1 },
  { n: 'Kommunal', col: '#1e9be0', t: -1 },
  { n: 'Oylik', col: '#d81b60', t: -1 },
  { n: 'Boshqa', col: '#90a4ae', t: -1 },
];

export const PERS: Array<[string, string]> = [
  ['all', 'Barcha vaqt'],
  ['day', 'Bugun'],
  ['week', 'Shu hafta'],
  ['d14', '14 kun'],
  ['month', 'Shu oy'],
];

export const r2 = (n: number): number => Math.round(n * 100) / 100;
export const fmt = (n: number, u: Cur | string = 'UZS'): string =>
  `${Number(r2(n || 0)).toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} ${u}`;
export const nf = (n: number, u = ''): string =>
  `${Number(r2(n || 0)).toLocaleString('ru-RU').replace(/\u00a0/g, ' ')}${u ? ' ' + u : ''}`;
export const cu = (o: RawOp): Cur => (o.u === 'USD' ? 'USD' : 'UZS');
export const num = (s: unknown): number => Number(String(s ?? '').replace(/\D/g, '')) || 0;
export const dec = (v: unknown): number =>
  Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
export const uid = (): string =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const ymd = (d: Date = new Date()): string =>
  new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

export const nowDT = (): string => {
  const n = new Date();
  return `${ymd(n)}T${n.toTimeString().slice(0, 5)}`;
};

export const stampRu = (dateObj: Date = new Date()): string => {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy}, ${hh}:${min}`;
};

export const dmy = (d: string): string => {
  if (!d) return '';
  if (/^\d{2}\.\d{2}\.\d{4}/.test(d)) return d;
  const date = d.slice(0, 10).split('-').reverse().join('.');
  return d.length > 10 ? `${date} ${d.slice(11, 16)}` : date;
};

export const isoFromOp = (d: string | undefined): string => {
  if (!d) return ymd() + 'T00:00';
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.length >= 16 ? d.slice(0, 16) : `${d.slice(0, 10)}T00:00`;
  const parts = d.slice(0, 10).split('.');
  if (parts.length !== 3) return ymd() + 'T00:00';
  const time = d.slice(12, 17);
  return `${parts[2]}-${parts[1]}-${parts[0]}T${/^\d{2}:\d{2}$/.test(time) ? time : '00:00'}`;
};

export const since = (per: string): string => {
  const d = new Date();
  if (per === 'all') return '';
  if (per === 'day') return ymd(d);
  if (per === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else if (per === 'month') d.setDate(1);
  else if (per === 'd14') d.setDate(d.getDate() - 13);
  else if (per === 'd30') d.setDate(d.getDate() - 29);
  else if (per === 'd7') d.setDate(d.getDate() - 6);
  else if (per === 'year') d.setDate(d.getDate() - 364);
  return ymd(d);
};

export const getOps = (rec: DaftarRecord | undefined): RawOp[] =>
  (rec?.ops ?? []) as unknown as RawOp[];

export const myVal = (o: RawOp): number => (o.h !== undefined ? Number(o.h) : Number(o.a ?? 0));

export const bal = (p: DaftarRecord, u: Cur = 'UZS'): number =>
  getOps(p).reduce((s, o) => {
    if (cu(o) !== u || o.x) return s;
    const v = p.id === 'shaxsiy' || p.k === 'sh' ? myVal(o) : Number(o.a ?? 0);
    return r2(s + v);
  }, 0);

export const sh = (b: number, u: Cur = 'UZS'): string => fmt(b ? -b : 0, u);

export const avatarHue = (name: string): number =>
  [...(name || 'A')].reduce((s, c) => s + c.charCodeAt(0) * 7, 0) % 360;

export const kindOfOp = (p: DaftarRecord, o: RawOp): string =>
  (p.k === 'm') === (Number(o.a ?? 0) > 0) ? 'Chiqim' : 'Kirim';

export const shopGet = (k: 'name' | 'addr'): string => {
  try {
    return localStorage.getItem(`shop_${k}`) || '';
  } catch {
    return '';
  }
};

export const shopSet = (k: 'name' | 'addr', v: string): void => {
  try {
    localStorage.setItem(`shop_${k}`, v);
  } catch {
    // ignore
  }
};

// Record selectors (strictly compatible with existing Firestore records!)
export const getPersonalDoc = (records: DaftarRecord[]): DaftarRecord => {
  const existing = records.find((r) => r.id === 'shaxsiy' || r.k === 'sh');
  if (existing) return { ...existing, n: existing.n || 'Shaxsiy hisobim' };
  return { id: 'shaxsiy', k: 'sh', n: 'Shaxsiy hisobim', ph: '', ops: [] };
};

export const getProdDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'mahsulot') ?? { id: 'mahsulot', k: 'p', n: '', ph: '', ops: [] };

export const getProds = (records: DaftarRecord[]): ProdRow[] =>
  getOps(getProdDoc(records)).map((o) => ({
    n: String(o.n ?? ''),
    q: Number(o.q ?? 0),
    c: Number(o.c ?? 0),
    s: Number(o.s ?? 0),
    u: String(o.u || 'dona'),
    w: o.w ? Number(o.w) : undefined,
    code: o.code ? String(o.code) : undefined,
  }));

export const getAkDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'aksessuar') ?? { id: 'aksessuar', k: 'ak', n: '', ph: '', ops: [] };

export const getAks = (records: DaftarRecord[]): AkRow[] =>
  getOps(getAkDoc(records)).map((o) => ({
    id: String(o.id || uid()),
    n: String(o.n ?? ''),
    u: String(o.u || 'dona'),
    log: Array.isArray(o.log) ? (o.log as AkLog[]) : [],
  }));

export const akCalc = (it: AkRow) => {
  let q = 0;
  let p = 0;
  let ok = true;
  const rows = [...(it.log || [])]
    .map((l, i) => ({ ...l, i }))
    .sort((a, b) => a.d.localeCompare(b.d))
    .map((l) => {
      let price = Number(l.p ?? 0);
      let change = Number(l.q ?? 0);
      if (l.t === 'in') {
        const nq = r2(q + l.q);
        p = nq ? (q * p + l.q * price) / nq : price;
        q = nq;
      } else if (l.t === 'out') {
        if (l.q > q) ok = false;
        price = p;
        q = r2(q - l.q);
      } else {
        change = r2(l.q - q);
        q = l.q;
        p = price;
      }
      return { ...l, price, change, sum: Math.round(l.q * price), rest: q };
    });
  return { q, p, v: Math.round(q * p), ok, rows };
};

export const akTotal = (records: DaftarRecord[]): number =>
  getAks(records).reduce((s, x) => s + akCalc(x).v, 0);

export const getLossDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'yoqotish') ?? { id: 'yoqotish', k: 'y', n: '', ph: '', ops: [] };

export const getCatDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'kategoriya') ?? { id: 'kategoriya', k: 'g', n: '', ph: '', ops: [] };

export const getCats = (records: DaftarRecord[], dir: 1 | -1): CatRow[] => {
  const custom = getOps(getCatDoc(records)).map((c) => ({
    n: String(c.n ?? ''),
    col: String(c.col || '#90a4ae'),
    t: (c.t === 1 ? 1 : -1) as 1 | -1,
  }));
  return [...DEFAULT_CATS, ...custom].filter((c) => c.t === dir);
};

export const catColor = (records: DaftarRecord[], name: string): string => {
  const all = [
    ...DEFAULT_CATS,
    ...getOps(getCatDoc(records)).map((c) => ({ n: String(c.n ?? ''), col: String(c.col || '#90a4ae') })),
  ];
  return all.find((c) => c.n === name)?.col || (name === 'Yo‘qotish' ? '#e0354b' : '#90a4ae');
};

export const getSettingDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'sozlama') ?? { id: 'sozlama', k: 's', n: '', ph: '', ops: [{}] };

export const getConf = (records: DaftarRecord[]): { autoC?: number; autoS?: number } => {
  const ops = getOps(getSettingDoc(records));
  return { autoC: ops[0]?.autoC ? 1 : 0, autoS: ops[0]?.autoS ? 1 : 0 };
};

export const goodsLoss = (o: RawOp): boolean =>
  Boolean(o.goods) || /^Brak: | [\d.]+ ta(: |$)/.test(o.c || '');

export const kassaDocs = (records: DaftarRecord[]): DaftarRecord[] =>
  records.filter((r) => r.k === 'c' || r.id.startsWith('kassa-'));

export const kassaOpsRaw = (records: DaftarRecord[]): Array<RawOp & { docId: string; idx: number }> =>
  kassaDocs(records).flatMap((doc) => getOps(doc).map((o, idx) => ({ ...o, docId: doc.id, idx })));

export const lossKassa = (records: DaftarRecord[]): Array<RawOp & { docId: string; idx: number; loss: number; goods: number }> =>
  getOps(getLossDoc(records)).map((o, idx) => ({
    a: -Math.abs(Number(o.a ?? 0)),
    u: cu(o),
    g: 'Yo‘qotish',
    c: `${o.c || 'Izohsiz'}${goodsLoss(o) ? ' (tovar)' : ''}`,
    m: o.m || 'Naqd',
    d: o.d || ymd(),
    docId: 'yoqotish',
    idx,
    loss: 1,
    goods: goodsLoss(o) ? 1 : 0,
  }));

export const kassaAll = (records: DaftarRecord[]) => [...kassaOpsRaw(records), ...lossKassa(records)];

export const cashTotal = (records: DaftarRecord[]): number =>
  r2(
    [...kassaOpsRaw(records), ...lossKassa(records).filter((o) => !o.goods)]
      .filter((o) => !o.x && cu(o) === 'UZS')
      .reduce((a, o) => {
        const m = o.g === 'Savdo' && String(o.c ?? '').match(/^Marja \(tushum ([\d.]+)\)/);
        return a + (m ? Number(m[1]) : Number(o.a ?? 0));
      }, 0),
  );

export const parseItems = (c: string | undefined): SaleItem[] =>
  [...String(c ?? '').matchAll(/(?:^|, )(.+?) ([\d.]+)×(\d+)/g)].map((m) => ({
    n: m[1],
    q: Number(m[2]),
    price: Number(m[3]),
  }));

export const allSales = (records: DaftarRecord[]): Array<RawOp & { items: SaleItem[]; docId: string; idx: number }> =>
  records
    .filter((r) => r.k === 'h' || r.id.startsWith('sotuv-'))
    .flatMap((doc) =>
      getOps(doc).map((x, idx) => ({
        ...x,
        docId: doc.id,
        idx,
        items: Array.isArray(x.items) && x.items.length ? x.items : parseItems(x.c),
      })),
    );

export const soldList = (records: DaftarRecord[]) => {
  const P = getProds(records);
  return allSales(records).flatMap((x) => {
    const sum = x.items.reduce((a, i) => a + i.q * i.price, 0);
    const k = sum ? Number(x.total ?? 0) / sum : 1;
    return x.items.map((i) => {
      const c = i.c || P.find((p) => p.n === i.n)?.c || 0;
      const rev = i.q * i.price * k;
      return { d: x.d || '', n: i.n, q: i.q, rev, prof: c ? rev - i.q * c : 0, base: c ? rev : 0 };
    });
  });
};

export const ordersList = (records: DaftarRecord[]) =>
  records
    .filter((r) => r.k === 'o' || r.id.startsWith('buyurtma-'))
    .flatMap((doc) => getOps(doc).map((o) => ({ ...o, docId: doc.id })));

export const orderSum = (o: RawOp): number =>
  Math.round((o.items || []).reduce((a, x) => a + x.q * x.price, 0));

export const orderLate = (o: RawOp): boolean =>
  Number(o.st ?? 0) < 3 && Boolean(o.when) && new Date(o.when!) < new Date();

export const orderTimeLeft = (
  when: string | undefined,
  st?: number,
): { text: string; tone: 'ok' | 'warn' | 'bad' | 'done' } => {
  if ((st ?? 0) === 3) return { text: '✓ Yopilgan', tone: 'done' };
  if ((st ?? 0) === 4) return { text: '✕ Bekor qilingan', tone: 'bad' };
  if (!when) return { text: 'Vaqt belgilanmagan', tone: 'ok' };
  const target = new Date(when).getTime();
  if (!Number.isFinite(target)) return { text: formatWhen(when), tone: 'ok' };
  const diffMs = target - Date.now();
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  const absHrs = Math.floor(absMin / 60);
  const remMin = absMin % 60;
  const absDays = Math.floor(absHrs / 24);
  const remHrs = absHrs % 24;
  if (diffMs < 0) {
    if (absDays > 0) return { text: `${absDays} kun ${remHrs} soat kechikdi`, tone: 'bad' };
    if (absHrs > 0) return { text: `${absHrs} soat ${remMin} daq kechikdi`, tone: 'bad' };
    return { text: `${Math.max(1, absMin)} daqiqa kechikdi`, tone: 'bad' };
  }
  if (absDays > 0) return { text: `${absDays} kun ${remHrs} soat qoldi`, tone: absDays <= 1 ? 'warn' : 'ok' };
  if (absHrs > 0) return { text: `${absHrs} soat ${remMin} daq qoldi`, tone: 'warn' };
  return { text: `${Math.max(1, absMin)} daqiqa qoldi`, tone: 'warn' };
};

export const formatWhen = (v: string | undefined): string =>
  v ? `${v.slice(0, 10).split('-').reverse().join('.')} ${v.slice(11, 16)}` : '';

export const getPeopleByKind = (records: DaftarRecord[], kind: 'm' | 't' | 'x'): DaftarRecord[] =>
  records.filter((r) => r.k === kind);

export const holat = (records: DaftarRecord[]) => {
  const pos = (k: 'm' | 't' | 'x') =>
    r2(getPeopleByKind(records, k).reduce((s, p) => s + Math.max(0, bal(p)), 0));
  const hand = r2(
    getOps(getPersonalDoc(records))
      .filter((o) => !o.x && cu(o) === 'UZS')
      .reduce((s, o) => s + myVal(o), 0),
  );
  const kas = cashTotal(records);
  const sk = Math.round(getProds(records).reduce((s, o) => s + o.q * (o.c || 0), 0));
  const ak = akTotal(records);
  const mj = pos('m');
  const tm = pos('t');
  const xd = pos('x');
  const have = r2(hand + kas + mj + sk + ak);
  const debt = r2(tm + xd);
  return { hand, kas, mj, sk, ak, tm, xd, have, debt, own: r2(have - debt) };
};

export const nick = (v: string | undefined): string =>
  String(v || '').trim().replace(/^(https?:\/\/)?t\.me\//i, '').replace(/[^A-Za-z0-9_]/g, '');

export function nextBd(bd: string) {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const [y, m, d] = bd.split('-').map(Number);
  let n = new Date(t.getFullYear(), (m || 1) - 1, d || 1);
  if (n < t) n = new Date(t.getFullYear() + 1, (m || 1) - 1, d || 1);
  return { date: n, days: Math.round((n.getTime() - t.getTime()) / 864e5), age: n.getFullYear() - (y || 2000) };
}

export const bdText = (b: { days: number }): string =>
  b.days === 0 ? 'Bugun' : b.days === 1 ? 'Ertaga' : `${b.days} kundan keyin`;

export function downloadBirthdaysIcs(records: DaftarRecord[], onlyId?: string): boolean {
  const list = records.filter(
    (p) => p.bd && (onlyId ? p.id === onlyId : ['m', 't', 'x'].includes(p.k)),
  );
  if (!list.length) return false;
  const esc = (s: string) => String(s).replace(/([\\;,])/g, '\\$1');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = list.map((p) =>
    [
      'BEGIN:VEVENT',
      `UID:${p.id}@daftarimbusiness`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(nextBd(p.bd!).date).replace(/-/g, '')}`,
      'RRULE:FREQ=YEARLY',
      `SUMMARY:${esc(`🎂 ${p.n || ''} tug‘ilgan kuni`)}`,
      `DESCRIPTION:${esc(p.ph || '')}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`${p.n || ''} tug‘ilgan kuni`)}`,
      'TRIGGER:PT9H',
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n'),
  );
  const blob = new Blob(
    [['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DaftarimBusiness//UZ', ...ev, 'END:VCALENDAR'].join('\r\n')],
    { type: 'text/calendar' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'tugilgan-kunlar.ics';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export const codeOfProd = (o: ProdRow, idx: number): string =>
  String(o.code || idx + 1).replace(/[^\x20-\x7e]/g, '') || String(idx + 1);

export const hashNo = (t: string): number => {
  let h = 7;
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 9000000;
  return 1000000 + h;
};

export const nkFromOp = (p: DaftarRecord, i: number): InvoiceData => {
  const ops = getOps(p);
  const o = ops[i];
  const u = cu(o);
  const prev = r2(ops.slice(0, i).filter((x) => !x.x && cu(x) === u).reduce((s, x) => s + Number(x.a ?? 0), 0));
  const parsed = parseItems(o.c);
  return {
    no: hashNo(p.id + (o.d || '') + (o.a || 0)),
    d: o.d || stampRu(),
    pid: p.id,
    who: p.n || '',
    phone: p.ph || '',
    role: p.k === 'm' ? 'Mijoz' : p.k === 't' ? 'Ta’minotchi' : p.k === 'x' ? 'Xodim' : 'Shaxsiy',
    kind: kindOfOp(p, o),
    items: parsed,
    note: parsed.length ? '' : o.c || '',
    total: Math.abs(Number(o.a ?? 0)),
    u,
    prev,
    next: r2(prev + Number(o.a ?? 0)),
  };
};

export const nkFromSale = (h: RawOp): InvoiceData => ({
  no: h.no || hashNo((h.d || '') + (h.c || '')),
  d: dmy(h.d || nowDT()),
  pid: h.cid || '',
  who: h.who || 'Mijozsiz',
  phone: h.phone || '',
  role: 'Mijoz',
  kind: 'Sotuv',
  items: h.items && h.items.length ? h.items : parseItems(h.c),
  total: Number(h.total ?? 0),
  paid: Number(h.total ?? 0) - Number(h.debt ?? 0),
  debt: Number(h.debt ?? 0),
  u: 'UZS',
  prev: h.prev,
  next: h.next,
});

export function exportInvoicePdf(n: InvoiceData): boolean {
  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) return false;
  const clean = (v: string) => String(v).replace(/[‘’ʻʼ]/g, "'").replace(/−/g, '-');
  const doc = new JsPDF({ unit: 'mm', format: [80, Math.max(120, 85 + n.items.length * 9)] });
  let y = 10;
  const center = (v: string, size = 9, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.text(clean(v), 40, y, { align: 'center', maxWidth: 72 });
    y += size * 0.55;
  };
  const row = (l: string, r: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9);
    doc.text(clean(l), 4, y, { maxWidth: 44 });
    doc.text(clean(r), 76, y, { align: 'right' });
    y += 5;
  };
  const hr = () => {
    doc.line(4, y, 76, y);
    y += 5;
  };
  center(shopGet('name') || 'Daftarim Business', 13, true);
  if (shopGet('addr')) center(shopGet('addr'), 8);
  y += 2;
  center(`NAKLADNOY #${n.no}`, 10, true);
  hr();
  row('Sana', n.d);
  row(n.role, n.who, true);
  if (n.phone) row('Telefon', n.phone);
  hr();
  n.items.forEach((x, i) => {
    row(`${i + 1}. ${x.n}`, '');
    row(`   ${x.q} x ${fmt(x.price, n.u)}`, fmt(r2(x.q * x.price), n.u));
  });
  if (n.note) row(n.note, '');
  hr();
  row('JAMI', fmt(n.total, n.u), true);
  if (n.paid !== undefined) {
    row("To'landi", fmt(n.paid, n.u));
    row('Qarzga', fmt(n.debt || 0, n.u));
  }
  if (n.prev !== undefined && n.prev !== null) {
    row('Avvalgi balans', sh(n.prev, n.u));
    row('Yangi balans', sh(n.next || 0, n.u));
  }
  y += 6;
  row('Berdi: ________', 'Oldi: ________');
  doc.save(`nakladnoy-${n.no}.pdf`);
  return true;
}

export async function exportReportFile(
  format: 'pdf' | 'xlsx',
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filenameBase: string,
  kpis?: Array<[string, string]>,
): Promise<boolean> {
  const clean = (v: unknown) => String(v ?? '').replace(/[‘’ʻʼ]/g, "'").replace(/−/g, '-').replace(/—/g, '-');
  if (format === 'pdf') {
    const JsPDF = window.jspdf?.jsPDF;
    if (!JsPDF) return false;
    const doc = new JsPDF();
    const shop = shopGet('name') || 'Daftarim Business';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(clean(shop).toUpperCase(), 105, 14, { align: 'center' });
    doc.setFontSize(13);
    doc.text(clean(title), 105, 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(clean(subtitle), 105, 28, { align: 'center' });
    let startY = 33;
    if (kpis && kpis.length) {
      doc.autoTable({
        startY,
        theme: 'grid',
        styles: { fontSize: 10, textColor: 20, lineColor: [200, 205, 220], lineWidth: 0.2 },
        columnStyles: { 0: { fillColor: [238, 241, 250] }, 1: { fontStyle: 'bold', halign: 'right' } },
        body: kpis.map(([k, v]) => [clean(k), clean(v)]),
      });
      startY = (doc.lastAutoTable?.finalY ?? 60) + 6;
    }
    doc.autoTable({
      startY,
      theme: 'grid',
      headStyles: { fillColor: [106, 53, 232], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      head: [headers.map(clean)],
      body: rows.length ? rows.map((r) => r.map(clean)) : [headers.map((_, i) => (i ? '' : "Yozuv yo'q"))],
    });
    doc.save(`${filenameBase}-${ymd()}.pdf`);
    return true;
  }

  const Wb = window.ExcelJS?.Workbook;
  if (Wb) {
    const wb = new Wb();
    const ws = wb.addWorksheet(title.slice(0, 30) || 'Hisobot');
    ws.addRow([shopGet('name') || 'Daftarim Business']).font = { bold: true, size: 14 };
    ws.addRow([title]).font = { bold: true, size: 12 };
    ws.addRow([subtitle]);
    ws.addRow([]);
    if (kpis && kpis.length) {
      kpis.forEach(([k, v]) => {
        ws.addRow([k, v]).font = { bold: true };
      });
      ws.addRow([]);
    }
    const headRow = ws.addRow(headers);
    headRow.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6A35E8' } };
    });
    rows.forEach((r) => ws.addRow(r));
    ws.columns = headers.map((h) => ({ width: Math.max(15, h.length + 5) }));
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${filenameBase}-${ymd()}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  }

  return false;
}

export async function exportFullBackupExcel(records: DaftarRecord[]): Promise<boolean> {
  const Wb = window.ExcelJS?.Workbook;
  if (!Wb) return false;
  const wb = new Wb();
  const add = (name: string, head: string[], rows: unknown[][]) => {
    const w = wb.addWorksheet(name);
    const hr = w.addRow(head);
    hr.font = { bold: true };
    rows.forEach((r) => w.addRow(r));
    w.columns = head.map(() => ({ width: 20 }));
  };
  const debtors = records.filter((p) => ['m', 't', 'x'].includes(p.k));
  add(
    'Odamlar',
    ['Tur', 'Ism', 'Telefon', 'Qarz UZS', 'Qarz USD', 'Telegram', 'Tug‘ilgan kuni', 'Manzil', 'Izoh'],
    debtors.map((p) => [
      T_LABEL[p.k]?.[0] || p.k, p.n || '', p.ph || '', bal(p), bal(p, 'USD'),
      p.tg || '', p.bd || '', p.adr || '', p.info || '',
    ]),
  );
  add(
    'Yozuvlar',
    ['Ism', 'Sana', 'Summa', 'Valyuta', 'Izoh', 'Holat'],
    debtors.flatMap((p) => getOps(p).map((o) => [p.n || '', o.d || '', o.a ?? 0, cu(o), o.c || '', o.x ? 'Bekor' : ''])),
  );
  add(
    'Kassa',
    ['Sana', 'Summa', 'Valyuta', 'Kategoriya', 'Izoh', 'To‘lov'],
    kassaOpsRaw(records).map((o) => [o.d || '', o.a ?? 0, cu(o), o.g || '', o.c || '', o.m || '']),
  );
  add(
    'Mahsulot',
    ['Nomi', 'Soni', 'Birlik', 'Tan narx', 'Sotuv narxi', 'Ulgurji', 'Kodi'],
    getProds(records).map((o) => [o.n, o.q, o.u, o.c, o.s, o.w || '', o.code || '']),
  );
  add(
    'Sotuvlar',
    ['Sana', 'Mijoz', 'Mahsulotlar', 'Jami', 'Qarzga'],
    allSales(records).map((o) => [o.d || '', o.who || '', o.c || '', o.total ?? 0, o.debt ?? 0]),
  );
  add(
    'Buyurtmalar',
    ['Vaqt', 'Mijoz', 'Telefon', 'Mahsulotlar', 'Jami', 'Holat'],
    ordersList(records).map((o) => [
      formatWhen(o.when), o.name || '', o.phone || '',
      (o.items || []).map((x) => `${x.n} ${x.q}`).join(', '),
      orderSum(o), ORDER_STATUS[o.st ?? 0] || '',
    ]),
  );
  add(
    'Yoqotishlar',
    ['Sana', 'Summa', 'Valyuta', 'Sabab'],
    getOps(getLossDoc(records)).map((o) => [o.d || '', o.a ?? 0, cu(o), o.c || '']),
  );
  add(
    'Aksessuarlar',
    ['Nomi', 'Soni', 'Birlik', 'Narxi', 'Summa'],
    getAks(records).map((x) => {
      const c = akCalc(x);
      return [x.n, c.q, x.u, Math.round(c.p), c.v];
    }),
  );
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `daftarim-zaxira-${ymd()}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export function generateWorkerCode(records: DaftarRecord[]): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    code = [...arr].map((x) => chars[x % chars.length]).join('');
  } while (records.some((p) => p.k === 'x' && (p.code || '').toUpperCase() === code));
  return code;
}

export const workerDueFines = (p: DaftarRecord, whenFn: (o: RawOp) => boolean = () => true): number =>
  Math.max(
    0,
    r2(
      getOps(p)
        .filter((o) => (o.fine || o.fp) && !o.x && cu(o) === 'UZS' && whenFn(o))
        .reduce((t, o) => t - Number(o.a ?? 0), 0),
    ),
  );

export const workerAdvDue = (p: DaftarRecord): number =>
  Math.max(
    0,
    r2(
      getOps(p)
        .filter((o) => (o.av || o.avq) && !o.x && cu(o) === 'UZS')
        .reduce((t, o) => t - Number(o.a ?? 0), 0),
    ),
  );

export const getYordamchiDoc = (records: DaftarRecord[]): DaftarRecord =>
  records.find((r) => r.id === 'yordamchi' || r.k === 'ym') ?? {
    id: 'yordamchi',
    k: 'ym',
    n: 'Yordamchi',
    ph: '',
    ops: [],
  };

export const getYordamchiReports = (records: DaftarRecord[]): YordamchiReport[] =>
  getOps(getYordamchiDoc(records))
    .map((o) => ({
      id: String(o.id || uid()),
      workerId: o.workerId ? String(o.workerId) : undefined,
      workerName: String(o.workerName || o.who || 'Xodim'),
      d: String(o.d || ''),
      items: Array.isArray(o.yItems) ? (o.yItems as YordamchiItem[]) : [],
      accepted: Boolean(o.accepted),
      acceptedAt: o.acceptedAt ? String(o.acceptedAt) : undefined,
      matPrices:
        o.matPrices && typeof o.matPrices === 'object' ? (o.matPrices as Record<string, number>) : {},
      sellPrices:
        o.sellPrices && typeof o.sellPrices === 'object'
          ? (o.sellPrices as Record<string, number>)
          : {},
      itemExpenses:
        o.itemExpenses && typeof o.itemExpenses === 'object'
          ? (o.itemExpenses as Record<string, YordamchiExpense[]>)
          : {},
    }))
    .sort((a, b) => isoFromOp(b.d).localeCompare(isoFromOp(a.d)));

export const getPendingYordamchiCount = (records: DaftarRecord[]): number =>
  getYordamchiReports(records).filter((r) => !r.accepted).length;

export const getWorkerPerms = (worker: DaftarRecord | undefined): Record<AllPermKey, boolean> => {
  const saved = worker?.off?.perms;
  return {
    a: Boolean(saved?.a),
    b: Boolean(saved?.b),
    k: Boolean(saved?.k),
    v: Boolean(saved?.v),
    p: Boolean(saved?.p),
    s: Boolean(saved?.s),
    y: saved?.y !== undefined ? Boolean(saved.y) : true,
    yCost: Boolean(saved?.yCost),
    ySell: Boolean(saved?.ySell),
    yExp: Boolean(saved?.yExp),
    yStat: Boolean(saved?.yStat),
    yAccept: Boolean(saved?.yAccept),
  };
};


