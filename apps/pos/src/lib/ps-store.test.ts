import { describe, expect, it } from 'vitest';
import { nextPsLineId, psLineKey, type PsBoard, type PsChoice } from '@cgpos/shared';
import { EMPTY_PS_STATE, addBooking, applyBills, boardInfo, bookingBilling, cancelBooking, cancelPart, extendSession, finishSession, markBookingPaid, mergeBoard, noteOrder, pruneState, psAlerts, sessionBilling, startSession } from './ps-store';

const TZ = 'Asia/Jakarta';
const at = (hhmm: string) => new Date(`2026-11-17T${hhmm}:00+07:00`);
const dur = (minutes: number): PsChoice => ({ kind: 'duration', minutes });
const start = (now: Date, minutes = 60, table = 't1') => startSession(EMPTY_PS_STATE, { tableId: table, choice: dur(minutes), label: `${minutes} menit`, price: 10000, graceMinutes: 5, tz: TZ, now });
const range = { from: at('00:00'), to: new Date(at('00:00').getTime() + 7 * 86400000) };

describe('sesi PS di tablet', () => {
  it('mulai 15.21: dihitung 15.26 sampai 16.26, masuk antrean kirim', () => {
    const st = start(at('15:21'));
    const s = st.sessions[0]!;
    expect(s.billableStart).toBe(at('15:26').toISOString());
    expect(s.endsAt).toBe(at('16:26').toISOString());
    expect(s.total).toBe(10000);
    expect(s.rev).toBe(1);
    expect(st.dirty.sessions).toEqual([s.id]);
  });
  it('satu station tidak bisa disewa dua kali', () => {
    const st = start(at('15:21'));
    expect(() => startSession(st, { tableId: 't1', choice: dur(60), label: 'x', price: 1, graceMinutes: 5, tz: TZ, now: at('15:30') })).toThrow(/sedang disewa/);
  });
  it('status kartu: persiapan, berjalan, menit terakhir, lewat waktu', () => {
    const st = start(at('15:21'));
    expect(boardInfo('t1', false, st, at('15:23'))).toMatchObject({ state: 'aktif', waiting: true });
    expect(boardInfo('t1', false, st, at('15:40'))).toMatchObject({ state: 'aktif', waiting: false });
    expect(boardInfo('t1', false, st, at('16:20')).state).toBe('menit-terakhir');
    expect(boardInfo('t1', false, st, at('16:35'))).toMatchObject({ state: 'lewat', seconds: 540 });
    expect(boardInfo('t2', false, st, at('16:35')).state).toBe('kosong');
    expect(boardInfo('t1', true, EMPTY_PS_STATE, at('16:35')).state).toBe('perawatan');
  });
  it('tambah waktu menyambung dan menaikkan rev', () => {
    const st = start(at('15:21'));
    const id = st.sessions[0]!.id;
    const a = extendSession(st, id, { minutes: 30, label: '+30', price: 5000, now: at('16:00') }).sessions[0]!;
    expect(a.endsAt).toBe(at('16:56').toISOString());
    expect(a.total).toBe(15000);
    expect(a.rev).toBe(2);
    const b = extendSession(st, id, { minutes: 30, label: '+30', price: 5000, now: at('16:40') }).sessions[0]!;
    expect(b.endsAt).toBe(at('17:10').toISOString());
  });
  it('selesai: sesi tetap ada (untuk jadwal) tetapi station kosong lagi', () => {
    const st = start(at('15:21'));
    const done = finishSession(st, st.sessions[0]!.id, at('16:00'));
    expect(done.sessions[0]).toMatchObject({ status: 'finished', rev: 2, finishedAt: at('16:00').toISOString() });
    expect(boardInfo('t1', false, done, at('16:01')).state).toBe('kosong');
    expect(() => startSession(done, { tableId: 't1', choice: dur(30), label: 'x', price: 1, graceMinutes: 0, tz: TZ, now: at('16:05') })).not.toThrow();
  });
});

describe('booking PS', () => {
  const book = (st = EMPTY_PS_STATE, startHm = '19:00') => addBooking(st, { tableId: 't1', name: 'Budi', phone: '0812', startAt: at(startHm).toISOString(), durationMinutes: 120, label: '2 jam', price: 20000, now: at('15:00'), expiryMinutes: 120 });
  it('booking tampil di kartu dan bentrok ditolak', () => {
    const st = book();
    expect(boardInfo('t1', false, st, at('18:05'))).toMatchObject({ state: 'booking' });
    expect(() => book(st, '20:00')).toThrow(/sudah dibooking/);
    expect(() => book(st, '21:00')).not.toThrow();
  });
  it('booking tidak boleh menimpa sesi yang masih berjalan', () => {
    const running = start(at('18:00'), 120);
    expect(() => book(running, '19:00')).toThrow(/sedang dipakai/);
    expect(() => book(running, '20:30')).not.toThrow();
  });
  it('belum lunas melewati batas = hangus (disinkronkan), lunas bertahan, batal tidak tampil', () => {
    const st = book();
    const gone = pruneState(st, at('17:01'));
    expect(gone.bookings[0]!.status).toBe('expired');
    expect(gone.dirty.bookings).toContain(st.bookings[0]!.id);
    expect(pruneState(markBookingPaid(st, st.bookings[0]!.id), at('17:01')).bookings[0]!.status).toBe('active');
    expect(boardInfo('t1', false, cancelBooking(st, st.bookings[0]!.id), at('15:00')).state).toBe('kosong');
  });
  it('memulai sewa di station yang dibooking menandai booking itu started', () => {
    const st = book(EMPTY_PS_STATE, '15:10');
    const next = startSession(st, { tableId: 't1', choice: dur(60), label: 'x', price: 1, graceMinutes: 5, tz: TZ, now: at('15:05') });
    expect(next.bookings[0]).toMatchObject({ status: 'started', rev: 2 });
    expect(next.dirty.bookings).toHaveLength(1);
  });
});

describe('tagihan PS dibaca dari nota', () => {
  const L1 = '1a000000-0000-4000-8000-000000000001', L2 = '2b000000-0000-4000-8000-000000000002';
  const NONE: ReadonlySet<string> = new Set();
  const run = () => startSession(EMPTY_PS_STATE, { tableId: 't1', choice: dur(60), label: '1 jam', price: 10000, graceMinutes: 5, tz: TZ, now: at('15:21'), lineId: L1 });
  const order = (ids: string[], id = 'o1') => ({ id, number: 'N-1', items: ids.map((x) => ({ id: x, productId: 'c', name: 'Sewa PS5 1 · 1 jam', qty: 1, unitPrice: 10000, lineTotal: 10000 })) });

  it('keranjang, nota tersimpan, lunas', () => {
    const st = run(), s = () => st.sessions[0]!;
    expect(sessionBilling(s(), st, new Set([psLineKey(L1)])).state).toBe('di-keranjang');
    expect(sessionBilling(s(), st, NONE)).toMatchObject({ state: 'belum-ditagih', missing: [{ lineId: L1 }] });
    const open = noteOrder(st, order([L1]), 'open');
    expect(sessionBilling(open.sessions[0]!, open, NONE)).toMatchObject({ state: 'tersimpan', orderNumber: 'N-1' });
    const paid = noteOrder(open, order([L1]), 'paid');
    expect(paid.sessions[0]).toMatchObject({ paid: true, rev: 2 });
    expect(paid.dirty.sessions).toHaveLength(1);
    expect(sessionBilling(paid.sessions[0]!, paid, NONE).state).toBe('lunas');
  });
  it('baris dihapus dari nota tersimpan atau notanya dibatalkan: kembali belum ditagih', () => {
    const open = noteOrder(run(), order([L1]), 'open');
    const dropped = noteOrder(open, order([]), 'open');
    expect(sessionBilling(dropped.sessions[0]!, dropped, NONE).state).toBe('belum-ditagih');
    const voided = applyBills(open, [L1], [{ lineId: L1, orderId: 'o1', orderNumber: 'N-1', status: 'void', amount: 10000 }]);
    expect(sessionBilling(voided.sessions[0]!, voided, NONE).state).toBe('belum-ditagih');
  });
  it('baris yang dipindah ke nota lain (pisah item) tetap dikenali', () => {
    const st = applyBills(run(), [L1], [{ lineId: nextPsLineId(L1), orderId: 'o2', orderNumber: 'N-2', status: 'paid', amount: 10000 }]);
    expect(st.sessions[0]!.paid).toBe(true);
  });
  it('tambah waktu setelah lunas: hanya bagian baru yang belum ditagih', () => {
    const paid = noteOrder(run(), order([L1]), 'paid');
    const ext = extendSession(paid, paid.sessions[0]!.id, { minutes: 30, label: '30 menit', price: 5000, now: at('16:00'), lineId: L2 });
    expect(ext.sessions[0]!.paid).toBe(false);
    expect(sessionBilling(ext.sessions[0]!, ext, NONE).missing.map((p) => p.lineId)).toEqual([L2]);
  });
  it('batal: tambah waktu ditarik kembali, bagian terakhir membatalkan sewa', () => {
    const st = run();
    const ext = extendSession(st, st.sessions[0]!.id, { minutes: 30, label: '30 menit', price: 5000, now: at('16:00'), lineId: L2 });
    const back = cancelPart(ext, L2, at('16:01'));
    expect(back.sessions[0]).toMatchObject({ total: 10000, status: 'running', endsAt: at('16:26').toISOString() });
    const gone = cancelPart(back, L1, at('16:02'));
    expect(gone.sessions[0]).toMatchObject({ status: 'finished', total: 0, parts: [] });
    expect(boardInfo('t1', false, gone, at('16:02')).state).toBe('kosong');
  });
  it('booking lunas hanya lewat nota; ditandai lunas di aplikasi = belum tercatat di kasir', () => {
    const st = addBooking(EMPTY_PS_STATE, { tableId: 't1', name: 'Budi', phone: '', startAt: at('19:00').toISOString(), durationMinutes: 60, label: '1 jam', price: 10000, now: at('15:00'), expiryMinutes: 120 });
    const id = st.bookings[0]!.id;
    expect(bookingBilling(st.bookings[0]!, st, NONE).state).toBe('belum-bayar');
    const remote = applyBills(markBookingPaid(st, id), [id], []);
    expect(bookingBilling(remote.bookings[0]!, remote, NONE).state).toBe('belum-dicatat');
    const paid = noteOrder(st, order([id]), 'paid');
    expect(paid.bookings[0]!.paid).toBe(true);
    expect(bookingBilling(paid.bookings[0]!, applyBills(paid, [], []), NONE).state).toBe('lunas');
  });
  it('uang masuk setelah booking hangus: booking hidup lagi', () => {
    const st = addBooking(EMPTY_PS_STATE, { tableId: 't1', name: 'Budi', phone: '', startAt: at('19:00').toISOString(), durationMinutes: 60, label: '1 jam', price: 10000, now: at('15:00'), expiryMinutes: 60 });
    const late = noteOrder(pruneState(st, at('16:30')), order([st.bookings[0]!.id]), 'paid');
    expect(late.bookings[0]).toMatchObject({ status: 'active', paid: true });
  });
  it('booking besok tidak mengunci kartu hari ini', () => {
    const st = addBooking(EMPTY_PS_STATE, { tableId: 't1', name: 'Budi', phone: '', startAt: new Date(at('19:00').getTime() + 86400000).toISOString(), durationMinutes: 60, label: '1 jam', price: 10000, now: at('15:00'), expiryMinutes: 120 });
    expect(boardInfo('t1', false, st, at('18:30'))).toMatchObject({ state: 'kosong', booking: { name: 'Budi' } });
  });
  it('peringatan: lewat waktu, tanpa tagihan, booking segera datang', () => {
    const st = addBooking(run(), { tableId: 't1', name: 'Rudi', phone: '', startAt: at('16:40').toISOString(), durationMinutes: 60, label: '1 jam', price: 1, now: at('15:30'), expiryMinutes: 120 });
    const list = psAlerts([{ tableId: 't1', name: 'PS5 1', isMaintenance: false }], st, NONE, at('16:30'), TZ);
    expect(list.map((a) => a.key.split('-')[0]).sort()).toEqual(['booking', 'lewat', 'tagih']);
    expect(list.find((a) => a.key.startsWith('lewat'))!.text).toBe('PS5 1 lewat waktu 4 menit');
  });
});

describe('gabung jadwal dari server', () => {
  const synced = (st: ReturnType<typeof start>) => ({ ...st, dirty: { sessions: [], bookings: [] } });
  it('catatan belum terkirim tidak ditimpa server; yang sudah terkirim ditimpa rev lebih besar', () => {
    const st = start(at('15:21'));
    const id = st.sessions[0]!.id;
    const board: PsBoard = { sessions: [{ ...st.sessions[0]!, total: 99000, rev: 5 }], bookings: [] };
    expect(mergeBoard(st, board, range).sessions[0]!.total).toBe(10000); // masih dirty
    expect(mergeBoard(synced(st), board, range).sessions.find((s) => s.id === id)!.total).toBe(99000);
  });
  it('sesi dan booking dari tablet atau aplikasi lain ditambahkan', () => {
    const board: PsBoard = {
      sessions: [{ id: 'x', tableId: 't2', pressedAt: at('14:00').toISOString(), billableStart: at('14:05').toISOString(), endsAt: at('15:05').toISOString(), parts: [], total: 1000, paid: false, status: 'running', rev: 1 }],
      bookings: [{ id: 'y', tableId: 't3', name: 'Lina', startAt: at('16:00').toISOString(), durationMinutes: 120, label: '2 jam', price: 24000, paid: true, status: 'active', expiresAt: at('15:00').toISOString(), rev: 1 }],
    };
    const m = mergeBoard(EMPTY_PS_STATE, board, range);
    expect(m.sessions.map((s) => s.id)).toEqual(['x']);
    expect(m.bookings.map((b) => b.id)).toEqual(['y']);
  });
  it('booking aktif yang sudah tidak ada di server (dibatalkan di tempat lain) dibuang, kecuali belum terkirim', () => {
    const st = synced(addBooking(EMPTY_PS_STATE, { tableId: 't1', name: 'Budi', phone: '', startAt: at('19:00').toISOString(), durationMinutes: 60, label: '1 jam', price: 1, now: at('15:00'), expiryMinutes: 120 }));
    expect(mergeBoard(st, { sessions: [], bookings: [] }, range).bookings).toHaveLength(0);
    const dirty = addBooking(EMPTY_PS_STATE, { tableId: 't1', name: 'Budi', phone: '', startAt: at('19:00').toISOString(), durationMinutes: 60, label: '1 jam', price: 1, now: at('15:00'), expiryMinutes: 120 });
    expect(mergeBoard(dirty, { sessions: [], bookings: [] }, range).bookings).toHaveLength(1);
  });
});
