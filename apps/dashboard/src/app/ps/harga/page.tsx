'use client';

import { useEffect, useState } from 'react';
import { Clock, Plus } from 'lucide-react';
import { formatClock, formatRp, type PsGroupPrices, type PsPackage } from '@cgpos/shared';
import { useData } from '@/lib/data';
import { useAsync } from '@/lib/use-async';
import { ErrorBox, PageHeader } from '@/components/page';
import { GroupPricesTab, PackageDialog, dayText, durText } from '@/components/ps/forms';

type Tab = 'paket' | 'khusus';

export default function PsPricesPage() {
  const data = useData();
  const [tab, setTab] = useState<Tab>('paket');
  useEffect(() => { if (new URLSearchParams(window.location.search).get('tab') === 'khusus') setTab('khusus'); }, []);
  const [edit, setEdit] = useState<PsPackage | 'new' | null>(null);
  const [notice, setNotice] = useState('');
  const state = useAsync(async () => {
    const [stations, packages, groups, groupPrices] = await Promise.all([
      data.listPsStations(), data.listPsPackages(), data.listCustomerGroups(), data.listPsGroupPrices().catch((): PsGroupPrices => ({ rates: [], packages: [] })),
    ]);
    return { stations, packages, groups, groupPrices };
  }, [data]);
  const ready = state.status === 'ready' ? state.data : null;

  return (
    <div className="space-y-24 max-w-full">
      <PageHeader title="Paket dan harga PS" subtitle="Tarif per jam diatur di tiap konsol. Di sini: paket hemat, dan harga khusus untuk tipe pelanggan tertentu."
        actions={tab === 'paket' ? <button type="button" className="cg-btn cg-btn--primary" disabled={!ready} onClick={() => setEdit('new')}><Plus className="cg-icon cg-icon--sm" aria-hidden /> Tambah paket</button> : undefined} />
      {notice && <div role="status" className="cg-banner cg-banner--success flex items-center justify-between"><span>{notice}</span><button type="button" className="text-xs font-semibold underline ml-12" onClick={() => setNotice('')}>Tutup</button></div>}
      <div className="cg-tabs" role="tablist" aria-label="Harga PS">
        {([['paket', 'Paket'], ['khusus', 'Harga per tipe pelanggan']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="cg-tab" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {state.status === 'loading' && <div className="cg-card p-24 space-y-12" aria-busy="true" aria-label="Memuat data"><div className="cg-skeleton h-40 w-full" /><div className="cg-skeleton h-40 w-full" /></div>}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={state.reload} />}
      {ready && tab === 'paket' && (ready.packages.length === 0 ? (
        <div className="cg-empty py-48 text-center bg-surface-raised rounded-xl border border-border">
          <Clock className="cg-icon cg-icon--xl mx-auto text-text-muted mb-12" aria-hidden />
          <p className="font-bold m-0">Belum ada paket</p>
          <p className="text-sm text-text-muted m-0">Tanpa paket, kasir memilih durasi dan harganya mengikuti tarif per jam konsol.</p>
        </div>
      ) : (
        <div className="cg-data-wrap min-w-0"><table className="cg-data" aria-label="Daftar paket">
          <thead><tr><th>Paket</th><th>Aturan</th><th className="text-right">Harga</th><th>Konsol</th><th className="text-right">Tindakan</th></tr></thead>
          <tbody>{ready.packages.map((p) => (
            <tr key={p.id}>
              <td className="font-medium">{p.name}{!p.isActive && <span className="cg-badge ml-8">Nonaktif</span>}</td>
              <td className="text-sm">{p.windowStartMin !== undefined ? `Jam ${formatClock(p.windowStartMin)} sampai ${formatClock(p.windowEndMin!)}, selesai tepat di jam akhir` : durText(p.durationMinutes ?? 0)} · {dayText(p.weekdays)}</td>
              <td className="text-right cg-num">{formatRp(p.price)}</td>
              <td className="text-sm">{p.tableIds.length === 0 ? 'Semua konsol' : `${p.tableIds.length} konsol`}</td>
              <td className="text-right"><button type="button" className="cg-btn cg-btn--ghost cg-btn--sm" onClick={() => setEdit(p)} aria-label={`Ubah ${p.name}`}>Ubah</button></td>
            </tr>
          ))}</tbody>
        </table></div>
      ))}
      {ready && tab === 'khusus' && <GroupPricesTab stations={ready.stations} packages={ready.packages} groups={ready.groups} prices={ready.groupPrices} onSaved={(m) => { setNotice(m); state.reload(); }} />}
      {edit && ready && <PackageDialog {...(edit === 'new' ? {} : { pkg: edit })} stations={ready.stations} onClose={() => setEdit(null)} onSaved={(m) => { setEdit(null); setNotice(m); state.reload(); }} />}
    </div>
  );
}
