import { describe, expect, it } from 'vitest';
import { billFor, buildPsReport, createFakeData, freePsLineId, isPsLineName, nextPsLineId, psBillTotal, psLineIds, psLineKey, psReportCsv, splitByItem, type PsBill, type PsBookingRow, type PsSessionRow } from '../src';

const ID = '9f000000-0000-4000-8000-000000000001';
const bill = (lineId: string, status: PsBill['status'], amount = 10000): PsBill => ({ lineId, orderId: `o-${status}`, orderNumber: 'N', status, amount });
const at = (h: string) => new Date(`2026-12-18T${h}:00+07:00`).toISOString();

describe('nomor baris tagihan PS', () => {
  it('satu keluarga berisi delapan nomor berbeda dengan kunci yang sama', () => {
    const ids = psLineIds(ID);
    expect(new Set(ids).size).toBe(8);
    expect(ids[0]).toBe(ID);
    expect(new Set(ids.map(psLineKey)).size).toBe(1);
    expect(ids.every((i) => /^[0-9a-f]{8}-/.test(i))).toBe(true);
    expect(psLineKey('1f000000-0000-4000-8000-000000000001')).not.toBe(psLineKey(ID));
  });
  it('nota dibatalkan: tidak dihitung, dan penagihan ulang memakai nomor lain', () => {
    expect(billFor(ID, [bill(ID, 'void')])).toBeNull();
    expect(freePsLineId(ID, [bill(ID, 'void')])).toBe(nextPsLineId(ID));
    expect(billFor(ID, [bill(ID, 'void'), bill(nextPsLineId(ID), 'paid')])!.status).toBe('paid');
  });
  it('nama baris PS dikenali, item bebas biasa tidak', () => {
    expect(isPsLineName('Sewa PS5 1 · 2 jam')).toBe(true);
    expect(isPsLineName('Booking PS4-1 · Paket 3 jam')).toBe(true);
    expect(isPsLineName('Sewa proyektor')).toBe(false);
  });
  it('pisah item memindahkan baris dengan nomor sekeluarga', () => {
    const r = splitByItem([{ id: ID, qty: 1, unitPrice: 1 }, { id: 'x', qty: 1, unitPrice: 1 }], { [ID]: 1 }, (l) => nextPsLineId(l.id));
    expect(psLineKey(r.paid[0]!.id)).toBe(psLineKey(ID));
  });
});

describe('total dan laporan PS', () => {
  it('total yang disampaikan ke pelanggan sama dengan nota (termasuk pajak)', async () => {
    const ctx = await createFakeData().getContext();
    const tax = ctx.taxes[0]!.rate;
    expect(psBillTotal(25000, ctx)).toBe(25000 + Math.round((25000 * tax) / 100));
    expect(psBillTotal(0, ctx)).toBe(0);
  });
  const ses = (o: Partial<PsSessionRow>): PsSessionRow => ({ id: 's1', tableId: 't1', pressedAt: at('13:55'), billableStart: at('14:00'), endsAt: at('16:00'), parts: [{ label: '2 jam', minutes: 120, price: 20000, lineId: ID }], total: 20000, paid: false, status: 'finished', finishedAt: at('15:30'), rev: 2, ...o });
  const book = (o: Partial<PsBookingRow>): PsBookingRow => ({ id: '2f000000-0000-4000-8000-00000000000b', tableId: 't2', name: 'Rudi', startAt: at('19:00'), durationMinutes: 60, label: '1 jam', price: 7000, paid: true, status: 'active', expiresAt: at('18:00'), rev: 1, ...o });
  const stations = [{ tableId: 't1', name: 'PS5-1' }, { tableId: 't2', name: 'PS4-1' }];
  const build = (sessions: PsSessionRow[], bookings: PsBookingRow[], bills: PsBill[]) => buildPsReport({ sessions, bookings, bills, stations, tz: 'Asia/Jakarta', now: new Date(at('20:00')) });

  it('pendapatan dari nota lunas, jam main sampai selesai sebenarnya', () => {
    const r = build([ses({})], [book({})], [bill(ID, 'paid', 20000), bill(book({}).id, 'paid', 7000)]);
    expect(r).toMatchObject({ paid: 27000, unpaid: 0, sessions: 1, minutes: 90, issues: [] });
    expect(r.byHour[14]).toBe(90);
    expect(psReportCsv(r).split('\n')[1]).toBe('PS5-1,1,1.5,20000,0');
  });
  it('booking yang sudah dimainkan tidak dihitung dua kali', () => {
    const b = book({ status: 'started', tableId: 't1' });
    const r = build([ses({ parts: [{ label: '1 jam', minutes: 60, price: 7000, lineId: b.id }], total: 7000 })], [b], [bill(b.id, 'paid', 7000)]);
    expect(r.paid).toBe(7000);
    expect(r.bookings.played).toBe(1);
  });
  it('kebocoran muncul sebagai hal yang perlu diperiksa; sewa batal diabaikan', () => {
    const r = build([ses({}), ses({ id: 's2', parts: [], total: 0 })], [book({})], []);
    expect(r.sessions).toBe(1);
    expect(r.issues.map((i) => i.kind).sort()).toEqual(['booking-tanpa-nota', 'sewa-belum-ditagih']);
    expect(build([ses({})], [], [bill(ID, 'open', 20000)]).issues[0]).toMatchObject({ kind: 'sewa-belum-dibayar', orderNumber: 'N' });
  });
});

describe('data contoh PS', () => {
  it('riwayat, nota, dan laporan tersambung lewat DataLayer', async () => {
    const data = createFakeData({ psDemo: true, psHistoryDemo: true });
    const n = Date.now(), iso = (d: number) => new Date(n + d * 86400000).toISOString();
    const [board, bills, stations] = await Promise.all([data.psHistory({ from: iso(-7), to: iso(7) }), data.psBills({ from: iso(-60), to: iso(3) }), data.listPsStations()]);
    const r = buildPsReport({ ...board, bills, stations, tz: 'Asia/Jakarta', now: new Date(n) });
    expect(r.paid).toBe(65000); // dua sewa lunas + satu booking lunas
    expect(r.issues.map((i) => i.kind).sort()).toEqual(['booking-tanpa-nota', 'sewa-belum-dibayar', 'sewa-belum-ditagih']);
    expect(r.bookings).toMatchObject({ total: 4, upcoming: 3, expired: 1 });
  });
});
