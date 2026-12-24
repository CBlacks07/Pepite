// Images d'aperçu des liens (WhatsApp, Facebook…), 1200 x 630, aux couleurs de Pépite.
import 'server-only';

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };

const GREEN = '#0d5c4e';
const GREEN_DEEP = '#094438';
const GOLD = '#d9a21b';
const CREAM = '#f6eac6';

const font = (file: string) => readFile(join(process.cwd(), 'src/app/fonts', file));
const fonts = Promise.all([font('BricolageGrotesque_800ExtraBold.ttf'), font('Figtree_600SemiBold.ttf'), font('Figtree_700Bold.ttf')]);

/** Les espaces insécables fines des montants ne sont pas dans toutes les polices : espaces simples. */
export const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

function Coin({ size, top, left, opacity = 1 }: { size: number; top: number; left: number; opacity?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        top,
        left,
        width: size,
        height: size,
        borderRadius: size,
        background: GOLD,
        border: `${Math.round(size / 9)}px solid #b8860f`,
        opacity,
        display: 'flex',
      }}
    />
  );
}

export async function ogImage({ eyebrow, title, pills, highlight }: { eyebrow: string; title: string; pills: string[]; highlight?: string }) {
  const [display, semi, bold] = await fonts;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          background: `linear-gradient(135deg, ${GREEN} 0%, ${GREEN_DEEP} 100%)`,
          color: 'white',
          fontFamily: 'Figtree',
          padding: '64px 72px',
          overflow: 'hidden',
        }}
      >
        <Coin size={260} top={-60} left={930} opacity={0.18} />
        <Coin size={150} top={300} left={1010} />
        <Coin size={110} top={420} left={930} />
        <Coin size={80} top={250} left={940} opacity={0.85} />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 860, height: '100%' }}>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', fontSize: 52, letterSpacing: -1 }}>
            P<span style={{ color: GOLD }}>é</span>pite
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', color: GOLD, fontWeight: 700, fontSize: 28, letterSpacing: 3, textTransform: 'uppercase' }}>{eyebrow}</div>
            <div style={{ display: 'flex', fontFamily: 'Bricolage', fontSize: title.length > 48 ? 58 : 68, lineHeight: 1.08, marginTop: 14, letterSpacing: -1.5 }}>
              {title}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {pills.map((p) => (
              <div key={p} style={{ display: 'flex', fontSize: 28, fontWeight: 600, padding: '12px 22px', borderRadius: 999, background: 'rgba(255,255,255,0.12)' }}>
                {p}
              </div>
            ))}
            {highlight && (
              <div style={{ display: 'flex', fontSize: 28, fontWeight: 700, padding: '12px 22px', borderRadius: 999, background: CREAM, color: '#2b1f00' }}>
                {highlight}
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Bricolage', data: display, weight: 800, style: 'normal' },
        { name: 'Figtree', data: semi, weight: 600, style: 'normal' },
        { name: 'Figtree', data: bold, weight: 700, style: 'normal' },
      ],
    },
  );
}
