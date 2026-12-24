// Message d'invitation partagé (WhatsApp, copier). Le lien vient en dernier : WhatsApp en tire
// l'aperçu (image, organisateur, montants) ; le code reste écrit pour qui le tape à la main.
import { fcfa, per } from './format';
import type { Frequency } from './types';

export function inviteMessage(
  c: { name: string; amount: number; frequency: Frequency; periodDays: number | null; size: number; inviteCode: string },
  origin: string,
): string {
  return (
    `Rejoins notre tontine « ${c.name} » sur Pépite : ${fcfa(c.amount)} ${per(c.frequency, c.periodDays)} entre ${c.size} personnes. ` +
    `Chacun reçoit ${fcfa(c.amount * c.size)} à son tour, et l'ordre est tiré au sort devant tout le monde.` +
    (origin ? `\n${origin}/rejoindre/${c.inviteCode}` : '') +
    `\nCode d'invitation : ${c.inviteCode}`
  );
}
