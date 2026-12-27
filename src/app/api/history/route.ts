import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';

// Mon historique : versements faits, cagnottes reçues, lots gagnés.
export const GET = route(async (request) => {
  const user = await requireMember(request);
  const sql = db();
  const me = user.id;
  const [paid, received, wins] = await Promise.all([
    sql`
      select k.id, c.id as circle_id, c.name as circle, c.amount, r.number, r.due_on::text as due_on,
             b.display_name as beneficiary, k.status, k.method, k.reference, k.sent_at, k.validated_at
      from contributions k
      join rounds r on r.id = k.round_id
      join circles c on c.id = r.circle_id
      join users b on b.id = r.beneficiary_id
      where k.member_id = ${me} and r.beneficiary_id <> ${me} and (k.status <> 'due' or r.due_on <= lome_today())
      order by r.due_on desc, c.name
      limit 200
    `,
    sql`
      select r.id, c.id as circle_id, c.name as circle, c.amount, c.size, r.number, r.due_on::text as due_on,
             (select count(*)::int from contributions k where k.round_id = r.id and k.status = 'paid') as paid_count
      from rounds r join circles c on c.id = r.circle_id
      where r.beneficiary_id = ${me} and r.due_on <= lome_today() + 60
      order by r.due_on desc
      limit 100
    `,
    sql`
      select w.id, w.draw_on::text as draw_on, t.number, p.label, p.value, w.delivered_at
      from draw_winners w join draw_tickets t on t.id = w.ticket_id join draw_prizes p on p.id = w.prize_id
      where w.user_id = ${me}
      order by w.draw_on desc
    `,
  ]);
  return json({
    paid: paid.map((k) => ({
      id: k.id,
      circleId: k.circle_id,
      circle: k.circle,
      amount: k.amount,
      number: k.number,
      dueOn: k.due_on,
      beneficiary: k.beneficiary,
      status: k.status,
      method: k.method,
      reference: k.reference,
      sentAt: k.sent_at,
      validatedAt: k.validated_at,
    })),
    received: received.map((r) => ({
      id: r.id,
      circleId: r.circle_id,
      circle: r.circle,
      number: r.number,
      dueOn: r.due_on,
      pot: r.amount * r.size,
      collected: r.amount * r.paid_count,
      complete: r.paid_count >= r.size,
    })),
    wins: wins.map((w) => ({
      id: w.id,
      drawOn: w.draw_on,
      number: w.number,
      label: w.label,
      value: w.value,
      delivered: !!w.delivered_at,
    })),
  });
});
