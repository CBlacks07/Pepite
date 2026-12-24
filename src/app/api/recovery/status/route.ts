import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { readToken, tokenHash } from '@/server/tokens';

// Où en est la demande (lu régulièrement par le nouveau téléphone).
export const POST = route(async (request) => {
  const body = await readJson(request);
  const token = readToken(body.token);
  const [a] = await db()`
    select a.status, a.check_code, a.available_at, a.expires_at, c.name as circle, u.display_name as name,
           d.display_name as decided_by,
           (select string_agg(j.display_name, ', ' order by j.display_name)
              from circle_members jm join users j on j.id = jm.user_id
              where jm.circle_id = a.circle_id and jm.role = 'organizer' and jm.user_id <> a.user_id) as organizer
    from account_recoveries a
    join circles c on c.id = a.circle_id
    join users u on u.id = a.user_id
    left join users d on d.id = a.decided_by
    where a.token_hash = ${await tokenHash('recovery', token)}
  `;
  if (!a) throw new HttpError(404, 'not_found', 'Demande introuvable.');
  const expired = ['pending', 'approved'].includes(a.status) && new Date(a.expires_at) <= new Date();
  return json({
    status: expired ? 'expired' : a.status,
    checkCode: a.check_code,
    circle: a.circle,
    name: a.name,
    judge: a.decided_by ?? a.organizer ?? null,
    availableAt: a.available_at,
    now: new Date().toISOString(),
  });
});
