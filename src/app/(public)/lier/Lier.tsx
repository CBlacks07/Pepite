'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';

import { ArrowRight, LogIn, ShieldAlert } from '@/components/icons';
import { PasskeyOffer } from '@/components/Passkey';
import { FormError, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

const readHash = () => window.location.hash.slice(1);

export function Lier() {
  const token = useSyncExternalStore(
    (notify) => {
      window.addEventListener('hashchange', notify);
      return () => window.removeEventListener('hashchange', notify);
    },
    readHash,
    () => null,
  );
  const router = useRouter();
  const qc = useQueryClient();
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const valid = !!token && /^[A-Za-z0-9]{40}$/.test(token);
  const peek = useQuery({
    queryKey: ['link-peek', token],
    queryFn: () => api<{ name: string }>('/api/link/peek', { body: { token } }),
    enabled: valid && !linked,
    retry: false,
    staleTime: Infinity,
  });

  if (token === null) return <Spinner />;

  if (linked) {
    return (
      <div className="card">
        <h1 className="sheet-h">Cet appareil est connecté</h1>
        <p className="sub m-0">La prochaine fois, tu pourras te reconnecter ici avec ton empreinte.</p>
        <PasskeyOffer />
        <div className="btn-row">
          <button
            type="button"
            className="btn"
            onClick={() => {
              router.replace('/app');
              router.refresh();
            }}
          >
            <ArrowRight strokeWidth={1.9} aria-hidden />
            Aller à l'accueil
          </button>
        </div>
      </div>
    );
  }

  if (!valid || peek.error) {
    return (
      <div className="card">
        <h1 className="sheet-h">QR code expiré</h1>
        <FormError
          error={
            peek.error ??
            new Error("Ce lien n'est pas complet. Scanne le QR code affiché dans le profil de ton autre appareil.")
          }
        />
        <p className="sub m-t10">
          Sur l'appareil déjà connecté : <b>Profil</b>, puis <b>Connecter un autre appareil</b>. Le QR code reste valable
          2 minutes.
        </p>
      </div>
    );
  }

  if (peek.isPending) return <Spinner />;

  return (
    <div className="card">
      <h1 className="sheet-h">Connecter cet appareil au compte de {peek.data.name} ?</h1>
      <div className="notice m-t10">
        <ShieldAlert strokeWidth={1.9} aria-hidden />
        <span>Continue seulement si c'est toi qui as affiché ce QR code, sur ton propre téléphone ou ordinateur.</span>
      </div>
      <FormError error={error} />
      <div className="btn-row">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const r = await api<{ user: User }>('/api/link/claim', { body: { token } });
              qc.setQueryData(['me'], r.user);
              history.replaceState(null, '', '/lier');
              setLinked(true);
            } catch (err) {
              setError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Spinner /> : <LogIn strokeWidth={1.9} aria-hidden />}
          Oui, me connecter
        </button>
      </div>
    </div>
  );
}
