'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { createFakeData, createSupabaseData, type DataLayer } from '@cgpos/shared';
import { supabase } from './backend';
import { AuthCtx, type AuthInfo } from './auth';
import { SignIn } from '@/components/sign-in';
import { readActiveOutlet, writeActiveOutlet } from './active-outlet';

const Ctx = createContext<DataLayer | null>(null);
interface ActiveOutletInfo { outletId: string | undefined; setOutletId: (id: string) => void }
const OutletCtx = createContext<ActiveOutletInfo>({ outletId: undefined, setOutletId: () => {} });
/** Outlet yang sedang dikelola dan cara menggantinya; seluruh data dashboard dimuat ulang untuk outlet baru. */
export function useActiveOutlet(): ActiveOutletInfo { return useContext(OutletCtx); }
let fake: DataLayer | null = null;

/**
 * Sumber data dashboard. Dengan env Supabase terisi: wajib masuk akun, lalu data nyata (schema `pos`,
 * dijaga RLS sesuai peran akun). Tanpa env: data palsu di memori.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  if (!supabase) return <DemoGate>{children}</DemoGate>;
  return <SupabaseGate>{children}</SupabaseGate>;
}

const DEMO_KEY = 'cgpos_dash_demo_in';

/** Tanpa Supabase (mode demo): tetap tampil halaman masuk sendiri dulu, baru dashboard dengan data contoh. Keluar kembali ke halaman masuk. */
function DemoGate({ children }: { children: ReactNode }) {
  const [entered, setEntered] = useState<boolean | undefined>(undefined);
  useEffect(() => { try { setEntered(sessionStorage.getItem(DEMO_KEY) === '1'); } catch { setEntered(false); } }, []);
  const auth = useMemo<AuthInfo>(() => ({ email: 'pemilik@demo.cgpos', signOut: async () => { try { sessionStorage.removeItem(DEMO_KEY); } catch { /* boleh gagal */ } setEntered(false); } }), []);
  if (entered === undefined) return <div className="min-h-screen grid place-items-center" aria-busy="true"><div className="cg-skeleton" style={{ width: 220, height: 24 }} /></div>;
  if (!entered) return <SignIn onDemo={() => { try { sessionStorage.setItem(DEMO_KEY, '1'); } catch { /* boleh gagal */ } setEntered(true); }} />;
  const data = (fake ??= createFakeData({ kitchenDemo: true, psDemo: true, psHistoryDemo: true }));
  return <AuthCtx.Provider value={auth}><Ctx.Provider value={data}>{children}</Ctx.Provider></AuthCtx.Provider>;
}

function SupabaseGate({ children }: { children: ReactNode }) {
  const client = supabase!;
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => { if (alive) setSession(data.session); });
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [client]);

  const userId = session?.user.id;
  const [outletId, setOutletIdState] = useState<string | undefined>(undefined);
  const [outletReady, setOutletReady] = useState(false);
  useEffect(() => { setOutletIdState(readActiveOutlet()); setOutletReady(true); }, []);
  const setOutletId = useCallback((id: string) => { writeActiveOutlet(id); setOutletIdState(id); }, []);
  const outletInfo = useMemo<ActiveOutletInfo>(() => ({ outletId, setOutletId }), [outletId, setOutletId]);
  const data = useMemo(() => (userId && outletReady ? createSupabaseData(client, outletId ? { outletId } : {}) : null), [client, userId, outletId, outletReady]);
  const email = session?.user.email ?? '';
  const auth = useMemo<AuthInfo | null>(
    () => (userId ? { email, signOut: async () => { await client.auth.signOut(); } } : null),
    [client, userId, email],
  );

  if (session === undefined) {
    return <div className="min-h-screen grid place-items-center" aria-busy="true"><div className="cg-skeleton" style={{ width: 220, height: 24 }} /></div>;
  }
  if (!data || !auth) return <SignIn client={client} />;
  return <AuthCtx.Provider value={auth}><OutletCtx.Provider value={outletInfo}><Ctx.Provider value={data}>{children}</Ctx.Provider></OutletCtx.Provider></AuthCtx.Provider>;
}

export function useData(): DataLayer {
  const d = useContext(Ctx);
  if (!d) throw new Error('useData dipakai di luar DataProvider');
  return d;
}
