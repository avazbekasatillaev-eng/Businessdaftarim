import { useState } from 'react';
import {
  bal,
  cu,
  exportFullBackupExcel,
  fmt,
  generateWorkerCode,
  getOps,
  getPeopleByKind,
  isoFromOp,
  nkFromOp,
  r2,
  shopGet,
  shopSet,
  type InvoiceData,
  type ToolKey,
} from '../lib/daftarEngine';
import { registerWorkerAccess, removeWorkerAccess, saveRecord } from '../lib/firestore';
import { makeId } from '../lib/format';
import type { DaftarRecord } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';
import { WorkspaceHubView } from './WorkspaceHubView';

interface ToolsViewProps {
  tool: Exclude<ToolKey, null>;
  workspaceId: string;
  workspaceName: string;
  records: DaftarRecord[];
  theme: 'dark' | 'light' | '';
  onThemeChange: (t: 'dark' | 'light' | '') => void;
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
  onOpenInvoice: (inv: InvoiceData) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

function solveCalc(expr: string): number {
  const tokens = expr.replace(/,/g, '.').match(/\d+(\.\d+)?|[+−×÷]/g) || [];
  const nums: number[] = [];
  const ops: string[] = [];
  const pr = (o: string) => (o === '×' || o === '÷' ? 2 : 1);
  const run = () => {
    const b = nums.pop() ?? 0;
    const a = nums.pop() ?? 0;
    const o = ops.pop();
    nums.push(o === '+' ? a + b : o === '−' ? a - b : o === '×' ? a * b : b ? a / b : NaN);
  };
  let want = true;
  for (const k of tokens) {
    if (/\d/.test(k)) {
      if (!want) return NaN;
      nums.push(Number(k));
      want = false;
    } else {
      if (want) return NaN;
      while (ops.length && pr(ops[ops.length - 1]) >= pr(k)) run();
      ops.push(k);
      want = true;
    }
  }
  if (want) ops.pop();
  while (ops.length) run();
  return nums[0] ?? 0;
}

export function ToolsView({
  tool,
  workspaceId,
  workspaceName,
  records,
  theme,
  onThemeChange,
  onSaveRecord,
  onClose,
  onOpenInvoice,
  onSignOut,
  onNotify,
}: ToolsViewProps) {
  const [calcExpr, setCalcExpr] = useState('');
  const [newItem, setNewItem] = useState('');
  const [newWorker, setNewWorker] = useState('');
  const [shopName, setShopName] = useState(shopGet('name') || workspaceName);
  const [shopAddr, setShopAddr] = useState(shopGet('addr'));
  const [busy, setBusy] = useState(false);

  const titles: Record<string, string> = {
    calc: 'Kalkulyator',
    buy: 'Bozorlik',
    todo: 'Vazifalar',
    sms: 'SMS jo‘natma',
    tel: 'Qo‘ng‘iroq',
    backup: 'Zaxira nusxa',
    nakl: 'Nakladnoy',
    set: 'Sozlamalar',
    gws: 'Google Workspace',
  };

  if (tool === 'gws') {
    return (
      <WorkspaceHubView
        workspaceName={workspaceName}
        records={records}
        onSaveRecord={onSaveRecord}
        onClose={onClose}
        onNotify={onNotify}
      />
    );
  }

  if (tool === 'calc') {
    const res = solveCalc(calcExpr);
    return (
      <div>
        <button type="button" onClick={onClose}>
          ← Orqaga
        </button>
        <h2>{titles[tool]}</h2>
        <div className="hero">
          <span>{calcExpr || '0'}</span>
          <b>{Number.isFinite(res) ? Number(r2(res)).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') : 'Xato'}</b>
        </div>
        <div className="keys">
          {['C', '⌫', '÷', '×', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '=', '0', '000', ','].map(
            (k) => (
              <button
                key={k}
                type="button"
                className={'÷×−+='.includes(k) ? 'p' : ''}
                onClick={() => {
                  if (k === 'C') setCalcExpr('');
                  else if (k === '⌫') setCalcExpr((p) => p.slice(0, -1));
                  else if (k === '=') {
                    const r = solveCalc(calcExpr);
                    if (Number.isFinite(r)) {
                      setCalcExpr(String(r2(r)).replace('.', ',').replace('-', '0−'));
                    }
                  } else if (calcExpr.length < 60) setCalcExpr((p) => p + k);
                }}
              >
                {k}
              </button>
            ),
          )}
        </div>
      </div>
    );
  }

  if (tool === 'buy' || tool === 'todo') {
    const doc = records.find((r) => r.id === tool) ?? { id: tool, k: 'l', n: '', ph: '', ops: [] };
    const items = getOps(doc);

    async function saveList(nextOps: typeof items) {
      setBusy(true);
      try {
        await onSaveRecord(tool, {
          k: 'l',
          ops: nextOps as unknown as Record<string, unknown>[],
          at: Date.now(),
        });
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Saqlanmadi.');
      } finally {
        setBusy(false);
      }
    }

    return (
      <div>
        <button type="button" onClick={onClose}>
          ← Orqaga
        </button>
        <h2>{titles[tool]}</h2>
        <input
          placeholder={tool === 'buy' ? 'Nima olish kerak?' : 'Yangi vazifa'}
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
        />
        <button
          type="button"
          className="p w-full mb-2.5"
          disabled={busy || !newItem.trim()}
          onClick={() => {
            void saveList([...items, { n: newItem.trim(), done: false }]);
            setNewItem('');
          }}
        >
          Qo‘shish
        </button>
        {items.length === 0 ? (
          <small>Ro‘yxat bo‘sh.</small>
        ) : (
          items.map((o, i) => (
            <div key={i} className="op">
              <button
                type="button"
                className="bare text-lg"
                onClick={() =>
                  void saveList(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))
                }
              >
                {o.done ? '✅' : '⬜'}
              </button>
              <span className={`who ${o.done ? 'line-through opacity-60' : ''}`}>{o.n}</span>
              <button
                type="button"
                className="bare text-[var(--mute)] px-2"
                onClick={() => void saveList(items.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    );
  }

  if (tool === 'backup') {
    return (
      <div>
        <button type="button" onClick={onClose}>
          ← Orqaga
        </button>
        <h2>{titles[tool]}</h2>
        <p className="text-[13px] text-[var(--mute)] mb-3">
          Hamma hisob (odamlar, qarzlar, kassa, mahsulot, sotuv, buyurtma, aksessuar) bitta Excel faylga yuklanadi.
        </p>
        <button
          type="button"
          className="p w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await exportFullBackupExcel(records);
            setBusy(false);
            onNotify(ok ? 'Zaxira tayyor. Faylni saqlab qo‘ying.' : 'Excel kutubxonasi yuklanmadi.');
          }}
        >
          Excel faylni yuklash
        </button>
      </div>
    );
  }

  if (tool === 'nakl') {
    const list = records
      .filter((p) => ['m', 't', 'x'].includes(p.k))
      .flatMap((p) => getOps(p).map((o, i) => ({ p, o, i })))
      .filter((x) => !x.o.x)
      .sort((a, b) => isoFromOp(b.o.d).localeCompare(isoFromOp(a.o.d)));
    return (
      <div>
        <button type="button" onClick={onClose}>
          ← Orqaga
        </button>
        <h2>{titles[tool]}</h2>
        {list.length === 0 ? (
          <small>Yozuv yo‘q.</small>
        ) : (
          list.slice(0, 100).map(({ p, o, i }) => (
            <button
              key={`${p.id}-${i}`}
              type="button"
              className="op"
              onClick={() => onOpenInvoice(nkFromOp(p, i))}
            >
              <span className="who">
                <b>{p.n}</b>
                <small>{o.d}</small>
              </span>
              <b>{fmt(Math.abs(Number(o.a ?? 0)), cu(o))}</b>
            </button>
          ))
        )}
      </div>
    );
  }

  if (tool === 'set') {
    const workers = getPeopleByKind(records, 'x');
    return (
      <div>
        <button type="button" onClick={onClose}>
          ← Orqaga
        </button>
        <h2>Sozlamalar</h2>

        <div className="card2">
          <b className="block mb-2">Do‘kon / Business</b>
          <label>
            Do‘kon nomi (nakladnoy va hisobotlar uchun)
            <input
              value={shopName}
              onChange={(e) => {
                setShopName(e.target.value);
                shopSet('name', e.target.value);
              }}
            />
          </label>
          <label>
            Manzil va telefon
            <input
              value={shopAddr}
              onChange={(e) => {
                setShopAddr(e.target.value);
                shopSet('addr', e.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="p w-full"
            onClick={() => onNotify('Sozlamalar saqlandi.')}
          >
            Saqlash
          </button>
        </div>

        <div className="card2">
          <b className="block mb-2">Mavzu</b>
          <div className="two">
            {([
              ['dark', 'Tun'],
              ['light', 'Kun'],
              ['', 'Avto'],
            ] as const).map(([v, label]) => (
              <button
                key={label}
                type="button"
                className={theme === v ? 'p' : ''}
                onClick={() => onThemeChange(v)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="card2">
          <b className="block mb-2">Xodimlar va kirish kodlari</b>
          <div className="flex gap-2 mb-2">
            <input
              placeholder="Yangi xodim ismi"
              value={newWorker}
              onChange={(e) => setNewWorker(e.target.value)}
              className="m-0"
              style={{ marginBottom: 0 }}
            />
            <button
              type="button"
              className="p shrink-0"
              disabled={busy || !newWorker.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  const id = makeId('x');
                  const code = generateWorkerCode(records);
                  const wName = newWorker.trim();
                  await onSaveRecord(id, {
                    k: 'x',
                    n: wName,
                    ph: '',
                    ops: [],
                    code,
                    at: Date.now(),
                  });
                  void registerWorkerAccess(workspaceId, workspaceName, id, wName, code);
                  setNewWorker('');
                  onNotify('Xodim qo‘shildi.');
                } catch {
                  onNotify('Saqlanmadi.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              + Qo‘shish
            </button>
          </div>
          {workers.map((w) => (
            <div key={w.id} className="kv border-t border-[var(--line)]">
              <div>
                <b>{w.n}</b>
                <small className="code">{w.code || '—'}</small>
              </div>
              <button
                type="button"
                className="text-xs px-2.5 py-1.5"
                onClick={async () => {
                  const oldCode = String(w.code || '');
                  const nextCode = generateWorkerCode(records);
                  await onSaveRecord(w.id, {
                    ...w,
                    code: nextCode,
                    at: Date.now(),
                  });
                  if (oldCode && oldCode !== nextCode) {
                    void removeWorkerAccess(workspaceName, oldCode);
                  }
                  void registerWorkerAccess(workspaceId, workspaceName, w.id, w.n || 'Xodim', nextCode);
                  onNotify('Yangi kod yaratildi.');
                }}
              >
                ↻ Yangi kod
              </button>
            </div>
          ))}
        </div>

        <div className="card2">
          <b className="block mb-1.5">Oson havola va ulashish</b>
          <small className="block mb-2">
            Telefon, planshet va kompyuterda bitta Business nomi va parol bilan kirsangiz, barcha ma’lumotlar real vaqtda sinxron ishlaydi.
          </small>
          <div className="two mb-2">
            <button
              type="button"
              className="p"
              onClick={() => {
                const url = `${window.location.origin}/?biz=${encodeURIComponent(workspaceName)}`;
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(url).then(
                    () => onNotify('Biznes havolasi nusxalandi'),
                    () => onNotify('Nusxalab bo‘lmadi'),
                  );
                } else {
                  onNotify(url);
                }
              }}
            >
              Biznes havola
            </button>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/?biz=${encodeURIComponent(workspaceName)}&mode=worker`;
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(url).then(
                    () => onNotify('Xodim havolasi nusxalandi'),
                    () => onNotify('Nusxalab bo‘lmadi'),
                  );
                } else {
                  onNotify(url);
                }
              }}
            >
              Xodim havola
            </button>
          </div>
          <small className="block">
            Eslatma: <b>daftarimbusiness.com</b> kabi shaxsiy domenni ulash uchun domen sotib olib, DNS sozlamalari orqali nashr etilgan ilovaga bog‘lash talab qilinadi.
          </small>
        </div>

        <div className="card2 space-y-2">
          <b className="block text-[14px]">📲 Ilova va yangilanish</b>
          <small className="block">
            Agar telefoningizda eski versiya ochilayotgan bo‘lsa, quyidagi tugmani bosing — kesh tozalanib eng yangi versiya yuklanadi.
          </small>
          <PWAInstallButton />
          <button
            type="button"
            className="w-full"
            onClick={async () => {
              try {
                if ('serviceWorker' in navigator) {
                  const regs = await navigator.serviceWorker.getRegistrations();
                  await Promise.all(regs.map((r) => r.unregister()));
                }
                if ('caches' in window) {
                  const keys = await caches.keys();
                  await Promise.all(keys.map((k) => caches.delete(k)));
                }
              } catch {
                // ignore
              }
              window.location.reload();
            }}
          >
            🔄 Ilovani yangilash (keshni tozalash)
          </button>
        </div>

        <button type="button" className="w-full d mt-2" onClick={onSignOut}>
          Tizimdan chiqish
        </button>
      </div>
    );
  }

  // sms / tel
  const people = records
    .filter(
      (p) =>
        ['m', 't', 'x'].includes(p.k) &&
        p.ph &&
        (tool === 'tel' || (p.k === 'm' && (bal(p) > 0 || bal(p, 'USD') > 0))),
    )
    .sort((a, b) => (a.n || '').localeCompare(b.n || ''));

  return (
    <div>
      <button type="button" onClick={onClose}>
        ← Orqaga
      </button>
      <h2>{titles[tool]}</h2>
      {tool === 'sms' && (
        <small className="mb-2">Qarzdor mijozlar. «SMS» bosilsa, tayyor matn ochiladi.</small>
      )}
      {people.length === 0 ? (
        <small>Telefon raqami yozilgan odam yo‘q.</small>
      ) : (
        people.map((p) => {
          const tel = (p.ph || '').replace(/[^+\d]/g, '');
          const debt = (['UZS', 'USD'] as const)
            .filter((u) => bal(p, u) > 0)
            .map((u) => fmt(bal(p, u), u))
            .join(' va ');
          const text = `Assalomu alaykum, ${p.n}. Sizning qarzingiz: ${debt}. ${shopGet('name') || ''}`;
          return (
            <div key={p.id} className="op">
              <span className="who">
                <b>{p.n}</b>
                <small>{p.ph}</small>
                {debt && <small className="d">{debt}</small>}
              </span>
              <a
                className="px-3 py-2 rounded-lg border border-[var(--line)] text-[13px] font-semibold no-underline shrink-0"
                href={tool === 'sms' ? `sms:${tel}?body=${encodeURIComponent(text)}` : `tel:${tel}`}
              >
                {tool === 'sms' ? 'SMS' : 'Qo‘ng‘iroq'}
              </a>
            </div>
          );
        })
      )}
    </div>
  );
}
