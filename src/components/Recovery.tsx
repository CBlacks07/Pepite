'use client';

// Accueil : demandes de récupération que je peux confirmer, et alerte si quelqu'un
// demande à récupérer mon propre compte (avec « Ce n'est pas moi »).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '@/lib/api';
import { dateTime, relative } from '@/lib/format';

import { CircleCheck, ShieldAlert, ShieldCheck, UserX, X } from './icons';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';

type Inbox = {
  toDecide: { id: string; name: string; circle: string; circleId: string; checkCode: string; createdAt: string }[];
  aboutMe: { id: string; status: 'pending' | 'approved'; circle: string; createdAt: string; availableAt: string | null }[];
};

export function RecoveryInbox() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['recovery-inbox'], queryFn: () => api<Inbox>('/api/recovery/inbox'), refetchInterval: 60_000 });
  const [open, setOpen] = useState<Inbox['toDecide'][number] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (!q.data) return null;
  const { toDecide, aboutMe } = q.data;

  async function decide(approve: boolean) {
    if (!open) return;
    setBusy(approve ? 'yes' : 'no');
    setError(null);
    try {
      await api(`/api/recovery/${open.id}/decide`, { body: { approve } });
      await qc.invalidateQueries({ queryKey: ['recovery-inbox'] });
      toast(
        approve ? `Confirmé : ${open.name} retrouvera son compte dans 24 h.` : `Demande de ${open.name} refusée.`,
        approve ? CircleCheck : UserX,
      );
      setOpen(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  async function cancelMine() {
    setBusy('cancel');
    setError(null);
    try {
      await api('/api/recovery/cancel', { body: {} });
      await qc.invalidateQueries({ queryKey: ['recovery-inbox'] });
      toast('Demande annulée. Ton compte reste sur tes appareils.', ShieldCheck);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {aboutMe.length > 0 && (
        <div className="notice error mb-18" role="alert">
          <ShieldAlert strokeWidth={1.9} aria-hidden />
          <div>
            <b>Quelqu'un demande à récupérer ton compte</b>
            <div className="sub">
              Demande faite {relative(aboutMe[0].createdAt)} dans « {aboutMe[0].circle} »
              {aboutMe[0].availableAt
                ? `, déjà confirmée : le compte passera sur un autre téléphone le ${dateTime(aboutMe[0].availableAt)}.`
                : ", en attente de confirmation."}{' '}
              Si c'est toi sur un nouveau téléphone, tout va bien. Sinon, annule tout de suite.
            </div>
            {!open && <FormError error={error} />}
            <button type="button" className="btn small danger m-t10" disabled={busy !== null} onClick={cancelMine}>
              {busy === 'cancel' ? <Spinner /> : <X strokeWidth={1.9} aria-hidden />}
              Ce n'est pas moi, annuler
            </button>
          </div>
        </div>
      )}

      {toDecide.map((r) => (
        <div key={r.id} className="notice mb-18" role="status">
          <ShieldCheck strokeWidth={1.9} aria-hidden />
          <div>
            <b>{r.name} demande à récupérer son compte</b>
            <div className="sub">
              « {r.circle} », {relative(r.createdAt)}. Tu es la personne qui peut confirmer que c'est bien lui ou elle.
            </div>
            <button
              type="button"
              className="btn small m-t10"
              onClick={() => {
                setError(null);
                setOpen(r);
              }}
            >
              Vérifier la demande
            </button>
          </div>
        </div>
      ))}

      <Sheet open={!!open} onClose={() => setOpen(null)} label="Demande de récupération">
        {open && (
          <>
            <h2 className="sheet-h">Est-ce vraiment {open.name} ?</h2>
            <p className="sub m-0">
              {open.name} dit avoir perdu son téléphone et demande à récupérer son compte. Avant de confirmer :
            </p>
            <ol className="plain-list">
              <li>
                Appelle {open.name} sur son numéro habituel, ou vois-le en personne. Ne te fie pas à un simple message.
              </li>
              <li>Demande-lui le code affiché sur son nouveau téléphone. Il doit être :</li>
            </ol>
            <div className="recovery-code">{open.checkCode}</div>
            <p className="sub m-0">
              Si tu confirmes, son compte passera sur le nouveau téléphone dans 24 h, et l'ancien sera déconnecté. Tu
              n'as accès à rien de son compte.
            </p>
            <FormError error={error} />
            <div className="btn-row">
              <button type="button" className="btn" disabled={busy !== null} onClick={() => decide(true)}>
                {busy === 'yes' ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
                C'est bien {open.name}, je confirme
              </button>
              <button type="button" className="btn ghost danger" disabled={busy !== null} onClick={() => decide(false)}>
                {busy === 'no' ? <Spinner /> : <UserX strokeWidth={1.9} aria-hidden />}
                Je refuse
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
