'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { A } from '@/components/A';
import { Confetti } from '@/components/Confetti';
import {
  MessageCircle,
  Banknote,
  BellRing,
  CalendarClock,
  ChevronLeft,
  CircleCheck,
  Copy,
  Dices,
  HandCoins,
  Hourglass,
  Landmark,
  Lock,
  Receipt,
  Send,
  Share,
  Shield,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
  Wallet,
  BadgeCheck,
  Check,
  Clock,
} from '@/components/icons';
import { DeleteCircle } from '@/components/DeleteCircle';
import { CircleVerifiedSwitch, VerifiedMark } from '@/components/Identity';
import { JarRing, type RingMember } from '@/components/JarRing';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { ErrorNotice, FormError, PageSkeleton, Spinner, StatusPill } from '@/components/ui';
import { dateLong, dateShort, dateTime, fcfa, initial, per } from '@/lib/format';
import { useIsClient } from '@/lib/hooks';
import { reducedMotion, seen, useCountUp } from '@/lib/motion';
import { inviteMessage } from '@/lib/invite';
import { whatsappShareLink } from '@/lib/phone';
import { useCircle, useDeclare, useRemind, useValidate } from '@/lib/queries';
import type { CircleData, ContribStatus, Method } from '@/lib/types';
import { TEXT } from '@/lib/rules';

type PayTarget = { roundId: string; number: number; beneficiary: string; dueOn: string };
type RemindTarget = { roundId: string; memberId: string; name: string; beneficiary: string; dueOn: string; iAmBeneficiary: boolean };

const METHODS: { id: Method; label: string; Icon: typeof Smartphone }[] = [
  { id: 'mobile_money', label: 'Mobile money', Icon: Smartphone },
  { id: 'bank_transfer', label: 'Virement', Icon: Landmark },
  { id: 'cash', label: 'Espèces', Icon: Banknote },
];
const METHOD_LABEL: Record<Method, string> = { mobile_money: 'Mobile money', bank_transfer: 'Virement', cash: 'Espèces' };

export default function Cercle() {
  const { id } = useParams<{ id: string }>();
  const q = useCircle(id);
  const isClient = useIsClient();

  if (q.isPending) return <PageSkeleton />;
  if (q.isError)
    return (
      <div className="view">
        <A href="/app" className="back">
          <ChevronLeft strokeWidth={1.9} aria-hidden />
          Accueil
        </A>
        <ErrorNotice error={q.error} onRetry={() => q.refetch()} />
      </div>
    );

  const d = q.data;
  const origin = isClient ? window.location.origin : '';
  return (
    <div className="view">
      <A href="/app" className="back">
        <ChevronLeft strokeWidth={1.9} aria-hidden />
        Accueil
      </A>
      <div className="page-head">
        <div>
          <h1 className="h-app">{d.circle.name}</h1>
          <div className="sub">
            {fcfa(d.circle.amount)} {per(d.circle.frequency, d.circle.periodDays)} · {d.circle.size} membres
            {d.current ? ` · tour ${d.current.number} sur ${d.circle.size}` : ''}
          </div>
        </div>
        {d.circle.drawSeed && (
          <div className="actions">
            {d.current && d.circle.status === 'active' && (
              <a className="btn small wa" href={whatsappShareLink(circleRecap(d, origin))} target="_blank" rel="noopener noreferrer">
                <MessageCircle strokeWidth={1.9} aria-hidden />
                Envoyer le point sur WhatsApp
              </a>
            )}
            <A href={`/app/cercle/${d.circle.id}/ordre`} className="btn small ghost">
              <Dices strokeWidth={1.9} aria-hidden />
              Tirage de l'ordre
            </A>
          </div>
        )}
      </div>
      {d.circle.status === 'forming' ? <Forming d={d} /> : <Active d={d} />}
    </div>
  );
}

/** Le point du tour, prêt à coller dans le groupe WhatsApp du cercle. */
function circleRecap(d: CircleData, origin: string): string {
  const cur = d.current;
  if (!cur) return '';
  const name = (uid: string) => d.members.find((m) => m.id === uid)?.name ?? 'Un membre';
  const others = cur.contributions.filter((k) => k.memberId !== cur.beneficiaryId);
  const list = (s: string[]) => (s.length ? s.map(name).join(', ') : 'personne');
  const paid = others.filter((k) => k.status === 'paid').map((k) => k.memberId);
  const sent = others.filter((k) => k.status === 'sent').map((k) => k.memberId);
  const due = others.filter((k) => k.status === 'due').map((k) => k.memberId);
  return [
    `${d.circle.name}, tour ${cur.number} sur ${d.circle.size} : cagnotte de ${fcfa(d.circle.amount * d.circle.size)} pour ${name(cur.beneficiaryId)}, versements avant le ${dateLong(cur.dueOn)}.`,
    `Payé : ${list(paid)}.`,
    sent.length ? `Reçu à valider : ${list(sent)}.` : '',
    `En attente : ${list(due)}.`,
    origin ? `Suivre le cercle : ${origin}/app/cercle/${d.circle.id}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/* ---------- Cercle en formation : invitation ---------- */

function Forming({ d }: { d: CircleData }) {
  const toast = useToast();
  const isClient = useIsClient();
  const origin = isClient ? window.location.origin : '';
  const canShare = isClient && typeof navigator.share === 'function';

  const c = d.circle;
  const full = d.members.length >= c.size;
  const organizer = d.members.find((m) => m.role === 'organizer');
  const text = inviteMessage(c, origin);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Invitation copiée.', Copy);
    } catch {
      toast('Copie impossible : sélectionne le texte à la main.', Copy);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: `Cercle ${c.name}`, text });
    } catch {
      // partage annulé
    }
  };

  return (
    <div className="grid-2">
      <div className="col sticky">
      {!full && (
        <div className="card invite">
          <div className="eyebrow">Invitation</div>
          <div className="sub">Code d'invitation</div>
          <div className="code">{c.inviteCode}</div>
          <div className="msg">{text}</div>
          <div className="btn-row">
            <a className="btn" href={whatsappShareLink(text)} target="_blank" rel="noopener noreferrer">
              <MessageCircle strokeWidth={1.9} aria-hidden />
              Inviter sur WhatsApp
            </a>
            {canShare && (
              <button type="button" className="btn ghost" onClick={share}>
                <Share strokeWidth={1.9} aria-hidden />
                Partager l'invitation
              </button>
            )}
            <button type="button" className="btn ghost" onClick={copy}>
              <Copy strokeWidth={1.9} aria-hidden />
              Copier l'invitation
            </button>
          </div>
        </div>
      )}

      <div>
        {full && c.isOrganizer ? (
          <A href={`/app/cercle/${c.id}/ordre`} className="btn gold">
            <Dices strokeWidth={1.9} aria-hidden />
            Lancer le tirage de l'ordre
          </A>
        ) : full ? (
          <div className="notice">
            <Dices strokeWidth={1.9} aria-hidden />
            <span>Le cercle est complet. {organizer?.name ?? "L'organisateur"} va lancer le tirage de l'ordre.</span>
          </div>
        ) : (
          <div className="notice">
            <UserPlus strokeWidth={1.9} aria-hidden />
            <span>Le tirage de l'ordre se fait quand les {c.size} membres ont rejoint.</span>
          </div>
        )}
      </div>
      </div>

      <div className="col">
      <h2 className="section-h">
        {d.members.length} sur {c.size} ont rejoint
      </h2>
      <ul className="members">
        {d.members.map((m) => (
          <li key={m.id}>
            <div className="av mini">{initial(m.name)}</div>
            <div className="nm">
              {m.id === d.me ? `Toi (${m.name})` : m.name}
              {m.verified && <VerifiedMark />}
              <small>{m.role === 'organizer' ? 'Organise le cercle' : m.isNew ? 'Nouveau sur Pépite' : 'Membre'}</small>
            </div>
          </li>
        ))}
        {c.size - d.members.length > 3 ? (
          <li>
            <div className="av mini soft">
              <UserPlus strokeWidth={1.9} aria-hidden />
            </div>
            <div className="nm sub">{c.size - d.members.length} places libres</div>
          </li>
        ) : (
          Array.from({ length: c.size - d.members.length }, (_, i) => (
            <li key={`empty-${i}`}>
              <div className="av mini soft">
                <UserPlus strokeWidth={1.9} aria-hidden />
              </div>
              <div className="nm sub">Place libre</div>
            </li>
          ))
        )}
      </ul>
      {c.isOrganizer && (
        <div className="m-t14">
          <CircleVerifiedSwitch circleId={c.id} on={c.verifiedOnly} />
        </div>
      )}
      <Rules d={d} />
      {c.isOrganizer && <DeleteCircle circleId={c.id} name={c.name} others={d.members.length - 1} />}
      </div>
    </div>
  );
}

/* ---------- Cercle actif : le bocal et les versements ---------- */

/** Lien « J'ai payé » de l'accueil (?payer=<tour>) : la feuille de paiement s'ouvre directement. */
function payTargetFromLink(d: CircleData, roundId: string | null): PayTarget | null {
  if (!roundId) return null;
  const name = (uid: string) => d.members.find((m) => m.id === uid)?.name ?? 'Un membre';
  const cur = d.current;
  if (cur && cur.roundId === roundId && cur.beneficiaryId !== d.me) {
    const k = cur.contributions.find((x) => x.memberId === d.me);
    if (k?.status === 'due') return { roundId, number: cur.number, beneficiary: name(cur.beneficiaryId), dueOn: cur.dueOn };
  }
  const late = d.late.find((l) => l.roundId === roundId && l.memberId === d.me && l.status === 'due');
  if (late) return { roundId, number: late.number, beneficiary: name(late.beneficiaryId), dueOn: late.dueOn };
  return null;
}

function Active({ d }: { d: CircleData }) {
  const toast = useToast();
  const declare = useDeclare();
  const validate = useValidate();
  const remind = useRemind();
  const payer = useSearchParams().get('payer');
  const isClient = useIsClient();
  const origin = isClient ? window.location.origin : '';
  const [pay, setPay] = useState<PayTarget | null>(() => payTargetFromLink(d, payer));
  const [rem, setRem] = useState<RemindTarget | null>(null);
  // Validation : toujours confirmée, avec le reçu sous les yeux (évite de valider le mauvais membre).
  const [check, setCheck] = useState<{
    roundId: string;
    memberId: string;
    status: ContribStatus;
    method: Method | null;
    reference: string | null;
    sentAt: string | null;
  } | null>(null);
  const [method, setMethod] = useState<Method>('mobile_money');
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');

  const c = d.circle;
  const cur = d.current;
  const byId = new Map(d.members.map((m) => [m.id, m]));
  const nameOf = (uid: string) => byId.get(uid)?.name ?? 'Un membre';
  const ordered = [...d.members].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
  const roundOf = new Map(d.rounds.map((r) => [r.beneficiaryId, r]));

  if (!cur) return null;
  const status = new Map(cur.contributions.map((k) => [k.memberId, k]));
  const iReceive = cur.beneficiaryId === d.me;
  const ben = nameOf(cur.beneficiaryId);
  const paid = cur.contributions.filter((k) => k.status === 'paid').length;
  const sent = cur.contributions.filter((k) => k.status === 'sent').length;
  const due = c.size - paid - sent;
  const mine = status.get(d.me);
  const done = c.status === 'completed';
  const potFull = !done && paid >= c.size;

  const openPay = (t: PayTarget) => {
    setMethod('mobile_money');
    setReference('');
    declare.reset();
    setPay(t);
  };
  const openRemind = (t: RemindTarget) => {
    setMessage(
      `Salut ${t.name}, petit rappel pour la cagnotte de ${t.beneficiary} : ta part de ${fcfa(c.amount)} est attendue avant le ${dateLong(t.dueOn)}. Merci et bonne journée.`,
    );
    remind.reset();
    validate.reset();
    setRem(t);
  };
  const validating = (roundId: string, memberId: string) =>
    validate.isPending && validate.variables?.roundId === roundId && validate.variables?.memberId === memberId;
  const doValidate = (roundId: string, memberId: string, after?: () => void) =>
    validate.mutate(
      { roundId, memberId },
      {
        onSuccess: (r) => {
          after?.();
          toast(
            r.ticket
              ? `Versement de ${nameOf(memberId)} validé. Il gagne un ticket pour dimanche.`
              : `Versement de ${nameOf(memberId)} validé.`,
            CircleCheck,
          );
        },
        onError: (err) => toast(err.message),
      },
    );

  const ring: RingMember[] = ordered.map((m) => ({
    id: m.id,
    label: m.id === d.me ? 'Toi' : m.name,
    initial: initial(m.name),
    status: status.get(m.id)?.status ?? 'due',
    isBeneficiary: m.id === cur.beneficiaryId,
  }));

  const curTarget = (memberId: string): RemindTarget => ({
    roundId: cur.roundId,
    memberId,
    name: nameOf(memberId),
    beneficiary: iReceive ? 'toi' : ben,
    dueOn: cur.dueOn,
    iAmBeneficiary: iReceive,
  });

  const myLate = d.late.filter((l) => l.memberId === d.me || l.beneficiaryId === d.me);

  return (
    <>
      <div className="grid-2">
      <div className="col sticky">
      {done ? (
        <div className="card cta ok">
          <div className="row">
            <span className="itile">
              <BadgeCheck strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <b>Bravo, le cercle est bouclé</b>
              <div className="sub">Tout le monde a versé et reçu. Vous pouvez en relancer un ensemble.</div>
            </div>
          </div>
        </div>
      ) : iReceive ? (
        <div className="card cta gold">
          <div className="row">
            <span className="itile">
              <HandCoins strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <b>
                {potFull
                  ? `Cagnotte complète : tu as reçu ${fcfa(c.size * c.amount)}`
                  : `C'est ton tour : tu reçois ${fcfa(c.size * c.amount)}`}
              </b>
              <div className="sub">
                {potFull
                  ? "Tout le monde a versé sa part et tu as tout validé. Bravo à ton cercle."
                  : sent
                  ? `${sent} ${sent > 1 ? 'reçus attendent' : 'reçu attend'} ta validation. Valide dès que tu vois l'argent arriver.`
                  : "Valide chaque versement dès que tu vois l'argent arriver."}
              </div>
            </div>
          </div>
        </div>
      ) : mine?.status === 'due' ? (
        <div className="card cta">
          <div className="row">
            <span className="itile pend">
              <Wallet strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <b>
                Ta part : {fcfa(c.amount)} pour {ben}
              </b>
              <div className="sub">À verser avant le {dateLong(cur.dueOn)}.</div>
            </div>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => openPay({ roundId: cur.roundId, number: cur.number, beneficiary: ben, dueOn: cur.dueOn })}
          >
            <Receipt strokeWidth={1.9} aria-hidden />
            J'ai payé ma part
          </button>
        </div>
      ) : mine?.status === 'sent' ? (
        <div className="card cta">
          <div className="row">
            <span className="itile">
              <Hourglass strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <b>Reçu envoyé à {ben}</b>
              <div className="sub">{ben} valide dès que l'argent arrive.</div>
            </div>
          </div>
          <a
            className="btn small wa"
            href={whatsappShareLink(
              `J'ai envoyé ma part de ${fcfa(c.amount)} pour « ${c.name} » (tour ${cur.number})${mine?.reference ? `, référence ${mine.reference}` : ''}. Tu peux la valider sur Pépite : ${origin}/app/cercle/${c.id}`,
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle strokeWidth={1.9} aria-hidden />
            Prévenir {ben} sur WhatsApp
          </a>
        </div>
      ) : (
        <div className="card cta ok">
          <div className="row">
            <span className="itile">
              <CircleCheck strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <b>Ta part est validée</b>
              <div className="sub">Merci. Payée à l'heure, elle te rapporte un ticket pour dimanche.</div>
            </div>
          </div>
        </div>
      )}

      <div className="card pb-4 pot">
      <div className="ringwrap">
        <JarRing
          memoryKey={cur.roundId}
          members={ring}
          onSelect={
            done
              ? undefined
              : (m) => {
                  if (m.id === d.me) {
                    if (!iReceive) openPay({ roundId: cur.roundId, number: cur.number, beneficiary: ben, dueOn: cur.dueOn });
                  } else if (cur.remindedIds.includes(m.id)) toast(`Rappel déjà envoyé à ${m.label}.`, BellRing);
                  else openRemind(curTarget(m.id));
                }
          }
        />
      </div>
      <PotAmount roundId={cur.roundId} collected={paid * c.amount} total={c.size * c.amount} full={potFull} />
      <p className="sub center m-t6">
        {done
          ? 'Cercle terminé : chacun a reçu sa cagnotte.'
          : potFull
            ? `Tour ${cur.number} : cagnotte complète, ${iReceive ? 'tu as' : `${ben} a`} tout reçu.`
            : `Tour ${cur.number} : cagnotte pour ${iReceive ? 'toi' : ben}. Versements avant le ${dateLong(cur.dueOn)}.`}
      </p>
      <div className="counts">
        <span className="pill p-paid">
          <Check strokeWidth={2.4} aria-hidden />
          {paid} {paid > 1 ? 'payés' : 'payé'}
        </span>
        {sent > 0 && (
          <span className="pill p-sent">
            <Hourglass strokeWidth={2.4} aria-hidden />
            {sent} {sent > 1 ? 'reçus' : 'reçu'} à valider
          </span>
        )}
        {due > 0 && (
          <span className="pill p-due">
            <Clock strokeWidth={2.4} aria-hidden />
            {due} en attente
          </span>
        )}
      </div>
      </div>
      </div>

      <div className="col">
      {myLate.length > 0 && (
        <>
          <h2 className="section-h">Versements en retard</h2>
          <ul className="members">
            {myLate.map((l) => {
              const iAmMember = l.memberId === d.me;
              return (
                <li key={`${l.roundId}-${l.memberId}`}>
                  <div className="av mini soft">{initial(nameOf(iAmMember ? l.beneficiaryId : l.memberId))}</div>
                  <div className="nm">
                    {iAmMember ? `Ta part pour ${nameOf(l.beneficiaryId)}` : `${nameOf(l.memberId)} te doit ${fcfa(c.amount)}`}
                    <small>
                      Tour {l.number}, attendu le {dateShort(l.dueOn)}
                    </small>
                  </div>
                  {iAmMember && l.status === 'due' && (
                    <button
                      type="button"
                      className="linkbtn"
                      onClick={() =>
                        openPay({ roundId: l.roundId, number: l.number, beneficiary: nameOf(l.beneficiaryId), dueOn: l.dueOn })
                      }
                    >
                      <Wallet strokeWidth={1.9} aria-hidden />
                      Payer
                    </button>
                  )}
                  {!iAmMember && (
                    <button
                      type="button"
                      className="linkbtn"
                      disabled={validate.isPending}
                      onClick={() => {
                        validate.reset();
                        setCheck(l);
                      }}
                    >
                      {validating(l.roundId, l.memberId) ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
                      {l.status === 'sent' ? 'Valider' : "J'ai reçu"}
                    </button>
                  )}
                  <StatusPill status={l.status} late />
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 className="section-h">Membres</h2>
      <ul className="members">
        {ordered.map((m) => {
          const k = status.get(m.id);
          const r = roundOf.get(m.id);
          const isBen = m.id === cur.beneficiaryId;
          const when = !r
            ? ''
            : r.number < cur.number || done
              ? `A reçu le ${dateShort(r.dueOn)}`
              : isBen
                ? 'Reçoit ce tour-ci'
                : `Reçoit le ${dateShort(r.dueOn)}`;
          const detail =
            iReceive && k?.status === 'sent' && k.method
              ? ` · ${METHOD_LABEL[k.method]}${k.reference ? `, réf. ${k.reference}` : ''}${k.sentAt ? `, ${dateTime(k.sentAt)}` : ''}`
              : '';
          let action = null;
          if (!done && k?.status === 'due' && m.id === d.me && !iReceive) {
            action = (
              <button
                type="button"
                className="linkbtn"
                onClick={() => openPay({ roundId: cur.roundId, number: cur.number, beneficiary: ben, dueOn: cur.dueOn })}
              >
                <Wallet strokeWidth={1.9} aria-hidden />
                Payer
              </button>
            );
          } else if (!done && iReceive && k?.status === 'sent') {
            action = (
              <button
                type="button"
                className="linkbtn"
                disabled={validate.isPending}
                onClick={() => {
                  validate.reset();
                  setCheck({ roundId: cur.roundId, ...k });
                }}
              >
                {validating(cur.roundId, m.id) ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
                Valider
              </button>
            );
          } else if (!done && k?.status === 'due' && m.id !== d.me) {
            action = cur.remindedIds.includes(m.id) ? (
              <span className="sub">Rappel envoyé</span>
            ) : (
              <button type="button" className="linkbtn" onClick={() => openRemind(curTarget(m.id))}>
                <BellRing strokeWidth={1.9} aria-hidden />
                Rappel
              </button>
            );
          }
          return (
            <li key={m.id}>
              <div className={`av mini${k?.status === 'paid' ? '' : ' soft'}`}>{initial(m.name)}</div>
              <div className="nm">
                {m.id === d.me ? `Toi (${m.name})` : m.name}
                {m.verified && <VerifiedMark />}
                <small>
                  {when}
                  {detail}
                </small>
              </div>
              {action}
              {isBen && !done ? (
                <span className="pill p-gold">
                  <HandCoins strokeWidth={2.4} aria-hidden />
                  Reçoit
                </span>
              ) : k ? (
                <StatusPill status={k.status} />
              ) : null}
            </li>
          );
        })}
      </ul>

      <h2 className="section-h">Ordre des tours</h2>
      <div className="turns">
        {d.rounds.map((r) => {
          const isMine = r.beneficiaryId === d.me;
          const past = r.number < cur.number || done;
          const now = r.number === cur.number && !done;
          return (
            <div key={r.id} className={`turn${past ? ' past' : ''}${now ? ' now' : ''}${isMine ? ' mine' : ''}`}>
              <span>{dateShort(r.dueOn)}</span>
              <b>{isMine ? 'Toi' : nameOf(r.beneficiaryId)}</b>
              <small>{past ? 'Reçu' : now ? 'En cours' : isMine ? 'Ton tour' : ' '}</small>
            </div>
          );
        })}
      </div>
      <Rules d={d} />
      </div>
      </div>

      {/* Payer ma part */}
      <Sheet open={!!pay} onClose={() => setPay(null)} label="Payer ma part">
        {pay && (
          <>
            <h2 className="sheet-h">Payer ma part</h2>
            <p className="sub m-0">
              {fcfa(c.amount)} pour {pay.beneficiary}, tour {pay.number} de {c.name}.
            </p>
            <span className="fl">Comment as-tu payé ?</span>
            <div className="seg" role="group" aria-label="Moyen de paiement">
              {METHODS.map(({ id: mid, label, Icon }) => (
                <button key={mid} type="button" aria-pressed={method === mid} onClick={() => setMethod(mid)}>
                  <Icon strokeWidth={1.9} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
            <p className="sub m-t6">
              {method === 'mobile_money'
                ? 'Mixx by Yas ou Flooz : recopie la référence de la transaction.'
                : method === 'bank_transfer'
                  ? 'Recopie la référence du virement.'
                  : `Remets l'argent en main propre à ${pay.beneficiary}.`}
            </p>
            {method !== 'cash' && (
              <>
                <label className="fl" htmlFor="ref">
                  Référence de la transaction
                </label>
                <input
                  id="ref"
                  className="input"
                  maxLength={TEXT.paymentReferenceMax}
                  autoComplete="off"
                  placeholder={method === 'mobile_money' ? 'Référence Mixx ou Flooz' : 'Référence du virement'}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </>
            )}
            <FormError error={declare.error} />
            <button
              type="button"
              className="btn"
              disabled={declare.isPending}
              onClick={() =>
                declare.mutate(
                  { roundId: pay.roundId, method, reference: method === 'cash' ? '' : reference },
                  {
                    onSuccess: () => {
                      setPay(null);
                      toast(`Reçu envoyé à ${pay.beneficiary}. Il reste à valider.`, Send);
                    },
                  },
                )
              }
            >
              {declare.isPending ? <Spinner /> : <Send strokeWidth={1.9} aria-hidden />}
              <span>Envoyer à {pay.beneficiary} pour validation</span>
            </button>
            <p className="sub center m-t10">
              {pay.beneficiary} confirme quand l'argent arrive. Ton versement compte alors dans le bocal.
            </p>
          </>
        )}
      </Sheet>

      {/* Rappel privé */}
      <Sheet open={!!check} onClose={() => setCheck(null)} label="Valider un versement">
        {check && (
          <>
            <h2 className="sheet-h">As-tu reçu l'argent de {nameOf(check.memberId)} ?</h2>
            <dl className="receipt">
              <div>
                <dt>Membre</dt>
                <dd>{nameOf(check.memberId)}</dd>
              </div>
              <div>
                <dt>Montant attendu</dt>
                <dd className="num">{fcfa(c.amount)}</dd>
              </div>
              {check.status === 'sent' && check.method ? (
                <>
                  <div>
                    <dt>Moyen</dt>
                    <dd>{METHOD_LABEL[check.method]}</dd>
                  </div>
                  {check.reference && (
                    <div>
                      <dt>Référence</dt>
                      <dd className="num">{check.reference}</dd>
                    </div>
                  )}
                  {check.sentAt && (
                    <div>
                      <dt>Reçu envoyé</dt>
                      <dd>{dateTime(check.sentAt)}</dd>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <dt>Reçu</dt>
                  <dd>Aucun reçu envoyé dans Pépite</dd>
                </div>
              )}
            </dl>
            <p className="sub m-0">
              {check.status === 'sent' && check.method === 'mobile_money'
                ? `Vérifie le SMS de Mixx by Yas ou Flooz sur ton téléphone : le montant${check.reference ? ' et la référence' : ''} doivent correspondre. `
                : "Confirme seulement si l'argent est bien arrivé. "}
              Tu ne pourras pas annuler une validation toi-même.
            </p>
            <FormError error={validate.error} />
            <button
              type="button"
              className="btn"
              disabled={validate.isPending}
              onClick={() => doValidate(check.roundId, check.memberId, () => setCheck(null))}
            >
              {validate.isPending ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
              Oui, j'ai reçu {fcfa(c.amount)}
            </button>
            <button type="button" className="btn ghost" onClick={() => setCheck(null)}>
              Pas encore
            </button>
          </>
        )}
      </Sheet>

      <Sheet open={!!rem} onClose={() => setRem(null)} label="Envoyer un rappel">
        {rem && (
          <>
            <h2 className="sheet-h">Rappel pour {rem.name}</h2>
            <p className="sub lockline">
              <Lock strokeWidth={1.9} aria-hidden />
              Le message part en privé : {rem.name} le verra dans l'appli.
            </p>
            <label className="fl" htmlFor="rm-text">
              Message
            </label>
            <textarea id="rm-text" className="input" rows={4} maxLength={TEXT.reminderMax} value={message} onChange={(e) => setMessage(e.target.value)} />
            <FormError error={remind.error ?? validate.error} />
            <button
              type="button"
              className="btn"
              disabled={remind.isPending || !message.trim()}
              onClick={() =>
                remind.mutate(
                  { roundId: rem.roundId, memberId: rem.memberId, message },
                  {
                    onSuccess: () => {
                      setRem(null);
                      toast(`Rappel envoyé à ${rem.name}.`, BellRing);
                    },
                  },
                )
              }
            >
              {remind.isPending ? <Spinner /> : <BellRing strokeWidth={1.9} aria-hidden />}
              <span>Envoyer le rappel</span>
            </button>
            <a className="btn wa" href={whatsappShareLink(message)} target="_blank" rel="noopener noreferrer">
              <MessageCircle strokeWidth={1.9} aria-hidden />
              Envoyer sur WhatsApp
            </a>
            {rem.iAmBeneficiary && (
              <button
                type="button"
                className="btn ghost"
                disabled={validate.isPending}
                onClick={() => doValidate(rem.roundId, rem.memberId, () => setRem(null))}
              >
                {validating(rem.roundId, rem.memberId) ? <Spinner /> : <CircleCheck strokeWidth={1.9} aria-hidden />}
                {rem.name} m'a déjà payé
              </button>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}

/* ---------- Règles ---------- */

/** Montant de la cagnotte qui défile, et une pluie de pièces la première fois qu'elle est complète. */
function PotAmount({ roundId, collected, total, full }: { roundId: string; collected: number; total: number; full: boolean }) {
  const shown = useCountUp(collected);
  const [party, setParty] = useState(false);
  useEffect(() => {
    if (!full || seen.get(`full:${roundId}`)) return;
    seen.set(`full:${roundId}`, '1');
    if (reducedMotion()) return;
    const on = setTimeout(() => setParty(true), 900);
    const off = setTimeout(() => setParty(false), 3600);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [full, roundId]);
  return (
    <>
      {party && <Confetti />}
      <div className={`amount num${full ? ' is-full' : ''}`}>
        {fcfa(shown)}
        <small>sur {fcfa(total)}</small>
      </div>
    </>
  );
}

function Rules({ d }: { d: CircleData }) {
  const c = d.circle;
  return (
    <>
      <h2 className="section-h">Les règles du cercle</h2>
      <ul className="ilist">
        <li>
          <CalendarClock strokeWidth={1.9} aria-hidden />
          <span>
            Versement de {fcfa(c.amount)} {per(c.frequency, c.periodDays)}, avant chaque date limite.
          </span>
        </li>
        <li>
          <CircleCheck strokeWidth={1.9} aria-hidden />
          <span>Celui qui reçoit valide chaque versement dès qu'il voit l'argent.</span>
        </li>
        {c.newMembersLast && (
          <li>
            <UserPlus strokeWidth={1.9} aria-hidden />
            <span>Un nouveau membre sans historique passe en fin d'ordre.</span>
          </li>
        )}
        {c.depositRequired && (
          <li>
            <Shield strokeWidth={1.9} aria-hidden />
            <span>Caution d'un versement par membre, rendue à la fin du cercle.</span>
          </li>
        )}
        {c.verifiedOnly && (
          <li>
            <BadgeCheck strokeWidth={1.9} aria-hidden />
            <span>Réservé aux profils vérifiés : chaque nouveau membre a montré son portrait et sa pièce à Pépite.</span>
          </li>
        )}
        <li>
          <Users strokeWidth={1.9} aria-hidden />
          <span>L'argent passe directement entre les membres. Pépite organise les tours, les rappels et les preuves.</span>
        </li>
        {c.drawSeed && (
          <li>
            <ShieldCheck strokeWidth={1.9} aria-hidden />
            <span>
              Ordre tiré au sort, code de vérification <b className="num">{c.drawSeed}</b>.{' '}
              <A className="text-link" href={`/app/cercle/${c.id}/ordre`}>
                Voir le tirage
              </A>
            </span>
          </li>
        )}
      </ul>
    </>
  );
}
