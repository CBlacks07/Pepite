'use client';

// Alerte affichée au membre quand l'équipe Pépite lui a donné un nouveau code de secours.
// Si quelqu'un d'autre l'a obtenu en se faisant passer pour lui, il le voit tout de suite.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { whatsappChatLink } from '@/lib/phone';
import { SUPPORT_WHATSAPP } from '@/lib/rules';

import { CircleCheck, MessageCircle, ShieldAlert } from './icons';
import { FormError, Spinner } from './ui';

export function RecoveryResetNotice({ at }: { at: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { ackRecoveryReset: true } });
      await qc.invalidateQueries({ queryKey: ['home'] });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="notice mb-18" role="status">
      <ShieldAlert strokeWidth={1.9} aria-hidden />
      <div>
        <b>Ton code de secours a été remplacé par l'équipe Pépite {relative(at)}.</b>
        <div className="sub">
          Si c'est toi qui l'as demandé, tout va bien. Sinon, préviens l'équipe tout de suite
          {SUPPORT_WHATSAPP ? '' : " (l'organisateur de ton cercle peut transmettre)"}, puis crée un nouveau code dans ton
          profil : celui donné par l'équipe cessera de marcher.
        </div>
        <FormError error={error} />
        <div className="btn-row">
          <button type="button" className="btn small" onClick={confirm} disabled={busy}>
            {busy ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
            C'est bien moi
          </button>
          {SUPPORT_WHATSAPP && (
            <a
              className="btn small wa"
              href={whatsappChatLink(SUPPORT_WHATSAPP, "Bonjour, mon code de secours Pépite a été changé et je n'ai rien demandé.")}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle strokeWidth={1.9} aria-hidden />
              Je n'ai rien demandé
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
