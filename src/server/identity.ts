// Photos de vérification d'identité : chiffrées (AES-256-GCM) avant d'être gardées en base,
// déchiffrées seulement pour l'écran de l'admin, effacées à la décision.
import 'server-only';

import { HttpError } from './http';

export const DOCUMENTS = ['id_card', 'license', 'passport'] as const;
export type IdDocument = (typeof DOCUMENTS)[number];

/** Taille maximale d'une photo, une fois réduite sur le téléphone. */
const MAX_BYTES = 1_500_000;

let keyPromise: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  if (!keyPromise) {
    const raw = process.env.ID_ENCRYPTION_KEY;
    if (!raw) throw new Error('ID_ENCRYPTION_KEY manquante');
    const bytes = Buffer.from(raw, 'base64');
    if (bytes.length !== 32) throw new Error('ID_ENCRYPTION_KEY doit faire 32 octets (base64)');
    keyPromise = crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  return keyPromise;
}

export async function encryptPhoto(bytes: Uint8Array<ArrayBuffer>): Promise<{ iv: string; data: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), bytes);
  return { iv: Buffer.from(iv).toString('base64'), data: Buffer.from(out).toString('base64') };
}

export async function decryptPhoto(iv: string, data: string): Promise<Buffer> {
  const out = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(iv, 'base64') },
    await key(),
    Buffer.from(data, 'base64'),
  );
  return Buffer.from(out);
}

/** Photo reçue du navigateur (« data:image/jpeg;base64,… ») : on vérifie que c'est bien un JPEG raisonnable. */
export function readPhoto(raw: unknown, label: string): Uint8Array<ArrayBuffer> {
  const bad = new HttpError(400, 'bad_photo', `${label} : photo illisible. Reprends-la.`);
  if (typeof raw !== 'string') throw bad;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(raw);
  if (!m) throw bad;
  const bytes = Buffer.from(m[1], 'base64');
  if (bytes.length < 5_000) throw bad;
  if (bytes.length > MAX_BYTES) throw new HttpError(413, 'photo_too_big', `${label} : photo trop lourde.`);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw bad;
  return new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer);
}
