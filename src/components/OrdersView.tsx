import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { saveRecord } from '../lib/firestore';
import { formatMoney, formatShortDate, makeId, parseAmount, todayISO } from '../lib/format';
import type { CurrencyCode, DaftarRecord, OrderOp, OrderStatus } from '../lib/types';
import { Modal } from './Modal';

interface OrdersViewProps {
  workspaceId: string;
  records: DaftarRecord[];
  currency: CurrencyCode;
  onNotify: (msg: string) => void;
}

const DOC_ID = 'buyurtma';

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Yangi',
  progress: 'Jarayonda',
  ready: 'Tayyor',
  done: 'Topshirildi',
  cancelled: 'Bekor',
};

export function OrdersView({ workspaceId, records, currency, onNotify }: OrdersViewProps) {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [customer, setCustomer] = useState('');
  const [ph, setPh] = useState('');
  const [items, setItems] = useState('');
  const [total, setTotal] = useState('');
  const [paid, setPaid] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const orderRecord = records.find((r) => r.id === DOC_ID);
  const orders = useMemo(
    () => ((orderRecord?.ops ?? []) as unknown as OrderOp[]) || [],
    [orderRecord],
  );

  const filtered = useMemo(() => {
    return orders
      .filter((o) => filter === 'all' || o.status === filter)
      .sort((a, b) => (a.d !== b.d ? b.d.localeCompare(a.d) : (b.ts || 0) - (a.ts || 0)));
  }, [orders, filter]);

  async function saveOrders(next: OrderOp[], msg: string) {
    await saveRecord(workspaceId, DOC_ID, {
      k: 'ord',
      n: 'Buyurtmalar',
      ops: next as unknown as Record<string, unknown>[],
      at: Date.now(),
    });
    onNotify(msg);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!customer.trim() || !items.trim()) {
      onNotify('Mijoz va buyurtma tarkibini kiriting');
      return;
    }
    setSaving(true);
    try {
      const next: OrderOp[] = [
        ...orders,
        {
          id: makeId('ord'),
          d: date,
          customer: customer.trim().slice(0, 100),
          ph: ph.trim().slice(0, 40),
          items: items.trim().slice(0, 300),
          total: parseAmount(total),
          paid: parseAmount(paid),
          status: 'new',
          m: note.trim().slice(0, 200),
          ts: Date.now(),
        },
      ];
      await saveOrders(next, 'Buyurtma qo‘shildi');
      setModalOpen(false);
      setCustomer('');
      setPh('');
      setItems('');
      setTotal('');
      setPaid('');
      setNote('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(orderId: string, status: OrderStatus) {
    try {
      const next = orders.map((o) => (o.id === orderId ? { ...o, status } : o));
      await saveOrders(next, 'Holat yangilandi');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xatolik');
    }
  }

  async function handleDelete(orderId: string) {
    try {
      await saveOrders(
        orders.filter((o) => o.id !== orderId),
        'Buyurtma o‘chirildi',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xatolik');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Buyurtmalar</h1>
          <p className="mt-1 text-sm text-slate-500">Jami {orders.length} ta buyurtma</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Yangi buyurtma
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
            filter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Barchasi
        </button>
        {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              filter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">Buyurtmalar topilmadi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Sana</th>
                  <th className="px-3 py-2.5">Mijoz</th>
                  <th className="px-3 py-2.5">Buyurtma</th>
                  <th className="px-3 py-2.5 text-right">Summa / qoldiq</th>
                  <th className="px-3 py-2.5">Holat</th>
                  <th className="px-5 py-2.5 text-right">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((o) => {
                  const left = Math.max(0, (Number(o.total) || 0) - (Number(o.paid) || 0));
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDate(o.d)}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">{o.customer}</p>
                        {o.ph && <p className="font-mono text-xs text-slate-500">{o.ph}</p>}
                      </td>
                      <td className="px-3 py-3 text-slate-700 max-w-[240px] truncate">{o.items}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatMoney(o.total, currency)}
                        </div>
                        <div className={left > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {left > 0 ? `Qoldiq: ${formatMoney(left, currency)}` : 'To‘langan'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={o.status}
                          onChange={(e) => updateStatus(o.id, e.target.value as OrderStatus)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                        >
                          {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(o.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                          aria-label="O‘chirish"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Yangi buyurtma">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Mijoz ismi</span>
              <input
                type="text"
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Telefon</span>
              <input
                type="tel"
                value={ph}
                onChange={(e) => setPh(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Buyurtma tarkibi</span>
            <textarea
              rows={2}
              required
              value={items}
              onChange={(e) => setItems(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Jami summa</span>
              <input
                type="text"
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Oldindan to‘lov</span>
              <input
                type="text"
                inputMode="decimal"
                value={paid}
                onChange={(e) => setPaid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Sana</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Izoh</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saqlanmoqda…' : 'Saqlash'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
