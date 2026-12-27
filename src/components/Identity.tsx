'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '@/lib/api';
import { DOC_LABEL } from '@/lib/labels';
import { relative } from '@/lib/format';

import { A } from './A';
import { BadgeCheck, Hourglass, ShieldAlert, ShieldCheck } from './icons';
import { useToast } from './Toast';
import { FormError, SwitchRow } from './ui';

export type IdentityStatus = {
  verifiedAt: string | null;
  document: 'id_card' | 'license' | 'passport' | null;
  pending: { document: string; createdAt: string } | null;
  lastRejection: { reason: string | null; decidedAt: string } | null;
};

export { DOC_LABEL };

export function useIdentity() {
  return useQuery({ queryKey: ['identity'], queryFn: () => api<IdentityStatus>('/api/identity') });
}

/** Petite coche à côté d'un prénom dont l'identité est vérifiée. */
export function VerifiedMark() {
  return (
    <span className="verified" title="Identité vérifiée">
      <BadgeCheck strokeWidth={2} aria-hidden />
      <span className="sr-only">Identité vérifiée</span>
    </span>
  );
}

/** Profil : où en est la vérification d'identité. */
export function IdentityCard() {
  const q = useIdentity();
  const s = q.data;
  const state = !s ? 'loading' : s.verifiedAt ? 'verified' : s.pending ? 'pending' : s.lastRejection ? 'rejected' : 'none';
  return (
    <div className="card">
      <div className="hstack">
        <span className={`itile${state === 'rejected' ? ' pend' : ''}`}>
          {state === 'verified' ? (
            <BadgeCheck strokeWidth={1.9} aria-hidden />
          ) : state === 'pending' ? (
            <Hourglass strokeWidth={1.9} aria-hidden />
          ) : state === 'rejected' ? (
            <ShieldAlert strokeWidth={1.9} aria-hidden />
          ) : (
            <ShieldCheck strokeWidth={1.9} aria-hidden />
          )}
        </span>
        <div>
          <b>
            {state === 'verified'
              ? 'Profil vérifié'
              : state === 'pending'
                ? 'Vérification en cours'
                : state === 'rejected'
                  ? 'Vérification refusée'
                  : 'Identité non vérifiée'}
          </b>
          <div className="sub">
            {state === 'verified' && s?.verifiedAt
              ? `${DOC_LABEL[s.document ?? 'id_card']} vérifiée ${relative(s.verifiedAt)}. Une coche apparaît à côté de ton prénom.`
              : state === 'pending' && s?.pending
                ? `Envoyée ${relative(s.pending.createdAt)}. L'équipe Pépite te répond sous 48 h, par notification.`
                : state === 'rejected'
                  ? `${s?.lastRejection?.reason ?? 'Les photos ne permettaient pas de vérifier ton identité.'} Tu peux recommencer.`
                  : "Certains cercles acceptent seulement les profils vérifiés. Il faut un portrait et ta pièce d'identité ; les photos sont effacées après la vérification."}
          </div>
        </div>
      </div>
      <FormError error={q.error} />
      {(state === 'none' || state === 'rejected') && (
        <div className="btn-row">
          <A className="btn" href="/app/identite">
            <ShieldCheck strokeWidth={1.9} aria-hidden />
            {state === 'rejected' ? 'Recommencer la vérification' : 'Vérifier mon identité'}
          </A>
        </div>
      )}
    </div>
  );
}

/** Adhésion refusée car le cercle est réservé aux profils vérifiés. */
export function VerifyToJoin({ code }: { code: string }) {
  return (
    <div className="notice m-t10" role="alert">
      <ShieldCheck strokeWidth={1.9} aria-hidden />
      <div>
        <b>Ce cercle accepte seulement les profils vérifiés</b>
        <div className="sub">
          Vérifie ton identité (un portrait et ta pièce d'identité). Dès que l'équipe Pépite a validé, reviens avec le même
          lien pour entrer dans le cercle.
        </div>
        <A className="btn small m-t10" href={`/app/identite?then=${encodeURIComponent(`/rejoindre/${code}`)}`}>
          <ShieldCheck strokeWidth={1.9} aria-hidden />
          Vérifier mon identité
        </A>
      </div>
    </div>
  );
}

/**
 * L'organisateur veut réserver son cercle aux profils vérifiés sans l'être lui-même :
 * message clair, et le chemin pour se vérifier puis revenir.
 */
export function OrganizerMustVerify({ then }: { then: string }) {
  const q = useIdentity();
  const pending = !!q.data?.pending;
  return (
    <div className="notice m-t10" role="alert">
      <ShieldCheck strokeWidth={1.9} aria-hidden />
      <div>
        <b>{pending ? 'Ta vérification est en cours' : "D'abord, vérifie ta propre identité"}</b>
        <div className="sub">
          {pending
            ? "Pour réserver un cercle aux profils vérifiés, l'organisateur doit l'être aussi. L'équipe Pépite répond sous 48 h : tu pourras activer l'option dès que c'est validé."
            : "Pour réserver un cercle aux profils vérifiés, l'organisateur doit l'être aussi. Envoie ton portrait et ta pièce : dès que l'équipe Pépite a validé, tu pourras activer l'option."}
        </div>
        {!pending && (
          <A className="btn small m-t10" href={`/app/identite?then=${encodeURIComponent(then)}`}>
            <ShieldCheck strokeWidth={1.9} aria-hidden />
            Vérifier mon identité
          </A>
        )}
      </div>
    </div>
  );
}

/** Cercle en formation : l'organisateur réserve le cercle aux profils vérifiés. */
export function CircleVerifiedSwitch({ circleId, on }: { circleId: string; on: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [blocked, setBlocked] = useState(false);
  const identity = useIdentity();
  return (
    <>
      <SwitchRow
        id="verified-only"
        icon={<BadgeCheck strokeWidth={1.9} aria-hidden />}
        title="Profils vérifiés uniquement"
        text="Les prochaines personnes devront avoir vérifié leur identité pour entrer. Les membres déjà là restent."
        checked={on}
        onChange={async (next) => {
          if (busy) return;
          if (next && !identity.data?.verifiedAt) {
            setBlocked(true);
            return;
          }
          setBlocked(false);
          setBusy(true);
          setError(null);
          try {
            await api(`/api/circles/${circleId}/verified-only`, { body: { on: next } });
            await qc.invalidateQueries({ queryKey: ['circle', circleId] });
            toast(next ? 'Cercle réservé aux profils vérifiés.' : 'Cercle ouvert à tous les invités.', BadgeCheck);
          } catch (err) {
            setError(err);
          } finally {
            setBusy(false);
          }
        }}
      />
      {blocked && <OrganizerMustVerify then={`/app/cercle/${circleId}`} />}
      <FormError error={error} />
    </>
  );
}
