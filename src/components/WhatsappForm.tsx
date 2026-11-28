'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { api } from '@/lib/api';
import { formatWhatsapp, normalizeWhatsapp } from '@/lib/phone';

import { Check, Smartphone } from './icons';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';

/** Numéro WhatsApp facultatif, visible seulement par l'équipe Pépite. */
export function WhatsappForm({ initial }: { initial: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState(initial ? formatWhatsapp(initial) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const normalized = value.trim() === '' ? null : normalizeWhatsapp(value);
  const unchanged = (normalized ?? null) === (initial ?? null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { whatsapp: value.trim() } });
      toast(value.trim() ? 'Numéro WhatsApp enregistré.' : 'Numéro WhatsApp retiré.', Check);
      qc.invalidateQueries({ queryKey: ['profile'] });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <div className="hstack">
        <span className="itile">
          <Smartphone strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <b>Pour qu'on puisse te joindre</b>
          <div className="sub">
            Facultatif. Seule l'équipe Pépite le voit, jamais les autres membres : il sert si tu gagnes un lot ou en cas
            de litige.
          </div>
        </div>
      </div>
      <label className="fl" htmlFor="wa">
        Numéro WhatsApp
      </label>
      <input
        id="wa"
        className="input"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="90 12 34 56"
        maxLength={22}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      {value.trim() !== '' && !normalized && (
        <p className="sub mt-6">Écris 8 chiffres pour un numéro togolais, ou commence par l'indicatif (+229…).</p>
      )}
      <FormError error={error} />
      <div className="btn-row">
        <button className="btn" disabled={busy || unchanged || (value.trim() !== '' && !normalized)}>
          {busy ? <Spinner /> : <Check strokeWidth={1.9} aria-hidden />}
          Enregistrer
        </button>
      </div>
    </form>
  );
}
