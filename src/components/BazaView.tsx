import { useMemo, useState } from 'react';
import {
  avatarHue,
  bal,
  dmy,
  fmt,
  getOps,
  getPeopleByKind,
  r2,
  sh,
  type BazaTab,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';

interface BazaViewProps {
  tab: BazaTab;
  records: DaftarRecord[];
  pendingYordamchiCount?: number;
  onOpenYordamchi?: () => void;
  onTabChange: (tab: BazaTab) => void;
  onSelectPerson: (id: string) => void;
  onAddNew: (kind: 'm' | 't' | 'x') => void;
  onOpenReport: (key: 'm' | 't' | 'x') => void;
}

export function BazaView({
  tab,
  records,
  pendingYordamchiCount = 0,
  onOpenYordamchi,
  onTabChange,
  onSelectPerson,
  onAddNew,
  onOpenReport,
}: BazaViewProps) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'f' | 's' | 'a'>('f');

  const activeKind: 'm' | 't' | 'x' = tab === 'me' ? 'm' : tab;
  const rawList = useMemo(() => getPeopleByKind(records, activeKind), [records, activeKind]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().replace(/\s/g, '');
    const list = rawList.filter((x) =>
      `${x.n || ''}${x.ph || ''}`.toLowerCase().replace(/\s/g, '').includes(q),
    );
    return [...list].sort((a, b) => {
      if (sort === 's') return bal(b) - bal(a) || bal(b, 'USD') - bal(a, 'USD');
      if (sort === 'a') return (a.n || '').localeCompare(b.n || '');
      return (b.at || 0) - (a.at || 0);
    });
  }, [rawList, search, sort]);

  const totUZS = r2(rawList.reduce((s, p) => s + Math.max(0, bal(p, 'UZS')), 0));
  const totUSD = r2(rawList.reduce((s, p) => s + Math.max(0, bal(p, 'USD')), 0));

  const fines = useMemo(() => {
    if (activeKind !== 'x') return [];
    return getPeopleByKind(records, 'x').flatMap((p) =>
      getOps(p)
        .filter((o) => o.fine && !o.x)
        .map((o) => ({ n: p.n || '', o })),
    );
  }, [records, activeKind]);

  const fineTotal = r2(fines.reduce((s, x) => s - Number(x.o.a ?? 0), 0));

  const heroLabel =
    activeKind === 'm'
      ? 'Klentlar qarz'
      : activeKind === 't'
        ? 'Ta’minotdan qarz'
        : 'Xodimlarga berilishi kerak';

  const addLabel =
    activeKind === 'm'
      ? '+ Klent qo‘shish'
      : activeKind === 't'
        ? '+ Ta’minotchi qo‘shish'
        : '+ Xodim qo‘shish';

  return (
    <div>
      <div className="baza-head">
        <h1>Baza</h1>
        <span className="baza-sub">
          {activeKind === 'x'
            ? `${rawList.length} ta xodim`
            : `${filtered.length} / ${rawList.length} ta`}
        </span>
      </div>

      <div className="sum4">
        {(() => {
          const mjTot = r2(getPeopleByKind(records, 'm').reduce((s, p) => s + Math.max(0, bal(p, 'UZS')), 0));
          const tmTot = r2(getPeopleByKind(records, 't').reduce((s, p) => s + Math.max(0, bal(p, 'UZS')), 0));
          const meDoc = records.find((r) => r.id === 'shaxsiy' || r.k === 'me');
          const meTot = meDoc ? bal(meDoc, 'UZS') : 0;
          const xdTot = r2(getPeopleByKind(records, 'x').reduce((s, p) => s + Math.max(0, bal(p, 'UZS')), 0));
          const items: Array<[BazaTab, string, string, string]> = [
            ['m', 'Mijozlar', fmt(mjTot), 'g'],
            ['t', 'Ta’minotchilar', fmt(tmTot), 'd'],
            ['me', 'Shaxsiy', fmt(meTot), meTot >= 0 ? 'g' : 'd'],
            ['x', 'Xodimlar', fmt(xdTot), 'd'],
          ];
          return items.map(([k, label, valText, colorCls]) => (
            <button
              key={k}
              type="button"
              className={`tile ${tab === k ? 'on' : ''}`}
              onClick={() => onTabChange(k)}
              style={{ position: 'relative' }}
            >
              {label}
              <b className={colorCls}>{valText}</b>
              {k === 'x' && pendingYordamchiCount > 0 && (
                <span
                  className="inline-flex items-center justify-center rounded-full bg-[#f43f5e] text-white font-bold"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    minWidth: 19,
                    height: 19,
                    fontSize: 10.5,
                    padding: '0 5px',
                    boxShadow: '0 2px 6px rgba(244,63,94,0.45)',
                  }}
                >
                  {pendingYordamchiCount}
                </span>
              )}
            </button>
          ));
        })()}
      </div>

      {activeKind === 'x' && pendingYordamchiCount > 0 && onOpenYordamchi && (
        <button
          type="button"
          className="bar tr mb-2"
          onClick={onOpenYordamchi}
          style={{ border: '1.5px solid #f43f5e' }}
        >
          <span>🔔 Yordamchidan {pendingYordamchiCount} ta yangi xabar</span>
          <b className="d">Ko‘rish ›</b>
        </button>
      )}

      {activeKind === 'x' && (
        <details className="card2">
          <summary className="cursor-pointer font-semibold text-[13px]">
            Jarimalar: <b className="d">{fmt(fineTotal)}</b> ({fines.length} ta)
          </summary>
          {fines.length === 0 ? (
            <small className="mt-1.5">Jarima yo‘q.</small>
          ) : (
            [...fines].reverse().map((x, idx) => (
              <div key={idx} className="kv border-t border-[var(--line)] mt-1">
                <small>
                  {x.n} · {String(x.o.c || '').replace('Jarima: ', '')} · {(x.o.d || '').slice(0, 10)}
                </small>
                <span className="d font-semibold">{fmt(-Number(x.o.a ?? 0))}</span>
              </div>
            ))
          )}
        </details>
      )}

      <div className="hero hero-sm">
        <span className="hl">{heroLabel}</span>
        <b>{fmt(totUZS)}</b>
        {totUSD > 0 && <b className="husd">{fmt(totUSD, 'USD')}</b>}
      </div>

      <button type="button" className="rpb" onClick={() => onOpenReport(activeKind)}>
        📄 Hisobotlar (PDF / Excel)
      </button>

      <input
        type="text"
        placeholder="Ism yoki telefon"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="chips">
        {(
          [
            ['f', 'Oxirgi amal'],
            ['s', 'Summa'],
            ['a', 'A–Z'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={sort === k ? 'p' : ''}
            onClick={() => setSort(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        {filtered.length === 0 ? (
          <small>Hozircha hech kim yo‘q. Pastdagi tugma bilan qo‘shing.</small>
        ) : (
          filtered.map((p) => {
            const ops = getOps(p);
            const last = ops[ops.length - 1];
            const bUZS = bal(p, 'UZS');
            const bUSD = bal(p, 'USD');
            const hue = avatarHue(p.n || '');
            return (
              <button
                key={p.id}
                type="button"
                className="item"
                onClick={() => onSelectPerson(p.id)}
              >
                {p.img && p.img.startsWith('data:image/') ? (
                  <img src={p.img} alt="" className="sm" />
                ) : (
                  <i style={{ background: `hsl(${hue} 55% 42%)` }}>
                    {(p.n || '?')[0]?.toUpperCase()}
                  </i>
                )}
                <span className="who">
                  <b>{p.n}</b>
                  {p.ph && <small>{p.ph}</small>}
                </span>
                <span className="r">
                  <span
                    className={
                      activeKind === 'm' || activeKind === 'x'
                        ? bUZS >= 0
                          ? 'g'
                          : 'd'
                        : bUZS > 0
                          ? 'd'
                          : 'g'
                    }
                  >
                    {activeKind === 'x'
                      ? fmt(bUZS, 'UZS')
                      : activeKind === 'm'
                        ? `${bUZS > 0 ? '+' : bUZS < 0 ? '−' : ''}${fmt(Math.abs(bUZS), 'UZS')}`
                        : sh(bUZS, 'UZS')}
                  </span>
                  {bUSD !== 0 && (
                    <>
                      <br />
                      <span
                        className={
                          activeKind === 'm' || activeKind === 'x'
                            ? bUSD >= 0
                              ? 'g'
                              : 'd'
                            : bUSD > 0
                              ? 'd'
                              : 'g'
                        }
                      >
                        {activeKind === 'x'
                          ? fmt(bUSD, 'USD')
                          : activeKind === 'm'
                            ? `${bUSD > 0 ? '+' : '−'}${fmt(Math.abs(bUSD), 'USD')}`
                            : sh(bUSD, 'USD')}
                      </span>
                    </>
                  )}
                  <small>{last?.d ? dmy(last.d).split(',')[0].split(' ')[0] : ''}</small>
                </span>
              </button>
            );
          })
        )}
      </div>

      <button type="button" className="p add" onClick={() => onAddNew(activeKind)}>
        {addLabel}
      </button>
    </div>
  );
}
