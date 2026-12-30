import type { Timestamp } from 'firebase/firestore';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const LIMITS = {
  ID_MAX: 128,
  EMAIL_MAX: 160,
  DISPLAY_NAME_MAX: 120,
  WORKSPACE_NAME_MAX: 120,
  K_MAX: 8,
  N_MAX: 300,
  PH_MAX: 60,
  TK_MAX: 64,
  IMG_MAX: 250000,
  TG_MAX: 120,
  BD_MAX: 32,
  PH2_MAX: 60,
  ADR_MAX: 300,
  PAS_MAX: 80,
  INFO_MAX: 1000,
  BIZ_MAX: 150,
  PW_MAX: 128,
  CODE_MAX: 64,
  OPS_MAX: 5000,
  FILES_MAX: 100,
  BRAK_MAX: 500,
  FILE_NAME_MAX: 200,
  FILE_DATA_URL_MAX: 920000,
  FILE_SIZE_MAX: 680000,
} as const;

export type WorkspaceRole = 'owner' | 'editor';
export type RecordKind = 'c' | 's' | 'e' | 'kassa' | 'savdo' | 'mah' | 'ord' | 'cfg';
export type PersonKind = 'c' | 's' | 'e';
export type CurrencyCode = 'UZS' | 'USD';

export interface UserProfile {
  ownerId: string;
  email: string;
  displayName: string;
  activeWorkspaceId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JoinedWorkspace {
  ownerId: string;
  workspaceId: string;
  workspaceName: string;
  role: WorkspaceRole;
  joinedAt?: Timestamp;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  inviteId?: string;
  createdAt?: Timestamp;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  role: 'editor';
  createdBy: string;
  createdAt?: Timestamp;
}

export interface LedgerOp {
  id: string;
  /** 'out' = qarz/nasiya berildi (bizga qarzdor), 'in' = to'lov olindi (qarz kamaydi) */
  t: 'out' | 'in';
  /** Summa (musbat son) */
  a: number;
  /** Sana YYYY-MM-DD */
  d: string;
  /** Izoh */
  m?: string;
  /** To'lov turi: naqd | karta | o'tkazma */
  pm?: 'cash' | 'card' | 'transfer';
  /** Yaratilgan vaqt (ms) */
  ts: number;
}

export interface CashboxOp {
  id: string;
  t: 'in' | 'out';
  a: number;
  d: string;
  cat: string;
  m?: string;
  pm?: 'cash' | 'card' | 'transfer';
  ts: number;
}

export interface SaleOp {
  id: string;
  d: string;
  item: string;
  qty: number;
  price: number;
  cost?: number;
  total: number;
  buyer?: string;
  pm: 'cash' | 'card' | 'credit';
  m?: string;
  ts: number;
}

export interface ProductOp {
  id: string;
  name: string;
  sku: string;
  cat?: string;
  unit: string;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  minQty?: number;
  ts: number;
}

export type OrderStatus = 'new' | 'progress' | 'ready' | 'done' | 'cancelled';

export interface OrderOp {
  id: string;
  d: string;
  customer: string;
  ph?: string;
  items: string;
  total: number;
  paid: number;
  status: OrderStatus;
  m?: string;
  ts: number;
}

export interface FileRef {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'application/pdf';
  size: number;
  ts: number;
}

export interface DaftarRecord {
  id: string;
  k: string;
  n?: string;
  ph?: string;
  ops: Record<string, unknown>[];
  at?: number;
  tk?: string;
  img?: string;
  tg?: string;
  bd?: string;
  ph2?: string;
  adr?: string;
  pas?: string;
  info?: string;
  files?: FileRef[];
  biz?: string;
  pw?: string;
  off?: {
    currency?: CurrencyCode;
    usdRate?: number;
    phone?: string;
    address?: string;
    perms?: Record<string, boolean>;
  };
  code?: string;
  authUid?: string;
  brak?: Record<string, unknown>[];
  updatedBy?: string;
  updatedAt?: Timestamp;
}

export interface DaftarFileDoc {
  id: string;
  workspaceId: string;
  name: string;
  mimeType: 'image/jpeg' | 'application/pdf';
  dataUrl: string;
  size: number;
  uploadedBy: string;
  createdAt?: Timestamp;
}

export type NavSection =
  | 'dashboard'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'cashbox'
  | 'sales'
  | 'products'
  | 'orders'
  | 'team'
  | 'settings';

export function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

export function isValidFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= LIMITS.ID_MAX && ID_REGEX.test(id);
}

export function sanitizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
}

export function computePersonBalance(record: DaftarRecord): number {
  const ops = (record.ops ?? []) as unknown as LedgerOp[];
  let total = 0;
  for (const op of ops) {
    const amount = Number(op?.a) || 0;
    if (op?.t === 'out') total += amount;
    else if (op?.t === 'in') total -= amount;
  }
  return total;
}

export function computePersonTotals(record: DaftarRecord): {
  given: number;
  received: number;
  balance: number;
  lastDate: string;
} {
  const ops = (record.ops ?? []) as unknown as LedgerOp[];
  let given = 0;
  let received = 0;
  let lastDate = '';
  for (const op of ops) {
    const amount = Number(op?.a) || 0;
    if (op?.t === 'out') given += amount;
    else if (op?.t === 'in') received += amount;
    if (op?.d && op.d > lastDate) lastDate = op.d;
  }
  return { given, received, balance: given - received, lastDate };
}
