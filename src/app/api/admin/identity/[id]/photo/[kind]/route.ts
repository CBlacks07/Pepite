import { requireAdmin } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, route, v } from '@/server/http';
import { decryptPhoto } from '@/server/identity';

// Une photo d'une demande en attente, déchiffrée pour l'écran de l'admin. Jamais mise en cache.
export const GET = route(async (request, params) => {
  await requireAdmin(request);
  const id = v.uuid(params.id, 'Demande');
  const kind = v.oneOf(params.kind, 'Photo', ['portrait', 'front', 'back'] as const);
  const [f] = await db()`
    select f.iv, f.data from identity_files f join identity_checks k on k.id = f.check_id
    where f.check_id = ${id} and f.kind = ${kind} and k.status = 'pending'
  `;
  if (!f) throw new HttpError(404, 'not_found', 'Photo effacée ou introuvable.');
  const bytes = await decryptPhoto(f.iv, f.data);
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
});
