'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { CircleCheck, Fingerprint } from './icons';
import { useToast } from './Toast';
import { FormError, Spinner, SwitchRow } from './ui';
import { api } from '@/lib/api';
import { addPasskey, signInWithPasskey, usePasskeySupport } from '@/lib/passkey';
import type { User } from '@/lib/types';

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

/** Profil : un interrupteur, rien d'autre. */
export function PasskeySettings() {
  const supported = usePasskeySupport();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['passkeys'],
    queryFn: () => api<{ passkeys: { id: string }[] }>('/api/auth/passkey'),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const on = (q.data?.passkeys.length ?? 0) > 0;

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (next) {
        if (await addPasskey()) toast('Empreinte activée.', Fingerprint);
      } else {
        for (const k of q.data?.passkeys ?? []) {
          await api('/api/auth/passkey', { method: 'DELETE', body: { id: k.id } });
        }
        toast('Empreinte désactivée. Ton code de secours reste valable.', Fingerprint);
      }
    } catch (err) {
      setError(err);
    } finally {
      await qc.invalidateQueries({ queryKey: ['passkeys'] });
      setBusy(false);
    }
  }

  if (!supported && !on) {
    return (
      <div className="card">
        <p className="sub">Ce navigateur ne gère pas l'empreinte : garde bien ton code de secours.</p>
      </div>
    );
  }

  return (
    <>
      <SwitchRow
        id="passkey-switch"
        icon={busy ? <Spinner /> : <Fingerprint strokeWidth={1.9} aria-hidden />}
        title="Me connecter avec mon empreinte"
        text={
          on
            ? 'Activée. Ton téléphone te reconnaît (empreinte, visage ou code du téléphone), sans rien taper.'
            : 'Plus besoin de taper ton code : ton téléphone te reconnaît.'
        }
        checked={on}
        onChange={(v) => {
          if (!busy && !q.isLoading) void toggle(v);
        }}
      />
      <FormError error={error ?? q.error} />
    </>
  );
}
