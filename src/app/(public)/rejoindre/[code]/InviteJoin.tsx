'use client';

// Rejoindre en une étape : prénom, puis le cercle. Le code de secours est montré juste après.
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ArrowRight, Copy, LogIn, UserPlus } from '@/components/icons';
import { VerifyToJoin } from '@/components/Identity';
import { PasskeyOffer } from '@/components/Passkey';
import { RenameToJoin } from '@/components/RenameToJoin';
import { useToast } from '@/components/Toast';
import { FormError, Spinner } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { nameHint, nameKey } from '@/lib/names';
import { TEXT } from '@/lib/rules';
import type { User } from '@/lib/types';

type Props = {
  code: string;
  circleId: string;
  circleName: string;
  userName: string | null;
  closed: 'full' | 'started' | null;
  /** Prénoms déjà dans le cercle (forme de comparaison) : deux membres ne portent pas le même. */
  takenKeys: string[];
  /** Cercle réservé aux profils vérifiés. */
  verifiedOnly: boolean;
};

export function InviteJoin({ code, circleId, circleName, userName, closed, takenKeys, verifiedOnly }: Props) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(!!userName && takenKeys.includes(nameKey(userName)));
  const clash = !!name.trim() && takenKeys.includes(nameKey(name));

  const circlePath = `/app/cercle/${circleId}`;
  const back = encodeURIComponent(`/rejoindre/${code}`);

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

  const join = () => api<{ id: string }>('/api/circles/join', { body: { code } });

  const enter = async () => {
    await join();
    await qc.invalidateQueries();
    toast('Bienvenue dans le cercle.');
    router.replace(circlePath);
  };

  if (closed) {
    return (
      <div className="card invite-card">
        <h2 className="sheet-h">{closed === 'full' ? 'Ce cercle est complet' : 'Ce cercle a déjà commencé'}</h2>
        <p className="sub m-0">
          Il n'accepte plus de nouveaux membres. Tu peux créer ton propre cercle avec tes proches : c'est gratuit.
        </p>
        <div className="btn-row">
          <Link className="btn" href={userName ? '/app/creer' : '/connexion?next=%2Fapp%2Fcreer'}>
            <ArrowRight strokeWidth={1.9} aria-hidden />
            Créer mon cercle
          </Link>
        </div>
      </div>
    );
  }

  if (recovery) {
    return (
      <div className="card invite-card">
        <h2 className="sheet-h">Bienvenue dans « {circleName} »</h2>
        <p className="sub m-0">
          Voici ton code de secours. Note-le dans un endroit sûr : il te permet de retrouver ton compte sur un autre
          téléphone, et il ne sera plus affiché.
        </p>
        <div className="recovery-code">{recovery}</div>
        <PasskeyOffer />
        {error instanceof ApiError && error.code === 'name_taken' ? (
          // Prénom pris entre-temps par quelqu'un d'autre : une précision, puis le cercle.
          <RenameToJoin currentName={name} onJoin={enter} />
        ) : error instanceof ApiError && error.code === 'verified_only' ? (
          <VerifyToJoin code={code} />
        ) : (
          <>
            {/* Compte créé mais adhésion refusée (cercle complété entre-temps) : on va à l'accueil. */}
            <FormError error={error} />
          </>
        )}
        <div className="btn-row">
          <button type="button" className="btn" disabled={busy} onClick={() => router.replace(error ? '/app' : circlePath)}>
            {busy ? <Spinner /> : <ArrowRight strokeWidth={1.9} aria-hidden />}
            {error ? "J'ai noté, aller à l'accueil" : "J'ai noté, voir le cercle"}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(recovery);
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

  if (userName) {
    return (
      <div className="card invite-card">
        <h2 className="sheet-h">Rejoindre « {circleName} »</h2>
        {renaming ? (
          <RenameToJoin currentName={userName} onJoin={enter} />
        ) : (
          <>
            <p className="sub m-0">Tu es connecté en tant que {userName}. Les membres verront ce prénom.</p>
            {error instanceof ApiError && error.code === 'verified_only' ? <VerifyToJoin code={code} /> : <FormError error={error} />}
            {!(error instanceof ApiError && error.code === 'verified_only') && (
            <div className="btn-row">
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    try {
                      await enter();
                    } catch (err) {
                      // Prénom pris entre-temps : on propose d'ajouter une précision.
                      if (err instanceof ApiError && err.code === 'name_taken') setRenaming(true);
                      else throw err;
                    }
                  })
                }
              >
                {busy ? <Spinner /> : <UserPlus strokeWidth={1.9} aria-hidden />}
                Rejoindre le cercle
              </button>
            </div>
            )}
          </>
        )}
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<{ user: User; recoveryCode: string }>('/api/auth/signup', { body: { displayName: name } });
      qc.setQueryData(['me'], r.user);
      // Le compte existe : même si l'adhésion échoue (cercle complété entre-temps), le code doit être montré.
      setRecovery(r.recoveryCode);
      await join();
    });
  };

  return (
    <form className="card invite-card" onSubmit={submit}>
      <h2 className="sheet-h">Rejoindre avec ton prénom</h2>
      <p className="sub m-0">Pas de numéro ni de mot de passe : les membres du cercle verront ton prénom.</p>
      <label className="fl" htmlFor="invite-name">
        Ton prénom
      </label>
      <input
        id="invite-name"
        className="input big"
        autoComplete="given-name"
        maxLength={TEXT.displayNameMax}
        placeholder="Akossiwa"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        aria-describedby={clash ? 'invite-name-clash' : undefined}
      />
      {clash && (
        <div className="notice mt-8" id="invite-name-clash">
          <span>
            Il y a déjà un ou une <b>{name.trim()}</b> dans ce cercle. Ajoute une précision pour qu'on vous distingue,
            par exemple : {nameHint(name)}.
          </span>
        </div>
      )}
      {verifiedOnly && (
        <p className="sub m-t10">
          Ce cercle est réservé aux profils vérifiés : après ton inscription, tu vérifieras ton identité (portrait et pièce),
          puis tu entreras dans le cercle avec ce même lien.
        </p>
      )}
      <FormError error={error} />
      <button className="btn mt-16" disabled={busy || !name.trim() || clash}>
        {busy ? <Spinner /> : <UserPlus strokeWidth={1.9} aria-hidden />}
        Rejoindre le cercle
      </button>
      <p className="sub m-t14">
        En continuant, tu acceptes les <a className="text-link" href="/conditions">conditions d'utilisation</a>.
      </p>
      <Link className="linkbtn pl-0 inline-icon" href={`/connexion?mode=code&next=${back}`}>
        <LogIn className="icon-sm" strokeWidth={1.9} aria-hidden />
        J'ai déjà un compte Pépite
      </Link>
    </form>
  );
}
