import { OG_SIZE, ogImage } from '@/server/og';

export const alt = 'Pépite, la tontine entre proches';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogImage({
    eyebrow: 'La tontine entre proches',
    title: 'Sans relances ni disputes',
    pills: ['Rappels automatiques', 'Preuve de chaque versement'],
    highlight: 'Tirage bonus le dimanche',
  });
}
