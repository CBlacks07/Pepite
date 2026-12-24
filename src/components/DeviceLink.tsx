'use client';

// Profil : QR code pour connecter un autre appareil au même compte (2 minutes, une fois).
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useState } from 'react';

import { api } from '@/lib/api';
import { useNow } from '@/lib/hooks';

import { CircleCheck, Copy, QrCode, RotateCw, X } from './icons';
import { useToast } from './Toast';
import { FormError, Spinner } from './ui';

type Link = { token: string; expiresAt: string; url: string; svg: string };

export function DeviceLink() {
  const toast = useToast();
  const [link, setLink] = useState<Link | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const now = useNow(1000);
  const status = useQuery({
    queryKey: ['link-status', link?.token],
    queryFn: () => api<{ claimed: boolean; label: string | null; expired: boolean }>('/api/link/status', { body: { token: link?.token } }),
    enabled: !!link,
    refetchInterval: (q) => (q.state.data?.claimed || q.state.data?.expired ? false : 2000),
  });

  const left = link && now ? Math.min(120, Math.max(0, Math.ceil((Date.parse(link.expiresAt) - now) / 1000))) : null;
  const claimed = status.data?.claimed;
  const expired = !claimed && (status.data?.expired || left === 0);

  async function show() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string; expiresAt: string }>('/api/link', { body: {} });
      const url = `${window.location.origin}/lier#${r.token}`;
      const svg = await QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0f1a17', light: '#ffffff' } });
      setLink({ ...r, url, svg });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="hstack">
        <span className="itile">
          <QrCode strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <b>Connecter un autre appareil</b>
          <div className="sub">
            Nouveau téléphone, ordinateur, tablette : scanne ce QR code avec l'appareil photo de l'autre appareil, et il
            est connecté à ton compte. Valable 2 minutes, une seule fois.
          </div>
        </div>
      </div>

      {link && claimed && (
        <div className="passkey-offer done">
          <CircleCheck strokeWidth={1.9} aria-hidden />
          <span>
            <b>Connecté : {status.data?.label}.</b> Tu peux y activer l'empreinte depuis son profil.
          </span>
        </div>
      )}

      {link && !claimed && !expired && (
        <div className="qr-box">
          <div className="qr" role="img" aria-label="QR code de connexion" dangerouslySetInnerHTML={{ __html: link.svg }} />
          <p className="sub center m-0">
            Encore {left !== null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '…'}. Ne le montre
            à personne d'autre.
          </p>
          <div className="btn-row center">
            <button
              type="button"
              className="btn ghost small"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link.url);
                  toast('Lien copié : ouvre-le sur ton autre appareil.', Copy);
                } catch {
                  toast('Copie impossible.', Copy);
                }
              }}
            >
              <Copy strokeWidth={1.9} aria-hidden />
              Copier le lien
            </button>
            <button type="button" className="btn ghost small" onClick={() => setLink(null)}>
              <X strokeWidth={1.9} aria-hidden />
              Fermer
            </button>
          </div>
        </div>
      )}

      {link && expired && <p className="sub m-t10">Ce QR code a expiré.</p>}

      <FormError error={error} />
      {(!link || expired || claimed) && (
        <div className="btn-row">
          <button type="button" className={link ? 'btn ghost' : 'btn'} onClick={show} disabled={busy}>
            {busy ? <Spinner /> : link ? <RotateCw strokeWidth={1.9} aria-hidden /> : <QrCode strokeWidth={1.9} aria-hidden />}
            {link ? 'Afficher un nouveau QR code' : 'Afficher le QR code'}
          </button>
        </div>
      )}
    </div>
  );
}
