import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';
import { DRAW } from '@/lib/rules';

// Tout ce que montre l'accueil, en un seul appel.
export const GET = route(async (request) => {
  const user = await requireMember(request);
  const sql = db();
  const me = user.id;

  // Ce que la personne a à faire : payer (en retard ou tour en cours), valider des reçus,
  // lancer le tirage de l'ordre, ou compléter un cercle en formation.
  const todoQueries = Promise.all([
    sql`
      select c.id as circle_id, c.name as circle, c.amount, r.id as round_id, r.due_on::text as due_on,
             b.display_name as beneficiary, (r.due_on < lome_today()) as late
      from contributions k
      join rounds r on r.id = k.round_id
      join circles c on c.id = r.circle_id
      join users b on b.id = r.beneficiary_id
      where k.member_id = ${me} and r.beneficiary_id <> ${me} and k.status = 'due' and c.status = 'active'
        and (r.due_on < lome_today() or r.id = (
          select r2.id from rounds r2 where r2.circle_id = c.id and r2.due_on >= lome_today() order by r2.number limit 1
        ))
      order by r.due_on limit 5
    `,
    sql`
      select c.id as circle_id, c.name as circle, count(*)::int as n
      from contributions k join rounds r on r.id = k.round_id join circles c on c.id = r.circle_id
      where r.beneficiary_id = ${me} and k.status = 'sent'
      group by c.id, c.name
    `,
    sql`
      select c.id as circle_id, c.name as circle, c.size, c.invite_code, c.amount, c.frequency, c.period_days,
             (select count(*)::int from circle_members m where m.circle_id = c.id) as members
      from circles c where c.created_by = ${me} and c.status = 'forming'
      order by c.created_at desc
    `,
  ]);

  const [[saved], [nextTurn], [tickets], circles, feed, reminders, [account]] = await Promise.all([
    sql`
      select coalesce(sum(c.amount), 0)::int as total, extract(year from lome_today())::int as year
      from contributions k
      join rounds r on r.id = k.round_id
      join circles c on c.id = r.circle_id
      where k.member_id = ${me} and k.status = 'paid'
        and extract(year from r.due_on) = extract(year from lome_today())
        -- Sa propre part (comptée d'office au tirage) ne compte qu'une fois son tour arrivé.
        and (r.beneficiary_id <> ${me} or r.due_on <= lome_today())
    `,
    sql`
      select c.id, c.name, (c.amount * c.size)::int as pot, r.due_on::text as due_on
      from rounds r join circles c on c.id = r.circle_id
      where r.beneficiary_id = ${me} and r.due_on >= lome_today()
      order by r.due_on limit 1
    `,
    sql`
      select count(*)::int as count, next_draw_on()::text as draw_on
      from draw_tickets where user_id = ${me} and draw_on = next_draw_on()
    `,
    sql`
      select c.id, c.name, c.amount, c.frequency, c.period_days, c.size, c.status, c.starts_on::text as starts_on,
             (select count(*)::int from circle_members m2 where m2.circle_id = c.id) as members,
             cur.number as current_number, cur.due_on::text as current_due,
             (cur.beneficiary_id = ${me}) as i_receive,
             mine.status as my_status, cur.id as current_round_id, ben.display_name as beneficiary,
             (select count(*)::int from contributions k2 where k2.round_id = cur.id and k2.status = 'sent') as to_validate
      from circle_members m
      join circles c on c.id = m.circle_id
      left join lateral (
        select r.* from rounds r where r.circle_id = c.id
        order by (r.due_on < lome_today()), case when r.due_on >= lome_today() then r.number else -r.number end
        limit 1
      ) cur on true
      left join contributions mine on mine.round_id = cur.id and mine.member_id = ${me}
      left join users ben on ben.id = cur.beneficiary_id
      where m.user_id = ${me}
      order by (c.status = 'completed'), c.created_at desc
    `,
    sql`
      select e.kind, e.amount, e.created_at, c.name as circle,
             a.display_name as actor, t.display_name as target,
             (e.actor_id = ${me}) as actor_is_me, (e.target_id = ${me}) as target_is_me
      from events e
      join circles c on c.id = e.circle_id
      join circle_members m on m.circle_id = e.circle_id and m.user_id = ${me}
      left join users a on a.id = e.actor_id
      left join users t on t.id = e.target_id
      order by e.created_at desc
      limit 8
    `,
    sql`
      select r.id, r.message, r.created_at, u.display_name as from_name, c.name as circle, c.id as circle_id
      from reminders r
      join users u on u.id = r.from_user
      join rounds ro on ro.id = r.round_id
      join circles c on c.id = ro.circle_id
      where r.to_user = ${me} and r.read_at is null
      order by r.created_at desc limit 10
    `,
    sql`select recovery_reset_at from users where id = ${me}`,
  ]);

  const [toPay, toValidate, organizing] = await todoQueries;
  const todo = [
    ...toPay.filter((t) => t.late).map((t) => ({ kind: 'pay' as const, late: true, circleId: t.circle_id, circle: t.circle, amount: t.amount, roundId: t.round_id, dueOn: t.due_on, beneficiary: t.beneficiary })),
    ...toValidate.map((t) => ({ kind: 'validate' as const, circleId: t.circle_id, circle: t.circle, count: t.n })),
    ...toPay.filter((t) => !t.late).map((t) => ({ kind: 'pay' as const, late: false, circleId: t.circle_id, circle: t.circle, amount: t.amount, roundId: t.round_id, dueOn: t.due_on, beneficiary: t.beneficiary })),
    ...organizing.map((c) =>
      c.members >= c.size
        ? { kind: 'draw' as const, circleId: c.circle_id, circle: c.circle }
        : {
            kind: 'invite' as const,
            circleId: c.circle_id,
            circle: c.circle,
            missing: c.size - c.members,
            inviteCode: c.invite_code,
            amount: c.amount,
            frequency: c.frequency,
            periodDays: c.period_days,
            size: c.size,
          },
    ),
  ];

  return json({
    todo,
    recoveryResetAt: account.recovery_reset_at,
    user: { id: me, displayName: user.displayName },
    year: saved.year,
    saved: saved.total,
    nextTurn: nextTurn
      ? { circleId: nextTurn.id, circleName: nextTurn.name, pot: nextTurn.pot, dueOn: nextTurn.due_on }
      : null,
    tickets: { count: tickets.count, max: DRAW.maxTicketsPerPerson, drawOn: tickets.draw_on },
    circles: circles.map((c) => ({
      id: c.id,
      name: c.name,
      amount: c.amount,
      frequency: c.frequency,
      periodDays: c.period_days,
      size: c.size,
      members: c.members,
      status: c.status,
      startsOn: c.starts_on,
      currentNumber: c.current_number,
      currentDue: c.current_due,
      iReceive: c.i_receive,
      myStatus: c.my_status,
      currentRoundId: c.current_round_id,
      beneficiary: c.beneficiary,
      toValidate: c.i_receive ? c.to_validate : 0,
    })),
    feed: feed.map((e) => ({
      kind: e.kind,
      amount: e.amount,
      createdAt: e.created_at,
      circle: e.circle,
      actor: e.actor,
      target: e.target,
      actorIsMe: e.actor_is_me,
      targetIsMe: e.target_is_me,
    })),
    reminders: reminders.map((r) => ({
      id: r.id,
      message: r.message,
      createdAt: r.created_at,
      fromName: r.from_name,
      circle: r.circle,
      circleId: r.circle_id,
    })),
  });
});
