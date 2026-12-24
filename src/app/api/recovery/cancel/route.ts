import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';

// « Ce n'est pas moi » : toutes les demandes en cours sur mon compte sont annulées.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const [row] = await db()`select cancel_recoveries(${user.id}) as n`;
  return json({ cancelled: row.n });
});
