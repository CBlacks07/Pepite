import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { checkLimit, recordFailure } from '@/server/rateLimit';
import { circleCodeFrom } from '@/server/tokens';

// Étape 1 de la récupération : on retrouve le cercle avec son code, la personne choisit son prénom.
export const POST = route(async (request) => {
  await checkLimit('recoverFailures', request);
  const body = await readJson(request);
  const code = circleCodeFrom(body.code);
  const [circle] =
    code.length === 6 ? await db()`select id, name from circles where invite_code = ${code}` : [undefined];
  if (!circle) {
    await recordFailure('recoverFailures', request);
    throw new HttpError(404, 'invalid_code', "Ce code de cercle n'existe pas. Il est dans le lien d'invitation, après « rejoindre/ ».");
  }
  const members = await db()`
    select u.id, u.display_name as name
    from circle_members m join users u on u.id = m.user_id
    where m.circle_id = ${circle.id} and u.blocked_at is null
    order by u.display_name
  `;
  return json({ circle: circle.name, code, members: members.map((m) => ({ id: m.id, name: m.name })) });
});
