'use client';

import { useMemo } from 'react';
import { Download } from 'lucide-react';
import { buildPsReport, formatRp, psReportCsv, type PsReportIssueKind } from '@cgpos/shared';
import { useData } from '@/lib/data';
import { useAsync } from '@/lib/use-async';
import { useRange } from '@/lib/use-range';
import { downloadCsvWithHistory } from '@/lib/export';
import { ErrorBox, PageHeader } from '@/components/page';
import { RangePicker } from '@/components/range-picker';

const DAY = 86400000;
const hours = (m: number) => `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(m / 60)} jam`;
const ISSUE: Record<PsReportIssueKind, { label: string; action: string }> = {
  'sewa-belum-ditagih': { label: 'Sewa tidak masuk nota', action: 'Tagih dari konsolnya, atau tanyakan kasir yang bertugas' },
  'sewa-belum-dibayar': { label: 'Sewa selesai, nota belum dibayar', action: 'Bayar atau batalkan notanya di Daftar Order' },
  'booking-tanpa-nota': { label: 'Booking ditandai lunas tanpa nota', action: 'Di kasir: buka bookingnya, tekan Catat ke kasir' },
};

export default function PsReportPage() {
  const data = useData();
  const ctx = useAsync(() => data.getContext(), [data]);
  const tz = ctx.status === 'ready' ? ctx.data.timezone : 'Asia/Jakarta';
  const { value, setValue, range, today } = useRange(tz);
  const raw = useAsync(async () => {
    const shift = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * DAY).toISOString();
    // booking bisa dibayar jauh sebelum dimainkan, jadi notanya dicari sampai 60 hari sebelum rentang
    const [stations, board, bills] = await Promise.all([
      data.listPsStations(), data.psHistory({ from: range.from, to: range.to }), data.psBills({ from: shift(range.from, -60), to: shift(range.to, 3) }),
    ]);
    return { stations, sessions: board.sessions, bookings: board.bookings, bills };
  }, [data, range.from, range.to]);
  const loaded = raw.status === 'ready' ? raw.data : null;
  const report = useMemo(() => (loaded ? buildPsReport({ ...loaded, tz, now: new Date() }) : null), [loaded, tz]);
  const empty = !!report && report.sessions === 0 && report.bookings.total === 0;
  const peak = report ? Math.max(1, ...report.byHour) : 1;
  const when = new Intl.DateTimeFormat('id-ID', { timeZone: tz, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

  function downloadCsv() {
    if (!report || empty) return;
    downloadCsvWithHistory({
      fileName: `laporan-ps-${range.label.replace(/\s+/g, '_')}.csv`, csvContent: psReportCsv(report),
      reportName: 'Laporan PS', period: range.label, rowCount: report.stations.length, sourceUrl: '/ps/laporan',
    });
  }

  return (
    <div className="min-w-0">
      <PageHeader title="Laporan PS" subtitle={`Pendapatan, jam main, dan booking · ${range.label}`}
        actions={<button type="button" className="cg-btn cg-btn--secondary" disabled={!report || empty} onClick={downloadCsv}><Download className="cg-icon" aria-hidden /> Unduh CSV</button>} />
      <RangePicker value={value} today={today} onChange={setValue} />
      {raw.status === 'error' && <ErrorBox message={raw.message} onRetry={raw.reload} />}
      {raw.status === 'loading' && <div className="grid gap-8" aria-busy="true" aria-label="Memuat data">{[0, 1, 2].map((i) => <div key={i} className="cg-skeleton h-48" />)}</div>}
      {empty && <div className="cg-empty"><p><strong>Belum ada sewa PS pada rentang ini.</strong></p><p className="text-text-muted">Sewa tercatat saat kasir menekan Mulai sewa di tampilan PS.</p></div>}
      {report && !empty && (
        <div className="grid gap-24">
          <dl className="grid gap-12 m-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {[
              ['Pendapatan lunas', formatRp(report.paid)], ['Belum dibayar', formatRp(report.unpaid)], ['Jumlah sewa', String(report.sessions)],
              ['Jam main', hours(report.minutes)], ['Rata-rata per sewa', report.sessions ? hours(report.minutes / report.sessions) : '0 jam'],
            ].map(([l, v]) => <div key={l} className="cg-card p-16"><dt className="text-sm text-text-muted">{l}</dt><dd className="m-0 text-lg font-bold cg-num">{v}</dd></div>)}
          </dl>
          {report.issues.length > 0 && (
            <section className="min-w-0" aria-labelledby="ps-periksa">
              <h2 id="ps-periksa" className="text-lg font-semibold mb-8">Perlu diperiksa ({report.issues.length})</h2>
              <div className="cg-data-wrap min-w-0"><table className="cg-data" aria-label="Sewa dan booking yang perlu diperiksa">
                <thead><tr><th>Waktu</th><th>Konsol</th><th>Atas nama</th><th>Masalah</th><th className="text-right">Nilai</th></tr></thead>
                <tbody>{report.issues.map((i) => (
                  <tr key={i.id}><td>{when.format(new Date(i.at))}</td><td>{i.name}</td><td>{i.who}</td>
                    <td>{ISSUE[i.kind].label}{i.orderNumber ? ` (${i.orderNumber})` : ''}<span className="block text-xs text-text-muted">{ISSUE[i.kind].action}</span></td>
                    <td className="text-right cg-num">{formatRp(i.amount)}</td></tr>
                ))}</tbody>
              </table></div>
            </section>
          )}
          <section className="min-w-0" aria-labelledby="ps-konsol">
            <h2 id="ps-konsol" className="text-lg font-semibold mb-8">Per konsol</h2>
            <div className="cg-data-wrap min-w-0"><table className="cg-data" aria-label="Pendapatan per konsol">
              <thead><tr><th>Konsol</th><th className="text-right">Sewa</th><th className="text-right">Jam main</th><th className="text-right">Pendapatan lunas</th><th className="text-right">Belum dibayar</th></tr></thead>
              <tbody>{report.stations.map((s) => (
                <tr key={s.tableId}><td>{s.name}</td><td className="text-right cg-num">{s.sessions}</td><td className="text-right cg-num">{hours(s.minutes)}</td><td className="text-right cg-num">{formatRp(s.paid)}</td><td className="text-right cg-num">{formatRp(s.unpaid)}</td></tr>
              ))}</tbody>
              <tfoot><tr><th>Jumlah</th><th className="text-right cg-num">{report.sessions}</th><th className="text-right cg-num">{hours(report.minutes)}</th><th className="text-right cg-num">{formatRp(report.paid)}</th><th className="text-right cg-num">{formatRp(report.unpaid)}</th></tr></tfoot>
            </table></div>
          </section>
          <div className="grid gap-24 grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
            <section className="min-w-0" aria-labelledby="ps-jam">
              <h2 id="ps-jam" className="text-lg font-semibold mb-8">Jam main menurut jam mulai</h2>
              <ul className="m-0 p-0 list-none grid gap-8">{report.byHour.map((m, h) => ({ m, h })).filter((x) => x.m > 0).map(({ m, h }) => (
                <li key={h} className="grid items-center gap-8 grid-cols-[48px_minmax(0,1fr)_72px]">
                  <span className="text-sm cg-num">{String(h).padStart(2, '0')}.00</span>
                  <span className="block h-12 rounded bg-border" role="presentation"><span className="block h-full rounded bg-accent" style={{ width: `${Math.round((m / peak) * 100)}%` }} /></span>
                  <span className="text-right text-sm cg-num">{hours(m)}</span>
                </li>
              ))}</ul>
            </section>
            <section className="min-w-0" aria-labelledby="ps-book">
              <h2 id="ps-book" className="text-lg font-semibold mb-8">Booking</h2>
              <dl className="m-0 grid gap-8">{([
                ['Semua booking', report.bookings.total], ['Sudah main', report.bookings.played], ['Belum main', report.bookings.upcoming], ['Dibatalkan', report.bookings.cancelled], ['Hangus karena belum dibayar', report.bookings.expired],
              ] as const).map(([l, v]) => <div key={l} className="flex justify-between gap-12"><dt className="text-text-muted">{l}</dt><dd className="m-0 font-semibold cg-num">{v}</dd></div>)}</dl>
            </section>
          </div>
          <p className="text-sm text-text-muted m-0">Pendapatan dihitung menurut tanggal main, dari nota yang lunas, tanpa pajak dan sebelum potongan nota atau refund. Uang ini sudah termasuk di Laporan Penjualan, jadi jangan dijumlahkan dua kali.</p>
        </div>
      )}
    </div>
  );
}
