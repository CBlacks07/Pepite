import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';

// L'organisateur réserve son cercle aux profils vérifiés (ou le rouvre), tant qu'il se forme.
export const POST = route(async (request, params) => {
  const user = await requireMember(request);
  const circleId = v.uuid(params.id, 'Cercle');
  const on = v.bool((await readJson(request)).on, 'Profils vérifiés uniquement');
  await db()`select set_circle_verified_only(${user.id}, ${circleId}, ${on})`;
  return json({ ok: true, verifiedOnly: on });
});
