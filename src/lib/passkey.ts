'use client';

import { browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { useSyncExternalStore } from 'react';

import { api, ApiError } from './api';
import type { User } from './types';

/** Le navigateur sait-il utiliser les clés d'accès ? (false au rendu serveur) */
export function usePasskeySupport(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => browserSupportsWebAuthn(),
    () => false,
  );
}

/** Erreurs du téléphone traduites ; null quand la personne a simplement annulé. */
function fromBrowser(err: unknown): Error | null {
  if (err instanceof ApiError) return err;
  const name = (err as { name?: string })?.name;
  const code = (err as { code?: string })?.code;
  if (name === 'NotAllowedError' || name === 'AbortError' || code === 'ERROR_CEREMONY_ABORTED') return null;
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || name === 'InvalidStateError') {
    return new ApiError(409, 'already', "L'empreinte est déjà activée sur ce téléphone.");
  }
  return new ApiError(0, 'passkey', "Ton téléphone n'a pas pu utiliser l'empreinte. Réessaie, ou utilise ton code de secours.");
}

/** Ajoute une clé d'accès au compte connecté. Renvoie false si la personne a annulé. */
export async function addPasskey(): Promise<boolean> {
  const optionsJSON = await api<Parameters<typeof startRegistration>[0]['optionsJSON']>('/api/auth/passkey/register/options', {
    body: {},
  });
  let response;
  try {
    response = await startRegistration({ optionsJSON });
  } catch (err) {
    const e = fromBrowser(err);
    if (!e) return false;
    if (e instanceof ApiError && e.code === 'already') return true;
    throw e;
  }
  await api('/api/auth/passkey/register', { body: { response } });
  return true;
}

/** Connexion avec une clé d'accès. Renvoie null si la personne a annulé. */
export async function signInWithPasskey(): Promise<User | null> {
  const optionsJSON = await api<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
    '/api/auth/passkey/login/options',
    { body: {} },
  );
  let response;
  try {
    response = await startAuthentication({ optionsJSON });
  } catch (err) {
    const e = fromBrowser(err);
    if (!e) return null;
    throw e;
  }
  const r = await api<{ user: User }>('/api/auth/passkey/login', { body: { response } });
  return r.user;
}
