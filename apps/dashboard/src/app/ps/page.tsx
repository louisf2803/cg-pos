'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircle2, Circle, Gamepad2, Plus } from 'lucide-react';
import { formatRp, type PsStation } from '@cgpos/shared';
import { useData } from '@/lib/data';
import { useAsync } from '@/lib/use-async';
import { ErrorBox, PageHeader } from '@/components/page';
import { StationDialog } from '@/components/ps/forms';

export default function PsConsolesPage() {
  const data = useData();
  const [edit, setEdit] = useState<PsStation | 'new' | null>(null);
  const [notice, setNotice] = useState('');
  const state = useAsync(async () => {
    const [stations, floors, packages, outlet] = await Promise.all([data.listPsStations(), data.listFloors(), data.listPsPackages(), data.getOutletSettings()]);
    return { stations, floors, packages, hasBank: !!(outlet.info.bankName && outlet.info.bankAccountNumber) };
  }, [data]);
  const ready = state.status === 'ready' ? state.data : null;
  const priced = !!ready && ready.stations.length > 0 && ready.stations.every((s) => s.configured && s.ratePerHour > 0);
  const steps: { done: boolean; label: string; hint: string; href?: string; link?: string }[] = ready ? [
    { done: ready.stations.length > 0, label: 'Tambah konsol', hint: 'Satu konsol untuk tiap PS yang disewakan.' },
    { done: priced, label: 'Isi tarif semua konsol', hint: 'Konsol bertarif Rp 0 bisa tersewa gratis.' },
    { done: ready.hasBank, label: 'Isi nomor rekening', hint: 'Dicantumkan di pesan WhatsApp untuk pembayaran booking.', href: '/pengaturan/outlet', link: 'Buka Bisnis dan outlet, tab Rekening' },
    { done: ready.packages.length > 0, label: 'Buat paket (opsional)', hint: 'Misalnya 3 jam lebih murah. Tanpa paket, harga mengikuti tarif per jam.', href: '/ps/harga', link: 'Buka Paket dan harga' },
  ] : [];
  const unfinished = steps.slice(0, 3).some((s) => !s.done);

  return (
    <div className="space-y-24 max-w-full">
      <PageHeader title="Konsol" subtitle="Daftar PS yang disewakan beserta tarif dan game-nya. Semua yang diatur di sini langsung tampil di kasir, tampilan PS."
        actions={<button type="button" className="cg-btn cg-btn--primary" disabled={!ready} onClick={() => setEdit('new')}><Plus className="cg-icon cg-icon--sm" aria-hidden /> Tambah konsol</button>} />
      {notice && <div role="status" className="cg-banner cg-banner--success flex items-center justify-between"><span>{notice}</span><button type="button" className="text-xs font-semibold underline ml-12" onClick={() => setNotice('')}>Tutup</button></div>}
      {state.status === 'loading' && <div className="cg-card p-24 space-y-12" aria-busy="true" aria-label="Memuat data"><div className="cg-skeleton h-40 w-full" /><div className="cg-skeleton h-40 w-full" /></div>}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={state.reload} />}

      {ready && unfinished && (
        <section className="cg-card p-16" aria-labelledby="ps-langkah">
          <h2 id="ps-langkah" className="text-base font-bold m-0 mb-12">Langkah menyiapkan rental PS</h2>
          <ol className="m-0 p-0 list-none grid gap-12">
            {steps.map((s) => (
              <li key={s.label} className="flex items-start gap-12">
                {s.done ? <CheckCircle2 className="cg-icon text-success shrink-0" aria-hidden /> : <Circle className="cg-icon text-text-muted shrink-0" aria-hidden />}
                <div className="min-w-0">
                  <p className={`m-0 font-semibold ${s.done ? 'text-text-muted' : ''}`}>{s.label}<span className="cg-sr">{s.done ? ' (selesai)' : ' (belum)'}</span></p>
                  {!s.done && <p className="m-0 text-sm text-text-muted">{s.hint} {s.href && <Link href={s.href} className="text-accent font-semibold underline">{s.link}</Link>}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {ready && ready.stations.length === 0 && (
        <div className="cg-empty py-48 text-center bg-surface-raised rounded-xl border border-border">
          <Gamepad2 className="cg-icon cg-icon--xl mx-auto text-text-muted mb-12" aria-hidden />
          <p className="font-bold m-0">Belum ada konsol</p>
          <p className="text-sm text-text-muted mx-auto max-w-[460px]">Tambahkan konsol pertama: cukup nama, tipe, dan tarif per jam.</p>
        </div>
      )}
      {ready && ready.stations.length > 0 && (
        <div className="grid gap-12 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
          {ready.stations.map((s) => (
            <section key={s.tableId} className="cg-card p-16 space-y-8 min-w-0" aria-label={`Konsol ${s.name}`}>
              <div className="flex items-start justify-between gap-8">
                <div className="min-w-0"><h2 className="text-base font-bold m-0 break-words">{s.name}</h2><p className="text-xs text-text-muted m-0">{s.consoleLabel}</p></div>
                {!s.configured || s.ratePerHour <= 0 ? <span className="cg-badge cg-badge--warning">Tarif belum diisi</span> : s.isMaintenance ? <span className="cg-badge">Perawatan</span> : <span className="cg-badge cg-badge--accent">Aktif</span>}
              </div>
              <p className="m-0 text-sm cg-num">{formatRp(s.ratePerHour)} per jam{s.bands.length > 0 ? ` · ${s.bands.length} tarif khusus jam` : ''}</p>
              <p className="m-0 text-xs text-text-muted">{s.games.length > 0 ? `${s.games.length} game: ${s.games.slice(0, 3).join(', ')}${s.games.length > 3 ? '…' : ''}` : 'Belum ada daftar game'}</p>
              <button type="button" className="cg-btn cg-btn--secondary cg-btn--sm" onClick={() => setEdit(s)} aria-label={`Atur ${s.name}`}>Atur</button>
            </section>
          ))}
        </div>
      )}
      {edit && ready && <StationDialog {...(edit === 'new' ? {} : { station: edit })} others={ready.stations} floors={ready.floors} onClose={() => { setEdit(null); state.reload(); }} onSaved={(m) => { setEdit(null); setNotice(m); state.reload(); }} />}
    </div>
  );
}
