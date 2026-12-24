'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';

import { seen } from '@/lib/motion';
import type { ContribStatus } from '@/lib/types';

export type RingMember = { id: string; label: string; initial: string; status: ContribStatus; isBeneficiary: boolean };

const CX = 160;
const CY = 172;
const RR = 124;
const AR = 19;
const JAR = { x: 114, y: 132, w: 92, h: 98 };
const COIN_START_Y = 96;

/**
 * Les membres autour du bocal ; le bocal se remplit avec les versements validés.
 * Quand un versement passe à « payé », une pièce tombe dans le bocal ; quand tout le
 * monde a payé, le bocal s'illumine.
 */
export function JarRing({
  members,
  onSelect,
  memoryKey,
}: {
  members: RingMember[];
  onSelect?: (m: RingMember) => void;
  /** Identifiant du tour : les pièces validées pendant ton absence tombent à ton retour. */
  memoryKey?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const n = members.length;
  const benI = Math.max(0, members.findIndex((m) => m.isBeneficiary));
  const paidCount = members.filter((m) => m.status === 'paid').length;
  const ratio = n ? paidCount / n : 0;
  const full = n > 0 && paidCount === n;

  // Le bocal part vide puis se remplit, pour montrer le mouvement à l'arrivée sur l'écran.
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setFill(ratio)));
    return () => cancelAnimationFrame(t);
  }, [ratio]);

  // Une pièce par versement validé depuis le dernier affichage (sur cet appareil), trois au plus.
  const previous = useRef<number | null>(null);
  const [drops, setDrops] = useState<{ key: number; delay: number }[]>([]);
  useEffect(() => {
    let before = previous.current;
    if (before === null && memoryKey) {
      const stored = seen.get(`paid:${memoryKey}`);
      before = stored === null ? 0 : Number(stored) || 0;
    }
    previous.current = paidCount;
    if (memoryKey) seen.set(`paid:${memoryKey}`, String(paidCount));
    if (before === null || paidCount <= before) return;
    const count = Math.min(3, paidCount - before);
    const now = Date.now();
    const batch = Array.from({ length: count }, (_, i) => ({ key: now + i, delay: 350 + i * 280 }));
    const keys = new Set(batch.map((b) => b.key));
    const raf = requestAnimationFrame(() => setDrops((d) => [...d, ...batch]));
    const timer = setTimeout(() => setDrops((d) => d.filter((x) => !keys.has(x.key))), 1400 + count * 280);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [paidCount, memoryKey]);

  const fillTop = JAR.y + (1 - ratio) * JAR.h;

  return (
    <svg
      viewBox="0 0 320 340"
      role="img"
      aria-label={`Les membres du cercle autour du bocal : ${paidCount} sur ${n} ont payé`}
      className={full ? 'jar-full' : undefined}
    >
      <defs>
        <clipPath id={`jarclip-${uid}`}>
          <rect x={JAR.x} y={JAR.y} width={JAR.w} height={JAR.h} rx="22" />
        </clipPath>
        <pattern id={`coins-${uid}`} width="16" height="9" patternUnits="userSpaceOnUse">
          <ellipse cx="8" cy="4.5" rx="6.5" ry="2.6" className="coin" />
        </pattern>
      </defs>
      <circle cx={CX} cy={CY} r={RR} className="guide" />
      <rect x="124" y="108" width="72" height="12" rx="5" className="lid" />
      <rect x="132" y="118" width="56" height="16" rx="4" className="neck" />
      <rect x={JAR.x} y={JAR.y} width={JAR.w} height={JAR.h} rx="22" className="jar" />
      <g clipPath={`url(#jarclip-${uid})`}>
        <g className="fill" style={{ '--fill-y': `${((1 - fill) * JAR.h).toFixed(1)}px` } as CSSProperties}>
          <rect x={JAR.x - 4} y={JAR.y} width={JAR.w + 8} height={JAR.h + 4} className="liquid" />
          <rect x={JAR.x - 4} y={JAR.y} width={JAR.w + 8} height={JAR.h + 4} fill={`url(#coins-${uid})`} />
        </g>
      </g>
      <rect x={JAR.x} y={JAR.y} width={JAR.w} height={JAR.h} rx="22" className="jar-line" />
      {drops.map(({ key, delay }) => (
        <g
          key={key}
          className="coin-drop"
          style={{ '--to': `${(fillTop - COIN_START_Y).toFixed(0)}px`, animationDelay: `${delay}ms` } as CSSProperties}
        >
          <ellipse cx={CX} cy={COIN_START_Y} rx="10" ry="4.5" className="coin-face" />
        </g>
      ))}
      {members.map((m, i) => {
        const a = -Math.PI / 2 + ((i - benI) * 2 * Math.PI) / n;
        const x = +(CX + RR * Math.cos(a)).toFixed(1);
        const y = +(CY + RR * Math.sin(a)).toFixed(1);
        const clickable = !!onSelect && m.status === 'due';
        return (
          <g
            key={m.id}
            className={`mem m-${m.status}${clickable ? ' clickable' : ''}`}
            onClick={clickable ? () => onSelect(m) : undefined}
          >
            {m.isBeneficiary && (
              <>
                <circle cx={x} cy={y} r={AR + 5} className="ben-ring" />
                <text x={x} y={y - AR - 10} className="ben-t">
                  REÇOIT
                </text>
              </>
            )}
            <circle cx={x} cy={y} r={AR} className="av-c" />
            <text x={x} y={y + 5} className="av-t">
              {m.initial}
            </text>
            {m.status === 'paid' && (
              <g transform={`translate(${x + 14},${y - 14})`}>
                <g className="badge-g">
                  <circle r="7" className="badge" />
                  <path d="M-3 0.2l2 2 4-4.2" className="badge-k" />
                </g>
              </g>
            )}
            <text x={x} y={y + AR + 15} className="av-l">
              {m.label.length > 9 ? m.label.slice(0, 8) + '.' : m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
