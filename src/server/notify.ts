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

/** Un cercle pas encore démarré a été supprimé : ses membres l'apprennent. */
export function notifyCircleDeleted(memberIds: string[], circle: string, organizer: string) {
  if (!memberIds.length) return;
  pushLater(async (): Promise<Out[]> => [
    {
      to: memberIds,
      message: {
        title: `${circle} a été supprimé`,
        body: `${organizer} a supprimé le cercle avant le tirage de l'ordre. Aucun versement n'avait eu lieu.`,
        url: '/app',
      },
    },
  ]);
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

/**
 * Demande de récupération : ceux qui peuvent confirmer sont prévenus, et la personne
 * elle-même aussi, sur ses anciens appareils, pour pouvoir annuler si ce n'est pas elle.
 */
export function notifyRecoveryRequested(recoveryId: string) {
  pushLater(async (): Promise<Out[]> => {
    const sql = db();
    const [a] = await sql`
      select a.user_id, a.check_code, c.name as circle, u.display_name as name,
             (select role from circle_members where circle_id = a.circle_id and user_id = a.user_id) as role
      from account_recoveries a join circles c on c.id = a.circle_id join users u on u.id = a.user_id
      where a.id = ${recoveryId}
    `;
    if (!a) return [];
    const judges = await sql`
      select user_id from circle_members
      where circle_id = (select circle_id from account_recoveries where id = ${recoveryId})
        and user_id <> ${a.user_id}
        and (role = 'organizer' or ${a.role} = 'organizer')
    `;
    return [
      {
        to: judges.map((j) => j.user_id),
        message: {
          title: `${a.name} demande à récupérer son compte`,
          body: `${a.circle} : appelle-le ou vois-le avant de confirmer. Code affiché sur son téléphone : ${a.check_code}.`,
          url: '/app',
          tag: `recovery-${recoveryId}`,
        },
        options: { urgency: 'high' },
      },
      {
        to: [a.user_id],
        message: {
          title: "Quelqu'un demande à récupérer ton compte",
          body: "Si c'est toi sur un nouveau téléphone, tout va bien. Sinon, ouvre Pépite et annule la demande.",
          url: '/app',
          tag: 'recovery-me',
        },
        options: { urgency: 'high' },
      },
    ];
  });
}

/** Demande confirmée : la personne a 24 h pour annuler depuis un ancien appareil. */
export function notifyRecoveryApproved(recoveryId: string) {
  pushLater(async (): Promise<Out[]> => {
    const [a] = await db()`
      select a.user_id, d.display_name as judge
      from account_recoveries a left join users d on d.id = a.decided_by
      where a.id = ${recoveryId} and a.status = 'approved'
    `;
    if (!a) return [];
    return [
      {
        to: [a.user_id],
        message: {
          title: 'Récupération de ton compte confirmée',
          body: `${a.judge ?? 'Ton cercle'} a confirmé. Ton compte passera sur le nouveau téléphone dans 24 h. Ce n'est pas toi ? Ouvre Pépite et annule.`,
          url: '/app',
          tag: 'recovery-me',
        },
        options: { urgency: 'high' },
      },
    ];
  });
}

/** Un nouvel appareil s'est connecté avec un QR code. */
export function notifyDeviceLinked(userId: string, label: string) {
  pushLater(async (): Promise<Out[]> => [
    {
      to: [userId],
      message: {
        title: 'Nouvel appareil connecté',
        body: `${label} est maintenant connecté à ton compte. Si ce n'est pas toi, change ton code de secours et préviens l'équipe Pépite.`,
        url: '/app/profil',
        tag: 'device-link',
      },
    },
  ]);
}

const DOC_LABEL: Record<string, string> = { id_card: "carte d'identité", license: 'permis', passport: 'passeport' };

/** Nouvelle identité à vérifier : les administrateurs sont prévenus. */
export function notifyIdentitySubmitted(name: string) {
  pushLater(async (): Promise<Out[]> => {
    const admins = await db()`select id from users where is_admin and blocked_at is null`;
    return [
      {
        to: admins.map((a) => a.id),
        message: {
          title: 'Identité à vérifier',
          body: `${name} a envoyé son portrait et sa pièce d'identité.`,
          url: '/admin/identites',
          tag: 'identity-admin',
        },
      },
    ];
  });
}

/** Décision sur la vérification d'identité. */
export function notifyIdentityDecided(userId: string, approved: boolean, reason: string | null) {
  pushLater(async (): Promise<Out[]> => {
    const [u] = await db()`select id_document from users where id = ${userId}`;
    return [
      {
        to: [userId],
        message: approved
          ? {
              title: 'Ton identité est vérifiée',
              body: `Ta ${DOC_LABEL[u?.id_document] ?? 'pièce'} a été vérifiée : tu peux rejoindre les cercles réservés aux profils vérifiés.`,
              url: '/app/profil',
              tag: 'identity',
            }
          : {
              title: "Vérification d'identité refusée",
              body: `${reason ?? 'Les photos ne permettent pas de vérifier ton identité.'} Tu peux recommencer depuis ton profil.`,
              url: '/app/identite',
              tag: 'identity',
            },
      },
    ];
  });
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
