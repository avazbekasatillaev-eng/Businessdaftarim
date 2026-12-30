import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PAY_METHODS,
  allSales,
  avatarHue,
  bal,
  codeOfProd,
  dec,
  dmy,
  fmt,
  getOps,
  getPeopleByKind,
  getProdDoc,
  getProds,
  hashNo,
  nf,
  nkFromSale,
  nowDT,
  r2,
  sh,
  stampRu,
  ymd,
  type InvoiceData,
  type RawOp,
  type SaleItem,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';

export interface PrefillSale {
  customerName?: string;
  customerPhone?: string;
  items: SaleItem[];
  orderId?: string;
  orderDocId?: string;
}

interface SalesViewProps {
  records: DaftarRecord[];
  prefill?: PrefillSale | null;
  onClearPrefill?: () => void;
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onOpenInvoice: (inv: InvoiceData) => void;
  onOpenReport: (key: 'sales') => void;
  onOpenAddCustomer: () => void;
  onNotify: (msg: string) => void;
}

export function SalesView({
  records,
  prefill,
  onClearPrefill,
  onSaveRecord,
  onOpenInvoice,
  onOpenReport,
  onOpenAddCustomer,
  onNotify,
}: SalesViewProps) {
  const [pickingCustomer, setPickingCustomer] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [custId, setCustId] = useState('');
  const [mode, setMode] = useState<'r' | 'w'>('r'); // r = Chakana, w = Ulgurji

  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCost, setItemCost] = useState('');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);

  const [discount, setDiscount] = useState('');
  const [payMethod, setPayMethod] = useState<'Nasiya' | string>('Naqd');
  const [paidAmt, setPaidAmt] = useState('');
  const [busy, setBusy] = useState(false);

  // Barcode / QR scanner state (moved from Kassa)
  const [scanning, setScanning] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [scanErr, setScanErr] = useState('');
  const [camActive, setCamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const customers = useMemo(() => getPeopleByKind(records, 'm'), [records]);
  const prods = useMemo(() => getProds(records), [records]);
  const recentSales = useMemo(() => allSales(records).slice(0, 25), [records]);
  const selectedCust = customers.find((c) => c.id === custId);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  };

  useEffect(() => {
    if (!scanning) stopCamera();
    return () => stopCamera();
  }, [scanning]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.customerName) {
      const found = customers.find(
        (c) =>
          (c.n || '').toLowerCase() === prefill.customerName?.toLowerCase() ||
          (prefill.customerPhone && c.ph === prefill.customerPhone),
      );
      if (found) setCustId(found.id);
    }
    if (prefill.items.length) setCart(prefill.items);
    onClearPrefill?.();
  }, [prefill, customers, onClearPrefill]);

  const matchedProd = useMemo(
    () => prods.find((p) => p.n.toLowerCase() === itemName.trim().toLowerCase()),
    [prods, itemName],
  );

  useEffect(() => {
    if (!matchedProd || editingIdx !== null) return;
    const price = mode === 'w' && matchedProd.w ? matchedProd.w : matchedProd.s || matchedProd.c || 0;
    setItemPrice(price ? String(price) : '');
    setItemCost(matchedProd.c ? String(matchedProd.c) : '');
  }, [matchedProd, mode, editingIdx]);

  const suggestions = useMemo(() => {
    const q = itemName.trim().toLowerCase();
    if (!q || matchedProd) return [];
    return prods.filter((p) => p.n.toLowerCase().includes(q)).slice(0, 6);
  }, [prods, itemName, matchedProd]);

  const subtotal = useMemo(() => r2(cart.reduce((s, x) => s + x.q * x.price, 0)), [cart]);
  const discNum = Math.max(0, Number(String(discount).replace(/\s/g, '').replace(',', '.')) || 0);
  const grandTotal = Math.max(0, r2(subtotal - discNum));
  const paidNum =
    payMethod === 'Nasiya'
      ? 0
      : paidAmt === ''
        ? grandTotal
        : Math.max(0, Math.min(grandTotal, Number(String(paidAmt).replace(/\s/g, '').replace(',', '.')) || 0));
  const debtNum = r2(Math.max(0, grandTotal - paidNum));

  const pickProduct = (idx: number, autoAdd = false) => {
    const p = prods[idx];
    if (!p) return;
    const price = mode === 'w' && p.w ? p.w : p.s || p.c || 0;
    if (autoAdd) {
      const existIdx = cart.findIndex((x) => x.n.toLowerCase() === p.n.toLowerCase());
      if (existIdx >= 0) {
        const next = [...cart];
        next[existIdx] = { ...next[existIdx], q: r2(next[existIdx].q + 1) };
        setCart(next);
      } else {
        setCart([...cart, { n: p.n, q: 1, price, c: p.c || 0, u: p.u }]);
      }
      onNotify(`${p.n} qo‘shildi`);
      return;
    }
    setItemName(p.n);
    setItemQty('1');
    setItemPrice(String(price));
    setItemCost(String(p.c || 0));
    setEditingIdx(null);
  };

  const addScannedCode = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setScanErr('');
    const idx = prods.findIndex((p, i) => {
      const pCode = codeOfProd(p, i).toLowerCase();
      return (
        pCode === code.toLowerCase() ||
        (p.code || '').toLowerCase() === code.toLowerCase() ||
        p.n.toLowerCase() === code.toLowerCase()
      );
    });
    if (idx >= 0) {
      pickProduct(idx, true);
      setScanInput('');
      stopCamera();
      setScanning(false);
    } else {
      setScanErr(`"${code}" kodi bo‘yicha tovar topilmadi. Uni "Yuk nomi"ga yozib qo‘shishingiz mumkin.`);
    }
  };

  const startCameraScan = async () => {
    setScanErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCamActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const Detector = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;
      if (!Detector) {
        setScanErr('Brauzerda avtomatik kamera skaneri yo‘q — kodni qo‘lda yoki USB skaner bilan kiriting.');
        return;
      }
      const detector = new Detector({
        formats: ['code_128', 'ean_13', 'ean_8', 'upc_a', 'qr_code', 'code_39'],
      });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            setScanInput(codes[0].rawValue);
            addScannedCode(codes[0].rawValue);
            return;
          }
        } catch {
          // ignore single frame error
        }
        if (streamRef.current) setTimeout(() => void tick(), 260);
      };
      setTimeout(() => void tick(), 400);
    } catch {
      setScanErr('Kameraga ruxsat berilmadi. Kodni qo‘lda kiriting.');
      setCamActive(false);
    }
  };

  const handleAddLine = () => {
    const n = itemName.trim();
    const q = dec(itemQty);
    const price = dec(itemPrice);
    if (!n || q <= 0 || price <= 0) {
      onNotify('Yuk nomi, soni va sotilish narxini kiriting');
      return;
    }
    const typedCost = dec(itemCost);
    const cost = typedCost > 0 ? typedCost : matchedProd?.c || 0;
    const entry: SaleItem = { n, q, price, c: cost, u: matchedProd?.u || 'dona' };
    if (editingIdx !== null) {
      const next = [...cart];
      next[editingIdx] = entry;
      setCart(next);
      setEditingIdx(null);
    } else {
      setCart([...cart, entry]);
    }
    setItemName('');
    setItemQty('1');
    setItemPrice('');
    setItemCost('');
  };

  const handleCheckout = async () => {
    if (!cart.length) {
      onNotify('Avval yuk qo‘shing');
      return;
    }
    if (debtNum > 0 && !selectedCust) {
      onNotify('Qarzga sotish uchun mijozni tanlang');
      setPickingCustomer(true);
      return;
    }
    setBusy(true);
    try {
      const dtIso = nowDT();
      const dtStr = stampRu();
      const saleSummary = cart.map((x) => `${x.n} ${x.q}×${x.price}`).join(', ');
      const no = hashNo(dtIso + saleSummary);

      // 1. Deduct stock from mahsulot
      const pDoc = getProdDoc(records);
      const pOps = getOps(pDoc).map((o) => ({ ...o }));
      let changedStock = false;
      cart.forEach((item) => {
        const idx = pOps.findIndex((o) => String(o.n || '').toLowerCase() === item.n.toLowerCase());
        if (idx >= 0) {
          pOps[idx].q = r2(Math.max(0, Number(pOps[idx].q ?? 0) - item.q));
          changedStock = true;
        }
      });
      if (changedStock) {
        await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops: pOps });
      }

      // 2. Customer debt sync
      let prevBal: number | null = null;
      let nextBal: number | null = null;
      if (selectedCust) {
        prevBal = bal(selectedCust, 'UZS');
        if (debtNum > 0) {
          const ops: RawOp[] = [
            ...getOps(selectedCust),
            {
              a: debtNum,
              u: 'UZS',
              c: `${saleSummary}${discNum ? ` (chegirma ${discNum})` : ''}`,
              m: payMethod === 'Nasiya' ? 'Nasiya' : payMethod,
              d: dtStr,
            },
          ];
          nextBal = r2(prevBal + debtNum);
          await onSaveRecord(selectedCust.id, { ...selectedCust, ops });
        } else {
          nextBal = prevBal;
        }
      }

      // 3. Always record sale margin in kassa so it is always visible in Kassa
      {
        const kDocId = `kassa-${ymd().slice(0, 7)}`;
        const kDoc = records.find((r) => r.id === kDocId);
        const totalCost = cart.reduce((s, x) => {
          const matched = prods.find((p) => p.n.toLowerCase() === x.n.toLowerCase());
          const uc = x.c && x.c > 0 ? x.c : matched?.c || 0;
          return s + x.q * uc;
        }, 0);
        const fullMargin = r2(grandTotal - totalCost);
        const kAmt = totalCost > 0 ? fullMargin : paidNum || grandTotal;
        const kEntry: RawOp = {
          a: kAmt,
          u: 'UZS',
          g: 'Savdo',
          m: payMethod === 'Nasiya' ? 'Nasiya' : payMethod,
          c:
            totalCost > 0
              ? `Marja: ${nf(fullMargin)} (tushum ${nf(paidNum)}/${nf(grandTotal)}) · ${selectedCust?.n || 'Mijozsiz'} · ${saleSummary}`
              : `Sotuv (tushum ${nf(paidNum)}/${nf(grandTotal)}) · ${selectedCust?.n || 'Mijozsiz'} · ${saleSummary}`,
          d: dtStr,
          ...(debtNum > 0 ? { ref: `sotuv-${no}` } : {}),
        };
        await onSaveRecord(kDocId, { k: 'c', n: '', ph: '', ops: [...getOps(kDoc), kEntry] });
      }

      // 4. Save sale record to sotuv-YYYY-MM
      const hDocId = `sotuv-${ymd().slice(0, 7)}`;
      const hDoc = records.find((r) => r.id === hDocId);
      const saleOp: RawOp = {
        no,
        d: dtIso,
        cid: selectedCust?.id || '',
        who: selectedCust?.n || 'Mijozsiz',
        phone: selectedCust?.ph || '',
        c: saleSummary,
        items: cart,
        total: grandTotal,
        debt: debtNum,
        m: payMethod,
        prev: prevBal,
        next: nextBal,
      };
      await onSaveRecord(hDocId, { k: 'h', n: '', ph: '', ops: [...getOps(hDoc), saleOp] });

      // Clear & show invoice
      setCart([]);
      setDiscount('');
      setPaidAmt('');
      onNotify('Sotuv yakunlandi!');
      onOpenInvoice(nkFromSale(saleOp));
    } finally {
      setBusy(false);
    }
  };

  if (pickingCustomer) {
    const q = custSearch.trim().toLowerCase();
    const list = customers.filter((c) => `${c.n || ''} ${c.ph || ''}`.toLowerCase().includes(q));
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setPickingCustomer(false)}>← Orqaga</button>
          <h1>Mijozni tanlang</h1>
          <span className="w-[38px]" />
        </div>
        <button
          type="button"
          className="op mb-2"
          onClick={() => {
            setCustId('');
            setPickingCustomer(false);
          }}
        >
          <b>Mijozsiz sotish</b>
          <small>Naqd / Karta</small>
        </button>
        <button
          type="button"
          className="p w-full mb-2"
          onClick={() => {
            setPickingCustomer(false);
            onOpenAddCustomer();
          }}
        >
          + Yangi mijoz qo‘shish
        </button>
        <input
          placeholder="Ism yoki telefon..."
          value={custSearch}
          onChange={(e) => setCustSearch(e.target.value)}
        />
        {list.length === 0 ? (
          <div className="empty">Mijoz topilmadi</div>
        ) : (
          list.map((c) => {
            const b = bal(c, 'UZS');
            return (
              <button
                key={c.id}
                type="button"
                className="item"
                onClick={() => {
                  setCustId(c.id);
                  setPickingCustomer(false);
                }}
              >
                <i style={{ background: `hsl(${avatarHue(c.n || '')} 55% 42%)` }}>
                  {(c.n || '?')[0]?.toUpperCase()}
                </i>
                <span className="who">
                  <b>{c.n}</b>
                  <small>{c.ph || 'Telefon yo‘q'}</small>
                </span>
                <span className={`r ${b > 0 ? 'd' : 'g'}`}>{sh(b, 'UZS')}</span>
              </button>
            );
          })
        )}
      </div>
    );
  }

  if (scanning) {
    return (
      <div>
        <div className="top">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setScanning(false);
            }}
          >
            ← Orqaga
          </button>
          <h1>Shtrix-kod skaner</h1>
          <span className="w-[38px]" />
        </div>

        <div className="card2 addbox">
          <b className="block mb-1.5 text-[14px]">Tovar kodini o‘qiting</b>
          <small className="mb-2">
            Skanerlang yoki kodni kiriting — tovar darhol savatga qo‘shiladi.
          </small>

          {camActive ? (
            <div className="mb-2">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full rounded-xl bg-black"
                style={{ maxHeight: 220, objectFit: 'cover' }}
              />
              <button type="button" className="w-full mt-1.5 d" onClick={stopCamera}>
                Kamerani yopish
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="big blue w-full mb-2"
              style={{ minHeight: 46 }}
              onClick={() => void startCameraScan()}
            >
              📷 Kamerani yoqish
            </button>
          )}

          <div className="two">
            <input
              autoFocus
              placeholder="Shtrix-kod yoki nomi..."
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addScannedCode(scanInput);
              }}
              style={{ marginBottom: 0 }}
            />
            <button
              type="button"
              className="p"
              style={{ flex: 'none', padding: '0 16px' }}
              onClick={() => addScannedCode(scanInput)}
            >
              Qo‘shish
            </button>
          </div>

          {scanErr && <small className="d mt-2">{scanErr}</small>}
        </div>

        <h3>Ombordagi kodlar ({prods.length})</h3>
        <div className="sstock">
          {prods.map((p, idx) => {
            const c = codeOfProd(p, idx);
            const price = mode === 'w' && p.w ? p.w : p.s || p.c || 0;
            return (
              <button
                key={`${p.n}-${idx}`}
                type="button"
                className="srow-main"
                onClick={() => {
                  pickProduct(idx, true);
                  stopCamera();
                  setScanning(false);
                }}
              >
                <div className="min-w-0">
                  <b className="block truncate text-[13px]">{p.n}</b>
                  <small className="font-mono">Kod: {c} · {p.q} {p.u}</small>
                </div>
                <span className="srow-p">{fmt(price)}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1>Sotuv</h1>

      {/* 50/50 Split: Customer selector (left) & Barcode Scanner (right) */}
      <div className="grid grid-cols-2 gap-2 mb-1.5">
        <button
          type="button"
          className="custbox"
          style={{ margin: 0, padding: '10px 12px', textAlign: 'left' }}
          onClick={() => setPickingCustomer(true)}
        >
          <div className="min-w-0">
            <b className="block text-[13.5px] truncate">
              {selectedCust ? selectedCust.n : 'Mijozni tanlang'}
            </b>
            <small className="block truncate">
              {selectedCust
                ? sh(bal(selectedCust, 'UZS'), 'UZS')
                : 'Naqd yoki nasiya'}
            </small>
          </div>
          <span className="font-bold text-[#f59e0b] shrink-0">›</span>
        </button>

        <button
          type="button"
          className="hero herobtn"
          style={{
            margin: 0,
            padding: '10px 12px',
            background: 'linear-gradient(135deg, #0ea5e9, #4f46e5)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
          }}
          onClick={() => {
            setScanErr('');
            setScanning(true);
          }}
        >
          <span style={{ fontSize: 18, lineHeight: 1 }}>📷</span>
          <b style={{ fontSize: 14, margin: 0 }}>Skaner</b>
          <span style={{ fontSize: 10 }}>Shtrix-kod o‘qish</span>
        </button>
      </div>

      <button type="button" className="link" onClick={onOpenAddCustomer}>
        + Yangi mijoz qo‘shish
      </button>

      <div className="tabs">
        <button
          type="button"
          className={mode === 'r' ? 'p' : ''}
          onClick={() => setMode('r')}
        >
          Chakana
        </button>
        <button
          type="button"
          className={mode === 'w' ? 'p' : ''}
          onClick={() => setMode('w')}
        >
          Ulgurji
        </button>
      </div>

      {/* Add item box */}
      <div className="card2 addbox">
        <label>
          Yuk nomi
          <input
            placeholder="Yuk nomini yozing yoki pastdan tanlang"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
          />
        </label>
        {matchedProd && (
          <small className="g mb-1.5">
            Omborda: {matchedProd.q} {matchedProd.u} · Tan narx: {fmt(matchedProd.c)}
          </small>
        )}
        {suggestions.length > 0 && (
          <div className="mb-2 flex flex-col gap-1">
            {suggestions.map((p) => {
              const idx = prods.findIndex((x) => x.n === p.n);
              return (
                <button
                  key={p.n}
                  type="button"
                  className="op"
                  style={{ margin: 0, padding: '6px 10px' }}
                  onClick={() => pickProduct(idx, false)}
                >
                  <span>{p.n}</span>
                  <small>
                    {p.q} {p.u} · {fmt(mode === 'w' && p.w ? p.w : p.s)}
                  </small>
                </button>
              );
            })}
          </div>
        )}

        <label>
          Soni
          <input
            type="text"
            inputMode="decimal"
            placeholder="1"
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
          />
        </label>

        <div className="two">
          <label>
            Sotilish narxi
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
            />
          </label>
          <label>
            Bitish narxi (tannarx)
            <input
              type="text"
              inputMode="decimal"
              placeholder={matchedProd && matchedProd.c ? String(matchedProd.c) : 'Qo‘lda kiriting'}
              value={itemCost}
              onChange={(e) => setItemCost(e.target.value)}
            />
          </label>
        </div>

        {matchedProd && matchedProd.c > 0 && (
          <small className="g block mb-1">
            ✓ Bazadan avtomatik to‘ldirildi (tan narx: {fmt(matchedProd.c)})
          </small>
        )}

        {(() => {
          const q = dec(itemQty);
          const pr = dec(itemPrice);
          const cs = dec(itemCost) || (matchedProd?.c || 0);
          if (q > 0 && pr > 0 && cs > 0) {
            const unitProf = r2(pr - cs);
            const totalProf = r2(unitProf * q);
            return (
              <div className="kv py-1.5 px-2.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] mb-1.5 text-[12px]">
                <span className="text-[var(--mute)]">
                  1 dona foyda:{' '}
                  <b className={unitProf >= 0 ? 'g' : 'd'}>{fmt(unitProf)}</b>
                </span>
                <span>
                  Jami foyda:{' '}
                  <b className={totalProf >= 0 ? 'g' : 'd'}>{fmt(totalProf)}</b>
                </span>
              </div>
            );
          }
          return null;
        })()}

        <button type="button" className="big blue w-full mt-1" style={{ minHeight: 46 }} onClick={handleAddLine}>
          {editingIdx !== null ? '✓ O‘zgartirishni saqlash' : '+ Yukni qo‘shish'}
        </button>
      </div>

      <h3>Qo‘shilgan yuklar ({cart.length})</h3>
      {cart.length === 0 ? (
        <div className="empty">Hozircha yuk qo‘shilmagan</div>
      ) : (
        cart.map((item, idx) => (
          <div key={`${item.n}-${idx}`} className="sline">
            <i>{idx + 1}</i>
            <div className="who">
              <b>{item.n}</b>
              <span>
                {item.q} {item.u || 'dona'} × {fmt(item.price)}
                {item.c && item.c > 0 ? (
                  <>
                    {' '}
                    · <small className="inline">Bitish: {fmt(item.c)}</small>
                    {' '}
                    · <small className={`inline ${item.price - item.c >= 0 ? 'g' : 'd'}`}>
                      Foyda: {fmt(r2((item.price - item.c) * item.q))}
                    </small>
                  </>
                ) : null}
              </span>
              <strong>{fmt(item.q * item.price)}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setItemName(item.n);
                setItemQty(String(item.q));
                setItemPrice(String(item.price));
                setItemCost(String(item.c || 0));
                setEditingIdx(idx);
              }}
              aria-label="Tahrirlash"
            >
              ✏️
            </button>
            <button
              type="button"
              className="trash"
              style={{ height: 38 }}
              onClick={() => setCart(cart.filter((_, i) => i !== idx))}
              aria-label="O‘chirish"
            >
              🗑
            </button>
          </div>
        ))
      )}

      {cart.length > 0 && (
        <div className="card2">
          <div className="kv">
            <span>Yuklar summasi</span>
            <b>{fmt(subtotal)}</b>
          </div>
          <label>
            Chegirma
            <input
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </label>
          <label className="mb-1">To‘lov turi</label>
          <div className="chips wrap">
            {['Nasiya', ...PAY_METHODS].map((m) => (
              <button
                key={m}
                type="button"
                className={payMethod === m ? 'p' : ''}
                onClick={() => {
                  setPayMethod(m);
                  if (m === 'Nasiya') setPaidAmt('0');
                  else setPaidAmt('');
                }}
              >
                {m}
              </button>
            ))}
          </div>
          {payMethod !== 'Nasiya' && (
            <label>
              To‘langan summa
              <input
                type="number"
                inputMode="decimal"
                placeholder={String(grandTotal)}
                value={paidAmt}
                onChange={(e) => setPaidAmt(e.target.value)}
              />
            </label>
          )}
          <div className="kv" style={{ borderTop: '1px dashed var(--line)', marginTop: 4 }}>
            <span>Jami</span>
            <b className="v">{fmt(grandTotal)}</b>
          </div>
          <div className="kv">
            <span>To‘langan</span>
            <b className="g">{fmt(paidNum)}</b>
          </div>
          <div className="kv">
            <span>Qarzga qoladi</span>
            <b className={debtNum > 0 ? 'd' : 'g'}>{fmt(debtNum)}</b>
          </div>
          <button
            type="button"
            className="big green w-full mt-2"
            onClick={() => void handleCheckout()}
            disabled={busy}
          >
            ✅ Sotuvni yakunlash
          </button>
        </div>
      )}

      <h3>Ombordagi yuklar ({prods.length})</h3>
      {prods.length === 0 ? (
        <div className="empty">Omborda yuklar yo‘q</div>
      ) : (
        <div className="sstock mb-3">
          {prods.map((p, idx) => {
            const price = mode === 'w' && p.w ? p.w : p.s || p.c || 0;
            const inCart = cart.some((x) => x.n.toLowerCase() === p.n.toLowerCase());
            return (
              <div key={`${p.n}-${idx}`} className={`srow ${inCart ? 'sel' : ''}`}>
                <button type="button" className="srow-main" onClick={() => pickProduct(idx, false)}>
                  <div className="min-w-0">
                    <b className="block truncate text-[13.5px]">{p.n}</b>
                    <small>
                      Mavjud: {p.q} {p.u}
                    </small>
                  </div>
                  <span className="srow-p">{fmt(price)}</span>
                </button>
                <button type="button" className="srow-add p" onClick={() => pickProduct(idx, true)} aria-label="Qo‘shish">
                  +
                </button>
              </div>
            );
          })}
        </div>
      )}

      <h3 className="mt-4">Sotuv tarixi ({recentSales.length})</h3>
      {recentSales.length === 0 ? (
        <div className="empty">Hozircha sotuvlar yo‘q</div>
      ) : (
        <div className="mb-3 space-y-1.5">
          {recentSales.map((s) => {
            const saleTotal = Number(s.total ?? 0);
            const saleDebt = Number(s.debt ?? 0);
            const saleCost = (s.items || []).reduce((acc, it) => acc + it.q * (it.c || 0), 0);
            const saleMargin = saleCost > 0 ? r2(saleTotal - saleCost) : null;
            return (
              <button
                key={`${s.docId}-${s.idx}-${s.no || s.d}`}
                type="button"
                className="op w-full text-left"
                onClick={() => onOpenInvoice(nkFromSale(s))}
              >
                <span className="who min-w-0">
                  <b className="block truncate">
                    {s.who || 'Mijozsiz'}
                    {s.no ? ` · #${s.no}` : ''}
                  </b>
                  <small className="block truncate">
                    {dmy(s.d || '')} · {s.c || `${s.items.length} ta yuk`}
                  </small>
                  {saleMargin !== null && (
                    <small className={saleMargin >= 0 ? 'g' : 'd'}>
                      Marja: {fmt(saleMargin)}
                    </small>
                  )}
                </span>
                <span className="r shrink-0 text-right">
                  <b className="block">{fmt(saleTotal)}</b>
                  <small className={saleDebt > 0 ? 'd' : 'g'}>
                    {saleDebt > 0 ? `Qarz: ${nf(saleDebt)}` : s.m || 'Naqd'}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <button type="button" className="rpb" onClick={() => onOpenReport('sales')}>
        📄 Sotuv hisobotlari (PDF / Excel)
      </button>
    </div>
  );
}
