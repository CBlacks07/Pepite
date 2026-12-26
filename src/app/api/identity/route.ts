import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route, v } from '@/server/http';
import { DOCUMENTS, encryptPhoto, readPhoto } from '@/server/identity';
import { notifyIdentitySubmitted } from '@/server/notify';

// Où en est ma vérification d'identité.
export const GET = route(async (request) => {
  const user = await requireMember(request);
  const sql = db();
  const [[u], [pending], [last]] = await Promise.all([
    sql`select id_verified_at, id_document from users where id = ${user.id}`,
    sql`select document, created_at from identity_checks where user_id = ${user.id} and status = 'pending'`,
    sql`
      select reason, decided_at from identity_checks
      where user_id = ${user.id} and status = 'rejected' order by decided_at desc limit 1
    `,
  ]);
  return json({
    verifiedAt: u.id_verified_at,
    document: u.id_document,
    pending: pending ? { document: pending.document, createdAt: pending.created_at } : null,
    lastRejection: last ? { reason: last.reason, decidedAt: last.decided_at } : null,
  });
});

// Envoi du portrait et de la pièce. Les photos sont chiffrées avant d'être gardées.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  const document = v.oneOf(body.document, 'Pièce', DOCUMENTS);
  const portrait = readPhoto(body.portrait, 'Portrait');
  const front = readPhoto(body.front, document === 'passport' ? 'Passeport' : 'Recto');
  const back = document === 'passport' ? null : readPhoto(body.back, 'Verso');
  if (document === 'passport' && body.back) throw new HttpError(400, 'bad_request', 'Pas de verso pour un passeport.');

  const [p, f, b] = await Promise.all([encryptPhoto(portrait), encryptPhoto(front), back ? encryptPhoto(back) : null]);
  await db()`
    select submit_identity(
      ${user.id}, ${document},
      ${p.iv}, ${p.data},
      ${f.iv}, ${f.data},
      ${b?.iv ?? null}, ${b?.data ?? null}
    )
  `;
  notifyIdentitySubmitted(user.displayName);
  return json({ ok: true }, 201);
});
