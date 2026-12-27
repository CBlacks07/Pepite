import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { hashPassword, PASSWORD_MAX, PASSWORD_MIN, verifyPassword } from '@/server/password';
import { checkLimit, recordFailure } from '@/server/rateLimit';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// L'email de connexion de l'admin connecté (jamais l'empreinte du mot de passe).
export const GET = route(async (request) => {
  const admin = await requireAdmin(request);
  const [u] = await db()`select admin_email, admin_password_at from users where id = ${admin.id}`;
  return json({ email: u.admin_email, passwordSetAt: u.admin_password_at });
});

// Définir ou changer l'email et le mot de passe. Pour un changement, l'ancien mot de passe est demandé.
export const POST = route(async (request) => {
  const admin = await requireAdmin(request);
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, 'bad_email', 'Adresse email invalide.');
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    throw new HttpError(400, 'weak_password', `Le mot de passe doit faire au moins ${PASSWORD_MIN} caractères.`);
  }

  const [u] = await db()`select admin_password_hash from users where id = ${admin.id}`;
  if (u.admin_password_hash) {
    await checkLimit('adminLoginFailures', request);
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    if (!current || current.length > PASSWORD_MAX || !(await verifyPassword(current, u.admin_password_hash))) {
      await recordFailure('adminLoginFailures', request);
      throw new HttpError(403, 'wrong_password', 'Mot de passe actuel incorrect.');
    }
  }

  await db()`select set_admin_credentials(${admin.id}, ${email}, ${await hashPassword(password)})`;
  return json({ ok: true, email });
});
