'use client';

// Abonner ce téléphone aux notifications de Pépite (Web Push).
// Sur iPhone, il faut d'abord installer Pépite sur l'écran d'accueil (iOS 16.4 ou plus récent).
import { useCallback, useEffect, useState } from 'react';

import { api } from './api';

export type PushState =
  | 'loading'
  /** Navigateur sans notifications (ou iPhone sans Pépite installée). */
  | 'unsupported'
  /** Le serveur n'a pas encore ses clés. */
  | 'unavailable'
  /** La personne a bloqué les notifications pour Pépite. */
  | 'denied'
  | 'off'
  | 'on';

function supported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Le service worker, s'il est là dans les 4 secondes (il n'est enregistré qu'en production). */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function isIos(): boolean {
  return typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function usePush() {
  const [state, setState] = useState<PushState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      let next: PushState;
      if (!supported()) next = 'unsupported';
      else {
        const { enabled } = await api<{ enabled: boolean }>('/api/push').catch(() => ({ enabled: false }));
        if (!enabled) next = 'unavailable';
        else if (Notification.permission === 'denied') next = 'denied';
        else {
          const reg = await registration();
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          if (!reg) next = 'unsupported';
          else if (sub && Notification.permission === 'granted') {
            // Rattache l'appareil au compte connecté (utile après un changement de compte).
            await api('/api/push', { body: sub.toJSON() }).catch(() => {});
            next = 'on';
          } else next = 'off';
        }
      }
      if (alive) setState(next);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const enable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { publicKey } = await api<{ publicKey: string | null }>('/api/push');
      if (!publicKey) {
        setState('unavailable');
        return false;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return false;
      }
      const reg = await registration();
      if (!reg) {
        setState('unsupported');
        return false;
      }
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      await api('/api/push', { body: sub.toJSON() });
      setState('on');
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const reg = await registration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await api('/api/push', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
      setState('off');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable, disable };
}
