import { useState } from 'react';
import {
  exportInvoicePdf,
  fmt,
  r2,
  sh,
  shopGet,
  shopSet,
  type InvoiceData,
} from '../lib/daftarEngine';

interface InvoiceViewProps {
  invoice: InvoiceData;
  onClose: () => void;
  onOpenPerson?: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function InvoiceView({ invoice: n, onClose, onOpenPerson, onNotify }: InvoiceViewProps) {
  const [sName, setSName] = useState(shopGet('name'));
  const [sAddr, setSAddr] = useState(shopGet('addr'));
  const name = sName || 'Daftarim Business';
  const tel = (n.phone || '').replace(/[^+\d]/g, '');

  const rows: Array<[string, string]> = [];
  if (n.paid !== undefined) {
    rows.push(['To‘landi', fmt(n.paid, n.u)]);
    rows.push(['Qarzga', fmt(n.debt || 0, n.u)]);
  }
  if (n.prev !== undefined && n.prev !== null) {
    rows.push(['Avvalgi balans', sh(n.prev, n.u)]);
    rows.push(['Yangi balans', sh(n.next || 0, n.u)]);
  }

  const shareText = encodeURIComponent(
    `${name} №${n.no}\n${n.d}\n${n.role}: ${n.who}\n${n.items
      .map((x) => `${x.n} ${x.q}×${x.price}`)
      .join('\n')}${n.note ? '\n' + n.note : ''}\nJami: ${fmt(n.total, n.u)}\n${rows
      .map((r) => r.join(': '))
      .join('\n')}`,
  );

  function handlePdf() {
    if (sName) shopSet('name', sName);
    if (sAddr) shopSet('addr', sAddr);
    const ok = exportInvoicePdf(n);
    onNotify(ok ? 'Nakladnoy tayyorlandi.' : 'PDF kutubxonasi yuklanmadi.');
  }

  return (
    <div>
      <button type="button" onClick={onClose}>
        ← Orqaga
      </button>
      <h2>Nakladnoy</h2>
      <div className="card2 bill">
        <div className="shop">
          <i>{name[0]?.toUpperCase() || 'D'}</i>
          <div>
            <b>{name}</b>
            <small>{sAddr}</small>
          </div>
        </div>
        <div className="kv">
          <small>№ {n.no}</small>
          <span>{n.d}</span>
        </div>
        <div className="kv">
          <small>{n.role}</small>
          <span>
            <b>{n.who}</b> {n.phone}
          </span>
        </div>
        {n.items.length > 0 ? (
          n.items.map((x, i) => (
            <div key={i} className="kv">
              <span>
                {i + 1}. {x.n}
                <small>
                  {x.q} × {fmt(x.price, n.u)}
                </small>
              </span>
              <span>{fmt(r2(x.q * x.price), n.u)}</span>
            </div>
          ))
        ) : (
          <div className="kv">
            <span>{n.note || '—'}</span>
          </div>
        )}
        <div className="kv jami">
          <b>Jami ({n.kind})</b>
          <b>{fmt(n.total, n.u)}</b>
        </div>
        {rows.map(([k, v]) => (
          <div key={k} className="kv">
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>

      {!shopGet('name') && (
        <div className="mt-2">
          <small>Nakladnoy tepasiga chiqadi, bir marta yozing:</small>
          <input
            placeholder="Do‘kon nomi"
            value={sName}
            onChange={(e) => {
              setSName(e.target.value);
              shopSet('name', e.target.value);
            }}
          />
          <input
            placeholder="Telefon va manzil"
            value={sAddr}
            onChange={(e) => {
              setSAddr(e.target.value);
              shopSet('addr', e.target.value);
            }}
          />
        </div>
      )}

      <button type="button" className="p w-full my-2.5" onClick={handlePdf}>
        PDF yuklash (chop etish uchun)
      </button>

      <div className="two links mb-2.5">
        <a
          href={`https://t.me/share/url?url=%20&text=${shareText}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Telegram
        </a>
        {tel && <a href={`sms:${tel}?body=${shareText}`}>SMS</a>}
        {n.pid && onOpenPerson && (
          <button type="button" onClick={() => onOpenPerson(n.pid)}>
            Sahifasi
          </button>
        )}
      </div>

      <button type="button" className="w-full" onClick={onClose}>
        Tayyor
      </button>
    </div>
  );
}
