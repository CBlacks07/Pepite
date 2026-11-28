import { requireUser } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route, v } from '@/server/http';
import { normalizeWhatsapp } from '@/lib/phone';
import { TEXT } from '@/lib/rules';

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return json({ user });
});

// Modifier son prénom et/ou son numéro WhatsApp (facultatif ; chaîne vide = le retirer).
// ackRecoveryReset : le membre confirme que c'est bien lui qui a demandé un nouveau code de secours.
export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const body = await readJson(request);
  const sql = db();
  let displayName = user.displayName;

  if ('displayName' in body) {
    displayName = v.text(body.displayName, 'Prénom', { max: TEXT.displayNameMax });
    await sql`update users set display_name = ${displayName} where id = ${user.id}`;
  }
  if ('whatsapp' in body) {
    const raw = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
    const whatsapp = raw === '' ? null : normalizeWhatsapp(raw);
    if (raw !== '' && !whatsapp) {
      throw new HttpError(400, 'invalid_whatsapp', 'Numéro invalide. Exemple : 90 12 34 56, ou +229 97 12 34 56 hors du Togo.');
    }
    await sql`update users set whatsapp = ${whatsapp} where id = ${user.id}`;
  }
  if (body.ackRecoveryReset === true) {
    await sql`update users set recovery_reset_at = null where id = ${user.id}`;
  }
  return json({ user: { ...user, displayName } });
});
