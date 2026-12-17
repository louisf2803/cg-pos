import { useCallback, useEffect, useRef, useState } from 'react';
import { billFor, isNetworkError, isPsLineName, psLineIds, psLineKey, runState, sessionSchedule, type DataLayer, type Order, type PsBill, type PsBoard, type PsBookingRow, type PsChoice, type PsPackage, type PsSessionPart, type PsSessionRow } from '@cgpos/shared';

/**
 * Sesi dan booking PS di tablet kasir. Disimpan di perangkat (localStorage) dan memakai jam tablet sehingga jalan tanpa internet;
 * tiap perubahan menaikkan `rev` dan masuk antrean kirim (dirty). Bila online, perubahan dikirim ke server (migrasi 0159) dan jadwal terbaru
 * dari server (tablet lain, aplikasi karyawan) digabung: catatan yang belum terkirim tidak pernah ditimpa, selain itu rev yang lebih besar menang.
 */
export type PsSession = PsSessionRow;
export type PsBooking = PsBookingRow;
/** Baris nota PS yang diketahui tablet ini; `local` = dicatat di tablet dan belum tentu sudah sampai di server. */
export type PsKnownBill = PsBill & { local?: boolean };
export interface PsState {
  sessions: PsSession[]; bookings: PsBooking[]; dirty: { sessions: string[]; bookings: string[] };
  bills: PsKnownBill[];
  /** true setelah daftar nota berhasil dibaca dari server sejak aplikasi dibuka */
  billsReady?: boolean;
}
export const EMPTY_PS_STATE: PsState = { sessions: [], bookings: [], dirty: { sessions: [], bookings: [] }, bills: [] };

/** Nomor baris nota baru untuk satu tagihan sewa atau tambah waktu. */
export const newPsLineId = (): string => newId();
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const uniq = (a: string[], id: string) => (a.includes(id) ? a : [...a, id]);
const markS = (st: PsState, id: string): PsState => ({ ...st, dirty: { ...st.dirty, sessions: uniq(st.dirty.sessions, id) } });
const markB = (st: PsState, id: string): PsState => ({ ...st, dirty: { ...st.dirty, bookings: uniq(st.dirty.bookings, id) } });

export function startSession(
  state: PsState,
  i: { tableId: string; customerName?: string; choice: PsChoice; label: string; price: number; graceMinutes: number; tz: string; now: Date; paid?: boolean; lineId?: string; /** sewa dimulai dari booking ini */ bookingId?: string },
): PsState {
  if (state.sessions.some((s) => s.tableId === i.tableId && s.status === 'running')) throw new Error('Station ini sedang disewa.');
  const sch = sessionSchedule(i.now, i.graceMinutes, i.choice, i.tz);
  if (sch.durationMinutes <= 0) throw new Error('Waktu sewa sudah habis untuk paket ini.');
  const s: PsSession = {
    id: newId(), tableId: i.tableId, ...(i.customerName?.trim() ? { customerName: i.customerName.trim() } : {}),
    pressedAt: sch.pressedAt.toISOString(), billableStart: sch.billableStart.toISOString(), endsAt: sch.endsAt.toISOString(),
    parts: [{ label: i.label, minutes: sch.durationMinutes, price: i.price, ...(i.lineId ? { lineId: i.lineId } : {}), ...(i.paid ? { paid: true } : {}) }], total: i.price, paid: !!i.paid, status: 'running', rev: 1,
  };
  // booking untuk station ini yang sudah berjalan atau mulai dalam 15 menit dianggap terpakai (sama seperti server)
  const near = (b: PsBooking) => b.id === i.bookingId || (b.tableId === i.tableId && b.status === 'active' && new Date(b.startAt).getTime() <= sch.billableStart.getTime() + 15 * 60000 && new Date(b.startAt).getTime() + b.durationMinutes * 60000 > sch.billableStart.getTime());
  const used = state.bookings.filter(near);
  let next: PsState = { ...state, sessions: [...state.sessions, s], bookings: state.bookings.map((b) => (near(b) ? { ...b, status: 'started' as const, rev: b.rev + 1 } : b)) };
  next = markS(next, s.id);
  for (const b of used) next = markB(next, b.id);
  return next;
}

/** Tambah waktu: paket atau durasi baru disambung di belakang waktu selesai sekarang (atau dari sekarang bila sudah lewat waktu). */
export function extendSession(state: PsState, sessionId: string, i: { minutes: number; label: string; price: number; now: Date; lineId?: string }): PsState {
  const next: PsState = {
    ...state,
    sessions: state.sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const base = Math.max(new Date(s.endsAt).getTime(), i.now.getTime());
      return { ...s, endsAt: new Date(base + i.minutes * 60000).toISOString(), parts: [...s.parts, { label: i.label, minutes: i.minutes, price: i.price, ...(i.lineId ? { lineId: i.lineId } : {}) }], total: s.total + i.price, paid: s.paid && i.price === 0, rev: s.rev + 1 };
    }),
  };
  return markS(next, sessionId);
}

/** Selesai: sesi tetap tersimpan (abu-abu di jadwal) dengan waktu selesai sebenarnya. */
export const finishSession = (state: PsState, sessionId: string, now: Date = new Date()): PsState =>
  markS({ ...state, sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, status: 'finished' as const, finishedAt: now.toISOString(), rev: s.rev + 1 } : s)) }, sessionId);

/** Batalkan satu tagihan yang belum dibayar: tambah waktu ditarik kembali; bila itu satu-satunya bagian, sewanya dibatalkan. */
export function cancelPart(state: PsState, lineId: string, now: Date = new Date()): PsState {
  const key = psLineKey(lineId);
  const hit = (p: PsSessionPart) => !!p.lineId && psLineKey(p.lineId) === key;
  const s = state.sessions.find((x) => x.status === 'running' && x.parts.some(hit));
  if (!s) return state;
  const gone = s.parts.filter(hit), parts = s.parts.filter((p) => !hit(p));
  const next: PsSession = parts.length === 0
    ? { ...s, parts: [], total: 0, paid: false, status: 'finished', finishedAt: now.toISOString(), rev: s.rev + 1 }
    : { ...s, parts, total: parts.reduce((n, p) => n + p.price, 0), paid: parts.every((p) => p.paid || p.price === 0), endsAt: new Date(new Date(s.endsAt).getTime() - gone.reduce((n, p) => n + p.minutes, 0) * 60000).toISOString(), rev: s.rev + 1 };
  return markS({ ...state, sessions: state.sessions.map((x) => (x.id === s.id ? next : x)) }, s.id);
}

// ---------------------------------------------------------------------------------------------
// Tagihan: dibaca dari nota (lihat ps-bill.ts)

export type PsBilling = 'lunas' | 'di-keranjang' | 'tersimpan' | 'belum-ditagih' | 'belum-bayar' | 'belum-dicatat';
export const PS_BILLING_LABEL: Record<PsBilling, string> = {
  lunas: 'Lunas', 'di-keranjang': 'Di pesanan ini', tersimpan: 'Nota tersimpan, belum dibayar', 'belum-ditagih': 'Belum masuk pesanan', 'belum-bayar': 'Belum dibayar', 'belum-dicatat': 'Lunas, belum tercatat di kasir',
};
/** Status tagihan satu sewa. `cart` = kunci baris yang ada di keranjang; `missing` = bagian yang tidak ada di nota mana pun. */
export function sessionBilling(s: PsSession, st: PsState, cart: ReadonlySet<string>): { state: PsBilling; missing: PsSessionPart[]; orderNumber?: string } {
  const missing: PsSessionPart[] = [];
  let inCart = false, open: PsBill | null = null, unknown = false;
  for (const p of s.parts) {
    if (p.paid || p.price <= 0) continue;
    if (!p.lineId) { if (!s.paid) unknown = true; continue; }
    const b = billFor(p.lineId, st.bills);
    if (b?.status === 'paid') continue;
    if (cart.has(psLineKey(p.lineId))) inCart = true;
    else if (b) open = b;
    else missing.push(p);
  }
  const state: PsBilling = missing.length ? 'belum-ditagih' : inCart ? 'di-keranjang' : open ? 'tersimpan' : unknown ? 'belum-bayar' : 'lunas';
  return { state, missing, ...(open ? { orderNumber: open.orderNumber } : {}) };
}
export function bookingBilling(b: PsBooking, st: PsState, cart: ReadonlySet<string>): { state: PsBilling; orderNumber?: string } {
  const bill = billFor(b.id, st.bills);
  if (bill?.status === 'paid' || b.price <= 0) return { state: 'lunas' };
  if (cart.has(psLineKey(b.id))) return { state: 'di-keranjang' };
  if (bill) return { state: 'tersimpan', orderNumber: bill.orderNumber };
  return { state: b.paid ? (st.billsReady ? 'belum-dicatat' : 'lunas') : 'belum-bayar' };
}

/** Samakan tanda lunas di sesi dan booking dengan notanya. Booking yang sempat hangus hidup lagi bila uangnya ternyata sudah diterima. */
function settle(state: PsState): PsState {
  let next = state;
  for (const s of state.sessions) {
    const parts = s.parts.map((p) => (!p.paid && p.lineId && billFor(p.lineId, state.bills)?.status === 'paid' ? { ...p, paid: true } : p));
    if (parts.every((p, i) => p === s.parts[i])) continue;
    const paid = parts.every((p) => p.paid || p.price === 0);
    next = markS({ ...next, sessions: next.sessions.map((x) => (x.id === s.id ? { ...s, parts, paid, rev: s.rev + 1 } : x)) }, s.id);
  }
  for (const b of state.bookings) {
    if (b.paid || b.status === 'cancelled' || billFor(b.id, state.bills)?.status !== 'paid') continue;
    // rev +2: server mungkin baru saja menghanguskan booking ini (rev +1)
    next = markB({ ...next, bookings: next.bookings.map((x) => (x.id === b.id ? { ...b, paid: true, status: b.status === 'expired' ? 'active' : b.status, rev: b.rev + 2 } : x)) }, b.id);
  }
  return next;
}

/** Catat isi nota yang baru disimpan atau dibayar di tablet ini. */
export function noteOrder(state: PsState, order: Pick<Order, 'id' | 'number' | 'items'>, status: 'open' | 'paid'): PsState {
  const lines = order.items.filter((i) => isPsLineName(i.name));
  if (lines.length === 0 && !state.bills.some((b) => b.orderId === order.id)) return state;
  return settle({ ...state, bills: [...state.bills.filter((b) => b.orderId !== order.id), ...lines.map((l) => ({ lineId: l.id, orderId: order.id, orderNumber: order.number, status, amount: l.lineTotal, local: true }))] });
}

/** Nomor baris yang perlu ditanyakan ke server: bagian sewa yang belum lunas dan semua booking yang masih berlaku. */
export function billIdsToCheck(st: PsState): string[] {
  const base = new Set<string>();
  for (const s of st.sessions) for (const p of s.parts) if (p.lineId && !p.paid && p.price > 0) base.add(p.lineId);
  for (const b of st.bookings) if ((b.status === 'active' || b.status === 'started') && b.price > 0) base.add(b.id);
  return [...base].flatMap(psLineIds);
}
export function applyBills(state: PsState, asked: readonly string[], found: readonly PsBill[]): PsState {
  const q = new Set(asked), got = new Set(found.map((b) => b.lineId));
  const keep = state.bills.filter((b) => !got.has(b.lineId) && (!q.has(b.lineId) || b.local));
  const same = state.billsReady && keep.length + found.length === state.bills.length && found.every((b) => state.bills.some((x) => x.lineId === b.lineId && x.status === b.status && x.orderId === b.orderId && !x.local));
  return same ? state : settle({ ...state, billsReady: true, bills: [...keep, ...found] });
}

/** Tahan batas hangus selama pembayaran booking sedang diproses di kasir. */
export const holdBooking = (state: PsState, id: string, now: Date): PsState => {
  const b = state.bookings.find((x) => x.id === id);
  if (!b || b.paid) return state;
  const until = Math.max(new Date(b.expiresAt).getTime(), Math.min(new Date(b.startAt).getTime() + b.durationMinutes * 60000, now.getTime() + 24 * 3600000));
  return until === new Date(b.expiresAt).getTime() ? state : markB({ ...state, bookings: state.bookings.map((x) => (x.id === id ? { ...x, expiresAt: new Date(until).toISOString(), rev: x.rev + 1 } : x)) }, id);
};

export function addBooking(state: PsState, i: { tableId: string; name: string; phone: string; startAt: string; durationMinutes: number; label: string; price: number; now: Date; expiryMinutes: number }): PsState {
  const start = new Date(i.startAt).getTime();
  const end = start + i.durationMinutes * 60000;
  const clash = state.bookings.some((b) => b.tableId === i.tableId && b.status === 'active' && new Date(b.startAt).getTime() < end && start < new Date(b.startAt).getTime() + b.durationMinutes * 60000);
  if (clash) throw new Error('Station itu sudah dibooking pada jam tersebut.');
  if (state.sessions.some((s) => s.tableId === i.tableId && s.status === 'running' && new Date(s.endsAt).getTime() > start && new Date(s.billableStart).getTime() < end)) throw new Error('Station itu sedang dipakai pada jam tersebut.');
  const b: PsBooking = {
    id: newId(), tableId: i.tableId, name: i.name, ...(i.phone ? { phone: i.phone } : {}), startAt: i.startAt, durationMinutes: i.durationMinutes, label: i.label, price: i.price,
    paid: false, status: 'active', expiresAt: new Date(i.now.getTime() + i.expiryMinutes * 60000).toISOString(), createdAt: i.now.toISOString(), rev: 1,
  };
  return markB({ ...state, bookings: [...state.bookings, b] }, b.id);
}
export const markBookingPaid = (state: PsState, id: string): PsState => markB({ ...state, bookings: state.bookings.map((b) => (b.id === id ? { ...b, paid: true, rev: b.rev + 1 } : b)) }, id);
export const cancelBooking = (state: PsState, id: string): PsState => markB({ ...state, bookings: state.bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled' as const, rev: b.rev + 1 } : b)) }, id);

/** Booking belum lunas yang melewati batas dihanguskan (disinkronkan ke server); catatan lama yang sudah terkirim dibuang. */
export function pruneState(state: PsState, now: Date): PsState {
  let next = state;
  for (const b of state.bookings) {
    if (b.status === 'active' && !b.paid && new Date(b.expiresAt).getTime() < now.getTime()) {
      next = markB({ ...next, bookings: next.bookings.map((x) => (x.id === b.id ? { ...x, status: 'expired' as const, rev: x.rev + 1 } : x)) }, b.id);
    }
  }
  const cutoff = now.getTime() - 36 * 3600000;
  const keepS = (s: PsSession) => next.dirty.sessions.includes(s.id) || s.status === 'running' || new Date(s.finishedAt ?? s.endsAt).getTime() > cutoff;
  const keepB = (b: PsBooking) => next.dirty.bookings.includes(b.id) || (b.status === 'active' && new Date(b.startAt).getTime() + b.durationMinutes * 60000 > now.getTime() - 30 * 60000) || (b.status === 'started' && new Date(b.startAt).getTime() > cutoff);
  const s2 = next.sessions.filter(keepS), b2 = next.bookings.filter(keepB);
  if (next === state && s2.length === state.sessions.length && b2.length === state.bookings.length) return state;
  const alive = new Set([...s2.flatMap((s) => s.parts.flatMap((p) => (p.lineId ? [psLineKey(p.lineId)] : []))), ...b2.map((b) => psLineKey(b.id))]);
  return { ...next, sessions: s2, bookings: b2, bills: next.bills.filter((b) => alive.has(psLineKey(b.lineId))) };
}
/** Nama lama tetap dipakai oleh pemanggil yang hanya butuh membuang booking kedaluwarsa. */
export const pruneBookings = pruneState;

/** Gabungkan jadwal dari server: catatan yang belum terkirim tetap milik tablet ini; selain itu rev lebih besar menang; booking aktif yang hilang dari server (dibatalkan/hangus di tempat lain) dibuang. */
export function mergeBoard(state: PsState, board: PsBoard, range: { from: Date; to: Date }): PsState {
  const dS = new Set(state.dirty.sessions), dB = new Set(state.dirty.bookings);
  let sessions = [...state.sessions];
  for (const s of board.sessions) {
    const i = sessions.findIndex((x) => x.id === s.id);
    if (i < 0) sessions.push(s);
    else if (!dS.has(s.id) && s.rev > sessions[i]!.rev) sessions[i] = s;
  }
  const serverB = new Map(board.bookings.map((b) => [b.id, b]));
  let bookings = [...state.bookings];
  for (const b of board.bookings) {
    const i = bookings.findIndex((x) => x.id === b.id);
    if (i < 0) bookings.push(b);
    else if (!dB.has(b.id) && b.rev > bookings[i]!.rev) bookings[i] = b;
  }
  bookings = bookings.filter((b) => {
    if (dB.has(b.id) || serverB.has(b.id)) return true;
    const st = new Date(b.startAt).getTime();
    return !(b.status === 'active' && st >= range.from.getTime() && st < range.to.getTime());
  });
  return { ...state, sessions, bookings };
}

export type PsBoardState = 'kosong' | 'aktif' | 'menit-terakhir' | 'lewat' | 'booking' | 'perawatan';
export interface PsBoardInfo { state: PsBoardState; session?: PsSession; booking?: PsBooking; seconds?: number; waiting?: boolean }
/** Booking mulai mengunci kartu satu jam sebelum jamnya; sebelum itu konsol tetap kosong dan booking hanya disebut sebagai "berikutnya". */
export const BOOKING_SOON_MS = 60 * 60000;
/** Status kartu station dari sesi dan booking. Menit terakhir = sisa 10 menit atau kurang. `booking` selalu berisi booking berikutnya bila ada. */
export function boardInfo(tableId: string, maintenance: boolean, st: PsState, now: Date): PsBoardInfo {
  if (maintenance) return { state: 'perawatan' };
  const session = st.sessions.find((s) => s.tableId === tableId && s.status === 'running');
  const next = st.bookings.filter((b) => b.tableId === tableId && b.status === 'active' && new Date(b.startAt).getTime() + b.durationMinutes * 60000 > now.getTime()).sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  if (session) {
    const r = runState(now, new Date(session.billableStart), new Date(session.endsAt));
    const state: PsBoardState = r.state === 'overtime' ? 'lewat' : r.seconds <= 600 ? 'menit-terakhir' : 'aktif';
    return { state, session, seconds: r.seconds, waiting: r.state === 'waiting', ...(next ? { booking: next } : {}) };
  }
  if (!next) return { state: 'kosong' };
  return { state: new Date(next.startAt).getTime() - now.getTime() <= BOOKING_SOON_MS ? 'booking' : 'kosong', booking: next };
}

/** Pilihan sewa untuk satu station: paket yang berlaku sekarang, diurutkan. */
export const sortedPackages = (pkgs: PsPackage[]): PsPackage[] => [...pkgs].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

// ---------------------------------------------------------------------------------------------
// Penyimpanan di perangkat dan hook React

const key = (outletId: string) => `cgpos_ps_state_${outletId}`;
export function loadPsState(outletId: string): PsState {
  try {
    const raw = localStorage.getItem(key(outletId));
    const p = raw ? (JSON.parse(raw) as Partial<PsState>) : null;
    // bentuk lama (tanpa rev/status) dibuang: belum pernah terkirim ke server
    const okS = (x: unknown): x is PsSession => !!x && typeof (x as PsSession).rev === 'number' && typeof (x as PsSession).status === 'string';
    const okB = (x: unknown): x is PsBooking => !!x && typeof (x as PsBooking).rev === 'number' && typeof (x as PsBooking).status === 'string';
    const sessions = Array.isArray(p?.sessions) ? p!.sessions!.filter(okS) : [];
    const bookings = Array.isArray(p?.bookings) ? p!.bookings!.filter(okB) : [];
    const d = p?.dirty;
    const bills = Array.isArray(p?.bills) ? p!.bills!.filter((b) => !!b && typeof b.lineId === 'string' && typeof b.status === 'string') : [];
    return { sessions, bookings, bills, dirty: { sessions: Array.isArray(d?.sessions) ? d!.sessions.filter((id) => sessions.some((s) => s.id === id)) : [], bookings: Array.isArray(d?.bookings) ? d!.bookings.filter((id) => bookings.some((b) => b.id === id)) : [] } };
  } catch { return EMPTY_PS_STATE; }
}
function savePsState(outletId: string, s: PsState) { try { localStorage.setItem(key(outletId), JSON.stringify(s)); } catch { /* penyimpanan penuh atau dimatikan */ } }

/** Status sesi dan booking di perangkat ini; setiap perubahan langsung disimpan. */
export function usePsState(outletId: string): [PsState, (fn: (s: PsState) => PsState) => void] {
  const [state, setState] = useState<PsState>(() => loadPsState(outletId));
  useEffect(() => { setState(loadPsState(outletId)); }, [outletId]);
  const update = useCallback((fn: (s: PsState) => PsState) => {
    setState((cur) => { const next = fn(cur); if (next !== cur) savePsState(outletId, next); return next; });
  }, [outletId]);
  return [state, update];
}

/**
 * Kirim perubahan yang belum terkirim lalu tarik jadwal terbaru dari server tiap 15 detik dan setiap ada perubahan baru.
 * Ditolak server (mis. station sudah dipakai di tablet lain) = catatan dibuang dan `onRejected` dipanggil dengan pesannya; gagal jaringan = dicoba lagi.
 */
export function usePsSync(data: DataLayer, state: PsState, update: (fn: (s: PsState) => PsState) => void, onRejected: (msg: string, lineIds: string[]) => void, enabled = true): { syncing: boolean; lastSync: Date | null; error: boolean; syncNow: () => void } {
  const ref = useRef(state);
  ref.current = state;
  const busy = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState(false);
  const rejected = useRef(onRejected);
  rejected.current = onRejected;

  const run = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; setSyncing(true);
    try {
      const snap = ref.current;
      for (const id of snap.dirty.sessions) {
        const row = ref.current.sessions.find((s) => s.id === id);
        if (!row) { update((s) => ({ ...s, dirty: { ...s.dirty, sessions: s.dirty.sessions.filter((x) => x !== id) } })); continue; }
        try { await data.psSaveSession(row); update((s) => ({ ...s, dirty: { ...s.dirty, sessions: s.dirty.sessions.filter((x) => x !== id) } })); }
        catch (e) {
          if (isNetworkError(e)) throw e;
          rejected.current(`${e instanceof Error ? e.message : 'Sesi PS ditolak server.'} Sewanya tidak jadi dicatat.`, row.parts.flatMap((p) => (p.lineId && !p.paid ? [p.lineId] : [])));
          update((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id), dirty: { ...s.dirty, sessions: s.dirty.sessions.filter((x) => x !== id) } }));
        }
      }
      for (const id of ref.current.dirty.bookings) {
        const row = ref.current.bookings.find((b) => b.id === id);
        if (!row) { update((s) => ({ ...s, dirty: { ...s.dirty, bookings: s.dirty.bookings.filter((x) => x !== id) } })); continue; }
        try { await data.psSaveBooking(row); update((s) => ({ ...s, dirty: { ...s.dirty, bookings: s.dirty.bookings.filter((x) => x !== id) } })); }
        catch (e) {
          if (isNetworkError(e)) throw e;
          rejected.current(`Booking ${row.name}: ${e instanceof Error ? e.message : 'ditolak server.'}`, [row.id]);
          update((s) => ({ ...s, bookings: s.bookings.filter((x) => x.id !== id), dirty: { ...s.dirty, bookings: s.dirty.bookings.filter((x) => x !== id) } }));
        }
      }
      const from = new Date(Date.now() - 24 * 3600000), to = new Date(Date.now() + 7 * 24 * 3600000);
      const board = await data.psBoard({ from: from.toISOString(), to: to.toISOString() });
      update((s) => mergeBoard(s, board, { from, to }));
      const ask = billIdsToCheck(ref.current);
      try { const found = ask.length ? await data.psBills({ ids: ask }) : []; update((s) => applyBills(s, ask, found)); }
      catch (e) { if (isNetworkError(e)) throw e; /* nota tidak terbaca: jadwal tetap tersinkron */ }
      setLastSync(new Date()); setError(false);
    } catch { setError(true); }
    finally { busy.current = false; setSyncing(false); }
  }, [data, update]);

  const dirtyCount = state.dirty.sessions.length + state.dirty.bookings.length;
  useEffect(() => { if (!enabled) return; void run(); const t = setInterval(() => void run(), 15000); return () => clearInterval(t); }, [run, enabled]);
  useEffect(() => { if (enabled && dirtyCount > 0) void run(); }, [dirtyCount, run, enabled]);
  return { syncing, lastSync, error, syncNow: () => void run() };
}

/** Jam tablet yang diperbarui tiap `ms` milidetik. */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export interface PsAlert { key: string; text: string; tone: 'danger' | 'warning' | 'info' }
/** Hal yang perlu diperhatikan kasir sekarang: lewat waktu, hampir habis, sewa tanpa tagihan, dan booking yang segera datang. */
export function psAlerts(stations: readonly { tableId: string; name: string; isMaintenance: boolean }[], st: PsState, cart: ReadonlySet<string>, now: Date, tz: string): PsAlert[] {
  const out: PsAlert[] = [];
  for (const s of stations) {
    const i = boardInfo(s.tableId, s.isMaintenance, st, now);
    if (i.session) {
      const mins = Math.max(1, Math.ceil((i.seconds ?? 0) / 60));
      // jam selesai ikut di kunci: setelah ditambah waktu, peringatan berikutnya muncul lagi
      if (i.state === 'lewat') out.push({ key: `lewat-${i.session.id}-${i.session.endsAt}`, tone: 'danger', text: `${s.name} lewat waktu ${mins} menit` });
      else if (i.state === 'menit-terakhir' && !i.waiting) out.push({ key: `habis-${i.session.id}-${i.session.endsAt}`, tone: 'warning', text: `${s.name} habis ${mins} menit lagi` });
      if (sessionBilling(i.session, st, cart).state === 'belum-ditagih') out.push({ key: `tagih-${i.session.id}`, tone: 'danger', text: `${s.name} berjalan tanpa tagihan` });
    }
    const left = i.booking ? new Date(i.booking.startAt).getTime() - now.getTime() : Infinity;
    if (i.booking && left <= 15 * 60000 && left > -30 * 60000) {
      const at = new Intl.DateTimeFormat('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(i.booking.startAt)).replace(':', '.');
      out.push({ key: `booking-${i.booking.id}`, tone: i.session ? 'danger' : 'info', text: `Booking ${i.booking.name} di ${s.name} jam ${at}${i.session ? ', konsol masih dipakai' : ''}` });
    }
  }
  const rank = { danger: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
