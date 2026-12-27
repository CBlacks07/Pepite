'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { LogIn, ShieldCheck } from '@/components/icons';
import { FormError, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

export function AdminLogin({ next }: { next: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ user: User }>('/api/auth/admin', { body: { email, password } });
      qc.setQueryData(['me'], r.user);
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="hstack">
        <span className="itile">
          <ShieldCheck strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <h1 className="sheet-h m-0">Administration</h1>
          <div className="sub">Réservé à l'équipe Pépite.</div>
        </div>
      </div>
      <label className="fl" htmlFor="email">
        Email
      </label>
      <input
        id="email"
        type="email"
        className="input"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <label className="fl" htmlFor="password">
        Mot de passe
      </label>
      <input
        id="password"
        type="password"
        className="input"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <FormError error={error} />
      <button className="btn mt-16" disabled={busy || !email || !password}>
        {busy ? <Spinner /> : <LogIn strokeWidth={1.9} aria-hidden />}
        Me connecter
      </button>
      <p className="sub m-t14">
        Pas encore de mot de passe ? Connecte-toi une dernière fois avec{' '}
        <a className="text-link" href="/connexion?mode=code&next=/admin/acces">
          ton code de secours ou ton empreinte
        </a>
        , puis choisis-le dans Administration, Mon accès.
      </p>
    </form>
  );
}
