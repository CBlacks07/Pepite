import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';
import { notifyJoined } from '@/server/notify';
import { CIRCLE } from '@/lib/rules';

export const POST = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  const code = v.text(body.code, "Code d'invitation", { min: CIRCLE.inviteCodeLength, max: CIRCLE.inviteCodeLength * 2 }).replace(/[\s-]/g, '').toUpperCase();
  const sql = db();
  // join_circle renvoie aussi le cercle à qui en fait déjà partie : l'organisateur n'est prévenu
  // que d'une vraie arrivée.
  const [already] = await sql`
    select 1 from circle_members m join circles c on c.id = m.circle_id
    where c.invite_code = ${code} and m.user_id = ${user.id}
  `;
  const [row] = await sql`select join_circle(${user.id}, ${code}) as id`;
  if (!already) notifyJoined(row.id, user.id);
  return json({ id: row.id });
});
