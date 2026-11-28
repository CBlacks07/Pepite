'use client';

import { useState } from 'react';

import { num } from '@/lib/format';

import { Minus, Plus } from './icons';

/**
 * Nombre qu'on peut taper directement ou ajuster avec − et +.
 * La valeur est appliquée dès qu'elle est dans les limites, et ramenée dans les limites
 * quand on quitte le champ.
 */
export function NumberField({
  id,
  label,
  value,
  min,
  max,
  onChange,
  step = (v, dir) => v + dir,
  suffix,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  step?: (v: number, dir: 1 | -1) => number;
  suffix?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const parse = (s: string) => {
    const n = parseInt(s.replace(/\D/g, ''), 10);
    return Number.isNaN(n) ? null : n;
  };

  const commit = () => {
    if (draft === null) return;
    const n = parse(draft);
    if (n !== null) onChange(clamp(n));
    setDraft(null);
  };

  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(clamp(step(value, -1)))} disabled={value <= min} aria-label={`Diminuer : ${label}`}>
        <Minus strokeWidth={2.4} aria-hidden />
      </button>
      <span className={`stepper-field${suffix ? ' has-suffix' : ''}`}>
        <input
          id={id}
          className="num"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          value={draft ?? num(value)}
          onFocus={(e) => {
            setDraft(String(value));
            const el = e.currentTarget;
            requestAnimationFrame(() => el.select());
          }}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d\s  ]/g, '');
            setDraft(raw);
            const n = parse(raw);
            if (n !== null && n >= min && n <= max) onChange(n);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </span>
      <button type="button" onClick={() => onChange(clamp(step(value, 1)))} disabled={value >= max} aria-label={`Augmenter : ${label}`}>
        <Plus strokeWidth={2.4} aria-hidden />
      </button>
    </div>
  );
}
