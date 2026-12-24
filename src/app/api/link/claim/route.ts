import { createSession } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { notifyDeviceLinked } from '@/server/notify';
import { deviceLabel } from '@/server/passkey';
import { checkLimit } from '@/server/rateLimit';
import { readToken, tokenHash } from '@/server/tokens';

// Le nouvel appareil utilise le QR code : il est connecté au même compte.
export const POST = route(async (request) => {
  await checkLimit('recoverFailures', request);
  const token = readToken((await readJson(request)).token);
  const label = deviceLabel(request);
  const [row] = await db()`select claim_device_link(${await tokenHash('link', token)}, ${label}) as user_id`;
  const [user] = await db()`select id, display_name, is_admin from users where id = ${row.user_id}`;
  const cookie = await createSession(user.id, request);
  notifyDeviceLinked(user.id, label);
  return json({ user: { id: user.id, displayName: user.display_name, isAdmin: user.is_admin } }, 200, { 'Set-Cookie': cookie });
});
