import { createSession } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { PASSWORD_MAX, verifyPassword } from '@/server/password';
import { checkLimit, recordFailure } from '@/server/rateLimit';

// Connexion des admins par email + mot de passe.
export const POST = route(async (request) => {
  // Contre les essais au hasard : seuls les échecs sont comptés.
  await checkLimit('adminLoginFailures', request);
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || email.length > 254 || !password || password.length > PASSWORD_MAX) {
    throw new HttpError(400, 'bad_request', 'Entre ton email et ton mot de passe.');
  }

  const [user] = await db()`
    select id, display_name, is_admin, blocked_at, admin_password_hash
    from users where admin_email = ${email} and is_admin
  `;
  const good = await verifyPassword(password, user?.admin_password_hash ?? null);
  if (!user || !good) {
    await recordFailure('adminLoginFailures', request);
    throw new HttpError(401, 'bad_credentials', 'Email ou mot de passe incorrect.');
  }
  if (user.blocked_at) throw new HttpError(403, 'blocked', 'Ce compte est suspendu.');

  const cookie = await createSession(user.id, request);
  return json(
    { user: { id: user.id, displayName: user.display_name, isAdmin: user.is_admin } },
    200,
    { 'Set-Cookie': cookie },
  );
});
