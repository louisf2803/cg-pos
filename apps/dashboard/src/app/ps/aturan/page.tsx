'use client';

import { useState } from 'react';
import { useData } from '@/lib/data';
import { useAsync } from '@/lib/use-async';
import { ErrorBox, PageHeader } from '@/components/page';
import { SettingsForm } from '@/components/ps/forms';

export default function PsRulesPage() {
  const data = useData();
  const [notice, setNotice] = useState('');
  const state = useAsync(() => data.getPsSettings(), [data]);
  return (
    <div className="space-y-24 max-w-full">
      <PageHeader title="Aturan sewa dan booking" subtitle="Waktu persiapan sebelum sewa dihitung, batas bayar booking, dan pesan WhatsApp untuk pelanggan." />
      {notice && <div role="status" className="cg-banner cg-banner--success"><span>{notice}</span></div>}
      {state.status === 'loading' && <div className="cg-card p-24" aria-busy="true" aria-label="Memuat data"><div className="cg-skeleton h-40 w-full" /></div>}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={state.reload} />}
      {state.status === 'ready' && <SettingsForm initial={state.data} onSaved={() => setNotice('Aturan disimpan.')} />}
    </div>
  );
}
