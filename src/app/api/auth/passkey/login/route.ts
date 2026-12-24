import { verifyAuthenticationResponse, type AuthenticationResponseJSON } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';

import { createSession } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route } from '@/server/http';
import { relyingParty, takeChallenge } from '@/server/passkey';
import { checkLimit, recordFailure } from '@/server/rateLimit';

// Étape 2 : on vérifie la signature avec la clé publique gardée, puis on ouvre la session.
export const POST = route(async (request) => {
  await checkLimit('recoverFailures', request);
  const { rpID, origin } = relyingParty(request);
  const body = await readJson(request);
  const response = body.response as AuthenticationResponseJSON | undefined;
  const { challenge } = await takeChallenge(request);
  const unknown = new HttpError(
    404,
    'unknown_passkey',
    "Cette clé n'est plus reconnue par Pépite. Reconnecte-toi avec ton code de secours, puis réactive l'empreinte dans ton profil.",
  );
  if (!response || typeof response.id !== 'string' || response.id.length > 1400) throw unknown;

  const [key] = await db()`
    select p.id, p.public_key, p.counter, p.transports, u.id as user_id, u.display_name, u.is_admin, u.blocked_at
    from passkeys p join users u on u.id = p.user_id
    where p.id = ${response.id}
  `;
  if (!key) {
    await recordFailure('recoverFailures', request);
    throw unknown;
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
      credential: {
        id: key.id,
        publicKey: isoBase64URL.toBuffer(key.public_key),
        counter: Number(key.counter),
        transports: key.transports,
      },
    });
  } catch {
    verification = null;
  }
  if (!verification?.verified) {
    await recordFailure('recoverFailures', request);
    throw new HttpError(400, 'passkey_invalid', "La vérification n'a pas abouti. Réessaie.");
  }
  if (key.blocked_at) throw new HttpError(403, 'blocked', 'Ce compte est suspendu. Contacte le support Pépite.');

  await db()`select use_passkey(${key.id}, ${verification.authenticationInfo.newCounter})`;
  const cookie = await createSession(key.user_id, request);
  return json(
    { user: { id: key.user_id, displayName: key.display_name, isAdmin: key.is_admin } },
    200,
    { 'Set-Cookie': cookie },
  );
});
