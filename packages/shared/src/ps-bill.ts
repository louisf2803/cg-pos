import { computeOrder } from './order-calc';
import { localClock } from './ps';
import type { PsBookingRow, PsSessionRow } from './ps-schedule';
import type { OrderType } from './order-calc';
import type { OutletContext } from './types';

/**
 * Tagihan rental PS. Sewa, tambah waktu, dan booking masuk nota sebagai baris item bebas; nomor baris nota (order_items.id) dipakai sebagai
 * penghubung, jadi status "sudah ditagih / lunas" selalu dibaca dari nota yang sebenarnya, bukan dari tanda yang dipasang kasir.
 *
 * Satu tagihan bisa berganti baris (nota lama dibatalkan lalu ditagih ulang, atau dipisah ke nota lain), padahal nomor baris di server tidak boleh
 * dipakai dua kali. Karena itu nomor baris PS berkeluarga: delapan varian yang hanya berbeda tiga bit terakhir digit pertama.
 * Tagihan booking memakai id booking itu sendiri sebagai dasar.
 */
const VARIANTS = 8;
const withDigit = (id: string, low: number): string => {
  const d = Number.parseInt(id[0] ?? '', 16);
  return Number.isNaN(d) ? id : ((d & 8) | (low & 7)).toString(16) + id.slice(1);
};
/** Kunci keluarga: sama untuk semua varian satu tagihan. */
export const psLineKey = (id: string): string => withDigit(id.toLowerCase(), 0);
/** Varian berikutnya (dipakai saat baris dipindah ke nota lain). */
export const nextPsLineId = (id: string): string => withDigit(id.toLowerCase(), Number.parseInt(id[0] ?? '0', 16) + 1);
/** Semua nomor baris yang mungkin dipakai satu tagihan, dimulai dari nomor aslinya. */
export function psLineIds(id: string): string[] {
  const out = [id.toLowerCase()];
  while (out.length < VARIANTS) { const n = nextPsLineId(out[out.length - 1]!); if (out.includes(n)) break; out.push(n); }
  return out;
}

const PS_LINE = /^(Sewa|Tambah waktu|Booking) .+ · /;
/** Baris nota buatan layar PS (bukan item bebas yang diketik kasir). */
export const isPsLineName = (name: string): boolean => PS_LINE.test(name);

export type PsBillStatus = 'open' | 'paid' | 'void';
/** Satu baris nota PS seperti tersimpan di server. `amount` = nilai baris tanpa pajak. */
export interface PsBill { lineId: string; orderId: string; orderNumber: string; status: PsBillStatus; amount: number; paidAt?: string }

/** Tagihan yang berlaku untuk satu baris: lunas menang atas belum bayar; nota yang dibatalkan tidak dihitung. */
export function billFor(lineId: string, bills: readonly PsBill[]): PsBill | null {
  const key = psLineKey(lineId);
  const mine = bills.filter((b) => b.status !== 'void' && psLineKey(b.lineId) === key);
  return mine.find((b) => b.status === 'paid') ?? mine[0] ?? null;
}
/** Nomor baris yang masih bebas untuk menagih (ulang) satu tagihan. */
export function freePsLineId(lineId: string, bills: readonly PsBill[]): string {
  const used = new Set(bills.map((b) => b.lineId.toLowerCase()));
  return psLineIds(lineId).find((id) => !used.has(id)) ?? lineId;
}

/** Sewa yang dibatalkan: ditutup tanpa bagian dan tanpa nilai, sehingga tidak tampil di jadwal maupun laporan. */
export const isPsSessionCancelled = (s: Pick<PsSessionRow, 'status' | 'parts' | 'total'>): boolean => s.status === 'finished' && s.parts.length === 0 && s.total === 0;

/** Harga PS setelah biaya layanan dan pajak outlet, sama dengan yang nanti tertera di nota. */
export function psBillTotal(price: number, ctx: Pick<OutletContext, 'taxes' | 'settings'>, orderType: OrderType = 'takeaway'): number {
  if (price <= 0) return 0;
  return computeOrder({ orderType, orderTaxes: ctx.taxes, settings: ctx.settings, roundingStep: 0, items: [{ id: 'ps', qty: 1, unitPrice: price }] }).total;
}

// ---------------------------------------------------------------------------------------------
// Laporan

export interface PsReportStation { tableId: string; name: string; sessions: number; minutes: number; paid: number; unpaid: number }
export type PsReportIssueKind = 'sewa-belum-ditagih' | 'sewa-belum-dibayar' | 'booking-tanpa-nota';
export interface PsReportIssue { id: string; kind: PsReportIssueKind; tableId: string; name: string; who: string; at: string; amount: number; orderNumber?: string }
export interface PsReport {
  paid: number; unpaid: number; sessions: number; minutes: number; stations: PsReportStation[];
  /** menit main per jam mulai (0 sampai 23) */
  byHour: number[];
  bookings: { total: number; played: number; upcoming: number; cancelled: number; expired: number };
  issues: PsReportIssue[];
}

/**
 * Ringkasan rental PS untuk sewa dan booking yang jatuh pada satu rentang. Nilai diambil dari baris nota (tanpa pajak, sebelum potongan nota);
 * sewa lama yang belum punya nomor baris memakai nilai sewanya.
 */
export function buildPsReport(i: { sessions: readonly PsSessionRow[]; bookings: readonly PsBookingRow[]; bills: readonly PsBill[]; stations: readonly { tableId: string; name: string }[]; tz: string; now: Date }): PsReport {
  const nameOf = new Map(i.stations.map((s) => [s.tableId, s.name]));
  const bills = new Map<string, PsBill>();
  for (const b of i.bills) {
    if (b.status === 'void') continue;
    const k = psLineKey(b.lineId), cur = bills.get(k);
    if (!cur || (cur.status !== 'paid' && b.status === 'paid')) bills.set(k, b);
  }
  const rows = new Map<string, PsReportStation>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) { r = { tableId: id, name: nameOf.get(id) ?? 'Konsol dihapus', sessions: 0, minutes: 0, paid: 0, unpaid: 0 }; rows.set(id, r); }
    return r;
  };
  for (const s of i.stations) row(s.tableId);
  const byHour = Array.from({ length: 24 }, () => 0);
  const issues: PsReportIssue[] = [];
  const counted = new Set<string>();

  for (const s of i.sessions) {
    if (isPsSessionCancelled(s)) continue;
    const r = row(s.tableId);
    const start = new Date(s.billableStart), end = new Date(s.finishedAt ?? (s.status === 'running' ? Math.min(i.now.getTime(), new Date(s.endsAt).getTime()) : s.endsAt));
    const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
    r.sessions += 1; r.minutes += minutes;
    byHour[Math.floor(localClock(start, i.tz).minuteOfDay / 60)]! += minutes;
    const who = s.customerName ?? 'Tanpa nama';
    let missing = 0, open = 0, openNumber: string | undefined;
    for (const p of s.parts) {
      if (!p.lineId) { if (s.paid) r.paid += p.price; else r.unpaid += p.price; continue; }
      const k = psLineKey(p.lineId), b = bills.get(k);
      counted.add(k);
      if (b?.status === 'paid') r.paid += b.amount;
      else if (b) { r.unpaid += b.amount; open += b.amount; openNumber = b.orderNumber; }
      else { r.unpaid += p.price; missing += p.price; }
    }
    if (missing > 0) issues.push({ id: s.id, kind: 'sewa-belum-ditagih', tableId: s.tableId, name: r.name, who, at: s.billableStart, amount: missing });
    if (open > 0 && s.status === 'finished') issues.push({ id: `${s.id}-o`, kind: 'sewa-belum-dibayar', tableId: s.tableId, name: r.name, who, at: s.billableStart, amount: open, ...(openNumber ? { orderNumber: openNumber } : {}) });
  }

  const bk = { total: i.bookings.length, played: 0, upcoming: 0, cancelled: 0, expired: 0 };
  for (const b of i.bookings) {
    if (b.status === 'started') bk.played += 1;
    else if (b.status === 'cancelled') bk.cancelled += 1;
    else if (b.status === 'expired') bk.expired += 1;
    else bk.upcoming += 1;
    const k = psLineKey(b.id), bill = bills.get(k);
    if (counted.has(k)) continue;
    const r = row(b.tableId);
    if (bill?.status === 'paid') r.paid += bill.amount;
    else if (b.paid && b.price > 0 && b.status !== 'cancelled') issues.push({ id: b.id, kind: 'booking-tanpa-nota', tableId: b.tableId, name: r.name, who: b.name, at: b.startAt, amount: b.price });
  }

  const stations = [...rows.values()];
  const sum = (f: (r: PsReportStation) => number) => stations.reduce((n, r) => n + f(r), 0);
  return { paid: sum((r) => r.paid), unpaid: sum((r) => r.unpaid), sessions: sum((r) => r.sessions), minutes: sum((r) => r.minutes), stations, byHour, bookings: bk, issues: issues.sort((a, b) => b.at.localeCompare(a.at)) };
}

export function psReportCsv(r: PsReport): string {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [['Konsol', 'Jumlah sewa', 'Jam main', 'Pendapatan lunas', 'Belum dibayar'], ...r.stations.map((s) => [s.name, s.sessions, (s.minutes / 60).toFixed(1), s.paid, s.unpaid])].map((l) => l.map(esc).join(',')).join('\n');
}
