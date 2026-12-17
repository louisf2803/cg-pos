'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  PS_DEFAULT_BOOKING_MESSAGE, PS_WEEKDAY_LABEL, formatClock, formatRp, parseClock, psPackageProblem, psSettingsProblem, psStationProblem,
  type CustomerGroup, type Floor, type PsGroupPrices, type PsPackage, type PsRateBand, type PsSettings, type PsStation,
} from '@cgpos/shared';
import { useData } from '@/lib/data';
import { useDialog } from '@/components/fin-common';

type DayKey = 'all' | 'weekday' | 'weekend';
const DAY_SETS: Record<DayKey, { label: string; days?: number[] }> = {
  all: { label: 'Setiap hari' },
  weekday: { label: 'Senin sampai Jumat', days: [1, 2, 3, 4, 5] },
  weekend: { label: 'Sabtu dan Minggu', days: [6, 0] },
};
const dayKeyOf = (days?: number[]): DayKey => {
  if (!days || days.length === 0 || days.length === 7) return 'all';
  const s = [...days].sort().join();
  return s === '1,2,3,4,5' ? 'weekday' : s === '0,6' ? 'weekend' : 'all';
};
export const dayText = (days?: number[]) => (!days || days.length === 0 ? 'Setiap hari' : DAY_SETS[dayKeyOf(days)].label === 'Setiap hari' ? days.map((d) => PS_WEEKDAY_LABEL[d]).join(', ') : DAY_SETS[dayKeyOf(days)].label);
export const durText = (m: number) => (m % 60 === 0 ? `${m / 60} jam` : m > 60 ? `${Math.floor(m / 60)} jam ${m % 60} menit` : `${m} menit`);

/** Tambah atau ubah satu konsol. Konsol baru otomatis dibuatkan tempatnya di denah (lantai berjenis PS), jadi pemilik tidak perlu ke menu Denah dulu. */
export function StationDialog({ station, others, floors, onClose, onSaved }: { station?: PsStation; others: PsStation[]; floors: Floor[]; onClose: () => void; onSaved: (message: string) => void }) {
  const data = useData();
  const psFloors = floors.filter((f) => f.kind === 'ps');
  const [name, setName] = useState(station?.name ?? '');
  const [floorId, setFloorId] = useState(station?.floorId ?? psFloors[0]?.id ?? '');
  /** meja yang sudah terlanjur dibuat bila penyimpanan tarifnya gagal: coba lagi tidak membuat konsol dobel */
  const [tableId, setTableId] = useState(station?.tableId ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const sources = others.filter((o) => o.tableId !== station?.tableId && o.configured);
  const dlg = useDialog(onClose);
  const [label, setLabel] = useState(station?.configured ? station.consoleLabel : '');
  const [rate, setRate] = useState(String(station?.ratePerHour || ''));
  const [maint, setMaint] = useState(station?.isMaintenance ?? false);
  const [games, setGames] = useState((station?.games ?? []).join('\n'));
  const bandRows = (list: readonly PsRateBand[]) => list.map((b) => ({ start: formatClock(b.startMin), end: formatClock(b.endMin), rate: String(b.ratePerHour), day: dayKeyOf(b.weekdays) }));
  const [bands, setBands] = useState(() => bandRows(station?.bands ?? []));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return setErr('Nama konsol wajib diisi, mis. PS5 1.');
    const ratePerHour = Number(rate.replace(/\D/g, '')) || 0;
    if (ratePerHour <= 0) return setErr('Tarif per jam wajib diisi supaya sewa tidak tercatat Rp 0.');
    const parsed: PsRateBand[] = [];
    for (const b of bands) {
      const s = parseClock(b.start), en = parseClock(b.end);
      if (s === null || en === null) return setErr('Isi jam tarif khusus dengan format JJ:MM, mis. 17:00 (24:00 untuk tengah malam).');
      parsed.push({ startMin: s, endMin: en, ratePerHour: Number(b.rate.replace(/\D/g, '')), ...(DAY_SETS[b.day].days ? { weekdays: DAY_SETS[b.day].days } : {}) });
    }
    const input = { tableId, consoleLabel: label, ratePerHour, isMaintenance: maint, games: games.split('\n').map((g) => g.trim()).filter(Boolean), bands: parsed };
    const bad = psStationProblem(input);
    if (bad) return setErr(bad);
    setBusy(true); setErr('');
    try {
      let id = tableId;
      if (!id) {
        const floor = floorId || (await data.saveFloor({ name: floors.some((f) => f.name.toLowerCase() === 'area ps') ? 'Area PS 2' : 'Area PS', kind: 'ps' })).id;
        setFloorId(floor);
        id = (await data.saveTable({ floorId: floor, name: name.trim() })).id;
        setTableId(id);
      } else if (!station || name.trim() !== station.name || floorId !== station.floorId) {
        await data.saveTable({ id, floorId: floorId || null, name: name.trim() });
      }
      await data.savePsStation({ ...input, tableId: id });
      onSaved(station ? `${name.trim()} disimpan.` : `${name.trim()} ditambahkan dan sudah tampil di kasir.`);
    } catch (x) { setErr((x instanceof Error ? x.message : 'Gagal menyimpan.').replace(/^Meja "/, 'Konsol "')); setBusy(false); }
  }
  async function remove() {
    if (!station || busy) return;
    setBusy(true); setErr('');
    try {
      const now = Date.now(), iso = (t: number) => new Date(t).toISOString();
      const [board, ahead] = await Promise.all([data.psBoard({ from: iso(now), to: iso(now + 86400000) }), data.psHistory({ from: iso(now - 86400000), to: iso(now + 366 * 86400000) })]);
      if (board.sessions.some((s) => s.tableId === station.tableId && s.status === 'running')) throw new Error('Konsol ini sedang disewa. Selesaikan sewanya di kasir dulu.');
      const next = ahead.bookings.find((b) => b.tableId === station.tableId && b.status === 'active' && new Date(b.startAt).getTime() + b.durationMinutes * 60000 > now);
      if (next) throw new Error(`Konsol ini masih punya booking atas nama ${next.name}. Batalkan atau selesaikan bookingnya dulu.`);
      await data.deleteTable(station.tableId);
      onSaved(`${station.name} dihapus. Riwayat sewanya tetap ada di laporan.`);
    } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal menghapus.'); setConfirmDelete(false); setBusy(false); }
  }
  function copyFrom(id: string) {
    const s = sources.find((x) => x.tableId === id);
    if (!s) return;
    setLabel(s.consoleLabel); setRate(String(s.ratePerHour)); setGames(s.games.join('\n')); setBands(bandRows(s.bands)); setErr('');
  }
  const upd = (i: number, patch: Partial<(typeof bands)[number]>) => { setBands((p) => p.map((b, k) => (k === i ? { ...b, ...patch } : b))); setErr(''); };

  return (
    <dialog {...dlg.props} aria-labelledby="ps-st-title" className="cg-modal w-full">
      <form onSubmit={(e) => void submit(e)} className="space-y-16">
        <h2 id="ps-st-title" className="cg-modal__title">{station ? `Atur ${station.name}` : 'Tambah konsol'}</h2>
        {err && <div role="alert" className="cg-banner cg-banner--danger"><span>{err}</span></div>}
        {sources.length > 0 && (
          <div className="cg-field"><label className="cg-label" htmlFor="ps-copy">Salin tarif dan game dari konsol lain</label>
            <select id="ps-copy" className="cg-input" defaultValue="" onChange={(e) => copyFrom(e.target.value)}><option value="">Tidak menyalin</option>{sources.map((s) => <option key={s.tableId} value={s.tableId}>{s.name} ({s.consoleLabel}, {formatRp(s.ratePerHour)} per jam)</option>)}</select>
          </div>
        )}
        <div className="grid gap-12 grid-cols-1 tablet:grid-cols-2">
          <div className="cg-field"><label className="cg-label" htmlFor="ps-name">Nama konsol</label><input id="ps-name" className="cg-input" autoFocus={!station} maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder="mis. PS5 1" /></div>
          {psFloors.length > 1 && <div className="cg-field"><label className="cg-label" htmlFor="ps-floor">Area</label><select id="ps-floor" className="cg-input" value={floorId} onChange={(e) => setFloorId(e.target.value)}>{psFloors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
          <div className="cg-field"><label className="cg-label" htmlFor="ps-label">Tipe konsol</label><input id="ps-label" className="cg-input" maxLength={30} value={label} onChange={(e) => { setLabel(e.target.value); setErr(''); }} placeholder="mis. PS5" /></div>
          <div className="cg-field"><label className="cg-label" htmlFor="ps-rate">Tarif per jam (Rp)</label><input id="ps-rate" className="cg-input" inputMode="numeric" value={rate} onChange={(e) => { setRate(e.target.value); setErr(''); }} placeholder="10000" /></div>
        </div>
        <fieldset className="space-y-8 border-0 p-0 m-0">
          <legend className="text-sm font-semibold mb-4">Tarif khusus pada jam tertentu (opsional)</legend>
          <p className="text-xs text-text-muted m-0">Contoh: malam 17:00 sampai 24:00 lebih mahal. Di luar jam ini berlaku tarif biasa di atas; sewa yang melewati batasnya dihitung per menit. Untuk jam yang melewati tengah malam buat dua baris (22:00 sampai 24:00 dan 00:00 sampai 02:00).</p>
          {bands.map((b, i) => (
            <div key={i} className="grid gap-8 grid-cols-2 tablet:grid-cols-[90px_90px_1fr_1fr_auto] items-end">
              <div className="cg-field"><label className="cg-label" htmlFor={`b-s-${i}`}>Mulai</label><input id={`b-s-${i}`} className="cg-input" value={b.start} onChange={(e) => upd(i, { start: e.target.value })} placeholder="17:00" /></div>
              <div className="cg-field"><label className="cg-label" htmlFor={`b-e-${i}`}>Selesai</label><input id={`b-e-${i}`} className="cg-input" value={b.end} onChange={(e) => upd(i, { end: e.target.value })} placeholder="24:00" /></div>
              <div className="cg-field"><label className="cg-label" htmlFor={`b-r-${i}`}>Tarif per jam</label><input id={`b-r-${i}`} className="cg-input" inputMode="numeric" value={b.rate} onChange={(e) => upd(i, { rate: e.target.value })} /></div>
              <div className="cg-field"><label className="cg-label" htmlFor={`b-d-${i}`}>Hari</label><select id={`b-d-${i}`} className="cg-input" value={b.day} onChange={(e) => upd(i, { day: e.target.value as DayKey })}>{(Object.keys(DAY_SETS) as DayKey[]).map((k) => <option key={k} value={k}>{DAY_SETS[k].label}</option>)}</select></div>
              <button type="button" className="cg-btn cg-btn--ghost cg-btn--sm" onClick={() => setBands((p) => p.filter((_, k) => k !== i))} aria-label={`Hapus tarif khusus ${i + 1}`}><Trash2 className="cg-icon cg-icon--sm" aria-hidden /></button>
            </div>
          ))}
          <button type="button" className="cg-btn cg-btn--secondary cg-btn--sm" onClick={() => setBands((p) => [...p, { start: '17:00', end: '24:00', rate: '', day: 'all' }])}><Plus className="cg-icon cg-icon--sm" aria-hidden /> Tambah jam</button>
        </fieldset>
        <div className="cg-field"><label className="cg-label" htmlFor="ps-games">Daftar game di konsol ini</label><textarea id="ps-games" className="cg-input" rows={5} value={games} onChange={(e) => setGames(e.target.value)} placeholder={'Satu game per baris\nEA FC 25\nTekken 8'} /><p className="text-xs text-text-muted m-0">Satu game per baris. Tampil di kasir saat konsol diketuk.</p></div>
        <label className="flex items-center gap-8 text-sm cursor-pointer"><input type="checkbox" checked={maint} onChange={(e) => setMaint(e.target.checked)} /> Sedang perawatan (tidak bisa disewa atau dibooking)</label>
        {confirmDelete && <div role="alert" className="cg-banner cg-banner--warning"><span>Hapus {station?.name}? Konsol hilang dari kasir; riwayat sewanya tetap ada.</span></div>}
        <div className="cg-modal__actions flex flex-wrap items-center justify-between gap-8 pt-8 border-t border-border">
          <div>{station && <button type="button" className="cg-btn cg-btn--ghost text-danger" disabled={busy} onClick={() => (confirmDelete ? void remove() : setConfirmDelete(true))}>{confirmDelete ? 'Ya, hapus konsol' : 'Hapus konsol'}</button>}</div>
          <div className="flex gap-8"><button type="button" className="cg-btn cg-btn--secondary" onClick={onClose} disabled={busy}>Batal</button><button type="submit" className="cg-btn cg-btn--primary" disabled={busy}>{busy ? 'Menyimpan…' : station ? 'Simpan' : 'Tambah konsol'}</button></div>
        </div>
      </form>
    </dialog>
  );
}

export function PackageDialog({ pkg, stations, onClose, onSaved }: { pkg?: PsPackage; stations: PsStation[]; onClose: () => void; onSaved: (m: string) => void }) {
  const data = useData();
  const dlg = useDialog(onClose);
  const [name, setName] = useState(pkg?.name ?? '');
  const [kind, setKind] = useState<'duration' | 'window'>(pkg?.windowStartMin !== undefined ? 'window' : 'duration');
  const [minutes, setMinutes] = useState(String(pkg?.durationMinutes ?? 120));
  const [from, setFrom] = useState(pkg?.windowStartMin !== undefined ? formatClock(pkg.windowStartMin) : '18:00');
  const [to, setTo] = useState(pkg?.windowEndMin !== undefined ? formatClock(pkg.windowEndMin) : '21:00');
  const [price, setPrice] = useState(String(pkg?.price ?? ''));
  const [tableIds, setTableIds] = useState<string[]>(pkg?.tableIds ?? []);
  const [day, setDay] = useState<DayKey>(dayKeyOf(pkg?.weekdays));
  const [active, setActive] = useState(pkg?.isActive ?? true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const ws = parseClock(from), we = parseClock(to);
    if (kind === 'window' && (ws === null || we === null)) return setErr('Isi jam dengan format JJ:MM, mis. 18:00.');
    const input = {
      id: pkg?.id, name, price: Number(price.replace(/\D/g, '')) || 0, tableIds, isActive: active, sort: pkg?.sort ?? 0,
      ...(kind === 'duration' ? { durationMinutes: Number(minutes) } : { windowStartMin: ws!, windowEndMin: we! }),
      ...(DAY_SETS[day].days ? { weekdays: DAY_SETS[day].days } : {}),
    };
    const bad = psPackageProblem(input);
    if (bad) return setErr(bad);
    setBusy(true); setErr('');
    try { await data.savePsPackage(input); onSaved(`Paket ${name.trim()} disimpan.`); } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal menyimpan.'); setBusy(false); }
  }
  async function remove() {
    if (!pkg || busy) return;
    setBusy(true); setErr('');
    try { await data.deletePsPackage(pkg.id); onSaved(`Paket ${pkg.name} dihapus.`); } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal menghapus.'); setBusy(false); }
  }

  return (
    <dialog {...dlg.props} aria-labelledby="ps-pk-title" className="cg-modal w-full">
      <form onSubmit={(e) => void submit(e)} className="space-y-16">
        <h2 id="ps-pk-title" className="cg-modal__title">{pkg ? 'Ubah paket' : 'Tambah paket'}</h2>
        {err && <div role="alert" className="cg-banner cg-banner--danger"><span>{err}</span></div>}
        <div className="cg-field"><label className="cg-label" htmlFor="pk-name">Nama paket</label><input id="pk-name" className="cg-input" autoFocus maxLength={60} value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder="mis. Paket 3 jam atau Malam 18.00-21.00" /></div>
        <div className="flex gap-8" role="radiogroup" aria-label="Jenis paket">
          <button type="button" role="radio" aria-checked={kind === 'duration'} className={`cg-btn cg-btn--sm ${kind === 'duration' ? 'cg-btn--primary' : 'cg-btn--secondary'}`} onClick={() => setKind('duration')}>Durasi tetap</button>
          <button type="button" role="radio" aria-checked={kind === 'window'} className={`cg-btn cg-btn--sm ${kind === 'window' ? 'cg-btn--primary' : 'cg-btn--secondary'}`} onClick={() => setKind('window')}>Jam tetap</button>
        </div>
        {kind === 'duration' ? (
          <div className="cg-field"><label className="cg-label" htmlFor="pk-min">Durasi (menit)</label><input id="pk-min" className="cg-input" inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setErr(''); }} /><p className="text-xs text-text-muted m-0">Waktu mulai dihitung setelah tenggang awal; mis. 120 untuk 2 jam.</p></div>
        ) : (
          <div className="space-y-8">
            <div className="grid gap-12 grid-cols-2">
              <div className="cg-field"><label className="cg-label" htmlFor="pk-from">Dari jam</label><input id="pk-from" className="cg-input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div className="cg-field"><label className="cg-label" htmlFor="pk-to">Sampai jam</label><input id="pk-to" className="cg-input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            </div>
            <p className="text-xs text-text-muted m-0">Berlaku bila sewa dimulai di antara jam ini, dan selalu selesai tepat di jam akhir walau pelanggan datang terlambat. Harganya tetap.</p>
          </div>
        )}
        <div className="grid gap-12 grid-cols-1 tablet:grid-cols-2">
          <div className="cg-field"><label className="cg-label" htmlFor="pk-price">Harga paket (Rp)</label><input id="pk-price" className="cg-input" inputMode="numeric" value={price} onChange={(e) => { setPrice(e.target.value); setErr(''); }} /></div>
          <div className="cg-field"><label className="cg-label" htmlFor="pk-day">Hari berlaku</label><select id="pk-day" className="cg-input" value={day} onChange={(e) => setDay(e.target.value as DayKey)}>{(Object.keys(DAY_SETS) as DayKey[]).map((k) => <option key={k} value={k}>{DAY_SETS[k].label}</option>)}</select></div>
        </div>
        <fieldset className="space-y-4 border-0 p-0 m-0">
          <legend className="text-sm font-semibold mb-4">Konsol yang boleh memakai</legend>
          <p className="text-xs text-text-muted m-0">Tanpa centang = semua konsol.</p>
          <div className="flex flex-wrap gap-x-16 gap-y-4">{stations.map((s) => (
            <label key={s.tableId} className="flex items-center gap-8 text-sm cursor-pointer"><input type="checkbox" checked={tableIds.includes(s.tableId)} onChange={() => setTableIds((p) => (p.includes(s.tableId) ? p.filter((x) => x !== s.tableId) : [...p, s.tableId]))} /> {s.name}</label>
          ))}</div>
        </fieldset>
        <label className="flex items-center gap-8 text-sm cursor-pointer"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Paket aktif (muncul di kasir)</label>
        <div className="cg-modal__actions flex items-center justify-between gap-8 pt-8 border-t border-border">
          <div>{pkg && <button type="button" className="cg-btn cg-btn--ghost text-danger" onClick={() => void remove()} disabled={busy}>Hapus</button>}</div>
          <div className="flex gap-8"><button type="button" className="cg-btn cg-btn--secondary" onClick={onClose} disabled={busy}>Batal</button><button type="submit" className="cg-btn cg-btn--primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
        </div>
      </form>
    </dialog>
  );
}

export function SettingsForm({ initial, onSaved }: { initial: PsSettings; onSaved: () => void }) {
  const data = useData();
  const [grace, setGrace] = useState(String(initial.graceMinutes));
  const [expiry, setExpiry] = useState(String(initial.bookingExpiryMinutes));
  const [msg, setMsg] = useState(initial.bookingMessage ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const input: PsSettings = { graceMinutes: Number(grace), bookingExpiryMinutes: Number(expiry), ...(msg.trim() ? { bookingMessage: msg.trim() } : {}) };
    const bad = psSettingsProblem(input);
    if (bad) return setErr(bad);
    setBusy(true); setErr('');
    try { await data.savePsSettings(input); onSaved(); } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal menyimpan.'); }
    setBusy(false);
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="cg-card p-24 space-y-16 max-w-[640px]">
      {err && <div role="alert" className="cg-banner cg-banner--danger"><span>{err}</span></div>}
      <div className="grid gap-12 grid-cols-1 tablet:grid-cols-2">
        <div className="cg-field"><label className="cg-label" htmlFor="ps-grace">Tenggang awal (menit)</label><input id="ps-grace" className="cg-input" inputMode="numeric" value={grace} onChange={(e) => { setGrace(e.target.value); setErr(''); }} /><p className="text-xs text-text-muted m-0">Waktu persiapan sebelum sewa mulai dihitung. Mulai 15.21 dengan tenggang 5 menit dihitung dari 15.26.</p></div>
        <div className="cg-field"><label className="cg-label" htmlFor="ps-exp">Booking hangus bila belum lunas (menit)</label><input id="ps-exp" className="cg-input" inputMode="numeric" value={expiry} onChange={(e) => { setExpiry(e.target.value); setErr(''); }} /><p className="text-xs text-text-muted m-0">Dihitung sejak booking dibuat.</p></div>
      </div>
      <div className="cg-field">
        <label className="cg-label" htmlFor="ps-msg">Pesan WhatsApp untuk pembayaran booking</label>
        <textarea id="ps-msg" className="cg-input" rows={5} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={PS_DEFAULT_BOOKING_MESSAGE} />
        <p className="text-xs text-text-muted m-0">Bagian yang diisi otomatis: {'{nama}'} {'{station}'} {'{tanggal}'} {'{jam}'} {'{durasi}'} {'{total}'} {'{batas}'} {'{rekening}'}. Kosongkan untuk memakai pesan bawaan.</p>
      </div>
      <div className="flex justify-end"><button type="submit" className="cg-btn cg-btn--primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></div>
    </form>
  );
}

/** Harga PS khusus per tipe pelanggan (grup harga spesial): kosong = ikut harga Normal. Tarif khusus menggantikan tarif dasar dan pita jam. */
export function GroupPricesTab({ stations, packages, groups, prices, onSaved }: { stations: PsStation[]; packages: PsPackage[]; groups: CustomerGroup[]; prices: PsGroupPrices; onSaved: (m: string) => void }) {
  const data = useData();
  const extra = groups.filter((g) => !g.isDefault);
  const [groupId, setGroupId] = useState(extra[0]?.id ?? '');
  const mine = (gid: string) => ({
    rates: Object.fromEntries(prices.rates.filter((r) => r.groupId === gid).map((r) => [r.tableId, String(r.ratePerHour)])),
    pkgs: Object.fromEntries(prices.packages.filter((p) => p.groupId === gid).map((p) => [p.packageId, String(p.price)])),
  });
  const [draft, setDraft] = useState(() => mine(extra[0]?.id ?? ''));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  function pick(id: string) { setGroupId(id); setDraft(mine(id)); setErr(''); }
  const num = (v: string | undefined): number | null => { const d = (v ?? '').replace(/\D/g, ''); return d === '' ? null : Number(d); };

  async function save() {
    if (busy || !groupId) return;
    setBusy(true); setErr('');
    try {
      await data.savePsGroupPrices(groupId, {
        rates: stations.map((s) => ({ tableId: s.tableId, ratePerHour: num(draft.rates[s.tableId]) })),
        packages: packages.map((p) => ({ packageId: p.id, price: num(draft.pkgs[p.id]) })),
      });
      onSaved(`Harga PS untuk ${extra.find((g) => g.id === groupId)?.name ?? 'grup'} disimpan.`);
    } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal menyimpan.'); }
    setBusy(false);
  }

  if (extra.length === 0) {
    return (
      <div className="cg-empty py-48 text-center bg-surface-raised rounded-xl border border-border">
        <p className="font-bold m-0">Belum ada tipe pelanggan tambahan</p>
        <p className="text-sm text-text-muted mx-auto max-w-[480px]">Semua orang membayar harga biasa. Kalau ada pelanggan dengan harga berbeda (misalnya Member), buat dulu tipenya di Grup pelanggan, lalu isi harganya di sini.</p>
        <Link href="/pelanggan/grup" className="cg-btn cg-btn--secondary mt-12 inline-flex">Buka Grup pelanggan</Link>
      </div>
    );
  }
  return (
    <div className="space-y-16">
      <p className="text-sm text-text-muted m-0 max-w-[720px]">Pilih tipe pelanggan lalu isi harga khususnya; kolom kosong berarti ikut harga Normal. Tarif per jam khusus berlaku sepanjang hari, termasuk pada jam yang punya tarif khusus.</p>
      <div className="flex flex-wrap gap-8" role="tablist" aria-label="Tipe pelanggan">
        {extra.map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={g.id === groupId} className={`cg-btn cg-btn--sm ${g.id === groupId ? 'cg-btn--primary' : 'cg-btn--secondary'}`} onClick={() => pick(g.id)}>
            {g.name}{g.showInPos === false ? ' (disembunyikan di POS)' : ''}
          </button>
        ))}
      </div>
      {err && <div role="alert" className="cg-banner cg-banner--danger"><span>{err}</span></div>}
      <div className="cg-card overflow-hidden"><div className="overflow-x-auto min-w-0"><table className="cg-data w-full">
        <thead><tr className="border-b border-border bg-surface text-xs font-semibold text-text-muted"><th className="py-12 px-16 text-left">Item</th><th className="py-12 px-16 text-right">Harga Normal</th><th className="py-12 px-16 text-left">Harga khusus</th></tr></thead>
        <tbody>
          {stations.map((s) => (
            <tr key={s.tableId} className="border-b border-border">
              <td className="py-12 px-16 font-medium">{s.name} <span className="text-text-muted text-xs">tarif per jam</span></td>
              <td className="py-12 px-16 text-right cg-num">{formatRp(s.ratePerHour)}</td>
              <td className="py-12 px-16"><input aria-label={`Tarif per jam ${s.name} untuk grup ini`} className="cg-input max-w-[160px]" inputMode="numeric" placeholder="ikut Normal" value={draft.rates[s.tableId] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, rates: { ...d.rates, [s.tableId]: e.target.value } }))} /></td>
            </tr>
          ))}
          {packages.map((p) => (
            <tr key={p.id} className="border-b border-border last:border-0">
              <td className="py-12 px-16 font-medium">{p.name} <span className="text-text-muted text-xs">paket</span></td>
              <td className="py-12 px-16 text-right cg-num">{formatRp(p.price)}</td>
              <td className="py-12 px-16"><input aria-label={`Harga paket ${p.name} untuk grup ini`} className="cg-input max-w-[160px]" inputMode="numeric" placeholder="ikut Normal" value={draft.pkgs[p.id] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, pkgs: { ...d.pkgs, [p.id]: e.target.value } }))} /></td>
            </tr>
          ))}
        </tbody>
      </table></div></div>
      <div className="flex justify-end"><button type="button" className="cg-btn cg-btn--primary" onClick={() => void save()} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan harga'}</button></div>
    </div>
  );
}
