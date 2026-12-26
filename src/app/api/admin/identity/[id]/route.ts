import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';
import { notifyIdentityDecided } from '@/server/notify';
import { TEXT } from '@/lib/rules';

// L'admin valide ou refuse (avec un motif) ; les photos sont effacées dans la foulée.
export const POST = route(async (request, params) => {
  const admin = await requireAdmin(request);
  const checkId = v.uuid(params.id, 'Demande');
  const body = await readJson(request);
  const approve = v.bool(body.approve, 'Décision');
  const reason = approve ? null : v.text(body.reason, 'Motif', { min: TEXT.adminNoteMin, max: TEXT.adminNoteMax });
  const [row] = await db()`select admin_decide_identity(${admin.id}, ${checkId}, ${approve}, ${reason}) as user_id`;
  notifyIdentityDecided(row.user_id, approve, reason);
  return json({ ok: true });
});
