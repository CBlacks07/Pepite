import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';
import { newToken, tokenHash } from '@/server/tokens';

// Nouveau QR code pour connecter un autre appareil (2 minutes, une seule fois).
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const token = newToken();
  const [row] = await db()`select new_device_link(${user.id}, ${await tokenHash('link', token)}) as expires_at`;
  return json({ token, expiresAt: row.expires_at }, 201);
});
