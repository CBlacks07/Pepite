import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { currentUser } from '@/server/auth';

import { AdminLogin } from './AdminLogin';

export const metadata: Metadata = { title: 'Connexion administration', robots: { index: false } };

function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const target = safeNext(next);
  const user = await currentUser();
  if (user?.isAdmin) redirect(target);

  return (
    <div className="wrap">
      <div className="auth-narrow">
        <AdminLogin next={target} />
      </div>
    </div>
  );
}
