'use client';

import { useEffect, useRef, useState } from 'react';

import { fcfa } from '@/lib/format';

import { JarRing, type RingMember } from './JarRing';

// Exemple : 10 cousins, 25 000 F CFA par mois ; ce mois-ci, Komlan reçoit la cagnotte.
const AMOUNT = 25_000;
const BENEFICIARY = 'Komlan';
const PAYERS = ['Abla', 'Yao', 'Essi', 'Afi', 'Kossi', 'Dzifa', 'Koffi', 'Ama', 'Kodjo'];
const STEP_MS = 1100;
const HOLD_MS = 3600;

function ring(paid: number): RingMember[] {
  return [BENEFICIARY, ...PAYERS].map((name, i) => ({
    id: name,
    label: name,
    initial: name[0],
    // La part de Komlan est comptée d'office ; les autres paient dans l'ordre.
    status: i === 0 || i <= paid ? 'paid' : 'due',
    isBeneficiary: i === 0,
  }));
}

/**
 * Le moment fort de la page d'accueil : un tour de tontine joué en quelques secondes.
 * L'animation ne tourne que quand le bocal est visible, et reste figée si la personne
 * a demandé moins d'animations.
 */
export function JarDemo() {
  const box = useRef<HTMLElement>(null);
  const [paid, setPaid] = useState(6);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const full = paid >= PAYERS.length;
    const t = setTimeout(() => setPaid((p) => (p >= PAYERS.length ? 0 : p + 1)), full ? HOLD_MS : STEP_MS);
    return () => clearTimeout(t);
  }, [running, paid]);

  const full = paid >= PAYERS.length;
  const total = (paid + 1) * AMOUNT;
  const caption = full
    ? `Cagnotte complète : ${BENEFICIARY} reçoit ${fcfa((PAYERS.length + 1) * AMOUNT)}.`
    : paid === 0
      ? `Nouveau mois : chacun verse sa part à ${BENEFICIARY}.`
      : `${PAYERS[paid - 1]} a payé sa part, ${BENEFICIARY} l'a validée.`;

  return (
    <figure
      ref={box}
      className={`card hero-visual jar-demo${full ? ' is-full' : ''}`}
      aria-label={`Exemple : 10 cousins versent ${fcfa(AMOUNT)} chacun, ce mois-ci ${BENEFICIARY} reçoit la cagnotte`}
    >
      <div className="ringwrap">
        <JarRing members={ring(paid)} />
      </div>
      <div className="amount num" aria-hidden>
        {fcfa(total)}
        <small>sur {fcfa((PAYERS.length + 1) * AMOUNT)}</small>
      </div>
      <figcaption className="sub caption" aria-hidden>
        {caption}
      </figcaption>
    </figure>
  );
}
