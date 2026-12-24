// Ce que chaque action fait arriver sur le téléphone des autres. Tout part après la réponse
// (pushLater) : la personne qui agit n'attend jamais, et une erreur d'envoi ne bloque rien.
import 'server-only';

import { dateLong, fcfa, plural, ticketNo } from '@/lib/format';

import { db } from './db';
import { pushLater, type PushMessage } from './push';

type Out = { to: string[]; message: PushMessage; options?: { urgency?: 'low' | 'normal' | 'high' } };

const circleUrl = (id: string) => `/app/cercle/${id}`;

/** Rappel privé envoyé par un membre. */
export function notifyReminder(roundId: string, memberId: string, fromName: string, message: string) {
  pushLater(async (): Promise<Out[]> => {
    const [r] = await db()`select c.id, c.name from rounds r join circles c on c.id = r.circle_id where r.id = ${roundId}`;
    if (!r) return [];
    return [
      {
        to: [memberId],
        message: { title: `Rappel de ${fromName} (${r.name})`, body: message, url: `${circleUrl(r.id)}?payer=${roundId}`, tag: `remind-${roundId}` },
        options: { urgency: 'high' },
      },
    ];
  });
}

/** Un membre déclare avoir payé : le bénéficiaire doit vérifier puis valider. */
export function notifyReceipt(roundId: string, payerId: string) {
  pushLater(async (): Promise<Out[]> => {
    const [r] = await db()`
      select c.id, c.name, c.amount, r.beneficiary_id, u.display_name as payer
      from rounds r join circles c on c.id = r.circle_id join users u on u.id = ${payerId}
      where r.id = ${roundId}
    `;
    if (!r) return [];
    return [
      {
        to: [r.beneficiary_id],
        message: {
          title: `${r.payer} t'a envoyé ${fcfa(r.amount)}`,
          body: `${r.name} : vérifie que l'argent est bien arrivé, puis valide son versement.`,
          url: circleUrl(r.id),
          tag: `validate-${r.id}`,
        },
      },
    ];
  });
}

/** Le bénéficiaire (ou l'admin) confirme un versement. Si tout le monde a payé, il est prévenu. */
export function notifyValidated(roundId: string, memberId: string, ticket: number | null) {
  pushLater(async (): Promise<Out[]> => {
    const [r] = await db()`
      select c.id, c.name, c.amount, r.beneficiary_id, b.display_name as beneficiary,
             (select count(*)::int from contributions k where k.round_id = r.id) as members,
             (select count(*)::int from contributions k where k.round_id = r.id and k.status <> 'paid') as left_to_pay
      from rounds r join circles c on c.id = r.circle_id join users b on b.id = r.beneficiary_id
      where r.id = ${roundId}
    `;
    if (!r) return [];
    const out: Out[] = [
      {
        to: [memberId],
        message: {
          title: 'Versement confirmé',
          body: `${r.beneficiary} a bien reçu tes ${fcfa(r.amount)} (${r.name}).${ticket ? ` Ticket N° ${ticketNo(ticket)} pour dimanche.` : ''}`,
          url: circleUrl(r.id),
          tag: `paid-${roundId}`,
        },
      },
    ];
    if (r.left_to_pay === 0) {
      out.push({
        to: [r.beneficiary_id],
        message: {
          title: 'Cagnotte complète',
          body: `Tout le monde a payé : ${fcfa(r.amount * r.members)} pour toi dans ${r.name}.`,
          url: circleUrl(r.id),
          tag: `validate-${r.id}`,
        },
      });
    }
    return out;
  });
}

/** Un litige tranché par l'équipe Pépite : le membre concerné est prévenu. */
export function notifyResolved(contributionId: string, decision: 'paid' | 'due') {
  pushLater(async (): Promise<Out[]> => {
    const [k] = await db()`
      select k.member_id, k.round_id, c.id as circle_id, c.name, c.amount
      from contributions k join rounds r on r.id = k.round_id join circles c on c.id = r.circle_id
      where k.id = ${contributionId}
    `;
    if (!k) return [];
    return [
      {
        to: [k.member_id],
        message:
          decision === 'paid'
            ? { title: 'Versement validé', body: `L'équipe Pépite a validé ton versement de ${fcfa(k.amount)} (${k.name}).`, url: circleUrl(k.circle_id), tag: `paid-${k.round_id}` }
            : {
                title: 'Reçu refusé',
                body: `L'équipe Pépite n'a pas pu confirmer ton versement de ${fcfa(k.amount)} (${k.name}). Il est de nouveau à faire.`,
                url: `${circleUrl(k.circle_id)}?payer=${k.round_id}`,
                tag: `paid-${k.round_id}`,
              },
      },
    ];
  });
}

/** Quelqu'un rejoint un cercle : l'organisateur suit le remplissage. */
export function notifyJoined(circleId: string, userId: string) {
  pushLater(async (): Promise<Out[]> => {
    const [c] = await db()`
      select c.name as circle, c.size, c.created_by, u.display_name as member,
             (select count(*)::int from circle_members m where m.circle_id = c.id) as members
      from circles c join users u on u.id = ${userId}
      where c.id = ${circleId}
    `;
    if (!c || c.created_by === userId) return [];
    const full = c.members >= c.size;
    return [
      {
        to: [c.created_by],
        message: {
          title: full ? `${c.circle} est complet` : `${c.member} a rejoint ${c.circle}`,
          body: full
            ? `${c.member} complète le cercle. Tu peux tirer l'ordre des tours au sort.`
            : `${c.members} sur ${c.size} membres. Encore ${plural(c.size - c.members, 'place', 'places')}.`,
          url: circleUrl(circleId),
          tag: `join-${circleId}`,
        },
      },
    ];
  });
}

/** L'ordre est tiré : chacun apprend son tour et la date du premier versement. */
export function notifyOrderDrawn(circleId: string, organizerId: string) {
  pushLater(async (): Promise<Out[]> => {
    const rounds = await db()`
      select r.beneficiary_id, r.number, r.due_on::text as due_on, c.name, c.amount,
             min(r.due_on) over ()::text as first_due
      from rounds r join circles c on c.id = r.circle_id
      where r.circle_id = ${circleId}
    `;
    return rounds
      .filter((r) => r.beneficiary_id !== organizerId)
      .map((r) => ({
        to: [r.beneficiary_id],
        message: {
          title: `${r.name} : l'ordre est tiré`,
          body: `Tu reçois la cagnotte au tour ${r.number}, le ${dateLong(r.due_on)}. Premier versement de ${fcfa(r.amount)} le ${dateLong(r.first_due)}.`,
          url: circleUrl(circleId),
          tag: `order-${circleId}`,
        },
      }));
  });
}

/** L'équipe Pépite a remplacé le code de secours : si ce n'est pas la personne, elle le sait tout de suite. */
export function notifyRecoveryReset(userId: string) {
  pushLater(async (): Promise<Out[]> => [
    {
      to: [userId],
      message: {
        title: 'Ton code de secours a été changé',
        body: "L'équipe Pépite t'a donné un nouveau code. Si tu n'as rien demandé, préviens-la tout de suite.",
        url: '/app',
        tag: 'recovery',
      },
      options: { urgency: 'high' },
    },
  ]);
}

/** Résultats du tirage du dimanche : les gagnants d'abord, puis les autres participants. */
export function notifyDrawResults(drawOn: string) {
  pushLater(async (): Promise<Out[]> => {
    const sql = db();
    const winners = await sql`
      select w.user_id, t.number, p.label
      from draw_winners w join draw_tickets t on t.id = w.ticket_id join draw_prizes p on p.id = w.prize_id
      where w.draw_on = ${drawOn}::date
    `;
    const others = await sql`
      select distinct t.user_id from draw_tickets t
      where t.draw_on = ${drawOn}::date and t.user_id not in (select user_id from draw_winners where draw_on = ${drawOn}::date)
    `;
    const out: Out[] = winners.map((w) => ({
      to: [w.user_id],
      message: { title: 'Tu as gagné au tirage du dimanche', body: `Ton ticket N° ${ticketNo(w.number)} gagne : ${w.label}. L'équipe Pépite te contacte pour te le remettre.`, url: '/app/tirage', tag: 'draw' },
      options: { urgency: 'high' },
    }));
    if (others.length > 0) {
      out.push({
        to: others.map((o) => o.user_id),
        message: {
          title: 'Résultats du tirage',
          body: `Pas cette fois : ${plural(winners.length, 'gagnant', 'gagnants')} ce dimanche. Chaque versement à l'heure te redonne un ticket.`,
          url: '/app/tirage',
          tag: 'draw',
        },
        options: { urgency: 'low' },
      });
    }
    return out;
  });
}
