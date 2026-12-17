'use client';

import { useMemo, useState } from 'react';
import { billFor, formatRp, psBillTotal, psLineIds, type PsBill, type PsBookingRow } from '@cgpos/shared';
import { useData } from '@/lib/data';
import { useAsync } from '@/lib/use-async';
import { ErrorBox, PageHeader } from '@/components/page';

type Tab = 'mendatang' | 'riwayat';
const DAY = 86400000;
const STATUS: Record<PsBookingRow['status'], string> = { active: 'Belum main', started: 'Sudah main', cancelled: 'Dibatalkan', expired: 'Hangus' };
const endOf = (b: PsBookingRow) => new Date(b.startAt).getTime() + b.durationMinutes * 60000;

export default function PsBookingsPage() {
  const data = useData();
  const [tab, setTab] = useState<Tab>('mendatang');
  const state = useAsync(async () => {
    const now = Date.now(), iso = (t: number) => new Date(t).toISOString();
    const [ctx, stations, board] = await Promise.all([
      data.getContext(), data.listPsStations(),
      data.psHistory(tab === 'mendatang' ? { from: iso(now - DAY), to: iso(now + 366 * DAY) } : { from: iso(now - 30 * DAY), to: iso(now) }),
    ]);
    const sorted = [...board.bookings].sort((a, b) => a.startAt.localeCompare(b.startAt));
    const bookings = tab === 'mendatang' ? sorted.filter((b) => b.status === 'active' && endOf(b) > now) : sorted.filter((b) => b.status !== 'active' || endOf(b) <= now).reverse();
    const bills: PsBill[] = bookings.length ? await data.psBills({ ids: bookings.flatMap((b) => psLineIds(b.id)) }) : [];
    return { ctx, names: new Map(stations.map((s) => [s.tableId, s.name])), bookings, bills };
  }, [data, tab]);
  const tz = state.status === 'ready' ? state.data.ctx.timezone : 'Asia/Jakarta';
  const when = useMemo(() => new Intl.DateTimeFormat('id-ID', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }), [tz]);

  function payment(b: PsBookingRow, bills: PsBill[]) {
    const bill = billFor(b.id, bills);
    if (bill?.status === 'paid') return <><span className="cg-badge cg-badge--success">Lunas</span><span className="block text-xs text-text-muted">Nota {bill.orderNumber}</span></>;
    if (bill) return <><span className="cg-badge cg-badge--warning">Nota belum dibayar</span><span className="block text-xs text-text-muted">Nota {bill.orderNumber}</span></>;
    if (b.paid && b.price > 0) return <><span className="cg-badge cg-badge--warning">Belum tercatat di kasir</span><span className="block text-xs text-text-muted">Ditandai lunas tanpa nota</span></>;
    return <span className="text-sm text-text-muted">{b.status === 'active' ? `Menunggu sampai ${when.format(new Date(b.expiresAt))}` : 'Tidak dibayar'}</span>;
  }

  return (
    <div className="space-y-24 max-w-full">
      <PageHeader title="Booking PS" subtitle="Booking dibuat dan dibayar dari kasir (tampilan PS) atau aplikasi karyawan. Halaman ini untuk memantau." />
      <div className="cg-tabs" role="tablist" aria-label="Booking">
        {([['mendatang', 'Mendatang'], ['riwayat', '30 hari terakhir']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="cg-tab" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {state.status === 'loading' && <div className="grid gap-8" aria-busy="true" aria-label="Memuat data">{[0, 1, 2].map((i) => <div key={i} className="cg-skeleton h-48" />)}</div>}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={state.reload} />}
      {state.status === 'ready' && state.data.bookings.length === 0 && (
        <div className="cg-empty"><p><strong>{tab === 'mendatang' ? 'Belum ada booking mendatang.' : 'Tidak ada booking dalam 30 hari terakhir.'}</strong></p><p className="text-text-muted">Kasir membuat booking dengan mengetuk konsol di tampilan PS, lalu Booking.</p></div>
      )}
      {state.status === 'ready' && state.data.bookings.length > 0 && (
        <div className="cg-data-wrap min-w-0"><table className="cg-data" aria-label="Daftar booking PS">
          <thead><tr><th>Waktu</th><th>Konsol</th><th>Pemesan</th><th>Paket</th><th className="text-right">Total dengan pajak</th><th>Pembayaran</th><th>Status</th></tr></thead>
          <tbody>{state.data.bookings.map((b) => (
            <tr key={b.id}>
              <td>{when.format(new Date(b.startAt))}</td><td>{state.data.names.get(b.tableId) ?? 'Konsol dihapus'}</td>
              <td>{b.name}{b.phone && <span className="block text-xs text-text-muted">{b.phone}</span>}</td><td>{b.label}</td>
              <td className="text-right cg-num">{formatRp(psBillTotal(b.price, state.data.ctx))}</td><td>{payment(b, state.data.bills)}</td><td>{STATUS[b.status]}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
