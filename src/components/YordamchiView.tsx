import { useMemo, useState } from 'react';
import {
  dec,
  dmy,
  fmt,
  getOps,
  getProds,
  getYordamchiDoc,
  getYordamchiReports,
  nf,
  r2,
  stampRu,
  uid,
  type AllPermKey,
  type RawOp,
  type YordamchiExpense,
  type YordamchiItem,
  type YordamchiReport,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';

interface YordamchiViewProps {
  records: DaftarRecord[];
  isOwner: boolean;
  perms?: Partial<Record<AllPermKey, boolean>>;
  currentWorkerId?: string;
  currentWorkerName: string;
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function YordamchiView({
  records,
  isOwner,
  perms,
  currentWorkerId,
  currentWorkerName,
  onSaveRecord,
  onNotify,
}: YordamchiViewProps) {
  // Strict sub-permission gating: workers default to simple entry screen only
  const canCost = isOwner || Boolean(perms?.yCost);
  const canSell = isOwner || Boolean(perms?.ySell);
  const canExp = isOwner || Boolean(perms?.yExp);
  const canStat = isOwner || Boolean(perms?.yStat);
  const canAccept = isOwner || Boolean(perms?.yAccept);
  const hasAnyFinancePerm = canCost || canSell || canExp || canStat;

  // Entry form (simple workflow visible to both worker and owner)
  const [material, setMaterial] = useState('');
  const [kg, setKg] = useState('');
  const [work, setWork] = useState('');
  const [qty, setQty] = useState('');
  const [draft, setDraft] = useState<YordamchiItem[]>([]);
  const [editDraftIdx, setEditDraftIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Per-item calculator / statistics drawer (owner or authorized sub-perms only)
  const [openItemKey, setOpenItemKey] = useState<string | null>(null);
  const [matDrafts, setMatDrafts] = useState<Record<string, string>>({});
  const [sellDrafts, setSellDrafts] = useState<Record<string, string>>({});
  const [expLabelDrafts, setExpLabelDrafts] = useState<Record<string, string>>({});
  const [expAmtDrafts, setExpAmtDrafts] = useState<Record<string, string>>({});

  const reports = useMemo(() => getYordamchiReports(records), [records]);
  const prods = useMemo(() => getProds(records), [records]);
  const pending = reports.filter((r) => !r.accepted);
  const history = reports.filter((r) => r.accepted);

  // Saved reusable rasxod templates (per 1 dona) keyed by work name
  const savedRasxodDoc = useMemo(
    () =>
      records.find((r) => r.id === 'rasxod-shablon') ?? {
        id: 'rasxod-shablon',
        k: 'yr',
        n: 'Rasxod shablonlari',
        ph: '',
        ops: [],
      },
    [records],
  );
  const rawRasxodOps = useMemo(
    () =>
      (Array.isArray(savedRasxodDoc.ops)
        ? savedRasxodDoc.ops
        : []) as Array<{ id?: unknown; work?: unknown; label?: unknown; amount?: unknown }>,
    [savedRasxodDoc],
  );
  const savedRasxodTemplates = useMemo(
    () =>
      rawRasxodOps.map((o) => ({
        id: String(o.id || ''),
        work: String(o.work || ''),
        label: String(o.label || ''),
        amount: Number(o.amount ?? 0),
      })),
    [rawRasxodOps],
  );
  const findSavedTemplatesForWork = (workName: string): YordamchiExpense[] => {
    const clean = workName.trim().toLowerCase();
    if (!clean) return [];
    return savedRasxodTemplates
      .filter((t) => {
        const tw = t.work.trim().toLowerCase();
        return tw && (tw === clean || clean.includes(tw) || tw.includes(clean));
      })
      .map((t) => ({ id: `tpl-${t.id}`, label: t.label, amount: t.amount }));
  };

  const handleAddDraft = () => {
    const mat = material.trim();
    const w = work.trim();
    const kgNum = dec(kg);
    const qtyNum = dec(qty);
    if (!mat || kgNum <= 0 || !w || qtyNum <= 0) {
      onNotify('Material, kilosi, bichilgan ish va sonini to‘liq kiriting');
      return;
    }
    const item: YordamchiItem = {
      id: editDraftIdx !== null ? draft[editDraftIdx].id : uid(),
      material: mat,
      kg: kgNum,
      work: w,
      qty: qtyNum,
    };
    if (editDraftIdx !== null) {
      const next = [...draft];
      next[editDraftIdx] = item;
      setDraft(next);
      setEditDraftIdx(null);
    } else {
      setDraft([...draft, item]);
    }
    setMaterial('');
    setKg('');
    setWork('');
    setQty('');
  };

  const handleSubmit = async () => {
    if (!draft.length) {
      onNotify('Avval kamida bitta yozuv qo‘shing');
      return;
    }
    setBusy(true);
    try {
      const doc = getYordamchiDoc(records);
      const entry: RawOp = {
        id: uid(),
        workerId: currentWorkerId || '',
        workerName: currentWorkerName || 'Xodim',
        d: stampRu(),
        yItems: draft,
        accepted: false,
        matPrices: {},
        sellPrices: {},
        itemExpenses: {},
      };
      await onSaveRecord('yordamchi', {
        k: 'ym',
        n: 'Yordamchi',
        ph: '',
        ops: [...getOps(doc), entry],
      });
      setDraft([]);
      onNotify('Yuborildi! Rahbarga bildirishnoma ketdi.');
    } finally {
      setBusy(false);
    }
  };

  const updateReportOp = async (
    reportId: string,
    updater: (o: RawOp) => RawOp,
    okMsg: string,
  ) => {
    setBusy(true);
    try {
      const doc = getYordamchiDoc(records);
      const ops = getOps(doc).map((o) => (String(o.id) === reportId ? updater(o) : o));
      await onSaveRecord('yordamchi', { k: 'ym', n: 'Yordamchi', ph: '', ops });
      onNotify(okMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (reportId: string) => {
    if (!canAccept) return;
    await updateReportOp(
      reportId,
      (o) => ({ ...o, accepted: true, acceptedAt: stampRu() }),
      'O‘qildi — yangi xabarlardan olindi',
    );
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!canAccept) return;
    setBusy(true);
    try {
      const doc = getYordamchiDoc(records);
      const ops = getOps(doc).filter((o) => String(o.id) !== reportId);
      await onSaveRecord('yordamchi', { k: 'ym', n: 'Yordamchi', ph: '', ops });
      onNotify('Xabar o‘chirildi');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMatPrice = async (report: YordamchiReport, itemId: string, val: number) => {
    if (!canCost) return;
    await updateReportOp(
      report.id,
      (o) => ({
        ...o,
        matPrices: {
          ...((o.matPrices && typeof o.matPrices === 'object' ? o.matPrices : {}) as Record<string, number>),
          [itemId]: Math.max(0, val),
        },
      }),
      'Material narxi saqlandi',
    );
  };

  const handleSaveSellPrice = async (report: YordamchiReport, itemId: string, val: number) => {
    if (!canSell) return;
    await updateReportOp(
      report.id,
      (o) => ({
        ...o,
        sellPrices: {
          ...((o.sellPrices && typeof o.sellPrices === 'object' ? o.sellPrices : {}) as Record<string, number>),
          [itemId]: Math.max(0, val),
        },
      }),
      'Sotilish narxi saqlandi',
    );
  };

  const saveRasxodTemplate = async (workName: string, label: string, amount: number) => {
    const cleanWork = workName.trim();
    const cleanLabel = label.trim();
    if (!cleanWork || !cleanLabel || amount <= 0) return;
    const prevOps = rawRasxodOps;
    const matchIdx = prevOps.findIndex(
      (o) =>
        String(o.work || '').trim().toLowerCase() === cleanWork.toLowerCase() &&
        String(o.label || '').trim().toLowerCase() === cleanLabel.toLowerCase(),
    );
    const nextOps = [...prevOps];
    if (matchIdx >= 0) {
      nextOps[matchIdx] = { ...nextOps[matchIdx], amount: r2(amount) };
    } else {
      nextOps.push({ id: uid(), work: cleanWork, label: cleanLabel, amount: r2(amount) });
    }
    await onSaveRecord('rasxod-shablon', {
      k: 'yr',
      n: 'Rasxod shablonlari',
      ph: '',
      ops: nextOps,
    });
  };

  const handleDeleteSavedTemplate = async (tplId: string) => {
    if (!canExp) return;
    const cleanId = tplId.replace(/^tpl-/, '');
    const nextOps = rawRasxodOps.filter((o) => String(o.id || '') !== cleanId);
    await onSaveRecord('rasxod-shablon', {
      k: 'yr',
      n: 'Rasxod shablonlari',
      ph: '',
      ops: nextOps,
    });
    onNotify('Saqlangan rasxod shablondan o‘chirildi');
  };

  const handleAddExpense = async (
    report: YordamchiReport,
    itemId: string,
    workName: string,
    label: string,
    amount: number,
  ) => {
    if (!canExp) return;
    if (amount <= 0) {
      onNotify('Rasxod summasini kiriting');
      return;
    }
    const cleanLabel = label.trim() || 'Rasxod';
    const newExp: YordamchiExpense = { id: uid(), label: cleanLabel, amount: r2(amount) };
    await updateReportOp(
      report.id,
      (o) => {
        const map = (o.itemExpenses && typeof o.itemExpenses === 'object'
          ? { ...(o.itemExpenses as Record<string, YordamchiExpense[]>) }
          : {}) as Record<string, YordamchiExpense[]>;
        const hasExplicit = Array.isArray(map[itemId]);
        const baseList = hasExplicit ? map[itemId] : findSavedTemplatesForWork(workName);
        map[itemId] = [...baseList, newExp];
        return { ...o, itemExpenses: map };
      },
      'Rasxod qo‘shildi va bazaga saqlandi',
    );
    await saveRasxodTemplate(workName, cleanLabel, amount);
    const k = `${report.id}:${itemId}`;
    setExpLabelDrafts((p) => ({ ...p, [k]: '' }));
    setExpAmtDrafts((p) => ({ ...p, [k]: '' }));
  };

  const handleDeleteExpense = async (
    report: YordamchiReport,
    itemId: string,
    workName: string,
    expId: string,
  ) => {
    if (!canExp) return;
    if (expId.startsWith('tpl-')) {
      await handleDeleteSavedTemplate(expId);
      return;
    }
    await updateReportOp(
      report.id,
      (o) => {
        const map = (o.itemExpenses && typeof o.itemExpenses === 'object'
          ? { ...(o.itemExpenses as Record<string, YordamchiExpense[]>) }
          : {}) as Record<string, YordamchiExpense[]>;
        const prevList = Array.isArray(map[itemId]) ? map[itemId] : findSavedTemplatesForWork(workName);
        map[itemId] = prevList.filter((e) => e.id !== expId);
        return { ...o, itemExpenses: map };
      },
      'Rasxod o‘chirildi',
    );
  };

  const calcItemMetrics = (r: YordamchiReport, it: YordamchiItem) => {
    const matchedStock = prods.find(
      (p) =>
        p.n.toLowerCase() === it.work.toLowerCase() ||
        p.n.toLowerCase().includes(it.work.toLowerCase()) ||
        it.work.toLowerCase().includes(p.n.toLowerCase()),
    );
    const inputKey = `${r.id}:${it.id}`;
    const savedMat = Number(r.matPrices?.[it.id] ?? 0);
    const savedSell = Number(r.sellPrices?.[it.id] ?? 0);
    const matPrice =
      matDrafts[inputKey] !== undefined
        ? dec(matDrafts[inputKey])
        : savedMat > 0
          ? savedMat
          : 0;
    const sellPrice =
      sellDrafts[inputKey] !== undefined
        ? dec(sellDrafts[inputKey])
        : savedSell > 0
          ? savedSell
          : Number(matchedStock?.s || 0);

    // If item has no explicit expenses yet, auto-load saved rasxod templates matching this work name
    const hasExplicitExp = Boolean(
      r.itemExpenses && Object.prototype.hasOwnProperty.call(r.itemExpenses, it.id),
    );
    const autoTemplates = hasExplicitExp ? [] : findSavedTemplatesForWork(it.work);
    const expenses: YordamchiExpense[] = hasExplicitExp
      ? Array.isArray(r.itemExpenses?.[it.id])
        ? r.itemExpenses![it.id]
        : []
      : autoTemplates;
    const isFromTemplate = !hasExplicitExp && autoTemplates.length > 0;

    // Formula: ((kg × material_price) ÷ qty) + rasxod_per_unit = bitish_narx
    // Example: ((65 × 40000) ÷ 500) + 6000 = 5200 + 6000 = 11200
    const kgNum = Number(it.kg) || 0;
    const qtyNum = Number(it.qty) || 0;
    const savedExpTotal = r2(expenses.reduce((s, e) => s + Number(e.amount || 0), 0)); // per 1 dona
    const draftExpVal = dec(expAmtDrafts[inputKey] || '');
    const expTotal = savedExpTotal;
    const matTotal = r2(kgNum * matPrice);
    const matPerUnit = qtyNum > 0 ? matTotal / qtyNum : 0;
    const bitishNarx = qtyNum > 0 ? Math.round(matPerUnit + expTotal) : Math.round(expTotal);
    const previewBitishWithDraft =
      draftExpVal > 0 ? Math.round(matPerUnit + expTotal + draftExpVal) : bitishNarx;
    const expTotalAll = r2(expTotal * qtyNum);
    const totalCost = r2(matTotal + expTotalAll);
    const revTotal = r2(qtyNum * sellPrice);
    const unitProfit = sellPrice > 0 ? Math.round(sellPrice - bitishNarx) : 0;
    const totalProfit = sellPrice > 0 ? r2(revTotal - totalCost) : 0;
    const margin = sellPrice > 0 ? Math.round((unitProfit / sellPrice) * 100) : 0;

    return {
      matchedStock,
      inputKey,
      matPrice,
      sellPrice,
      expenses,
      isFromTemplate,
      expTotal,
      expTotalAll,
      matTotal,
      matPerUnit,
      totalCost,
      bitishNarx,
      draftExpVal,
      previewBitishWithDraft,
      revTotal,
      unitProfit,
      totalProfit,
      margin,
    };
  };

  const renderReportCard = (r: YordamchiReport) => {
    const totalKg = r2(r.items.reduce((s, x) => s + Number(x.kg || 0), 0));
    const totalQty = r2(r.items.reduce((s, x) => s + Number(x.qty || 0), 0));

    // Report-level aggregate (computed only when owner or authorized)
    const reportAgg = hasAnyFinancePerm
      ? r.items.reduce(
          (acc, it) => {
            const m = calcItemMetrics(r, it);
            return {
              mat: r2(acc.mat + m.matTotal),
              exp: r2(acc.exp + m.expTotalAll),
              cost: r2(acc.cost + m.totalCost),
              rev: r2(acc.rev + m.revTotal),
              prof: r2(acc.prof + m.totalProfit),
              hasSell: acc.hasSell || m.sellPrice > 0,
            };
          },
          { mat: 0, exp: 0, cost: 0, rev: 0, prof: 0, hasSell: false },
        )
      : null;

    return (
      <div
        key={r.id}
        className="card2"
        style={!r.accepted ? { border: '1.5px solid #f43f5e' } : undefined}
      >
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="min-w-0">
            <b className="text-[14px] flex items-center gap-1.5">
              {!r.accepted && (
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#f43f5e]" />
              )}
              {r.workerName}
            </b>
            <small>
              {dmy(r.d)} · {r.items.length} ta yuk · {totalKg} kg · {totalQty} dona
            </small>
          </div>
          {r.accepted ? (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-[var(--pay)]">
              ✓ Qabul qilingan
            </span>
          ) : (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-[var(--debt)]">
              Yangi
            </span>
          )}
        </div>

        {/* Item list */}
        <div className="space-y-1.5 mb-2">
          {r.items.map((it, i) => {
            const itemKey = `${r.id}:${it.id}`;
            const isOpen = hasAnyFinancePerm && openItemKey === itemKey;
            const m = hasAnyFinancePerm ? calcItemMetrics(r, it) : null;

            return (
              <div
                key={it.id}
                className="rounded-xl overflow-hidden"
                style={{
                  background: 'var(--bg)',
                  border: `1px solid ${isOpen ? 'var(--main)' : 'var(--line)'}`,
                }}
              >
                {hasAnyFinancePerm && m ? (
                  <button
                    type="button"
                    className="bare w-full text-left p-2.5"
                    onClick={() => setOpenItemKey(isOpen ? null : itemKey)}
                  >
                    <div className="flex justify-between gap-2 text-[12.5px]">
                      <b>
                        {i + 1}. {it.material} → {it.work}
                      </b>
                      <span className="v font-bold shrink-0">
                        {it.kg} kg · {it.qty} dona {isOpen ? '▲' : '▾'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11.5px] text-[var(--mute)]">
                      {canCost && (
                        <span>
                          Bitish: <b className="text-[var(--ink)]">{nf(m.bitishNarx)}</b>/dona
                        </span>
                      )}
                      {canExp && m.expTotal > 0 && (
                        <span>Rasxod: {nf(m.expTotal)}</span>
                      )}
                      {canSell && m.sellPrice > 0 && (
                        <span>
                          Sotish: <b className="v">{nf(m.sellPrice)}</b>
                        </span>
                      )}
                      {canStat && m.sellPrice > 0 && (
                        <span className={m.unitProfit >= 0 ? 'g font-semibold' : 'd font-semibold'}>
                          Foyda: {nf(m.unitProfit)} ({m.margin}%)
                        </span>
                      )}
                    </div>
                  </button>
                ) : (
                  // Simple worker-only view: strictly zero financial data
                  <div className="p-2.5 text-[12.5px]">
                    <div className="flex justify-between gap-2">
                      <b>
                        {i + 1}. {it.material}
                      </b>
                      <span className="v font-bold">{it.kg} kg</span>
                    </div>
                    <div className="flex justify-between gap-2 mt-0.5 text-[var(--mute)]">
                      <span>Bichilgan: {it.work}</span>
                      <b>{it.qty} dona</b>
                    </div>
                  </div>
                )}

                {/* Expanded Owner / Authorized Calculator & Short Statistics */}
                {isOpen && m && (
                  <div
                    className="p-2.5 space-y-2.5"
                    style={{
                      background: 'var(--card)',
                      borderTop: '1px solid var(--line)',
                    }}
                  >
                    {/* Auto formula readout — exact step-by-step ((kg × narx) ÷ soni) + rasxod */}
                    {canCost && (
                      <div
                        className="rounded-xl p-2.5 text-[12px] space-y-0.5"
                        style={{ background: 'var(--bg)', border: '1px dashed var(--main)' }}
                      >
                        <div className="text-[var(--mute)] font-semibold mb-1">
                          Avtomatik bitish narxi formulasi:
                        </div>
                        <div className="font-mono text-[11.5px]">
                          (({it.kg} × {nf(m.matPrice)}) ÷ {it.qty}) + {nf(m.expTotal)} ={' '}
                          <b className="v">{fmt(m.bitishNarx)}</b>
                        </div>
                        <small className="block text-[var(--mute)]">
                          1) Material: {it.kg} kg × {nf(m.matPrice)} = <b>{nf(m.matTotal)}</b>
                        </small>
                        <small className="block text-[var(--mute)]">
                          2) Material ulushi: {nf(m.matTotal)} ÷ {it.qty} ={' '}
                          <b>{nf(Math.round(m.matPerUnit))}</b>
                        </small>
                        <small className="block text-[var(--mute)]">
                          3) Bitish narxi: {nf(Math.round(m.matPerUnit))} + {nf(m.expTotal)} rasxod ={' '}
                          <b className="v">{fmt(m.bitishNarx)}</b>
                        </small>
                        {m.draftExpVal > 0 && (
                          <small className="block g font-semibold pt-0.5">
                            Yangi rasxod (+{nf(m.draftExpVal)}) bilan: {fmt(m.previewBitishWithDraft)} (saqlashni bosing)
                          </small>
                        )}
                      </div>
                    )}

                    {/* Material price input */}
                    {canCost && (
                      <div className="two items-end">
                        <label>
                          1 kg material narxi (so‘m)
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Masalan: 65000"
                            value={
                              matDrafts[m.inputKey] !== undefined
                                ? matDrafts[m.inputKey]
                                : m.matPrice > 0
                                  ? String(m.matPrice)
                                  : ''
                            }
                            onChange={(e) =>
                              setMatDrafts((p) => ({ ...p, [m.inputKey]: e.target.value }))
                            }
                            style={{ minHeight: 36, marginBottom: 0 }}
                          />
                        </label>
                        <button
                          type="button"
                          className="p"
                          style={{ flex: 'none', height: 36, padding: '0 14px', fontSize: 12 }}
                          disabled={busy}
                          onClick={() => void handleSaveMatPrice(r, it.id, m.matPrice)}
                        >
                          Saqlash
                        </button>
                      </div>
                    )}

                    {/* Sell price input */}
                    {canSell && (
                      <div className="two items-end">
                        <label>
                          Sotilish narxi (1 dona)
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Masalan: 45000"
                            value={
                              sellDrafts[m.inputKey] !== undefined
                                ? sellDrafts[m.inputKey]
                                : m.sellPrice > 0
                                  ? String(m.sellPrice)
                                  : ''
                            }
                            onChange={(e) =>
                              setSellDrafts((p) => ({ ...p, [m.inputKey]: e.target.value }))
                            }
                            style={{ minHeight: 36, marginBottom: 0 }}
                          />
                        </label>
                        <button
                          type="button"
                          className="p"
                          style={{ flex: 'none', height: 36, padding: '0 14px', fontSize: 12 }}
                          disabled={busy}
                          onClick={() => void handleSaveSellPrice(r, it.id, m.sellPrice)}
                        >
                          Saqlash
                        </button>
                      </div>
                    )}

                    {/* Rasxodlar (multiple custom expense rows per yuk) */}
                    {canExp && (
                      <div
                        className="rounded-xl p-2 space-y-1.5"
                        style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                      >
                        <div className="flex items-center justify-between">
                          <b className="text-[12.5px]">
                            Rasxod
                            {m.isFromTemplate && (
                              <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500">
                                Bazadan
                              </span>
                            )}
                          </b>
                          <small className="font-bold">{fmt(m.expTotal)}</small>
                        </div>
                        {m.expenses.length === 0 ? (
                          <small>Rasxod summasini kiriting — hisob-kitobga avtomatik qo‘shiladi.</small>
                        ) : (
                          m.expenses.map((ex) => (
                            <div
                              key={ex.id}
                              className="flex items-center justify-between gap-2 text-[12px] py-1 border-t border-[var(--line)]"
                            >
                              <span className="truncate">{ex.label}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <b>{fmt(ex.amount)}</b>
                                <button
                                  type="button"
                                  className="bare text-[var(--debt)] px-1"
                                  disabled={busy}
                                  onClick={() => void handleDeleteExpense(r, it.id, it.work, ex.id)}
                                  aria-label="Rasxodni o‘chirish"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                        <div className="grid grid-cols-[1.15fr_1fr_auto] gap-1.5 pt-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Rasxod summasi"
                            value={expAmtDrafts[m.inputKey] || ''}
                            onChange={(e) =>
                              setExpAmtDrafts((p) => ({ ...p, [m.inputKey]: e.target.value }))
                            }
                            style={{ minHeight: 36, marginBottom: 0, fontSize: 12.5 }}
                          />
                          <input
                            placeholder="Izoh (ixtiyoriy)"
                            value={expLabelDrafts[m.inputKey] || ''}
                            onChange={(e) =>
                              setExpLabelDrafts((p) => ({ ...p, [m.inputKey]: e.target.value }))
                            }
                            style={{ minHeight: 36, marginBottom: 0, fontSize: 12 }}
                          />
                          <button
                            type="button"
                            className="p"
                            style={{ height: 36, padding: '0 10px', fontSize: 12 }}
                            disabled={busy}
                            onClick={() =>
                              void handleAddExpense(
                                r,
                                it.id,
                                it.work,
                                expLabelDrafts[m.inputKey] || '',
                                dec(expAmtDrafts[m.inputKey] || ''),
                              )
                            }
                          >
                            + Qo‘sh
                          </button>
                        </div>
                        <small className="block text-[10.5px] text-[var(--mute)]">
                          Qo‘shilgan rasxod keyingi “{it.work}” ishlari uchun bazadan avtomatik olinadi.
                        </small>
                      </div>
                    )}

                    {/* Short item statistics */}
                    {canStat && (() => {
                      const denom = Math.max(1, m.matTotal + m.expTotalAll + Math.max(0, m.totalProfit));
                      const matPct = Math.round((m.matTotal / denom) * 100);
                      const expPct = Math.round((m.expTotalAll / denom) * 100);
                      const profPct = Math.max(0, 100 - matPct - expPct);
                      return (
                        <div
                          className="rounded-xl p-2.5 space-y-1.5"
                          style={{
                            background: 'rgba(91, 70, 232, 0.1)',
                            border: '1px solid var(--main)',
                          }}
                        >
                          <b className="block text-[12.5px] v">Yuk bo‘yicha qisqa statistika</b>
                          <div className="kv" style={{ padding: '1px 0' }}>
                            <small>Material jami ({it.kg} kg)</small>
                            <b>{fmt(m.matTotal)}</b>
                          </div>
                          <div className="kv" style={{ padding: '1px 0' }}>
                            <small>Rasxodlar jami ({it.qty} × {nf(m.expTotal)})</small>
                            <b>{fmt(m.expTotalAll)}</b>
                          </div>
                          <div className="kv" style={{ padding: '1px 0' }}>
                            <small>Umumiy xarajat</small>
                            <b>{fmt(m.totalCost)}</b>
                          </div>
                          <div className="kv" style={{ padding: '1px 0' }}>
                            <small>1 dona bitish narxi</small>
                            <b className="v">{fmt(m.bitishNarx)}</b>
                          </div>
                          {m.sellPrice > 0 && (
                            <>
                              <div className="kv" style={{ padding: '1px 0' }}>
                                <small>Jami sotish ({it.qty} × {nf(m.sellPrice)})</small>
                                <b>{fmt(m.revTotal)}</b>
                              </div>
                              <div className="kv" style={{ padding: '1px 0' }}>
                                <small>1 dona foyda</small>
                                <b className={m.unitProfit >= 0 ? 'g' : 'd'}>
                                  {fmt(m.unitProfit)}
                                </b>
                              </div>
                              <div className="kv" style={{ padding: '1px 0' }}>
                                <small>Jami foyda · Marja</small>
                                <b className={m.totalProfit >= 0 ? 'g' : 'd'}>
                                  {fmt(m.totalProfit)} ({m.margin}%)
                                </b>
                              </div>
                              <div className="flex h-2.5 w-full rounded-full overflow-hidden mt-1" style={{ background: 'var(--bg)' }}>
                                {matPct > 0 && (
                                  <div style={{ width: `${matPct}%`, background: '#6a35e8' }} title={`Material ${matPct}%`} />
                                )}
                                {expPct > 0 && (
                                  <div style={{ width: `${expPct}%`, background: '#f59e0b' }} title={`Rasxod ${expPct}%`} />
                                )}
                                {m.totalProfit > 0 && profPct > 0 && (
                                  <div style={{ width: `${profPct}%`, background: '#10b981' }} title={`Foyda ${profPct}%`} />
                                )}
                              </div>
                              <div className="flex flex-wrap gap-3 text-[10.5px] text-[var(--mute)]">
                                <span><i className="inline-block w-2 h-2 rounded-full bg-[#6a35e8] mr-1" />Material {matPct}%</span>
                                <span><i className="inline-block w-2 h-2 rounded-full bg-[#f59e0b] mr-1" />Rasxod {expPct}%</span>
                                {m.totalProfit > 0 && (
                                  <span><i className="inline-block w-2 h-2 rounded-full bg-[#10b981] mr-1" />Foyda {profPct}%</span>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Report-level summary (owner / authorized only) */}
        {canStat && reportAgg && (reportAgg.cost > 0 || reportAgg.hasSell) && (
          <div
            className="rounded-xl p-2 mb-2"
            style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid var(--line)' }}
          >
            <div className="kv" style={{ padding: '1px 0' }}>
              <small>Jami material + rasxod</small>
              <b>{fmt(reportAgg.cost)}</b>
            </div>
            {reportAgg.hasSell && (
              <div className="kv" style={{ padding: '1px 0' }}>
                <small>Kutilayotgan sof foyda</small>
                <b className={reportAgg.prof >= 0 ? 'g' : 'd'}>
                  {fmt(reportAgg.prof)} (
                  {reportAgg.rev > 0 ? Math.round((reportAgg.prof / reportAgg.rev) * 100) : 0}%)
                </b>
              </div>
            )}
          </div>
        )}

        {/* Accept / Delete controls */}
        {canAccept && (
          <div className="two">
            {!r.accepted && (
              <button
                type="button"
                className="big green"
                style={{ minHeight: 40, fontSize: 13 }}
                disabled={busy}
                onClick={() => void handleAccept(r.id)}
              >
                ✓ O‘qidim
              </button>
            )}
            <button
              type="button"
              className="trash"
              style={{ flex: 'none', padding: '0 12px' }}
              disabled={busy}
              onClick={() => void handleDeleteReport(r.id)}
              aria-label="O‘chirish"
            >
              🗑
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="top">
        <h1>Yordamchi</h1>
        {pending.length > 0 && (
          <span className="text-[12px] font-bold px-2.5 py-1 rounded-full bg-[#f43f5e] text-white">
            {pending.length} ta yangi
          </span>
        )}
      </div>

      {/* Entry form */}
      <div className="card2 addbox">
        <b className="block text-[13.5px] v mb-1.5">Material va bichilgan ish</b>
        <label>
          1-chi material
          <input
            placeholder="Masalan: Paxta / Supr / Futer"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
          />
        </label>
        <div className="two">
          <label>
            Kilosi (kg)
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={kg}
              onChange={(e) => setKg(e.target.value)}
            />
          </label>
          <label>
            Soni (dona)
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
        </div>
        <label>
          Bichilgan ish
          <input
            placeholder="Masalan: Futbolka / Shim / Sviter"
            value={work}
            onChange={(e) => setWork(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="big blue w-full mt-1"
          style={{ minHeight: 44 }}
          onClick={handleAddDraft}
        >
          {editDraftIdx !== null ? '✓ O‘zgartirishni saqlash' : '+ Qo‘shib borish'}
        </button>
      </div>

      {/* Draft list */}
      <h3>Qo‘shilganlar ({draft.length})</h3>
      {draft.length === 0 ? (
        <div className="empty">Hozircha yozuv qo‘shilmagan</div>
      ) : (
        <>
          {draft.map((it, i) => (
            <div key={it.id} className="sline">
              <i>{i + 1}</i>
              <div className="who">
                <b>{it.material}</b>
                <span>Bichilgan: {it.work}</span>
                <strong>
                  {it.kg} kg · {it.qty} dona
                </strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMaterial(it.material);
                  setKg(String(it.kg));
                  setWork(it.work);
                  setQty(String(it.qty));
                  setEditDraftIdx(i);
                }}
              >
                ✏️
              </button>
              <button
                type="button"
                className="trash"
                style={{ height: 38 }}
                onClick={() => setDraft(draft.filter((_, idx) => idx !== i))}
              >
                🗑
              </button>
            </div>
          ))}
          <button
            type="button"
            className="big green w-full mb-3"
            disabled={busy}
            onClick={() => void handleSubmit()}
          >
            ✅ Yakunlash va yuborish
          </button>
        </>
      )}

      {/* Pending notifications */}
      <h3 className="flex items-center gap-2">
        <span>Yangi xabarlar</span>
        {pending.length > 0 && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#f43f5e] text-white">
            {pending.length}
          </span>
        )}
      </h3>
      {pending.length === 0 ? (
        <div className="empty">Yangi xabar yo‘q</div>
      ) : (
        pending.map(renderReportCard)
      )}

      {/* Accepted history */}
      <h3>Tarix ({history.length})</h3>
      {history.length === 0 ? (
        <div className="empty">Tarix bo‘sh</div>
      ) : (
        history.map(renderReportCard)
      )}
    </div>
  );
}
