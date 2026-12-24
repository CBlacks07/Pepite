// Notifications sur le téléphone (Web Push, protocole standard des navigateurs : aucun service payant).
// Sans clés VAPID (développement local), tout est ignoré sans erreur.
import 'server-only';

import { after } from 'next/server';
import webpush from 'web-push';

import { db } from './db';

export type PushMessage = {
  title: string;
  body: string;
  /** Page ouverte au toucher de la notification. */
  url: string;
  /** Une nouvelle notification de même tag remplace la précédente au lieu de s'empiler. */
  tag?: string;
};

type Options = { urgency?: 'low' | 'normal' | 'high'; ttlHours?: number };

let configured: boolean | undefined;

export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function ready(): boolean {
  if (configured === undefined) {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    configured = !!(publicKey && privateKey);
    if (configured) {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://pepite0.vercel.app', publicKey!, privateKey!);
    }
  }
  return configured;
}

/** Envoie tout de suite ; renvoie le nombre d'appareils atteints. Les abonnements expirés sont oubliés. */
export async function sendPush(userIds: string[], message: PushMessage, options: Options = {}): Promise<number> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ready() || ids.length === 0) return 0;
  const sql = db();
  const subs = await sql`
    select s.endpoint, s.p256dh, s.auth, s.created_at > now() - interval '10 minutes' as fresh
    from push_subscriptions s join users u on u.id = s.user_id
    where s.user_id = any(${ids}::uuid[]) and u.blocked_at is null
  `;
  const payload = JSON.stringify(message);
  const send = (s: Record<string, string>) =>
    webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
      TTL: (options.ttlHours ?? 24) * 3600,
      urgency: options.urgency ?? 'normal',
      timeout: 8000,
    });
  const statusOf = (err: unknown) => (err as { statusCode?: number })?.statusCode;

  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await send(s);
        sent++;
      } catch (err) {
        let status = statusOf(err);
        // Juste après l'abonnement, le service de Google peut répondre 404 le temps d'enregistrer
        // l'appareil : on réessaie une fois au lieu d'effacer un abonnement tout neuf.
        if (status === 404 && s.fresh) {
          await new Promise((r) => setTimeout(r, 2000));
          try {
            await send(s);
            sent++;
            return;
          } catch (again) {
            status = statusOf(again);
            if (status === 404) return;
          }
        }
        // 410 (ou 404 sur un abonnement ancien) : appareil désabonné ou application désinstallée.
        if (status === 410 || status === 404) {
          await sql`select delete_push_subscription(null, ${s.endpoint})`;
        } else {
          console.error('[push]', status ?? err);
        }
      }
    }),
  );
  return sent;
}

/**
 * Envoie après la réponse : l'écran de la personne qui agit n'attend pas les notifications des autres.
 * `build` peut lire la base (noms, montants) ; une erreur n'empêche jamais l'action d'aboutir.
 */
export function pushLater(build: () => Promise<{ to: string[]; message: PushMessage; options?: Options }[]>) {
  if (!ready()) return;
  after(async () => {
    try {
      for (const { to, message, options } of await build()) await sendPush(to, message, options);
    } catch (err) {
      console.error('[push]', err);
    }
  });
}
