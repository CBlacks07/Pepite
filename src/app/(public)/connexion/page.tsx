import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { BellRing, HandCoins, Ticket, UserRound } from '@/components/icons';
import { currentUser } from '@/server/auth';

import { Connexion } from './Connexion';

export const metadata: Metadata = { title: 'Connexion' };

function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/app';
}

const POINTS = [
  { Icon: UserRound, text: 'Juste ton prénom : ni numéro, ni mot de passe.' },
  { Icon: HandCoins, text: "L'argent passe directement entre vous, par Mixx by Yas ou Flooz." },
  { Icon: BellRing, text: 'Les rappels partent à ta place, la veille et le jour du versement.' },
  { Icon: Ticket, text: "Chaque versement à l'heure te donne un ticket pour le dimanche." },
];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }>;
}) {
  const { next, mode } = await searchParams;
  const target = safeNext(next);
  const user = await currentUser();
  if (user?.displayName) redirect(target);

  const invited = target.startsWith('/app/rejoindre') || target.startsWith('/rejoindre/');
  return (
    <div className="wrap">
      <div className="auth-wrap">
        <div>
          <h1>{invited ? "On t'attend dans un cercle" : 'Bienvenue sur Pépite'}</h1>
          <p className="lede">
            La tontine entre proches, avec un tirage bonus le dimanche. Chacun reçoit la cagnotte à son tour, et chaque
            versement fait à l'heure rapporte un ticket.
          </p>
          <ul className="auth-points">
            {POINTS.map(({ Icon, text }) => (
              <li key={text}>
                <span className="itile sm">
                  <Icon strokeWidth={1.9} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <Connexion next={target} initialMode={mode === 'code' ? 'code' : 'new'} invited={invited} />
      </div>
    </div>
  );
}
