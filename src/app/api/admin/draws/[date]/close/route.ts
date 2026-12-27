import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route, v } from '@/server/http';

// Clore un tirage passé qui n'a rien à tirer, en reportant ou non ses lots au prochain dimanche.
export const POST = route(async (request, params) => {
  const admin = await requireAdmin(request);
  const drawOn = v.date(params.date, 'Date du tirage');
  const body = await readJson(request);
  const carry = v.bool(body.carry, 'Reporter les lots');
  const [row] = await db()`select admin_close_draw(${admin.id}, ${drawOn}::date, ${carry})::text as moved_to`;
  return json({ ok: true, movedTo: row.moved_to });
});
