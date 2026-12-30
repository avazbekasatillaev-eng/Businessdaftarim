import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ORDER_STATUS,
  UNITS,
  akCalc,
  akTotal,
  allSales,
  codeOfProd,
  dec,
  dmy,
  fmt,
  formatWhen,
  getAkDoc,
  getAks,
  getLossDoc,
  getOps,
  getPeopleByKind,
  getProdDoc,
  getProds,
  nf,
  nkFromSale,
  nowDT,
  orderLate,
  orderSum,
  ordersList,
  r2,
  stampRu,
  uid,
  ymd,
  type AkLog,
  type InvoiceData,
  type ProdTab,
  type RawOp,
  type SaleItem,
} from '../lib/daftarEngine';
import type { DaftarRecord } from '../lib/types';
import type { PrefillSale } from './SalesView';

interface ProductsViewProps {
  records: DaftarRecord[];
  initialTab?: ProdTab;
  onSaveRecord: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onOpenInvoice: (inv: InvoiceData) => void;
  onOpenReport: (key: 'stock' | 'orders' | 'aks' | 'sales') => void;
  onOpenProfitTab: () => void;
  onConvertOrderToSale: (prefill: PrefillSale) => void;
  onNotify: (msg: string) => void;
}

export function ProductsView({
  records,
  initialTab,
  onSaveRecord,
  onOpenInvoice,
  onOpenReport,
  onOpenProfitTab,
  onConvertOrderToSale,
  onNotify,
}: ProductsViewProps) {
  const [tab, setTab] = useState<ProdTab>(initialTab || 'stock');
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'out'>('all');
  const [busy, setBusy] = useState(false);

  // Stock sub-views
  const [detailIdx, setDetailIdx] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [fName, setFName] = useState('');
  const [fQty, setFQty] = useState('');
  const [fUnit, setFUnit] = useState('dona');
  const [fCost, setFCost] = useState('');
  const [fPrice, setFPrice] = useState('');
  const [fWhol, setFWhol] = useState('');
  const [fCode, setFCode] = useState('');
  const [fSupId, setFSupId] = useState('');

  const [inIdx, setInIdx] = useState<number | null>(null);
  const [inQty, setInQty] = useState('');
  const [inCost, setInCost] = useState('');
  const [inSupId, setInSupId] = useState('');

  const [offIdx, setOffIdx] = useState<number | null>(null);
  const [offQty, setOffQty] = useState('');
  const [offReason, setOffReason] = useState('Brak / yaroqsiz');

  // Orders state
  const [ordStatus, setOrdStatus] = useState<number | 'all'>('all');
  const [ordSrc, setOrdSrc] = useState<'all' | 'm' | 'a'>('all');
  const [ordFormOpen, setOrdFormOpen] = useState(false);
  const [ordEdit, setOrdEdit] = useState<{ docId: string; id: string } | null>(null);
  const [ordDetail, setOrdDetail] = useState<{ docId: string; id: string } | null>(null);
  const [oName, setOName] = useState('');
  const [oPhone, setOPhone] = useState('');
  const [oCustomerId, setOCustomerId] = useState('');
  const [oSrc, setOSrc] = useState<'m' | 'a'>('m');
  const [oWhen, setOWhen] = useState(nowDT());
  const [oAddr, setOAddr] = useState('');
  const [oNote, setONote] = useState('');
  const [oSt, setOSt] = useState(0);
  const [oItems, setOItems] = useState<SaleItem[]>([]);
  const [oItemName, setOItemName] = useState('');
  const [oItemQty, setOItemQty] = useState('1');
  const [oItemPrice, setOItemPrice] = useState('');
  const [oItemCost, setOItemCost] = useState('');

  // History state
  const [histMonth, setHistMonth] = useState(ymd().slice(0, 7));
  const [editSale, setEditSale] = useState<{
    docId: string;
    idx: number;
    who: string;
    phone: string;
    debt: string;
    m: string;
    items: SaleItem[];
    origItems: SaleItem[];
    d: string;
    no?: number;
  } | null>(null);
  const [delSaleTarget, setDelSaleTarget] = useState<{
    docId: string;
    idx: number;
    who: string;
    total: number;
    items: SaleItem[];
    no?: number;
  } | null>(null);
  const [restoreStock, setRestoreStock] = useState(true);

  // Accessories state
  const [akSearch, setAkSearch] = useState('');
  const [akFormOpen, setAkFormOpen] = useState(false);
  const [akEditId, setAkEditId] = useState<string | null>(null);
  const [akName, setAkName] = useState('');
  const [akUnit, setAkUnit] = useState('dona');
  const [akInitQty, setAkInitQty] = useState('');
  const [akInitPrice, setAkInitPrice] = useState('');
  const [akPriceMode, setAkPriceMode] = useState<'unit' | 'total'>('unit');
  const [akOpTarget, setAkOpTarget] = useState<{ id: string; t: 'in' | 'out' } | null>(null);
  const [akOpQty, setAkOpQty] = useState('');
  const [akOpPrice, setAkOpPrice] = useState('');
  const [akOpMode, setAkOpMode] = useState<'unit' | 'total'>('unit');
  const [akOpNote, setAkOpNote] = useState('');
  const [akHistId, setAkHistId] = useState<string | null>(null);

  // Barcode / QR refs
  const barcodeRef = useRef<SVGSVGElement | null>(null);
  const qrRef = useRef<HTMLDivElement | null>(null);

  const prods = useMemo(() => getProds(records), [records]);
  const customers = useMemo(() => getPeopleByKind(records, 'm'), [records]);
  const suppliers = useMemo(() => getPeopleByKind(records, 't'), [records]);
  const orders = useMemo(() => ordersList(records), [records]);
  const aks = useMemo(() => getAks(records), [records]);
  const sales = useMemo(() => allSales(records), [records]);

  const calcOrderStats = (items: SaleItem[]) => {
    const total = r2(items.reduce((s, it) => s + Number(it.q || 0) * Number(it.price || 0), 0));
    let cost = 0;
    let hasCost = false;
    items.forEach((it) => {
      const matched = prods.find((p) => p.n.toLowerCase() === it.n.toLowerCase());
      const unitCost = it.c !== undefined && it.c > 0 ? Number(it.c) : Number(matched?.c || 0);
      if (unitCost > 0) hasCost = true;
      cost += Number(it.q || 0) * unitCost;
    });
    cost = r2(cost);
    const profit = r2(total - cost);
    const margin = total > 0 && hasCost ? Math.round((profit / total) * 100) : 0;
    return { total, cost, profit, margin, hasCost };
  };

  const stockStats = useMemo(() => {
    const costSum = Math.round(prods.reduce((s, p) => s + p.q * (p.c || 0), 0));
    const sellSum = Math.round(prods.reduce((s, p) => s + p.q * (p.s || 0), 0));
    return { costSum, sellSum, profit: sellSum - costSum };
  }, [prods]);

  const detailProd = detailIdx !== null ? prods[detailIdx] : null;
  const detailCode = detailProd && detailIdx !== null ? codeOfProd(detailProd, detailIdx) : '';

  useEffect(() => {
    if (!detailProd || !detailCode) return;
    try {
      if (barcodeRef.current && window.JsBarcode) {
        window.JsBarcode(barcodeRef.current, detailCode, {
          format: 'CODE128',
          width: 2,
          height: 54,
          displayValue: true,
          fontSize: 13,
          margin: 4,
        });
      }
      if (qrRef.current && window.QRCode) {
        qrRef.current.innerHTML = '';
        new window.QRCode(qrRef.current, {
          text: `${detailProd.n} | ${detailCode} | ${detailProd.s} UZS`,
          width: 112,
          height: 112,
        });
      }
    } catch {
      // ignore if CDN scripts haven't loaded
    }
  }, [detailProd, detailCode]);

  const downloadLabelPdf = () => {
    if (!detailProd) return;
    const JsPDF = window.jspdf?.jsPDF;
    if (!JsPDF) {
      onNotify('PDF kutubxonasi yuklanmagan');
      return;
    }
    const doc = new JsPDF({ unit: 'mm', format: [58, 40], orientation: 'landscape' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(detailProd.n.slice(0, 26), 29, 7, { align: 'center' });
    doc.setFontSize(12);
    doc.text(fmt(detailProd.s), 29, 13, { align: 'center' });
    const canvas = qrRef.current?.querySelector('canvas');
    if (canvas) {
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', 19, 15, 20, 20);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`Kod: ${detailCode}`, 29, 38, { align: 'center' });
    doc.save(`yorliq-${detailCode}.pdf`);
  };

  const openNewProd = () => {
    setEditIdx(null);
    setFName('');
    setFQty('');
    setFUnit('dona');
    setFCost('');
    setFPrice('');
    setFWhol('');
    setFCode('');
    setFSupId('');
    setFormOpen(true);
  };

  const openEditProd = (idx: number) => {
    const p = prods[idx];
    if (!p) return;
    setEditIdx(idx);
    setFName(p.n);
    setFQty(String(p.q));
    setFUnit(p.u || 'dona');
    setFCost(String(p.c || ''));
    setFPrice(String(p.s || ''));
    setFWhol(String(p.w || ''));
    setFCode(p.code || '');
    setFSupId('');
    setFormOpen(true);
  };

  const saveProd = async () => {
    const n = fName.trim();
    if (!n) {
      onNotify('Mahsulot nomini kiriting');
      return;
    }
    const q = Number(String(fQty).replace(',', '.')) || 0;
    const c = Number(String(fCost).replace(/\s/g, '').replace(',', '.')) || 0;
    const s = Number(String(fPrice).replace(/\s/g, '').replace(',', '.')) || 0;
    const w = Number(String(fWhol).replace(/\s/g, '').replace(',', '.')) || 0;

    setBusy(true);
    try {
      const pDoc = getProdDoc(records);
      const ops = [...getOps(pDoc)];
      const entry = { n, q, u: fUnit, c, s, ...(w > 0 ? { w } : {}), ...(fCode.trim() ? { code: fCode.trim() } : {}) } as unknown as RawOp;
      if (editIdx !== null) {
        ops[editIdx] = { ...ops[editIdx], ...entry };
      } else {
        ops.push(entry);
      }
      await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops });

      // Optional supplier debt link on new product
      if (editIdx === null && fSupId && q > 0 && c > 0) {
        const sup = suppliers.find((x) => x.id === fSupId);
        if (sup) {
          const sum = r2(q * c);
          await onSaveRecord(sup.id, {
            ...sup,
            ops: [...getOps(sup), { a: sum, u: 'UZS', c: `${n} ${q}×${c}`, m: 'Kirim', d: stampRu() }],
          });
        }
      }
      setFormOpen(false);
      onNotify(editIdx !== null ? 'Mahsulot yangilandi' : 'Mahsulot qo‘shildi');
    } finally {
      setBusy(false);
    }
  };

  const saveStockIn = async () => {
    if (inIdx === null) return;
    const p = prods[inIdx];
    const q = Number(String(inQty).replace(',', '.')) || 0;
    const c = Number(String(inCost).replace(/\s/g, '').replace(',', '.')) || p.c || 0;
    if (!p || q <= 0) {
      onNotify('Kirim sonini kiriting');
      return;
    }
    setBusy(true);
    try {
      const pDoc = getProdDoc(records);
      const ops = [...getOps(pDoc)];
      const nq = r2(p.q + q);
      const avgC = nq > 0 && c > 0 ? Math.round((p.q * (p.c || 0) + q * c) / nq) : p.c || c;
      ops[inIdx] = { ...ops[inIdx], q: nq, c: avgC } as unknown as RawOp;
      await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops });

      // Save to kirim-YYYY-MM log
      const kId = `kirim-${ymd().slice(0, 7)}`;
      const kDoc = records.find((r) => r.id === kId);
      const sup = suppliers.find((x) => x.id === inSupId);
      await onSaveRecord(kId, {
        k: 'i',
        n: '',
        ph: '',
        ops: [
          ...getOps(kDoc),
          { n: p.n, q, c, d: stampRu(), sup: sup?.n || '' },
        ],
      });

      if (sup && c > 0) {
        const sum = r2(q * c);
        await onSaveRecord(sup.id, {
          ...sup,
          ops: [...getOps(sup), { a: sum, u: 'UZS', c: `${p.n} ${q}×${c}`, m: 'Kirim', d: stampRu() }],
        });
      }
      setInIdx(null);
      setInQty('');
      setInCost('');
      setInSupId('');
      onNotify('Kirim qilindi');
    } finally {
      setBusy(false);
    }
  };

  const saveWriteOff = async () => {
    if (offIdx === null) return;
    const p = prods[offIdx];
    const q = Number(String(offQty).replace(',', '.')) || 0;
    if (!p || q <= 0 || q > p.q) {
      onNotify('To‘g‘ri son kiriting');
      return;
    }
    setBusy(true);
    try {
      const pDoc = getProdDoc(records);
      const ops = [...getOps(pDoc)];
      ops[offIdx] = { ...ops[offIdx], q: r2(p.q - q) };
      await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops });

      const lDoc = getLossDoc(records);
      await onSaveRecord('yoqotish', {
        k: 'y',
        n: '',
        ph: '',
        ops: [
          ...getOps(lDoc),
          {
            a: r2(q * (p.c || p.s || 0)),
            u: 'UZS',
            c: `${offReason}: ${p.n} ${q} ta`,
            d: ymd(),
            m: 'Ombor',
            goods: 1,
          },
        ],
      });
      setOffIdx(null);
      setOffQty('');
      onNotify('Hisobdan chiqarildi');
    } finally {
      setBusy(false);
    }
  };

  // Orders helpers
  const openNewOrder = () => {
    setOrdEdit(null);
    setOName('');
    setOPhone('');
    setOCustomerId('');
    setOSrc('m');
    setOWhen(nowDT());
    setOAddr('');
    setONote('');
    setOSt(0);
    setOItems([]);
    setOItemName('');
    setOItemQty('1');
    setOItemPrice('');
    setOItemCost('');
    setOrdFormOpen(true);
  };

  const addOrderItem = (baseList: SaleItem[] = oItems): SaleItem[] | null => {
    const nm = oItemName.trim();
    const q = dec(oItemQty);
    const price = dec(oItemPrice);
    const costVal = dec(oItemCost);
    if (!nm) {
      onNotify('Yuk nomini yozing yoki ombordan tanlang');
      return null;
    }
    if (q <= 0) {
      onNotify('Yuk sonini 0 dan katta kiriting');
      return null;
    }
    const matched = prods.find((p) => p.n.toLowerCase() === nm.toLowerCase());
    const nextItem: SaleItem = {
      n: nm,
      q,
      price: price > 0 ? price : Number(matched?.s || 0),
      ...(costVal > 0 ? { c: costVal } : matched?.c ? { c: matched.c } : {}),
      ...(matched?.u ? { u: matched.u } : {}),
    };
    const next = [...baseList, nextItem];
    setOItems(next);
    setOItemName('');
    setOItemQty('1');
    setOItemPrice('');
    setOItemCost('');
    return next;
  };

  const saveOrder = async () => {
    let finalItems = [...oItems];
    // Auto-include a pending typed item so the user doesn't lose it if they tap Saqlash directly
    if (oItemName.trim() && dec(oItemQty) > 0) {
      const appended = addOrderItem(finalItems);
      if (appended) finalItems = appended;
    }
    if (finalItems.length === 0) {
      onNotify('Kamida bitta yuk nomi va sonini kiriting');
      return;
    }
    setBusy(true);
    try {
      const docId = ordEdit?.docId || `buyurtma-${(oWhen || ymd()).slice(0, 7)}`;
      const doc = records.find((r) => r.id === docId);
      const ops = [...getOps(doc)];
      const entry: RawOp = {
        id: ordEdit?.id || uid(),
        name: oName.trim() || 'Buyurtma',
        phone: oPhone.trim(),
        ...(oCustomerId ? { cid: oCustomerId } : {}),
        src: oSrc,
        when: oWhen,
        addr: oAddr.trim(),
        note: oNote.trim(),
        st: oSt,
        items: finalItems,
        made: ordEdit ? undefined : stampRu(),
      };
      if (ordEdit) {
        const idx = ops.findIndex((x) => x.id === ordEdit.id);
        if (idx >= 0) ops[idx] = { ...ops[idx], ...entry };
      } else {
        ops.push(entry);
      }
      await onSaveRecord(docId, { k: 'o', n: '', ph: '', ops });
      setOrdFormOpen(false);
      onNotify('Buyurtma saqlandi');
    } finally {
      setBusy(false);
    }
  };

  const updateOrderStatus = async (docId: string, id: string, st: number) => {
    const doc = records.find((r) => r.id === docId);
    const ops = getOps(doc).map((o) => (o.id === id ? { ...o, st } : o));
    await onSaveRecord(docId, { k: 'o', n: '', ph: '', ops });
    onNotify(`Holat: ${ORDER_STATUS[st]}`);
  };

  // Accessories helpers
  const saveAkItem = async () => {
    if (!akName.trim()) {
      onNotify('Nomini kiriting');
      return;
    }
    const qRaw = dec(akInitQty);
    const pRaw = dec(akInitPrice);
    const unitPrice = akPriceMode === 'total' ? (qRaw > 0 ? r2(pRaw / qRaw) : 0) : pRaw;

    setBusy(true);
    try {
      const doc = getAkDoc(records);
      const ops = [...getOps(doc)];
      if (akEditId) {
        const idx = ops.findIndex((x) => x.id === akEditId);
        if (idx >= 0) {
          const curRow = ops[idx];
          const curLog: AkLog[] = Array.isArray(curRow.log) ? [...(curRow.log as AkLog[])] : [];
          if (qRaw > 0 || pRaw > 0) {
            const curCalc = akCalc({
              id: String(curRow.id || akEditId),
              n: String(curRow.n || ''),
              u: String(curRow.u || akUnit),
              log: curLog,
            });
            curLog.push({
              t: 'fix',
              q: qRaw > 0 ? qRaw : curCalc.q,
              p: unitPrice > 0 ? unitPrice : Math.round(curCalc.p),
              d: stampRu(),
              c: 'Narx / qoldiq yangilandi',
            });
          }
          ops[idx] = { ...curRow, n: akName.trim(), u: akUnit, log: curLog };
        }
      } else {
        const initLog: AkLog[] =
          qRaw > 0 || unitPrice > 0
            ? [
                {
                  t: 'in',
                  q: qRaw > 0 ? qRaw : 1,
                  p: Math.round(unitPrice),
                  d: stampRu(),
                  c: 'Boshlang‘ich qoldiq',
                },
              ]
            : [];
        ops.push({ id: uid(), n: akName.trim(), u: akUnit, log: initLog });
      }
      await onSaveRecord('aksessuar', { k: 'ak', n: '', ph: '', ops });
      setAkFormOpen(false);
      setAkEditId(null);
      setAkName('');
      setAkInitQty('');
      setAkInitPrice('');
      setAkPriceMode('unit');
      onNotify('Aksessuar saqlandi');
    } finally {
      setBusy(false);
    }
  };

  const saveAkOp = async () => {
    if (!akOpTarget) return;
    const q = dec(akOpQty);
    const pRaw = dec(akOpPrice);
    const p = akOpMode === 'total' ? (q > 0 ? Math.round(pRaw / q) : 0) : Math.round(pRaw);
    if (q <= 0) {
      onNotify('Sonini kiriting');
      return;
    }
    setBusy(true);
    try {
      const doc = getAkDoc(records);
      const ops = getOps(doc).map((o) => {
        if (o.id !== akOpTarget.id) return o;
        const log: AkLog[] = [
          ...(Array.isArray(o.log) ? (o.log as AkLog[]) : []),
          { t: akOpTarget.t, q, p: akOpTarget.t === 'in' ? p : undefined, d: stampRu(), c: akOpNote.trim() },
        ];
        return { ...o, log };
      });
      await onSaveRecord('aksessuar', { k: 'ak', n: '', ph: '', ops });
      setAkOpTarget(null);
      setAkOpQty('');
      setAkOpPrice('');
      setAkOpMode('unit');
      setAkOpNote('');
      onNotify(akOpTarget.t === 'in' ? 'Sotib olindi qo‘shildi' : 'Ishlatildi yozildi');
    } finally {
      setBusy(false);
    }
  };

  const deleteAkLog = async (akId: string, logIdx: number) => {
    const doc = getAkDoc(records);
    const ops = getOps(doc).map((o) => {
      if (o.id !== akId) return o;
      const log = (Array.isArray(o.log) ? (o.log as AkLog[]) : []).filter((_, i) => i !== logIdx);
      return { ...o, log };
    });
    await onSaveRecord('aksessuar', { k: 'ak', n: '', ph: '', ops });
    onNotify('Yozuv o‘chirildi');
  };

  // History receipt edit/delete handlers (#3)
  const handleSaveEditSale = async () => {
    if (!editSale) return;
    const validItems = editSale.items.filter((x) => x.n.trim() && Number(x.q) > 0);
    if (validItems.length === 0) {
      onNotify('Kamida bitta yuk qolishi kerak');
      return;
    }
    const newTotal = r2(validItems.reduce((s, x) => s + Number(x.q) * Number(x.price), 0));
    const newDebt = Math.max(0, Math.min(newTotal, Number(String(editSale.debt).replace(/\s/g, '').replace(',', '.')) || 0));
    const newSummary = validItems.map((x) => `${x.n} ${x.q}×${x.price}`).join(', ');
    setBusy(true);
    try {
      const hDoc = records.find((r) => r.id === editSale.docId);
      const ops = [...getOps(hDoc)];
      if (!ops[editSale.idx]) return;
      ops[editSale.idx] = {
        ...ops[editSale.idx],
        who: editSale.who.trim() || 'Mijozsiz',
        phone: editSale.phone.trim(),
        m: editSale.m || 'Naqd',
        items: validItems,
        c: newSummary,
        total: newTotal,
        debt: newDebt,
      };
      await onSaveRecord(editSale.docId, { k: 'h', n: '', ph: '', ops });

      // Adjust stock delta against original items
      const pDoc = getProdDoc(records);
      const pOps = getOps(pDoc).map((o) => ({ ...o }));
      let stockChanged = false;
      editSale.origItems.forEach((orig) => {
        const pi = pOps.findIndex((o) => String(o.n || '').toLowerCase() === orig.n.toLowerCase());
        if (pi >= 0) {
          pOps[pi].q = r2(Number(pOps[pi].q ?? 0) + Number(orig.q));
          stockChanged = true;
        }
      });
      validItems.forEach((cur) => {
        const pi = pOps.findIndex((o) => String(o.n || '').toLowerCase() === cur.n.toLowerCase());
        if (pi >= 0) {
          pOps[pi].q = r2(Math.max(0, Number(pOps[pi].q ?? 0) - Number(cur.q)));
          stockChanged = true;
        }
      });
      if (stockChanged) {
        await onSaveRecord('mahsulot', { k: 'p', n: '', ph: '', ops: pOps });
      }
      setEditSale(null);
      onNotify('Chek yangilandi');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteSale = async () => {
    if (!delSaleTarget) return;
    setBusy(true);
    try {
      const hDoc = records.find((r) => r.id === delSaleTarget.docId);
      const ops = getOps(hDoc).filter((_, i) => i !== delSaleTarget.idx);
      await onSaveRecord(delSaleTarget.docId, { k: 'h', n: '', ph: '', ops });

      if (restoreStock && delSaleTarget.items.length > 0) {
        const pDoc = getProdDoc(records);
        const pOps = getOps(pDoc).map((o) => ({ ...o }));
        let stockChanged = false;
        delSaleTarget.items.forEach((it) => {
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

      // Remove linked kassa entry if reference matches
      if (delSaleTarget.no) {
        const refTag = `sotuv-${delSaleTarget.no}`;
        const kDoc = records.find((r) => (r.k === 'c' || r.id.startsWith('kassa-')) && getOps(r).some((o) => o.ref === refTag));
        if (kDoc) {
          await onSaveRecord(kDoc.id, { k: 'c', n: '', ph: '', ops: getOps(kDoc).filter((o) => o.ref !== refTag) });
        }
      }
      setDelSaleTarget(null);
      setRestoreStock(true);
      onNotify(restoreStock ? 'Chek o‘chirildi va soni omborga qaytarildi' : 'Chek o‘chirildi');
    } finally {
      setBusy(false);
    }
  };

  // Sub-view: Product Form (New / Edit)
  if (formOpen) {
    const cNum = Number(fCost) || 0;
    const sNum = Number(fPrice) || 0;
    const unitProfit = sNum - cNum;
    const margin = sNum > 0 ? Math.round((unitProfit / sNum) * 100) : 0;
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setFormOpen(false)}>← Orqaga</button>
          <h1>{editIdx !== null ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot'}</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <label>
            Nomi
            <input value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Masalan, Futbolka" />
          </label>
          <div className="two">
            <label>
              Soni
              <input type="number" inputMode="decimal" value={fQty} onChange={(e) => setFQty(e.target.value)} />
            </label>
            <label>
              Birlik
              <select value={fUnit} onChange={(e) => setFUnit(e.target.value)}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="two">
            <label>
              Tan narxi (kelgan)
              <input type="number" inputMode="decimal" value={fCost} onChange={(e) => setFCost(e.target.value)} />
            </label>
            <label>
              Sotuv narxi (chakana)
              <input type="number" inputMode="decimal" value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
            </label>
          </div>
          <div className="two">
            <label>
              Ulgurji narxi
              <input type="number" inputMode="decimal" value={fWhol} onChange={(e) => setFWhol(e.target.value)} />
            </label>
            <label>
              Kod / Artikul
              <input value={fCode} onChange={(e) => setFCode(e.target.value)} placeholder="Avto" />
            </label>
          </div>
          {cNum > 0 && sNum > 0 && (
            <div className="card2" style={{ background: 'var(--bg)' }}>
              <div className="kv">
                <span>1 dona foydasi</span>
                <b className={unitProfit >= 0 ? 'g' : 'd'}>{fmt(unitProfit)}</b>
              </div>
              <div className="kv">
                <span>Marja</span>
                <b>{margin}%</b>
              </div>
            </div>
          )}
          {editIdx === null && suppliers.length > 0 && (
            <label>
              Ta’minotchi qarziga yozish (ixtiyoriy)
              <select value={fSupId} onChange={(e) => setFSupId(e.target.value)}>
                <option value="">Yo‘q</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>{sup.n}</option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="p w-full mt-2" onClick={() => void saveProd()} disabled={busy}>
            Saqlash
          </button>
        </div>
      </div>
    );
  }

  // Sub-view: Stock-in modal
  if (inIdx !== null && prods[inIdx]) {
    const p = prods[inIdx];
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setInIdx(null)}>← Orqaga</button>
          <h1>Kirim: {p.n}</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <small className="mb-2">Hozirgi qoldiq: {p.q} {p.u}</small>
          <label>
            Kelgan soni ({p.u})
            <input type="number" inputMode="decimal" value={inQty} onChange={(e) => setInQty(e.target.value)} />
          </label>
          <label>
            1 dona kelgan narxi
            <input
              type="number"
              inputMode="decimal"
              placeholder={String(p.c || 0)}
              value={inCost}
              onChange={(e) => setInCost(e.target.value)}
            />
          </label>
          {suppliers.length > 0 && (
            <label>
              Ta’minotchi (ixtiyoriy)
              <select value={inSupId} onChange={(e) => setInSupId(e.target.value)}>
                <option value="">Tanlanmagan</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>{sup.n}</option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="p w-full mt-2" onClick={() => void saveStockIn()} disabled={busy}>
            Kirimni saqlash
          </button>
        </div>
      </div>
    );
  }

  // Sub-view: Write-off modal
  if (offIdx !== null && prods[offIdx]) {
    const p = prods[offIdx];
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setOffIdx(null)}>← Orqaga</button>
          <h1>Hisobdan chiqarish</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <b className="block mb-1">{p.n}</b>
          <small className="mb-2">Mavjud: {p.q} {p.u}</small>
          <label>
            Soni
            <input type="number" inputMode="decimal" value={offQty} onChange={(e) => setOffQty(e.target.value)} />
          </label>
          <label>
            Sababi
            <input value={offReason} onChange={(e) => setOffReason(e.target.value)} />
          </label>
          <button type="button" className="big red w-full mt-2" onClick={() => void saveWriteOff()} disabled={busy}>
            Ziyonga yozish
          </button>
        </div>
      </div>
    );
  }

  // Sub-view: Product Detail with Barcode & QR
  if (detailIdx !== null && detailProd) {
    const unitP = (detailProd.s || 0) - (detailProd.c || 0);
    const markup = detailProd.c > 0 ? Math.round((unitP / detailProd.c) * 100) : 0;
    const margin = detailProd.s > 0 ? Math.round((unitP / detailProd.s) * 100) : 0;
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setDetailIdx(null)}>← Orqaga</button>
          <h1>Mahsulot</h1>
          <span className="w-[38px]" />
        </div>
        <h2>{detailProd.n}</h2>
        <small className="mb-2">Kod: {detailCode}</small>

        <div className="hero">
          <span>Qolgan yukdan kutilayotgan foyda</span>
          <b>{fmt(r2(detailProd.q * unitP))}</b>
          <span>
            1 dona foydasi: {fmt(unitP)} · Ustama: {markup}% · Marja: {margin}%
          </span>
        </div>

        <div className="card2">
          <div className="kv"><span>Qoldiq</span><b>{detailProd.q} {detailProd.u}</b></div>
          <div className="kv"><span>Dona narxi (+{markup}%)</span><b>{fmt(detailProd.s)}</b></div>
          <div className="kv"><span>Ulgurji narxi</span><b>{detailProd.w ? fmt(detailProd.w) : '—'}</b></div>
          <div className="kv"><span>Tan narxi</span><b>{fmt(detailProd.c)}</b></div>
          <div className="kv"><span>Ombordagi qiymati</span><b className="v">{fmt(r2(detailProd.q * detailProd.c))}</b></div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-3">
          <button type="button" onClick={() => openEditProd(detailIdx)}>✏️ Tahrirlash</button>
          <button type="button" className="tg" onClick={() => setInIdx(detailIdx)}>➕ Kirim</button>
          <button type="button" className="tr" onClick={() => setOffIdx(detailIdx)}>⊖ Chiqarish</button>
        </div>

        <h3>Shtrix-kod va QR</h3>
        <div className="label mb-2">
          <b className="block text-[15px]">{detailProd.n}</b>
          <div className="text-[18px] font-extrabold mb-1">{fmt(detailProd.s)}</div>
          <svg ref={barcodeRef} />
          <div ref={qrRef} className="qr-box mt-2" />
          <div className="text-[11px] text-neutral-500 mt-1">Kod: {detailCode}</div>
        </div>
        <button type="button" className="p w-full" onClick={downloadLabelPdf}>
          📄 Yorliqni PDF qilib yuklash
        </button>
      </div>
    );
  }

  // Sub-view: Order Form
  if (ordFormOpen) {
    const formStats = calcOrderStats(oItems);
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setOrdFormOpen(false)}>← Orqaga</button>
          <h1>{ordEdit ? 'Buyurtmani tahrirlash' : 'Yangi buyurtma'}</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          {customers.length > 0 && (
            <label>
              Mijozni tanlash (Baza → Mijozlar)
              <select
                value={oCustomerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOCustomerId(id);
                  const found = customers.find((c) => c.id === id);
                  if (found) {
                    setOName(found.n || '');
                    setOPhone(found.ph || '');
                  }
                }}
              >
                <option value="">— Ro‘yxatdan tanlang yoki pastda yozing —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.n} {c.ph ? `(${c.ph})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Mijoz / Ism (ixtiyoriy)
            <input value={oName} onChange={(e) => setOName(e.target.value)} placeholder="Bo‘sh qoldirishingiz ham mumkin" />
          </label>
          <label>
            Telefon (ixtiyoriy)
            <input value={oPhone} onChange={(e) => setOPhone(e.target.value)} placeholder="+998..." />
          </label>
          <div className="two">
            <label>
              Manba
              <select value={oSrc} onChange={(e) => setOSrc(e.target.value as 'm' | 'a')}>
                <option value="m">Mijozdan</option>
                <option value="a">Agentdan</option>
              </select>
            </label>
            <label>
              Holat
              <select value={oSt} onChange={(e) => setOSt(Number(e.target.value))}>
                {ORDER_STATUS.map((s, i) => (
                  <option key={s} value={i}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Yetkazish vaqti
            <input type="datetime-local" value={oWhen} onChange={(e) => setOWhen(e.target.value)} />
          </label>
          <label>
            Manzil
            <input value={oAddr} onChange={(e) => setOAddr(e.target.value)} />
          </label>
          <label>
            Izoh
            <input value={oNote} onChange={(e) => setONote(e.target.value)} />
          </label>

          <h3>Yuklar ({oItems.length})</h3>
          {oItems.map((it, i) => {
            const matched = prods.find((p) => p.n.toLowerCase() === it.n.toLowerCase());
            const uc = it.c !== undefined && it.c > 0 ? it.c : matched?.c || 0;
            const ip = uc > 0 ? r2((it.price - uc) * it.q) : 0;
            return (
              <div
                key={i}
                className="rounded-xl p-2 mb-1.5"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <b className="text-[13px] block truncate">{it.n}</b>
                    <small>
                      {it.q} × {nf(it.price)} = <b>{fmt(r2(it.q * it.price))}</b>
                      {uc > 0 && (
                        <>
                          {' '}· Foyda: <span className={ip >= 0 ? 'g' : 'd'}>{nf(ip)}</span>
                        </>
                      )}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="trash"
                    style={{ padding: '4px 8px', height: 32 }}
                    onClick={() => setOItems(oItems.filter((_, x) => x !== i))}
                  >
                    🗑
                  </button>
                </div>
              </div>
            );
          })}

          {oItems.length > 0 && (
            <div
              className="rounded-xl p-2.5 mb-2.5"
              style={{ background: 'rgba(106, 53, 232, 0.1)', border: '1px solid var(--main)' }}
            >
              <div className="kv" style={{ padding: '1px 0' }}>
                <small>Jami summa</small>
                <b className="v">{fmt(formStats.total)}</b>
              </div>
              {formStats.hasCost && (
                <>
                  <div className="kv" style={{ padding: '1px 0' }}>
                    <small>Taxminiy tan narx</small>
                    <b>{fmt(formStats.cost)}</b>
                  </div>
                  <div className="kv" style={{ padding: '1px 0' }}>
                    <small>Kutilayotgan foyda</small>
                    <b className={formStats.profit >= 0 ? 'g' : 'd'}>
                      {fmt(formStats.profit)} ({formStats.margin}%)
                    </b>
                  </div>
                </>
              )}
            </div>
          )}

          {prods.length > 0 && (
            <label>
              Ombordan tanlash (ixtiyoriy)
              <select
                value=""
                onChange={(e) => {
                  const found = prods.find((p) => p.n === e.target.value);
                  if (found) {
                    setOItemName(found.n);
                    setOItemPrice(String(found.s || ''));
                    setOItemCost(String(found.c || ''));
                  }
                }}
              >
                <option value="">— Mahsulot tanlang yoki pastda yozing —</option>
                {prods.map((p, idx) => (
                  <option key={`${p.n}-${idx}`} value={p.n}>
                    {p.n} ({p.q} {p.u}) — {nf(p.s)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <input
            placeholder="Yuk nomi (yangi yoki mavjud)"
            value={oItemName}
            onChange={(e) => setOItemName(e.target.value)}
          />
          <div className="grid grid-cols-3 gap-1.5">
            <input
              type="text"
              inputMode="decimal"
              placeholder="Soni"
              value={oItemQty}
              onChange={(e) => setOItemQty(e.target.value)}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Sotuv narxi"
              value={oItemPrice}
              onChange={(e) => setOItemPrice(e.target.value)}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Tan narxi"
              value={oItemCost}
              onChange={(e) => setOItemCost(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="w-full mb-2"
            onClick={() => addOrderItem()}
          >
            + Yuk qo‘shish
          </button>
          <button type="button" className="p w-full" onClick={() => void saveOrder()} disabled={busy}>
            Saqlash
          </button>
        </div>
      </div>
    );
  }

  // Sub-view: Order Detail
  if (ordDetail) {
    const o = orders.find((x) => x.docId === ordDetail.docId && x.id === ordDetail.id);
    if (!o) {
      setOrdDetail(null);
      return null;
    }
    const oStats = calcOrderStats(o.items || []);
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setOrdDetail(null)}>← Orqaga</button>
          <h1>Buyurtma</h1>
          <span className="w-[38px]" />
        </div>
        <div className="card2">
          <b className="text-[16px] block">{o.name}</b>
          <small>{o.phone || ''} · {formatWhen(o.when)}</small>
          {o.addr && <small>📍 {o.addr}</small>}
          {o.note && <small>📝 {o.note}</small>}
          {Number(o.st ?? 0) !== 2 && (
            <button
              type="button"
              className="big green w-full mt-2"
              style={{ minHeight: 42, fontSize: 13.5 }}
              onClick={() => void updateOrderStatus(o.docId, String(o.id), 2)}
            >
              ✓ Qabul qilish
            </button>
          )}
          <div className="chips wrap mt-2">
            {ORDER_STATUS.map((st, idx) => (
              <button
                key={st}
                type="button"
                className={Number(o.st ?? 0) === idx ? 'p' : ''}
                onClick={() => void updateOrderStatus(o.docId, String(o.id), idx)}
              >
                {st}
              </button>
            ))}
          </div>

          <div
            className="rounded-xl p-2.5 mt-2.5"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
          >
            <div className="kv" style={{ padding: '1px 0' }}>
              <small>Jami summa</small>
              <b className="v">{fmt(oStats.total)}</b>
            </div>
            {oStats.hasCost && (
              <>
                <div className="kv" style={{ padding: '1px 0' }}>
                  <small>Taxminiy tan narx</small>
                  <b>{fmt(oStats.cost)}</b>
                </div>
                <div className="kv" style={{ padding: '1px 0' }}>
                  <small>Kutilayotgan foyda</small>
                  <b className={oStats.profit >= 0 ? 'g' : 'd'}>{fmt(oStats.profit)}</b>
                </div>
                <div className="kv" style={{ padding: '1px 0' }}>
                  <small>Marja</small>
                  <b className={oStats.margin >= 0 ? 'g' : 'd'}>{oStats.margin}%</b>
                </div>
              </>
            )}
          </div>

          <h3>Yuklar</h3>
          {(o.items || []).map((x, i) => (
            <div key={i} className="kv">
              <span>{x.n} × {x.q}</span>
              <b>{fmt(r2(x.q * x.price))}</b>
            </div>
          ))}
          <div className="kv" style={{ borderTop: '1px dashed var(--line)' }}>
            <span>Jami</span>
            <b className="v">{fmt(orderSum(o))}</b>
          </div>
          <div className="two mt-2">
            <button
              type="button"
              onClick={() => {
                setOrdEdit({ docId: o.docId, id: String(o.id) });
                setOName(o.name || '');
                setOPhone(o.phone || '');
                setOCustomerId(o.cid || '');
                setOSrc(o.src || 'm');
                setOWhen(o.when || nowDT());
                setOAddr(o.addr || '');
                setONote(o.note || '');
                setOSt(Number(o.st ?? 0));
                setOItems(o.items || []);
                setOItemName('');
                setOItemQty('1');
                setOItemPrice('');
                setOItemCost('');
                setOrdDetail(null);
                setOrdFormOpen(true);
              }}
            >
              ✏️ Tahrirlash
            </button>
            <button
              type="button"
              className="green"
              style={{ color: '#fff', border: 0 }}
              onClick={() =>
                onConvertOrderToSale({
                  customerName: o.name,
                  customerPhone: o.phone,
                  items: o.items || [],
                  orderId: o.id,
                  orderDocId: o.docId,
                })
              }
            >
              Sotuvga aylantirish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Sub-view: Accessory History
  if (akHistId) {
    const it = aks.find((x) => x.id === akHistId);
    if (!it) {
      setAkHistId(null);
      return null;
    }
    const calc = akCalc(it);
    return (
      <div>
        <div className="top">
          <button type="button" onClick={() => setAkHistId(null)}>← Orqaga</button>
          <h1>{it.n}</h1>
          <span className="w-[38px]" />
        </div>
        <div className="hero">
          <span>Jami qiymati</span>
          <b>{fmt(calc.v)}</b>
          <span>Qoldiq: {calc.q} {it.u} · O‘rtacha: {fmt(Math.round(calc.p))}</span>
        </div>
        {calc.rows.length === 0 ? (
          <div className="empty">Harakat yo‘q</div>
        ) : (
          [...calc.rows].reverse().map((l) => (
            <div key={l.i} className="line">
              <div className="op">
                <div className="who">
                  <b>{l.t === 'in' ? 'Sotib olindi' : l.t === 'out' ? 'Ishlatildi' : 'Tuzatish'}</b>
                  <small>{dmy(l.d)} {l.c ? `· ${l.c}` : ''}</small>
                </div>
                <div className={`r ${l.t === 'in' ? 'g' : 'd'}`}>
                  <b>{l.t === 'in' ? '+' : '−'}{l.q} {it.u}</b>
                  <small>Qoldi: {l.rest}</small>
                </div>
              </div>
              <button type="button" className="trash" onClick={() => void deleteAkLog(it.id, l.i)}>🗑</button>
            </div>
          ))
        )}
      </div>
    );
  }

  // Main Mahsulot View
  const filteredProds = prods
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.n.toLowerCase().includes(search.trim().toLowerCase()))
    .filter(({ p }) => (stockFilter === 'in' ? p.q > 0 : stockFilter === 'out' ? p.q <= 0 : true));

  return (
    <div>
      <h1>Mahsulot</h1>

      <div className="ptabs">
        {([
          ['stock', 'Ombor'],
          ['have', 'Mavjud'],
          ['orders', 'Buyurtma'],
          ['hist', 'Tarix'],
          ['aks', 'Aksessuar'],
        ] as Array<[ProdTab, string]>).map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? 'p' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="rpb"
        onClick={() => onOpenReport(tab === 'orders' ? 'orders' : tab === 'aks' ? 'aks' : tab === 'hist' ? 'sales' : 'stock')}
      >
        📄 Hisobotlar (PDF / Excel)
      </button>

      {/* OMBOR */}
      {tab === 'stock' && (
        <>
          <button type="button" className="hero herobtn" onClick={onOpenProfitTab}>
            <span>Ombordagi tovar (kelgan narxda)</span>
            <b>{fmt(stockStats.costSum)}</b>
            <span>
              Sotilsa: {fmt(stockStats.sellSum)} · Kutilayotgan foyda: {fmt(stockStats.profit)} · Foyda tahlili ›
            </span>
          </button>

          <button type="button" className="p w-full mb-2" onClick={openNewProd}>
            + Yangi mahsulot
          </button>

          <input
            placeholder="Mahsulot qidirish"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="chips">
            <button type="button" className={stockFilter === 'all' ? 'p' : ''} onClick={() => setStockFilter('all')}>
              Barchasi ({prods.length})
            </button>
            <button type="button" className={stockFilter === 'in' ? 'p' : ''} onClick={() => setStockFilter('in')}>
              Mavjud
            </button>
            <button type="button" className={stockFilter === 'out' ? 'p' : ''} onClick={() => setStockFilter('out')}>
              Tugagan
            </button>
          </div>

          {filteredProds.length === 0 ? (
            <div className="empty">Mahsulot topilmadi</div>
          ) : (
            filteredProds.map(({ p, idx }) => {
              const unitP = (p.s || 0) - (p.c || 0);
              const mar = p.s > 0 ? Math.round((unitP / p.s) * 100) : 0;
              return (
                <div key={`${p.n}-${idx}`} className="prod">
                  <div>
                    <button
                      type="button"
                      className="bare flex items-center gap-2.5 flex-1 min-w-0"
                      onClick={() => setDetailIdx(idx)}
                    >
                      <i>{(p.n || 'M')[0]?.toUpperCase()}</i>
                      <div className="min-w-0 text-left">
                        <b className="block truncate text-[14px]">{p.n}</b>
                        <small>Mavjud: {p.q} {p.u}</small>
                        <small>Tan narx: {nf(p.c)} · Sotuv: {nf(p.s)}</small>
                        <small className={unitP >= 0 ? 'g' : 'd'}>
                          Foyda: {nf(unitP)} ({mar}% marja)
                        </small>
                      </div>
                    </button>
                    <button type="button" className="plus p" onClick={() => setInIdx(idx)} aria-label="Kirim">
                      +
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </>
      )}

      {/* MAVJUD */}
      {tab === 'have' && (
        <>
          <h3>Mavjud yuklar</h3>
          <div className="grid2">
            {prods.filter((p) => p.q > 0).length === 0 ? (
              <div className="empty col-span-2">Mavjud yuk yo‘q</div>
            ) : (
              prods
                .filter((p) => p.q > 0)
                .map((p, i) => (
                  <div key={`${p.n}-${i}`} className="box">
                    <b>{p.n}</b>
                    <strong>{p.q}</strong>
                    <small>{p.u}</small>
                  </div>
                ))
            )}
          </div>
        </>
      )}

      {/* BUYURTMA */}
      {tab === 'orders' && (() => {
        const openOrds = orders.filter((o) => Number(o.st ?? 0) < 3);
        const today = ymd();
        const dueToday = openOrds.filter((o) => (o.when || '').slice(0, 10) === today).length;
        const late = openOrds.filter(orderLate).length;
        const filtered = orders
          .filter((o) => (ordStatus === 'all' ? true : Number(o.st ?? 0) === ordStatus))
          .filter((o) => (ordSrc === 'all' ? true : (o.src || 'm') === ordSrc));

        const openStats = calcOrderStats(openOrds.flatMap((o) => o.items || []));

        return (
          <>
            <div className="hero">
              <span>Ochiq buyurtmalar: {openOrds.length} ta</span>
              <b>{fmt(openOrds.reduce((s, o) => s + orderSum(o), 0))}</b>
              <span>
                Bugun yetkaziladi: {dueToday} · Kechikkan: {late}
                {openStats.hasCost ? ` · Foyda: ${nf(openStats.profit)} (${openStats.margin}%)` : ''}
              </span>
            </div>

            <div className="chips wrap">
              <button type="button" className={ordStatus === 'all' ? 'p' : ''} onClick={() => setOrdStatus('all')}>
                Barchasi
              </button>
              {ORDER_STATUS.map((st, idx) => (
                <button key={st} type="button" className={ordStatus === idx ? 'p' : ''} onClick={() => setOrdStatus(idx)}>
                  {st}
                </button>
              ))}
            </div>

            <div className="chips">
              <button type="button" className={ordSrc === 'all' ? 'p' : ''} onClick={() => setOrdSrc('all')}>Hammasi</button>
              <button type="button" className={ordSrc === 'm' ? 'p' : ''} onClick={() => setOrdSrc('m')}>Mijozdan</button>
              <button type="button" className={ordSrc === 'a' ? 'p' : ''} onClick={() => setOrdSrc('a')}>Agentdan</button>
            </div>

            <button type="button" className="p w-full mb-2" onClick={openNewOrder}>
              + Yangi buyurtma
            </button>

            {filtered.length === 0 ? (
              <div className="empty">Buyurtma yo‘q</div>
            ) : (
              filtered.map((o) => (
                <button
                  key={`${o.docId}-${o.id}`}
                  type="button"
                  className="op"
                  onClick={() => setOrdDetail({ docId: o.docId, id: String(o.id) })}
                >
                  <div className="who">
                    <b>{o.name} {orderLate(o) ? '⚠️' : ''}</b>
                    <small>{formatWhen(o.when)} · {ORDER_STATUS[Number(o.st ?? 0)]}</small>
                  </div>
                  <div className="r">
                    <b>{fmt(orderSum(o))}</b>
                  </div>
                </button>
              ))
            )}
          </>
        );
      })()}

      {/* TARIX */}
      {tab === 'hist' && (() => {
        const list = sales
          .filter((x) => (x.d || '').slice(0, 7) === histMonth)
          .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
        const sumTotal = r2(list.reduce((s, x) => s + Number(x.total ?? 0), 0));
        const qtyTotal = r2(list.reduce((s, x) => s + x.items.reduce((a, i) => a + i.q, 0), 0));
        return (
          <>
            <label>
              Oy
              <input type="month" value={histMonth} onChange={(e) => setHistMonth(e.target.value)} />
            </label>
            <div className="total">
              Shu oyda sotildi
              <b>{fmt(sumTotal)}</b>
              <small>{qtyTotal} dona yuk · {list.length} ta chek</small>
            </div>

            {/* Inline receipt edit modal */}
            {editSale && (
              <div className="card2 mb-3" style={{ border: '1.5px solid var(--main)' }}>
                <div className="top" style={{ marginBottom: 8 }}>
                  <b className="text-[14px]">Chekni tahrirlash #{editSale.no || ''}</b>
                  <button type="button" onClick={() => setEditSale(null)}>✕</button>
                </div>
                <div className="two">
                  <label>
                    Mijoz
                    <input value={editSale.who} onChange={(e) => setEditSale({ ...editSale, who: e.target.value })} />
                  </label>
                  <label>
                    Telefon
                    <input value={editSale.phone} onChange={(e) => setEditSale({ ...editSale, phone: e.target.value })} />
                  </label>
                </div>
                <div className="two">
                  <label>
                    To‘lov turi
                    <select value={editSale.m} onChange={(e) => setEditSale({ ...editSale, m: e.target.value })}>
                      <option value="Naqd">Naqd</option>
                      <option value="Karta">Karta</option>
                      <option value="O‘tkazma">O‘tkazma</option>
                      <option value="Nasiya">Nasiya</option>
                    </select>
                  </label>
                  <label>
                    Qarzga summa
                    <input
                      type="number"
                      inputMode="decimal"
                      value={editSale.debt}
                      onChange={(e) => setEditSale({ ...editSale, debt: e.target.value })}
                    />
                  </label>
                </div>
                <b className="block text-[12px] text-[var(--mute)] mb-1">Yuklar</b>
                <div className="space-y-1.5 mb-2">
                  {editSale.items.map((it, idx) => (
                    <div key={idx} className="rounded-xl p-2" style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <input
                          value={it.n}
                          placeholder="Nomi"
                          onChange={(e) => {
                            const next = [...editSale.items];
                            next[idx] = { ...next[idx], n: e.target.value };
                            setEditSale({ ...editSale, items: next });
                          }}
                          style={{ marginBottom: 0, minHeight: 34 }}
                        />
                        <button
                          type="button"
                          className="trash"
                          style={{ padding: '0 8px', height: 34 }}
                          onClick={() => setEditSale({ ...editSale, items: editSale.items.filter((_, k) => k !== idx) })}
                        >
                          🗑
                        </button>
                      </div>
                      <div className="two">
                        <input
                          type="number"
                          inputMode="decimal"
                          placeholder="Soni"
                          value={it.q}
                          onChange={(e) => {
                            const next = [...editSale.items];
                            next[idx] = { ...next[idx], q: Number(e.target.value) || 0 };
                            setEditSale({ ...editSale, items: next });
                          }}
                          style={{ marginBottom: 0, minHeight: 34 }}
                        />
                        <input
                          type="number"
                          inputMode="decimal"
                          placeholder="Narxi"
                          value={it.price}
                          onChange={(e) => {
                            const next = [...editSale.items];
                            next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                            setEditSale({ ...editSale, items: next });
                          }}
                          style={{ marginBottom: 0, minHeight: 34 }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="kv mb-2" style={{ borderTop: '1px dashed var(--line)' }}>
                  <span>Yangi jami</span>
                  <b className="v">{fmt(r2(editSale.items.reduce((s, x) => s + Number(x.q) * Number(x.price), 0)))}</b>
                </div>
                <div className="two">
                  <button type="button" onClick={() => setEditSale(null)}>Bekor</button>
                  <button type="button" className="p" disabled={busy} onClick={() => void handleSaveEditSale()}>
                    Saqlash
                  </button>
                </div>
              </div>
            )}

            {/* Inline delete confirm modal */}
            {delSaleTarget && (
              <div className="card2 mb-3" style={{ border: '1.5px solid #f43f5e' }}>
                <b className="block text-[14px] d mb-1">
                  Chekni o‘chirish: {delSaleTarget.who} ({fmt(delSaleTarget.total)})
                </b>
                <label className="flex items-center gap-2 text-[13px] mb-2 cursor-pointer" style={{ display: 'flex', flexDirection: 'row' }}>
                  <input
                    type="checkbox"
                    checked={restoreStock}
                    onChange={(e) => setRestoreStock(e.target.checked)}
                    style={{ width: 18, height: 18, margin: 0, minHeight: 18 }}
                  />
                  <span>Omborga mahsulot sonini qaytarish</span>
                </label>
                <div className="two">
                  <button type="button" onClick={() => setDelSaleTarget(null)}>Bekor</button>
                  <button
                    type="button"
                    className="big red"
                    style={{ minHeight: 38, fontSize: 13 }}
                    disabled={busy}
                    onClick={() => void handleConfirmDeleteSale()}
                  >
                    Ha, o‘chirilsin
                  </button>
                </div>
              </div>
            )}

            <h3>Cheklar</h3>
            {list.length === 0 ? (
              <div className="empty">Bu oyda sotuv yo‘q</div>
            ) : (
              list.map((h) => (
                <div key={`${h.docId}-${h.idx}`} className="line">
                  <button type="button" className="op" onClick={() => onOpenInvoice(nkFromSale(h))}>
                    <div className="who">
                      <b>{h.who || 'Naqd mijoz'}</b>
                      <small>{dmy(h.d || '')} · {h.c || ''}</small>
                      {Number(h.debt ?? 0) > 0 && <small className="d">Qarzga: {fmt(Number(h.debt))}</small>}
                    </div>
                    <div className="r">
                      <b className="v">{fmt(Number(h.total ?? 0))}</b>
                      <small>Nakladnoy ›</small>
                    </div>
                  </button>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      style={{ padding: '6px 9px', minHeight: 32, fontSize: 13 }}
                      aria-label="Chekni tahrirlash"
                      onClick={() =>
                        setEditSale({
                          docId: h.docId,
                          idx: h.idx,
                          who: h.who || 'Mijozsiz',
                          phone: h.phone || '',
                          debt: String(h.debt ?? 0),
                          m: h.m || 'Naqd',
                          items: h.items.map((x) => ({ ...x })),
                          origItems: h.items.map((x) => ({ ...x })),
                          d: h.d || '',
                          no: h.no,
                        })
                      }
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      className="trash"
                      style={{ padding: '6px 9px', minHeight: 32 }}
                      aria-label="Chekni o‘chirish"
                      onClick={() => {
                        setRestoreStock(true);
                        setDelSaleTarget({
                          docId: h.docId,
                          idx: h.idx,
                          who: h.who || 'Mijozsiz',
                          total: Number(h.total ?? 0),
                          items: h.items,
                          no: h.no,
                        });
                      }}
                    >
                      🗑
                    </button>
                  </div>
                </div>
              ))
            )}
          </>
        );
      })()}

      {/* AKSESSUAR */}
      {tab === 'aks' && (() => {
        const totalV = akTotal(records);
        const list = aks.filter((x) => x.n.toLowerCase().includes(akSearch.trim().toLowerCase()));
        const emptyCount = aks.filter((x) => akCalc(x).q <= 0).length;
        return (
          <>
            <div className="hero">
              <span>Aksessuarlarning umumiy narxi</span>
              <b>{fmt(totalV)}</b>
              <span>{aks.length} xil · tugagani: {emptyCount}</span>
            </div>

            {akFormOpen && (() => {
              const qPrev = dec(akInitQty);
              const pPrev = dec(akInitPrice);
              const totPrev =
                akPriceMode === 'total' ? pPrev : r2(qPrev * pPrev);
              const unitPrev =
                akPriceMode === 'total' ? (qPrev > 0 ? Math.round(pPrev / qPrev) : 0) : pPrev;
              return (
                <div className="card2">
                  <b className="block mb-1.5">
                    {akEditId ? 'Aksessuarni tahrirlash' : 'Yangi aksessuar'}
                  </b>
                  <input
                    placeholder="Aksessuar nomi"
                    value={akName}
                    onChange={(e) => setAkName(e.target.value)}
                  />
                  <select value={akUnit} onChange={(e) => setAkUnit(e.target.value)}>
                    {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <div className="chips mb-1.5">
                    <button
                      type="button"
                      className={akPriceMode === 'unit' ? 'p' : ''}
                      onClick={() => setAkPriceMode('unit')}
                    >
                      1 dona narxi
                    </button>
                    <button
                      type="button"
                      className={akPriceMode === 'total' ? 'p' : ''}
                      onClick={() => setAkPriceMode('total')}
                    >
                      Jami summa
                    </button>
                  </div>
                  <div className="two">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={akEditId ? 'Yangi qoldiq (ixtiyoriy)' : 'Boshlang‘ich soni'}
                      value={akInitQty}
                      onChange={(e) => setAkInitQty(e.target.value)}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={akPriceMode === 'unit' ? '1 dona narxi (summa)' : 'Jami summa'}
                      value={akInitPrice}
                      onChange={(e) => setAkInitPrice(e.target.value)}
                    />
                  </div>
                  {(qPrev > 0 || pPrev > 0) && (
                    <div className="kv mb-1.5" style={{ padding: '2px 0' }}>
                      <small>
                        {akPriceMode === 'total' ? '1 dona narxi' : 'Jami summa'}
                      </small>
                      <b className="v">
                        {fmt(akPriceMode === 'total' ? unitPrev : totPrev)}
                      </b>
                    </div>
                  )}
                  <div className="two">
                    <button type="button" onClick={() => setAkFormOpen(false)}>Bekor</button>
                    <button type="button" className="p" onClick={() => void saveAkItem()} disabled={busy}>Saqlash</button>
                  </div>
                </div>
              );
            })()}

            {akOpTarget && (() => {
              const targetItem = aks.find((x) => x.id === akOpTarget.id);
              const avgP = targetItem ? akCalc(targetItem).p : 0;
              const qPrev = dec(akOpQty);
              const pPrev = dec(akOpPrice);
              const liveTotal =
                akOpTarget.t === 'in'
                  ? akOpMode === 'total'
                    ? pPrev
                    : r2(qPrev * pPrev)
                  : r2(qPrev * avgP);
              const liveUnit =
                akOpTarget.t === 'in'
                  ? akOpMode === 'total'
                    ? qPrev > 0
                      ? Math.round(pPrev / qPrev)
                      : 0
                    : pPrev
                  : Math.round(avgP);
              return (
                <div className="card2">
                  <b className="block mb-1">
                    {akOpTarget.t === 'in' ? 'Sotib olindi' : 'Ishlatildi'}
                    {targetItem ? ` — ${targetItem.n}` : ''}
                  </b>
                  {akOpTarget.t === 'in' && (
                    <div className="chips mb-1.5">
                      <button
                        type="button"
                        className={akOpMode === 'unit' ? 'p' : ''}
                        onClick={() => setAkOpMode('unit')}
                      >
                        1 dona narxi
                      </button>
                      <button
                        type="button"
                        className={akOpMode === 'total' ? 'p' : ''}
                        onClick={() => setAkOpMode('total')}
                      >
                        Jami summa
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Soni"
                    value={akOpQty}
                    onChange={(e) => setAkOpQty(e.target.value)}
                  />
                  {akOpTarget.t === 'in' && (
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={akOpMode === 'unit' ? '1 dona narxi' : 'Jami summa'}
                      value={akOpPrice}
                      onChange={(e) => setAkOpPrice(e.target.value)}
                    />
                  )}
                  {qPrev > 0 && (liveTotal > 0 || liveUnit > 0) && (
                    <div className="kv mb-1.5" style={{ padding: '2px 0' }}>
                      <small>
                        {qPrev} × {nf(liveUnit)}
                      </small>
                      <b className="v">{fmt(liveTotal)}</b>
                    </div>
                  )}
                  <input placeholder="Izoh (ixtiyoriy)" value={akOpNote} onChange={(e) => setAkOpNote(e.target.value)} />
                  <div className="two">
                    <button type="button" onClick={() => setAkOpTarget(null)}>Bekor</button>
                    <button type="button" className="p" onClick={() => void saveAkOp()} disabled={busy}>Saqlash</button>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              className="p w-full mb-2"
              onClick={() => {
                setAkEditId(null);
                setAkName('');
                setAkUnit('dona');
                setAkInitQty('');
                setAkInitPrice('');
                setAkPriceMode('unit');
                setAkFormOpen(true);
              }}
            >
              + Yangi aksessuar
            </button>

            <input placeholder="Aksessuar qidirish" value={akSearch} onChange={(e) => setAkSearch(e.target.value)} />

            {list.length === 0 ? (
              <div className="empty">Aksessuar yo‘q</div>
            ) : (
              list.map((it) => {
                const c = akCalc(it);
                return (
                  <div key={it.id} className="prod">
                    <button type="button" className="bare w-full flex justify-between items-center" onClick={() => setAkHistId(it.id)}>
                      <div className="text-left">
                        <b className="block text-[14px]">{it.n}</b>
                        <small>Qoldiq: {c.q} {it.u} · O‘rtacha: {fmt(Math.round(c.p))}</small>
                      </div>
                      <b className="v">{fmt(c.v)}</b>
                    </button>
                    <div className="akbtn">
                      <button
                        type="button"
                        className="tg"
                        onClick={() => {
                          setAkOpQty('');
                          setAkOpPrice('');
                          setAkOpMode('unit');
                          setAkOpNote('');
                          setAkOpTarget({ id: it.id, t: 'in' });
                        }}
                      >
                        Sotib olindi
                      </button>
                      <button
                        type="button"
                        className="ty"
                        onClick={() => {
                          setAkOpQty('');
                          setAkOpPrice('');
                          setAkOpNote('');
                          setAkOpTarget({ id: it.id, t: 'out' });
                        }}
                      >
                        Ishlatildi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAkEditId(it.id);
                          setAkName(it.n);
                          setAkUnit(it.u);
                          setAkInitQty(c.q > 0 ? String(c.q) : '');
                          setAkInitPrice(c.p > 0 ? String(Math.round(c.p)) : '');
                          setAkPriceMode('unit');
                          setAkFormOpen(true);
                        }}
                      >
                        ✏️ Tahrirlash
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        );
      })()}
    </div>
  );
}
