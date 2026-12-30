import { useMemo, useState } from 'react';
import {
  PERS,
  akTotal,
  bal,
  cu,
  dmy,
  fmt,
  getOps,
  getPeopleByKind,
  getPersonalDoc,
  getProds,
  holat,
  isoFromOp,
  kassaAll,
  lossKassa,
  myVal,
  nf,
  r2,
  since,
  soldList,
  ymd,
  type Cur,
  type StatTab,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';
import { BarListCard, DonutChart } from './DonutChart';

interface ProfitLossViewProps {
  records: DaftarRecord[];
  onOpenPerson: (id: string) => void;
  onOpenReport: (key: 'all' | 'm' | 't' | 'x' | 'me' | 'stock') => void;
}

const KNOWN_OPS = ['dazmol upakovka', 'chok', 'averlo', 'dazmol', 'raspa', 'chiska', 'bichish', 'tugma', 'petlya', 'qadoq', 'upakovka', 'tikish'];

function parseWorkOp(comment: string | undefined): { opType: string; modelName: string; qty: number } {
  const raw = String(comment || '').trim();
  if (!raw) return { opType: 'Boshqa', modelName: 'Boshqa', qty: 1 };

  // Pattern: "Model (opType): qty × price" or "Model: qty × price"
  const mFull = raw.match(/^(.*?)\s*\(([^)]+)\)\s*:\s*([\d.]+)\s*×/);
  if (mFull) {
    return {
      modelName: mFull[1].trim() || 'Boshqa',
      opType: normalizeOpName(mFull[2].trim()),
      qty: Number(mFull[3]) || 1,
    };
  }
  const mShort = raw.match(/^(.*?)\s*:\s*([\d.]+)\s*×/);
  const qty = mShort ? Number(mShort[2]) || 1 : 1;
  const base = (mShort ? mShort[1] : raw).trim();
  const lower = base.toLowerCase();
  const matched = KNOWN_OPS.find((k) => lower.includes(k));
  if (matched) {
    return { modelName: base, opType: capitalize(matched), qty };
  }
  return { modelName: base, opType: 'Umumiy', qty };
}

function normalizeOpName(s: string): string {
  const lower = s.toLowerCase();
  const matched = KNOWN_OPS.find((k) => lower.includes(k));
  if (matched) return capitalize(matched);
  return capitalize(s.split(',')[0].trim() || 'Boshqa');
}

function capitalize(s: string): string {
  if (!s) return s;
  return s[0].toUpperCase() + s.slice(1);
}

export function ProfitLossView({
  records,
  onOpenPerson,
  onOpenReport,
}: ProfitLossViewProps) {
  const [tab, setTab] = useState<StatTab>('f');
  const [cur, setCur] = useState<Cur>('UZS');
  const [subFilter, setSubFilter] = useState<'debt' | 'adv' | 'all'>('debt');
  const [sortBy, setSortBy] = useState<'val' | 'name'>('val');
  const [per, setPer] = useState('month');
  const [showKirim, setShowKirim] = useState(false);
  const [showSofDetail, setShowSofDetail] = useState(false);
  const [showTafovut, setShowTafovut] = useState(false);
  const [tafMonth, setTafMonth] = useState(ymd().slice(0, 7));
  const [openTafOp, setOpenTafOp] = useState<string | null>(null);

  // Stock alerts accordion
  const [openAlert, setOpenAlert] = useState<'out' | 'low' | 'dead' | null>(null);

  const h = useMemo(() => holat(records), [records]);
  const prods = useMemo(() => getProds(records), [records]);
  const sold = useMemo(() => soldList(records), [records]);
  const customers = useMemo(() => getPeopleByKind(records, 'm'), [records]);
  const suppliers = useMemo(() => getPeopleByKind(records, 't'), [records]);
  const workers = useMemo(() => getPeopleByKind(records, 'x'), [records]);
  const personal = useMemo(() => getPersonalDoc(records), [records]);
  const allKas = useMemo(() => kassaAll(records), [records]);
  const losses = useMemo(() => lossKassa(records), [records]);

  const inPer = (d: string | undefined) => {
    const s = since(per);
    if (!s) return true;
    return isoFromOp(d).slice(0, 10) >= s;
  };

  // Sub-view: Sof holat tahlili (#6)
  if (showSofDetail) {
    const sellVal = Math.round(prods.reduce((s, p) => s + p.q * (p.s || 0), 0));
    const assetsTotal = r2(h.mj + sellVal + h.ak + h.kas + h.hand);
    const assetsCostTotal = h.have;
    const debtsTotal = h.debt;
    const sofAtSell = r2(assetsTotal - debtsTotal);
    const sofAtCost = h.own;
    const maxSide = Math.max(1, assetsTotal, debtsTotal);

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setShowSofDetail(false)}>← Orqaga</button>
          <h1>Sof holat tahlili</h1>
          <span className="w-[38px]" />
        </div>

        <div className="hero">
          <span>Sof holat (tan narx bo‘yicha)</span>
          <b className={sofAtCost >= 0 ? '' : 'd'}>{fmt(sofAtCost)}</b>
          <span>Sotuv narxi bilan hisoblansa: {fmt(sofAtSell)}</span>
        </div>

        {/* Comparison visual bar */}
        <div className="card2">
          <b className="block mb-2 text-[13.5px]">Boringiz va Qarzingiz taqqoslash</b>
          <div className="mb-2.5">
            <div className="kv" style={{ padding: '2px 0' }}>
              <span className="g font-semibold">Boringiz (sotuv narxda)</span>
              <b className="g">{fmt(assetsTotal)}</b>
            </div>
            <div className="h-3.5 rounded-full bg-[var(--line)] overflow-hidden">
              <div className="h-full rounded-full bg-[#10b981]" style={{ width: `${(assetsTotal / maxSide) * 100}%` }} />
            </div>
          </div>
          <div className="mb-2.5">
            <div className="kv" style={{ padding: '2px 0' }}>
              <span className="v font-semibold">Boringiz (tan narxda)</span>
              <b className="v">{fmt(assetsCostTotal)}</b>
            </div>
            <div className="h-3.5 rounded-full bg-[var(--line)] overflow-hidden">
              <div className="h-full rounded-full bg-[#6a35e8]" style={{ width: `${(assetsCostTotal / maxSide) * 100}%` }} />
            </div>
          </div>
          <div>
            <div className="kv" style={{ padding: '2px 0' }}>
              <span className="d font-semibold">Berilishi keraklar (Ta’minot + Xodim)</span>
              <b className="d">{fmt(debtsTotal)}</b>
            </div>
            <div className="h-3.5 rounded-full bg-[var(--line)] overflow-hidden">
              <div className="h-full rounded-full bg-[#f43f5e]" style={{ width: `${(debtsTotal / maxSide) * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="sec">Boringiz (Aktivlar)</div>
        <div className="card2 space-y-1">
          <div className="kv"><span>👥 Mijozlardan keladigan</span><b className="g">{fmt(h.mj)}</b></div>
          <div className="kv"><span>📦 Mahsulot (sotuv narxda)</span><b className="v">{fmt(sellVal)}</b></div>
          <div className="kv"><span>📦 Mahsulot (tan narxda)</span><b>{fmt(h.sk)}</b></div>
          <div className="kv"><span>🧵 Aksessuarlar</span><b>{fmt(h.ak)}</b></div>
          <div className="kv"><span>🏦 Kassa qoldig‘i</span><b className={h.kas >= 0 ? 'g' : 'd'}>{fmt(h.kas)}</b></div>
          <div className="kv"><span>👛 Shaxsiy qo‘lda</span><b>{fmt(h.hand)}</b></div>
          <div className="kv" style={{ borderTop: '1px dashed var(--line)' }}>
            <b>Jami (sotuv bilan)</b>
            <b className="g">{fmt(assetsTotal)}</b>
          </div>
        </div>

        <div className="sec">Berilishi keraklar (Majburiyatlar)</div>
        <div className="card2 space-y-1">
          <div className="kv"><span>🚚 Ta’minotchilarga qarz</span><b className="d">{fmt(h.tm)}</b></div>
          <div className="kv"><span>👷 Xodimlarga oylik</span><b className="d">{fmt(h.xd)}</b></div>
          <div className="kv" style={{ borderTop: '1px dashed var(--line)' }}>
            <b>Jami berilishi kerak</b>
            <b className="d">{fmt(debtsTotal)}</b>
          </div>
        </div>

        <div className="card2" style={{ border: `1.5px solid ${sofAtCost >= 0 ? '#10b981' : '#f43f5e'}` }}>
          <div className="kv">
            <b>Sof natija (tan narxda)</b>
            <b className={sofAtCost >= 0 ? 'g' : 'd'}>{fmt(sofAtCost)}</b>
          </div>
          <div className="kv">
            <b>Sof natija (sotuv narxda)</b>
            <b className={sofAtSell >= 0 ? 'g' : 'd'}>{fmt(sofAtSell)}</b>
          </div>
          <small className="mt-1">
            {sofAtSell >= 0
              ? 'Boringiz barcha qarzlar va xodim oyliklarini yopishga to‘liq yetadi.'
              : 'Qarzlar jami aktivlaringizdan ko‘p — naqd tushumni oshirish va xarajatni kamaytirish tavsiya etiladi.'}
          </small>
        </div>

        <DonutChart
          title="Aktivlar tarkibi (sotuv narxda)"
          items={[
            { label: 'Mijozlar', value: Math.max(0, h.mj), color: '#10b981' },
            { label: 'Mahsulot', value: Math.max(0, sellVal), color: '#6a35e8' },
            { label: 'Kassa', value: Math.max(0, h.kas), color: '#2f6fe0' },
            { label: 'Aksessuar', value: Math.max(0, h.ak), color: '#d946a8' },
            { label: 'Shaxsiy', value: Math.max(0, h.hand), color: '#d97706' },
          ]}
        />
      </div>
    );
  }

  // Sub-view: Oylik tafovut (#15)
  if (showTafovut) {
    const opsAgg = new Map<string, { qty: number; sum: number; workers: Map<string, number> }>();
    const workerAgg = new Map<string, { ops: Map<string, number>; sum: number; qty: number }>();

    workers.forEach((w) => {
      const wName = w.n || 'Xodim';
      getOps(w).forEach((o) => {
        if (o.x || cu(o) !== 'UZS' || o.fine || o.fp || o.av || o.avq) return;
        const amt = Number(o.a ?? 0);
        if (amt <= 0) return;
        const ym = isoFromOp(o.d).slice(0, 7);
        if (tafMonth && ym !== tafMonth) return;

        const parsed = parseWorkOp(o.c);
        const curOp = opsAgg.get(parsed.opType) || { qty: 0, sum: 0, workers: new Map() };
        curOp.qty = r2(curOp.qty + parsed.qty);
        curOp.sum = r2(curOp.sum + amt);
        curOp.workers.set(wName, r2((curOp.workers.get(wName) || 0) + parsed.qty));
        opsAgg.set(parsed.opType, curOp);

        const curW = workerAgg.get(wName) || { ops: new Map(), sum: 0, qty: 0 };
        curW.qty = r2(curW.qty + parsed.qty);
        curW.sum = r2(curW.sum + amt);
        curW.ops.set(parsed.opType, r2((curW.ops.get(parsed.opType) || 0) + parsed.qty));
        workerAgg.set(wName, curW);
      });
    });

    const sortedOps = [...opsAgg.entries()].sort((a, b) => b[1].qty - a[1].qty);
    const maxOpQty = sortedOps[0]?.[1].qty || 0;
    const minOpQty = sortedOps.length ? sortedOps[sortedOps.length - 1][1].qty : 0;
    const totalPieces = r2(sortedOps.reduce((s, [, v]) => s + v.qty, 0));
    const laggingOps = sortedOps
      .map(([name, v]) => ({ name, qty: v.qty, sum: v.sum, gap: r2(maxOpQty - v.qty) }))
      .filter((x) => x.gap > 0);
    const topOp = sortedOps[0] ? { name: sortedOps[0][0], qty: sortedOps[0][1].qty } : null;

    // Pairwise differences between top operations
    const diffs: Array<{ a: string; b: string; diff: number; aQty: number; bQty: number }> = [];
    for (let i = 0; i < sortedOps.length; i++) {
      for (let j = i + 1; j < sortedOps.length; j++) {
        diffs.push({
          a: sortedOps[i][0],
          b: sortedOps[j][0],
          aQty: sortedOps[i][1].qty,
          bQty: sortedOps[j][1].qty,
          diff: r2(sortedOps[i][1].qty - sortedOps[j][1].qty),
        });
      }
    }

    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setShowTafovut(false)}>← Orqaga</button>
          <h1>Oylik tafovut</h1>
          <span className="w-[38px]" />
        </div>

        <label>
          Oy tanlang
          <input type="month" value={tafMonth} onChange={(e) => setTafMonth(e.target.value)} />
        </label>

        <div className="kpis">
          <div><small>Ish turlari</small><b>{sortedOps.length} xil</b></div>
          <div><small>Jami bajarildi</small><b className="v">{nf(totalPieces)} dona</b></div>
          <div><small>Eng ko‘p</small><b className="g">{topOp ? `${topOp.name} (${nf(topOp.qty)})` : '—'}</b></div>
          <div><small>Maksimal farq</small><b className={maxOpQty - minOpQty > 0 ? 'd' : 'g'}>{nf(r2(maxOpQty - minOpQty))} dona</b></div>
        </div>

        {sortedOps.length === 0 ? (
          <div className="empty">Bu oyda ish yozuvlari topilmadi</div>
        ) : (
          <>
            {/* 1 row per work type aggregating all workers */}
            <div className="sec">Ish turlari (hamma xodimlar jamlangan)</div>
            <div className="card2" style={{ padding: '4px 10px' }}>
              {sortedOps.map(([opName, v], idx) => {
                const isExpanded = openTafOp === opName;
                const workerEntries = [...v.workers.entries()].sort((a, b) => b[1] - a[1]);
                return (
                  <div
                    key={opName}
                    style={{
                      borderBottom: idx < sortedOps.length - 1 ? '1px solid var(--line)' : 'none',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenTafOp(isExpanded ? null : opName)}
                      className="w-full flex items-center justify-between gap-2 text-left"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: '10px 2px',
                        minHeight: 44,
                        boxShadow: 'none',
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <b className="text-[14px] v truncate">{opName}</b>
                        <small style={{ color: 'var(--mute)', whiteSpace: 'nowrap' }}>
                          {workerEntries.length} xodim {isExpanded ? '▾' : '▸'}
                        </small>
                      </span>
                      <span className="text-right shrink-0">
                        <b className="text-[14.5px]">{nf(v.qty)} dona</b>
                        <small className="block" style={{ color: 'var(--mute)', fontSize: 11 }}>
                          {fmt(v.sum)}
                        </small>
                      </span>
                    </button>
                    {isExpanded && (
                      <div className="pb-2.5 pl-3 pr-1 space-y-1">
                        {workerEntries.map(([wn, q]) => (
                          <div key={wn} className="kv" style={{ padding: '2px 0' }}>
                            <small>{wn}</small>
                            <small className="font-bold text-[var(--ink)]">{nf(q)} dona</small>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Total counts grid for every work type */}
            <div className="sec">Umumiy sonlar (barcha ishlar)</div>
            <div
              className="grid gap-2 mb-2.5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}
            >
              {sortedOps.map(([opName, v]) => {
                const gap = r2(maxOpQty - v.qty);
                return (
                  <div
                    key={opName}
                    className="card2"
                    style={{
                      marginBottom: 0,
                      padding: '8px 10px',
                      borderColor: gap > 0 ? 'rgba(244,63,94,0.45)' : 'rgba(16,185,129,0.45)',
                    }}
                  >
                    <small className="block truncate" style={{ fontSize: 11.5 }}>{opName}</small>
                    <b className={`block text-[15px] ${gap > 0 ? 'd' : 'g'}`}>{nf(v.qty)} dona</b>
                  </div>
                );
              })}
              <div
                className="card2"
                style={{
                  marginBottom: 0,
                  padding: '8px 10px',
                  borderColor: 'rgba(106,53,232,0.55)',
                }}
              >
                <small className="block" style={{ fontSize: 11.5 }}>Jami barchasi</small>
                <b className="block text-[15px] v">{nf(totalPieces)} dona</b>
              </div>
            </div>

            {/* Exact discrepancy statistics */}
            <div className="card2">
              <b className="block mb-2 text-[13.5px]">📊 Aniq tafovut statistikasi</b>
              {sortedOps.map(([opName, v]) => {
                const gap = r2(maxOpQty - v.qty);
                const pct = maxOpQty > 0 ? Math.min(100, Math.round((v.qty / maxOpQty) * 100)) : 0;
                return (
                  <div key={opName} className="mb-2.5 last:mb-0">
                    <div className="kv" style={{ padding: '2px 0' }}>
                      <span>
                        <b>{opName}</b>{' '}
                        <small>({nf(v.qty)} dona)</small>
                      </span>
                      <b className={gap === 0 ? 'g' : 'd'} style={{ fontSize: 12.5 }}>
                        {gap === 0 ? '✓ Teng (0 farq)' : `−${nf(gap)} dona kam`}
                      </b>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: gap === 0 ? '#10b981' : '#f43f5e',
                        }}
                      />
                    </div>
                  </div>
                );
              })}

              <div
                className="mt-3 p-2.5 rounded-xl text-[12.5px]"
                style={{
                  background: laggingOps.length > 0 ? 'rgba(244,63,94,0.12)' : 'rgba(16,185,129,0.12)',
                  border: `1px solid ${laggingOps.length > 0 ? 'rgba(244,63,94,0.35)' : 'rgba(16,185,129,0.35)'}`,
                }}
              >
                {laggingOps.length > 0 ? (
                  <>
                    <b className="d block mb-0.5">Qaysi ish farq qilyapti:</b>
                    <span>
                      Eng ko‘p bajarilgan: <b>{topOp?.name}</b> ({nf(topOp?.qty || 0)} dona).{' '}
                      Kamroq ishlar:{' '}
                      <b>{laggingOps.map((x) => `${x.name} (−${nf(x.gap)})`).join(', ')}</b>.
                    </span>
                  </>
                ) : (
                  <b className="g">✓ Barcha ish turlari teng bajarilgan ({nf(maxOpQty)} dona).</b>
                )}
              </div>
            </div>

            {diffs.length > 0 && (
              <details className="card2">
                <summary className="cursor-pointer font-semibold text-[13px]">
                  Juftlik bo‘yicha taqqoslash ({diffs.length})
                </summary>
                <div className="mt-1.5">
                  {diffs.map((d, i) => (
                    <div
                      key={i}
                      className="kv"
                      style={{
                        borderBottom: i < diffs.length - 1 ? '1px solid var(--line)' : 'none',
                        padding: '6px 0',
                      }}
                    >
                      <span>
                        <b>{d.a}</b> ({nf(d.aQty)}) ↔ <b>{d.b}</b> ({nf(d.bQty)})
                      </span>
                      <b className={d.diff === 0 ? 'g' : 'd'}>
                        {d.diff === 0 ? 'Teng' : `${d.diff > 0 ? '+' : ''}${nf(d.diff)} ta farq`}
                      </b>
                    </div>
                  ))}
                </div>
              </details>
            )}

            <details className="card2">
              <summary className="cursor-pointer font-semibold text-[13px]">
                Xodimlar kesimida ({workerAgg.size})
              </summary>
              <div className="mt-2 space-y-2">
                {[...workerAgg.entries()].sort((a, b) => b[1].qty - a[1].qty).map(([wn, wv]) => (
                  <div
                    key={wn}
                    style={{ borderBottom: '1px solid var(--line)', paddingBottom: 6 }}
                  >
                    <div className="kv" style={{ padding: '2px 0' }}>
                      <b>{wn}</b>
                      <b className="g">{nf(wv.qty)} dona · {fmt(wv.sum)}</b>
                    </div>
                    <small>
                      {[...wv.ops.entries()].map(([op, q]) => `${op}: ${nf(q)}`).join(' · ')}
                    </small>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}
      </div>
    );
  }

  // Sub-view: Kirimlar tarixi (under Mahsulot tab)
  if (showKirim) {
    const kirims = records
      .filter((r) => r.k === 'i' || r.id.startsWith('kirim-'))
      .flatMap((doc) => getOps(doc))
      .sort((a, b) => isoFromOp(b.d).localeCompare(isoFromOp(a.d)));
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setShowKirim(false)}>← Orqaga</button>
          <h1>Kirimlar tarixi</h1>
          <span className="w-[38px]" />
        </div>
        {kirims.length === 0 ? (
          <div className="empty">Kirimlar yo‘q</div>
        ) : (
          kirims.map((k, i) => (
            <div key={i} className="op">
              <div className="who">
                <b>{k.n || 'Yuk'}</b>
                <small>{dmy(k.d || '')} {k.sup ? `· ${k.sup}` : ''}</small>
              </div>
              <div className="r">
                <b className="g">+{k.q} ta</b>
                <small>{fmt(Number(k.c ?? 0))}</small>
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  return (
    <div>
      <h1>Foyda–Ziyon</h1>

      <div className="chips wrap">
        {([
          ['f', 'Umumiy'],
          ['k', 'Kassa'],
          ['m', 'Mijozlar'],
          ['t', 'Ta’minotchilar'],
          ['me', 'Shaxsiy'],
          ['x', 'Xodimlar'],
          ['p', 'Mahsulot'],
        ] as Array<[StatTab, string]>).map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? 'p' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="rpb"
        onClick={() => onOpenReport(tab === 'f' || tab === 'k' ? 'all' : tab === 'p' ? 'stock' : tab)}
      >
        📄 Hisobotlar (PDF / Excel)
      </button>

      {/* UMUMIY */}
      {tab === 'f' && (() => {
        const diff = h.mj - h.tm - h.xd;
        const sellVal = Math.round(prods.reduce((s, p) => s + p.q * (p.s || 0), 0));
        const assetsPlus = h.mj + sellVal + h.ak + h.kas + h.hand;
        const mjShare = assetsPlus + h.tm + h.xd > 0 ? (h.mj / (h.mj + h.tm + h.xd || 1)) * 100 : 50;
        const topDebtors = [...customers]
          .map((p) => ({ p, v: bal(p, 'UZS') }))
          .filter((x) => x.v > 0)
          .sort((a, b) => b.v - a.v)
          .slice(0, 5);
        const topCreditors = [...suppliers]
          .map((p) => ({ p, v: bal(p, 'UZS') }))
          .filter((x) => x.v > 0)
          .sort((a, b) => b.v - a.v)
          .slice(0, 5);

        // Dynamic Xulosa recommendations (#7)
        const monthKas = allKas.filter((o) => !o.x && cu(o) === 'UZS' && isoFromOp(o.d).slice(0, 7) === ymd().slice(0, 7));
        const monthKasIn = r2(monthKas.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
        const monthKasOut = r2(monthKas.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
        const monthBrak = r2(losses.filter((o) => isoFromOp(o.d).slice(0, 7) === ymd().slice(0, 7)).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
        const sold30 = new Set(sold.filter((s) => s.d.slice(0, 10) >= since('d30')).map((s) => s.n));
        const deadCount = prods.filter((p) => p.q > 0 && !sold30.has(p.n)).length;

        const tips: Array<{ icon: string; tone: 'ok' | 'warn' | 'bad'; title: string; body: string }> = [];
        let score = 70;

        if (h.own >= 0) {
          score += 12;
          tips.push({
            icon: '✅',
            tone: 'ok',
            title: 'Umumiy balans ijobiy',
            body: `Sof holatingiz +${fmt(h.own)}. Barcha aktivlaringiz qarz va oyliklarni yopib, ustiga zaxira qoldiradi.`,
          });
        } else {
          score -= 22;
          tips.push({
            icon: '🚨',
            tone: 'bad',
            title: 'Majburiyatlar aktivlardan ko‘p',
            body: `Hozirda ${fmt(Math.abs(h.own))} taqchillik bor. Ombordagi tovarlarni tezroq sotib naqd pulga aylantiring.`,
          });
        }

        if (h.mj > 0 && h.tm > 0) {
          const ratio = Math.round((h.mj / h.tm) * 100);
          if (ratio >= 100) {
            score += 6;
            tips.push({
              icon: '💰',
              tone: 'ok',
              title: 'Mijoz qarzlari yetarli',
              body: `Mijozlardan keladigan pul (${fmt(h.mj)}) ta’minot qarzining ${ratio}% qismini qoplaydi.`,
            });
          } else {
            score -= 8;
            tips.push({
              icon: '⚠️',
              tone: 'warn',
              title: 'Qarz yig‘ishni tezlashtiring',
              body: `Ta’minotchilarga qarz (${fmt(h.tm)}) mijozlar qarzidan (${fmt(h.mj)}) katta. Eng katta qarzdorlardan to‘lov olishni boshlang.`,
            });
          }
        }

        if (monthKasOut > monthKasIn && monthKasOut > 0) {
          score -= 10;
          tips.push({
            icon: '📉',
            tone: 'warn',
            title: 'Shu oy xarajat kirimdan ko‘p',
            body: `Kassa chiqimi (${fmt(monthKasOut)}) kirimdan (${fmt(monthKasIn)}) oshgan. “Kassa” bo‘limida nimaga ko‘p sarflaganingizni ko‘ring.`,
          });
        }

        if (monthBrak > 0) {
          score -= Math.min(10, Math.round((monthBrak / Math.max(1, monthKasIn || 1000000)) * 20));
          tips.push({
            icon: '🧩',
            tone: 'warn',
            title: 'Brak va yo‘qotishlar nazorati',
            body: `Shu oyda ${fmt(monthBrak)} brak/yo‘qotish yozilgan. Kassa → Brak bo‘limida sabablarini tahlil qiling.`,
          });
        }

        if (deadCount > 0) {
          score -= 5;
          tips.push({
            icon: '📦',
            tone: 'warn',
            title: `${deadCount} xil tovar 30 kundan beri sotilmagan`,
            body: 'Mijozlarga chegirma yoki ulgurji aksiya taklif qilib, muzlab qolgan mablag‘ni aylanmaga qaytaring.',
          });
        }

        if (h.xd > 0) {
          tips.push({
            icon: '👷',
            tone: h.kas >= h.xd ? 'ok' : 'warn',
            title: 'Xodimlar oyligi',
            body:
              h.kas >= h.xd
                ? `Xodimlarga ${fmt(h.xd)} kerak — kassadagi pul yetarli.`
                : `Xodimlarga ${fmt(h.xd)} berilishi kerak, lekin kassada ${fmt(h.kas)} bor. To‘lov rejasini oldindan belgilang.`,
          });
        }

        const health = Math.max(10, Math.min(100, score));
        const healthColor = health >= 75 ? '#10b981' : health >= 50 ? '#f59e0b' : '#f43f5e';

        return (
          <>
            {/* Compact clickable Sof holat card (#6) */}
            <button
              type="button"
              className="hero herobtn"
              style={{ padding: '12px 14px' }}
              onClick={() => setShowSofDetail(true)}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="text-left min-w-0">
                  <span style={{ fontSize: 11.5 }}>Sof holat (boringiz – qarzingiz)</span>
                  <b style={{ fontSize: 21, lineHeight: 1.2 }}>{fmt(h.own)}</b>
                </div>
                <span className="text-[11.5px] font-bold px-2.5 py-1 rounded-full bg-white/15 shrink-0">
                  Tahlil ›
                </span>
              </div>
              <div className="versus mt-2" style={{ height: 6 }}>
                <u style={{ width: `${Math.min(100, Math.max(0, mjShare))}%` }} />
              </div>
              <div className="vs" style={{ fontSize: 11, marginTop: 4 }}>
                <span>Mijoz: <strong>{nf(h.mj)}</strong></span>
                <span>Ta’m + Xodim: <strong>{nf(h.tm + h.xd)}</strong></span>
              </div>
            </button>

            <div className="sec">Boringiz</div>
            <div className="asset"><i>👛</i><div><span>Shaxsiy qo‘lda</span><b>{fmt(h.hand)}</b></div></div>
            <div className="asset"><i>🏦</i><div><span>Kassa qoldig‘i</span><b>{fmt(h.kas)}</b></div></div>
            <div className="asset"><i>👥</i><div><span>Mijozlar qarzi</span><b className="g">{fmt(h.mj)}</b></div></div>
            <div className="asset"><i>📦</i><div><span>Ombor (tan narxda)</span><b>{fmt(h.sk)}</b></div></div>
            <div className="asset"><i>🧵</i><div><span>Aksessuarlar</span><b>{fmt(h.ak)}</b></div></div>

            <DonutChart
              title="Boringiz qayerda turibdi"
              items={[
                { label: 'Shaxsiy', value: Math.max(0, h.hand), color: '#10b981' },
                { label: 'Kassa', value: Math.max(0, h.kas), color: '#2f6fe0' },
                { label: 'Mijozlar', value: Math.max(0, h.mj), color: '#6a35e8' },
                { label: 'Ombor', value: Math.max(0, h.sk), color: '#d97706' },
                { label: 'Aksessuar', value: Math.max(0, h.ak), color: '#d946a8' },
              ]}
            />

            <div className="sec">Qarzingiz</div>
            <div className="asset"><i>🚚</i><div><span>Ta’minotchilarga qarz</span><b className="d">{fmt(h.tm)}</b></div></div>
            <div className="asset"><i>👷</i><div><span>Xodimlarga oylik</span><b className="d">{fmt(h.xd)}</b></div></div>

            <BarListCard
              title="Top 5 qarzdor mijoz"
              items={topDebtors.map(({ p, v }) => ({ label: p.n || '', value: v, color: '#10b981' }))}
              onItemClick={(name) => {
                const found = customers.find((c) => c.n === name);
                if (found) onOpenPerson(found.id);
              }}
            />

            <BarListCard
              title="Top 5 ta’minotchi qarz"
              items={topCreditors.map(({ p, v }) => ({ label: p.n || '', value: v, color: '#f43f5e' }))}
              onItemClick={(name) => {
                const found = suppliers.find((c) => c.n === name);
                if (found) onOpenPerson(found.id);
              }}
            />

            {/* Upgraded dynamic Xulosa (#7) */}
            <div className="sec">Xulosa va tavsiyalar</div>
            <div className="card2" style={{ border: `1.5px solid ${healthColor}` }}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <b className="text-[14px]">Biznes salomatligi</b>
                  <small>{diff >= 0 ? 'Barqaror o‘sish zonasi' : 'Diqqat talab etiladi'}</small>
                </div>
                <b className="text-[22px]" style={{ color: healthColor }}>{health}/100</b>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden mb-2.5">
                <div className="h-full rounded-full" style={{ width: `${health}%`, background: healthColor }} />
              </div>
              <div className="space-y-2">
                {tips.map((t, i) => (
                  <div
                    key={i}
                    className="rounded-xl p-2.5 flex items-start gap-2"
                    style={{
                      background:
                        t.tone === 'ok'
                          ? 'rgba(16, 185, 129, 0.1)'
                          : t.tone === 'bad'
                            ? 'rgba(244, 63, 94, 0.1)'
                            : 'rgba(245, 158, 11, 0.1)',
                      border: `1px solid ${
                        t.tone === 'ok' ? 'rgba(16,185,129,0.35)' : t.tone === 'bad' ? 'rgba(244,63,94,0.35)' : 'rgba(245,158,11,0.35)'
                      }`,
                    }}
                  >
                    <span className="text-[16px] leading-none mt-0.5">{t.icon}</span>
                    <div className="min-w-0">
                      <b className="block text-[12.5px]">{t.title}</b>
                      <small className="block text-[11.5px] leading-snug">{t.body}</small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        );
      })()}

      {/* KASSA STATISTIKA (#11) */}
      {tab === 'k' && (() => {
        const ops = allKas.filter((o) => !o.x && cu(o) === 'UZS' && inPer(o.d));
        const totalIn = r2(ops.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
        const totalOut = r2(ops.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
        const netKas = r2(totalIn - totalOut);
        const brakSum = r2(
          losses.filter((o) => inPer(o.d)).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0),
        );

        const activeDays = new Set(ops.map((o) => isoFromOp(o.d).slice(0, 10))).size || 1;
        const avgDailyOut = Math.round(totalOut / activeDays);

        const expByCat = new Map<string, number>();
        const incByCat = new Map<string, number>();
        const byMethod = new Map<string, number>();
        const byMonth = new Map<string, { in: number; out: number }>();

        ops.forEach((o) => {
          const amt = Number(o.a ?? 0);
          const cat = o.g || 'Boshqa';
          const meth = o.m || 'Naqd';
          const ym = isoFromOp(o.d).slice(0, 7) || '—';

          if (amt >= 0) incByCat.set(cat, r2((incByCat.get(cat) || 0) + amt));
          else expByCat.set(cat, r2((expByCat.get(cat) || 0) + Math.abs(amt)));

          byMethod.set(meth, r2((byMethod.get(meth) || 0) + Math.abs(amt)));

          const curM = byMonth.get(ym) || { in: 0, out: 0 };
          if (amt >= 0) curM.in += amt;
          else curM.out += Math.abs(amt);
          byMonth.set(ym, curM);
        });

        const expCats = [...expByCat.entries()].sort((a, b) => b[1] - a[1]);
        const incCats = [...incByCat.entries()].sort((a, b) => b[1] - a[1]);
        const topCat = expCats[0];
        const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
        const maxM = Math.max(1, ...months.flatMap(([, v]) => [v.in, v.out]));

        const topExpenses = [...ops]
          .filter((o) => Number(o.a ?? 0) < 0)
          .sort((a, b) => Number(a.a ?? 0) - Number(b.a ?? 0))
          .slice(0, 5);

        const savdoMargin = r2(
          ops
            .filter((o) => o.g === 'Savdo' && Number(o.a ?? 0) > 0)
            .reduce((s, o) => s + Number(o.a ?? 0), 0),
        );

        const methodColors: Record<string, string> = {
          Naqd: '#10b981',
          Karta: '#2f6fe0',
          'O‘tkazma': '#6a35e8',
          Nasiya: '#f59e0b',
        };

        return (
          <>
            <div className="chips wrap">
              {PERS.map(([k, label]) => (
                <button key={k} type="button" className={per === k ? 'p' : ''} onClick={() => setPer(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="hero">
              <span>Kassa sof natijasi ({PERS.find(([k]) => k === per)?.[1]})</span>
              <b className={netKas >= 0 ? '' : 'd'}>{fmt(netKas)}</b>
              <span>Kiritilgan: {nf(totalIn)} · Sarflangan: {nf(totalOut)}</span>
            </div>

            <div className="kpis">
              <div><small>Jami kiritildi</small><b className="g">{fmt(totalIn)}</b></div>
              <div><small>Jami sarflandi</small><b className="d">{fmt(totalOut)}</b></div>
              <div><small>O‘rtacha kunlik chiqim</small><b>{fmt(avgDailyOut)}</b></div>
              <div><small>Savdo marjasi</small><b className="v">{fmt(savdoMargin)}</b></div>
              <div><small>Brak / yo‘qotish</small><b className="d">{fmt(brakSum)}</b></div>
              <div><small>Operatsiyalar</small><b>{ops.length} ta</b></div>
            </div>

            {topCat && (
              <div className="best tr">
                <small>Eng ko‘p nimaga sarfladim</small>
                <b>💸 {topCat[0]} · {fmt(topCat[1])} ({totalOut > 0 ? Math.round((topCat[1] / totalOut) * 100) : 0}%)</b>
              </div>
            )}

            <DonutChart
              title="Kirim vs Chiqim vs Brak"
              items={[
                { label: 'Kirim', value: totalIn, color: '#10b981' },
                { label: 'Xarajat', value: Math.max(0, totalOut - brakSum), color: '#f43f5e' },
                { label: 'Brak', value: brakSum, color: '#f59e0b' },
              ]}
            />

            <DonutChart
              title="Nimaga ko‘p sarfladim (tarkib)"
              items={expCats.slice(0, 6).map(([label, value]) => ({ label, value }))}
            />

            <BarListCard
              title="Xarajat kategoriyalari"
              items={expCats.map(([label, value]) => ({
                label,
                value,
                color: '#f43f5e',
                display: `${nf(value)} (${totalOut > 0 ? Math.round((value / totalOut) * 100) : 0}%)`,
              }))}
            />

            <BarListCard
              title="Kirim manbalari"
              items={incCats.map(([label, value]) => ({
                label,
                value,
                color: '#10b981',
                display: `${nf(value)} (${totalIn > 0 ? Math.round((value / totalIn) * 100) : 0}%)`,
              }))}
            />

            <DonutChart
              title="To‘lov turlari bo‘yicha"
              items={[...byMethod.entries()].map(([label, value]) => ({
                label,
                value,
                color: methodColors[label] || '#6a35e8',
              }))}
            />

            <div className="card2">
              <b className="block mb-2">Oylar bo‘yicha kirim / chiqim</b>
              {months.length === 0 ? (
                <small>Yozuv yo‘q</small>
              ) : (
                months.map(([ym, v]) => (
                  <div key={ym} className="mb-2.5">
                    <div className="kv" style={{ padding: '1px 0' }}>
                      <b>{ym}</b>
                      <small><span className="g">+{nf(v.in)}</span> · <span className="d">-{nf(v.out)}</span></small>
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

            {topExpenses.length > 0 && (
              <div className="card2">
                <b className="block mb-2">Eng katta 5 ta chiqim</b>
                {topExpenses.map((o, i) => (
                  <div key={i} className="kv" style={{ borderBottom: i < topExpenses.length - 1 ? '1px solid var(--line)' : 'none', padding: '6px 0' }}>
                    <div className="min-w-0 pr-2">
                      <b className="block text-[12.5px] truncate">{o.c || o.g || 'Chiqim'}</b>
                      <small>{dmy(o.d || '')} · {o.g || 'Boshqa'}</small>
                    </div>
                    <b className="d shrink-0">−{nf(Math.abs(Number(o.a ?? 0)))}</b>
                  </div>
                ))}
              </div>
            )}
          </>
        );
      })()}

      {/* MIJOZLAR (#8, #9) / TA'MINOTCHILAR (#10) */}
      {(tab === 'm' || tab === 't') && (() => {
        const list = tab === 'm' ? customers : suppliers;
        const sumNeg = r2(
          list.reduce(
            (s, p) => s + getOps(p).filter((o) => !o.x && cu(o) === cur && Number(o.a ?? 0) < 0).reduce((a, o) => a + Math.abs(Number(o.a ?? 0)), 0),
            0,
          ),
        );
        const sumPos = r2(
          list.reduce(
            (s, p) => s + getOps(p).filter((o) => !o.x && cu(o) === cur && Number(o.a ?? 0) > 0).reduce((a, o) => a + Number(o.a ?? 0), 0),
            0,
          ),
        );
        const retRate = sumPos > 0 ? Math.min(100, Math.round((sumNeg / sumPos) * 100)) : 0;
        const rows = list
          .map((p) => ({ p, v: bal(p, cur) }))
          .filter((x) => (subFilter === 'debt' ? x.v > 0 : subFilter === 'adv' ? x.v < 0 : true))
          .sort((a, b) => (sortBy === 'name' ? (a.p.n || '').localeCompare(b.p.n || '') : Math.abs(b.v) - Math.abs(a.v)));
        const debtBal = r2(list.reduce((s, p) => s + Math.max(0, bal(p, cur)), 0));
        const advBal = r2(list.reduce((s, p) => s + Math.max(0, -bal(p, cur)), 0));

        const isCust = tab === 'm';

        return (
          <>
            <div className="chips">
              <button type="button" className={cur === 'UZS' ? 'p' : ''} onClick={() => setCur('UZS')}>UZS</button>
              <button type="button" className={cur === 'USD' ? 'p' : ''} onClick={() => setCur('USD')}>USD</button>
            </div>

            <div className="sum">
              <div className={isCust ? 'tg' : 'tr'}>
                <small>{isCust ? '+ Qarz' : '↑ Qarz olindi'}</small>
                <b className={isCust ? 'g' : 'd'}>{fmt(sumPos, cur)}</b>
              </div>
              <div className={isCust ? 'tr' : 'tg'}>
                <small>{isCust ? '− Pul berdi' : '↓ Pul berildi'}</small>
                <b className={isCust ? 'd' : 'g'}>{fmt(sumNeg, cur)}</b>
              </div>
            </div>

            <div className="kpis">
              <div>
                <small>{isCust ? 'Qarz balansi' : 'Qarz olindi balansi'}</small>
                <b className={isCust ? 'g' : 'd'}>{fmt(debtBal, cur)}</b>
              </div>
              <div>
                <small>{isCust ? 'Pul berdi (oldindan)' : 'Pul berildi (oldindan)'}</small>
                <b className={isCust ? 'd' : 'g'}>{fmt(advBal, cur)}</b>
              </div>
            </div>

            <div className="card2">
              <div className="kv">
                <span>{isCust ? 'Pul berish darajasi' : 'Qarz yopilish darajasi'}</span>
                <b>{retRate}%</b>
              </div>
              <div className="meter"><u style={{ width: `${retRate}%` }} /></div>
            </div>

            <DonutChart
              title={isCust ? 'Mijoz qarzlari ulushi' : 'Ta’minotchi qarzlari ulushi'}
              unit={cur}
              items={rows.slice(0, 6).map((x) => ({ label: x.p.n || '', value: Math.abs(x.v) }))}
            />

            <div className="tabs">
              <button type="button" className={subFilter === 'debt' ? 'p' : ''} onClick={() => setSubFilter('debt')}>
                {isCust ? 'Qarzdorlar' : 'Qarz olindi'}
              </button>
              <button type="button" className={subFilter === 'adv' ? 'p' : ''} onClick={() => setSubFilter('adv')}>
                {isCust ? 'Pul bergan' : 'Pul berildi'}
              </button>
              <button type="button" className={subFilter === 'all' ? 'p' : ''} onClick={() => setSubFilter('all')}>
                Hisob-kitob
              </button>
            </div>

            <div className="chips">
              <button type="button" className={sortBy === 'val' ? 'p' : ''} onClick={() => setSortBy('val')}>Summa</button>
              <button type="button" className={sortBy === 'name' ? 'p' : ''} onClick={() => setSortBy('name')}>A–Z</button>
            </div>

            <BarListCard
              title={`${rows.length} ta yozuv`}
              unit={cur}
              items={rows.map(({ p, v }) => ({
                label: p.n || '',
                value: Math.abs(v),
                display: `${fmt(v, cur)}${debtBal > 0 && v > 0 ? ` (${Math.round((v / debtBal) * 100)}%)` : ''}`,
                color: v > 0 ? (isCust ? '#10b981' : '#f43f5e') : '#6a35e8',
              }))}
              onItemClick={(name) => {
                const found = list.find((p) => p.n === name);
                if (found) onOpenPerson(found.id);
              }}
            />
          </>
        );
      })()}

      {/* SHAXSIY */}
      {tab === 'me' && (() => {
        const ops = getOps(personal).filter((o) => !o.x && cu(o) === 'UZS');
        const inc = r2(ops.filter((o) => myVal(o) > 0).reduce((s, o) => s + myVal(o), 0));
        const out = r2(ops.filter((o) => myVal(o) < 0).reduce((s, o) => s + Math.abs(myVal(o)), 0));
        const byNote = new Map<string, number>();
        ops.filter((o) => myVal(o) < 0).forEach((o) => {
          const k = (o.c || 'Boshqa').split('·')[0].trim() || 'Boshqa';
          byNote.set(k, r2((byNote.get(k) || 0) + Math.abs(myVal(o))));
        });
        const spendRows = [...byNote.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
        const byMonth = new Map<string, { in: number; out: number }>();
        ops.forEach((o) => {
          const ym = isoFromOp(o.d).slice(0, 7);
          const curM = byMonth.get(ym) || { in: 0, out: 0 };
          const v = myVal(o);
          if (v >= 0) curM.in += v;
          else curM.out += Math.abs(v);
          byMonth.set(ym, curM);
        });
        const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
        const maxM = Math.max(1, ...months.flatMap(([, v]) => [v.in, v.out]));

        return (
          <>
            <div className="kpis">
              <div><small>Kirdi</small><b className="g">{fmt(inc)}</b></div>
              <div><small>Ishlatdim</small><b className="d">{fmt(out)}</b></div>
              <div><small>Qo‘limda</small><b className="v">{fmt(inc - out)}</b></div>
              <div><small>Yozuvlar</small><b>{ops.length} ta</b></div>
            </div>

            <BarListCard
              title="Pul nimaga ketdi"
              items={spendRows.map(([label, value]) => ({ label, value, color: '#f43f5e' }))}
            />

            <DonutChart
              title="Kirim va xarajat ulushi"
              items={[
                { label: 'Kirim', value: inc, color: '#10b981' },
                { label: 'Xarajat', value: out, color: '#f43f5e' },
              ]}
            />

            <div className="card2">
              <b className="block mb-2">Oylar bo‘yicha</b>
              {months.map(([ym, v]) => (
                <div key={ym} className="mb-2">
                  <div className="kv" style={{ padding: '1px 0' }}>
                    <b>{ym}</b>
                    <small><span className="g">+{nf(v.in)}</span> · <span className="d">-{nf(v.out)}</span></small>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden mb-1">
                    <div className="h-full bg-[#10b981]" style={{ width: `${(v.in / maxM) * 100}%` }} />
                  </div>
                  <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                    <div className="h-full bg-[#f43f5e]" style={{ width: `${(v.out / maxM) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <button type="button" className="p w-full" onClick={() => onOpenPerson(personal.id)}>
              Shaxsiy hisobim sahifasi ›
            </button>
          </>
        );
      })()}

      {/* XODIMLAR (#15 Oylik tafovut) */}
      {tab === 'x' && (() => {
        const stats = workers.map((p) => {
          const ops = getOps(p).filter((o) => !o.x && cu(o) === 'UZS' && inPer(o.d));
          const earned = r2(ops.filter((o) => Number(o.a ?? 0) > 0 && !o.fp && !o.avq).reduce((s, o) => s + Number(o.a ?? 0), 0));
          const paid = r2(ops.filter((o) => Number(o.a ?? 0) < 0 && !o.fine && !o.av).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
          const fines = r2(ops.filter((o) => o.fine).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
          const fineCount = ops.filter((o) => o.fine).length;
          const workCount = ops.filter((o) => Number(o.a ?? 0) > 0 && !o.fp && !o.avq).length;
          return { p, earned, paid, fines, fineCount, workCount, due: Math.max(0, bal(p, 'UZS')) };
        });
        const totEarn = r2(stats.reduce((s, x) => s + x.earned, 0));
        const totPaid = r2(stats.reduce((s, x) => s + x.paid, 0));
        const totFine = r2(stats.reduce((s, x) => s + x.fines, 0));
        const totFineN = stats.reduce((s, x) => s + x.fineCount, 0);
        const totWork = stats.reduce((s, x) => s + x.workCount, 0);
        const totDue = r2(stats.reduce((s, x) => s + x.due, 0));
        const topEarn = [...stats].sort((a, b) => b.earned - a.earned)[0];
        const topFine = [...stats].sort((a, b) => b.fines - a.fines)[0];
        const topFineN = [...stats].sort((a, b) => b.fineCount - a.fineCount)[0];
        const topWork = [...stats].sort((a, b) => b.workCount - a.workCount)[0];
        const cleanBest = [...stats].filter((x) => x.fineCount === 0 && x.earned > 0).sort((a, b) => b.earned - a.earned)[0];

        return (
          <>
            <button
              type="button"
              className="hero herobtn"
              style={{ padding: '12px 14px' }}
              onClick={() => setShowTafovut(true)}
            >
              <div className="flex items-center justify-between w-full gap-2">
                <div className="text-left">
                  <span style={{ fontSize: 11.5 }}>Ish turlari bo‘yicha taqqoslash</span>
                  <b style={{ fontSize: 18 }}>📊 Oylik tafovut</b>
                  <span style={{ fontSize: 11 }}>Chok, averlo, dazmol, raspa, chiska farqlari</span>
                </div>
                <span className="text-[12px] font-bold px-2.5 py-1 rounded-full bg-white/15 shrink-0">
                  Ochish ›
                </span>
              </div>
            </button>

            <div className="chips wrap">
              {PERS.map(([k, label]) => (
                <button key={k} type="button" className={per === k ? 'p' : ''} onClick={() => setPer(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="kpis">
              <div><small>Xodimlar soni</small><b>{workers.length} ta</b></div>
              <div><small>Ishlab topilgan</small><b className="g">{fmt(totEarn)}</b></div>
              <div><small>To‘langan</small><b>{fmt(totPaid)}</b></div>
              <div><small>Berilishi kerak</small><b className="d">{fmt(totDue)}</b></div>
              <div><small>Jarimalar</small><b className="d">{fmt(totFine)}</b></div>
              <div><small>Jarima soni</small><b>{totFineN} ta</b></div>
              <div style={{ gridColumn: '1 / -1' }}><small>Bajarilgan ishlar</small><b className="v">{totWork} ta</b></div>
            </div>

            {topEarn && topEarn.earned > 0 && (
              <div className="best tg"><small>Eng ko‘p pul topdi</small><b>🏆 {topEarn.p.n} · {fmt(topEarn.earned)}</b></div>
            )}
            {topFine && topFine.fines > 0 && (
              <div className="best tr"><small>Eng ko‘p jarima puli</small><b>⚠️ {topFine.p.n} · {fmt(topFine.fines)}</b></div>
            )}
            {topFineN && topFineN.fineCount > 0 && (
              <div className="best ty"><small>Eng ko‘p marta jarima oldi</small><b>{topFineN.p.n} · {topFineN.fineCount} marta</b></div>
            )}
            {topWork && topWork.workCount > 0 && (
              <div className="best tv"><small>Eng ko‘p ish bajardi</small><b>{topWork.p.n} · {topWork.workCount} ta</b></div>
            )}
            {cleanBest && (
              <div className="best tg"><small>Jarimasiz eng yaxshi xodim</small><b>🌟 {cleanBest.p.n} · {fmt(cleanBest.earned)}</b></div>
            )}

            <BarListCard
              title="Xodimlar bo‘yicha ish haqi"
              items={stats.map((x) => ({ label: x.p.n || '', value: x.earned, color: '#10b981' }))}
              onItemClick={(name) => {
                const found = workers.find((w) => w.n === name);
                if (found) onOpenPerson(found.id);
              }}
            />

            <h3>Har bir xodim</h3>
            {stats.map((x) => (
              <button key={x.p.id} type="button" className="op" onClick={() => onOpenPerson(x.p.id)}>
                <div className="who">
                  <b>{x.p.n}</b>
                  <small>Topdi: {nf(x.earned)} · To‘landi: {nf(x.paid)} · Jarima: {nf(x.fines)}</small>
                </div>
                <div className="r">
                  <b className={x.due > 0 ? 'd' : 'g'}>{fmt(x.due)}</b>
                </div>
              </button>
            ))}
          </>
        );
      })()}

      {/* MAHSULOT */}
      {tab === 'p' && (() => {
        const akVal = akTotal(records);
        const stockVal = Math.round(prods.reduce((s, p) => s + p.q * (p.c || 0), 0));
        const sellVal = Math.round(prods.reduce((s, p) => s + p.q * (p.s || 0), 0));
        const filteredSold = sold.filter((x) => inPer(x.d));
        const rev = r2(filteredSold.reduce((s, x) => s + x.rev, 0));
        const prof = r2(filteredSold.reduce((s, x) => s + x.prof, 0));
        const qty = r2(filteredSold.reduce((s, x) => s + x.q, 0));
        const mar = rev > 0 ? Math.round((prof / rev) * 100) : 0;

        const byName = new Map<string, { q: number; rev: number; prof: number }>();
        filteredSold.forEach((s) => {
          const curM = byName.get(s.n) || { q: 0, rev: 0, prof: 0 };
          curM.q += s.q;
          curM.rev += s.rev;
          curM.prof += s.prof;
          byName.set(s.n, curM);
        });
        const topSold = [...byName.entries()].sort((a, b) => b[1].q - a[1].q)[0];
        const topProf = [...byName.entries()].sort((a, b) => b[1].prof - a[1].prof)[0];
        const topRev = [...byName.entries()].sort((a, b) => b[1].rev - a[1].rev)[0];

        const outList = prods.filter((p) => p.q <= 0);
        const lowList = prods.filter((p) => p.q > 0 && p.q <= 5);
        const sold30 = new Set(sold.filter((s) => s.d.slice(0, 10) >= since('d30')).map((s) => s.n));
        const deadList = prods.filter((p) => p.q > 0 && !sold30.has(p.n));

        return (
          <>
            <div className="hero">
              <span>Ombor (tan narxda)</span>
              <b>{fmt(stockVal)}</b>
              <span>Sotilsa: {fmt(sellVal)} · Kutilayotgan foyda: {fmt(sellVal - stockVal)}</span>
            </div>

            <div className="sum">
              <div><small>Aksessuarlar</small><b>{fmt(akVal)}</b></div>
              <div><small>Ombor + aksessuar</small><b className="v">{fmt(stockVal + akVal)}</b></div>
            </div>

            <h3>Sotuv va foyda</h3>
            <div className="chips wrap">
              {PERS.map(([k, label]) => (
                <button key={k} type="button" className={per === k ? 'p' : ''} onClick={() => setPer(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="kpis">
              <div><small>Tushum</small><b className="v">{fmt(rev)}</b></div>
              <div><small>Sof foyda</small><b className={prof >= 0 ? 'g' : 'd'}>{fmt(prof)}</b></div>
              <div><small>Sotilgan soni</small><b>{qty} ta</b></div>
              <div><small>Marja</small><b>{mar}%</b></div>
              <div><small>Mahsulot turlari</small><b>{prods.length} xil</b></div>
              <div><small>Sotilgan turlar</small><b>{byName.size} xil</b></div>
            </div>

            {topSold && <div className="best tg"><small>Eng ko‘p sotildi</small><b>{topSold[0]} · {topSold[1].q} ta</b></div>}
            {topProf && <div className="best tv"><small>Eng ko‘p foyda</small><b>{topProf[0]} · {fmt(topProf[1].prof)}</b></div>}
            {topRev && <div className="best ty"><small>Eng katta tushum</small><b>{topRev[0]} · {fmt(topRev[1].rev)}</b></div>}

            <DonutChart
              title="Foyda ulushi"
              items={[...byName.entries()].map(([label, v]) => ({ label, value: Math.max(0, v.prof) }))}
            />

            {/* Alert bars */}
            <button type="button" className="bar tr" onClick={() => setOpenAlert(openAlert === 'out' ? null : 'out')}>
              <span>Tugagan mahsulotlar</span><b>{outList.length} ta ▾</b>
            </button>
            {openAlert === 'out' && outList.map((p, i) => <small key={i} className="under">• {p.n}</small>)}

            <button type="button" className="bar ty" onClick={() => setOpenAlert(openAlert === 'low' ? null : 'low')}>
              <span>Tugayotgan (≤5 ta)</span><b>{lowList.length} ta ▾</b>
            </button>
            {openAlert === 'low' && lowList.map((p, i) => <small key={i} className="under">• {p.n} ({p.q} {p.u})</small>)}

            <button type="button" className="bar tv" onClick={() => setOpenAlert(openAlert === 'dead' ? null : 'dead')}>
              <span>Sotilmayotgan (30 kun)</span><b>{deadList.length} ta ▾</b>
            </button>
            {openAlert === 'dead' && deadList.map((p, i) => <small key={i} className="under">• {p.n} ({p.q} {p.u})</small>)}

            <h3>Har bir mahsulot</h3>
            <div className="tbl mb-3">
              <table>
                <thead>
                  <tr>
                    <th>Nomi</th>
                    <th>Qoldiq</th>
                    <th>Qiymati</th>
                    <th>Sotildi</th>
                    <th>Foyda</th>
                  </tr>
                </thead>
                <tbody>
                  {prods.map((p, i) => {
                    const st = byName.get(p.n);
                    return (
                      <tr key={`${p.n}-${i}`}>
                        <td>{p.n}</td>
                        <td>{p.q} {p.u}</td>
                        <td>{nf(Math.round(p.q * p.c))}</td>
                        <td>{st ? st.q : 0}</td>
                        <td className={(st?.prof || 0) >= 0 ? 'g' : 'd'}>{nf(Math.round(st?.prof || 0))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button type="button" className="rpb" onClick={() => setShowKirim(true)}>
              Kirimlar tarixi ›
            </button>
          </>
        );
      })()}
    </div>
  );
}
