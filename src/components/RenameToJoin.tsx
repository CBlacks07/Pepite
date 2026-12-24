'use client';

// Le prénom est déjà porté dans le cercle : on ajoute une précision, puis on rejoint.
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { api } from '@/lib/api';
import { nameHint, nameKey } from '@/lib/names';
import { TEXT } from '@/lib/rules';

import { UserPlus } from './icons';
import { FormError, Spinner } from './ui';

export function RenameToJoin({ currentName, onJoin }: { currentName: string; onJoin: () => Promise<void> }) {
  const qc = useQueryClient();
  const [name, setName] = useState(`${currentName.trim()} `);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const unchanged = nameKey(name) === nameKey(currentName);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { displayName: name.trim() } });
      await qc.invalidateQueries({ queryKey: ['me'] });
      await onJoin();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="notice mt-8">
        <span>
          Il y a déjà un ou une <b>{currentName}</b> dans ce cercle. Ajoute une précision pour qu'on vous distingue, par
          exemple : {nameHint(currentName)}. Ce prénom sera aussi affiché dans tes autres cercles.
        </span>
      </div>
      <label className="fl" htmlFor="rename-join">
        Ton prénom dans Pépite
      </label>
      <input
        id="rename-join"
        className="input big"
        maxLength={TEXT.displayNameMax}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
        required
      />
      <FormError error={error} />
      <button className="btn mt-16" disabled={busy || unchanged || !name.trim()}>
        {busy ? <Spinner /> : <UserPlus strokeWidth={1.9} aria-hidden />}
        Changer mon prénom et rejoindre
      </button>
    </form>
  );
}
