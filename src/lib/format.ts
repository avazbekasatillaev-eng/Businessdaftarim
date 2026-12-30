import type { CurrencyCode } from './types';

export function makeId(prefix = 'r'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'r';
  const rand = Math.random().toString(36).slice(2, 9);
  const time = Date.now().toString(36);
  return `${cleanPrefix}-${time}-${rand}`.slice(0, 64);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const UZ_MONTHS = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  if (!yStr || Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11) return monthKey;
  return `${UZ_MONTHS[mIdx]} ${yStr}`;
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr) || new Date().getFullYear(), (Number(mStr) || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMoney(amount: number, currency: CurrencyCode = 'UZS'): string {
  const rounded = currency === 'USD' ? Math.round(amount * 100) / 100 : Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: currency === 'USD' && !Number.isInteger(abs) ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  })
    .format(abs)
    .replace(/\u00a0/g, ' ');
  const sign = rounded < 0 ? '−' : '';
  return currency === 'USD' ? `${sign}$${formatted}` : `${sign}${formatted} so‘m`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[\s,_]/g, '').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

export function formatInputAmount(raw: string): string {
  const digits = raw.replace(/[^\d.]/g, '');
  const [intPart, decPart] = digits.split('.');
  const formattedInt = intPart ? Number(intPart).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') : '';
  return decPart !== undefined ? `${formattedInt}.${decPart.slice(0, 2)}` : formattedInt;
}

export async function compressImageToDataUrl(
  file: File,
  maxDim = 640,
  quality = 0.76,
  maxChars = 200000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Rasm formati qo‘llab-quvvatlanmaydi'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas ishga tushmadi'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let q = quality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > maxChars && q > 0.3) {
          q -= 0.12;
          out = canvas.toDataURL('image/jpeg', q);
        }
        if (out.length > maxChars) {
          reject(new Error('Rasm hajmi juda katta, kichikroq rasm tanlang'));
          return;
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function dataUrlByteSize(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(1, Math.floor((b64.length * 3) / 4) - padding);
}

interface JsPdfInstance {
  setFontSize: (n: number) => void;
  setTextColor: (r: number, g?: number, b?: number) => void;
  text: (text: string, x: number, y: number) => void;
  autoTable: (opts: Record<string, unknown>) => void;
  save: (name: string) => void;
}

interface ExcelWorksheet {
  columns: { header: string; key: string; width: number }[];
  addRow: (row: (string | number)[]) => { font?: Record<string, unknown> };
  getRow: (index: number) => { font?: Record<string, unknown> };
}

interface ExcelWorkbook {
  addWorksheet: (name: string) => ExcelWorksheet;
  xlsx: { writeBuffer: () => Promise<ArrayBuffer> };
}

export function exportTableToPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string,
): boolean {
  const ctor = (window as unknown as { jspdf?: { jsPDF: new () => JsPdfInstance } }).jspdf?.jsPDF;
  if (!ctor) return false;
  const doc = new ctor();
  doc.setFontSize(15);
  doc.text(title, 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(90, 100, 115);
  doc.text(subtitle, 14, 23);
  doc.autoTable({
    startY: 29,
    head: [headers],
    body: rows,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [15, 118, 110] },
  });
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  return true;
}

export async function exportTableToExcel(
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string,
): Promise<boolean> {
  const Ctor = (window as unknown as { ExcelJS?: { Workbook: new () => ExcelWorkbook } }).ExcelJS?.Workbook;
  if (Ctor) {
    const wb = new Ctor();
    const ws = wb.addWorksheet(sheetName.slice(0, 30) || 'Daftarim');
    ws.columns = headers.map((h, i) => ({
      header: h,
      key: `c${i}`,
      width: Math.max(14, h.length + 6),
    }));
    ws.getRow(1).font = { bold: true };
    for (const r of rows) ws.addRow(r);
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  }

  // CSV fallback if ExcelJS CDN is unavailable
  const escapeCsv = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
    '\n',
  );
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/\.xlsx$/i, '') + '.csv';
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
