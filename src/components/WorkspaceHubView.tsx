import { useState } from 'react';
import {
  bal,
  cashTotal,
  dmy,
  fmt,
  getPeopleByKind,
  getProds,
  holat,
  nf,
  ordersList,
  orderSum,
  ymd,
} from '../lib/daftarEngine';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  FIREBASE_PROJECT_ID,
  getWorkspaceAccessToken,
} from '../lib/firebase';
import { makeId } from '../lib/format';
import type { DaftarRecord } from '../lib/types';

type HubTab = 'sheets' | 'docs' | 'contacts' | 'chat' | 'meet';

interface GoogleContact {
  resourceName: string;
  name: string;
  phone: string;
  email: string;
}

interface ChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
}

interface MeetSpace {
  name: string;
  meetingUri?: string;
  meetingCode?: string;
}

interface ConfirmState {
  title: string;
  desc: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

interface WorkspaceHubViewProps {
  workspaceName: string;
  records: DaftarRecord[];
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const CHAT_CONSOLE_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`;

export function WorkspaceHubView({
  workspaceName,
  records,
  onSaveRecord,
  onClose,
  onNotify,
}: WorkspaceHubViewProps) {
  const [tab, setTab] = useState<HubTab>('sheets');
  const [tokenReady, setTokenReady] = useState(() => Boolean(getWorkspaceAccessToken()));
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [chatNotConfigured, setChatNotConfigured] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // Sheets state
  const [sheetTitle, setSheetTitle] = useState(
    `${workspaceName || 'Daftarim Business'} — ${ymd()}`,
  );
  const [lastSheetUrl, setLastSheetUrl] = useState('');

  // Docs state
  const [docTitle, setDocTitle] = useState(
    `${workspaceName || 'Daftarim Business'} hisoboti (${dmy(ymd())})`,
  );
  const [lastDocUrl, setLastDocUrl] = useState('');

  // Contacts state
  const [contacts, setContacts] = useState<GoogleContact[]>([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [contactSearch, setContactSearch] = useState('');

  // Chat state
  const [spaces, setSpaces] = useState<ChatSpace[]>([]);
  const [spacesLoaded, setSpacesLoaded] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState(`${workspaceName || 'Daftarim'} jamoasi`);
  const [selectedSpace, setSelectedSpace] = useState('');
  const [chatMessage, setChatMessage] = useState('');

  // Meet state
  const [meets, setMeets] = useState<MeetSpace[]>([]);

  const handleConnect = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await connectGoogleWorkspace();
      setTokenReady(true);
      onNotify('Google Workspace ulandi');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Workspace ulanmadi';
      setErrorMsg(msg);
      onNotify('Ulanish bekor qilindi');
    } finally {
      setBusy(false);
    }
  };

  const gwsFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const token = getWorkspaceAccessToken();
    if (!token) {
      setTokenReady(false);
      throw new Error('Avval Google Workspace hisobingizni ulang.');
    }
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(url, { ...init, headers });
    if (res.status === 401) {
      clearWorkspaceAccessToken();
      setTokenReady(false);
      throw new Error('Google ruxsat muddati tugadi. Qaytadan Google orqali kiring.');
    }
    return res;
  };

  const exportToSheet = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const title = sheetTitle.trim() || `Daftarim ${ymd()}`;
      const createRes = await gwsFetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        body: JSON.stringify({
          properties: { title },
          sheets: [
            { properties: { title: 'Mijozlar' } },
            { properties: { title: 'Mahsulotlar' } },
            { properties: { title: 'Buyurtmalar' } },
          ],
        }),
      });
      if (!createRes.ok) {
        const txt = await createRes.text();
        throw new Error(`Sheets xatosi (${createRes.status}): ${txt.slice(0, 160)}`);
      }
      const created = (await createRes.json()) as {
        spreadsheetId: string;
        spreadsheetUrl?: string;
      };
      const sid = created.spreadsheetId;

      const customers = getPeopleByKind(records, 'm');
      const prods = getProds(records);
      const orders = ordersList(records);

      const batchData = [
        {
          range: 'Mijozlar!A1',
          values: [
            ['Ism', 'Telefon', 'Balans UZS', 'Balans USD', 'Manzil'],
            ...customers.map((c) => [c.n || '', c.ph || '', bal(c, 'UZS'), bal(c, 'USD'), c.adr || '']),
          ],
        },
        {
          range: 'Mahsulotlar!A1',
          values: [
            ['Nomi', 'Qoldiq', 'Birlik', 'Tan narx', 'Sotuv narx', 'Kod'],
            ...prods.map((p) => [p.n, p.q, p.u, p.c, p.s, p.code || '']),
          ],
        },
        {
          range: 'Buyurtmalar!A1',
          values: [
            ['Mijoz', 'Telefon', 'Sana', 'Summa', 'Yuklar'],
            ...orders.map((o) => [
              o.name || '',
              o.phone || '',
              o.when || '',
              orderSum(o),
              (o.items || []).map((x) => `${x.n} ${x.q}x${x.price}`).join(', '),
            ]),
          ],
        },
      ];

      const valRes = await gwsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: batchData,
          }),
        },
      );
      if (!valRes.ok) {
        const txt = await valRes.text();
        throw new Error(`Sheets yozish xatosi (${valRes.status}): ${txt.slice(0, 160)}`);
      }
      setLastSheetUrl(created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${sid}`);
      onNotify('Google Sheets jadvali yaratildi');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sheets xatosi');
    } finally {
      setBusy(false);
    }
  };

  const exportToDoc = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const title = docTitle.trim() || `Daftarim hisoboti ${ymd()}`;
      const createRes = await gwsFetch('https://docs.googleapis.com/v1/documents', {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      if (!createRes.ok) {
        const txt = await createRes.text();
        throw new Error(`Docs xatosi (${createRes.status}): ${txt.slice(0, 160)}`);
      }
      const doc = (await createRes.json()) as { documentId: string };
      const h = holat(records);
      const customers = getPeopleByKind(records, 'm');
      const prods = getProds(records);

      const lines = [
        `${workspaceName || 'Daftarim Business'} — Rasmiy hisobot`,
        `Sana: ${dmy(ymd())}`,
        '',
        '1. UMUMIY MOLIYAVIY HOLAT',
        `• Kassa qoldig‘i: ${fmt(cashTotal(records))}`,
        `• Mijozlar qarzi (olinishi kerak): ${fmt(h.mj)}`,
        `• Ombordagi tovar: ${fmt(h.sk)}`,
        `• Aksessuarlar: ${fmt(h.ak)}`,
        `• Ta’minotchilar qarzi: ${fmt(h.tm)}`,
        `• Xodimlarga berilishi kerak: ${fmt(h.xd)}`,
        `• Sof holat: ${fmt(h.own)}`,
        '',
        `2. MIJOZLAR (${customers.length} ta)`,
        ...customers.slice(0, 40).map((c) => `• ${c.n || 'Nomsiz'} (${c.ph || '—'}): ${fmt(bal(c))}`),
        '',
        `3. MAHSULOTLAR (${prods.length} xil)`,
        ...prods.slice(0, 40).map((p) => `• ${p.n}: ${p.q} ${p.u} (tan: ${nf(p.c)}, sotuv: ${nf(p.s)})`),
        '',
      ];
      const text = lines.join('\n');

      const updRes = await gwsFetch(
        `https://docs.googleapis.com/v1/documents/${doc.documentId}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text,
                },
              },
            ],
          }),
        },
      );
      if (!updRes.ok) {
        const txt = await updRes.text();
        throw new Error(`Docs yozish xatosi (${updRes.status}): ${txt.slice(0, 160)}`);
      }
      setLastDocUrl(`https://docs.google.com/document/d/${doc.documentId}/edit`);
      onNotify('Google Docs hisoboti yaratildi');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Docs xatosi');
    } finally {
      setBusy(false);
    }
  };

  const loadContacts = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await gwsFetch(
        'https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses&pageSize=100',
      );
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Kontaktlar xatosi (${res.status}): ${txt.slice(0, 160)}`);
      }
      const data = (await res.json()) as {
        connections?: Array<{
          resourceName: string;
          names?: Array<{ displayName?: string }>;
          phoneNumbers?: Array<{ value?: string }>;
          emailAddresses?: Array<{ value?: string }>;
        }>;
      };
      const mapped = (data.connections || []).map((c) => ({
        resourceName: c.resourceName,
        name: c.names?.[0]?.displayName || 'Nomsiz kontakt',
        phone: c.phoneNumbers?.[0]?.value || '',
        email: c.emailAddresses?.[0]?.value || '',
      }));
      setContacts(mapped);
      setContactsLoaded(true);
      onNotify(`${mapped.length} ta kontakt yuklandi`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kontaktlar yuklanmadi');
    } finally {
      setBusy(false);
    }
  };

  const importContactAsCustomer = async (c: GoogleContact) => {
    setBusy(true);
    try {
      const id = makeId('m');
      await onSaveRecord(id, {
        k: 'm',
        n: c.name,
        ph: c.phone,
        ops: [],
        at: Date.now(),
        ...(c.email ? { info: `Google Kontakt: ${c.email}` } : {}),
      });
      onNotify(`“${c.name}” mijozlarga qo‘shildi`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Saqlanmadi');
    } finally {
      setBusy(false);
    }
  };

  const loadChatSpaces = async () => {
    setBusy(true);
    setErrorMsg('');
    setChatNotConfigured(false);
    try {
      const res = await gwsFetch('https://chat.googleapis.com/v1/spaces');
      if (res.status === 404) {
        setChatNotConfigured(true);
        return;
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Chat xatosi (${res.status}): ${txt.slice(0, 160)}`);
      }
      const data = (await res.json()) as { spaces?: ChatSpace[] };
      const list = data.spaces || [];
      setSpaces(list);
      setSpacesLoaded(true);
      if (list.length > 0 && !selectedSpace) setSelectedSpace(list[0].name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Chat yuklanmadi');
    } finally {
      setBusy(false);
    }
  };

  const createChatSpace = async () => {
    setBusy(true);
    setErrorMsg('');
    setChatNotConfigured(false);
    try {
      const res = await gwsFetch('https://chat.googleapis.com/v1/spaces', {
        method: 'POST',
        body: JSON.stringify({
          spaceType: 'SPACE',
          displayName: newSpaceName.trim() || `${workspaceName} jamoasi`,
        }),
      });
      if (res.status === 404) {
        setChatNotConfigured(true);
        return;
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Chat xatosi (${res.status}): ${txt.slice(0, 160)}`);
      }
      const created = (await res.json()) as ChatSpace;
      setSpaces((prev) => [created, ...prev]);
      setSelectedSpace(created.name);
      onNotify('Google Chat guruhi yaratildi');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Guruh yaratilmadi');
    } finally {
      setBusy(false);
    }
  };

  const sendChatMessage = async () => {
    if (!selectedSpace || !chatMessage.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await gwsFetch(`https://chat.googleapis.com/v1/${selectedSpace}/messages`, {
        method: 'POST',
        body: JSON.stringify({ text: chatMessage.trim() }),
      });
      if (res.status === 404) {
        setChatNotConfigured(true);
        return;
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Xabar yuborilmadi (${res.status}): ${txt.slice(0, 160)}`);
      }
      setChatMessage('');
      onNotify('Xabar Google Chat’ga yuborildi');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Xabar yuborilmadi');
    } finally {
      setBusy(false);
    }
  };

  const createMeetSpace = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await gwsFetch('https://meet.googleapis.com/v2/spaces', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Meet xatosi (${res.status}): ${txt.slice(0, 160)}`);
      }
      const space = (await res.json()) as MeetSpace;
      setMeets((prev) => [space, ...prev]);
      onNotify('Google Meet uchrashuvi yaratildi');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Meet yaratilmadi');
    } finally {
      setBusy(false);
    }
  };

  const copyText = (txt: string, okMsg: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(txt).then(
        () => onNotify(okMsg),
        () => onNotify('Nusxalab bo‘lmadi'),
      );
    } else {
      onNotify(txt);
    }
  };

  const filteredContacts = contacts.filter((c) => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <button type="button" onClick={onClose}>
        ← Orqaga
      </button>
      <h2>Google Workspace</h2>
      <small className="block mb-2">
        Sheets, Docs, Kontaktlar, Chat va Meet bilan haqiqiy integratsiya.
      </small>

      {!tokenReady ? (
        <div className="card2 space-y-2">
          <b className="block text-[14px]">Google hisobini ulash</b>
          <small>
            Quyidagi tugma orqali Google ruxsatini tasdiqlang. Token faqat shu sessiya xotirasida saqlanadi.
          </small>
          {errorMsg && (
            <div
              className="rounded-xl p-2.5 text-[12px]"
              style={{ background: 'rgba(244,63,94,0.12)', border: '1px solid #f43f5e', color: 'var(--debt)' }}
            >
              {errorMsg}
            </div>
          )}
          <button
            type="button"
            className="big blue w-full"
            disabled={busy}
            onClick={() => void handleConnect()}
          >
            {busy ? 'Ulanmoqda...' : 'Google bilan ulash'}
          </button>
        </div>
      ) : (
        <>
          <div className="chips wrap mb-2">
            {([
              ['sheets', 'Sheets'],
              ['docs', 'Docs'],
              ['contacts', 'Kontaktlar'],
              ['chat', 'Chat'],
              ['meet', 'Meet'],
            ] as Array<[HubTab, string]>).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={tab === k ? 'p' : ''}
                onClick={() => {
                  setTab(k);
                  setErrorMsg('');
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div
              className="rounded-xl p-2.5 text-[12px] mb-2"
              style={{ background: 'rgba(244,63,94,0.12)', border: '1px solid #f43f5e', color: 'var(--debt)' }}
            >
              {errorMsg}
            </div>
          )}

          {confirmState && (
            <div
              className="card2 mb-2"
              style={{ border: '1.5px solid var(--main)' }}
            >
              <b className="block text-[14px] mb-1">{confirmState.title}</b>
              <small className="block mb-2">{confirmState.desc}</small>
              <div className="two">
                <button type="button" onClick={() => setConfirmState(null)}>
                  Bekor
                </button>
                <button
                  type="button"
                  className="p"
                  disabled={busy}
                  onClick={() => {
                    const fn = confirmState.run;
                    setConfirmState(null);
                    void fn();
                  }}
                >
                  {confirmState.confirmLabel}
                </button>
              </div>
            </div>
          )}

          {/* SHEETS */}
          {tab === 'sheets' && (
            <div className="card2 space-y-2">
              <b className="block">Google Sheets’ga eksport</b>
              <small>
                Mijozlar, Mahsulotlar va Buyurtmalar alohida varaqlarga yozilib, yangi jadval yaratiladi.
              </small>
              <label>
                Jadval nomi
                <input
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  placeholder="Jadval nomi"
                />
              </label>
              <button
                type="button"
                className="p w-full"
                disabled={busy}
                onClick={() =>
                  setConfirmState({
                    title: 'Google Sheets yaratilsinmi?',
                    desc: `“${sheetTitle.trim() || 'Daftarim'}” nomli yangi jadvalga mijozlar, mahsulotlar va buyurtmalar yuklanadi.`,
                    confirmLabel: 'Ha, yaratish',
                    run: exportToSheet,
                  })
                }
              >
                {busy ? 'Yuklanmoqda...' : 'Yangi Sheets yaratish'}
              </button>
              {lastSheetUrl && (
                <div className="two pt-1">
                  <button
                    type="button"
                    onClick={() => copyText(lastSheetUrl, 'Sheets havolasi nusxalandi')}
                  >
                    Havolani nusxalash
                  </button>
                  <a
                    href={lastSheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center rounded-xl border border-[var(--line)] text-[13px] font-semibold no-underline"
                  >
                    Jadvalni ochish ↗
                  </a>
                </div>
              )}
            </div>
          )}

          {/* DOCS */}
          {tab === 'docs' && (
            <div className="card2 space-y-2">
              <b className="block">Google Docs hisobot</b>
              <small>
                Umumiy moliyaviy holat, mijozlar balansi va ombor qoldig‘i bilan tayyor hujjat yaratiladi.
              </small>
              <label>
                Hujjat nomi
                <input
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Hujjat nomi"
                />
              </label>
              <button
                type="button"
                className="p w-full"
                disabled={busy}
                onClick={() =>
                  setConfirmState({
                    title: 'Google Docs yaratilsinmi?',
                    desc: `“${docTitle.trim() || 'Daftarim hisoboti'}” hujjatiga joriy moliyaviy ma’lumotlar yoziladi.`,
                    confirmLabel: 'Ha, yaratish',
                    run: exportToDoc,
                  })
                }
              >
                {busy ? 'Yaratilmoqda...' : 'Yangi Docs yaratish'}
              </button>
              {lastDocUrl && (
                <div className="two pt-1">
                  <button
                    type="button"
                    onClick={() => copyText(lastDocUrl, 'Docs havolasi nusxalandi')}
                  >
                    Havolani nusxalash
                  </button>
                  <a
                    href={lastDocUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center rounded-xl border border-[var(--line)] text-[13px] font-semibold no-underline"
                  >
                    Hujjatni ochish ↗
                  </a>
                </div>
              )}
            </div>
          )}

          {/* CONTACTS */}
          {tab === 'contacts' && (
            <div className="space-y-2">
              <div className="card2 space-y-2">
                <b className="block">Google Kontaktlar</b>
                <small>
                  Telefoningizdagi Google kontaktlarni yuklab, bir tugma bilan Baza → Mijozlar ro‘yxatiga qo‘shing.
                </small>
                <button
                  type="button"
                  className="p w-full"
                  disabled={busy}
                  onClick={() => void loadContacts()}
                >
                  {busy ? 'Yuklanmoqda...' : contactsLoaded ? 'Yangilash' : 'Kontaktlarni yuklash'}
                </button>
              </div>
              {contactsLoaded && (
                <>
                  <input
                    placeholder="Kontakt qidirish..."
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                  />
                  {filteredContacts.length === 0 ? (
                    <div className="empty">Kontakt topilmadi</div>
                  ) : (
                    filteredContacts.map((c) => (
                      <div key={c.resourceName} className="op">
                        <div className="who">
                          <b>{c.name}</b>
                          <small>{c.phone || c.email || 'Raqam yo‘q'}</small>
                        </div>
                        <button
                          type="button"
                          className="p"
                          style={{ flex: 'none', padding: '6px 10px', minHeight: 34, fontSize: 12 }}
                          disabled={busy}
                          onClick={() =>
                            setConfirmState({
                              title: 'Mijozlarga qo‘shilsinmi?',
                              desc: `${c.name}${c.phone ? ` (${c.phone})` : ''} Baza → Mijozlar ro‘yxatiga saqlanadi.`,
                              confirmLabel: 'Ha, qo‘shish',
                              run: () => importContactAsCustomer(c),
                            })
                          }
                        >
                          + Mijoz
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          )}

          {/* CHAT */}
          {tab === 'chat' && (
            <div className="space-y-2">
              {chatNotConfigured && (
                <div
                  className="card2"
                  style={{ border: '1.5px solid #f59e0b', background: 'rgba(245,158,11,0.1)' }}
                >
                  <b className="block mb-1">Google Chat API sozlanmagan</b>
                  <small className="block mb-2">
                    Google Chat uchun Business/Workspace hisobi va Cloud Console’da Chat ilovasi sozlangan bo‘lishi kerak.
                  </small>
                  <a
                    href={CHAT_CONSOLE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block px-3 py-2 rounded-xl border border-[var(--line)] text-[12px] font-semibold no-underline"
                  >
                    Cloud Console’da sozlash ↗
                  </a>
                </div>
              )}

              <div className="card2 space-y-2">
                <b className="block">Google Chat guruhlari</b>
                <button
                  type="button"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void loadChatSpaces()}
                >
                  {busy ? 'Yuklanmoqda...' : spacesLoaded ? 'Guruhlarni yangilash' : 'Guruhlarni yuklash'}
                </button>
                <div className="flex gap-2">
                  <input
                    placeholder="Yangi guruh nomi"
                    value={newSpaceName}
                    onChange={(e) => setNewSpaceName(e.target.value)}
                    style={{ marginBottom: 0 }}
                  />
                  <button
                    type="button"
                    className="p shrink-0"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        title: 'Google Chat guruhi yaratilsinmi?',
                        desc: `“${newSpaceName.trim() || workspaceName}” nomli yangi guruh ochiladi.`,
                        confirmLabel: 'Yaratish',
                        run: createChatSpace,
                      })
                    }
                  >
                    + Yaratish
                  </button>
                </div>
              </div>

              {spaces.length > 0 && (
                <div className="card2 space-y-2">
                  <label>
                    Guruhni tanlang
                    <select
                      value={selectedSpace}
                      onChange={(e) => setSelectedSpace(e.target.value)}
                    >
                      {spaces.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.displayName || s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Xabar matni
                    <input
                      placeholder="Jamoaga xabar yozing..."
                      value={chatMessage}
                      onChange={(e) => setChatMessage(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="p w-full"
                    disabled={busy || !chatMessage.trim() || !selectedSpace}
                    onClick={() =>
                      setConfirmState({
                        title: 'Xabar yuborilsinmi?',
                        desc: `“${chatMessage.trim()}” xabari tanlangan Google Chat guruhiga yuboriladi.`,
                        confirmLabel: 'Yuborish',
                        run: sendChatMessage,
                      })
                    }
                  >
                    Xabar yuborish
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MEET */}
          {tab === 'meet' && (
            <div className="space-y-2">
              <div className="card2 space-y-2">
                <b className="block">Google Meet video uchrashuv</b>
                <small>
                  Xodimlar yoki mijozlar bilan tezkor video uchrashuv havolasini yarating.
                </small>
                <button
                  type="button"
                  className="p w-full"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: 'Yangi Google Meet ochilsinmi?',
                      desc: 'Yangi video uchrashuv xonasi yaratilib, havolasi chiqariladi.',
                      confirmLabel: 'Ha, yaratish',
                      run: createMeetSpace,
                    })
                  }
                >
                  {busy ? 'Yaratilmoqda...' : '+ Yangi Meet yaratish'}
                </button>
              </div>
              {meets.length === 0 ? (
                <div className="empty">Hozircha uchrashuv yaratilmagan</div>
              ) : (
                meets.map((m) => (
                  <div key={m.name} className="card2 space-y-1.5">
                    <b className="block text-[13.5px]">Kod: {m.meetingCode || '—'}</b>
                    <small className="block break-all">{m.meetingUri || m.name}</small>
                    {m.meetingUri && (
                      <div className="two">
                        <button
                          type="button"
                          onClick={() => copyText(m.meetingUri!, 'Meet havolasi nusxalandi')}
                        >
                          Nusxalash
                        </button>
                        <a
                          href={m.meetingUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center rounded-xl border border-[var(--line)] text-[13px] font-semibold no-underline"
                        >
                          Qo‘shilish ↗
                        </a>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          <button
            type="button"
            className="w-full mt-3"
            onClick={() => {
              clearWorkspaceAccessToken();
              setTokenReady(false);
              onNotify('Google Workspace sessiyasi uzildi');
            }}
          >
            Google ulanishini uzish
          </button>
        </>
      )}
    </div>
  );
}
