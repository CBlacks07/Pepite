import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { readToken, tokenHash } from '@/server/tokens';

// L'appareil qui montre le QR code regarde s'il a servi.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const token = readToken((await readJson(request)).token);
  const [l] = await db()`
    select claimed_at, claimed_label, expires_at from device_links
    where token_hash = ${await tokenHash('link', token)} and user_id = ${user.id}
  `;
  return json({
    claimed: !!l?.claimed_at,
    label: l?.claimed_label ?? null,
    expired: !l || (!l.claimed_at && new Date(l.expires_at) <= new Date()),
  });
});
