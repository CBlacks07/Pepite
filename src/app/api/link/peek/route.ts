import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { checkLimit, recordFailure } from '@/server/rateLimit';
import { readToken, tokenHash } from '@/server/tokens';

// Le nouvel appareil affiche à quel compte il va se connecter, avant de confirmer.
export const POST = route(async (request) => {
  await checkLimit('recoverFailures', request);
  const token = readToken((await readJson(request)).token);
  const [l] = await db()`
    select u.display_name from device_links l join users u on u.id = l.user_id
    where l.token_hash = ${await tokenHash('link', token)} and l.claimed_at is null and l.expires_at > now()
  `;
  if (!l) {
    await recordFailure('recoverFailures', request);
    throw new HttpError(410, 'link_expired', 'Ce QR code a expiré ou a déjà servi. Affiche-en un nouveau sur ton autre appareil.');
  }
  return json({ name: l.display_name });
});
