import { useMemo, useState } from 'react';
import {
  akCalc,
  allSales,
  bal,
  cu,
  dmy,
  exportReportFile,
  fmt,
  getAks,
  getLossDoc,
  getOps,
  getPeopleByKind,
  getPersonalDoc,
  getProds,
  holat,
  isoFromOp,
  kassaAll,
  myVal,
  nf,
  ORDER_STATUS,
  ordersList,
  orderSum,
  r2,
  soldList,
  ymd,
  type Cur,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';

export type ReportKey = 'm' | 't' | 'x' | 'me' | 'sales' | 'stock' | 'orders' | 'aks' | 'all' | 'kassa';

interface ReportViewProps {
  reportKey: ReportKey;
  records: DaftarRecord[];
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function ReportView({ reportKey, records, onBack, onNotify }: ReportViewProps) {
  const [cur, setCur] = useState<Cur>('UZS');
  const [rf, setRf] = useState('');
  const [rg, setRg] = useState('');
  const [busy, setBusy] = useState(false);

  const inR = (d: string) => (!rf || d.slice(0, 10) >= rf) && (!rg || d.slice(0, 10) <= rg);

  const report = useMemo(() => {
    if (reportKey === 'm' || reportKey === 't' || reportKey === 'x') {
      const L = getPeopleByKind(records, reportKey);
      const titles: Record<string, [string, string, string, string]> = {
        m: ['Mijozlar', 'Qarz berildi', 'To‘lov olindi', 'Bizga qarz'],
        t: ['Ta’minotchilar', 'Tovar olindi', 'To‘lov qilindi', 'Biz qarzdormiz'],
        x: ['Xodimlar', 'Ish haqi yozildi', 'Pul berildi', 'Berilishi kerak'],
      };
      const [label, lPlus, lMinus, lDebt] = titles[reportKey];
      const ops = L.flatMap((p) =>
        getOps(p)
          .filter((o) => !o.x && cu(o) === cur && inR(isoFromOp(o.d)))
          .map((o) => ({ p, o })),
      ).sort((a, b) => isoFromOp(b.o.d).localeCompare(isoFromOp(a.o.d)));
      const totDebt = r2(L.reduce((s, p) => s + Math.max(0, bal(p, cur)), 0));
      const plusSum = r2(ops.filter((x) => Number(x.o.a ?? 0) > 0).reduce((s, x) => s + Math.abs(Number(x.o.a ?? 0)), 0));
      const minusSum = r2(ops.filter((x) => Number(x.o.a ?? 0) < 0).reduce((s, x) => s + Math.abs(Number(x.o.a ?? 0)), 0));
      return {
        title: `${label} hisoboti (${cur})`,
        file: reportKey === 'm' ? 'mijozlar' : reportKey === 't' ? 'taminotchilar' : 'xodimlar',
        hasCur: true,
        hasPeriod: true,
        kpis: [
          [lDebt, fmt(totDebt, cur)],
          ['Qarzdorlik soni', `${L.filter((p) => bal(p, cur) > 0).length} / ${L.length} ta`],
          [lPlus, fmt(plusSum, cur)],
          [lMinus, fmt(minusSum, cur)],
        ] as Array<[string, string]>,
        headers: ['Sana', 'Ism', 'Amal', 'Summa', 'To‘lov', 'Izoh'],
        rows: ops.map(({ p, o }) => [
          o.d || '',
          p.n || '',
          o.fine ? 'Jarima' : Number(o.a ?? 0) > 0 ? lPlus : lMinus,
          nf(Math.abs(Number(o.a ?? 0))),
          o.m || 'Naqd',
          o.c || '',
        ]),
      };
    }

    if (reportKey === 'me') {
      const all = getOps(getPersonalDoc(records))
        .filter((o) => !o.x && cu(o) === 'UZS')
        .map((o) => ({ v: myVal(o), c: o.c || 'Izohsiz', d: o.d ? isoFromOp(o.d).slice(0, 10) : ymd() }));
      const l = all.filter((x) => inR(x.d));
      const inn = r2(l.filter((x) => x.v > 0).reduce((a, x) => a + x.v, 0));
      const out = r2(l.filter((x) => x.v < 0).reduce((a, x) => a + Math.abs(x.v), 0));
      return {
        title: 'Shaxsiy hisobot',
        file: 'shaxsiy',
        hasCur: false,
        hasPeriod: true,
        kpis: [
          ['Qo‘limda (hozir)', fmt(r2(all.reduce((a, x) => a + x.v, 0)))],
          ['Qo‘limga kirdi', fmt(inn)],
          ['Ishlatdim', fmt(out)],
          ['Yozuvlar soni', `${l.length} ta`],
        ] as Array<[string, string]>,
        headers: ['Sana', 'Izoh', 'Kirdi', 'Ishlatdim'],
        rows: l.map((x) => [dmy(x.d), x.c, x.v > 0 ? nf(x.v) : '', x.v < 0 ? nf(-x.v) : '']),
      };
    }

    if (reportKey === 'kassa') {
      const list = kassaAll(records)
        .filter((o) => !o.x && cu(o) === cur && inR(o.d || ''))
        .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
      const inn = r2(list.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
      const out = r2(list.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
      return {
        title: `Kassa hisoboti (${cur})`,
        file: 'kassa',
        hasCur: true,
        hasPeriod: true,
        kpis: [
          ['Jami kirim', fmt(inn, cur)],
          ['Jami xarajat', fmt(out, cur)],
          ['Qoldiq', fmt(r2(inn - out), cur)],
          ['Yozuvlar', `${list.length} ta`],
        ] as Array<[string, string]>,
        headers: ['Sana', 'Kategoriya', 'Izoh', 'To‘lov', 'Kirim', 'Xarajat'],
        rows: list.map((o) => [
          dmy(o.d || ''),
          o.g || '',
          o.c || '',
          o.m || 'Naqd',
          Number(o.a ?? 0) > 0 ? nf(Number(o.a)) : '',
          Number(o.a ?? 0) < 0 ? nf(Math.abs(Number(o.a))) : '',
        ]),
      };
    }

    if (reportKey === 'sales') {
      const S = allSales(records)
        .filter((x) => inR(x.d || ''))
        .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
      const tot = S.reduce((a, x) => a + Number(x.total ?? 0), 0);
      const debt = S.reduce((a, x) => a + Number(x.debt ?? 0), 0);
      return {
        title: 'Sotuv hisoboti',
        file: 'sotuv',
        hasCur: false,
        hasPeriod: true,
        kpis: [
          ['Savdo', fmt(tot)],
          ['Cheklar', `${S.length} ta`],
          ['O‘rtacha chek', fmt(S.length ? Math.round(tot / S.length) : 0)],
          ['Qarzga sotilgan', fmt(debt)],
        ] as Array<[string, string]>,
        headers: ['Sana', 'Mijoz', 'Mahsulotlar', 'Jami', 'Qarzga', 'To‘lov'],
        rows: S.map((x) => [
          dmy(x.d || ''),
          x.who || 'Mijozsiz',
          x.c || '',
          nf(Number(x.total ?? 0)),
          nf(Number(x.debt ?? 0)),
          x.m || 'Naqd',
        ]),
      };
    }

    if (reportKey === 'stock') {
      const P = getProds(records);
      const sold = soldList(records).filter((x) => inR(x.d));
      const cost = Math.round(P.reduce((s, p) => s + p.q * p.c, 0));
      const sale = Math.round(P.reduce((s, p) => s + p.q * p.s, 0));
      return {
        title: 'Ombor tahlili',
        file: 'ombor',
        hasCur: false,
        hasPeriod: true,
        kpis: [
          ['Ombor qiymati (tan narxda)', fmt(cost)],
          ['Sotuv narxida', fmt(sale)],
          ['Kutilayotgan foyda', fmt(Math.round(P.reduce((s, p) => s + (p.c ? p.q * (p.s - p.c) : 0), 0)))],
          ['Mahsulot turlari', `${P.length} ta`],
        ] as Array<[string, string]>,
        headers: ['Nomi', 'Qoldiq', 'Tan narx', 'Sotuv', 'Qiymati', 'Sotildi', 'Foyda'],
        rows: P.map((p) => {
          const ms = sold.filter((x) => x.n === p.n);
          return [
            p.n,
            p.q,
            p.c ? nf(p.c) : '—',
            nf(p.s),
            nf(Math.round(p.q * p.c)),
            r2(ms.reduce((s, x) => s + x.q, 0)),
            p.c ? nf(Math.round(ms.reduce((s, x) => s + x.prof, 0))) : '—',
          ];
        }),
      };
    }

    if (reportKey === 'orders') {
      const l = ordersList(records).filter((o) => inR(o.made || o.when || ''));
      return {
        title: 'Buyurtmalar hisoboti',
        file: 'buyurtma',
        hasCur: false,
        hasPeriod: true,
        kpis: [
          ['Buyurtmalar', `${l.length} ta`],
          ['Jami summa', fmt(l.filter((o) => (o.st ?? 0) < 4).reduce((a, o) => a + orderSum(o), 0))],
          ['Ochiq', `${l.filter((o) => (o.st ?? 0) < 3).length} ta`],
        ] as Array<[string, string]>,
        headers: ['Vaqt', 'Mijoz', 'Telefon', 'Mahsulotlar', 'Jami', 'Holat'],
        rows: l.map((o) => [
          o.when || '',
          o.name || '',
          o.phone || '',
          (o.items || []).map((x) => `${x.n} ${x.q}`).join(', '),
          nf(orderSum(o)),
          ORDER_STATUS[o.st ?? 0] || '',
        ]),
      };
    }

    if (reportKey === 'aks') {
      const list = getAks(records);
      return {
        title: 'Aksessuarlar hisoboti',
        file: 'aksessuar',
        hasCur: false,
        hasPeriod: false,
        kpis: [
          ['Umumiy qiymati', fmt(list.reduce((s, x) => s + akCalc(x).v, 0))],
          ['Turlari', `${list.length} xil`],
        ] as Array<[string, string]>,
        headers: ['Nomi', 'Soni', 'Birlik', 'Narxi', 'Summa'],
        rows: list.map((x) => {
          const c = akCalc(x);
          return [x.n, c.q, x.u, nf(Math.round(c.p)), nf(c.v)];
        }),
      };
    }

    // 'all'
    const h = holat(records);
    const losses = getOps(getLossDoc(records)).reduce((s, o) => s + Number(o.a ?? 0), 0);
    return {
      title: 'Umumiy holat hisoboti',
      file: 'umumiy',
      hasCur: false,
      hasPeriod: false,
      kpis: [
        ['Sof holat', fmt(h.own)],
        ['Jami boringiz', fmt(h.have)],
        ['Jami qarzingiz', fmt(h.debt)],
        ['Yo‘qotishlar', fmt(losses)],
      ] as Array<[string, string]>,
      headers: ['Ko‘rsatkich', 'Summa (UZS)'],
      rows: [
        ['Qo‘limda', nf(h.hand)],
        ['Kassa', nf(h.kas)],
        ['Mijozlar qarzi', nf(h.mj)],
        ['Skladdagi yuk (tan narxda)', nf(h.sk)],
        ['Aksessuarlar', nf(h.ak)],
        ['Jami boringiz', nf(h.have)],
        ['Ta’minotchilarga qarz', nf(h.tm)],
        ['Xodimlarga qarz', nf(h.xd)],
        ['Sof holat (bor - qarz)', nf(h.own)],
      ],
    };
  }, [reportKey, records, cur, rf, rg]);

  async function download(format: 'pdf' | 'xlsx') {
    setBusy(true);
    const sub = rf || rg ? `Davr: ${rf ? dmy(rf) : 'boshidan'} - ${rg ? dmy(rg) : 'bugungacha'}` : `Sana: ${dmy(ymd())}`;
    const ok = await exportReportFile(format, report.title, sub, report.headers, report.rows, `${report.file}-hisobot`, report.kpis);
    setBusy(false);
    onNotify(ok ? 'Hisobot tayyor.' : 'Fayl yaratishda xatolik.');
  }

  return (
    <div>
      <button type="button" onClick={onBack}>
        ← Orqaga
      </button>
      <h2>{report.title}</h2>

      {report.hasCur && (
        <div className="chips">
          {(['UZS', 'USD'] as Cur[]).map((c) => (
            <button key={c} type="button" className={cur === c ? 'p' : ''} onClick={() => setCur(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {report.hasPeriod && (
        <div className="two mb-2">
          <label>
            Dan
            <input type="date" value={rf} onChange={(e) => setRf(e.target.value)} />
          </label>
          <label>
            Gacha
            <input type="date" value={rg} onChange={(e) => setRg(e.target.value)} />
          </label>
        </div>
      )}

      <div className="two mb-2">
        <button type="button" className="p" disabled={busy} onClick={() => void download('pdf')}>
          ⬇ PDF yuklash
        </button>
        <button type="button" className="p" disabled={busy} onClick={() => void download('xlsx')}>
          ⬇ Excel yuklash
        </button>
      </div>

      <div className="kpis">
        {report.kpis.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>

      <h3>Ma’lumotlar ({report.rows.length})</h3>
      <div className="tbl">
        <table>
          <thead>
            <tr>
              {report.headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.slice(0, 60).map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {report.rows.length > 60 && <small className="mt-1">Qolganlari yuklab olingan faylda.</small>}
    </div>
  );
}
