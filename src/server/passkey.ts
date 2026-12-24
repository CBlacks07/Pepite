// Clés d'accès (WebAuthn) : connexion par empreinte, visage ou code du téléphone.
// Le défi de chaque cérémonie est gardé en base (usage unique, 5 minutes) ; le
// navigateur n'en garde que l'identifiant, dans un cookie HttpOnly.
import 'server-only';

import { db } from './db';
import { HttpError } from './http';

const CHALLENGE_COOKIE = 'pepite_wa';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const RP_NAME = 'Pépite';

/**
 * Domaine et origine attendus. On part de l'en-tête Origin envoyé par le navigateur,
 * mais seulement s'il désigne le site de production ou la machine locale.
 */
export function relyingParty(request: Request): { rpID: string; origin: string } {
  const origin = request.headers.get('origin');
  if (!origin) throw new HttpError(400, 'bad_origin', 'Requête refusée : origine inconnue.');
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new HttpError(400, 'bad_origin', 'Requête refusée : origine inconnue.');
  }
  const allowed = new Set(
    ['localhost', process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.PASSKEY_RP_ID].filter(Boolean) as string[],
  );
  const secure = url.protocol === 'https:' || url.hostname === 'localhost';
  if (!allowed.has(url.hostname) || !secure) {
    throw new HttpError(400, 'bad_origin', "La connexion par empreinte ne marche que sur le site officiel de Pépite.");
  }
  return { rpID: url.hostname, origin: url.origin };
}

/** Garde le défi en base et renvoie le cookie qui le désigne. */
export async function storeChallenge(challenge: string, userId: string | null, request: Request): Promise<string> {
  const [row] = await db()`select new_webauthn_challenge(${challenge}, ${userId}) as id`;
  const secure = new URL(request.headers.get('origin') ?? request.url).protocol === 'https:' ? '; Secure' : '';
  return `${CHALLENGE_COOKIE}=${row.id}; Path=/api/auth/passkey; HttpOnly; SameSite=Strict; Max-Age=300${secure}`;
}

/** Reprend le défi (une seule fois). */
export async function takeChallenge(request: Request): Promise<{ challenge: string; userId: string | null }> {
  const header = request.headers.get('cookie') ?? '';
  const id = header
    .split(';')
    .map((p) => p.trim().split('='))
    .find(([k]) => k === CHALLENGE_COOKIE)?.[1];
  const expired = new HttpError(400, 'challenge_expired', 'La demande a expiré. Recommence.');
  if (!id || !UUID.test(id)) throw expired;
  const [row] = await db()`select * from take_webauthn_challenge(${id})`;
  if (!row) throw expired;
  return { challenge: row.challenge, userId: row.user_id };
}

/** Nom lisible de l'appareil, d'après le navigateur, pour la liste du profil. */
export function deviceLabel(request: Request): string {
  const ua = request.headers.get('user-agent') ?? '';
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Téléphone Android'
        : /Windows/.test(ua)
          ? 'Ordinateur Windows'
          : /Mac OS X/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Ordinateur Linux'
              : 'Appareil';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null;
  return browser ? `${os} · ${browser}` : os;
}
