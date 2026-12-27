'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState, type ChangeEvent, type ReactNode } from 'react';

import { A } from '@/components/A';
import { DOC_LABEL, useIdentity } from '@/components/Identity';
import { ArrowRight, BadgeCheck, Camera, ChevronLeft, Hourglass, Lock, RotateCw, Send, ShieldAlert } from '@/components/icons';
import { FormError, PageSkeleton, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { shrinkPhoto } from '@/lib/photo';

type Doc = keyof typeof DOC_LABEL;
type Slot = 'portrait' | 'front' | 'back';

function safeThen(raw: string | null): string | null {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
}

function PhotoSlot({
  label,
  hint,
  capture,
  value,
  onChange,
  portrait,
}: {
  label: string;
  hint: string;
  capture: 'user' | 'environment';
  value: string | null;
  onChange: (v: string | null, err?: unknown) => void;
  portrait?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      onChange(await shrinkPhoto(file));
    } catch (err) {
      onChange(null, err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className={`photo-slot${value ? ' done' : ''}${portrait ? ' portrait' : ''}`}>
      <input type="file" accept="image/jpeg,image/png,image/heic,image/webp,image/*" capture={capture} onChange={pick} hidden />
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- aperçu local, jamais envoyé ailleurs
        <img src={value} alt={label} />
      ) : (
        <span className="ph">{busy ? <Spinner /> : <Camera strokeWidth={1.7} aria-hidden />}</span>
      )}
      <span className="cap">
        <b>{label}</b>
        <span className="sub">{value ? 'Toucher pour reprendre' : hint}</span>
      </span>
    </label>
  );
}

export default function Identite() {
  const q = useIdentity();
  const qc = useQueryClient();
  const then = safeThen(useSearchParams().get('then'));
  const [doc, setDoc] = useState<Doc>('id_card');
  const [photos, setPhotos] = useState<Record<Slot, string | null>>({ portrait: null, front: null, back: null });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (q.isPending) return <PageSkeleton />;
  const s = q.data;

  const header = (title: string, sub: ReactNode) => (
    <>
      <A href="/app/profil" className="back">
        <ChevronLeft strokeWidth={1.9} aria-hidden />
        Profil
      </A>
      <div className="page-head">
        <div>
          <h1 className="h-app">{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
      </div>
    </>
  );

  if (s?.verifiedAt) {
    return (
      <div className="view narrow">
        {header('Profil vérifié', `${DOC_LABEL[s.document ?? 'id_card']} vérifiée. Une coche apparaît à côté de ton prénom.`)}
        {then && (
          <A className="btn" href={then}>
            <ArrowRight strokeWidth={1.9} aria-hidden />
            {then.startsWith('/rejoindre/') ? 'Rejoindre le cercle' : 'Continuer'}
          </A>
        )}
      </div>
    );
  }

  if (sent || s?.pending) {
    return (
      <div className="view narrow">
        {header('Vérification envoyée', '')}
        <div className="card hstack">
          <span className="itile">
            <Hourglass strokeWidth={1.9} aria-hidden />
          </span>
          <div>
            <b>L'équipe Pépite vérifie tes photos</b>
            <div className="sub">
              Réponse sous 48 h, par notification. Les photos sont effacées dès la décision.
              {then?.startsWith('/rejoindre/')
                ? ' Ensuite, reviens sur le lien du cercle pour y entrer.'
                : then
                  ? " Ensuite, tu pourras réserver ton cercle aux profils vérifiés."
                  : ''}
            </div>
          </div>
        </div>
        <div className="btn-row">
          <A className="btn ghost" href="/app">
            Retour à l'accueil
          </A>
        </div>
      </div>
    );
  }

  const needBack = doc !== 'passport';
  const ready = photos.portrait && photos.front && (!needBack || photos.back);
  const set = (slot: Slot) => (v: string | null, err?: unknown) => {
    setError(err ?? null);
    if (v) setPhotos((p) => ({ ...p, [slot]: v }));
  };

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api('/api/identity', {
        body: { document: doc, portrait: photos.portrait, front: photos.front, back: needBack ? photos.back : undefined },
      });
      setSent(true);
      await qc.invalidateQueries({ queryKey: ['identity'] });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="view narrow">
      {header(
        'Vérifier mon identité',
        "Un portrait et ta pièce d'identité. L'équipe Pépite compare les deux, puis efface les photos.",
      )}

      {s?.lastRejection && (
        <div className="notice error mb-18">
          <ShieldAlert strokeWidth={1.9} aria-hidden />
          <span>
            <b>Ta dernière demande a été refusée.</b> {s.lastRejection.reason}
          </span>
        </div>
      )}

      <div className="card">
        <span className="fl mt-0">Ta pièce</span>
        <div className="seg" role="group" aria-label="Type de pièce">
          {(Object.keys(DOC_LABEL) as Doc[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={doc === k}
              onClick={() => {
                setDoc(k);
                setPhotos((p) => ({ ...p, front: null, back: null }));
              }}
            >
              {DOC_LABEL[k]}
            </button>
          ))}
        </div>

        <div className="photo-grid">
          <PhotoSlot
            label="Ton portrait"
            hint="Visage de face, bien éclairé, sans lunettes de soleil ni casquette"
            capture="user"
            value={photos.portrait}
            onChange={set('portrait')}
            portrait
          />
          <PhotoSlot
            label={doc === 'passport' ? 'Page avec ta photo' : 'Recto'}
            hint="Pièce entière, posée à plat, lisible et sans reflet"
            capture="environment"
            value={photos.front}
            onChange={set('front')}
          />
          {needBack && (
            <PhotoSlot
              label="Verso"
              hint="L'autre face de la même pièce"
              capture="environment"
              value={photos.back}
              onChange={set('back')}
            />
          )}
        </div>

        <p className="sub inline-icon m-t14">
          <Lock className="icon-sm" strokeWidth={1.9} aria-hidden />
          Photos chiffrées, vues seulement par l'équipe Pépite, effacées après la décision. Les membres de tes cercles ne
          voient qu'une coche.
        </p>
        <FormError error={error} />
        <div className="btn-row">
          <button type="button" className="btn" disabled={!ready || busy} onClick={send}>
            {busy ? <Spinner /> : <Send strokeWidth={1.9} aria-hidden />}
            Envoyer pour vérification
          </button>
          {(photos.portrait || photos.front || photos.back) && (
            <button
              type="button"
              className="btn ghost"
              disabled={busy}
              onClick={() => setPhotos({ portrait: null, front: null, back: null })}
            >
              <RotateCw strokeWidth={1.9} aria-hidden />
              Tout reprendre
            </button>
          )}
        </div>
      </div>
      <p className="sub m-t14 inline-icon">
        <BadgeCheck className="icon-sm" strokeWidth={1.9} aria-hidden />
        Une fois vérifié, tu peux entrer dans les cercles réservés aux profils vérifiés.
      </p>
    </div>
  );
}
