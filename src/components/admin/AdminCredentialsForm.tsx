'use client';

import { useState, type FormEvent } from 'react';

import { CircleCheck, KeyRound } from '../icons';
import { FormError, Spinner } from '../ui';
import { api } from '@/lib/api';

const MIN = 10;

export function AdminCredentialsForm({ initialEmail, hasPassword }: { initialEmail: string | null; hasPassword: boolean }) {
  const [email, setEmail] = useState(initialEmail ?? '');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [isSet, setIsSet] = useState(hasPassword);

  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await api('/api/admin/credentials', {
        body: { email, password, ...(isSet ? { currentPassword: current } : {}) },
      });
      setSaved(true);
      setIsSet(true);
      setCurrent('');
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      {saved && (
        <div className="notice ok">
          <CircleCheck strokeWidth={1.9} aria-hidden />
          <span>Enregistré. Tu peux maintenant te connecter avec cet email et ce mot de passe.</span>
        </div>
      )}
      <label className="fl" htmlFor="adm-email">
        Email
      </label>
      <input
        id="adm-email"
        type="email"
        className="input"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      {isSet && (
        <>
          <label className="fl" htmlFor="adm-current">
            Mot de passe actuel
          </label>
          <input
            id="adm-current"
            type="password"
            className="input"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        </>
      )}
      <label className="fl" htmlFor="adm-password">
        {isSet ? 'Nouveau mot de passe' : 'Mot de passe'}
      </label>
      <input
        id="adm-password"
        type="password"
        className="input"
        autoComplete="new-password"
        minLength={MIN}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <p className="sub m-t6">Au moins {MIN} caractères. Une phrase courte que toi seul connais marche bien.</p>
      <label className="fl" htmlFor="adm-confirm">
        Retape le mot de passe
      </label>
      <input
        id="adm-confirm"
        type="password"
        className="input"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        required
      />
      {mismatch && <p className="sub text-danger m-t6">Les deux mots de passe ne sont pas identiques.</p>}
      <FormError error={error} />
      <button
        className="btn mt-16"
        disabled={busy || !email || password.length < MIN || confirm !== password || (isSet && !current)}
      >
        {busy ? <Spinner /> : <KeyRound strokeWidth={1.9} aria-hidden />}
        {isSet ? 'Changer le mot de passe' : 'Enregistrer'}
      </button>
    </form>
  );
}
