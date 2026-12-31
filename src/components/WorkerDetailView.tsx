import { type ChangeEvent, useMemo, useState } from 'react';
import {
  ALL_PERM_ITEMS,
  bal,
  cu,
  dmy,
  exportReportFile,
  fmt,
  generateWorkerCode,
  getOps,
  getWorkerPerms,
  isoFromOp,
  MONTHS,
  nf,
  nick,
  num,
  r2,
  stampRu,
  WEEKDAYS,
  workerAdvDue,
  workerDueFines,
  ymd,
  YORDAMCHI_SUB_PERMS,
  type AllPermKey,
  type Cur,
  type RawOp,
} from '../lib/daftarEngine';
import { deleteRecord, registerWorkerAccess, removeWorkerAccess, saveRecord } from '../lib/firestore';
import { compressImageToDataUrl } from '../lib/format';
import type { DaftarRecord } from '../lib/types';

interface WorkerDetailViewProps {
  workspaceId: string;
  worker: DaftarRecord;
  allRecords?: DaftarRecord[];
  isOwner?: boolean;
  businessName?: string;
  unreadChatCount?: number;
  onOpenChat?: (workerId: string) => void;
  onSaveRecord?: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

const WORK_SAMPLES = ['Raspa', 'Chiska', 'Dazmol upakovka', 'Averlo', 'Chok'];

const normalizeWorkerCode = (raw: string) =>
  raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

export function WorkerDetailView({
  workspaceId,
  worker,
  allRecords,
  isOwner = true,
  businessName = '',
  unreadChatCount = 0,
  onOpenChat,
  onSaveRecord,
  onBack,
  onNotify,
}: WorkerDetailViewProps) {
  const [cur, setCur] = useState<Cur>('UZS');
  const [subView, setSubView] = useState<'main' | 'fines' | 'calendar' | 'edit' | 'pay' | 'adv'>('main');
  const [ptab, setPtab] = useState<'h' | 'r'>('h');
  const [flt, setFlt] = useState<'all' | 'Kirim' | 'Chiqim'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Calendar sub-view state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [calSelDay, setCalSelDay] = useState<string | null>(null);

  // Work entry form
  const [workDate, setWorkDate] = useState(ymd());
  const [workName, setWorkName] = useState('');
  const [workNote, setWorkNote] = useState('');
  const [workQty, setWorkQty] = useState('');
  const [workPrice, setWorkPrice] = useState('');

  // Fine form
  const [fineAmt, setFineAmt] = useState('');
  const [fineReason, setFineReason] = useState('');
  const [finePayAmt, setFinePayAmt] = useState('');
  const [finePayNote, setFinePayNote] = useState('');

  // Advance forms
  const [advGiveAmt, setAdvGiveAmt] = useState('');
  const [advGiveNote, setAdvGiveNote] = useState('');
  const [advRepayAmt, setAdvRepayAmt] = useState('');
  const [advRepayNote, setAdvRepayNote] = useState('');

  // Quick op modal inline
  const [opForm, setOpForm] = useState<'earn' | 'pay' | null>(null);
  const [opAmt, setOpAmt] = useState('');
  const [opNote, setOpNote] = useState('');

  // Edit worker
  const [edN, setEdN] = useState(worker.n || '');
  const [edPh, setEdPh] = useState(worker.ph || '');
  const [edTg, setEdTg] = useState(worker.tg || '');
  const [edBd, setEdBd] = useState(worker.bd || '');
  const [edPas, setEdPas] = useState(worker.pas || '');
  const [edAdr, setEdAdr] = useState(worker.adr || '');
  const [edInfo, setEdInfo] = useState(worker.info || '');
  const [edCode, setEdCode] = useState(worker.code || '');

  // Inline access code editing
  const [codeEditOpen, setCodeEditOpen] = useState(false);
  const [codeDraft, setCodeDraft] = useState(worker.code || '');

  const [confirmKey, setConfirmKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [permOpen, setPermOpen] = useState(false);
  const [permDraft, setPermDraft] = useState<Record<AllPermKey, boolean>>(() => getWorkerPerms(worker));

  // Edit any worker transaction
  const [editOpIdx, setEditOpIdx] = useState<number | null>(null);
  const [editOpAmt, setEditOpAmt] = useState('');
  const [editOpNote, setEditOpNote] = useState('');
  const [editOpDate, setEditOpDate] = useState('');
  const [editOpMethod, setEditOpMethod] = useState('Naqd');

  const ops = useMemo(() => getOps(worker), [worker]);
  const balance = bal(worker, cur);
  const advDue = workerAdvDue(worker);
  const curMonthStr = `${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
  const monthFines = workerDueFines(worker, (o) => (o.d || '').slice(3, 10) === curMonthStr);
  const monthGivenFines = r2(
    ops
      .filter((o) => o.fine && !o.x && cu(o) === cur && (o.d || '').slice(3, 10) === curMonthStr)
      .reduce((s, o) => s - Number(o.a ?? 0), 0),
  );
  const totalEarned = r2(
    ops
      .filter((o) => !o.x && cu(o) === cur && !o.av && !o.avq && !o.fp && !o.fine && Number(o.a ?? 0) > 0)
      .reduce((s, o) => s + Number(o.a ?? 0), 0),
  );
  const totalPaid = r2(
    ops
      .filter((o) => !o.x && cu(o) === cur && !o.av && !o.avq && !o.fp && !o.fine && Number(o.a ?? 0) < 0)
      .reduce((s, o) => s - Number(o.a ?? 0), 0),
  );

  const lastOp = useMemo(() => [...ops].reverse().find((o) => !o.x && Number(o.a ?? 0) > 0), [ops]);

  const cleanCode = String(worker.code || '').trim().toUpperCase();

  const saveWorkerDoc = async (nextPayload: Record<string, unknown>) => {
    const safe = {
      ...nextPayload,
      k: typeof nextPayload.k === 'string' && nextPayload.k ? nextPayload.k : worker.k || 'x',
      ops: Array.isArray(nextPayload.ops)
        ? (nextPayload.ops as Record<string, unknown>[])
        : (worker.ops as Record<string, unknown>[]),
    };
    if (onSaveRecord) {
      await onSaveRecord(worker.id, safe);
    } else {
      await saveRecord(workspaceId, worker.id, safe);
    }
  };

  const findCodeOwner = (rawCode: string): DaftarRecord | undefined => {
    const norm = normalizeWorkerCode(rawCode);
    if (norm.length < 4) return undefined;
    const pool = allRecords && allRecords.length > 0 ? allRecords : [worker];
    return pool.find(
      (r) =>
        r.k === 'x' &&
        r.id !== worker.id &&
        normalizeWorkerCode(String(r.code || '')) === norm,
    );
  };

  const edCodeConflict = findCodeOwner(edCode);
  const draftCodeConflict = findCodeOwner(codeDraft);

  async function updateWorkerCode(rawNext: string) {
    const nextCode = normalizeWorkerCode(rawNext);
    if (nextCode.length < 4) {
      onNotify('Kod kamida 4 ta harf/raqam bo‘lsin.');
      return;
    }
    const existingOwner = findCodeOwner(nextCode);
    if (existingOwner) {
      onNotify(`Bu kod allaqachon «${existingOwner.n || 'Xodim'}» ga biriktirilgan. Boshqa kod kiriting.`);
      return;
    }
    const oldCode = cleanCode;
    setBusy(true);
    try {
      await saveWorkerDoc({
        ...worker,
        code: nextCode,
        at: Date.now(),
      });
      if (oldCode && oldCode !== nextCode && businessName) {
        void removeWorkerAccess(businessName, oldCode);
      }
      if (businessName) {
        void registerWorkerAccess(workspaceId, businessName, worker.id, worker.n || 'Xodim', nextCode);
      }
      setCodeEditOpen(false);
      onNotify('Kirish kodi yangilandi.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kod saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }

  async function persistOps(nextOps: RawOp[], msg?: string) {
    setBusy(true);
    try {
      await saveWorkerDoc({
        ...worker,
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

  async function handleAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 0.82, 180000);
      await saveWorkerDoc({ ...worker, img: dataUrl, at: Date.now() });
      onNotify('Rasm saqlandi.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rasm yuklanmadi.');
    }
  }

  async function handleAddWork() {
    const q = num(workQty);
    const pr = num(workPrice);
    const name = workName.trim();
    const note = workNote.trim();
    if ((!name && !note) || !(q > 0) || !(pr > 0)) {
      onNotify('Ish turi (yoki nomi), soni va narxini kiriting.');
      return;
    }
    const dStr = workDate
      ? `${workDate.split('-').reverse().join('.')}, ${stampRu().slice(12, 17)}`
      : stampRu();
    const totalSum = r2(q * pr);
    const label = name && note
      ? `${name} (${note}): ${q} × ${pr}`
      : `${name || note}: ${q} × ${pr}`;
    const ok = await persistOps(
      [...ops, { a: totalSum, u: 'UZS', c: label, d: dStr, m: 'Naqd' }],
      `Ish qo‘shildi: +${fmt(totalSum, 'UZS')}`,
    );
    if (ok) {
      setWorkName('');
      setWorkNote('');
      setWorkQty('');
      setWorkPrice('');
    }
  }

  async function handleAddFine() {
    const a = num(fineAmt);
    if (!a || !fineReason.trim()) {
      onNotify('Jarima summasi va sababini yozing.');
      return;
    }
    const ok = await persistOps(
      [...ops, { a: -a, u: cur, c: `Jarima: ${fineReason.trim()}`, fine: 1, d: stampRu(), m: 'Naqd' }],
      'Jarima yozildi.',
    );
    if (ok) {
      setFineAmt('');
      setFineReason('');
    }
  }

  async function handleAdvGive() {
    const v = num(advGiveAmt);
    if (!(v > 0)) return onNotify('Summani yozing.');
    const ok = await persistOps(
      [...ops, { a: -v, u: 'UZS', av: 1, c: advGiveNote.trim(), d: stampRu(), m: 'Naqd' }],
      'Avans berildi.',
    );
    if (ok) {
      setAdvGiveAmt('');
      setAdvGiveNote('');
    }
  }

  async function handleAdvRepay() {
    const v = num(advRepayAmt);
    if (!(v > 0)) return onNotify('Summani yozing.');
    if (v > advDue) return onNotify(`Qoldiqdan ko‘p: ${fmt(advDue)}`);
    const ok = await persistOps(
      [...ops, { a: v, u: 'UZS', avq: 1, c: advRepayNote.trim(), d: stampRu(), m: 'Naqd' }],
      'Avans qoplandi.',
    );
    if (ok) {
      setAdvRepayAmt('');
      setAdvRepayNote('');
    }
  }

  async function handleDeleteOp(idx: number) {
    const k = `rm-${idx}`;
    if (confirmKey !== k) {
      setConfirmKey(k);
      return;
    }
    await persistOps(ops.filter((_, j) => j !== idx), 'O‘chirildi.');
    setConfirmKey('');
  }

  const openEditOp = (idx: number) => {
    const o = ops[idx];
    if (!o) return;
    setEditOpIdx(idx);
    setEditOpAmt(String(Math.abs(Number(o.a ?? 0))));
    setEditOpNote(String(o.c || ''));
    setEditOpDate(isoFromOp(o.d));
    setEditOpMethod(String(o.m || 'Naqd'));
  };

  async function handleSaveOpEdit() {
    if (editOpIdx === null || !ops[editOpIdx]) return;
    const orig = ops[editOpIdx];
    const amt = num(editOpAmt);
    if (!(amt > 0)) {
      onNotify('Summani kiriting.');
      return;
    }
    const isPos = Number(orig.a ?? 0) >= 0;
    const dateStr = editOpDate
      ? `${editOpDate.slice(0, 10).split('-').reverse().join('.')}, ${editOpDate.slice(11, 16) || '12:00'}`
      : orig.d || stampRu();
    const next = ops.map((x, j) =>
      j === editOpIdx
        ? {
            ...x,
            a: isPos ? amt : -amt,
            c: editOpNote.trim(),
            m: editOpMethod || x.m || 'Naqd',
            d: dateStr,
          }
        : x,
    );
    await persistOps(next, 'Yozuv tahrirlandi.');
    setEditOpIdx(null);
  }

  // ---- SUB-VIEW: Edit any worker transaction ----
  if (isOwner && editOpIdx !== null && ops[editOpIdx]) {
    const orig = ops[editOpIdx];
    const origLabel = orig.av
      ? 'Avans'
      : orig.avq
        ? 'Avans qoplandi'
        : orig.fp
          ? 'Jarima to‘lovi'
          : orig.fine
            ? 'Jarima'
            : Number(orig.a ?? 0) >= 0
              ? 'Ishlab topilgan'
              : 'To‘lov';
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setEditOpIdx(null)}>← Orqaga</button>
          <h1>Yozuvni tahrirlash</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <small className="block mb-2 v font-semibold">{origLabel} · {cu(orig)}</small>
          <label>
            Summa ({cu(orig)})
            <input
              type="text"
              inputMode="decimal"
              value={editOpAmt}
              onChange={(e) => setEditOpAmt(e.target.value)}
            />
          </label>
          <label>
            Izoh
            <input value={editOpNote} onChange={(e) => setEditOpNote(e.target.value)} />
          </label>
          <label>
            To‘lov usuli
            <select value={editOpMethod} onChange={(e) => setEditOpMethod(e.target.value)}>
              <option value="Naqd">Naqd</option>
              <option value="Karta">Karta</option>
              <option value="O‘tkazma">O‘tkazma</option>
            </select>
          </label>
          <label>
            Sana va vaqt
            <input
              type="datetime-local"
              value={editOpDate}
              onChange={(e) => setEditOpDate(e.target.value)}
            />
          </label>
          <div className="two mt-2">
            <button type="button" onClick={() => setEditOpIdx(null)}>Bekor</button>
            <button type="button" className="p" disabled={busy} onClick={() => void handleSaveOpEdit()}>
              Saqlash
            </button>
          </div>
          <button
            type="button"
            className="trash w-full mt-2"
            style={{ padding: 10 }}
            disabled={busy}
            onClick={async () => {
              const idx = editOpIdx;
              await handleDeleteOp(idx);
              if (confirmKey === `rm-${idx}`) setEditOpIdx(null);
            }}
          >
            {confirmKey === `rm-${editOpIdx}` ? 'Rostdan ham o‘chirilsin?' : '🗑 Yozuvni o‘chirish'}
          </button>
        </div>
      </div>
    );
  }

  // ---- SUB-VIEW: Jarima · {name} (Screenshot 9) ----
  if (subView === 'fines') {
    const totalDue = workerDueFines(worker);
    const fineOps = ops
      .map((o, i) => ({ o, i }))
      .filter((x) => (x.o.fine || x.o.fp) && !x.o.x && cu(x.o) === cur)
      .reverse();

    const byMonth: Record<string, { e: number; f: number }> = {};
    const byWork: Record<string, [number, number]> = {};
    const byReason: Record<string, [number, number]> = {};
    ops.forEach((o) => {
      if (o.x || cu(o) !== cur) return;
      const mk = (o.d || '').slice(3, 10) || '—';
      if (!byMonth[mk]) byMonth[mk] = { e: 0, f: 0 };
      if (o.fine) {
        byMonth[mk].f += -Number(o.a ?? 0);
        const r = String(o.c || '').replace('Jarima: ', '') || 'Izohsiz';
        if (!byReason[r]) byReason[r] = [0, 0];
        byReason[r][0]++;
        byReason[r][1] += -Number(o.a ?? 0);
      } else if (Number(o.a ?? 0) > 0 && !o.fp && !o.avq) {
        byMonth[mk].e += Number(o.a ?? 0);
        const m = String(o.c || '').match(/^(.*?): ([\d.]+) × /);
        const n = m ? m[1] : o.c || 'Boshqa';
        if (!byWork[n]) byWork[n] = [0, 0];
        byWork[n][0] += m ? Number(m[2]) : 1;
        byWork[n][1] += Number(o.a ?? 0);
      }
    });
    const maxM = Math.max(1, ...Object.values(byMonth).flatMap((m) => [m.e, m.f]));
    const monthEntries = Object.entries(byMonth).sort((a, b) =>
      b[0].split('.').reverse().join('').localeCompare(a[0].split('.').reverse().join('')),
    );
    const workEntries = Object.entries(byWork).sort((a, b) => b[1][1] - a[1][1]);
    const reasonEntries = Object.entries(byReason).sort((a, b) => b[1][1] - a[1][1]);

    return (
      <div>
        <button type="button" onClick={() => setSubView('main')}>
          ← Orqaga
        </button>
        <h2>Jarima · {worker.n}</h2>
        <div className="total">
          Jami
          <b>{fmt(totalDue, cur)}</b>
        </div>
        <small className="mb-2">Tahrirlash uchun yozuvni bosing, o‘chirish uchun 🗑.</small>
        {fineOps.length === 0 && <small className="mb-2">Yozuv yo‘q.</small>}

        <div className="card2">
          <h3 className="mt-0">Jarimalar tarixi</h3>
          <p className="text-[13px] mb-2">
            To‘lanmagan: <b>{fmt(totalDue, cur)}</b>
          </p>
          {totalDue > 0 && (
            <div className="mb-2 space-y-1.5">
              <div className="two">
                <input
                  inputMode="numeric"
                  placeholder="To‘lov summasi"
                  value={finePayAmt}
                  onChange={(e) => setFinePayAmt(e.target.value)}
                />
                <input
                  placeholder="Izoh"
                  value={finePayNote}
                  onChange={(e) => setFinePayNote(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="p"
                onClick={async () => {
                  const v = num(finePayAmt);
                  if (!(v > 0) || v > totalDue) return onNotify('To‘g‘ri summa kiriting.');
                  await persistOps([
                    ...ops,
                    { a: v, u: cur, fp: 1, c: finePayNote.trim(), d: stampRu(), m: 'Naqd' },
                  ]);
                  setFinePayAmt('');
                  setFinePayNote('');
                }}
              >
                To‘lov qildi
              </button>
            </div>
          )}
          {fineOps.map(({ o, i }) => (
            <div key={i} className="line">
              <div className="op">
                <span className="who">
                  <b>
                    {o.z ? 'Jarima o‘chirildi' : o.fp ? 'Jarima to‘lovi' : 'Jarima'}:{' '}
                    {fmt(Math.abs(Number(o.a ?? 0)), cur)}
                  </b>
                  <small>
                    {String(o.c || '').replace('Jarima: ', '')} · {o.d}
                  </small>
                </span>
              </div>
              {isOwner && (
                <button
                  type="button"
                  style={{ flex: 'none', padding: '0 9px', minHeight: 38, fontSize: 13 }}
                  aria-label="Tahrirlash"
                  onClick={() => openEditOp(i)}
                >
                  ✏️
                </button>
              )}
              <button type="button" className="trash" onClick={() => void handleDeleteOp(i)}>
                {confirmKey === `rm-${i}` ? 'Ha?' : '🗑'}
              </button>
            </div>
          ))}
        </div>

        <div className="card2">
          <h3 className="mt-0">Oylar bo‘yicha</h3>
          {monthEntries.length === 0 ? (
            <small>Yozuv yo‘q.</small>
          ) : (
            monthEntries.map(([mk, m]) => (
              <div key={mk} className="mb-3">
                <b className="text-[13.5px]">{mk}</b>
                <small className="mt-1">
                  Ish haqi: <b>{fmt(m.e, cur)}</b>
                </small>
                <div
                  className="h-3.5 rounded-full mt-1"
                  style={{ width: `${Math.max(2, (m.e / maxM) * 100)}%`, background: '#0e9f6e' }}
                />
                <small className="mt-1.5">
                  Jarima: <b>{fmt(m.f, cur)}</b>
                </small>
                <div
                  className="h-3.5 rounded-full mt-1"
                  style={{ width: `${Math.max(2, (m.f / maxM) * 100)}%`, background: '#e0354b' }}
                />
              </div>
            ))
          )}
        </div>

        <div className="card2">
          <h3 className="mt-0">Ishlar bo‘yicha</h3>
          {workEntries.length === 0 ? (
            <small>Ish yozilmagan.</small>
          ) : (
            workEntries.map(([n, v], i) => (
              <div key={n} className="mb-2">
                <b>
                  {i === 0 ? '🏆 ' : ''}
                  {n}
                </b>
                <small>
                  {v[0]} ta · {fmt(v[1], cur)}
                </small>
              </div>
            ))
          )}
        </div>

        <div className="card2">
          <h3 className="mt-0">Jarima nega yozilgan</h3>
          {reasonEntries.length === 0 ? (
            <small>Jarima yo‘q. Zo‘r natija!</small>
          ) : (
            reasonEntries.map(([r, v]) => (
              <div key={r} className="mb-2">
                <b>{r}</b>
                <small>
                  {v[0]} marta · {fmt(v[1], cur)}
                </small>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ---- SUB-VIEW: Monthly Daily-Earnings Calendar Grid (Screenshot 10) ----
  if (subView === 'calendar') {
    const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayStr = ymd();

    const earnOps = ops
      .map((o, i) => ({ o, i, day: isoFromOp(o.d).slice(0, 10) }))
      .filter((x) => !x.o.x && cu(x.o) === cur && !x.o.av && !x.o.avq && !x.o.fp && !x.o.fine && Number(x.o.a ?? 0) > 0 && x.day.startsWith(monthPrefix));

    const monthTotal = r2(earnOps.reduce((s, x) => s + Number(x.o.a ?? 0), 0));
    const dayMap: Record<string, { sum: number; count: number }> = {};
    earnOps.forEach((x) => {
      if (!dayMap[x.day]) dayMap[x.day] = { sum: 0, count: 0 };
      dayMap[x.day].sum = r2(dayMap[x.day].sum + Number(x.o.a ?? 0));
      dayMap[x.day].count++;
    });
    const workedDays = Object.keys(dayMap).length;

    const displayedOps = (calSelDay ? earnOps.filter((x) => x.day === calSelDay) : earnOps).reverse();

    const shiftCal = (delta: number) => {
      const d = new Date(calYear, calMonth + delta, 1);
      setCalYear(d.getFullYear());
      setCalMonth(d.getMonth());
      setCalSelDay(null);
    };

    return (
      <div>
        <div className="earn-top">
          <div className="earn-tl">
            <button type="button" onClick={() => setSubView('main')}>
              ← Orqaga
            </button>
            <h2>{worker.n}</h2>
            <small>Ishlab topilgan · {cur}</small>
          </div>
          <div className="earn-tot">
            <small>Umumiy oylik</small>
            <b>{fmt(monthTotal, cur)}</b>
          </div>
        </div>

        <div className="earn-bar">
          <button type="button" onClick={() => shiftCal(-1)} aria-label="Oldingi oy">
            ‹
          </button>
          <div className="earn-mon">
            <b>
              {MONTHS[calMonth]} {calYear}
            </b>
            <small>{workedDays} kun ishlagan</small>
          </div>
          <button type="button" onClick={() => shiftCal(1)} aria-label="Keyingi oy">
            ›
          </button>
        </div>

        <div className="earn-grid">
          {Array.from({ length: daysInMonth }, (_, idx) => {
            const dNum = idx + 1;
            const dateStr = `${monthPrefix}-${String(dNum).padStart(2, '0')}`;
            const weekday = WEEKDAYS[new Date(calYear, calMonth, dNum).getDay()];
            const info = dayMap[dateStr];
            const isToday = dateStr === todayStr;
            const isSel = calSelDay === dateStr;
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setCalSelDay(isSel ? null : dateStr)}
                className={`earn-cell ${info ? 'has' : ''} ${isToday ? 'today' : ''} ${isSel ? 'sel' : ''}`}
              >
                <span className="ec-top">
                  <span className="ec-d">{dNum}</span>
                  <span className="ec-w">{weekday}</span>
                </span>
                <span className="ec-v">{info ? nf(info.sum) : '0'}</span>
                {info && <span className="ec-c">{info.count} ta</span>}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between mb-1">
          <b className="text-[14px]">
            {calSelDay ? `${dmy(calSelDay)} yozuvlari` : `${MONTHS[calMonth]} ${calYear} yozuvlari`}
          </b>
          {calSelDay && (
            <button
              type="button"
              className="text-xs px-2.5 py-1 rounded-full"
              style={{ borderColor: 'var(--main)', color: 'var(--main)' }}
              onClick={() => setCalSelDay(null)}
            >
              Hammasi
            </button>
          )}
        </div>
        <small className="mb-2">Kun ustiga bossangiz, shu kungi yozuvlar ajratib ko‘rsatiladi.</small>

        {displayedOps.length === 0 ? (
          <small>Yozuv yo‘q.</small>
        ) : (
          displayedOps.map(({ o, i }) => (
            <div key={i} className="line">
              <div className="op">
                <span className="who">
                  <b>Ishlab topilgan</b>
                  <small>{o.d}</small>
                  <small>
                    {o.c || 'Ish haqi'} · {o.m || 'Naqd'}
                  </small>
                </span>
                <span className="r">
                  <b className="g">+{fmt(Number(o.a ?? 0), cur)}</b>
                </span>
              </div>
              {isOwner && (
                <button
                  type="button"
                  style={{ flex: 'none', padding: '0 9px', minHeight: 38, fontSize: 13 }}
                  aria-label="Tahrirlash"
                  onClick={() => openEditOp(i)}
                >
                  ✏️
                </button>
              )}
              <button type="button" className="trash" onClick={() => void handleDeleteOp(i)}>
                {confirmKey === `rm-${i}` ? 'Ha?' : '🗑'}
              </button>
            </div>
          ))
        )}
      </div>
    );
  }

  // ---- SUB-VIEW: Edit worker (full personal profile matching customer/person records) ----
  if (subView === 'edit') {
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setSubView('main')}>
            ← Orqaga
          </button>
          <h1>Tahrirlash</h1>
          <span className="w-[38px]" />
        </div>

        <div className="flex flex-col items-center my-3">
          <label className="relative cursor-pointer" style={{ width: 108, height: 108 }}>
            {worker.img && worker.img.startsWith('data:image/') ? (
              <img
                src={worker.img}
                alt=""
                className="w-full h-full rounded-full object-cover border-2 border-[var(--main)]"
              />
            ) : (
              <div
                className="w-full h-full rounded-full flex items-center justify-center font-extrabold text-[40px] text-white border-2 border-[var(--main)]"
                style={{ background: 'linear-gradient(135deg, #6a35e8, #2f6fe0)' }}
              >
                {(edN || worker.n || 'X')[0]?.toUpperCase()}
              </div>
            )}
            <span
              className="absolute bottom-0 right-0 w-9 h-9 rounded-full flex items-center justify-center text-[16px] shadow-md"
              style={{ background: 'var(--main)', color: '#fff', border: '2px solid var(--card)' }}
            >
              📷
            </span>
            <input type="file" accept="image/*" hidden onChange={(e) => void handleAvatar(e)} />
          </label>
          <small className="mt-1.5">Rasmni o‘zgartirish uchun bosing</small>
        </div>

        <div className="card2 space-y-1">
          <label>
            To‘liq ism
            <input value={edN} onChange={(e) => setEdN(e.target.value)} placeholder="Ism familiya" />
          </label>
          <label>
            Telefon raqam
            <input type="tel" value={edPh} onChange={(e) => setEdPh(e.target.value)} placeholder="+998..." />
          </label>
          <label>
            Telegram niki
            <input placeholder="@username" value={edTg} onChange={(e) => setEdTg(e.target.value)} />
          </label>
          <label>
            Tug‘ilgan kuni
            <input type="date" value={edBd} onChange={(e) => setEdBd(e.target.value)} />
          </label>
          <label>
            Pasport / ID raqami
            <input placeholder="AA 1234567" value={edPas} onChange={(e) => setEdPas(e.target.value)} />
          </label>
          <label>
            Yashash manzili
            <input placeholder="Shahar, tuman, ko‘cha..." value={edAdr} onChange={(e) => setEdAdr(e.target.value)} />
          </label>
          <label>
            Shaxsiy ma’lumot / lavozim / izoh
            <textarea
              rows={3}
              placeholder="Lavozimi, staji, oilaviy ahvoli yoki qo‘shimcha ma’lumot..."
              value={edInfo}
              onChange={(e) => setEdInfo(e.target.value)}
            />
          </label>
          <label>
            Xodim kirish kodi
            <input
              value={edCode}
              onChange={(e) => setEdCode(e.target.value.toUpperCase())}
              style={{
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                borderColor: edCodeConflict ? 'var(--debt)' : undefined,
              }}
            />
            {edCodeConflict && (
              <small className="block mt-1 font-semibold" style={{ color: 'var(--debt)' }}>
                ⚠️ Bu kod allaqachon «{edCodeConflict.n || 'Xodim'}» ga biriktirilgan! Boshqa kod yozing.
              </small>
            )}
          </label>
        </div>

        <button
          type="button"
          className="p w-full mb-2 mt-2"
          disabled={busy || Boolean(edCodeConflict)}
          onClick={async () => {
            if (!edN.trim()) return onNotify('Ismni yozing.');
            const oldCode = cleanCode;
            const nextCode = normalizeWorkerCode(edCode);
            if (nextCode && nextCode.length < 4) {
              return onNotify('Kod kamida 4 ta harf/raqam bo‘lsin.');
            }
            const conflict = nextCode ? findCodeOwner(nextCode) : undefined;
            if (conflict) {
              return onNotify(`Bu kod allaqachon «${conflict.n || 'Xodim'}» ga biriktirilgan. Boshqa kod kiriting.`);
            }
            setBusy(true);
            try {
              await saveWorkerDoc({
                ...worker,
                n: edN.trim(),
                ph: edPh.trim(),
                tg: nick(edTg),
                bd: edBd.trim(),
                pas: edPas.trim(),
                adr: edAdr.trim(),
                info: edInfo.trim(),
                code: nextCode || oldCode,
                at: Date.now(),
              });
              if (businessName && (nextCode || oldCode)) {
                if (oldCode && nextCode && oldCode !== nextCode) {
                  void removeWorkerAccess(businessName, oldCode);
                }
                void registerWorkerAccess(
                  workspaceId,
                  businessName,
                  worker.id,
                  edN.trim(),
                  nextCode || oldCode,
                );
              }
              setSubView('main');
              onNotify('Saqlandi.');
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Saqlanmadi.');
            } finally {
              setBusy(false);
            }
          }}
        >
          Saqlash
        </button>
        <button
          type="button"
          className="d w-full"
          onClick={async () => {
            if (confirmKey !== 'del-wk') {
              setConfirmKey('del-wk');
              return;
            }
            await deleteRecord(workspaceId, worker.id);
            if (businessName && cleanCode) {
              void removeWorkerAccess(businessName, cleanCode);
            }
            onNotify('Xodim o‘chirildi.');
            onBack();
          }}
        >
          {confirmKey === 'del-wk' ? 'Ha, butunlay o‘chirilsin' : 'Xodimni o‘chirish'}
        </button>
      </div>
    );
  }

  // ---- SUB-VIEW: To'lov / Avans short statistics & comment history ----
  if (subView === 'pay' || subView === 'adv') {
    const isAdv = subView === 'adv';
    const filtered = ops
      .map((o, i) => ({ o, i, val: Number(o.a ?? 0), absVal: Math.abs(Number(o.a ?? 0)) }))
      .filter((x) => {
        if (x.o.x || cu(x.o) !== cur) return false;
        if (isAdv) return Boolean(x.o.av || x.o.avq);
        return !x.o.av && !x.o.avq && !x.o.fp && !x.o.fine && x.val < 0;
      });

    const givenTotal = isAdv
      ? r2(filtered.filter((x) => x.o.av).reduce((s, x) => s + x.absVal, 0))
      : r2(filtered.reduce((s, x) => s + x.absVal, 0));
    const repaidTotal = isAdv
      ? r2(filtered.filter((x) => x.o.avq).reduce((s, x) => s + x.absVal, 0))
      : 0;
    const heroTotal = isAdv ? Math.max(0, r2(givenTotal - repaidTotal)) : givenTotal;
    const count = filtered.length;
    const avg = count ? r2(filtered.reduce((s, x) => s + x.absVal, 0) / count) : 0;

    const byMonth: Record<string, { sum: number; count: number }> = {};
    const byMethod: Record<string, { sum: number; count: number }> = {};
    const byComment: Record<string, { sum: number; count: number }> = {};
    filtered.forEach(({ o, absVal }) => {
      const mk = (o.d || '').slice(3, 10) || '—';
      if (!byMonth[mk]) byMonth[mk] = { sum: 0, count: 0 };
      byMonth[mk].sum = r2(byMonth[mk].sum + absVal);
      byMonth[mk].count++;

      const m = o.m || 'Naqd';
      if (!byMethod[m]) byMethod[m] = { sum: 0, count: 0 };
      byMethod[m].sum = r2(byMethod[m].sum + absVal);
      byMethod[m].count++;

      const cKey = (o.c || '').trim() || 'Izohsiz';
      if (!byComment[cKey]) byComment[cKey] = { sum: 0, count: 0 };
      byComment[cKey].sum = r2(byComment[cKey].sum + absVal);
      byComment[cKey].count++;
    });

    const commentEntries = Object.entries(byComment).sort((a, b) => b[1].sum - a[1].sum);
    const monthEntries = Object.entries(byMonth).sort((a, b) =>
      b[0].split('.').reverse().join('').localeCompare(a[0].split('.').reverse().join('')),
    );
    const methodEntries = Object.entries(byMethod).sort((a, b) => b[1].sum - a[1].sum);
    const maxMonth = Math.max(1, ...monthEntries.map((x) => x[1].sum));
    const maxMethod = Math.max(1, ...methodEntries.map((x) => x[1].sum));
    const sumAllAbs = Math.max(1, filtered.reduce((s, x) => s + x.absVal, 0));

    return (
      <div>
        <button type="button" onClick={() => setSubView('main')}>
          ← Orqaga
        </button>
        <h2>
          {isAdv ? 'Avans' : 'To‘lov'} · {worker.n}
        </h2>

        <div className="hero">
          <span>{isAdv ? 'Qaytmagan avans qoldig‘i' : `Jami to‘lov (${cur})`}</span>
          <b>{fmt(heroTotal, cur)}</b>
          <span>
            {isAdv
              ? `Berildi: ${fmt(givenTotal, cur)} · Qoplandi: ${fmt(repaidTotal, cur)}`
              : `${count} ta yozuv · O‘rtacha: ${fmt(avg, cur)}`}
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
                  <b className="d text-[13px] shrink-0">{fmt(v.sum, cur)}</b>
                </div>
                <small>
                  {v.count} ta yozuv · {Math.round((v.sum / sumAllAbs) * 100)}%
                </small>
              </div>
            ))
          )}
        </div>

        {methodEntries.length > 0 && (
          <div className="card2">
            <h3 className="mt-0">To‘lov usuli bo‘yicha</h3>
            {methodEntries.map(([m, v]) => (
              <div key={m} className="mb-2 last:mb-0">
                <div className="flex items-center justify-between text-[13px]">
                  <b>{m}</b>
                  <span>
                    {v.count} ta · <b>{fmt(v.sum, cur)}</b>
                  </span>
                </div>
                <div
                  className="h-2.5 rounded-full mt-1"
                  style={{ width: `${Math.max(4, (v.sum / maxMethod) * 100)}%`, background: '#6a35e8' }}
                />
              </div>
            ))}
          </div>
        )}

        {monthEntries.length > 0 && (
          <div className="card2">
            <h3 className="mt-0">Oylar bo‘yicha</h3>
            {monthEntries.map(([mk, v]) => (
              <div key={mk} className="mb-2 last:mb-0">
                <div className="flex items-center justify-between text-[13px]">
                  <b>{mk}</b>
                  <span>
                    {v.count} ta · <b>{fmt(v.sum, cur)}</b>
                  </span>
                </div>
                <div
                  className="h-2.5 rounded-full mt-1"
                  style={{ width: `${Math.max(4, (v.sum / maxMonth) * 100)}%`, background: isAdv ? '#d97706' : '#0e9f6e' }}
                />
              </div>
            ))}
          </div>
        )}

        <h3>Barcha yozuvlar ({filtered.length})</h3>
        {filtered.length === 0 ? (
          <small>Yozuv yo‘q.</small>
        ) : (
          [...filtered].reverse().map(({ o, i, absVal }) => (
            <div key={i} className="line">
              <div className="op">
                <span className="who">
                  <b>
                    {isAdv ? (o.av ? 'Avans berildi' : 'Avans qoplandi') : 'To‘lov'}
                  </b>
                  <small>
                    {o.d} · {o.m || 'Naqd'}
                  </small>
                  {o.c && <small>{o.c}</small>}
                </span>
                <span className="r">
                  <b className={isAdv && o.avq ? 'g' : 'd'}>
                    {isAdv && o.avq ? '+' : '−'}
                    {fmt(absVal, cur)}
                  </b>
                </span>
              </div>
              {isOwner && (
                <>
                  <button
                    type="button"
                    style={{ flex: 'none', padding: '0 9px', minHeight: 38, fontSize: 13 }}
                    aria-label="Tahrirlash"
                    onClick={() => openEditOp(i)}
                  >
                    ✏️
                  </button>
                  <button type="button" className="trash" onClick={() => void handleDeleteOp(i)}>
                    {confirmKey === `rm-${i}` ? 'Ha?' : '🗑'}
                  </button>
                </>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // ---- MAIN WORKER VIEW (Screenshots 7 & 8) ----
  const histRows = (() => {
    let run = 0;
    return ops
      .map((o, i) => {
        if (!o.x && cu(o) === cur) run = r2(run + Number(o.a ?? 0));
        const day = isoFromOp(o.d).slice(0, 10);
        const title = o.av
          ? 'Avans'
          : o.avq
            ? 'Avans qoplandi'
            : o.fp
              ? 'Jarima to‘lovi'
              : o.fine
                ? 'Jarima'
                : Number(o.a ?? 0) > 0
                  ? 'Ishlab topilgan'
                  : 'To‘lov';
        const isPos = Number(o.a ?? 0) >= 0;
        const ok =
          cu(o) === cur &&
          (flt === 'all' || (flt === 'Kirim' && isPos) || (flt === 'Chiqim' && !isPos)) &&
          (!from || day >= from) &&
          (!to || day <= to);
        return { o, i, run, title, isPos, ok };
      })
      .filter((x) => x.ok)
      .reverse();
  })();

  const tgNick = nick(worker.tg);

  return (
    <div className="wk-compact">
      {isOwner ? (
        <div className="two">
          <button type="button" onClick={onBack}>
            ← Orqaga
          </button>
          <button
            type="button"
            onClick={() => {
              setEdN(worker.n || '');
              setEdPh(worker.ph || '');
              setEdTg(worker.tg || '');
              setEdBd(worker.bd || '');
              setEdPas(worker.pas || '');
              setEdAdr(worker.adr || '');
              setEdInfo(worker.info || '');
              setEdCode(worker.code || '');
              setSubView('edit');
            }}
          >
            Tahrirlash
          </button>
        </div>
      ) : (
        <div className="mb-1">
          <b className="text-[16px] v">Shaxsiy profilim</b>
        </div>
      )}

      {/* Prominent worker profile card with portrait photo */}
      <div
        className="card2 flex items-center gap-3"
        style={{ padding: isOwner ? '12px 14px' : '10px 12px' }}
      >
        <label
          className="relative cursor-pointer shrink-0"
          style={{ width: isOwner ? 84 : 62, height: isOwner ? 84 : 62 }}
        >
          {worker.img && worker.img.startsWith('data:image/') ? (
            <img
              src={worker.img}
              alt=""
              className="w-full h-full rounded-full object-cover"
              style={{ border: '2.5px solid var(--main)' }}
            />
          ) : (
            <i
              className="w-full h-full rounded-full flex items-center justify-center font-extrabold not-italic text-white"
              style={{
                fontSize: isOwner ? 32 : 24,
                background: 'linear-gradient(135deg, #6a35e8, #2f6fe0)',
                border: '2.5px solid var(--main)',
              }}
            >
              {(worker.n || 'X')[0]?.toUpperCase()}
            </i>
          )}
          <span
            className="absolute bottom-0 right-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] shadow"
            style={{ background: 'var(--main)', color: '#fff', border: '2px solid var(--card)' }}
          >
            📷
          </span>
          <input type="file" accept="image/*" hidden onChange={(e) => void handleAvatar(e)} />
        </label>
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-[18px] leading-tight truncate">{worker.n}</h1>
          {worker.ph && <small className="block mt-0.5">{worker.ph}</small>}
          {worker.info && <small className="block mt-0.5 v truncate">{worker.info}</small>}
          <small className="block mt-0.5">
            Oxirgi yozuv: {lastOp?.d ? dmy(lastOp.d).split(',')[0] : '—'}
          </small>
        </div>
      </div>

      {/* Telegram-style chat button */}
      {onOpenChat && (
        <button
          type="button"
          className="op w-full my-2 text-left"
          style={{
            background: 'linear-gradient(135deg, rgba(106, 53, 232, 0.2), rgba(47, 111, 224, 0.14))',
            border: unreadChatCount > 0 ? '1.5px solid #f43f5e' : '1.5px solid var(--main)',
          }}
          onClick={() => onOpenChat(worker.id)}
        >
          <span className="who">
            <b className="text-[13.5px]">
              {isOwner ? `💬 ${worker.n || 'Xodim'} bilan yozishish ›` : '💬 Rahbar bilan xabarlashish ›'}
            </b>
            <small>
              Matn, ovozli xabar, rasm, video va fayl yuborish
            </small>
          </span>
          {unreadChatCount > 0 && (
            <span className="r shrink-0 font-bold text-[11.5px] px-2.5 py-1 rounded-full bg-[#f43f5e] text-white">
              {unreadChatCount}
            </span>
          )}
        </button>
      )}

      {/* Compact Personal Dashboard KPI strip (immediately visible for workers) */}
      {!isOwner && (
        <div className="mb-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid rgba(244,63,94,0.35)' }}
              onClick={() => setSubView('fines')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">Jarima ›</small>
              <b className="block text-[12.5px] d truncate mt-0.5">{nf(monthFines)}</b>
            </button>
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid rgba(16,185,129,0.4)' }}
              onClick={() => setSubView('calendar')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">Ishlab topilgan ›</small>
              <b className="block text-[12.5px] g truncate mt-0.5">{nf(totalEarned)}</b>
            </button>
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
              onClick={() => setSubView('pay')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">To‘lov ›</small>
              <b className="block text-[12.5px] truncate mt-0.5">{nf(totalPaid)}</b>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="rounded-xl px-2.5 py-2 flex items-center justify-between gap-1"
              style={{ background: 'rgba(106,53,232,0.08)', border: '1px solid var(--main)' }}
            >
              <small className="text-[10.5px] font-semibold">Olishi kerak</small>
              <b className={`text-[13.5px] ${balance < 0 ? 'd' : 'g'}`}>{fmt(balance, cur)}</b>
            </div>
            <button
              type="button"
              className="bare rounded-xl px-2.5 py-2 flex items-center justify-between gap-1"
              style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
              onClick={() => setSubView('adv')}
            >
              <small className="text-[10.5px] text-[var(--mute)]">Avans ›</small>
              <b className="text-[13px] d">{fmt(advDue)}</b>
            </button>
          </div>
        </div>
      )}

      {/* Access code card — full box for owner, compact collapsible for worker */}
      {isOwner ? (
      <div className="card2">
        <div className="flex items-center justify-between gap-2 mb-1">
          <b>Xodim kirish kodi</b>
          {isOwner && (
            <button
              type="button"
              style={{ padding: '4px 10px', minHeight: 30, fontSize: 12, borderColor: 'var(--main)', color: 'var(--main)' }}
              onClick={() => {
                setPermDraft(getWorkerPerms(worker));
                setPermOpen((v) => !v);
              }}
            >
              🔑 Ruxsatlar
            </button>
          )}
        </div>
        <small className="mb-2 block">
          Xodim boshqa qurilmadan kirib, <b>Xodim</b> bo‘limida Business nomi va o‘z kodini kiritsa, hisob-kitoblar real vaqtda sinxron ishlaydi.
        </small>

        {/* Crisp Framed Access Code Box */}
        <div
          className="rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap"
          style={{
            border: '1.5px solid var(--main)',
            background: 'var(--bg)',
          }}
        >
          <span
            className="font-mono font-extrabold text-[19px] select-all"
            style={{ letterSpacing: '0.08em', color: 'var(--ink)' }}
          >
            {cleanCode || '—'}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {cleanCode && (
              <button
                type="button"
                style={{ flex: 'none', padding: '5px 9px', minHeight: 30, fontSize: 11.5 }}
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(cleanCode).then(
                      () => onNotify('Kod nusxalandi'),
                      () => onNotify('Nusxalab bo‘lmadi'),
                    );
                  } else {
                    onNotify(cleanCode);
                  }
                }}
              >
                Nusxa
              </button>
            )}
            {isOwner && (
              <>
                <button
                  type="button"
                  style={{ flex: 'none', padding: '5px 9px', minHeight: 30, fontSize: 11.5 }}
                  onClick={() => {
                    setCodeDraft(cleanCode);
                    setCodeEditOpen((v) => !v);
                  }}
                >
                  ✏️ Tahrirlash
                </button>
                <button
                  type="button"
                  style={{ flex: 'none', padding: '5px 9px', minHeight: 30, fontSize: 11.5 }}
                  disabled={busy}
                  onClick={() => void updateWorkerCode(generateWorkerCode(allRecords && allRecords.length > 0 ? allRecords : [worker]))}
                >
                  ↻ Yangi kod
                </button>
                {cleanCode && (
                  <button
                    type="button"
                    style={{ flex: 'none', padding: '5px 9px', minHeight: 30, fontSize: 11.5 }}
                    onClick={() => {
                      const url = `${window.location.origin}/?biz=${encodeURIComponent(businessName)}&mode=worker&code=${encodeURIComponent(cleanCode)}`;
                      if (navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(url).then(
                          () => onNotify('Kirish havolasi nusxalandi'),
                          () => onNotify('Nusxalab bo‘lmadi'),
                        );
                      } else {
                        onNotify(url);
                      }
                    }}
                  >
                    🔗 Havola
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {isOwner && codeEditOpen && (
          <div className="mt-2">
            <div className="flex gap-1.5">
              <input
                placeholder="Yangi kod (kamida 4 belgi)"
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value.toUpperCase())}
                style={{
                  marginBottom: 0,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  borderColor: draftCodeConflict ? 'var(--debt)' : undefined,
                }}
              />
              <button
                type="button"
                className="p shrink-0"
                style={{ flex: 'none', minHeight: 38, padding: '0 12px' }}
                disabled={busy || Boolean(draftCodeConflict)}
                onClick={() => void updateWorkerCode(codeDraft)}
              >
                Saqlash
              </button>
            </div>
            {draftCodeConflict && (
              <small className="block mt-1 font-semibold" style={{ color: 'var(--debt)' }}>
                ⚠️ Bu kod allaqachon «{draftCodeConflict.n || 'Xodim'}» ga biriktirilgan! Boshqa kod tanlang.
              </small>
            )}
          </div>
        )}

        {/* Owner-only inline permissions panel (#12) */}
        {isOwner && permOpen && (
          <div className="mt-2.5 pt-2.5 border-t border-[var(--line)] space-y-1.5">
            <b className="block text-[12.5px] v">Xodim ruxsatlari (dostup)</b>
            <small>Faqat belgilangan bo‘limlar ushbu xodimda ko‘rinadi. Xodim o‘zi o‘zgartira olmaydi.</small>
            <div className="flex gap-1.5 mb-1">
              <button
                type="button"
                className="flex-1 text-[11.5px]"
                style={{ minHeight: 30, padding: '3px 8px' }}
                onClick={() => {
                  const allOn = {} as Record<AllPermKey, boolean>;
                  ALL_PERM_ITEMS.forEach((p) => { allOn[p.key] = true; });
                  YORDAMCHI_SUB_PERMS.forEach((sp) => { allOn[sp.key] = true; });
                  setPermDraft(allOn);
                }}
              >
                Hammasini yoqish
              </button>
              <button
                type="button"
                className="flex-1 text-[11.5px]"
                style={{ minHeight: 30, padding: '3px 8px' }}
                onClick={() => {
                  const allOff = {} as Record<AllPermKey, boolean>;
                  ALL_PERM_ITEMS.forEach((p) => { allOff[p.key] = false; });
                  YORDAMCHI_SUB_PERMS.forEach((sp) => { allOff[sp.key] = false; });
                  setPermDraft(allOff);
                }}
              >
                Hammasini o‘chirish
              </button>
            </div>
            {ALL_PERM_ITEMS.map((item) => {
              const checked = Boolean(permDraft[item.key]);
              return (
                <div key={item.key} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setPermDraft((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                    className="w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-left"
                    style={{
                      background: checked ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg)',
                      border: `1px solid ${checked ? '#10b981' : 'var(--line)'}`,
                    }}
                  >
                    <div className="min-w-0">
                      <b className="block text-[12.5px]">{item.label}</b>
                      <small>{item.desc}</small>
                    </div>
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                      style={{
                        background: checked ? '#10b981' : 'var(--line)',
                        color: checked ? '#fff' : 'var(--mute)',
                      }}
                    >
                      {checked ? 'Ochiq' : 'Yopiq'}
                    </span>
                  </button>

                  {item.key === 'y' && checked && (
                    <div
                      className="ml-3 pl-2.5 space-y-1.5"
                      style={{ borderLeft: '2px solid var(--main)' }}
                    >
                      <small className="block text-[11px]">
                        Yordamchi ichki ruxsatlari (standart: barchasi yopiq — xodim narxlarni ko‘rmaydi)
                      </small>
                      {YORDAMCHI_SUB_PERMS.map((sp) => {
                        const subChecked = Boolean(permDraft[sp.key]);
                        return (
                          <button
                            key={sp.key}
                            type="button"
                            onClick={() =>
                              setPermDraft((prev) => ({ ...prev, [sp.key]: !prev[sp.key] }))
                            }
                            className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left"
                            style={{
                              background: subChecked ? 'rgba(106, 53, 232, 0.14)' : 'var(--bg)',
                              border: `1px solid ${subChecked ? 'var(--main)' : 'var(--line)'}`,
                            }}
                          >
                            <div className="min-w-0">
                              <b className="block text-[12px]">{sp.label}</b>
                              <small className="text-[10.5px]">{sp.desc}</small>
                            </div>
                            <span
                              className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0"
                              style={{
                                background: subChecked ? 'var(--main)' : 'var(--line)',
                                color: subChecked ? '#fff' : 'var(--mute)',
                              }}
                            >
                              {subChecked ? 'Ochiq' : 'Yopiq'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="two pt-1">
              <button type="button" onClick={() => setPermOpen(false)}>Bekor</button>
              <button
                type="button"
                className="p"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await saveWorkerDoc({
                      ...worker,
                      off: { ...(worker.off || {}), perms: permDraft },
                      at: Date.now(),
                    });
                    setPermOpen(false);
                    onNotify('Ruxsatlar saqlandi');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Saqlanmadi');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Ruxsatlarni saqlash
              </button>
            </div>
          </div>
        )}
      </div>
      ) : (
        <details className="card2 mb-1.5" style={{ padding: '8px 11px' }}>
          <summary className="cursor-pointer flex items-center justify-between text-[12.5px] font-semibold">
            <span>🔑 Kirish kodim</span>
            <span className="font-mono v font-extrabold">{cleanCode || '—'}</span>
          </summary>
          <div className="flex items-center justify-between gap-2 pt-2">
            <small>Qayta kirish uchun Business nomi va ushbu kodni kiriting.</small>
            {cleanCode && (
              <button
                type="button"
                style={{ flex: 'none', padding: '4px 9px', minHeight: 28, fontSize: 11.5 }}
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(cleanCode).then(
                      () => onNotify('Kod nusxalandi'),
                      () => onNotify('Nusxalab bo‘lmadi'),
                    );
                  } else {
                    onNotify(cleanCode);
                  }
                }}
              >
                Nusxa
              </button>
            )}
          </div>
        </details>
      )}

      {/* Bajarilgan ish card (available to both owner and worker personal cabinet) */}
      <div className="card2">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <b className="v text-[13.5px]">Bajarilgan ish</b>
          <input
            type="date"
            value={workDate}
            onChange={(e) => setWorkDate(e.target.value)}
            style={{ width: 'auto', maxWidth: 145, minHeight: 30, marginBottom: 0, padding: '3px 7px', fontSize: 12 }}
          />
        </div>
        <input
          placeholder="Model / mahsulot nomi (ixtiyoriy)"
          value={workName}
          onChange={(e) => setWorkName(e.target.value)}
        />
        <input
          placeholder="Qilingan ish turi: raspa, chiska, dazmol upakovka, averlo, chok"
          value={workNote}
          onChange={(e) => setWorkNote(e.target.value)}
        />
        <div className="chips" style={{ marginBottom: 8 }}>
          {WORK_SAMPLES.map((s) => (
            <button
              key={s}
              type="button"
              className={workNote.trim().toLowerCase() === s.toLowerCase() ? 'p' : ''}
              style={{ minHeight: 28, padding: '3px 10px', fontSize: 12 }}
              onClick={() => setWorkNote(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="two">
          <input
            inputMode="decimal"
            placeholder="Ish soni"
            value={workQty}
            onChange={(e) => setWorkQty(e.target.value)}
          />
          <input
            inputMode="decimal"
            placeholder="Ish narxi (1 dona)"
            value={workPrice}
            onChange={(e) => setWorkPrice(e.target.value)}
          />
        </div>
        {num(workQty) > 0 && num(workPrice) > 0 && (
          <div className="kv mb-2 px-2.5 py-1.5 rounded-lg bg-[rgba(16,185,129,0.12)] border border-[rgba(16,185,129,0.3)]">
            <small className="font-semibold">
              {nf(num(workQty))} × {nf(num(workPrice))}
            </small>
            <b className="g text-[13.5px]">
              = {fmt(r2(num(workQty) * num(workPrice)), 'UZS')}
            </b>
          </div>
        )}
        <button type="button" className="p w-full font-bold" disabled={busy} onClick={() => void handleAddWork()}>
          + Ishni qo‘shish
        </button>
      </div>

      {/* Telegram link */}
      {tgNick ? (
        <a
          href={`https://t.me/${tgNick}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block py-1.5 text-[13px] font-semibold"
        >
          ✈️ Telegram: @{tgNick}
        </a>
      ) : (
        <button type="button" className="link" onClick={() => setSubView('edit')}>
          ✈️ Telegram nikini kiritish
        </button>
      )}

      {/* Personal info & documents */}
      <details className="card2 mb-1.5">
        <summary className="cursor-pointer font-semibold text-[13px]">
          🪪 Shaxsiy ma’lumot va hujjatlar ({(worker.files || []).length})
        </summary>
        <div className="mt-1.5 space-y-1 text-[12.5px]">
          {worker.bd && <div><small>Tug‘ilgan kuni: </small><b>{worker.bd.split('-').reverse().join('.')}</b></div>}
          {worker.pas && <div><small>Pasport / ID: </small><b>{worker.pas}</b></div>}
          {worker.adr && <div><small>Manzil: </small><b>{worker.adr}</b></div>}
          {worker.info && <div><small>Izoh / lavozim: </small><b>{worker.info}</b></div>}
          {!worker.bd && !worker.pas && !worker.adr && !worker.info && (
            <small>Ma’lumot kiritilmagan. «Tahrirlash» orqali qo‘shing.</small>
          )}
        </div>
      </details>

      {/* Currency chips */}
      <div className="chips">
        {(['UZS', 'USD'] as Cur[]).map((u) => (
          <button key={u} type="button" className={cur === u ? 'p' : ''} onClick={() => setCur(u)}>
            {u}
          </button>
        ))}
      </div>

      {/* Compact 2-Column Avans (left: berish, right: qoplash) — owner only */}
      {isOwner && (
        <div className="card2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <b className="text-[13.5px]">Qarz / Avans · qaytmagan {fmt(advDue)}</b>
            <button
              type="button"
              style={{ flex: 'none', padding: '3px 8px', minHeight: 26, fontSize: 11.5 }}
              onClick={() => setSubView('adv')}
            >
              Statistika ›
            </button>
          </div>
          <div className="two" style={{ alignItems: 'start', gap: 8 }}>
            <div className="space-y-1.5">
              <small className="block font-semibold">Avans berish</small>
              <input
                inputMode="numeric"
                placeholder="Summa"
                value={advGiveAmt}
                onChange={(e) => setAdvGiveAmt(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <input
                placeholder="Izoh"
                value={advGiveNote}
                onChange={(e) => setAdvGiveNote(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <button
                type="button"
                className="p w-full"
                style={{ minHeight: 34, padding: '5px 8px', fontSize: 12.5 }}
                disabled={busy}
                onClick={() => void handleAdvGive()}
              >
                Avans berildi
              </button>
            </div>
            <div className="space-y-1.5">
              <small className="block font-semibold">Avans qoplash</small>
              <input
                inputMode="numeric"
                placeholder="Summa"
                value={advRepayAmt}
                onChange={(e) => setAdvRepayAmt(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <input
                placeholder="Izoh"
                value={advRepayNote}
                onChange={(e) => setAdvRepayNote(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <button
                type="button"
                className="p w-full"
                style={{ minHeight: 34, padding: '5px 8px', fontSize: 12.5 }}
                disabled={busy}
                onClick={() => void handleAdvRepay()}
              >
                Avans qoplandi
              </button>
            </div>
          </div>
          <details className="text-[12px] mt-2">
            <summary className="cursor-pointer font-semibold">Avans tarixi</summary>
            {ops.filter((o) => (o.av || o.avq) && !o.x).length === 0 ? (
              <small className="mt-1">Yozuv yo‘q.</small>
            ) : (
              [...ops]
                .filter((o) => (o.av || o.avq) && !o.x)
                .reverse()
                .map((o, i) => (
                  <div key={i} className="kv border-t border-[var(--line)] mt-1">
                    <small>
                      {o.av ? 'Avans' : 'Qoplandi'} · {o.d} {o.c ? `· ${o.c}` : ''}
                    </small>
                    <b>{fmt(Math.abs(Number(o.a ?? 0)))}</b>
                  </div>
                ))
            )}
          </details>
        </div>
      )}

      {/* Compact 2-Column Jarima (same template: left write, right repay) — owner only */}
      {isOwner && (
        <div className="card2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <b className="text-[13.5px]">Jarima · shu oy {fmt(monthFines, cur)}</b>
            <button
              type="button"
              style={{ flex: 'none', padding: '3px 8px', minHeight: 26, fontSize: 11.5 }}
              onClick={() => setSubView('fines')}
            >
              Jarima tarixi ›
            </button>
          </div>
          <div className="two" style={{ alignItems: 'start', gap: 8 }}>
            <div className="space-y-1.5">
              <small className="block font-semibold">Jarima yozish</small>
              <input
                inputMode="numeric"
                placeholder="Summa"
                value={fineAmt}
                onChange={(e) => setFineAmt(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <input
                placeholder="Sababi"
                value={fineReason}
                onChange={(e) => setFineReason(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <button
                type="button"
                className="d w-full"
                style={{ minHeight: 34, padding: '5px 8px', fontSize: 12.5 }}
                disabled={busy}
                onClick={() => void handleAddFine()}
              >
                Jarima yozish
              </button>
            </div>
            <div className="space-y-1.5">
              <small className="block font-semibold">Jarima qoplash</small>
              <input
                inputMode="numeric"
                placeholder="Summa"
                value={finePayAmt}
                onChange={(e) => setFinePayAmt(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <input
                placeholder="Izoh"
                value={finePayNote}
                onChange={(e) => setFinePayNote(e.target.value)}
                style={{ marginBottom: 0, minHeight: 34, padding: '5px 8px', fontSize: 13 }}
              />
              <button
                type="button"
                className="p w-full"
                style={{ minHeight: 34, padding: '5px 8px', fontSize: 12.5 }}
                disabled={busy}
                onClick={async () => {
                  const totalDue = workerDueFines(worker);
                  const v = num(finePayAmt);
                  if (!(v > 0)) return onNotify('Summani yozing.');
                  if (v > totalDue) return onNotify(`To‘lanmagan jarima: ${fmt(totalDue, cur)}`);
                  const ok = await persistOps(
                    [...ops, { a: v, u: cur, fp: 1, c: finePayNote.trim(), d: stampRu(), m: 'Naqd' }],
                    'Jarima qoplandi.',
                  );
                  if (ok) {
                    setFinePayAmt('');
                    setFinePayNote('');
                  }
                }}
              >
                Jarima qoplandi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact 3+2 Summary Tiles (owner view; workers already see this right at the top) */}
      {isOwner && (
        <div className="mb-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid rgba(244,63,94,0.35)' }}
              onClick={() => setSubView('fines')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">Jarima ›</small>
              <b className="block text-[12.5px] d truncate mt-0.5">{nf(monthFines)}</b>
            </button>
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid rgba(16,185,129,0.4)' }}
              onClick={() => setSubView('calendar')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">Ishlab topilgan ›</small>
              <b className="block text-[12.5px] g truncate mt-0.5">{nf(totalEarned)}</b>
            </button>
            <button
              type="button"
              className="bare rounded-xl px-2 py-2 text-left"
              style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
              onClick={() => setSubView('pay')}
            >
              <small className="block text-[10px] text-[var(--mute)] truncate">To‘lov ›</small>
              <b className="block text-[12.5px] truncate mt-0.5">{nf(totalPaid)}</b>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="rounded-xl px-2.5 py-2 flex items-center justify-between gap-1"
              style={{ background: 'rgba(106,53,232,0.08)', border: '1px solid var(--main)' }}
            >
              <small className="text-[10.5px] font-semibold">Olishi kerak</small>
              <b className={`text-[13.5px] ${balance < 0 ? 'd' : 'g'}`}>{fmt(balance, cur)}</b>
            </div>
            <button
              type="button"
              className="bare rounded-xl px-2.5 py-2 flex items-center justify-between gap-1"
              style={{ background: 'var(--card)', border: '1px solid var(--line)' }}
              onClick={() => setSubView('adv')}
            >
              <small className="text-[10.5px] text-[var(--mute)]">Avans ›</small>
              <b className="text-[13px] d">{fmt(advDue)}</b>
            </button>
          </div>
        </div>
      )}

      {/* Tarix / Hisobotlar */}
      <div className="two tabbar mt-2">
        <button type="button" className={ptab === 'h' ? 'p' : ''} onClick={() => setPtab('h')}>
          Tarix
        </button>
        <button type="button" className={ptab === 'r' ? 'p' : ''} onClick={() => setPtab('r')}>
          Hisobotlar
        </button>
      </div>

      {ptab === 'r' ? (
        <div className="card2">
          <button
            type="button"
            className="p w-full"
            onClick={async () => {
              const ok = await exportReportFile(
                'pdf',
                `${worker.n} — xodim hisoboti`,
                `Sana: ${dmy(ymd())}`,
                ['Sana', 'Turi', 'Summa', 'Izoh'],
                ops.filter((o) => !o.x).map((o) => [
                  o.d || '',
                  o.fine ? 'Jarima' : Number(o.a ?? 0) > 0 ? 'Ish haqi' : 'To‘lov',
                  nf(Math.abs(Number(o.a ?? 0))),
                  o.c || '',
                ]),
                `xodim-${worker.n || 'hisob'}`,
                [['Olishi kerak', fmt(balance, cur)], ['Jarima', fmt(monthFines, cur)]],
              );
              onNotify(ok ? 'Hisobot tayyor.' : 'Xatolik.');
            }}
          >
            ⬇ PDF yuklash
          </button>
        </div>
      ) : (
        <>
          {opForm && (isOwner || opForm === 'earn') ? (
            <div className="card2 mb-2">
              <b>{opForm === 'earn' ? 'Ishlab topilgan (Ish haqi yozish)' : 'To‘lov (Pul berdingiz)'}</b>
              <input
                inputMode="numeric"
                placeholder={`Summa (${cur})`}
                value={opAmt}
                onChange={(e) => setOpAmt(e.target.value)}
              />
              <input
                placeholder="Izoh"
                value={opNote}
                onChange={(e) => setOpNote(e.target.value)}
              />
              <div className="two">
                <button type="button" onClick={() => setOpForm(null)}>
                  Bekor qilish
                </button>
                <button
                  type="button"
                  className="p"
                  disabled={busy}
                  onClick={async () => {
                    const v = num(opAmt);
                    if (!(v > 0)) return onNotify('Summani yozing.');
                    const sign = isOwner && opForm === 'pay' ? -1 : 1;
                    const ok = await persistOps([
                      ...ops,
                      {
                        a: sign * v,
                        u: cur,
                        c: opNote.trim(),
                        d: stampRu(),
                        m: 'Naqd',
                      },
                    ], sign > 0 ? 'Ish haqi yozildi.' : 'To‘lov yozildi.');
                    if (ok) {
                      setOpAmt('');
                      setOpNote('');
                      setOpForm(null);
                    }
                  }}
                >
                  Saqlash
                </button>
              </div>
            </div>
          ) : (
            <div className={isOwner ? 'two mb-2' : 'mb-2'}>
              <button
                type="button"
                className="big blue w-full"
                onClick={() => setOpForm('earn')}
              >
                Ishlab topilgan
                <span>Ish haqi yozish</span>
              </button>
              {isOwner && (
                <button
                  type="button"
                  className="big green"
                  onClick={() => setOpForm('pay')}
                >
                  To‘lov
                  <span>Pul berdingiz</span>
                </button>
              )}
            </div>
          )}

          {isOwner && (
            <div className="mb-2">
              <button
                type="button"
                disabled={balance <= 0}
                onClick={async () => {
                  if (confirmKey !== 'close-w') {
                    setConfirmKey('close-w');
                    return;
                  }
                  await persistOps([
                    ...ops,
                    { a: -balance, u: cur, c: 'Qarz yopildi', d: stampRu(), m: 'Naqd' },
                  ]);
                  setConfirmKey('');
                }}
              >
                {confirmKey === 'close-w' ? `Rostdanmi? ${fmt(balance, cur)}` : 'Qarzni yopish'}
              </button>
            </div>
          )}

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

          {histRows.length === 0 ? (
            <small>Yozuv yo‘q.</small>
          ) : (
            histRows.map(({ o, i, run, title, isPos }) => (
              <div key={i} className="line">
                <div className={`op ${o.x ? 'off' : ''}`}>
                  <span className="who">
                    <b>{title}</b>
                    <small>{o.d}</small>
                    <small>
                      {o.c || title} · {o.m || 'Naqd'}
                    </small>
                  </span>
                  <span className="r">
                    <b className={isPos ? 'g' : 'd'}>
                      {isPos ? '+' : '−'}
                      {fmt(Math.abs(Number(o.a ?? 0)), cur)}
                    </b>
                    {!o.x && <small>Balans: {fmt(run, cur)}</small>}
                  </span>
                </div>
                {isOwner && (
                  <>
                    <button
                      type="button"
                      style={{ flex: 'none', padding: '0 9px', minHeight: 38, fontSize: 13 }}
                      aria-label="Tahrirlash"
                      onClick={() => openEditOp(i)}
                    >
                      ✏️
                    </button>
                    <button type="button" className="trash" onClick={() => void handleDeleteOp(i)}>
                      {confirmKey === `rm-${i}` ? 'Ha?' : '🗑'}
                    </button>
                  </>
                )}
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
}
