import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Plus, Search } from 'lucide-react';
import {
  exportTableToExcel,
  exportTableToPDF,
  formatMoney,
  formatShortDate,
} from '../lib/format';
import {
  computePersonTotals,
  type CurrencyCode,
  type DaftarRecord,
  type PersonKind,
} from '../lib/types';

interface PeopleViewProps {
  kind: PersonKind;
  records: DaftarRecord[];
  currency: CurrencyCode;
  onSelect: (person: DaftarRecord) => void;
  onAdd: () => void;
}

const LABELS: Record<
  PersonKind,
  {
    title: string;
    singular: string;
    addBtn: string;
    positiveLabel: string;
    negativeLabel: string;
    emptyTitle: string;
    emptyDesc: string;
  }
> = {
  c: {
    title: 'Mijozlar',
    singular: 'mijoz',
    addBtn: 'Yangi mijoz',
    positiveLabel: 'Qarzdor (bizga)',
    negativeLabel: 'Avans / ortiqcha',
    emptyTitle: 'Mijozlar ro‘yxati bo‘sh',
    emptyDesc: 'Birinchi mijozni qo‘shing va nasiya hamda to‘lovlarni hisoblab boring.',
  },
  s: {
    title: 'Ta’minotchilar',
    singular: 'ta’minotchi',
    addBtn: 'Yangi ta’minotchi',
    positiveLabel: 'Bizning qarzimiz',
    negativeLabel: 'Ortiqcha to‘langan',
    emptyTitle: 'Ta’minotchilar ro‘yxati bo‘sh',
    emptyDesc: 'Ta’minotchilarni qo‘shing va yuk hamda to‘lov qoldiqlarini kuzating.',
  },
  e: {
    title: 'Xodimlar',
    singular: 'xodim',
    addBtn: 'Yangi xodim',
    positiveLabel: 'Avans / qarz',
    negativeLabel: 'To‘lanadigan ish haqi',
    emptyTitle: 'Xodimlar ro‘yxati bo‘sh',
    emptyDesc: 'Xodimlarni qo‘shing va oylik hamda avanslarni tartibli yuriting.',
  },
};

export function PeopleView({ kind, records, currency, onSelect, onAdd }: PeopleViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'debt' | 'credit' | 'zero'>('all');
  const [sort, setSort] = useState<'balance' | 'name' | 'date'>('balance');

  const meta = LABELS[kind];
  const people = useMemo(() => records.filter((r) => r.k === kind), [records, kind]);

  const enriched = useMemo(
    () =>
      people.map((r) => ({
        record: r,
        ...computePersonTotals(r),
      })),
    [people],
  );

  const summary = useMemo(() => {
    let positive = 0;
    let negative = 0;
    for (const p of enriched) {
      if (p.balance > 0) positive += p.balance;
      else if (p.balance < 0) negative += Math.abs(p.balance);
    }
    return { positive, negative, net: positive - negative };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((item) => {
        if (filter === 'debt' && item.balance <= 0) return false;
        if (filter === 'credit' && item.balance >= 0) return false;
        if (filter === 'zero' && item.balance !== 0) return false;
        if (!q) return true;
        return (
          (item.record.n ?? '').toLowerCase().includes(q) ||
          (item.record.ph ?? '').toLowerCase().includes(q) ||
          (item.record.biz ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sort === 'name') return (a.record.n ?? '').localeCompare(b.record.n ?? '');
        if (sort === 'date') return (b.lastDate || '').localeCompare(a.lastDate || '');
        return Math.abs(b.balance) - Math.abs(a.balance);
      });
  }, [enriched, filter, search, sort]);

  const headers = ['Ism', 'Telefon', 'Berildi', 'Olindi', 'Qoldiq', 'Oxirgi sana'];
  const exportRows = () =>
    filtered.map(({ record, given, received, balance, lastDate }) => [
      record.n || 'Nomsiz',
      record.ph || '',
      given,
      received,
      balance,
      lastDate ? formatShortDate(lastDate) : '',
    ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{meta.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {people.length} ta {meta.singular} · Jami {meta.positiveLabel.toLowerCase()}:{' '}
            <span className="font-mono font-medium text-slate-700 tabular-nums">
              {formatMoney(summary.positive, currency)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportTableToExcel(meta.title, headers, exportRows(), `daftarim-${kind}.xlsx`)
            }
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportTableToPDF(
                `Daftarim — ${meta.title}`,
                `Jami ${filtered.length} ta yozuv`,
                headers,
                exportRows(),
                `daftarim-${kind}.pdf`,
              )
            }
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            PDF
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {meta.addBtn}
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">{meta.positiveLabel}</p>
          <p
            className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${
              kind === 'c' ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatMoney(summary.positive, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">{meta.negativeLabel}</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatMoney(summary.negative, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Sof saldo</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatMoney(summary.net, currency)}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism yoki telefon bo‘yicha qidirish…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', 'Barchasi'],
                ['debt', 'Qarzli'],
                ['credit', 'Ortiqcha'],
                ['zero', 'Yopilgan'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'balance' | 'name' | 'date')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
            aria-label="Saralash"
          >
            <option value="balance">Qoldiq bo‘yicha</option>
            <option value="name">Ism bo‘yicha</option>
            <option value="date">Oxirgi sana bo‘yicha</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {people.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">{meta.emptyTitle}</h2>
            <p className="mx-auto max-w-sm text-sm text-slate-500">{meta.emptyDesc}</p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {meta.addBtn}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            Qidiruv bo‘yicha hech narsa topilmadi.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ism / tashkilot</th>
                  <th className="px-3 py-3">Telefon</th>
                  <th className="px-3 py-3 text-right hidden md:table-cell">Berildi</th>
                  <th className="px-3 py-3 text-right hidden md:table-cell">Olindi</th>
                  <th className="px-3 py-3 hidden sm:table-cell">Oxirgi sana</th>
                  <th className="px-5 py-3 text-right">Qoldiq</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ record, given, received, balance, lastDate }) => {
                  const opsCount = record.ops?.length ?? 0;
                  return (
                    <tr
                      key={record.id}
                      onClick={() => onSelect(record)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          {record.img ? (
                            <img
                              src={record.img}
                              alt={record.n || 'Profil'}
                              className="h-8 w-8 rounded-full object-cover shrink-0 border border-slate-200"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                              {(record.n || '?').trim().slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {record.n || 'Nomsiz'}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {record.biz ? `${record.biz} · ` : ''}
                              {opsCount} ta yozuv
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {record.ph || '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-600 tabular-nums hidden md:table-cell whitespace-nowrap">
                        {formatMoney(given, currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-600 tabular-nums hidden md:table-cell whitespace-nowrap">
                        {formatMoney(received, currency)}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-500 tabular-nums hidden sm:table-cell whitespace-nowrap">
                        {lastDate ? formatShortDate(lastDate) : '—'}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          balance === 0
                            ? 'text-slate-400'
                            : kind === 'c'
                              ? balance > 0
                                ? 'text-emerald-700'
                                : 'text-slate-700'
                              : balance > 0
                                ? 'text-red-700'
                                : 'text-emerald-700'
                        }`}
                      >
                        {formatMoney(balance, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
