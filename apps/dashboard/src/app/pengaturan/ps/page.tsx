'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/** Pengaturan PS pindah ke modul Rental PS; alamat lama diteruskan. */
export default function StationPsPindah() {
  const router = useRouter();
  useEffect(() => { router.replace(new URLSearchParams(window.location.search).get('tab') === 'harga' ? '/ps/harga?tab=khusus' : '/ps'); }, [router]);
  return <p>Pengaturan PS pindah ke menu Rental PS. <Link href="/ps">Buka Rental PS</Link></p>;
}
