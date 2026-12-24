'use client';

// Notifications : la proposition sur l'accueil, et le réglage dans le profil.
import { useState } from 'react';

import { api } from '@/lib/api';
import { isIos, usePush } from '@/lib/usePush';

import { BellOff, BellRing, Send, X } from './icons';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';

const KEY = 'pepite:push-dismissed';

function dismissedBefore(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Accueil : propose d'activer les notifications, tant que ce n'est pas fait ni refusé. */
export function PushPrompt() {
  const push = usePush();
  const toast = useToast();
  const [closed, setClosed] = useState(false);

  if (closed || push.state !== 'off' || dismissedBefore()) return null;

  const close = () => {
    setClosed(true);
    try {
      localStorage.setItem(KEY, '1');
    } catch {}
  };

  return (
    <div className="card install push-prompt">
      <span className="itile gold">
        <BellRing strokeWidth={1.9} aria-hidden />
      </span>
      <div>
        <b>Reçois tes rappels sur ce téléphone</b>
        <div className="sub">
          Veille d'un versement, reçu à valider, versement confirmé : Pépite te prévient, même application fermée.
        </div>
        <FormError error={push.error} />
        <button
          type="button"
          className="btn small mt-8"
          disabled={push.busy}
          onClick={async () => {
            if (await push.enable()) {
              toast('Notifications activées.', BellRing);
              setClosed(true);
            }
          }}
        >
          {push.busy ? <Spinner /> : <BellRing strokeWidth={1.9} aria-hidden />}
          Activer les notifications
        </button>
      </div>
      <button type="button" className="iconbtn sm" onClick={close} aria-label="Masquer">
        <X strokeWidth={1.9} aria-hidden />
      </button>
    </div>
  );
}

/** Profil : état des notifications sur cet appareil, activer, couper, essayer. */
export function PushSettings() {
  const push = usePush();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<unknown>(null);

  if (push.state === 'loading' || push.state === 'unavailable') return null;

  const text: Record<Exclude<typeof push.state, 'loading' | 'unavailable'>, string> = {
    on: 'Activées sur cet appareil. Tu es prévenu la veille et le jour de chaque versement, quand un reçu attend ta validation et quand ton versement est confirmé.',
    off: 'Coupées sur cet appareil. Active-les pour ne plus rater une date ni un reçu à valider.',
    denied:
      "Tu as bloqué les notifications pour Pépite. Pour les réactiver, ouvre les réglages du site dans ton navigateur (le cadenas à gauche de l'adresse), puis autorise les notifications.",
    unsupported: isIos()
      ? 'Sur iPhone, installe d’abord Pépite : dans Safari, touche Partager puis « Sur l’écran d’accueil ». Ouvre-la ensuite depuis son icône pour activer les notifications.'
      : 'Ce navigateur ne gère pas les notifications. Ouvre Pépite avec Chrome pour les recevoir.',
  };

  return (
    <div className="card">
      <div className="hstack">
        <span className={`itile${push.state === 'on' ? '' : ' gold'}`}>
          {push.state === 'on' ? <BellRing strokeWidth={1.9} aria-hidden /> : <BellOff strokeWidth={1.9} aria-hidden />}
        </span>
        <div>
          <b>{push.state === 'on' ? 'Notifications activées' : 'Notifications coupées'}</b>
          <div className="sub">{text[push.state]}</div>
        </div>
      </div>
      <FormError error={push.error ?? testError} />
      {(push.state === 'on' || push.state === 'off') && (
        <div className="btn-row">
          {push.state === 'off' ? (
            <button type="button" className="btn small" disabled={push.busy} onClick={() => push.enable()}>
              {push.busy ? <Spinner /> : <BellRing strokeWidth={1.9} aria-hidden />}
              Activer
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn small ghost"
                disabled={testing}
                onClick={async () => {
                  setTesting(true);
                  setTestError(null);
                  try {
                    await api('/api/push/test', { body: {} });
                    toast('Notification envoyée : elle arrive dans quelques secondes.', Send);
                  } catch (err) {
                    setTestError(err);
                  } finally {
                    setTesting(false);
                  }
                }}
              >
                {testing ? <Spinner /> : <Send strokeWidth={1.9} aria-hidden />}
                M'envoyer un essai
              </button>
              <button type="button" className="btn small ghost" disabled={push.busy} onClick={() => push.disable()}>
                <BellOff strokeWidth={1.9} aria-hidden />
                Couper sur cet appareil
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
