import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';

// Les clés d'accès de l'utilisateur (profil).
export const GET = route(async (request) => {
  const user = await requireMember(request);
  const rows = await db()`
    select id, label, backed_up, created_at, last_used_at
    from passkeys where user_id = ${user.id} order by created_at desc
  `;
  return json({
    passkeys: rows.map((r) => ({
      id: r.id,
      label: r.label,
      backedUp: r.backed_up,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
    })),
  });
});

// Retire une clé : ce téléphone ne pourra plus se connecter avec.
export const DELETE = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  if (typeof body.id !== 'string' || body.id.length > 1400) throw new HttpError(400, 'bad_id', 'Clé inconnue.');
  const [row] = await db()`select delete_passkey(${user.id}, ${body.id}) as ok`;
  if (!row.ok) throw new HttpError(404, 'not_found', 'Clé inconnue.');
  return json({ ok: true });
});
