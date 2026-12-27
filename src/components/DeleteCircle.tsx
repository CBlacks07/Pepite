'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Trash2 } from './icons';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';

/** Organisateur : supprimer un cercle tant que l'ordre n'est pas tiré. */
export function DeleteCircle({ circleId, name, others }: { circleId: string; name: string; others: number }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/circles/${circleId}`, { method: 'DELETE' });
      qc.removeQueries({ queryKey: ['circle', circleId] });
      await qc.invalidateQueries({ queryKey: ['home'] });
      toast(`Cercle « ${name} » supprimé.`, Trash2);
      router.replace('/app');
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="linkbtn text-danger m-t14" onClick={() => setOpen(true)}>
        <Trash2 strokeWidth={1.9} aria-hidden />
        Supprimer ce cercle
      </button>
      <Sheet open={open} onClose={() => !busy && setOpen(false)} label="Supprimer le cercle">
        <h2 className="sheet-h">Supprimer « {name} » ?</h2>
        <p className="sub m-0">
          {others > 0
            ? `${plural(others, 'membre a', 'membres ont')} déjà rejoint : ${others > 1 ? 'ils seront prévenus' : 'il sera prévenu'}. `
            : ''}
          Aucun versement n'a encore eu lieu. Le lien d'invitation ne marchera plus, et c'est définitif.
        </p>
        <FormError error={error} />
        <div className="btn-row">
          <button type="button" className="btn danger" onClick={remove} disabled={busy}>
            {busy ? <Spinner /> : <Trash2 strokeWidth={1.9} aria-hidden />}
            Supprimer le cercle
          </button>
          <button type="button" className="btn ghost" onClick={() => setOpen(false)} disabled={busy}>
            Annuler
          </button>
        </div>
      </Sheet>
    </>
  );
}
