import { ArrowRight, Plus } from 'lucide-react';
import { currentMonthKey, formatMoney, formatMonthLabel, formatShortDate } from '../lib/format';
import {
  computePersonBalance,
  type CashboxOp,
  type CurrencyCode,
  type DaftarRecord,
  type LedgerOp,
  type NavSection,
  type OrderOp,
  type SaleOp,
} from '../lib/types';

interface DashboardViewProps {
  records: DaftarRecord[];
  currency: CurrencyCode;
  onNavigate: (section: NavSection) => void;
  onSelectPerson: (person: DaftarRecord) => void;
  onQuickAddPerson: (kind: 'c' | 's' | 'e') => void;
}

export function DashboardView({
  records,
  currency,
  onNavigate,
  onSelectPerson,
  onQuickAddPerson,
}: DashboardViewProps) {
  const monthKey = currentMonthKey();

  const customers = records.filter((r) => r.k === 'c');
  const suppliers = records.filter((r) => r.k === 's');
  const employees = records.filter((r) => r.k === 'e');

  const customerReceivable = customers.reduce((sum, r) => {
    const bal = computePersonBalance(r);
    return sum + (bal > 0 ? bal : 0);
  }, 0);

  const supplierPayable = suppliers.reduce((sum, r) => {
    const bal = computePersonBalance(r);
    return sum + (bal > 0 ? bal : 0);
  }, 0);

  const employeeBalance = employees.reduce((sum, r) => sum + computePersonBalance(r), 0);

  const cashboxDoc = records.find((r) => r.id === `kassa-${monthKey}`);
  const cashboxOps = ((cashboxDoc?.ops ?? []) as unknown as CashboxOp[]) || [];
  const monthIn = cashboxOps.filter((o) => o.t === 'in').reduce((s, o) => s + (Number(o.a) || 0), 0);
  const monthOut = cashboxOps.filter((o) => o.t === 'out').reduce((s, o) => s + (Number(o.a) || 0), 0);
  const cashNet = monthIn - monthOut;

  const salesDoc = records.find((r) => r.id === `savdo-${monthKey}`);
  const salesOps = ((salesDoc?.ops ?? []) as unknown as SaleOp[]) || [];
  const monthSales = salesOps.reduce((s, o) => s + (Number(o.total) || 0), 0);

  const ordersDoc = records.find((r) => r.id === 'buyurtma');
  const orderOps = ((ordersDoc?.ops ?? []) as unknown as OrderOp[]) || [];
  const activeOrdersCount = orderOps.filter(
    (o) => o.status === 'new' || o.status === 'progress' || o.status === 'ready',
  ).length;

  const topDebtors = customers
    .map((c) => ({ record: c, balance: computePersonBalance(c) }))
    .filter((x) => x.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 6);

  const recentActivity: {
    id: string;
    record: DaftarRecord;
    personName: string;
    kindLabel: string;
    op: LedgerOp;
  }[] = [];

  for (const r of [...customers, ...suppliers, ...employees]) {
    const ops = (r.ops ?? []) as unknown as LedgerOp[];
    const kindLabel = r.k === 'c' ? 'Mijoz' : r.k === 's' ? 'Ta’minotchi' : 'Xodim';
    for (const op of ops) {
      recentActivity.push({
        id: `${r.id}-${op.id}`,
        record: r,
        personName: r.n || 'Nomsiz',
        kindLabel,
        op,
      });
    }
  }

  recentActivity.sort((a, b) => {
    if (a.op.d !== b.op.d) return b.op.d.localeCompare(a.op.d);
    return (b.op.ts || 0) - (a.op.ts || 0);
  });

  const latestOps = recentActivity.slice(0, 8);
  const hasAnyData = records.some((r) => r.k !== 'cfg');

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--main)]">Daftarim Business</h1>
          <p className="mt-1 text-sm text-[var(--mute)]">
            {formatMonthLabel(monthKey)} · {customers.length} mijoz · {suppliers.length} ta’minotchi ·{' '}
            {employees.length} xodim
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onQuickAddPerson('c')}
            className="daftar-primary-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold border-0 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Mijoz qo‘shish
          </button>
          <button
            type="button"
            onClick={() => onQuickAddPerson('s')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-2 text-sm font-medium text-[var(--ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Ta’minotchi
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="daftar-hero text-left rounded-2xl p-5 hover:opacity-95 transition-opacity cursor-pointer"
        >
          <p className="text-xs font-medium text-white/85">Mijozlardan olish (nasiya)</p>
          <p className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
            {formatMoney(customerReceivable, currency)}
          </p>
          <p className="mt-2 text-xs text-white/80">
            {topDebtors.length} ta qarzdor hisob
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('cashbox')}
          className="daftar-hero-green text-left rounded-2xl p-5 hover:opacity-95 transition-opacity cursor-pointer"
        >
          <p className="text-xs font-medium text-white/85">
            Kassa qoldig‘i ({formatMonthLabel(monthKey)})
          </p>
          <p className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
            {formatMoney(cashNet, currency)}
          </p>
          <p className="mt-2 font-mono text-xs text-white/80 tabular-nums">
            +{formatMoney(monthIn, currency)} / −{formatMoney(monthOut, currency)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('suppliers')}
          className="text-left rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 hover:border-[var(--main)] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[var(--mute)]">Ta’minotchilarga berish</p>
          <p className="mt-2 font-mono text-xl font-semibold text-[var(--debt)] tabular-nums">
            {formatMoney(supplierPayable, currency)}
          </p>
          <p className="mt-2 text-xs text-[var(--mute)]">
            {suppliers.length} ta ta’minotchi
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sales')}
          className="text-left rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 hover:border-[var(--main)] transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[var(--mute)]">
            Oylik savdo ({formatMonthLabel(monthKey)})
          </p>
          <p className="mt-2 font-mono text-xl font-semibold text-[var(--ink)] tabular-nums">
            {formatMoney(monthSales, currency)}
          </p>
          <p className="mt-2 text-xs text-[var(--mute)]">
            {salesOps.length} ta savdo · {activeOrdersCount} ta faol buyurtma
          </p>
        </button>
      </div>

      {!hasAnyData ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Daftaringiz bo‘sh</h2>
          <p className="mx-auto max-w-md text-sm text-slate-600">
            Birinchi mijoz, ta’minotchi yoki kassa yozuvini qo‘shishdan boshlang. Barcha
            ma’lumotlar real vaqtda bulutda saqlanadi.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onQuickAddPerson('c')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Birinchi mijozni qo‘shish
            </button>
            <button
              type="button"
              onClick={() => onNavigate('cashbox')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Kassa ochish
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Top Debtors */}
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Eng katta nasiya qoldiqlari</h2>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer whitespace-nowrap"
              >
                Barchasi
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {topDebtors.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">Hozircha qarzdor mijozlar yo‘q.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {topDebtors.map(({ record, balance }) => (
                  <li key={record.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPerson(record)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {record.n || 'Nomsiz'}
                        </p>
                        <p className="truncate text-xs text-slate-500">{record.ph || 'Telefon yo‘q'}</p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-medium text-emerald-700 tabular-nums">
                        {formatMoney(balance, currency)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {employees.length > 0 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
                <span>Xodimlar umumiy balansi</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatMoney(employeeBalance, currency)}
                </span>
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Oxirgi operatsiyalar</h2>
              <button
                type="button"
                onClick={() => onNavigate('cashbox')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer whitespace-nowrap"
              >
                Kassaga o‘tish
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {latestOps.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">Hali operatsiyalar kiritilmagan.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Sana</th>
                      <th className="px-3 py-2.5">Hisob</th>
                      <th className="px-3 py-2.5">Izoh</th>
                      <th className="px-5 py-2.5 text-right">Summa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {latestOps.map(({ id, record, personName, kindLabel, op }) => (
                      <tr
                        key={id}
                        onClick={() => onSelectPerson(record)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatShortDate(op.d)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900">{personName}</div>
                          <div className="text-xs text-slate-500">
                            {kindLabel} · {op.t === 'out' ? 'Berildi' : 'To‘lov'}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-600 max-w-[200px] truncate">
                          {op.m || '—'}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                            op.t === 'in' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {op.t === 'in' ? '+' : '−'}
                          {formatMoney(op.a, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
