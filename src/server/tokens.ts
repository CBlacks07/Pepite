// Jetons à usage unique (récupération par le cercle, QR code d'appareil). La base ne garde
// que leur empreinte : une fuite de la base ne permet pas de s'en servir.
import 'server-only';

import { randomString, sha256 } from './auth';
import { HttpError } from './http';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const newToken = () => randomString(40, ALPHABET);
export const tokenHash = (kind: 'recovery' | 'link', token: string) => sha256(`${kind}:${token}`);

/** Jeton reçu du navigateur, vérifié avant toute requête. */
export function readToken(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9]{40}$/.test(raw)) {
    throw new HttpError(400, 'bad_token', "Ce lien n'est pas valable.");
  }
  return raw;
}

/** Code de cercle tapé à la main ou lien d'invitation collé en entier. */
export function circleCodeFrom(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const fromLink = /rejoindre\/([A-Za-z0-9-]{6,8})/.exec(raw)?.[1] ?? raw;
  return fromLink.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
