import { useMemo, useState } from 'react';
import {
  akTotal,
  avatarHue,
  bal,
  bdText,
  cu,
  downloadBirthdaysIcs,
  fmt,
  getPeopleByKind,
  getProds,
  getYordamchiReports,
  holat,
  kassaAll,
  nextBd,
  r2,
  sh,
  T_LABEL,
  type BazaTab,
  type PageKey,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';

interface AsosiyViewProps {
  workspaceName: string;
  records: DaftarRecord[];
  unreadChatCount?: number;
  onOpenSettings: () => void;
  onOpenBazaTab: (tab: BazaTab) => void;
  onOpenPerson: (id: string) => void;
  onNavigate: (page: PageKey) => void;
  onNotify: (msg: string) => void;
}

export function AsosiyView({
  workspaceName,
  records,
  unreadChatCount = 0,
  onOpenSettings,
  onOpenBazaTab,
  onOpenPerson,
  onNavigate,
  onNotify,
}: AsosiyViewProps) {
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    const h = holat(records);
    const kOps = kassaAll(records).filter((o) => !o.x && cu(o) === 'UZS');
    const kIn = r2(kOps.filter((o) => Number(o.a ?? 0) > 0).reduce((s, o) => s + Number(o.a ?? 0), 0));
    const kOut = r2(kOps.filter((o) => Number(o.a ?? 0) < 0).reduce((s, o) => s + Math.abs(Number(o.a ?? 0)), 0));
    const stockVal = Math.round(getProds(records).reduce((s, o) => s + o.q * (o.c || 0), 0));
    const akVal = akTotal(records);
    return {
      ...h,
      kIn,
      kOut,
      kBal: r2(kIn - kOut),
      stockVal,
      akVal,
      omborJami: stockVal + akVal,
      diff: r2(h.mj - h.tm),
    };
  }, [records]);

  const pendingYordamchi = useMemo(
    () => getYordamchiReports(records).filter((r) => !r.accepted),
    [records],
  );

  const birthdays = useMemo(() => {
    const all = records
      .filter((p) => p.bd && ['m', 't', 'x'].includes(p.k))
      .map((p) => ({ p, b: nextBd(p.bd!) }))
      .sort((a, b) => a.b.days - b.b.days);
    return { all, soon: all.filter((x) => x.b.days <= 7) };
  }, [records]);

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s/g, '');
    if (!q) return [];
    return [...getPeopleByKind(records, 'm'), ...getPeopleByKind(records, 't'), ...getPeopleByKind(records, 'x')]
      .filter((p) => `${p.n || ''}${p.ph || ''}`.toLowerCase().replace(/\s/g, '').includes(q))
      .slice(0, 8);
  }, [records, search]);

  return (
    <div>
      <button type="button" className="w-full mb-2 text-[13.5px] font-medium" onClick={onOpenSettings}>
        ⚙️ {workspaceName}: sozlamalar
      </button>

      <div className="flex items-center justify-between gap-2 mb-1">
        <h1 className="m-0">Daftarim</h1>
        <button
          type="button"
          className="bare rounded-xl px-3 py-1.5 text-[13px] font-bold text-white flex items-center gap-1.5 shrink-0"
          style={{
            background: 'linear-gradient(135deg, #6a35e8, #2f6fe0)',
            boxShadow: '0 4px 14px rgba(106, 53, 232, 0.35)',
          }}
          onClick={() => onNavigate('ai')}
        >
          <span>✨</span>
          <span>Agentlar</span>
        </button>
      </div>

      <input
        type="text"
        placeholder="Qidirish: klent, ta’minotchi, xodim..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {search.trim() !== '' && (
        <div className="mb-2">
          {searchMatches.length === 0 ? (
            <small className="px-1">Topilmadi.</small>
          ) : (
            searchMatches.map((p) => {
              const b = bal(p);
              const hue = avatarHue(p.n || '');
              return (
                <button key={p.id} type="button" className="item" onClick={() => onOpenPerson(p.id)}>
                  <i style={{ background: `hsl(${hue} 55% 42%)` }}>
                    {(p.n || '?')[0]?.toUpperCase()}
                  </i>
                  <span className="who">
                    <b>{p.n}</b>
                    <small>
                      {T_LABEL[p.k]?.[0] || ''} {p.ph ? `· ${p.ph}` : ''}
                    </small>
                  </span>
                  <span className={`r ${b > 0 ? 'd' : 'g'}`}>
                    {p.k === 'x' ? fmt(b) : sh(b)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* 2x2 Summary Tiles matching screenshot exactly */}
      <div className="sum4">
        <button type="button" className="tile on" onClick={() => onOpenBazaTab('m')}>
          Klentlar qarz
          <b className="g">{fmt(stats.mj)}</b>
        </button>
        <button type="button" className="tile" onClick={() => onOpenBazaTab('t')}>
          Ta’minotdan qarz
          <b className="d">{fmt(stats.tm)}</b>
        </button>
        <button type="button" className="tile" onClick={() => onOpenBazaTab('me')}>
          Shaxsiy
          <b className="g">{fmt(stats.hand)}</b>
        </button>
        <button type="button" className="tile" onClick={() => onOpenBazaTab('x')}>
          Xodimlar oyligi
          <b className="d">{fmt(stats.xd)}</b>
        </button>
      </div>

      {/* Kassa & Ombor compact cards */}
      <div className="sum">
        <button type="button" className="ktile" onClick={() => onNavigate('k')}>
          <span className="kh">Kassa ›</span>
          <span className="kr">
            <small>↓ Kirim</small>
            <b className="g">{fmt(stats.kIn)}</b>
          </span>
          <span className="kr">
            <small>↑ Chiqim</small>
            <b className="d">{fmt(stats.kOut)}</b>
          </span>
          <span className="kr ktot">
            <small>Qoldiq</small>
            <b>{fmt(stats.kBal)}</b>
          </span>
        </button>

        <button type="button" className="ktile" onClick={() => onNavigate('p')}>
          <span className="kh">Ombor ›</span>
          <span className="kr">
            <small>Yuklar</small>
            <b>{fmt(stats.stockVal)}</b>
          </span>
          <span className="kr">
            <small>Aksessuar</small>
            <b>{fmt(stats.akVal)}</b>
          </span>
          <span className="kr ktot">
            <small>Jami</small>
            <b className="v">{fmt(stats.omborJami)}</b>
          </span>
        </button>
      </div>

      {/* Side-by-side 50/50 Yordamchi xabarlari & Xodimlardan xabar */}
      <div className="grid grid-cols-2 gap-2 my-2">
        <button
          type="button"
          className="op w-full text-left flex-col items-start gap-1.5"
          style={{
            padding: '10px 11px',
            margin: 0,
            ...(pendingYordamchi.length > 0
              ? {
                  border: '1.5px solid #f43f5e',
                  background: 'rgba(244, 63, 94, 0.08)',
                }
              : {}),
          }}
          onClick={() => onNavigate('y')}
        >
          <div className="w-full flex items-center justify-between gap-1">
            <b className="text-[12.5px] leading-tight truncate">📩 Yordamchi</b>
            <span
              className={`shrink-0 font-bold text-[10.5px] px-1.5 py-0.5 rounded-full ${
                pendingYordamchi.length > 0
                  ? 'bg-[#f43f5e] text-white'
                  : 'bg-[var(--bg)] text-[var(--mute)] border border-[var(--line)]'
              }`}
            >
              {pendingYordamchi.length}
            </span>
          </div>
          <small className="text-[10.5px] leading-tight truncate w-full">
            {pendingYordamchi.length > 0
              ? `${pendingYordamchi[0].workerName}`
              : 'Yangi xabar yo‘q'}
          </small>
        </button>

        <button
          type="button"
          className="op w-full text-left flex-col items-start gap-1.5"
          style={{
            padding: '10px 11px',
            margin: 0,
            ...(unreadChatCount > 0
              ? {
                  border: '1.5px solid var(--main)',
                  background: 'rgba(106, 53, 232, 0.12)',
                }
              : {}),
          }}
          onClick={() => onNavigate('chat')}
        >
          <div className="w-full flex items-center justify-between gap-1">
            <b className="text-[12.5px] leading-tight truncate">💬 Xodimlar</b>
            <span
              className={`shrink-0 font-bold text-[10.5px] px-1.5 py-0.5 rounded-full ${
                unreadChatCount > 0
                  ? 'bg-[var(--main)] text-white'
                  : 'bg-[var(--bg)] text-[var(--mute)] border border-[var(--line)]'
              }`}
            >
              {unreadChatCount}
            </span>
          </div>
          <small className="text-[10.5px] leading-tight truncate w-full">
            {unreadChatCount > 0
              ? `${unreadChatCount} ta yangi xabar`
              : 'Xodimlardan xabar'}
          </small>
        </button>
      </div>

      {/* Compact side-by-side Farq & Sof holat matching Kassa & Ombor */}
      <div className="sum mt-2">
        <button
          type="button"
          className="ktile"
          onClick={() => onNavigate('s')}
          style={{
            borderColor: 'rgba(106, 53, 232, 0.55)',
            background: 'linear-gradient(135deg, rgba(106, 53, 232, 0.22), rgba(47, 111, 224, 0.14))',
          }}
        >
          <span className="kh">Farq ›</span>
          <span className="kr">
            <small>Klent − Ta’minot</small>
          </span>
          <span className="kr ktot" style={{ borderTop: 0, paddingTop: 2 }}>
            <b className={`text-[15px] ${stats.diff < 0 ? 'd' : 'g'}`}>
              {stats.diff < 0 ? '−' : '+'}
              {fmt(Math.abs(stats.diff))}
            </b>
          </span>
          <span className="kr">
            <small>{stats.diff < 0 ? 'Qarzimiz ko‘proq' : 'Haqimiz ko‘proq'}</small>
          </span>
        </button>

        <button
          type="button"
          className="ktile"
          onClick={() => onNavigate('s')}
          style={{
            borderColor: 'rgba(16, 185, 129, 0.55)',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(14, 165, 233, 0.14))',
          }}
        >
          <span className="kh" style={{ color: '#10b981' }}>Sof holat ›</span>
          <span className="kr">
            <small>Bor − Qarz</small>
          </span>
          <span className="kr ktot" style={{ borderTop: 0, paddingTop: 2 }}>
            <b className={`text-[15px] ${stats.own < 0 ? 'd' : 'g'}`}>
              {fmt(stats.own)}
            </b>
          </span>
          <span className="kr">
            <small>Bor: {fmt(stats.have)}</small>
          </span>
        </button>
      </div>

      {/* Birthday calendar export button */}
      <button
        type="button"
        className="rpb mt-2"
        onClick={() => {
          const ok = downloadBirthdaysIcs(records);
          onNotify(
            ok
              ? 'Fayl tayyor. Uni ochib, taqvimga qo‘shishni tasdiqlang.'
              : 'Hozircha tug‘ilgan kun kiritilgan odam yo‘q.',
          );
        }}
      >
        📅 Tug‘ilgan kunlarni telefon taqvimiga qo‘shish
      </button>

      {/* All upcoming birthdays sorted closest-first */}
      {birthdays.all.length > 0 && (
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <small className="font-semibold">🎂 Yaqin tug‘ilgan kunlar</small>
            <small>{birthdays.all.length} ta</small>
          </div>
          {birthdays.all.map(({ p, b }) => {
            const isSoon = b.days <= 7;
            const dStr = `${b.date.getDate()} ${['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'][b.date.getMonth()]}`;
            return (
              <button
                key={p.id}
                type="button"
                className="op w-full"
                style={isSoon ? { border: '1.5px solid #d97706' } : undefined}
                onClick={() => onOpenPerson(p.id)}
              >
                <span className="who">
                  <b>
                    {isSoon ? '🎉 ' : '🎂 '}
                    {p.n}
                  </b>
                  <small>
                    {dStr} · {b.age} yoshga to‘ladi · {T_LABEL[p.k]?.[0] || ''}
                  </small>
                </span>
                <span className={`r font-semibold text-[12px] shrink-0 ${isSoon ? 'text-[#f59e0b]' : ''}`}>
                  {bdText(b)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
