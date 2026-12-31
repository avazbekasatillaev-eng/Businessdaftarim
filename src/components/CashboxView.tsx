import { useEffect, useMemo, useState } from 'react';
import {
  CAT_COLORS,
  PAY_METHODS,
  UNITS,
  catColor,
  cu,
  dmy,
  exportReportFile,
  fmt,
  getCatDoc,
  getCats,
  getConf,
  getLossDoc,
  getOps,
  getProdDoc,
  getProds,
  getSettingDoc,
  goodsLoss,
  isoFromOp,
  kassaAll,
  kassaOpsRaw,
  lossKassa,
  nf,
  nowDT,
  r2,
  since,
  stampRu,
  ymd,
  type Cur,
  type RawOp,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';
import { BarListCard, DonutChart } from './DonutChart';

interface CashboxViewProps {
  workspaceId: string;
  records: DaftarRecord[];
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onOpenReport: (key: 'kassa') => void;
  onNotify: (msg: string) => void;
}

type KassaSub = 'main' | 'form' | 'sum' | 'loss' | 'dyn' | 'set' | 'sof';
type KassaTab = 'all' | 'out' | 'in' | 'debt';
type PeriodKey = 'all' | 'day' | 'week' | 'month' | 'year' | 'custom';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  all: 'Barchasi',
  day: 'Bugun',
  week: 'Hafta',
  month: 'Oy',
  year: 'Yil',
  custom: 'Sana oralig‘i',
};

const monthDocId = (isoOrDate: string) => {
  const ym = (isoOrDate || ymd()).slice(0, 7);
  return `kassa-${/^\d{4}-\d{2}$/.test(ym) ? ym : ymd().slice(0, 7)}`;
};

export function CashboxView({
  records,
  onSaveRecord,
  onOpenReport,
  onNotify,
}: CashboxViewProps) {
  const [sub, setSub] = useState<KassaSub>('main');
  const [cur, setCur] = useState<Cur>('UZS');
  const [tab, setTab] = useState<KassaTab>('all');
  const [per, setPer] = useState<PeriodKey>('all');
  const [perOpen, setPerOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState<'all' | 'Naqd' | 'other'>('all');

  // Form state
  const [editTarget, setEditTarget] = useState<{ docId: string; idx: number } | null>(null);
  const [fDir, setFDir] = useState<1 | -1>(-1);
  const [fAmt, setFAmt] = useState('');
  const [fCur, setFCur] = useState<Cur>('UZS');
  const [fCat, setFCat] = useState('');
  const [fMethod, setFMethod] = useState('Naqd');
  const [fNote, setFNote] = useState('');
  const [fDate, setFDate] = useState(nowDT());
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatCol, setNewCatCol] = useState(CAT_COLORS[0]);
  const [busy, setBusy] = useState(false);

  // Sum sub-view state
  const [sumDir, setSumDir] = useState<1 | -1>(-1);
  const [sumPer, setSumPer] = useState<'all' | 'day' | 'week' | 'month' | 'year'>('all');

  // Loss & Brak sub-view state (supports stock AND custom product + price + edit!)
  const [lossCur, setLossCur] = useState<Cur>('UZS');
  const [lossAmt, setLossAmt] = useState('');
  const [lossNote, setLossNote] = useState('');
  const [lossDate, setLossDate] = useState(ymd());
  const [lossMethod, setLossMethod] = useState('Naqd');
  const [brakMode, setBrakMode] = useState<'stock' | 'custom'>('stock');
  const [brakProdIdx, setBrakProdIdx] = useState(0);
  const [brakCustomName, setBrakCustomName] = useState('');
  const [brakUnit, setBrakUnit] = useState('dona');
  const [brakQty, setBrakQty] = useState('');
  const [brakPrice, setBrakPrice] = useState('');
  const [brakReason, setBrakReason] = useState('');
  const [lossEditIdx, setLossEditIdx] = useState<number | null>(null);
  const [lossEditAmt, setLossEditAmt] = useState('');
  const [lossEditNote, setLossEditNote] = useState('');
  const [lossEditDate, setLossEditDate] = useState('');
  const [lossEditMethod, setLossEditMethod] = useState('Naqd');
  const [lossEditQty, setLossEditQty] = useState('');
  const [lossEditPrice, setLossEditPrice] = useState('');

  const [dynCur, setDynCur] = useState<Cur>('UZS');
  const [dynMode, setDynMode] = useState<'week' | 'month' | 'year'>('month');
  const [dynOffset, setDynOffset] = useState(0);

  const inPeriod = (isoDate: string | undefined, p: PeriodKey | 'd14', f = '', t = '') => {
    const d = (isoDate || '').slice(0, 10);
    if (p === 'all') return true;
    if (p === 'custom') {
      if (f && d < f) return false;
      if (t && d > t) return false;
      return true;
    }
    const s = since(p);
    return !s || d >= s;
  };

  const allOps = useMemo(() => kassaAll(records), [records]);
  const rawOps = useMemo(() => kassaOpsRaw(records), [records]);
  const lossOps = useMemo(() => lossKassa(records), [records]);
  const conf = useMemo(() => getConf(records), [records]);
  const prods = useMemo(() => getProds(records), [records]);

  // Auto-fill brak price when selecting stock product
  useEffect(() => {
    if (brakMode === 'stock' && prods[brakProdIdx]) {
      const p = prods[brakProdIdx];
      setBrakPrice(String(p.c || p.s || ''));
    }
  }, [brakMode, brakProdIdx, prods]);

  const filteredOps = useMemo(() => {
    return allOps
      .filter((o) => !o.x && cu(o) === cur)
      .filter((o) => inPeriod(isoFromOp(o.d), per, from, to))
      .filter((o) => {
        if (method === 'Naqd') return (o.m || 'Naqd') === 'Naqd';
        if (method === 'other') return (o.m || 'Naqd') !== 'Naqd';
        return true;
      })
      .filter((o) => {
        const a = Number(o.a ?? 0);
        if (tab === 'out') return a < 0;
        if (tab === 'in') return a > 0;
        if (tab === 'debt') return Boolean(o.ref);
        return true;
      })
      .sort((a, b) => isoFromOp(b.d).localeCompare(isoFromOp(a.d)));
  }, [allOps, cur, per, from, to, method, tab]);

  const totals = useMemo(() => {
    const base = allOps
      .filter((o) => !o.x && cu(o) === cur)
      .filter((o) => inPeriod(isoFromOp(o.d), per, from, to))
      .filter((o) => {
        if (method === 'Naqd') return (o.m || 'Naqd') === 'Naqd';
        if (method === 'other') return (o.m || 'Naqd') !== 'Naqd';
        return true;
      });
    const inc = r2(base.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
    const out = r2(base.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const totalLoss = r2(
      lossOps
        .filter((o) => cu(o) === cur && inPeriod(isoFromOp(o.d), per, from, to))
        .reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0),
    );
    return { inc, out, bal: r2(inc - out), totalLoss };
  }, [allOps, lossOps, cur, per, from, to, method]);

  const openNewForm = (dir: 1 | -1) => {
    const cats = getCats(records, dir);
    setEditTarget(null);
    setFDir(dir);
    setFAmt('');
    setFCur(cur);
    setFCat(cats[0]?.n || (dir === 1 ? 'Umumiy kirimlar' : 'Boshqa'));
    setFMethod('Naqd');
    setFNote('');
    setFDate(nowDT());
    setAddingCat(false);
    setSub('form');
  };

  const openEditForm = (o: RawOp & { docId: string; idx: number; loss?: number }) => {
    if (o.loss) {
      setSub('loss');
      return;
    }
    const dir: 1 | -1 = Number(o.a ?? 0) >= 0 ? 1 : -1;
    setEditTarget({ docId: o.docId, idx: o.idx });
    setFDir(dir);
    setFAmt(String(Math.abs(Number(o.a ?? 0))));
    setFCur(cu(o));
    setFCat(o.g || (dir === 1 ? 'Umumiy kirimlar' : 'Boshqa'));
    setFMethod(o.m || 'Naqd');
    setFNote(o.c || '');
    setFDate(isoFromOp(o.d));
    setAddingCat(false);
    setSub('form');
  };

  const handleSaveOp = async () => {
    const amount = r2(Math.abs(Number(String(fAmt).replace(/\s/g, '').replace(',', '.')) || 0));
    if (!amount) {
      onNotify('Summani kiriting');
      return;
    }
    setBusy(true);
    try {
      const targetDocId = monthDocId(fDate);
      const entry: RawOp = {
        a: fDir * amount,
        u: fCur,
        g: fCat || (fDir === 1 ? 'Umumiy kirimlar' : 'Boshqa'),
        m: fMethod,
        c: fNote.trim(),
        d: dmy(fDate),
      };

      if (editTarget) {
        const oldDoc = records.find((r) => r.id === editTarget.docId);
        const oldOps = [...getOps(oldDoc)];
        if (editTarget.docId === targetDocId) {
          oldOps[editTarget.idx] = { ...oldOps[editTarget.idx], ...entry };
          await onSaveRecord(editTarget.docId, { k: 'c', n: '', ph: '', ops: oldOps });
        } else {
          oldOps.splice(editTarget.idx, 1);
          await onSaveRecord(editTarget.docId, { k: 'c', n: '', ph: '', ops: oldOps });
          const newDoc = records.find((r) => r.id === targetDocId);
          await onSaveRecord(targetDocId, {
            k: 'c',
            n: '',
            ph: '',
            ops: [...getOps(newDoc), entry],
          });
        }
        onNotify('Yozuv yangilandi');
      } else {
        const doc = records.find((r) => r.id === targetDocId);
        await onSaveRecord(targetDocId, {
          k: 'c',
          n: '',
          ph: '',
          ops: [...getOps(doc), entry],
        });
        onNotify(fDir === 1 ? 'Kirim qo‘shildi' : 'Chiqim qo‘shildi');
      }
      setSub('main');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOp = async (docId: string, idx: number, isLoss?: boolean) => {
    setBusy(true);
    try {
      if (isLoss) {
        const doc = getLossDoc(records);
        const next = getOps(doc).filter((_, i) => i !== idx);
        await onSaveRecord('yoqotish', { k: 'y', n: '', ph: '', ops: next });
        onNotify('Yo‘qotish o‘chirildi');
      } else {
        const doc = records.find((r) => r.id === docId);
        const next = getOps(doc).filter((_, i) => i !== idx);
        await onSaveRecord(docId, { k: 'c', n: '', ph: '', ops: next });
        onNotify('Yozuv o‘chirildi');
      }
      if (sub === 'form') setSub('main');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCat = async () => {
    const name = newCatName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const catDoc = getCatDoc(records);
      const next = [...getOps(catDoc), { n: name, col: newCatCol, t: fDir }];
      await onSaveRecord('kategoriya', { k: 'g', n: '', ph: '', ops: next });
      setFCat(name);
      setNewCatName('');
      setAddingCat(false);
      onNotify('Kategoriya qo‘shildi');
    } finally {
      setBusy(false);
    }
  };

  const handleAddLoss = async () => {
    const amount = r2(Math.abs(Number(String(lossAmt).replace(/\s/g, '').replace(',', '.')) || 0));
    if (!amount) {
      onNotify('Summani kiriting');
      return;
    }
    setBusy(true);
    try {
      const doc = getLossDoc(records);
      const next: RawOp[] = [
        ...getOps(doc),
        {
          a: amount,
          u: lossCur,
          c: lossNote.trim() || 'Yo‘qotish',
          m: lossMethod,
          d: lossDate || ymd(),
        },
      ];
      await onSaveRecord('yoqotish', { k: 'y', n: '', ph: '', ops: next });
      setLossAmt('');
      setLossNote('');
      onNotify('Yo‘qotish qo‘shildi');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBrak = async () => {
    const q = Number(String(brakQty).replace(',', '.')) || 0;
    const price = Number(String(brakPrice).replace(/\s/g, '').replace(',', '.')) || 0;
    if (q <= 0) {
      onNotify('Sonini kiriting');
      return;
    }

    if (brakMode === 'stock') {
      const p = prods[brakProdIdx];
      if (!p) return onNotify('Mahsulotni tanlang');
      if (q > p.q) return onNotify(`Omborda faqat ${p.q} ${p.u} bor`);
      const effPrice = price > 0 ? price : p.c || p.s || 0;
      const lossVal = r2(q * effPrice);
      setBusy(true);
      try {
        const pDoc = getProdDoc(records);
        const pOps = [...getOps(pDoc)];
        pOps[brakProdIdx] = { ...pOps[brakProdIdx], q: r2(p.q - q) };
        await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops: pOps });

        const lDoc = getLossDoc(records);
        await onSaveRecord('yoqotish', {
          k: 'y',
          n: '',
          ph: '',
          ops: [
            ...getOps(lDoc),
            {
              a: lossVal,
              u: lossCur,
              c: `Brak: ${p.n} ${q} ${p.u}${brakReason.trim() ? ` (${brakReason.trim()})` : ''}`,
              d: ymd(),
              m: 'Ombor',
              goods: 1,
              bName: p.n,
              bQty: q,
              bUnit: p.u,
              bPrice: effPrice,
              bCustom: 0,
            },
          ],
        });
        setBrakQty('');
        setBrakReason('');
        onNotify('Ombordagi brak ziyonga yozildi');
      } finally {
        setBusy(false);
      }
    } else {
      const name = brakCustomName.trim();
      if (!name) return onNotify('Brak mahsulot nomini kiriting');
      if (price <= 0) return onNotify('1 dona narxini kiriting');
      const lossVal = r2(q * price);
      setBusy(true);
      try {
        const lDoc = getLossDoc(records);
        await onSaveRecord('yoqotish', {
          k: 'y',
          n: '',
          ph: '',
          ops: [
            ...getOps(lDoc),
            {
              a: lossVal,
              u: lossCur,
              c: `Brak: ${name} ${q} ${brakUnit}${brakReason.trim() ? ` (${brakReason.trim()})` : ''}`,
              d: ymd(),
              m: 'Qo‘shimcha',
              goods: 1,
              bName: name,
              bQty: q,
              bUnit: brakUnit,
              bPrice: price,
              bCustom: 1,
            },
          ],
        });
        setBrakCustomName('');
        setBrakQty('');
        setBrakPrice('');
        setBrakReason('');
        onNotify('Qo‘shimcha brak ziyonga yozildi');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleSaveLossEdit = async () => {
    if (lossEditIdx === null) return;
    const doc = getLossDoc(records);
    const ops = [...getOps(doc)];
    const orig = ops[lossEditIdx];
    if (!orig) return;

    const q = Number(String(lossEditQty).replace(',', '.')) || 0;
    const p = Number(String(lossEditPrice).replace(/\s/g, '').replace(',', '.')) || 0;
    const calcAmt = q > 0 && p > 0 ? r2(q * p) : r2(Math.abs(Number(lossEditAmt) || 0));

    ops[lossEditIdx] = {
      ...orig,
      a: calcAmt,
      c: lossEditNote.trim() || orig.c || 'Yo‘qotish',
      d: lossEditDate || orig.d || ymd(),
      m: lossEditMethod || orig.m || 'Naqd',
      ...(q > 0 ? { bQty: q } : {}),
      ...(p > 0 ? { bPrice: p } : {}),
    };
    setBusy(true);
    try {
      await onSaveRecord('yoqotish', { k: 'y', n: '', ph: '', ops });
      setLossEditIdx(null);
      onNotify('Yozuv tahrirlandi');
    } finally {
      setBusy(false);
    }
  };

  const toggleConf = async (field: 'autoC' | 'autoS') => {
    const doc = getSettingDoc(records);
    const curObj = { ...(getOps(doc)[0] || {}) };
    curObj[field] = curObj[field] ? 0 : 1;
    await onSaveRecord('sozlama', { k: 's', n: '', ph: '', ops: [curObj] });
    onNotify('Sozlama saqlandi');
  };

  // Sub-view: Settings
  if (sub === 'set') {
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>Kassa sozlamalari</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <button type="button" className="switch" onClick={() => void toggleConf('autoC')}>
            <div>
              <b className="block text-[14px]">Qarz to‘lovlarini kassaga yozish</b>
              <small>Mijoz, ta’minotchi yoki xodimga qilingan to‘lovlar avtomatik kassada aks etadi</small>
            </div>
            <em className={conf.autoC ? 'on' : ''} />
          </button>
          <button type="button" className="switch" style={{ marginBottom: 0 }} onClick={() => void toggleConf('autoS')}>
            <div>
              <b className="block text-[14px]">Sotuv tushumini kassaga yozish</b>
              <small>Sotuv yakunlanganda marja doim kassada ko‘rinadi</small>
            </div>
            <em className={conf.autoS ? 'on' : ''} />
          </button>
        </div>
      </div>
    );
  }

  // Sub-view: Add/Edit Kassa Op
  if (sub === 'form') {
    const cats = getCats(records, fDir);
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>{editTarget ? 'Tahrirlash' : fDir === 1 ? 'Yangi kirim' : 'Yangi chiqim'}</h1>
          <span className="w-[38px]" />
        </div>

        <div className="two mb-2">
          <button type="button" className={fDir === -1 ? 'p' : ''} onClick={() => setFDir(-1)}>
            ↑ Chiqim
          </button>
          <button type="button" className={fDir === 1 ? 'p' : ''} onClick={() => setFDir(1)}>
            ↓ Kirim
          </button>
        </div>

        <div className="card2">
          <div className="two">
            <label>
              Summa
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={fAmt}
                onChange={(e) => setFAmt(e.target.value)}
              />
            </label>
            <label style={{ maxWidth: 110 }}>
              Valyuta
              <select value={fCur} onChange={(e) => setFCur(e.target.value as Cur)}>
                <option value="UZS">UZS</option>
                <option value="USD">USD</option>
              </select>
            </label>
          </div>

          <label className="mb-1">Kategoriya</label>
          <div className="chips wrap">
            {cats.map((c) => (
              <button
                key={c.n}
                type="button"
                className={fCat === c.n ? 'p' : ''}
                onClick={() => setFCat(c.n)}
              >
                <em className="dot" style={{ background: c.col }} />
                {c.n}
              </button>
            ))}
            <button type="button" onClick={() => setAddingCat((v) => !v)}>+ Yangi</button>
          </div>

          {addingCat && (
            <div className="card2" style={{ background: 'var(--bg)' }}>
              <input
                placeholder="Kategoriya nomi"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 mb-2">
                {CAT_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={col}
                    onClick={() => setNewCatCol(col)}
                    style={{
                      width: 24,
                      height: 24,
                      padding: 0,
                      borderRadius: '50%',
                      background: col,
                      border: newCatCol === col ? '2px solid var(--ink)' : '1px solid transparent',
                    }}
                  />
                ))}
              </div>
              <button type="button" className="p w-full" onClick={() => void handleAddCat()} disabled={busy}>
                Kategoriyani saqlash
              </button>
            </div>
          )}

          <label className="mb-1">To‘lov usuli</label>
          <div className="chips wrap">
            {PAY_METHODS.map((m) => (
              <button key={m} type="button" className={fMethod === m ? 'p' : ''} onClick={() => setFMethod(m)}>
                {m}
              </button>
            ))}
          </div>

          <label>
            Izoh
            <input placeholder="Izoh (ixtiyoriy)" value={fNote} onChange={(e) => setFNote(e.target.value)} />
          </label>
          <label>
            Sana va vaqt
            <input type="datetime-local" value={fDate} onChange={(e) => setFDate(e.target.value)} />
          </label>

          <button type="button" className="p w-full mt-2" onClick={() => void handleSaveOp()} disabled={busy}>
            Tasdiqlash
          </button>
          {editTarget && (
            <button
              type="button"
              className="trash w-full mt-2"
              style={{ padding: 10 }}
              onClick={() => void handleDeleteOp(editTarget.docId, editTarget.idx, false)}
              disabled={busy}
            >
              O‘chirish
            </button>
          )}
        </div>
      </div>
    );
  }

  // Sub-view: Sum / Donut breakdown
  if (sub === 'sum') {
    const items = allOps
      .filter((o) => !o.x && cu(o) === cur && inPeriod(isoFromOp(o.d), sumPer))
      .filter((o) => (sumDir === -1 ? Number(o.a ?? 0) < 0 : Number(o.a ?? 0) > 0));
    const total = r2(items.reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const byCat = new Map<string, number>();
    items.forEach((o) => {
      const k = o.g || 'Boshqa';
      byCat.set(k, r2((byCat.get(k) || 0) + Math.abs(Number(o.a ?? 0))));
    });
    const catRows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);

    const monthsMap = new Map<string, { in: number; out: number }>();
    allOps
      .filter((o) => !o.x && cu(o) === cur)
      .forEach((o) => {
        const ym = isoFromOp(o.d).slice(0, 7);
        const curM = monthsMap.get(ym) || { in: 0, out: 0 };
        if (Number(o.a ?? 0) >= 0) curM.in += Number(o.a ?? 0);
        else curM.out += Math.abs(Number(o.a ?? 0));
        monthsMap.set(ym, curM);
      });
    const monthly = [...monthsMap.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
    const maxM = Math.max(1, ...monthly.flatMap(([, v]) => [v.in, v.out]));

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>{sumDir === -1 ? 'Xarajatlar xulosasi' : 'Kirimlar xulosasi'}</h1>
          <span className="w-[38px]" />
        </div>

        <div className="two mb-2">
          <button type="button" className={sumDir === -1 ? 'p' : ''} onClick={() => setSumDir(-1)}>
            Xarajatlar
          </button>
          <button type="button" className={sumDir === 1 ? 'p' : ''} onClick={() => setSumDir(1)}>
            Kirimlar
          </button>
        </div>

        <div className="chips wrap">
          {(['all', 'day', 'week', 'month', 'year'] as const).map((k) => (
            <button key={k} type="button" className={sumPer === k ? 'p' : ''} onClick={() => setSumPer(k)}>
              {PERIOD_LABELS[k]}
            </button>
          ))}
        </div>

        <div className="total">
          Jami
          <b className={sumDir === 1 ? 'g' : ''}>{fmt(total, cur)}</b>
        </div>

        <DonutChart
          items={catRows.map(([label, value]) => ({
            label,
            value,
            color: catColor(records, label),
          }))}
          unit={cur}
          centerTop="Tranzaksiya"
          centerValue={String(items.length)}
          size={150}
          layout="stack"
        />

        <div className="card2">
          {catRows.length === 0 ? (
            <small>Yozuv yo‘q</small>
          ) : (
            catRows.map(([name, val]) => (
              <div key={name} className="kv" style={{ borderBottom: '1px solid var(--line)' }}>
                <span>
                  <em className="dot" style={{ background: catColor(records, name) }} />
                  {name}
                </span>
                <b>
                  {fmt(val, cur)} <small className="inline">({total ? Math.round((val / total) * 100) : 0}%)</small>
                </b>
              </div>
            ))
          )}
        </div>

        <button
          type="button"
          className="rpb"
          onClick={() =>
            void exportReportFile(
              'xlsx',
              sumDir === -1 ? 'Xarajatlar xulosasi' : 'Kirimlar xulosasi',
              `${PERIOD_LABELS[sumPer]} · ${cur}`,
              ['Kategoriya', 'Summa', 'Ulush %'],
              catRows.map(([n, v]) => [n, v, total ? `${Math.round((v / total) * 100)}%` : '0%']),
              'kassa-xulosa',
              [['Jami', fmt(total, cur)]],
            ).then((ok) => onNotify(ok ? 'Excel yuklandi' : 'ExcelJS yuklanmagan'))
          }
        >
          📊 Excel yuklab olish
        </button>

        <div className="card2">
          <b className="block mb-2">Oylar bo‘yicha</b>
          {monthly.length === 0 ? (
            <small>Ma’lumot yo‘q</small>
          ) : (
            monthly.map(([ym, v]) => (
              <div key={ym} className="mb-2.5">
                <div className="kv" style={{ padding: '2px 0' }}>
                  <b>{ym}</b>
                  <small>
                    <span className="g">+{nf(v.in)}</span> · <span className="d">-{nf(v.out)}</span>
                  </small>
                </div>
                <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden mb-1">
                  <div className="h-full bg-[#10b981]" style={{ width: `${(v.in / maxM) * 100}%` }} />
                </div>
                <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                  <div className="h-full bg-[#f43f5e]" style={{ width: `${(v.out / maxM) * 100}%` }} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Sub-view: Losses & Brak (with Custom Product + Price + Analysis + History Edit!)
  if (sub === 'loss') {
    const lList = getOps(getLossDoc(records))
      .map((o, idx) => ({ ...o, idx }))
      .filter((o) => cu(o) === lossCur)
      .sort((a, b) => isoFromOp(b.d).localeCompare(isoFromOp(a.d)));
    const lTotal = r2(lList.reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const brakOnly = lList.filter((o) => goodsLoss(o));
    const brakTotal = r2(brakOnly.reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const brakQtyTotal = r2(brakOnly.reduce((s, o) => s + Number(o.bQty ?? 0), 0));
    const otherTotal = r2(lTotal - brakTotal);
    const selProd = prods[brakProdIdx];

    // Breakdown by product name
    const byBrakName = new Map<string, number>();
    brakOnly.forEach((o) => {
      const m = String(o.c || '').match(/^Brak:\s*([^0-9(]+)/);
      const name = (o.bName || (m ? m[1] : o.c || 'Brak')).trim();
      byBrakName.set(name, r2((byBrakName.get(name) || 0) + Math.abs(Number(o.a ?? 0))));
    });
    const brakBars = [...byBrakName.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value]) => ({ label, value, color: '#f43f5e' }));

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>Yo‘qotishlar va Brak</h1>
          <span className="w-[38px]" />
        </div>

        <div className="chips">
          <button type="button" className={lossCur === 'UZS' ? 'p' : ''} onClick={() => setLossCur('UZS')}>
            UZS
          </button>
          <button type="button" className={lossCur === 'USD' ? 'p' : ''} onClick={() => setLossCur('USD')}>
            USD
          </button>
        </div>

        <div className="hero" style={{ background: 'linear-gradient(135deg, #e11d48, #be123c)' }}>
          <span>Jami yo‘qotish</span>
          <b>{fmt(lTotal, lossCur)}</b>
          <span>
            Brak: {fmt(brakTotal, lossCur)} ({brakQtyTotal} dona) · Boshqa: {fmt(otherTotal, lossCur)}
          </span>
        </div>

        {/* Brak input card: Stock OR Custom product + Price! */}
        <div className="card2" style={{ border: '1.5px solid #f43f5e' }}>
          <b className="block mb-2">Brak mahsulot kiritish</b>
          <div className="tabs">
            <button
              type="button"
              className={brakMode === 'stock' ? 'p' : ''}
              onClick={() => setBrakMode('stock')}
            >
              Ombordagi
            </button>
            <button
              type="button"
              className={brakMode === 'custom' ? 'p' : ''}
              onClick={() => {
                setBrakMode('custom');
                setBrakPrice('');
              }}
            >
              + Qo‘shimcha
            </button>
          </div>

          {brakMode === 'stock' ? (
            prods.length === 0 ? (
              <small className="mb-2">Omborda mahsulot yo‘q — «+ Qo‘shimcha» bo‘limidan kiriting.</small>
            ) : (
              <select value={brakProdIdx} onChange={(e) => setBrakProdIdx(Number(e.target.value))}>
                {prods.map((p, i) => (
                  <option key={`${p.n}-${i}`} value={i}>
                    {p.n} (mavjud: {p.q} {p.u})
                  </option>
                ))}
              </select>
            )
          ) : (
            <div className="two">
              <input
                placeholder="Mahsulot nomi"
                value={brakCustomName}
                onChange={(e) => setBrakCustomName(e.target.value)}
              />
              <select value={brakUnit} onChange={(e) => setBrakUnit(e.target.value)} style={{ maxWidth: 105 }}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          )}

          <div className="two">
            <label>
              Soni ({brakMode === 'stock' ? selProd?.u || 'dona' : brakUnit})
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={brakQty}
                onChange={(e) => setBrakQty(e.target.value)}
              />
            </label>
            <label>
              1 dona narxi ({lossCur})
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={brakPrice}
                onChange={(e) => setBrakPrice(e.target.value)}
              />
            </label>
          </div>

          <input
            placeholder="Sababi (ixtiyoriy)"
            value={brakReason}
            onChange={(e) => setBrakReason(e.target.value)}
          />

          {Number(brakQty) > 0 && Number(brakPrice) > 0 && (
            <small className="d mb-2 font-semibold">
              Ziyon qiymati: {fmt(r2(Number(brakQty) * Number(brakPrice)), lossCur)}
            </small>
          )}

          <button type="button" className="big red w-full" style={{ minHeight: 44 }} onClick={() => void handleAddBrak()} disabled={busy}>
            Brakni ziyonga yozish
          </button>
        </div>

        {/* General loss form */}
        <div className="card2">
          <b className="block mb-2">Boshqa yo‘qotish qo‘shish</b>
          <input
            type="number"
            inputMode="decimal"
            placeholder="Summa"
            value={lossAmt}
            onChange={(e) => setLossAmt(e.target.value)}
          />
          <input
            placeholder="Sababi"
            value={lossNote}
            onChange={(e) => setLossNote(e.target.value)}
          />
          <div className="two">
            <input type="date" value={lossDate} onChange={(e) => setLossDate(e.target.value)} />
            <select value={lossMethod} onChange={(e) => setLossMethod(e.target.value)}>
              {PAY_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <button type="button" className="p w-full" onClick={() => void handleAddLoss()} disabled={busy}>
            Yo‘qotish qo‘shish
          </button>
        </div>

        {/* Brak Analysis */}
        <DonutChart
          title="Yo‘qotishlar tahlili"
          unit={lossCur}
          items={[
            { label: 'Brak tovar', value: brakTotal, color: '#f43f5e' },
            { label: 'Boshqa yo‘qotish', value: otherTotal, color: '#f59e0b' },
          ]}
        />
        {brakBars.length > 0 && (
          <BarListCard title="Qaysi mahsulotdan ko‘p brak" unit={lossCur} items={brakBars} />
        )}

        {/* Inline Edit Modal for loss/brak */}
        {lossEditIdx !== null && (
          <div className="card2" style={{ border: '2px solid var(--main)' }}>
            <b className="block mb-2 v">Yozuvni tahrirlash</b>
            <input
              placeholder="Izoh / nomi"
              value={lossEditNote}
              onChange={(e) => setLossEditNote(e.target.value)}
            />
            <div className="two">
              <label>
                Soni (ixtiyoriy)
                <input
                  type="number"
                  inputMode="decimal"
                  value={lossEditQty}
                  onChange={(e) => setLossEditQty(e.target.value)}
                />
              </label>
              <label>
                1 dona narxi
                <input
                  type="number"
                  inputMode="decimal"
                  value={lossEditPrice}
                  onChange={(e) => setLossEditPrice(e.target.value)}
                />
              </label>
            </div>
            <label>
              Yoki umumiy summa ({lossCur})
              <input
                type="number"
                inputMode="decimal"
                value={lossEditAmt}
                onChange={(e) => setLossEditAmt(e.target.value)}
              />
            </label>
            <div className="two">
              <input type="date" value={lossEditDate} onChange={(e) => setLossEditDate(e.target.value)} />
              <select value={lossEditMethod} onChange={(e) => setLossEditMethod(e.target.value)}>
                {['Ombor', 'Qo‘shimcha', ...PAY_METHODS].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="two">
              <button type="button" onClick={() => setLossEditIdx(null)}>Bekor</button>
              <button type="button" className="p" disabled={busy} onClick={() => void handleSaveLossEdit()}>
                Saqlash
              </button>
            </div>
          </div>
        )}

        <h3>Tarix ({lList.length})</h3>
        {lList.length === 0 ? (
          <div className="empty">Yo‘qotishlar yo‘q</div>
        ) : (
          lList.map((o) => (
            <div key={o.idx} className="line">
              <div className="op">
                <div className="who">
                  <b>{o.c || 'Yo‘qotish'}</b>
                  <small>
                    {dmy(o.d || '')} · {o.m || 'Naqd'} {goodsLoss(o) ? '· Brak' : ''}
                    {o.bQty && o.bPrice ? ` · ${o.bQty}×${nf(o.bPrice)}` : ''}
                  </small>
                </div>
                <div className="r d">
                  <b>−{fmt(Math.abs(Number(o.a ?? 0)), cu(o))}</b>
                </div>
              </div>
              <button
                type="button"
                style={{ flex: 'none', padding: '0 10px' }}
                onClick={() => {
                  setLossEditIdx(o.idx);
                  setLossEditNote(o.c || '');
                  setLossEditAmt(String(Math.abs(Number(o.a ?? 0))));
                  setLossEditDate(isoFromOp(o.d).slice(0, 10));
                  setLossEditMethod(o.m || 'Naqd');
                  setLossEditQty(o.bQty ? String(o.bQty) : '');
                  setLossEditPrice(o.bPrice ? String(o.bPrice) : '');
                }}
                aria-label="Tahrirlash"
              >
                ✏️
              </button>
              <button
                type="button"
                className="trash"
                onClick={() => void handleDeleteOp('yoqotish', o.idx, true)}
                aria-label="O‘chirish"
              >
                🗑
              </button>
            </div>
          ))
        )}
      </div>
    );
  }

  // Sub-view: Balance Dynamics
  if (sub === 'dyn') {
    const now = new Date();
    const buckets: Array<{ label: string; key: string; inc: number; out: number; net: number }> = [];
    let title = '';
    if (dynMode === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - ((now.getDay() + 6) % 7) + dynOffset * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      title = `${dmy(ymd(start))} – ${dmy(ymd(end))}`;
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const k = ymd(d);
        buckets.push({ label: k.slice(8), key: k, inc: 0, out: 0, net: 0 });
      }
    } else if (dynMode === 'month') {
      const dt = new Date(now.getFullYear(), now.getMonth() + dynOffset, 1);
      title = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const days = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      for (let i = 1; i <= days; i += 5) {
        const k = `${title}-${String(i).padStart(2, '0')}`;
        buckets.push({ label: `${i}`, key: k, inc: 0, out: 0, net: 0 });
      }
    } else {
      const yr = now.getFullYear() + dynOffset;
      title = `${yr} yil`;
      for (let m = 1; m <= 12; m++) {
        const k = `${yr}-${String(m).padStart(2, '0')}`;
        buckets.push({ label: String(m), key: k, inc: 0, out: 0, net: 0 });
      }
    }

    rawOps
      .filter((o) => !o.x && cu(o) === dynCur)
      .forEach((o) => {
        const d = isoFromOp(o.d).slice(0, 10);
        const a = Number(o.a ?? 0);
        const b =
          dynMode === 'week'
            ? buckets.find((x) => x.key === d)
            : dynMode === 'month'
              ? d.startsWith(title)
                ? buckets.find((_, idx) => {
                    const startD = idx * 5 + 1;
                    const dayNum = Number(d.slice(8));
                    return dayNum >= startD && dayNum < startD + 5;
                  }) || buckets[buckets.length - 1]
                : undefined
              : buckets.find((x) => d.startsWith(x.key));
        if (!b) return;
        if (a >= 0) b.inc += a;
        else b.out += Math.abs(a);
      });

    let run = 0;
    buckets.forEach((b) => {
      run += b.inc - b.out;
      b.net = run;
    });
    const maxV = Math.max(1, ...buckets.flatMap((b) => [b.inc, b.out]));
    const sumIn = r2(buckets.reduce((s, b) => s + b.inc, 0));
    const sumOut = r2(buckets.reduce((s, b) => s + b.out, 0));
    const net = r2(sumIn - sumOut);

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>Balans dinamikasi</h1>
          <span className="w-[38px]" />
        </div>

        <div className="chips">
          <button type="button" className={dynCur === 'UZS' ? 'p' : ''} onClick={() => setDynCur('UZS')}>
            UZS
          </button>
          <button type="button" className={dynCur === 'USD' ? 'p' : ''} onClick={() => setDynCur('USD')}>
            USD
          </button>
        </div>

        <div className="tabs">
          {(['week', 'month', 'year'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={dynMode === m ? 'p' : ''}
              onClick={() => {
                setDynMode(m);
                setDynOffset(0);
              }}
            >
              {m === 'week' ? 'Hafta' : m === 'month' ? 'Oy' : 'Yil'}
            </button>
          ))}
        </div>

        <div className="earn-bar">
          <button type="button" onClick={() => setDynOffset((v) => v - 1)}>‹</button>
          <div className="earn-mon"><b>{title}</b></div>
          <button type="button" onClick={() => setDynOffset((v) => v + 1)}>›</button>
        </div>

        <div className="hero">
          <span>Sof o‘zgarish</span>
          <b>
            {net >= 0 ? '+' : '−'}
            {fmt(Math.abs(net), dynCur)}
          </b>
          <span>
            Kirim: {fmt(sumIn, dynCur)} · Chiqim: {fmt(sumOut, dynCur)}
          </span>
        </div>

        <div className="card2">
          <svg viewBox="0 0 320 150" className="w-full h-auto">
            {buckets.map((b, i) => {
              const slot = 300 / Math.max(1, buckets.length);
              const x = 10 + i * slot;
              const bw = Math.max(6, slot * 0.34);
              const hIn = (b.inc / maxV) * 110;
              const hOut = (b.out / maxV) * 110;
              return (
                <g key={b.key}>
                  <rect x={x + slot * 0.12} y={125 - hIn} width={bw} height={hIn} rx={3} fill="#10b981" />
                  <rect x={x + slot * 0.12 + bw + 2} y={125 - hOut} width={bw} height={hOut} rx={3} fill="#f43f5e" />
                  <text x={x + slot / 2} y={142} textAnchor="middle" fontSize="9" fill="var(--mute)">
                    {b.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  }

  // Sub-view: Sof balans — 2-column Kirimlar (left) & Chiqimlar (right)
  if (sub === 'sof') {
    const baseOps = allOps
      .filter((o) => !o.x && cu(o) === cur)
      .filter((o) => inPeriod(isoFromOp(o.d), per, from, to))
      .filter((o) => {
        if (method === 'Naqd') return (o.m || 'Naqd') === 'Naqd';
        if (method === 'other') return (o.m || 'Naqd') !== 'Naqd';
        return true;
      })
      .sort((a, b) => isoFromOp(b.d).localeCompare(isoFromOp(a.d)));
    const inOps = baseOps.filter((o) => Number(o.a ?? 0) > 0);
    const outOps = baseOps.filter((o) => Number(o.a ?? 0) < 0);
    const inTotal = r2(inOps.reduce((s, o) => s + Number(o.a ?? 0), 0));
    const outTotal = r2(outOps.reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const netTotal = r2(inTotal - outTotal);

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSub('main')}>← Orqaga</button>
          <h1>Sof balans</h1>
          <span className="w-[38px]" />
        </div>

        <div className="hero" style={{ padding: '12px 14px' }}>
          <span>Sof balans ({PERIOD_LABELS[per]} · {cur})</span>
          <b className={netTotal >= 0 ? '' : 'd'} style={{ fontSize: 22 }}>{fmt(netTotal, cur)}</b>
          <div className="vs" style={{ marginTop: 4 }}>
            <span>↓ Kirim: <strong>{nf(inTotal)}</strong></span>
            <span>↑ Chiqim: <strong>{nf(outTotal)}</strong></span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 items-start">
          {/* LEFT COLUMN: Kirimlar ro‘yxati */}
          <div
            className="card2"
            style={{ marginBottom: 0, padding: '8px', borderColor: 'rgba(16,185,129,0.5)' }}
          >
            <div className="pb-1.5 mb-1.5" style={{ borderBottom: '1px solid var(--line)' }}>
              <b className="block text-[12.5px] g">↓ Kirimlar ({inOps.length})</b>
              <small className="g font-bold text-[11.5px]">+{fmt(inTotal, cur)}</small>
            </div>
            {inOps.length === 0 ? (
              <small className="block text-[11px] py-2">Kirim yo‘q</small>
            ) : (
              <div className="space-y-1">
                {inOps.map((o, i) => (
                  <button
                    key={`in-${o.docId}-${o.idx}-${i}`}
                    type="button"
                    className="bare w-full text-left rounded-lg p-1.5"
                    style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    onClick={() => openEditForm(o as RawOp & { docId: string; idx: number; loss?: number })}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <b className="text-[11.5px] truncate">{o.g || 'Kirim'}</b>
                      <b className="text-[11px] g shrink-0">+{nf(Number(o.a ?? 0))}</b>
                    </div>
                    <small className="block text-[10px] truncate text-[var(--mute)]">
                      {dmy(o.d || '').split(',')[0]} {o.c ? `· ${o.c}` : ''}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Chiqimlar ro‘yxati */}
          <div
            className="card2"
            style={{ marginBottom: 0, padding: '8px', borderColor: 'rgba(244,63,94,0.5)' }}
          >
            <div className="pb-1.5 mb-1.5" style={{ borderBottom: '1px solid var(--line)' }}>
              <b className="block text-[12.5px] d">↑ Chiqimlar ({outOps.length})</b>
              <small className="d font-bold text-[11.5px]">−{fmt(outTotal, cur)}</small>
            </div>
            {outOps.length === 0 ? (
              <small className="block text-[11px] py-2">Chiqim yo‘q</small>
            ) : (
              <div className="space-y-1">
                {outOps.map((o, i) => (
                  <button
                    key={`out-${o.docId}-${o.idx}-${i}`}
                    type="button"
                    className="bare w-full text-left rounded-lg p-1.5"
                    style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    onClick={() => openEditForm(o as RawOp & { docId: string; idx: number; loss?: number })}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <b className="text-[11.5px] truncate">{o.g || 'Chiqim'}</b>
                      <b className="text-[11px] d shrink-0">−{nf(Math.abs(Number(o.a ?? 0)))}</b>
                    </div>
                    <small className="block text-[10px] truncate text-[var(--mute)]">
                      {dmy(o.d || '').split(',')[0]} {o.c ? `· ${o.c}` : ''}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Main Kassa View
  const totalFlow = totals.inc + totals.out;
  const inPct = totalFlow > 0 ? (totals.inc / totalFlow) * 100 : 50;

  return (
    <div>
      <div className="top">
        <button type="button" className="round" onClick={() => setSub('dyn')} aria-label="Balans dinamikasi">
          📈
        </button>
        <h1>Kassa</h1>
        <button type="button" className="round" onClick={() => setSub('set')} aria-label="Kassa sozlamalari">
          ⚙️
        </button>
      </div>

      <div className="chips">
        <button type="button" className={cur === 'UZS' ? 'p' : ''} onClick={() => setCur('UZS')}>
          UZS
        </button>
        <button type="button" className={cur === 'USD' ? 'p' : ''} onClick={() => setCur('USD')}>
          USD
        </button>
      </div>

      <button type="button" className="rpb" onClick={() => onOpenReport('kassa')}>
        📄 Hisobotlar (PDF / Excel)
      </button>

      <div className="two mb-2">
        <button type="button" className="big blue" onClick={() => openNewForm(-1)}>
          + Chiqim
        </button>
        <button type="button" className="big green" onClick={() => openNewForm(1)}>
          + Kirim
        </button>
      </div>

      {/* Clickable Sof balans hero card — opens 2-column Kirimlar / Chiqimlar view */}
      <button
        type="button"
        className="hero herobtn my-2 w-full text-left"
        onClick={() => setSub('sof')}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span>Sof balans</span>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15">
            Ro‘yxat ›
          </span>
        </div>
        <b>{fmt(totals.bal, cur)}</b>
        <div className="versus">
          <u style={{ width: `${inPct}%` }} />
        </div>
        <div className="vs">
          <span>↓ Kirim: {nf(totals.inc)}</span>
          <span>↑ Chiqim: {nf(totals.out)}</span>
        </div>
      </button>

      <div className="tip">
        <i>{totals.bal >= 0 ? '✅' : '⚠️'}</i>
        <div>
          {totals.bal >= 0
            ? 'Kassa holati ijobiy. Xarajatlar nazorat ostida.'
            : 'Chiqim kirimdan ko‘p! Xarajatlarni qayta ko‘rib chiqing.'}
        </div>
      </div>

      <div className="sum">
        <button type="button" onClick={() => setSub('sum')}>
          🍩 Xulosa
          <b>Qayerga?</b>
        </button>
        <button type="button" onClick={() => setSub('loss')}>
          📉 Brak / Yo‘qotish
          <b className="d">{fmt(totals.totalLoss, cur)}</b>
        </button>
      </div>

      <button type="button" className="w-full mb-2 text-[13px] font-semibold" onClick={() => setPerOpen((v) => !v)}>
        📅 {PERIOD_LABELS[per]} ▾
      </button>
      {perOpen && (
        <div className="card2">
          <div className="chips wrap">
            {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map((k) => (
              <button key={k} type="button" className={per === k ? 'p' : ''} onClick={() => setPer(k)}>
                {PERIOD_LABELS[k]}
              </button>
            ))}
          </div>
          {per === 'custom' && (
            <div className="two">
              <label>
                Dan
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label>
                Gacha
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
          )}
        </div>
      )}

      <div className="chips">
        <button type="button" className={method === 'all' ? 'p' : ''} onClick={() => setMethod('all')}>
          Hammasi
        </button>
        <button type="button" className={method === 'Naqd' ? 'p' : ''} onClick={() => setMethod('Naqd')}>
          Naqd
        </button>
        <button type="button" className={method === 'other' ? 'p' : ''} onClick={() => setMethod('other')}>
          Boshqa
        </button>
      </div>

      <div className="chips wrap">
        <button type="button" className={tab === 'all' ? 'p' : ''} onClick={() => setTab('all')}>
          Barchasi
        </button>
        <button type="button" className={tab === 'out' ? 'p' : ''} onClick={() => setTab('out')}>
          Xarajatlar
        </button>
        <button type="button" className={tab === 'in' ? 'p' : ''} onClick={() => setTab('in')}>
          Kirimlar
        </button>
        <button type="button" className={tab === 'debt' ? 'p' : ''} onClick={() => setTab('debt')}>
          Qarzlar harakati
        </button>
      </div>

      {filteredOps.length === 0 ? (
        <div className="empty">Yozuv yo‘q</div>
      ) : (
        filteredOps.map((o, idx) => {
          const isIn = Number(o.a ?? 0) >= 0;
          const isLoss = Boolean((o as { loss?: number }).loss);
          return (
            <div key={`${o.docId}-${o.idx}-${idx}`} className="line">
              <button type="button" className="op" onClick={() => openEditForm(o as RawOp & { docId: string; idx: number; loss?: number })}>
                <div className="who">
                  <b>
                    <em className="dot" style={{ background: catColor(records, o.g || 'Boshqa') }} />
                    {o.g || 'Boshqa'}
                  </b>
                  <small>
                    {dmy(o.d || '')} · {o.m || 'Naqd'} {o.c ? `· ${o.c}` : ''}
                  </small>
                </div>
                <div className={`r ${isIn ? 'g' : 'd'}`}>
                  <b>
                    {isIn ? '+' : '−'}
                    {fmt(Math.abs(Number(o.a ?? 0)), cu(o))}
                  </b>
                </div>
              </button>
              <button
                type="button"
                className="trash"
                onClick={() => void handleDeleteOp(o.docId, o.idx, isLoss)}
                disabled={busy}
                aria-label="O‘chirish"
              >
                🗑
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
