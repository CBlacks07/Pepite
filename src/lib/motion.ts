'use client';

import { useEffect, useRef, useState } from 'react';

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Nombre qui défile jusqu'à `target` : depuis 0 à l'arrivée sur l'écran, puis depuis
 * la valeur précédente quand elle change. Rien ne bouge si l'appareil demande moins
 * d'animations.
 */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (start === target) return;
    if (reducedMotion()) {
      const raf = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(raf);
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(start + (target - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/** Petite mémoire locale (par appareil) pour ne pas rejouer une animation déjà vue. */
export const seen = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`pepite:${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(`pepite:${key}`, value);
    } catch {
      // Navigation privée ou stockage plein : l'animation se rejouera, ce n'est pas grave.
    }
  },
};

export { reducedMotion };
