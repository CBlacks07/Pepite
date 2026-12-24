'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { CircleCheck, Fingerprint, Trash2 } from './icons';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { addPasskey, signInWithPasskey, usePasskeySupport } from '@/lib/passkey';
import type { User } from '@/lib/types';

type PasskeyRow = { id: string; label: string; backedUp: boolean; createdAt: string; lastUsedAt: string | null };

/** Bouton « Me connecter avec mon empreinte » (page de connexion). */
export function PasskeyLogin({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const supported = usePasskeySupport();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  if (!supported) return null;
  return (
    <div className="passkey-login">
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const user = await signInWithPasskey();
            if (user) onSignedIn(user);
          } catch (err) {
            setError(err);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Spinner /> : <Fingerprint strokeWidth={1.9} aria-hidden />}
        Me connecter avec mon empreinte
      </button>
      <p className="sub m-t10">Empreinte, visage ou code de verrouillage du téléphone, si tu l'as activée.</p>
      <FormError error={error} />
      <div className="or">
        <span>ou avec le code de secours</span>
      </div>
    </div>
  );
}

/** Proposition d'activer l'empreinte, juste après l'inscription. */
export function PasskeyOffer() {
  const supported = usePasskeySupport();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<unknown>(null);
  if (!supported) return null;
  if (state === 'done') {
    return (
      <div className="passkey-offer done">
        <CircleCheck strokeWidth={1.9} aria-hidden />
        <span>
          <b>Empreinte activée.</b> La prochaine fois, ton empreinte suffit pour te reconnecter.
        </span>
      </div>
    );
  }
  return (
    <div className="passkey-offer">
      <span className="itile sm">
        <Fingerprint strokeWidth={1.9} aria-hidden />
      </span>
      <div>
        <b>Plus simple : reconnecte-toi avec ton empreinte</b>
        <div className="sub">Plus besoin de taper le code, il reste là en dernier recours.</div>
        <FormError error={error} />
        <button
          type="button"
          className="btn small m-t10"
          disabled={state === 'busy'}
          onClick={async () => {
            setState('busy');
            setError(null);
            try {
              setState((await addPasskey()) ? 'done' : 'idle');
            } catch (err) {
              setError(err);
              setState('idle');
            }
          }}
        >
          {state === 'busy' ? <Spinner /> : <Fingerprint strokeWidth={1.9} aria-hidden />}
          Activer l'empreinte
        </button>
      </div>
    </div>
  );
}

/** Profil : les appareils qui peuvent se connecter par empreinte. */
export function PasskeySettings() {
  const supported = usePasskeySupport();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['passkeys'],
    queryFn: () => api<{ passkeys: PasskeyRow[] }>('/api/auth/passkey'),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const keys = q.data?.passkeys ?? [];

  async function add() {
    setBusy('add');
    setError(null);
    try {
      if (await addPasskey()) {
        await qc.invalidateQueries({ queryKey: ['passkeys'] });
        toast('Empreinte activée sur cet appareil.', Fingerprint);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  async function remove(k: PasskeyRow) {
    setBusy(k.id);
    setError(null);
    try {
      await api('/api/auth/passkey', { method: 'DELETE', body: { id: k.id } });
      await qc.invalidateQueries({ queryKey: ['passkeys'] });
      toast(`Empreinte retirée : ${k.label}.`, Trash2);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card">
      <div className="hstack">
        <span className="itile">
          <Fingerprint strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <b>{keys.length ? 'Empreinte activée' : 'Te reconnecter sans code'}</b>
          <div className="sub">
            {keys.length
              ? "Ces appareils se connectent avec l'empreinte, le visage ou le code du téléphone."
              : "Active l'empreinte : ton téléphone te reconnaît, sans rien taper. Avec un compte Google ou iCloud, elle suit aussi sur ton prochain téléphone."}
          </div>
        </div>
      </div>
      {keys.length > 0 && (
        <ul className="passkey-list">
          {keys.map((k) => (
            <li key={k.id}>
              <span>
                <b>{k.label}</b>
                <span className="sub">
                  Ajoutée {relative(k.createdAt)}
                  {k.lastUsedAt ? `, utilisée ${relative(k.lastUsedAt)}` : ''}
                  {k.backedUp ? ' · sauvegardée' : ''}
                </span>
              </span>
              <button
                type="button"
                className="linkbtn text-danger"
                disabled={busy !== null}
                onClick={() => remove(k)}
                aria-label={`Retirer ${k.label}`}
              >
                {busy === k.id ? <Spinner /> : <Trash2 strokeWidth={1.9} aria-hidden />}
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormError error={error ?? q.error} />
      {supported ? (
        <div className="btn-row">
          <button type="button" className={keys.length ? 'btn ghost' : 'btn'} onClick={add} disabled={busy !== null}>
            {busy === 'add' ? <Spinner /> : <Fingerprint strokeWidth={1.9} aria-hidden />}
            {keys.length ? 'Ajouter cet appareil' : "Activer l'empreinte"}
          </button>
        </div>
      ) : (
        <p className="sub m-t10">Ce navigateur ne gère pas la connexion par empreinte : garde bien ton code de secours.</p>
      )}
    </div>
  );
}
