import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { json, route, v } from '@/server/http';

// Reprendre les lots du dernier dimanche qui en avait.
export const POST = route(async (request, params) => {
  const admin = await requireAdmin(request);
  const drawOn = v.date(params.date, 'Date du tirage');
  const [row] = await db()`select admin_copy_prizes(${admin.id}, ${drawOn}::date) as n`;
  return json({ ok: true, copied: row.n });
});
