import { useEffect, useState } from 'react';
import { Gamepad2, X } from 'lucide-react';
import type { PsStation } from '@cgpos/shared';
import { playChime } from '../lib/sound';
import { psAlerts, useNow, type PsState } from '../lib/ps-store';

/** Peringatan yang sudah dibunyikan atau ditutup di tablet ini; di luar komponen supaya tidak berbunyi ulang setelah layar Bayar. */
const rung = new Set<string>();
const closed = new Set<string>();

/** Peringatan konsol PS yang tetap terlihat dan terdengar saat kasir berada di tampilan Kafe. */
export function PsAlerts({ stations, ps, cartKeys, tz, visible, onOpen }: { stations: PsStation[]; ps: PsState; cartKeys: ReadonlySet<string>; tz: string; visible: boolean; onOpen: () => void }) {
  const now = useNow(5000);
  const [, redraw] = useState(0);
  const list = psAlerts(stations, ps, cartKeys, now, tz);
  const keys = list.map((a) => a.key).join('|');
  useEffect(() => {
    const fresh = keys.split('|').filter((k) => k && !rung.has(k));
    if (!fresh.length) return;
    fresh.forEach((k) => rung.add(k));
    playChime();
  }, [keys]);
  const shown = list.filter((a) => !closed.has(a.key));
  if (!visible || shown.length === 0) return null;
  return (
    <ul className="ps-alerts" role="status" aria-label="Peringatan PS">
      {shown.slice(0, 3).map((a) => (
        <li key={a.key} data-tone={a.tone}>
          <button type="button" onClick={onOpen}><Gamepad2 className="cg-icon cg-icon--sm" aria-hidden /><span>{a.text}</span></button>
          <button type="button" aria-label={`Tutup peringatan: ${a.text}`} onClick={() => { closed.add(a.key); redraw((n) => n + 1); }}><X className="cg-icon cg-icon--sm" aria-hidden /></button>
        </li>
      ))}
      {shown.length > 3 && <li data-tone="warning"><button type="button" onClick={onOpen}><span>{shown.length - 3} peringatan PS lain</span></button></li>}
    </ul>
  );
}
