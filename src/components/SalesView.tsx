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
  const [mode, setMode] = useState<'r' | 'q'>('r'); // r = Chakana, q = Tezkor sotuv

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
  const [delKey, setDelKey] = useState('');
  const [restoreStockOnDel, setRestoreStockOnDel] = useState(true);
  const [editingSale, setEditingSale] = useState<{
    docId: string;
    idx: number;
    who: string;
    phone: string;
    debt: string;
    m: string;
    items: SaleItem[];
    no?: string;
    d: string;
  } | null>(null);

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
    const price = matchedProd.s || matchedProd.c || 0;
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
    const price = p.s || p.c || 0;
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

      // Always save ref so deleting from Sotuv tarixi can clean up linked kassa entry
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
            ? `Marja: ${nf(fullMargin)} (tushum ${nf(paidNum)}/${nf(grandTotal)}) · ${selectedCust?.n || (mode === 'q' ? 'Tezkor sotuv' : 'Mijozsiz')} · ${saleSummary}`
            : `Sotuv (tushum ${nf(paidNum)}/${nf(grandTotal)}) · ${selectedCust?.n || (mode === 'q' ? 'Tezkor sotuv' : 'Mijozsiz')} · ${saleSummary}`,
        d: dtStr,
        ref: `sotuv-${no}`,
      };
      await onSaveRecord(kDocId, { k: 'c', n: '', ph: '', ops: [...getOps(kDoc), kEntry] });

      // 4. Save sale record to sotuv-YYYY-MM
      const hDocId = `sotuv-${ymd().slice(0, 7)}`;
      const hDoc = records.find((r) => r.id === hDocId);
      const saleOp: RawOp = {
        no,
        d: dtIso,
        cid: selectedCust?.id || '',
        who: selectedCust?.n || (mode === 'q' ? 'Tezkor sotuv' : 'Mijozsiz'),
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

  const handleQuickAddAndClose = async () => {
    let finalCart = [...cart];
    if (itemName.trim() && dec(itemQty) > 0 && dec(itemPrice) > 0) {
      finalCart = [
        ...finalCart,
        {
          n: itemName.trim(),
          q: dec(itemQty),
          price: dec(itemPrice),
          c: matchedProd?.c || 0,
          u: matchedProd?.u || 'dona',
        },
      ];
      setItemName('');
      setItemQty('1');
      setItemPrice('');
      setItemCost('');
    }
    if (finalCart.length === 0) {
      onNotify('Kamida bitta mahsulot nomi, soni va narxini kiriting');
      return;
    }
    setBusy(true);
    try {
      const dtIso = nowDT();
      const dtStr = stampRu();
      const total = r2(finalCart.reduce((s, x) => s + x.q * x.price, 0));
      const saleSummary = finalCart.map((x) => `${x.n} ${x.q}×${x.price}`).join(', ');
      const no = hashNo(dtIso + saleSummary);

      const hDocId = `sotuv-${ymd().slice(0, 7)}`;
      const hDoc = records.find((r) => r.id === hDocId);
      const saleOp: RawOp = {
        no,
        d: dtIso,
        cid: selectedCust?.id || '',
        who: selectedCust?.n || 'Tezkor sotuv',
        phone: selectedCust?.ph || '',
        c: saleSummary,
        items: finalCart,
        total,
        debt: 0,
        m: payMethod === 'Nasiya' ? 'Naqd' : payMethod,
        prev: selectedCust ? bal(selectedCust, 'UZS') : null,
        next: selectedCust ? bal(selectedCust, 'UZS') : null,
      };
      await onSaveRecord(hDocId, { k: 'h', n: '', ph: '', ops: [...getOps(hDoc), saleOp] });

      const kDocId = `kassa-${ymd().slice(0, 7)}`;
      const kDoc = records.find((r) => r.id === kDocId);
      await onSaveRecord(kDocId, {
        k: 'c',
        n: '',
        ph: '',
        ops: [
          ...getOps(kDoc),
          {
            a: total,
            u: 'UZS',
            g: 'Savdo',
            m: payMethod === 'Nasiya' ? 'Naqd' : payMethod,
            c: `Tezkor sotuv · ${selectedCust?.n || 'Bozor'} · ${saleSummary}`,
            d: dtStr,
            ref: `sotuv-${no}`,
          },
        ],
      });

      setCart([]);
      setDiscount('');
      setPaidAmt('');
      onNotify('Tezkor sotuv saqlandi — nakladnoy tayyor!');
      onOpenInvoice(nkFromSale(saleOp));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHistorySale = async (s: ReturnType<typeof allSales>[number]) => {
    setBusy(true);
    try {
      const hDoc = records.find((r) => r.id === s.docId);
      const nextOps = getOps(hDoc).filter((_, i) => i !== s.idx);
      await onSaveRecord(s.docId, { k: 'h', n: '', ph: '', ops: nextOps });

      if (restoreStockOnDel && (s.items || []).length > 0) {
        const pDoc = getProdDoc(records);
        const pOps = getOps(pDoc).map((o) => ({ ...o }));
        let stockChanged = false;
        s.items.forEach((it) => {
          const pi = pOps.findIndex((o) => String(o.n || '').toLowerCase() === it.n.toLowerCase());
          if (pi >= 0) {
            pOps[pi].q = r2(Number(pOps[pi].q ?? 0) + Number(it.q));
            stockChanged = true;
          }
        });
        if (stockChanged) {
          await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops: pOps });
        }
      }

      if (s.no) {
        const refTag = `sotuv-${s.no}`;
        const kDoc = records.find(
          (r) => (r.k === 'c' || r.id.startsWith('kassa-')) && getOps(r).some((o) => o.ref === refTag),
        );
        if (kDoc) {
          await onSaveRecord(kDoc.id, {
            k: 'c',
            n: '',
            ph: '',
            ops: getOps(kDoc).filter((o) => o.ref !== refTag),
          });
        }
      }
      setDelKey('');
      onNotify('Sotuv cheki o‘chirildi');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditedSale = async () => {
    if (!editingSale) return;
    if (editingSale.items.length === 0) {
      onNotify('Kamida bitta tovar qolishi kerak');
      return;
    }
    setBusy(true);
    try {
      const hDoc = records.find((r) => r.id === editingSale.docId);
      const ops = [...getOps(hDoc)];
      const orig = ops[editingSale.idx];
      if (!orig) return;
      const cleanItems = editingSale.items.filter((it) => it.n.trim() && it.q > 0);
      const newTotal = r2(cleanItems.reduce((s, it) => s + it.q * it.price, 0));
      const newCost = r2(cleanItems.reduce((s, it) => s + it.q * (it.c || 0), 0));
      const newDebt = Math.max(0, Math.min(newTotal, dec(editingSale.debt)));
      const newMargin = newCost > 0 ? r2(newTotal - newCost) : 0;

      ops[editingSale.idx] = {
        ...orig,
        who: editingSale.who.trim() || 'Mijozsiz',
        phone: editingSale.phone.trim(),
        m: editingSale.m || 'Naqd',
        items: cleanItems,
        total: newTotal,
        debt: newDebt,
        c: `${cleanItems.length} ta yuk`,
      };
      await onSaveRecord(editingSale.docId, { k: 'h', n: '', ph: '', ops });

      // Update linked kassa entry margin/amount if found
      if (editingSale.no) {
        const refTag = `sotuv-${editingSale.no}`;
        const kDoc = records.find(
          (r) => (r.k === 'c' || r.id.startsWith('kassa-')) && getOps(r).some((o) => o.ref === refTag),
        );
        if (kDoc) {
          const nextKOps = getOps(kDoc).map((o) =>
            o.ref === refTag
              ? {
                  ...o,
                  a: newCost > 0 ? newMargin : r2(newTotal - newDebt),
                  m: editingSale.m || o.m || 'Naqd',
                  c: `Sotuv #${editingSale.no} (${editingSale.who.trim() || 'Mijozsiz'})`,
                }
              : o,
          );
          await onSaveRecord(kDoc.id, { k: 'c', n: '', ph: '', ops: nextKOps });
        }
      }
      setEditingSale(null);
      onNotify('Chek yangilandi');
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
            const price = p.s || p.c || 0;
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
          className={mode === 'q' ? 'p' : ''}
          onClick={() => setMode('q')}
        >
          ⚡ Tezkor sotuv
        </button>
      </div>

      {/* Add item box */}
      {mode === 'q' ? (
        <div className="card2 addbox" style={{ border: '1.5px solid var(--main)', padding: '11px' }}>
          <b className="block text-[13.5px] v mb-2">⚡ Tezkor sotuv (bozor uchun)</b>

          {/* Compact single row: Tovar nomi | Soni | Qiymati */}
          <div
            className="grid gap-1.5 mb-1.5"
            style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,0.62fr) minmax(0,1fr)' }}
          >
            <input
              placeholder="Tovar nomi"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              style={{ minWidth: 0, minHeight: 38, marginBottom: 0, fontSize: 12.5, padding: '6px 8px' }}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Soni"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              style={{ minWidth: 0, minHeight: 38, marginBottom: 0, fontSize: 12.5, padding: '6px 8px' }}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Qiymati"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              style={{ minWidth: 0, minHeight: 38, marginBottom: 0, fontSize: 12.5, padding: '6px 8px' }}
            />
          </div>

          <div
            className="kv py-1 px-2.5 rounded-lg mb-2 text-[12px]"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
          >
            <small className="font-semibold">Qator summasi:</small>
            <b className="g text-[14px]">
              {fmt(r2(Math.max(0, dec(itemQty)) * Math.max(0, dec(itemPrice))))}
            </b>
          </div>

          <div className="two" style={{ gap: 8 }}>
            <button
              type="button"
              style={{ minHeight: 40, fontSize: 13, fontWeight: 700 }}
              onClick={handleAddLine}
            >
              {editingIdx !== null ? '✓ Yangilash' : '+ Qo‘shish'}
            </button>
            <button
              type="button"
              className="p"
              style={{ minHeight: 40, fontSize: 13, fontWeight: 700 }}
              disabled={busy}
              onClick={() => void handleQuickAddAndClose()}
            >
              Saqlash
            </button>
          </div>
        </div>
      ) : (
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
                      {p.q} {p.u} · {fmt(p.s)}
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
      )}

      <h3>Qo‘shilgan yuklar ({cart.length})</h3>
      {cart.length === 0 ? (
        <div className="empty">Hozircha yuk qo‘shilmagan</div>
      ) : (
        <div
          className="rounded-2xl overflow-hidden mb-2.5"
          style={{ background: 'var(--card)', border: '1.5px solid var(--line)' }}
        >
          {cart.map((item, idx) => (
            <div
              key={`${item.n}-${idx}`}
              className="flex items-center gap-2 px-2.5 py-2"
              style={{ borderBottom: idx < cart.length - 1 ? '1px solid var(--line)' : 'none' }}
            >
              <span
                className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold"
                style={{ background: 'rgba(106,53,232,0.12)', color: 'var(--main)' }}
              >
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[13px] truncate">{item.n}</b>
                <small className="block text-[11px] text-[var(--mute)]">
                  {item.q} {item.u || 'dona'} × {nf(item.price)}
                  {item.c && item.c > 0 ? (
                    <>
                      {' '}· Bitish: {nf(item.c)} ·{' '}
                      <span className={item.price - item.c >= 0 ? 'g font-semibold' : 'd font-semibold'}>
                        Foyda: {nf(r2((item.price - item.c) * item.q))}
                      </span>
                    </>
                  ) : null}
                </small>
              </div>
              <b className="text-[13px] shrink-0">{fmt(item.q * item.price)}</b>
              <button
                type="button"
                style={{ minHeight: 28, height: 28, padding: '0 7px', fontSize: 12 }}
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
                style={{ minHeight: 28, height: 28, padding: '0 7px', fontSize: 12 }}
                onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                aria-label="O‘chirish"
              >
                🗑
              </button>
            </div>
          ))}
          <div
            className="flex items-center justify-between px-3 py-2"
            style={{ background: 'rgba(16,185,129,0.09)', borderTop: '1.5px solid #10b981' }}
          >
            <b className="text-[13px]">Umumiy ({cart.length} ta)</b>
            <b className="g text-[16px]">{fmt(subtotal)}</b>
          </div>
        </div>
      )}

      {cart.length > 0 && (
        mode === 'q' ? (
          <button
            type="button"
            className="big green w-full mb-2"
            disabled={busy}
            onClick={() => void handleQuickAddAndClose()}
          >
            🧾 Yakunlash va Nakladnoy
          </button>
        ) : (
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
        )
      )}

      {mode !== 'q' && (
        <>
          <h3>Ombordagi yuklar ({prods.length})</h3>
          {prods.length === 0 ? (
            <div className="empty">Omborda yuklar yo‘q</div>
          ) : (
            <div className="sstock mb-3">
              {prods.map((p, idx) => {
                const price = p.s || p.c || 0;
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
        </>
      )}

      <h3 className="mt-4">Sotuv tarixi ({recentSales.length})</h3>
      {editingSale && (
        <div className="card2 mb-2.5" style={{ border: '2px solid var(--main)' }}>
          <div className="top" style={{ marginTop: 0 }}>
            <b className="text-[14px] v">Chekni tahrirlash {editingSale.no ? `#${editingSale.no}` : ''}</b>
            <button type="button" onClick={() => setEditingSale(null)}>✕</button>
          </div>
          <div className="two">
            <label>
              Mijoz
              <input
                value={editingSale.who}
                onChange={(e) => setEditingSale({ ...editingSale, who: e.target.value })}
              />
            </label>
            <label>
              Telefon
              <input
                value={editingSale.phone}
                onChange={(e) => setEditingSale({ ...editingSale, phone: e.target.value })}
              />
            </label>
          </div>
          <div className="two">
            <label>
              To‘lov usuli
              <select
                value={editingSale.m}
                onChange={(e) => setEditingSale({ ...editingSale, m: e.target.value })}
              >
                {PAY_METHODS.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </select>
            </label>
            <label>
              Qarz (nasiya)
              <input
                type="text"
                inputMode="decimal"
                value={editingSale.debt}
                onChange={(e) => setEditingSale({ ...editingSale, debt: e.target.value })}
              />
            </label>
          </div>
          <div className="space-y-1.5 my-2">
            {editingSale.items.map((it, idx) => (
              <div
                key={idx}
                className="rounded-xl p-2"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
              >
                <div className="flex gap-1.5 mb-1">
                  <input
                    value={it.n}
                    placeholder="Nomi"
                    onChange={(e) => {
                      const next = [...editingSale.items];
                      next[idx] = { ...it, n: e.target.value };
                      setEditingSale({ ...editingSale, items: next });
                    }}
                    style={{ minHeight: 34, marginBottom: 0, fontSize: 12.5 }}
                  />
                  <button
                    type="button"
                    className="trash"
                    style={{ minHeight: 34, padding: '0 8px' }}
                    onClick={() =>
                      setEditingSale({
                        ...editingSale,
                        items: editingSale.items.filter((_, k) => k !== idx),
                      })
                    }
                  >
                    🗑
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Soni"
                    value={String(it.q)}
                    onChange={(e) => {
                      const next = [...editingSale.items];
                      next[idx] = { ...it, q: dec(e.target.value) };
                      setEditingSale({ ...editingSale, items: next });
                    }}
                    style={{ minHeight: 32, marginBottom: 0, fontSize: 12 }}
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Narxi"
                    value={String(it.price)}
                    onChange={(e) => {
                      const next = [...editingSale.items];
                      next[idx] = { ...it, price: dec(e.target.value) };
                      setEditingSale({ ...editingSale, items: next });
                    }}
                    style={{ minHeight: 32, marginBottom: 0, fontSize: 12 }}
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Tan narx"
                    value={String(it.c || '')}
                    onChange={(e) => {
                      const next = [...editingSale.items];
                      next[idx] = { ...it, c: dec(e.target.value) };
                      setEditingSale({ ...editingSale, items: next });
                    }}
                    style={{ minHeight: 32, marginBottom: 0, fontSize: 12 }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="kv mb-2">
            <small>Yangi jami summa:</small>
            <b className="g">
              {fmt(r2(editingSale.items.reduce((s, it) => s + it.q * it.price, 0)))}
            </b>
          </div>
          <div className="two">
            <button type="button" onClick={() => setEditingSale(null)}>Bekor</button>
            <button type="button" className="p" disabled={busy} onClick={() => void handleSaveEditedSale()}>
              Saqlash
            </button>
          </div>
        </div>
      )}
      {recentSales.length === 0 ? (
        <div className="empty">Hozircha sotuvlar yo‘q</div>
      ) : (
        <div className="mb-3 space-y-1.5">
          {recentSales.map((s) => {
            const rowKey = `${s.docId}-${s.idx}-${s.no || s.d}`;
            const saleTotal = Number(s.total ?? 0);
            const saleDebt = Number(s.debt ?? 0);
            const saleCost = (s.items || []).reduce((acc, it) => acc + it.q * (it.c || 0), 0);
            const saleMargin = saleCost > 0 ? r2(saleTotal - saleCost) : null;
            const isConfirming = delKey === rowKey;
            return (
              <div key={rowKey} className="space-y-1">
                <div className="line">
                  <button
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
                  <button
                    type="button"
                    style={{ minHeight: 40, padding: '0 9px', fontSize: 13 }}
                    aria-label="Chekni tahrirlash"
                    disabled={busy}
                    onClick={() =>
                      setEditingSale({
                        docId: s.docId,
                        idx: s.idx,
                        who: s.who || 'Mijozsiz',
                        phone: s.phone || '',
                        debt: String(s.debt ?? 0),
                        m: s.m || 'Naqd',
                        items: (s.items || []).map((x) => ({ ...x })),
                        no: s.no !== undefined ? String(s.no) : undefined,
                        d: s.d || '',
                      })
                    }
                  >
                    ✏️
                  </button>
                  <button
                    type="button"
                    className="trash"
                    style={{ minHeight: 40, padding: '0 10px' }}
                    aria-label="Chekni o‘chirish"
                    disabled={busy}
                    onClick={() => {
                      if (!isConfirming) {
                        setRestoreStockOnDel(true);
                        setDelKey(rowKey);
                      } else {
                        void handleDeleteHistorySale(s);
                      }
                    }}
                  >
                    {isConfirming ? 'Ha?' : '🗑'}
                  </button>
                </div>
                {isConfirming && (
                  <div
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-[12px]"
                    style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.4)' }}
                  >
                    <label className="flex items-center gap-1.5 cursor-pointer" style={{ flexDirection: 'row', margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={restoreStockOnDel}
                        onChange={(e) => setRestoreStockOnDel(e.target.checked)}
                        style={{ width: 16, height: 16, minHeight: 16, margin: 0 }}
                      />
                      <span>Omborga qaytarish</span>
                    </label>
                    <div className="flex gap-1.5">
                      <button type="button" style={{ minHeight: 28, padding: '2px 8px', fontSize: 11.5 }} onClick={() => setDelKey('')}>
                        Bekor
                      </button>
                      <button
                        type="button"
                        className="d"
                        style={{ minHeight: 28, padding: '2px 10px', fontSize: 11.5 }}
                        disabled={busy}
                        onClick={() => void handleDeleteHistorySale(s)}
                      >
                        O‘chirish
                      </button>
                    </div>
                  </div>
                )}
              </div>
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
