'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';

import { ArrowRight, Copy, Hourglass, RotateCw, Search, Send, ShieldCheck, UserRound, X } from '@/components/icons';
import { PasskeyOffer } from '@/components/Passkey';
import { useToast } from '@/components/Toast';
import { FormError, Spinner } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import type { User } from '@/lib/types';

const KEY = 'pepite:recovery-token';

type Status = {
  status: 'pending' | 'approved' | 'refused' | 'cancelled' | 'completed' | 'expired';
  checkCode: string;
  circle: string;
  name: string;
  judge: string | null;
  availableAt: string | null;
};

// Le jeton de la demande reste sur ce téléphone (stockage local) pour revenir le lendemain.
const listeners = new Set<() => void>();
const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (v: string | null) => {
    try {
      if (v) localStorage.setItem(KEY, v);
      else localStorage.removeItem(KEY);
    } catch {
      // Navigation privée : la demande vit seulement le temps de la page.
    }
    listeners.forEach((l) => l());
  },
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

function waitLabel(ms: number): string {
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${String(min % 60).padStart(2, '0')}`;
}

export function Recuperer() {
  const token = useSyncExternalStore(tokenStore.subscribe, tokenStore.get, () => null);
  return token ? <Waiting token={token} /> : <Request />;
}

/** Étapes 1 et 2 : le cercle, puis le prénom. */
function Request() {
  const [code, setCode] = useState('');
  const [circle, setCircle] = useState<{ circle: string; code: string; members: { id: string; name: string }[] } | null>(
    null,
  );
  const [memberId, setMemberId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const find = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      setCircle(await api('/api/recovery/members', { body: { code } }));
      setMemberId('');
    });
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<{ token: string }>('/api/recovery', { body: { code: circle?.code, memberId } });
      tokenStore.set(r.token);
    });
  };

  if (circle) {
    return (
      <form className="card" onSubmit={send}>
        <h2 className="sheet-h">Qui es-tu dans « {circle.circle} » ?</h2>
        <p className="sub m-0">Choisis ton prénom. La demande part chez l'organisateur du cercle.</p>
        <div className="pick-list" role="radiogroup" aria-label="Ton prénom">
          {circle.members.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={memberId === m.id}
              className={memberId === m.id ? 'on' : undefined}
              onClick={() => setMemberId(m.id)}
            >
              <UserRound strokeWidth={1.9} aria-hidden />
              {m.name}
            </button>
          ))}
        </div>
        <FormError error={error} />
        <div className="btn-row">
          <button className="btn" disabled={busy || !memberId}>
            {busy ? <Spinner /> : <Send strokeWidth={1.9} aria-hidden />}
            Envoyer la demande
          </button>
          <button type="button" className="btn ghost" onClick={() => setCircle(null)}>
            Autre cercle
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="card" onSubmit={find}>
      <h2 className="sheet-h">J'ai tout perdu</h2>
      <p className="sub m-0">
        Entre le code de ton cercle. Il est dans le lien d'invitation (après « rejoindre/ ») : tu peux coller le lien
        entier. Sinon, demande-le à l'organisateur ou à un membre.
      </p>
      <label className="fl" htmlFor="circle-code">
        Code du cercle
      </label>
      <input
        id="circle-code"
        className="input big"
        autoCapitalize="characters"
        autoComplete="off"
        placeholder="KPA7MZ"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        required
      />
      <FormError error={error} />
      <button className="btn mt-16" disabled={busy || code.trim().length < 6}>
        {busy ? <Spinner /> : <Search strokeWidth={1.9} aria-hidden />}
        Trouver mon cercle
      </button>
      <p className="sub m-t14">
        Tu as encore ton code de secours ? <a className="text-link" href="/connexion?mode=code">Reconnecte-toi avec</a>.
      </p>
    </form>
  );
}

/** Étape 3 : on attend la confirmation, puis les 24 h, puis le compte arrive. */
function Waiting({ token }: { token: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const now = useNow(15_000);
  const [recovered, setRecovered] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const q = useQuery({
    queryKey: ['recovery', token],
    queryFn: () => api<Status>('/api/recovery/status', { body: { token } }),
    refetchInterval: (query) => (['pending', 'approved'].includes(query.state.data?.status ?? 'pending') ? 15_000 : false),
    retry: false,
  });

  const restart = () => tokenStore.set(null);

  if (recovered) {
    return (
      <div className="card">
        <h2 className="sheet-h">Ton compte est de retour</h2>
        <p className="sub m-0">
          Voici ton nouveau code de secours. Note-le : l'ancien ne marche plus, et le téléphone perdu a été déconnecté.
        </p>
        <div className="recovery-code">{recovered}</div>
        <PasskeyOffer />
        <div className="btn-row">
          <button
            type="button"
            className="btn"
            onClick={() => {
              tokenStore.set(null);
              router.replace('/app');
              router.refresh();
            }}
          >
            <ArrowRight strokeWidth={1.9} aria-hidden />
            J'ai noté, aller à l'accueil
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(recovered);
                toast('Code copié.', Copy);
              } catch {
                toast('Copie impossible : recopie-le à la main.', Copy);
              }
            }}
          >
            <Copy strokeWidth={1.9} aria-hidden />
            Copier
          </button>
        </div>
      </div>
    );
  }

  if (q.isPending) {
    return (
      <div className="card center">
        <Spinner />
      </div>
    );
  }
  if (q.error) {
    // Demande effacée ou jeton abîmé : on repart de zéro.
    const gone = q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 400);
    return (
      <div className="card">
        <FormError error={gone ? new Error('Cette demande est introuvable. Recommence.') : q.error} />
        <div className="btn-row">
          <button type="button" className="btn" onClick={gone ? restart : () => q.refetch()}>
            <RotateCw strokeWidth={1.9} aria-hidden />
            {gone ? 'Nouvelle demande' : 'Réessayer'}
          </button>
        </div>
      </div>
    );
  }

  const s = q.data;
  const judge = s.judge ?? 'un membre du cercle';
  const left = s.availableAt && now ? Date.parse(s.availableAt) - now : null;

  if (s.status === 'pending') {
    return (
      <div className="card">
        <h2 className="sheet-h">Demande envoyée</h2>
        <p className="sub m-0">
          {judge} a reçu ta demande pour « {s.circle} ». Appelle-le ou va le voir, et donne-lui ce code : il doit voir le
          même sur son téléphone avant de confirmer.
        </p>
        <div className="recovery-code">{s.checkCode}</div>
        <p className="sub center m-0 inline-icon">
          <Hourglass className="icon-sm" strokeWidth={1.9} aria-hidden />
          Cette page se met à jour toute seule. Tu peux la fermer et revenir.
        </p>
        <div className="btn-row">
          <button type="button" className="btn ghost" onClick={restart}>
            <X strokeWidth={1.9} aria-hidden />
            Abandonner cette demande
          </button>
        </div>
      </div>
    );
  }

  if (s.status === 'approved') {
    const ready = left !== null && left <= 0;
    return (
      <div className="card">
        <h2 className="sheet-h">{ready ? 'Tout est prêt' : `${judge} a confirmé`}</h2>
        {ready ? (
          <p className="sub m-0">Le délai de sécurité est passé. Ton compte peut arriver sur ce téléphone.</p>
        ) : (
          <>
            <p className="sub m-0">
              Pour ta sécurité, ton compte arrive sur ce téléphone le <b>{s.availableAt ? dateTime(s.availableAt) : '…'}</b>
              . D'ici là, tes anciens appareils peuvent encore annuler si ce n'est pas toi qui demandes.
            </p>
            <div className="recovery-code small">{left !== null ? `encore ${waitLabel(left)}` : '…'}</div>
            <p className="sub center m-0">Garde cette page ou reviens sur pepite0.vercel.app/recuperer depuis ce téléphone.</p>
          </>
        )}
        <FormError error={error} />
        {ready && (
          <div className="btn-row">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const r = await api<{ user: User; recoveryCode: string }>('/api/recovery/complete', { body: { token } });
                  qc.setQueryData(['me'], r.user);
                  setRecovered(r.recoveryCode);
                } catch (err) {
                  setError(err);
                  q.refetch();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? <Spinner /> : <ShieldCheck strokeWidth={1.9} aria-hidden />}
              Récupérer mon compte
            </button>
          </div>
        )}
      </div>
    );
  }

  const ended = {
    refused: `${judge} n'a pas confirmé la demande. Parle-lui en directement, puis recommence si besoin.`,
    cancelled: "La demande a été annulée depuis un appareil déjà connecté à ce compte.",
    expired: 'La demande a expiré sans réponse.',
    completed: 'Ce compte a déjà été récupéré.',
  }[s.status];
  return (
    <div className="card">
      <h2 className="sheet-h">Demande terminée</h2>
      <p className="sub m-0">{ended}</p>
      <div className="btn-row">
        <button type="button" className="btn" onClick={restart}>
          <RotateCw strokeWidth={1.9} aria-hidden />
          Nouvelle demande
        </button>
      </div>
    </div>
  );
}
