import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { notifyRecoveryRequested } from '@/server/notify';
import { hitLimit } from '@/server/rateLimit';
import { circleCodeFrom, newToken, tokenHash } from '@/server/tokens';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Étape 2 : la demande part chez l'organisateur. Le nouveau téléphone garde un jeton secret.
export const POST = route(async (request) => {
  const body = await readJson(request);
  const code = circleCodeFrom(body.code);
  if (typeof body.memberId !== 'string' || !UUID.test(body.memberId)) {
    throw new HttpError(400, 'bad_request', 'Choisis ton prénom dans la liste.');
  }
  await hitLimit('recoveryRequests', request);
  const token = newToken();
  const check = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  const [row] = await db()`
    select request_recovery(${code}, ${body.memberId}, ${await tokenHash('recovery', token)}, ${check}) as id
  `;
  notifyRecoveryRequested(row.id);
  return json({ token, checkCode: check }, 201);
});
