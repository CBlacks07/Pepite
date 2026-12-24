import { createSession, newRecoveryCode, recoveryHash } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { readToken, tokenHash } from '@/server/tokens';

// Dernière étape, après les 24 h : le nouveau téléphone reçoit le compte et un nouveau code de secours.
export const POST = route(async (request) => {
  const body = await readJson(request);
  const token = readToken(body.token);
  const code = newRecoveryCode();
  const [row] = await db()`
    select complete_recovery(${await tokenHash('recovery', token)}, ${await recoveryHash(code)}) as user_id
  `;
  const [user] = await db()`select id, display_name, is_admin from users where id = ${row.user_id}`;
  const cookie = await createSession(user.id, request);
  return json(
    { user: { id: user.id, displayName: user.display_name, isAdmin: user.is_admin }, recoveryCode: code },
    200,
    { 'Set-Cookie': cookie },
  );
});
