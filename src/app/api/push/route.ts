import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route, v } from '@/server/http';
import { pushPublicKey } from '@/server/push';

// Le serveur enverra des requêtes à cette adresse : seuls les vrais services de notification
// des navigateurs sont acceptés (sinon n'importe qui pourrait lui faire appeler une adresse au choix).
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

function endpointOf(value: unknown): string {
  const endpoint = v.text(value, 'Adresse de notification', { max: 1000 });
  let host = '';
  try {
    const url = new URL(endpoint);
    if (url.protocol === 'https:') host = url.hostname;
  } catch {}
  if (!PUSH_HOSTS.some((re) => re.test(host))) {
    throw new HttpError(400, 'bad_push_endpoint', 'Service de notification non reconnu.');
  }
  return endpoint;
}

// Les notifications sont-elles disponibles ? Clé publique pour abonner cet appareil.
export const GET = route(async (request) => {
  await requireMember(request);
  const publicKey = pushPublicKey();
  return json({ enabled: !!publicKey, publicKey });
});

// Abonner cet appareil.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  const endpoint = endpointOf(body.endpoint);
  const keys = (body.keys ?? {}) as Record<string, unknown>;
  const p256dh = v.text(keys.p256dh, 'Clé', { max: 200 });
  const auth = v.text(keys.auth, 'Clé', { max: 100 });
  await db()`select save_push_subscription(${user.id}, ${endpoint}, ${p256dh}, ${auth})`;
  return json({ ok: true }, 201);
});

// Désabonner cet appareil.
export const DELETE = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  const endpoint = v.text(body.endpoint, 'Adresse de notification', { max: 1000 });
  await db()`select delete_push_subscription(${user.id}, ${endpoint})`;
  return json({ ok: true });
});
