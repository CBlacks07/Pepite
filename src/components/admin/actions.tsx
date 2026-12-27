'use client';

// Boutons d'action de l'administration. Chaque action appelle /api/admin/*,
// puis recharge la page serveur (router.refresh) pour afficher l'état à jour.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';

import { api } from '@/lib/api';
import { fcfa } from '@/lib/format';
import { whatsappChatLink } from '@/lib/phone';
import { DRAW, TEXT, maxTicketsText } from '@/lib/rules';

import { CalendarArrowUp, CircleCheck, CircleSlash, Copy, Gift, Pencil, KeyRound, MessageCircle, Plus, RotateCw, ShieldAlert, Ticket, UserCheck, UserX, X } from '../icons';
import { Sheet } from '../Sheet';
import { useToast } from '../Toast';
import { FormError, Spinner } from '../ui';

function useAction() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function run(path: string, body: unknown, done: string, method = 'POST') {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Record<string, unknown>>(path, { method, body });
      toast(done);
      router.refresh();
      return r;
    } catch (err) {
      setError(err);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error, reset: () => setError(null) };
}

/** Bouton + fenêtre de confirmation avec une note obligatoire. */
function ConfirmWithNote({
  trigger,
  title,
  text,
  noteLabel,
  confirmLabel,
  danger,
  onConfirm,
}: {
  trigger: (open: () => void) => ReactNode;
  title: string;
  text: string;
  noteLabel: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: (note: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onConfirm(note.trim());
    setBusy(false);
    if (ok) {
      setOpen(false);
      setNote('');
    }
  };
  return (
    <>
      {trigger(() => setOpen(true))}
      <Sheet open={open} onClose={() => setOpen(false)} label={title}>
        <form onSubmit={submit}>
          <h2 className="sheet-h">{title}</h2>
          <p className="sub m-0">
            {text}
          </p>
          <label className="fl" htmlFor="admin-note">
            {noteLabel}
          </label>
          <textarea
            id="admin-note"
            className="input"
            rows={3}
            maxLength={TEXT.adminNoteMax}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
          />
          <button className={`btn${danger ? ' danger' : ''}`} disabled={busy || note.trim().length < TEXT.adminNoteMin}>
            {busy ? <Spinner /> : null}
            {confirmLabel}
          </button>
          <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
            Annuler
          </button>
        </form>
      </Sheet>
    </>
  );
}

export function BlockUserButton({ userId, blocked, name }: { userId: string; blocked: boolean; name: string }) {
  const { run, busy, error } = useAction();
  if (blocked) {
    return (
      <div>
        <button
          type="button"
          className="btn ghost"
          disabled={busy}
          onClick={() => run(`/api/admin/users/${userId}/block`, { blocked: false }, `Compte de ${name} rétabli.`)}
        >
          {busy ? <Spinner /> : <UserCheck strokeWidth={1.9} aria-hidden />}
          Rétablir le compte
        </button>
        <FormError error={error} />
      </div>
    );
  }
  return (
    <div>
      <ConfirmWithNote
        title={`Suspendre ${name}`}
        text="La personne est déconnectée partout et ne peut plus se reconnecter tant que le compte est suspendu. Ses cercles restent visibles par les autres membres."
        noteLabel="Motif (gardé dans le journal)"
        confirmLabel="Suspendre le compte"
        danger
        trigger={(open) => (
          <button type="button" className="btn ghost danger" onClick={open}>
            <UserX strokeWidth={1.9} aria-hidden />
            Suspendre
          </button>
        )}
        onConfirm={async (reason) =>
          !!(await run(`/api/admin/users/${userId}/block`, { blocked: true, reason }, `Compte de ${name} suspendu.`))
        }
      />
      <FormError error={error} />
    </div>
  );
}

export function FreeTicketButton({ userId, name }: { userId: string; name: string }) {
  const { run, error } = useAction();
  return (
    <div>
      <ConfirmWithNote
        title="Ticket de participation gratuite"
        text={`Ajoute un ticket à ${name} pour le prochain tirage, sans versement (article 5 du règlement). ${maxTicketsText}.`}
        noteLabel="Demande reçue par (message, appel…)"
        confirmLabel="Ajouter le ticket"
        trigger={(open) => (
          <button type="button" className="btn ghost" onClick={open}>
            <Ticket strokeWidth={1.9} aria-hidden />
            Ticket gratuit
          </button>
        )}
        onConfirm={async (note) => !!(await run(`/api/admin/users/${userId}/ticket`, { note }, 'Ticket ajouté.'))}
      />
      <FormError error={error} />
    </div>
  );
}

/**
 * Code de secours oublié : un nouveau code, montré une seule fois, à envoyer en privé.
 * La note (comment l'identité a été vérifiée) reste dans le journal.
 */
export function ResetRecoveryButton({ userId, name, whatsapp }: { userId: string; name: string; whatsapp: string | null }) {
  const { run, error } = useAction();
  const toast = useToast();
  const [code, setCode] = useState<string | null>(null);
  const message = (c: string) =>
    `Bonjour ${name}, c'est l'équipe Pépite. Ton nouveau code de secours : ${c}. Sur ${window.location.origin}/connexion, choisis « J'ai déjà un compte » et entre ce code. Garde-le pour toi : il donne accès à ton compte.`;
  return (
    <div>
      <ConfirmWithNote
        title={`Nouveau code de secours pour ${name}`}
        text="Avant tout, vérifie que c'est bien la personne : message depuis le numéro WhatsApp de son profil, ou confirmation par l'organisateur de son cercle. L'ancien code cessera de marcher, et la personne verra une alerte à sa prochaine visite."
        noteLabel="Comment tu as vérifié son identité (gardé dans le journal)"
        confirmLabel="Créer le nouveau code"
        trigger={(open) => (
          <button type="button" className="btn ghost" onClick={open}>
            <KeyRound strokeWidth={1.9} aria-hidden />
            Code de secours
          </button>
        )}
        onConfirm={async (note) => {
          const r = await run(`/api/admin/users/${userId}/recovery`, { note }, 'Nouveau code créé.');
          if (r && typeof r.recoveryCode === 'string') setCode(r.recoveryCode);
          return !!r;
        }}
      />
      <FormError error={error} />
      <Sheet open={!!code} onClose={() => setCode(null)} label="Nouveau code de secours">
        {code && (
          <div>
            <h2 className="sheet-h">Nouveau code de {name}</h2>
            <div className="recovery-code">{code}</div>
            <p className="sub m-0">
              Il ne sera plus affiché. Envoie-le à {name} en privé, jamais dans un groupe.
            </p>
            <div className="btn-row">
              {whatsapp && (
                <a className="btn wa" href={whatsappChatLink(whatsapp, message(code))} target="_blank" rel="noreferrer">
                  <MessageCircle strokeWidth={1.9} aria-hidden />
                  Envoyer sur WhatsApp
                </a>
              )}
              <button
                type="button"
                className="btn ghost"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(message(code));
                    toast('Message copié.', Copy);
                  } catch {
                    toast('Copie impossible : recopie le code à la main.');
                  }
                }}
              >
                <Copy strokeWidth={1.9} aria-hidden />
                Copier le message
              </button>
              <button type="button" className="btn ghost" onClick={() => setCode(null)}>
                Fermer
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

export function ResolveButtons({
  contributionId,
  status,
  member,
  beneficiary,
  amount,
}: {
  contributionId: string;
  status: 'sent' | 'due';
  member: string;
  beneficiary: string;
  amount: number;
}) {
  const { run, error } = useAction();
  const path = `/api/admin/contributions/${contributionId}/resolve`;
  return (
    <div className="actions-end">
      <ConfirmWithNote
        title="Valider ce versement"
        text={`Tu confirmes que ${member} a bien remis ${fcfa(amount)} à ${beneficiary}, à la place de ${beneficiary}. Le versement compte alors dans le bocal.`}
        noteLabel="Preuve vérifiée (référence, échange…)"
        confirmLabel="Valider le versement"
        trigger={(open) => (
          <button type="button" className="linkbtn" onClick={open}>
            <CircleCheck strokeWidth={1.9} aria-hidden />
            Valider
          </button>
        )}
        onConfirm={async (note) => !!(await run(path, { decision: 'paid', note }, 'Versement validé.'))}
      />
      {status === 'sent' && (
        <ConfirmWithNote
          title="Refuser le reçu"
          text={`Le reçu de ${member} est retiré et le versement repasse « en attente ». À utiliser si l'argent n'est jamais arrivé.`}
          noteLabel="Raison"
          confirmLabel="Refuser le reçu"
          danger
          trigger={(open) => (
            <button type="button" className="linkbtn text-danger" onClick={open}>
              <ShieldAlert strokeWidth={1.9} aria-hidden />
              Refuser
            </button>
          )}
          onConfirm={async (note) => !!(await run(path, { decision: 'due', note }, 'Reçu refusé.'))}
        />
      )}
      <FormError error={error} />
    </div>
  );
}

export function IdentityButtons({ checkId, name }: { checkId: string; name: string }) {
  const { run, busy, error } = useAction();
  const path = `/api/admin/identity/${checkId}`;
  return (
    <div className="actions-end">
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => run(path, { approve: true }, `Identité de ${name} vérifiée.`)}
      >
        {busy ? <Spinner /> : <UserCheck strokeWidth={1.9} aria-hidden />}
        Valider : c'est la même personne
      </button>
      <ConfirmWithNote
        title="Refuser la vérification"
        text={`${name} verra ce motif et pourra recommencer. Les photos sont effacées dans tous les cas.`}
        noteLabel="Motif (montré au membre)"
        confirmLabel="Refuser"
        danger
        trigger={(open) => (
          <button type="button" className="btn ghost danger" onClick={open} disabled={busy}>
            <UserX strokeWidth={1.9} aria-hidden />
            Refuser
          </button>
        )}
        onConfirm={async (note) => !!(await run(path, { approve: false, reason: note }, 'Vérification refusée.'))}
      />
      <FormError error={error} />
    </div>
  );
}

export function DrawSponsorForm({ drawOn, sponsorName, sponsorContact }: { drawOn: string; sponsorName: string | null; sponsorContact: string | null }) {
  const { run, busy, error } = useAction();
  const [name, setName] = useState(sponsorName ?? '');
  const [contact, setContact] = useState(sponsorContact ?? '');
  return (
    <form
      className="form-grid three"
      onSubmit={(e) => {
        e.preventDefault();
        run('/api/admin/draws', { drawOn, sponsorName: name, sponsorContact: contact }, 'Partenaire enregistré.');
      }}
    >
      <div>
        <label className="fl" htmlFor={`sp-name-${drawOn}`}>
          Partenaire de la semaine
        </label>
        <input id={`sp-name-${drawOn}`} className="input" maxLength={DRAW.sponsorNameMax} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du partenaire" />
      </div>
      <div>
        <label className="fl" htmlFor={`sp-contact-${drawOn}`}>
          Contact (interne)
        </label>
        <input id={`sp-contact-${drawOn}`} className="input" maxLength={DRAW.sponsorContactMax} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Personne, téléphone" />
      </div>
      <button className="btn" disabled={busy}>
        {busy ? <Spinner /> : null}
        Enregistrer
      </button>
      <FormError error={error} />
    </form>
  );
}

export function AddPrizeForm({ drawOn }: { drawOn: string }) {
  const { run, busy, error } = useAction();
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [quantity, setQuantity] = useState('1');
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(
          `/api/admin/draws/${drawOn}/prizes`,
          { label, value: Number(value), quantity: Number(quantity) },
          'Lot ajouté.',
        );
        if (ok) {
          setLabel('');
          setValue('');
          setQuantity('1');
        }
      }}
    >
      <div>
        <label className="fl" htmlFor={`pz-label-${drawOn}`}>
          Lot
        </label>
        <input id={`pz-label-${drawOn}`} className="input" maxLength={DRAW.prizeLabelMax} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Crédit téléphone" required />
      </div>
      <div>
        <label className="fl" htmlFor={`pz-value-${drawOn}`}>
          Valeur (F CFA)
        </label>
        <input id={`pz-value-${drawOn}`} className="input" type="number" min={1} step={1} value={value} onChange={(e) => setValue(e.target.value)} placeholder="2000" required />
      </div>
      <div>
        <label className="fl" htmlFor={`pz-qty-${drawOn}`}>
          Quantité
        </label>
        <input id={`pz-qty-${drawOn}`} className="input" type="number" min={1} max={1000} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
      </div>
      <button className="btn" disabled={busy}>
        {busy ? <Spinner /> : <Plus strokeWidth={1.9} aria-hidden />}
        Ajouter
      </button>
      <FormError error={error} />
    </form>
  );
}

export function DeletePrizeButton({ prizeId }: { prizeId: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button
        type="button"
        className="linkbtn text-danger"
        disabled={busy}
        onClick={() => run(`/api/admin/prizes/${prizeId}`, undefined, 'Lot retiré.', 'DELETE')}
        aria-label="Retirer ce lot"
      >
        {busy ? <Spinner /> : <X strokeWidth={1.9} aria-hidden />}
        Retirer
      </button>
      <FormError error={error} />
    </>
  );
}

export function RunDrawButton({ drawOn, tickets }: { drawOn: string; tickets: number }) {
  const { run, error } = useAction();
  return (
    <div>
      <ConfirmWithNote
        title="Lancer le tirage"
        text={`${tickets} ticket(s) en jeu. Le code de vérification est tiré par le serveur et les gagnants sont publiés aussitôt. Cette action ne peut pas être annulée.`}
        noteLabel="Présent(s) lors du tirage (témoin, huissier…)"
        confirmLabel="Lancer le tirage maintenant"
        trigger={(open) => (
          <button type="button" className="btn gold" onClick={open}>
            <RotateCw strokeWidth={1.9} aria-hidden />
            Lancer le tirage
          </button>
        )}
        onConfirm={async (note) => !!(await run(`/api/admin/draws/${drawOn}/run`, { note }, 'Tirage effectué, gagnants publiés.'))}
      />
      <FormError error={error} />
    </div>
  );
}

export function DeliveredButton({ winnerId }: { winnerId: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button
        type="button"
        className="linkbtn"
        disabled={busy}
        onClick={() => run(`/api/admin/winners/${winnerId}/delivered`, {}, 'Lot marqué comme remis.')}
      >
        {busy ? <Spinner /> : <Gift strokeWidth={1.9} aria-hidden />}
        Marquer remis
      </button>
      <FormError error={error} />
    </>
  );
}

/** Tirage passé qui n'a rien à tirer : le clore, en reportant ou non ses lots. */
export function CloseDrawButtons({ drawOn, hasPrizes, nextLabel }: { drawOn: string; hasPrizes: boolean; nextLabel: string }) {
  const { run, busy, error } = useAction();
  const [confirm, setConfirm] = useState<null | boolean>(null);
  return (
    <div>
      <div className="btn-row m-0">
        {hasPrizes && (
          <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(true)}>
            <CalendarArrowUp strokeWidth={1.9} aria-hidden />
            Reporter les lots au {nextLabel}
          </button>
        )}
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setConfirm(false)}>
          <CircleSlash strokeWidth={1.9} aria-hidden />
          Clore sans gagnant
        </button>
      </div>
      <FormError error={error} />
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} label="Clore le tirage">
        <h2 className="sheet-h">{confirm ? `Reporter les lots au ${nextLabel} ?` : 'Clore ce tirage sans gagnant ?'}</h2>
        <p className="sub m-0">
          {confirm
            ? "Les lots et le partenaire passent au prochain dimanche. Ce tirage-ci est clos sans gagnant."
            : hasPrizes
              ? "Le tirage est clos sans gagnant et ses lots ne sont pas reportés. C'est définitif."
              : "Le tirage est clos sans gagnant. C'est définitif."}
        </p>
        <div className="btn-row">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={async () => {
              const ok = await run(
                `/api/admin/draws/${drawOn}/close`,
                { carry: !!confirm },
                confirm ? `Lots reportés au ${nextLabel}.` : 'Tirage clos.',
              );
              if (ok) setConfirm(null);
            }}
          >
            {busy ? <Spinner /> : null}
            {confirm ? 'Reporter les lots' : 'Clore le tirage'}
          </button>
          <button type="button" className="btn ghost" onClick={() => setConfirm(null)}>
            Annuler
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/** Reprendre les lots du dernier dimanche qui en avait. */
export function CopyPrizesButton({ drawOn }: { drawOn: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button type="button" className="btn ghost small" disabled={busy} onClick={() => run(`/api/admin/draws/${drawOn}/copy`, {}, 'Lots repris.')}>
        {busy ? <Spinner /> : <Copy strokeWidth={1.9} aria-hidden />}
        Reprendre les lots de la dernière fois
      </button>
      <FormError error={error} />
    </>
  );
}

/** Modifier un lot (fenêtre). */
export function EditPrizeButton({ prize }: { prize: { id: string; label: string; value: number; quantity: number } }) {
  const { run, busy, error, reset } = useAction();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(prize.label);
  const [value, setValue] = useState(String(prize.value));
  const [quantity, setQuantity] = useState(String(prize.quantity));
  const id = `ep-${prize.id.slice(0, 8)}`;
  return (
    <>
      <button
        type="button"
        className="linkbtn"
        onClick={() => {
          setLabel(prize.label);
          setValue(String(prize.value));
          setQuantity(String(prize.quantity));
          reset();
          setOpen(true);
        }}
      >
        <Pencil strokeWidth={1.9} aria-hidden />
        Modifier
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Modifier le lot">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await run(`/api/admin/prizes/${prize.id}`, { label, value: Number(value), quantity: Number(quantity) }, 'Lot modifié.', 'PATCH');
            if (ok) setOpen(false);
          }}
        >
          <h2 className="sheet-h">Modifier le lot</h2>
          <label className="fl" htmlFor={`${id}-l`}>
            Lot
          </label>
          <input id={`${id}-l`} className="input" maxLength={DRAW.prizeLabelMax} value={label} onChange={(e) => setLabel(e.target.value)} required />
          <label className="fl" htmlFor={`${id}-v`}>
            Valeur (F CFA)
          </label>
          <input id={`${id}-v`} className="input" type="number" min={1} step={1} value={value} onChange={(e) => setValue(e.target.value)} required />
          <label className="fl" htmlFor={`${id}-q`}>
            Quantité
          </label>
          <input id={`${id}-q`} className="input" type="number" min={1} max={1000} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          <FormError error={error} />
          <div className="btn-row">
            <button className="btn" disabled={busy}>
              {busy ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
              Enregistrer
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Annuler
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
