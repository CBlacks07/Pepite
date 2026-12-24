import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';

// Pour l'accueil : les demandes que je peux confirmer, et celles qui visent mon propre compte.
export const GET = route(async (request) => {
  const user = await requireMember(request);
  const sql = db();
  const [toDecide, aboutMe] = await Promise.all([
    sql`
      select a.id, a.check_code, a.created_at, c.id as circle_id, c.name as circle, u.display_name as name
      from account_recoveries a join circles c on c.id = a.circle_id join users u on u.id = a.user_id
      where a.status = 'pending' and a.expires_at > now() and can_decide_recovery(a.id, ${user.id})
      order by a.created_at
    `,
    sql`
      select a.id, a.status, a.created_at, a.available_at, c.name as circle
      from account_recoveries a join circles c on c.id = a.circle_id
      where a.user_id = ${user.id} and a.status in ('pending', 'approved') and a.expires_at > now()
      order by a.created_at
    `,
  ]);
  return json({
    toDecide: toDecide.map((a) => ({
      id: a.id,
      name: a.name,
      circle: a.circle,
      circleId: a.circle_id,
      checkCode: a.check_code,
      createdAt: a.created_at,
    })),
    aboutMe: aboutMe.map((a) => ({
      id: a.id,
      status: a.status,
      circle: a.circle,
      createdAt: a.created_at,
      availableAt: a.available_at,
    })),
  });
});
