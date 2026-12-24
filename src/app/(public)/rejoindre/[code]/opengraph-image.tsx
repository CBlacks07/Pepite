import { fcfa, per } from '@/lib/format';
import { cleanCode, getInvitePreview } from '@/server/invite';
import { OG_SIZE, ogImage, plain } from '@/server/og';

export const alt = 'Invitation dans un cercle Pépite';
export const size = OG_SIZE;
export const contentType = 'image/png';
// Le nombre de membres change : image refaite à chaque demande (WhatsApp ne la demande qu'une fois par lien).
export const dynamic = 'force-dynamic';

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const p = await getInvitePreview(cleanCode((await params).code));
  if (!p) return ogImage({ eyebrow: 'Invitation', title: 'La tontine entre proches, sans relances ni disputes', pills: ['Gratuit', 'Mixx by Yas, Flooz, espèces'] });
  return ogImage({
    eyebrow: `${p.organizer} t'invite`,
    title: `« ${p.name} »`,
    pills: [plain(`${fcfa(p.amount)} ${per(p.frequency, p.periodDays)}`), `${p.members.length} sur ${p.size} membres`],
    highlight: plain(`${fcfa(p.amount * p.size)} à ton tour`),
  });
}
