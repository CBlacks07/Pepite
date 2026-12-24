'use client';

import type { CSSProperties } from 'react';

const COLORS = ['var(--gold)', 'var(--brand)', 'var(--gold-deep)', 'var(--ok)'];

// Positions fixes (pseudo-aléatoires mais identiques à chaque rendu).
const PIECES = Array.from({ length: 26 }, (_, i) => {
  const r = (k: number) => {
    const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    x: Math.round(r(1) * 100),
    drift: Math.round((r(2) - 0.5) * 80),
    delay: Math.round(r(3) * 450),
    spin: Math.round((r(4) - 0.5) * 900),
    fall: 260 + Math.round(r(5) * 160),
    coin: i % 3 === 0,
    color: i % 3 === 0 ? 'var(--gold)' : COLORS[i % COLORS.length],
  };
});

/** Pluie de pièces et de confettis, une seule fois, par-dessus la carte qui la contient. */
export function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {PIECES.map((p, i) => (
        <span
          key={i}
          className={p.coin ? 'coin' : undefined}
          style={
            {
              left: `${p.x}%`,
              background: p.color,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin}deg`,
              '--fall': `${p.fall}px`,
              animationDelay: `${p.delay}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
