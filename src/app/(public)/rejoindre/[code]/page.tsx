import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { BadgeCheck, CalendarCheck, Coins, HandCoins, ShieldCheck, Ticket, Users } from '@/components/icons';
import { duration, fcfa, initial, per } from '@/lib/format';
import { nameKey } from '@/lib/names';
import { currentUser } from '@/server/auth';
import { cleanCode, getInvitePreview, type InvitePreview } from '@/server/invite';

import { CodeForm } from '../CodeForm';
import { InviteJoin } from './InviteJoin';

type Props = { params: Promise<{ code: string }> };

const pot = (p: InvitePreview) => p.amount * p.size;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getInvitePreview(cleanCode((await params).code));
  if (!p) return { title: 'Invitation', robots: { index: false } };
  const title = `${p.organizer} t'invite dans « ${p.name} »`;
  const description = `${fcfa(p.amount)} ${per(p.frequency, p.periodDays)}, ${p.size} membres : chacun reçoit ${fcfa(pot(p))} à son tour. Gratuit, sur Pépite.`;
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: 'Pépite', locale: 'fr_FR', type: 'website' },
    robots: { index: false },
  };
}

export default async function Invite({ params }: Props) {
  const code = cleanCode((await params).code);
  const [p, user] = await Promise.all([getInvitePreview(code), currentUser()]);

  if (!p) {
    return (
      <section className="section">
        <div className="wrap invite-missing">
          <h1>Ce lien d'invitation ne marche pas</h1>
          <p className="lede">
            Le code est peut-être incomplet. Vérifie le message reçu, ou demande à l'organisateur de te renvoyer
            l'invitation.
          </p>
          <CodeForm initial={code} />
        </div>
      </section>
    );
  }

  if (user && p.members.some((m) => m.id === user.id)) redirect(`/app/cercle/${p.circleId}`);

  const full = p.members.length >= p.size;
  const closed = p.status !== 'forming' || full;
  const free = Math.max(0, p.size - p.members.length);

  return (
    <section className="section invite">
      <div className="wrap invite-grid">
        <div className="invite-head">
          <div className="eyebrow">Invitation</div>
          <h1 className="invite-title">
            {p.organizer} t'invite dans « {p.name} »
          </h1>
        </div>

        <div className="invite-details">

          <dl className="facts">
            <div>
              <dt>
                <HandCoins strokeWidth={1.9} aria-hidden /> Cotisation
              </dt>
              <dd>
                {fcfa(p.amount)} {per(p.frequency, p.periodDays)}
              </dd>
            </div>
            <div>
              <dt>
                <Coins strokeWidth={1.9} aria-hidden /> À ton tour, tu reçois
              </dt>
              <dd className="gold-text">{fcfa(pot(p))}</dd>
            </div>
            <div>
              <dt>
                <Users strokeWidth={1.9} aria-hidden /> Membres
              </dt>
              <dd>
                {p.members.length} sur {p.size}
                {!closed && free > 0 ? `, encore ${free} ${free > 1 ? 'places' : 'place'}` : ''}
              </dd>
            </div>
            <div>
              <dt>
                <CalendarCheck strokeWidth={1.9} aria-hidden /> Durée
              </dt>
              <dd>{duration(p.frequency, p.periodDays, p.size)}</dd>
            </div>
          </dl>

          <ul className="invite-members" aria-label="Déjà dans le cercle">
            {p.members.map((m, i) => (
              <li key={m.id}>
                <span className="av">{initial(m.name)}</span>
                <span>
                  {m.name}
                  {i === 0 ? <small>organise</small> : null}
                </span>
              </li>
            ))}
            {!closed &&
              Array.from({ length: Math.min(free, 6) }, (_, i) => (
                <li key={`free-${i}`} className="free">
                  <span className="av">?</span>
                  <span>{i === 0 ? 'Toi ?' : 'Libre'}</span>
                </li>
              ))}
          </ul>

          <ul className="ilist invite-how">
            {p.verifiedOnly && (
              <li>
                <BadgeCheck strokeWidth={1.9} aria-hidden />
                <span>
                  Cercle réservé aux profils vérifiés : chaque membre a montré son portrait et sa pièce d'identité à
                  l'équipe Pépite.
                </span>
              </li>
            )}
            <li>
              <ShieldCheck strokeWidth={1.9} aria-hidden />
              <span>
                L'argent passe directement entre vous, par Mixx by Yas, Flooz ou en espèces. Pépite ne le touche jamais :
                elle garde la preuve de chaque versement.
              </span>
            </li>
            <li>
              <Users strokeWidth={1.9} aria-hidden />
              <span>Quand le cercle est complet, l'ordre des tours est tiré au sort, devant tout le monde.</span>
            </li>
            <li>
              <Ticket strokeWidth={1.9} aria-hidden />
              <span>Chaque versement fait à l'heure te donne un ticket pour le tirage du dimanche.</span>
            </li>
          </ul>
        </div>

        <InviteJoin
          code={p.code}
          circleId={p.circleId}
          circleName={p.name}
          userName={user?.displayName ?? null}
          closed={closed ? (full && p.status === 'forming' ? 'full' : 'started') : null}
          takenKeys={p.members.map((m) => nameKey(m.name))}
          verifiedOnly={p.verifiedOnly}
        />
      </div>
      <p className="wrap sub invite-foot">
        Tu ne connais pas {p.organizer} ? Ne rejoins pas ce cercle. <Link className="text-link" href="/">Découvrir Pépite</Link>
      </p>
    </section>
  );
}
