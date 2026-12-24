import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { notifyRecoveryApproved } from '@/server/notify';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// L'organisateur confirme (après avoir appelé ou vu la personne) ou refuse.
export const POST = route(async (request, { id }) => {
  const user = await requireMember(request);
  if (!UUID.test(id)) throw new HttpError(404, 'not_found', 'Demande introuvable.');
  const body = await readJson(request);
  if (typeof body.approve !== 'boolean') throw new HttpError(400, 'bad_request', 'Réponse manquante.');
  await db()`select decide_recovery(${id}, ${user.id}, ${body.approve})`;
  if (body.approve) notifyRecoveryApproved(id);
  return json({ ok: true });
});
