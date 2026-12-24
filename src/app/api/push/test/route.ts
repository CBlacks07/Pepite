import { requireMember } from '@/server/auth';
import { HttpError, json, route } from '@/server/http';
import { pushPublicKey, sendPush } from '@/server/push';

// Notification d'essai, envoyée seulement à soi-même.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  if (!pushPublicKey()) throw new HttpError(503, 'push_disabled', 'Les notifications ne sont pas encore activées sur le serveur.');
  const sent = await sendPush(
    [user.id],
    { title: 'Pépite', body: `C'est bon, ${user.displayName} : tu recevras tes rappels ici.`, url: '/app/profil', tag: 'test' },
    { urgency: 'high', ttlHours: 1 },
  );
  if (sent === 0) throw new HttpError(404, 'no_device', "Aucun appareil abonné. Active d'abord les notifications sur ce téléphone.");
  return json({ ok: true, sent });
});
