import { newRecoveryCode, recoveryHash, requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';
import { notifyRecoveryReset } from '@/server/notify';
import { TEXT } from '@/lib/rules';

// Code de secours oublié : nouveau code pour ce membre (l'ancien cesse de fonctionner).
// La note dit comment l'identité a été vérifiée ; elle reste dans le journal.
// Le code n'est renvoyé qu'ici, une seule fois : la base n'en garde que l'empreinte.
export const POST = route(async (request, params) => {
  const admin = await requireAdmin(request);
  const userId = v.uuid(params.id, 'Membre');
  const body = await readJson(request);
  const note = v.text(body.note, 'Vérification', { min: TEXT.adminNoteMin, max: TEXT.adminNoteMax });
  const code = newRecoveryCode();
  await db()`select admin_reset_recovery(${admin.id}, ${userId}, ${await recoveryHash(code)}, ${note})`;
  notifyRecoveryReset(userId);
  return json({ recoveryCode: code });
});
