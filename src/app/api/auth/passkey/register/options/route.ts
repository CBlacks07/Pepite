import { generateRegistrationOptions } from '@simplewebauthn/server';

import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { json, route } from '@/server/http';
import { RP_NAME, relyingParty, storeChallenge } from '@/server/passkey';

// Étape 1 de l'ajout d'une clé : le serveur prépare la demande que le téléphone va signer.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const { rpID } = relyingParty(request);
  const existing = await db()`select id, transports from passkeys where user_id = ${user.id}`;
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: user.displayName,
    userDisplayName: user.displayName,
    // Même identifiant à chaque fois : le téléphone remplace l'ancienne clé de ce compte.
    userID: new TextEncoder().encode(user.id),
    attestationType: 'none',
    excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  const cookie = await storeChallenge(options.challenge, user.id, request);
  return json(options, 200, { 'Set-Cookie': cookie });
});
