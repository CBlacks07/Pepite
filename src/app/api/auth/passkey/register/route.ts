import { verifyRegistrationResponse, type RegistrationResponseJSON } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';

import { requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { deviceLabel, relyingParty, takeChallenge } from '@/server/passkey';

// Étape 2 : on vérifie la signature du téléphone et on garde la clé publique.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const { rpID, origin } = relyingParty(request);
  const body = await readJson(request);
  const { challenge, userId } = await takeChallenge(request);
  if (userId !== user.id) throw new HttpError(400, 'challenge_expired', 'La demande a expiré. Recommence.');

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: body.response as RegistrationResponseJSON,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
  } catch {
    throw new HttpError(400, 'passkey_invalid', "Le téléphone n'a pas pu créer la clé. Réessaie.");
  }
  if (!verification.verified) throw new HttpError(400, 'passkey_invalid', "Le téléphone n'a pas pu créer la clé. Réessaie.");

  const { credential, credentialBackedUp } = verification.registrationInfo;
  await db()`
    select save_passkey(
      ${user.id}, ${credential.id}, ${isoBase64URL.fromBuffer(credential.publicKey)}, ${credential.counter},
      ${credential.transports ?? []}, ${credentialBackedUp}, ${deviceLabel(request)}
    )
  `;
  return json({ ok: true, backedUp: credentialBackedUp }, 201);
});
