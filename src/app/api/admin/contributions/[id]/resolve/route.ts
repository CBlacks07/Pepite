import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';
import { notifyResolved } from '@/server/notify';
import { TEXT } from '@/lib/rules';

// Litige : valider le versement ('paid') ou refuser le reçu ('due'). Une note est obligatoire.
export const POST = route(async (request, params) => {
  const admin = await requireAdmin(request);
  const contributionId = v.uuid(params.id, 'Versement');
  const body = await readJson(request);
  const decision = v.oneOf(body.decision, 'Décision', ['paid', 'due'] as const);
  const note = v.text(body.note, 'Note', { min: TEXT.adminNoteMin, max: TEXT.adminNoteMax });
  const [row] = await db()`select admin_resolve_contribution(${admin.id}, ${contributionId}, ${decision}, ${note}) as ticket`;
  notifyResolved(contributionId, decision);
  return json({ ok: true, ticket: row.ticket });
});
