// Aperçu d'un cercle à partir de son code d'invitation : ce que voit la personne invitée avant de
// s'inscrire, et ce qu'affiche l'aperçu du lien sur WhatsApp. Le code est le secret partagé par
// l'organisateur : quiconque l'a peut de toute façon rejoindre le cercle et voir ses membres.
import 'server-only';

import { cache } from 'react';

import type { Frequency } from '@/lib/types';

import { db } from './db';

export type InvitePreview = {
  circleId: string;
  code: string;
  name: string;
  amount: number;
  frequency: Frequency;
  periodDays: number | null;
  size: number;
  status: 'forming' | 'active' | 'completed';
  verifiedOnly: boolean;
  organizer: string;
  members: { id: string; name: string }[];
};

export function cleanCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
}

/** Mis en cache le temps d'une requête : la page et ses métadonnées lisent la même chose. */
export const getInvitePreview = cache(async (code: string): Promise<InvitePreview | null> => {
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  const sql = db();
  const [c] = await sql`
    select c.id, c.name, c.amount, c.frequency, c.period_days, c.size, c.status, c.verified_only, o.display_name as organizer
    from circles c join users o on o.id = c.created_by
    where c.invite_code = ${code}
  `;
  if (!c) return null;
  const members = await sql`
    select u.id, u.display_name as name
    from circle_members m join users u on u.id = m.user_id
    where m.circle_id = ${c.id}
    order by (m.role = 'organizer') desc, m.joined_at
  `;
  return {
    circleId: c.id,
    code,
    name: c.name,
    amount: c.amount,
    frequency: c.frequency,
    periodDays: c.period_days,
    size: c.size,
    status: c.status,
    verifiedOnly: c.verified_only,
    organizer: c.organizer ?? 'Un proche',
    members: members.map((m) => ({ id: m.id, name: m.name ?? '…' })),
  };
});
