import { db } from '@/server/db';
import { HttpError, json, route } from '@/server/http';
import { sendPush, type PushMessage } from '@/server/push';
import { dateLong, fcfa, plural } from '@/lib/format';
import { DRAW, drawTime } from '@/lib/rules';

// Rappels du matin (8 h, heure de Lomé), lancés par Vercel Cron (vercel.json).
// Chaque notification est réservée dans push_log : jamais deux fois la même le même jour,
// même si la tâche est relancée.
export const maxDuration = 60;

/** Jours de retard où l'on relance : pas tous les jours, pour ne pas harceler. */
const LATE_DAYS = [1, 3, 7, 14];

export const GET = route(async (request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, 'cron_disabled', 'CRON_SECRET manquant.');
  if (request.headers.get('authorization') !== `Bearer ${secret}`) throw new HttpError(401, 'unauthorized', 'Accès refusé.');

  const sql = db();
  const todo: { user: string; kind: string; ref: string; message: PushMessage; urgency?: 'low' | 'normal' | 'high' }[] = [];

  // Versements à faire demain, aujourd'hui, ou en retard (1, 3, 7, 14 jours).
  const dues = await sql`
    select k.member_id, r.id as round_id, r.due_on::text as due_on, (lome_today() - r.due_on) as late,
           c.id as circle_id, c.name, c.amount, c.frequency, b.display_name as beneficiary
    from contributions k
    join rounds r on r.id = k.round_id
    join circles c on c.id = r.circle_id
    join users b on b.id = r.beneficiary_id
    join users m on m.id = k.member_id
    where k.status = 'due' and k.member_id <> r.beneficiary_id and c.status = 'active' and m.blocked_at is null
      and (r.due_on - lome_today() in (0, 1) or (lome_today() - r.due_on) = any(${LATE_DAYS}::int[]))
  `;
  for (const d of dues) {
    const url = `/app/cercle/${d.circle_id}?payer=${d.round_id}`;
    const what = `${fcfa(d.amount)} pour ${d.beneficiary} (${d.name})`;
    // Cercle quotidien : chaque jour est un jour de versement, la veille ferait doublon.
    if (d.late === -1 && d.frequency === 'daily') continue;
    if (d.late === -1) {
      todo.push({ user: d.member_id, kind: 'due-tomorrow', ref: d.round_id, message: { title: 'Versement demain', body: `${what}, à verser le ${dateLong(d.due_on)}.`, url, tag: `due-${d.round_id}` } });
    } else if (d.late === 0) {
      todo.push({ user: d.member_id, kind: 'due-today', ref: d.round_id, urgency: 'high', message: { title: "C'est aujourd'hui", body: `${what}. Paie à l'heure pour gagner ton ticket du dimanche.`, url, tag: `due-${d.round_id}` } });
    } else {
      todo.push({ user: d.member_id, kind: `late-${d.late}`, ref: d.round_id, urgency: 'high', message: { title: `En retard de ${plural(d.late, 'jour', 'jours')}`, body: `${what}. ${d.beneficiary} attend ta part.`, url, tag: `due-${d.round_id}` } });
    }
  }

  // Reçus envoyés depuis plus de 12 h et pas encore validés : le bénéficiaire est relancé.
  const receipts = await sql`
    select r.beneficiary_id, c.id as circle_id, c.name, count(*)::int as n
    from contributions k join rounds r on r.id = k.round_id join circles c on c.id = r.circle_id
    where k.status = 'sent' and k.sent_at < now() - interval '12 hours' and c.status = 'active'
    group by r.beneficiary_id, c.id, c.name
  `;
  for (const r of receipts) {
    todo.push({
      user: r.beneficiary_id,
      kind: 'validate',
      ref: r.circle_id,
      message: {
        title: r.n > 1 ? `${r.n} reçus attendent ta validation` : 'Un reçu attend ta validation',
        body: `${r.name} : vérifie que l'argent est bien arrivé, puis valide. Les autres membres voient l'attente.`,
        url: `/app/cercle/${r.circle_id}`,
        tag: `validate-${r.circle_id}`,
      },
    });
  }

  // Le samedi : rappel du tirage du lendemain pour ceux qui ont des tickets.
  const [{ saturday }] = await sql`select extract(isodow from lome_today()) = 6 as saturday`;
  if (saturday) {
    const holders = await sql`
      select user_id, count(*)::int as n, min(draw_on)::text as draw_on
      from draw_tickets where draw_on = next_draw_on() group by user_id
    `;
    for (const h of holders) {
      todo.push({
        user: h.user_id,
        kind: 'draw-eve',
        ref: h.draw_on,
        urgency: 'low',
        message: {
          title: `Tirage demain à ${drawTime}`,
          body: `Tu as ${plural(h.n, 'ticket', 'tickets')} sur ${DRAW.maxTicketsPerPerson} possibles. Résultats dans l'application.`,
          url: '/app/tirage',
          tag: 'draw',
        },
      });
    }
  }

  let sent = 0;
  let skipped = 0;
  for (const t of todo) {
    const [{ claimed }] = await sql`select claim_push(${t.user}, ${t.kind}, ${t.ref}) as claimed`;
    if (!claimed) {
      skipped++;
      continue;
    }
    sent += await sendPush([t.user], t.message, { urgency: t.urgency, ttlHours: 12 });
  }
  await sql`select purge_push_log()`;
  await sql`select purge_rate_limits()`;
  return json({ ok: true, planned: todo.length, skipped, devices: sent });
});
