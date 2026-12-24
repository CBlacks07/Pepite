import type { Metadata } from 'next';

import { ShieldCheck, Timer, Users } from '@/components/icons';

import { Recuperer } from './Recuperer';

export const metadata: Metadata = { title: 'Récupérer mon compte', robots: { index: false } };

const STEPS = [
  { Icon: Users, text: "Tu choisis ton cercle et ton prénom. L'organisateur reçoit ta demande." },
  { Icon: ShieldCheck, text: "Il t'appelle ou te voit, vérifie le code affiché sur ton téléphone, puis confirme." },
  {
    Icon: Timer,
    text: "24 h plus tard, ton compte arrive sur ce téléphone. Ce délai laisse le temps d'annuler si quelqu'un se fait passer pour toi.",
  },
];

export default function Page() {
  return (
    <div className="wrap">
      <div className="auth-wrap">
        <div>
          <h1>Ton cercle te reconnaît</h1>
          <p className="lede">
            Plus de téléphone, plus de code de secours ? Les membres de ton cercle savent que c'est toi : c'est eux
            qui confirment.
          </p>
          <ul className="auth-points">
            {STEPS.map(({ Icon, text }) => (
              <li key={text}>
                <span className="itile sm">
                  <Icon strokeWidth={1.9} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <Recuperer />
      </div>
    </div>
  );
}
