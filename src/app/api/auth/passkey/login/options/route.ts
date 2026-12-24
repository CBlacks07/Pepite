import { generateAuthenticationOptions } from '@simplewebauthn/server';

import { json, route } from '@/server/http';
import { relyingParty, storeChallenge } from '@/server/passkey';
import { checkLimit } from '@/server/rateLimit';

// Étape 1 de la connexion : le téléphone propose lui-même les comptes Pépite qu'il connaît.
export const POST = route(async (request) => {
  await checkLimit('recoverFailures', request);
  const { rpID } = relyingParty(request);
  const options = await generateAuthenticationOptions({ rpID, userVerification: 'preferred', allowCredentials: [] });
  const cookie = await storeChallenge(options.challenge, null, request);
  return json(options, 200, { 'Set-Cookie': cookie });
});
