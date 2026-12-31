import { type ChangeEvent, useMemo, useState } from 'react';
import {
  bal,
  bdText,
  cu,
  dec,
  dmy,
  downloadBirthdaysIcs,
  exportReportFile,
  fmt,
  getOps,
  isoFromOp,
  nextBd,
  nick,
  nkFromOp,
  num,
  PAY_METHODS,
  r2,
  sh,
  shopGet,
  shopSet,
  stampRu,
  T_LABEL,
  ymd,
  type Cur,
  type InvoiceData,
  type RawOp,
} from '../lib/daftarEngine';
import { deleteRecord, saveRecord } from '../lib/firestore';
import { compressImageToDataUrl } from '../lib/format';
import type { DaftarRecord } from '../lib/types';

interface PersonDetailViewProps {
  workspaceId: string;
  person: DaftarRecord;
  onSaveRecord?: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onBack: () => void;
  onOpenInvoice: (inv: InvoiceData) => void;
  onStartSaleForCustomer?: (custId: string) => void;
  onNotify: (msg: string) => void;
}

export function PersonDetailView({
  workspaceId,
  person,
  onSaveRecord,
  onBack,
  onOpenInvoice,
  onStartSaleForCustomer,
  onNotify,
}: PersonDetailViewProps) {
  const isPersonal = person.k === 'sh' || person.id === 'shaxsiy';
  const isCustomer = person.k === 'm';

  const [cur, setCur] = useState<Cur>('UZS');
  const [ptab, setPtab] = useState<'h' | 'r'>('h');
  const [flt, setFlt] = useState<'all' | 'Kirim' | 'Chiqim'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Quick op form
  const [opForm, setOpForm] = useState<'plus' | 'minus' | null>(null);
  const [summaryView, setSummaryView] = useState<'plus' | 'minus' | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [methodInput, setMethodInput] = useState('Naqd');

  // Edit profile
  const [editMode, setEditMode] = useState(false);
  const [edN, setEdN] = useState(person.n || '');
  const [edPh, setEdPh] = useState(person.ph || '');
  const [edTg, setEdTg] = useState(person.tg || '');
  const [edBd, setEdBd] = useState(person.bd || '');
  const [edPh2, setEdPh2] = useState(person.ph2 || '');
  const [edAdr, setEdAdr] = useState(person.adr || '');
  const [edPas, setEdPas] = useState(person.pas || '');
  const [edInfo, setEdInfo] = useState(person.info || '');

  // Selected op detail / edit
  const [opi, setOpi] = useState<number | null>(null);
  const [opEdit, setOpEdit] = useState(false);
  const [eAmt, setEAmt] = useState('');
  const [eMethod, setEMethod] = useState('Naqd');
  const [eComment, setEComment] = useState('');
  const [eDate, setEDate] = useState('');

  // Confirmations
  const [confirmKey, setConfirmKey] = useState('');
  const [busy, setBusy] = useState(false);

  // Report controls
  const [repType, setRepType] = useState<'all' | 'Kirim' | 'Chiqim'>('all');
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');
  const [repCur, setRepCur] = useState<Cur>('UZS');
  const [repFmt, setRepFmt] = useState<'pdf' | 'xlsx'>('pdf');
  const [sName, setSName] = useState(shopGet('name'));
  const [sAddr, setSAddr] = useState(shopGet('addr'));

  const ops = useMemo(() => getOps(person), [person]);
  const balance = bal(person, cur);
  const tLabels = T_LABEL[person.k] || ['Shaxsiy', 'Qo‘limda', 'Kirdi', 'Ishlatdim'];

  const plusMeta = isCustomer
    ? { title: 'Nasiya', sub: 'Qarz yozish (+)', cls: 'green' }
    : person.k === 't'
      ? { title: 'Qarz olindi', sub: 'Tovar oldingiz', cls: 'blue' }
      : { title: 'Kirdi', sub: 'Qo‘limga kirdi', cls: 'green' };

  const minusMeta = isCustomer
    ? { title: 'Pul berdi', sub: 'To‘lov oldim (−)', cls: 'red' }
    : person.k === 't'
      ? { title: 'Pul berildi', sub: 'Pulini to‘ladingiz', cls: 'green' }
      : { title: 'Ishlatdim', sub: 'Pul ishlatdim', cls: 'red' };

  const firstBtn = { action: 'plus' as const, ...plusMeta };
  const secondBtn = { action: 'minus' as const, ...minusMeta };

  const plusTotal = useMemo(
    () =>
      r2(
        ops
          .filter((o) => cu(o) === cur && !o.x && (isPersonal ? (o.h !== undefined ? Number(o.h) : Number(o.a ?? 0)) > 0 : Number(o.a ?? 0) > 0))
          .reduce((s, o) => s + Math.abs(Number(o.h ?? o.a ?? 0)), 0),
      ),
    [ops, cur, isPersonal],
  );

  const minusTotal = useMemo(
    () =>
      r2(
        ops
          .filter((o) => cu(o) === cur && !o.x && (isPersonal ? (o.h !== undefined ? Number(o.h) : Number(o.a ?? 0)) < 0 : Number(o.a ?? 0) < 0))
          .reduce((s, o) => s + Math.abs(Number(o.h ?? o.a ?? 0)), 0),
      ),
    [ops, cur, isPersonal],
  );

  const lastOp = useMemo(() => [...ops].reverse().find((o) => !o.x), [ops]);

  const opRows = useMemo(() => {
    let run = 0;
    return ops
      .map((o, i) => {
        const rawVal = isPersonal && o.h !== undefined ? Number(o.h) : Number(o.a ?? 0);
        if (!o.x && cu(o) === cur) run = r2(run + rawVal);
        const isPos = rawVal >= 0;
        const meta = isPos ? plusMeta : minusMeta;
        const dayIso = isoFromOp(o.d).slice(0, 10);
        const visible =
          cu(o) === cur &&
          (flt === 'all' || meta.title === flt || (flt === 'Kirim' && ((isCustomer && !isPos) || (!isCustomer && isPos))) || (flt === 'Chiqim' && ((isCustomer && isPos) || (!isCustomer && !isPos)))) &&
          (!from || dayIso >= from) &&
          (!to || dayIso <= to);
        return { o, i, rawVal, meta, runAfter: run, visible };
      })
      .filter((x) => x.visible)
      .reverse();
  }, [ops, cur, isPersonal, isCustomer, flt, from, to, plusMeta, minusMeta]);

  async function persistPerson(nextPayload: Partial<DaftarRecord> & { k: string; ops: Record<string, unknown>[] }) {
    if (onSaveRecord) {
      await onSaveRecord(person.id, nextPayload as unknown as Record<string, unknown>);
    } else {
      await saveRecord(workspaceId, person.id, nextPayload);
    }
  }

  async function persistOps(nextOps: RawOp[], msg?: string) {
    setBusy(true);
    try {
      await persistPerson({
        ...person,
        k: person.k || 'm',
        ops: nextOps as unknown as Record<string, unknown>[],
        at: Date.now(),
      });
      if (msg) onNotify(msg);
      return true;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Saqlanmadi.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNewOp() {
    const val = cur === 'USD' ? dec(amountInput) : num(amountInput);
    if (!(val > 0)) {
      onNotify('Summani yozing.');
      return;
    }
    const signed = opForm === 'plus' ? val : -val;
    const ok = await persistOps([
      ...ops,
      {
        a: signed,
        u: cur,
        d: stampRu(),
        c: commentInput.trim(),
        m: methodInput,
      },
    ]);
    if (ok) {
      setOpForm(null);
      setAmountInput('');
      setCommentInput('');
    }
  }

  async function handleCloseDebt() {
    if (confirmKey !== 'close') {
      setConfirmKey('close');
      return;
    }
    const ok = await persistOps(
      [
        ...ops,
        {
          a: -balance,
          u: cur,
          d: stampRu(),
          c: 'Qarz yopildi',
          m: 'Naqd',
        },
      ],
      'Qarz yopildi.',
    );
    if (ok) setConfirmKey('');
  }

  async function handleDeleteOp(idx: number) {
    const key = `rm-${idx}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }
    await persistOps(ops.filter((_, j) => j !== idx), 'O‘chirildi.');
    setConfirmKey('');
    if (opi === idx) setOpi(null);
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 260, 0.78, 180000);
      await persistPerson({
        ...person,
        k: person.k || 'm',
        ops: (person.ops || []) as Record<string, unknown>[],
        img: dataUrl,
        at: Date.now(),
      });
      onNotify('Rasm saqlandi.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rasm yuklanmadi.');
    }
  }

  async function handleSaveProfile() {
    if (!edN.trim()) {
      onNotify('Ismni yozing.');
      return;
    }
    setBusy(true);
    try {
      await persistPerson({
        ...person,
        k: person.k || 'm',
        ops: (person.ops || []) as Record<string, unknown>[],
        n: edN.trim(),
        ph: edPh.trim(),
        tg: nick(edTg),
        bd: edBd,
        ph2: edPh2.trim(),
        adr: edAdr.trim(),
        pas: edPas.trim(),
        info: edInfo.trim(),
        at: Date.now(),
      });
      setEditMode(false);
      onNotify('Saqlandi.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePerson() {
    if (confirmKey !== 'del-person') {
      setConfirmKey('del-person');
      return;
    }
    setBusy(true);
    try {
      await deleteRecord(workspaceId, person.id);
      onNotify('O‘chirildi.');
      onBack();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'O‘chirilmadi.');
    } finally {
      setBusy(false);
    }
  }

  // Operation detail / edit screen
  if (opi !== null && ops[opi]) {
    const o = ops[opi];
    const amt = Math.abs(Number(o.h ?? o.a ?? 0));
    const isPos = Number(o.h ?? o.a ?? 0) >= 0;
    const opKind = isCustomer ? (isPos ? 'Chiqim' : 'Kirim') : isPos ? 'Kirim' : 'Chiqim';

    if (opEdit) {
      return (
        <div>
          <button type="button" onClick={() => setOpEdit(false)}>
            ← Orqaga
          </button>
          <h2>Yozuvni tahrirlash</h2>
          <label>
            Miqdori ({cu(o)})
            <input inputMode="decimal" value={eAmt} onChange={(e) => setEAmt(e.target.value)} />
          </label>
          <label>
            To‘lov usuli
            <select value={eMethod} onChange={(e) => setEMethod(e.target.value)}>
              {PAY_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nima uchun (ixtiyoriy)
            <input value={eComment} onChange={(e) => setEComment(e.target.value)} />
          </label>
          <label>
            Sana
            <input type="datetime-local" value={eDate} onChange={(e) => setEDate(e.target.value)} />
          </label>
          <button
            type="button"
            className="p w-full"
            disabled={busy}
            onClick={async () => {
              const v = cu(o) === 'USD' ? dec(eAmt) : num(eAmt);
              if (!(v > 0) || !eDate) {
                onNotify('Summa va sanani kiriting.');
                return;
              }
              const next = ops.map((x, j) =>
                j === opi
                  ? {
                      ...x,
                      a: isPos ? v : -v,
                      m: eMethod,
                      c: eComment.trim(),
                      d: `${eDate.slice(0, 10).split('-').reverse().join('.')}, ${eDate.slice(11, 16)}`,
                    }
                  : x,
              );
              const ok = await persistOps(next, 'Yozuv saqlandi.');
              if (ok) setOpEdit(false);
            }}
          >
            Saqlash
          </button>
        </div>
      );
    }

    return (
      <div>
        <button type="button" onClick={() => setOpi(null)}>
          ← Yopish
        </button>
        <h2>Batafsil ma’lumot</h2>
        <div className="total">
          {opKind}
          {o.x ? ' (bekor qilingan)' : ''}
          <b className={isPos && !isPersonal ? 'd' : 'g'}>
            {isPos && !isPersonal ? '−' : '+'}
            {fmt(amt, cu(o))}
          </b>
        </div>
        {[
          ['Ism', person.n || '—'],
          ['Telefon', person.ph || '—'],
          ['Sana', o.d || '—'],
          ['To‘lov usuli', o.m || 'Naqd'],
          ['Nima uchun', o.c || '—'],
        ].map(([k, v]) => (
          <div key={k} className="op">
            <small>{k}</small>
            <span className="r font-semibold">{v}</span>
          </div>
        ))}
        {!o.x && (
          <button
            type="button"
            className="p w-full mb-2"
            onClick={() => onOpenInvoice(nkFromOp(person, opi))}
          >
            🧾 Nakladnoy
          </button>
        )}
        <div className="two">
          {!o.x && (
            <>
              <button
                type="button"
                onClick={async () => {
                  if (confirmKey !== 'oc') {
                    setConfirmKey('oc');
                    return;
                  }
                  await persistOps(ops.map((x, j) => (j === opi ? { ...x, x: 1 } : x)));
                  setConfirmKey('');
                }}
              >
                {confirmKey === 'oc' ? 'Rostdanmi?' : 'Bekor qilish'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEAmt(String(amt));
                  setEMethod(o.m || 'Naqd');
                  setEComment(o.c || '');
                  setEDate(isoFromOp(o.d));
                  setOpEdit(true);
                }}
              >
                Tahrirlash
              </button>
            </>
          )}
          <button type="button" className="d" onClick={() => void handleDeleteOp(opi)}>
            {confirmKey === `rm-${opi}` ? 'Rostdanmi?' : 'O‘chirish'}
          </button>
        </div>
      </div>
    );
  }

  // Edit profile view
  if (editMode) {
    return (
      <div>
        <button type="button" onClick={() => setEditMode(false)}>
          ← Orqaga
        </button>
        <h2>Tahrirlash</h2>
        <label>
          Ism
          <input value={edN} onChange={(e) => setEdN(e.target.value)} />
        </label>
        <label>
          Telefon raqam
          <input type="tel" value={edPh} onChange={(e) => setEdPh(e.target.value)} />
        </label>
        {!isPersonal && (
          <>
            <label>
              Telegram niki
              <input placeholder="@username" value={edTg} onChange={(e) => setEdTg(e.target.value)} />
            </label>
            <label>
              Tug‘ilgan kuni
              <input type="date" value={edBd} onChange={(e) => setEdBd(e.target.value)} />
            </label>
            <label>
              Qo‘shimcha telefon
              <input type="tel" value={edPh2} onChange={(e) => setEdPh2(e.target.value)} />
            </label>
            <label>
              Yashash joyi
              <input value={edAdr} onChange={(e) => setEdAdr(e.target.value)} />
            </label>
            <label>
              Pasport seriya va raqami
              <input value={edPas} onChange={(e) => setEdPas(e.target.value)} />
            </label>
            <label>
              Boshqa ma’lumot
              <input value={edInfo} onChange={(e) => setEdInfo(e.target.value)} />
            </label>
          </>
        )}
        <button type="button" className="p w-full mb-2" disabled={busy} onClick={() => void handleSaveProfile()}>
          Saqlash
        </button>
        {!isPersonal && (
          <button type="button" className="d w-full" onClick={() => void handleDeletePerson()}>
            {confirmKey === 'del-person' ? 'Ha, butunlay o‘chirilsin' : 'Odamni o‘chirish'}
          </button>
        )}
      </div>
    );
  }

  // Add operation form view
  if (opForm) {
    const title = opForm === 'plus' ? plusMeta.title : minusMeta.title;
    return (
      <div>
        <button type="button" onClick={() => setOpForm(null)}>
          ← Orqaga
        </button>
        <h2>
          {title} · {person.n}
        </h2>
        <input
          inputMode="decimal"
          placeholder={`Summa (${cur})`}
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
        />
        <input
          placeholder="Izoh (ixtiyoriy)"
          value={commentInput}
          onChange={(e) => setCommentInput(e.target.value)}
        />
        <label>
          To‘lov usuli
          <select value={methodInput} onChange={(e) => setMethodInput(e.target.value)}>
            {PAY_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="p w-full" disabled={busy} onClick={() => void handleSaveNewOp()}>
          Saqlash
        </button>
      </div>
    );
  }

  // Summary drill-down screen (Qarz / Pul berdi / Qarz olindi / Pul berildi / Kirdi / Ishlatdim)
  if (summaryView) {
    const isPlusView = summaryView === 'plus';
    const meta = isPlusView ? plusMeta : minusMeta;
    const filtered = ops
      .map((o, i) => {
        const rawVal = isPersonal && o.h !== undefined ? Number(o.h) : Number(o.a ?? 0);
        return { o, i, rawVal, absVal: Math.abs(rawVal) };
      })
      .filter((x) => !x.o.x && cu(x.o) === cur && (isPlusView ? x.rawVal > 0 : x.rawVal < 0));

    const total = r2(filtered.reduce((s, x) => s + x.absVal, 0));
    const count = filtered.length;
    const avg = count ? r2(total / count) : 0;

    const byMethod: Record<string, { sum: number; count: number }> = {};
    const byMonth: Record<string, { sum: number; count: number }> = {};
    const byComment: Record<string, { sum: number; count: number }> = {};
    filtered.forEach(({ o, absVal }) => {
      const m = o.m || 'Naqd';
      if (!byMethod[m]) byMethod[m] = { sum: 0, count: 0 };
      byMethod[m].sum = r2(byMethod[m].sum + absVal);
      byMethod[m].count++;

      const mk = (o.d || '').slice(3, 10) || '—';
      if (!byMonth[mk]) byMonth[mk] = { sum: 0, count: 0 };
      byMonth[mk].sum = r2(byMonth[mk].sum + absVal);
      byMonth[mk].count++;

      const cKey = (o.c || '').trim() || 'Izohsiz';
      if (!byComment[cKey]) byComment[cKey] = { sum: 0, count: 0 };
      byComment[cKey].sum = r2(byComment[cKey].sum + absVal);
      byComment[cKey].count++;
    });

    const methodEntries = Object.entries(byMethod).sort((a, b) => b[1].sum - a[1].sum);
    const maxMethod = Math.max(1, ...methodEntries.map((x) => x[1].sum));
    const monthEntries = Object.entries(byMonth).sort((a, b) =>
      b[0].split('.').reverse().join('').localeCompare(a[0].split('.').reverse().join('')),
    );
    const maxMonth = Math.max(1, ...monthEntries.map((x) => x[1].sum));
    const commentEntries = Object.entries(byComment).sort((a, b) => b[1].sum - a[1].sum);
    const barColor = isPlusView ? '#0e9f6e' : '#e0354b';

    return (
      <div>
        <button type="button" onClick={() => setSummaryView(null)}>
          ← Orqaga
        </button>
        <h2>
          {meta.title} · {person.n}
        </h2>

        <div className={`hero ${isPlusView ? 'sof-hero' : ''}`}>
          <span>
            {meta.title} ({cur})
          </span>
          <b>{fmt(total, cur)}</b>
          <span>
            {count} ta yozuv · O‘rtacha: {fmt(avg, cur)}
          </span>
        </div>

        <div className="card2">
          <h3 className="mt-0">Izohlar bo‘yicha qisqa statistika</h3>
          {commentEntries.length === 0 ? (
            <small>Yozuv yo‘q.</small>
          ) : (
            commentEntries.map(([key, v]) => (
              <div key={key} className="mb-2 pb-1.5 border-b border-[var(--line)] last:border-b-0 last:pb-0 last:mb-0">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-[13px] truncate">{key}</b>
                  <b className={isPlusView ? 'g text-[13px] shrink-0' : 'd text-[13px] shrink-0'}>
                    {fmt(v.sum, cur)}
                  </b>
                </div>
                <small>
                  {v.count} ta yozuv · {total > 0 ? Math.round((v.sum / total) * 100) : 0}%
                </small>
              </div>
            ))
          )}
        </div>

        {methodEntries.length > 0 && (
          <div className="card2">
            <h3 className="mt-0">To‘lov usuli bo‘yicha</h3>
            {methodEntries.map(([m, v]) => (
              <div key={m} className="mb-2.5 last:mb-0">
                <div className="flex items-center justify-between text-[13px]">
                  <b>{m}</b>
                  <span>
                    {v.count} ta · <b>{fmt(v.sum, cur)}</b>
                  </span>
                </div>
                <div
                  className="h-2.5 rounded-full mt-1"
                  style={{ width: `${Math.max(4, (v.sum / maxMethod) * 100)}%`, background: barColor }}
                />
              </div>
            ))}
          </div>
        )}

        {monthEntries.length > 0 && (
          <div className="card2">
            <h3 className="mt-0">Oylar bo‘yicha</h3>
            {monthEntries.map(([mk, v]) => (
              <div key={mk} className="mb-2.5 last:mb-0">
                <div className="flex items-center justify-between text-[13px]">
                  <b>{mk}</b>
                  <span>
                    {v.count} ta · <b>{fmt(v.sum, cur)}</b>
                  </span>
                </div>
                <div
                  className="h-2.5 rounded-full mt-1"
                  style={{ width: `${Math.max(4, (v.sum / maxMonth) * 100)}%`, background: barColor }}
                />
              </div>
            ))}
          </div>
        )}

        <h3>Barcha yozuvlar ({filtered.length})</h3>
        <small className="block mb-2">Tahrirlash yoki o‘chirish uchun yozuv ustiga bosing.</small>
        {filtered.length === 0 ? (
          <small>Yozuv yo‘q.</small>
        ) : (
          [...filtered].reverse().map(({ o, i, absVal }) => (
            <button
              key={i}
              type="button"
              className="op w-full mb-1.5"
              onClick={() => {
                setOpi(i);
                setConfirmKey('');
              }}
            >
              <span className="who">
                <b>{o.c || meta.sub}</b>
                <small>
                  {o.d} · {o.m || 'Naqd'}
                </small>
              </span>
              <span className="r">
                <b className={isPlusView ? 'g' : 'd'}>
                  {isPlusView ? '+' : '−'}
                  {fmt(absVal, cur)}
                </b>
              </span>
            </button>
          ))
        )}
      </div>
    );
  }

  const tel = (person.ph || '').replace(/[^+\d]/g, '');
  const tgNick = nick(person.tg);
  const tgUrl = tgNick ? `https://t.me/${tgNick}` : tel ? `https://t.me/+${tel.replace('+', '')}` : '';
  const bdInfo = person.bd ? nextBd(person.bd) : null;

  return (
    <div>
      <div className="two mb-2">
        <button type="button" onClick={onBack}>
          ← Orqaga
        </button>
        <button
          type="button"
          onClick={() => {
            setEdN(person.n || '');
            setEdPh(person.ph || '');
            setEdTg(person.tg || '');
            setEdBd(person.bd || '');
            setEdPh2(person.ph2 || '');
            setEdAdr(person.adr || '');
            setEdPas(person.pas || '');
            setEdInfo(person.info || '');
            setEditMode(true);
          }}
        >
          Tahrirlash
        </button>
      </div>

      {/* Centered Profile Card matching Screenshot 5 */}
      <div className="prof">
        <label className="pic">
          {person.img && person.img.startsWith('data:image/') ? (
            <img src={person.img} alt="" className="av" />
          ) : (
            <i className="av">{(person.n || 'S')[0]?.toUpperCase()}</i>
          )}
          <span>📷</span>
          <input type="file" accept="image/*" hidden onChange={(e) => void handleAvatarUpload(e)} />
        </label>
        <h1>{person.n}</h1>
        <small>
          {person.ph ? `${person.ph} ` : ''}
          {lastOp?.d ? `· Oxirgi ${isPersonal ? 'yozuv' : 'xarid'}: ${dmy(lastOp.d).split(',')[0]}` : ''}
        </small>
      </div>

      {!isPersonal && (tel || tgUrl) && (
        <div className="two links mb-2">
          {tel && <a href={`tel:${tel}`}>📞 Qo‘ng‘iroq</a>}
          {tel && <a href={`sms:${tel}`}>✉️ SMS</a>}
          {tgUrl && (
            <a href={tgUrl} target="_blank" rel="noopener noreferrer">
              ✈️ Telegram
            </a>
          )}
        </div>
      )}

      {!isPersonal && !tgNick && (
        <button type="button" className="link" onClick={() => setEditMode(true)}>
          ✈️ Telegram nikini kiritish
        </button>
      )}

      {isCustomer && onStartSaleForCustomer && (
        <button
          type="button"
          className="p w-full mb-2"
          onClick={() => onStartSaleForCustomer(person.id)}
        >
          📦 Mahsulotdan sotish
        </button>
      )}

      {!isPersonal && (
        <details className="card2 mb-2">
          <summary className="cursor-pointer font-semibold text-[13px]">
            🪪 Shaxsiy ma’lumot va hujjatlar ({(person.files || []).length})
          </summary>
          <div className="mt-2 space-y-1">
            {person.bd && bdInfo && (
              <div className="kv">
                <small>Tug‘ilgan kuni</small>
                <span>
                  {dmy(person.bd)} · {bdText(bdInfo)}
                </span>
              </div>
            )}
            {person.adr && (
              <div className="kv">
                <small>Yashash joyi</small>
                <span>{person.adr}</span>
              </div>
            )}
            {person.ph2 && (
              <div className="kv">
                <small>Qo‘shimcha tel</small>
                <span>{person.ph2}</span>
              </div>
            )}
            {person.pas && (
              <div className="kv">
                <small>Pasport</small>
                <span>{person.pas}</span>
              </div>
            )}
            {person.info && (
              <div className="kv">
                <small>Izoh</small>
                <span>{person.info}</span>
              </div>
            )}
            {!person.bd && !person.adr && !person.ph2 && !person.pas && !person.info && (
              <small>Ma’lumot kiritilmagan. «Tahrirlash» orqali qo‘shing.</small>
            )}
            {person.bd && (
              <button
                type="button"
                className="w-full mt-1"
                onClick={() => {
                  downloadBirthdaysIcs([person], person.id);
                  onNotify('Fayl tayyor.');
                }}
              >
                📅 Taqvimga qo‘shish
              </button>
            )}
          </div>
        </details>
      )}

      {/* Currency chips */}
      <div className="chips">
        {(['UZS', 'USD'] as Cur[]).map((u) => (
          <button key={u} type="button" className={cur === u ? 'p' : ''} onClick={() => setCur(u)}>
            {u}
          </button>
        ))}
      </div>

      {/* Summary tiles */}
      <div className="sum">
        <button
          type="button"
          className="tg text-left"
          onClick={() => setSummaryView('plus')}
        >
          {firstBtn.title} ›
          <b className="g">{fmt(plusTotal, cur)}</b>
        </button>
        <button
          type="button"
          className="tr text-left"
          onClick={() => setSummaryView('minus')}
        >
          {secondBtn.title} ›
          <b className="d">{fmt(minusTotal, cur)}</b>
        </button>
        <div className="all">
          {isPersonal
            ? 'Qo‘limda'
            : balance > 0
              ? `${tLabels[1]} (balans)`
              : balance < 0
                ? 'Balans: ortiqcha to‘langan'
                : 'Balans: qarz yo‘q'}
          <b className={isPersonal ? (balance < 0 ? 'd' : 'g') : isCustomer ? (balance > 0 ? 'g' : 'd') : balance > 0 ? 'd' : 'g'}>
            {isPersonal ? fmt(balance, cur) : isCustomer ? fmt(balance, cur) : sh(balance, cur)}
          </b>
        </div>
      </div>

      {/* Tarix / Hisobotlar tabs */}
      <div className="two tabbar">
        <button type="button" className={ptab === 'h' ? 'p' : ''} onClick={() => setPtab('h')}>
          Tarix
        </button>
        <button type="button" className={ptab === 'r' ? 'p' : ''} onClick={() => setPtab('r')}>
          Hisobotlar
        </button>
      </div>

      {ptab === 'r' ? (
        <div className="space-y-2">
          <label>
            Hisobot turi
            <select value={repType} onChange={(e) => setRepType(e.target.value as typeof repType)}>
              <option value="all">Hammasi</option>
              <option value="Chiqim">Chiqim</option>
              <option value="Kirim">Kirim</option>
            </select>
          </label>
          <div className="two">
            <label>
              Dan
              <input type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} />
            </label>
            <label>
              Gacha
              <input type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} />
            </label>
          </div>
          <label>
            Valyuta
            <select value={repCur} onChange={(e) => setRepCur(e.target.value as Cur)}>
              <option value="UZS">UZS</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <label>
            Fayl
            <select value={repFmt} onChange={(e) => setRepFmt(e.target.value as 'pdf' | 'xlsx')}>
              <option value="pdf">PDF</option>
              <option value="xlsx">Excel</option>
            </select>
          </label>
          <label>
            Do‘kon nomi
            <input
              value={sName}
              onChange={(e) => {
                setSName(e.target.value);
                shopSet('name', e.target.value);
              }}
            />
          </label>
          <label>
            Manzil va telefon
            <input
              value={sAddr}
              onChange={(e) => {
                setSAddr(e.target.value);
                shopSet('addr', e.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="p w-full"
            onClick={async () => {
              const rows = ops
                .filter((o) => !o.x && cu(o) === repCur)
                .filter((o) => {
                  const d = isoFromOp(o.d).slice(0, 10);
                  return (!repFrom || d >= repFrom) && (!repTo || d <= repTo);
                })
                .map((o, i) => [
                  i + 1,
                  o.d || '',
                  Number(o.h ?? o.a ?? 0) >= 0 ? plusMeta.title : minusMeta.title,
                  fmt(Math.abs(Number(o.h ?? o.a ?? 0)), repCur),
                  o.m || 'Naqd',
                  o.c || '',
                ]);
              const ok = await exportReportFile(
                repFmt,
                `${person.n} — hisobot`,
                `Davr: ${repFrom || 'boshidan'} - ${repTo || 'bugungacha'}`,
                ['#', 'Sana', 'Turi', 'Summa', 'To‘lov', 'Izoh'],
                rows,
                `hisobot-${person.n || 'shaxs'}`,
                [['Hozirgi balans', isPersonal ? fmt(balance, repCur) : sh(balance, repCur)]],
              );
              onNotify(ok ? 'Hisobot tayyorlandi.' : 'Fayl saqlanmadi.');
            }}
          >
            Hisobot yaratish
          </button>
        </div>
      ) : (
        <>
          <div className="two mb-2">
            <button
              type="button"
              className={`big ${firstBtn.cls}`}
              onClick={() => setOpForm(firstBtn.action)}
            >
              {firstBtn.title}
              <span>{firstBtn.sub}</span>
            </button>
            <button
              type="button"
              className={`big ${secondBtn.cls}`}
              onClick={() => setOpForm(secondBtn.action)}
            >
              {secondBtn.title}
              <span>{secondBtn.sub}</span>
            </button>
          </div>

          <div className="mb-2">
            <button
              type="button"
              onClick={() => void handleCloseDebt()}
              disabled={!balance}
            >
              {confirmKey === 'close' ? `Rostdanmi? ${fmt(Math.abs(balance), cur)}` : 'Qarzni yopish'}
            </button>
          </div>

          <div className="two mb-2">
            <label>
              Dan
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              Gacha
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>

          <div className="chips">
            {(['all', 'Kirim', 'Chiqim'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={flt === k ? 'p' : ''}
                onClick={() => setFlt(k)}
              >
                {k === 'all' ? 'Hammasi' : k}
              </button>
            ))}
          </div>

          {opRows.length === 0 ? (
            <small>Yozuv yo‘q.</small>
          ) : (
            opRows.map(({ o, i, rawVal, meta, runAfter }) => (
              <div key={i} className="line">
                <button
                  type="button"
                  className={`op ${o.x ? 'off' : ''}`}
                  onClick={() => {
                    setOpi(i);
                    setConfirmKey('');
                  }}
                >
                  <span className="who">
                    <b>{meta.title}</b>
                    <small>{o.d}</small>
                    <small>
                      {o.c || meta.sub} · {o.m || 'Naqd'}
                    </small>
                    {o.x ? <small className="d">Bekor qilingan</small> : null}
                  </span>
                  <span className="r">
                    {(() => {
                      const greenPlus = isPersonal || isCustomer ? rawVal >= 0 : rawVal < 0;
                      return (
                        <b className={`amt ${greenPlus ? 'g' : 'd'}`}>
                          {greenPlus ? '+' : '−'}
                          {fmt(Math.abs(rawVal), cur)}
                        </b>
                      );
                    })()}
                    {!o.x && (
                      <small>
                        Balans: {isPersonal || isCustomer ? fmt(runAfter, cur) : sh(runAfter, cur)}
                      </small>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  style={{ flex: 'none', padding: '0 9px', minHeight: 38, fontSize: 13 }}
                  aria-label="Tahrirlash"
                  onClick={() => {
                    setEAmt(String(Math.abs(rawVal)));
                    setEMethod(o.m || 'Naqd');
                    setEComment(o.c || '');
                    setEDate(isoFromOp(o.d));
                    setOpi(i);
                    setOpEdit(true);
                  }}
                >
                  ✏️
                </button>
                <button
                  type="button"
                  className="trash"
                  aria-label="O‘chirish"
                  onClick={() => void handleDeleteOp(i)}
                >
                  {confirmKey === `rm-${i}` ? 'Ha?' : '🗑'}
                </button>
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
}
