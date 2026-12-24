import Link from 'next/link';

import { Check, Ticket, Users, Wallet, X } from '@/components/icons';
import { JarDemo } from '@/components/JarDemo';
import { drawTime, maxTicketsText } from '@/lib/rules';

const STEPS = [
  {
    title: 'Crée ton cercle',
    text: 'Montant en francs CFA, rythme, nombre de membres et règles. Le résumé se calcule pendant que tu remplis.',
  },
  {
    title: 'Invite tes proches',
    text: 'Un code ou un lien à partager sur WhatsApp. Chacun s’inscrit avec son prénom.',
  },
  {
    title: "Tirez l'ordre ensemble",
    text: 'Le serveur tire au sort qui reçoit en premier. Un code de vérification permet à chacun de refaire le calcul.',
  },
  {
    title: 'Versez et validez',
    text: 'Chacun déclare son versement, et celui qui reçoit le valide dès qu’il voit l’argent arriver.',
  },
];

const FAQ = [
  {
    q: 'Est-ce que Pépite garde mon argent ?',
    a: 'Non. L’argent passe directement entre les membres, par Mixx by Yas, Flooz, virement ou en espèces. Pépite organise les tours, envoie les rappels et garde les preuves (références des transactions).',
  },
  {
    q: 'Que se passe-t-il si quelqu’un ne paie pas ?',
    a: 'Pépite le prévient la veille, le jour même, puis après 1, 3, 7 et 14 jours de retard, par une notification sur son téléphone. Les membres peuvent aussi lui envoyer un rappel privé. Le retard est visible dans le cercle et fait baisser son score de fiabilité. En cas de désaccord, l’équipe Pépite aide à trancher à partir des preuves.',
  },
  {
    q: 'Comment est choisi l’ordre des tours ?',
    a: 'Par un tirage au sort fait par le serveur, avec un code de vérification. Personne ne choisit sa place, pas même l’organisateur. Une option met les nouveaux membres en fin d’ordre.',
  },
  {
    q: 'Pourquoi je n’ai pas besoin de mon numéro de téléphone ?',
    a: 'L’inscription se fait avec ton prénom. Ensuite, tu te reconnectes avec ton empreinte, ton visage ou le code de ton téléphone, sans rien taper. Garde quand même ton code de secours : il sert si l’empreinte n’est pas disponible, par exemple sur un autre téléphone.',
  },
  {
    q: 'Et si je perds mon téléphone ?',
    a: 'Si ton empreinte était sauvegardée sur ton compte Google ou iCloud, elle revient sur le nouveau téléphone. Sinon, tape ton code de secours. Et si tu as tout perdu, l’organisateur de ton cercle confirme que c’est toi : ton compte revient 24 h plus tard, le temps d’annuler si quelqu’un se fait passer pour toi.',
  },
  {
    q: 'Comment je reçois les rappels ?',
    a: 'Par une notification sur ton téléphone, même quand Pépite est fermée. Active-les depuis l’accueil ou ton profil. Sur iPhone, installe d’abord Pépite sur ton écran d’accueil (Partager, puis « Sur l’écran d’accueil »).',
  },
  {
    q: 'Combien ça coûte ?',
    a: 'Pépite est gratuit pendant la phase de lancement.',
  },
];


export default function Home() {
  return (
    <>
      <div className="wrap">
        <section className="hero-site">
          <div className="hero-copy">
            <h1>La tontine entre proches, sans relances ni disputes</h1>
            <p className="lede">
              Pépite rappelle les dates à ta place, garde la preuve de chaque versement Mixx ou Flooz et tire l'ordre des
              tours au sort, devant tout le monde. Chacun reçoit la cagnotte à son tour, et payer à l'heure fait gagner des
              tickets pour le tirage du dimanche.
            </p>
            <div className="hero-actions">
              <Link href="/connexion" className="btn">
                Créer mon compte
              </Link>
              <Link href="/rejoindre" className="btn ghost">
                J'ai un code d'invitation
              </Link>
            </div>
            <p className="hero-note">Gratuit. L'argent passe directement entre vous : Pépite ne le touche jamais.</p>
          </div>

          <JarDemo />
        </section>
      </div>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">Ce que chacun y gagne</h2>
          <div className="grid-3 gains">
            <div className="card gain">
              <span className="itile">
                <Users strokeWidth={1.9} aria-hidden />
              </span>
              <b>Tu organises</b>
              <ul className="plain-list">
                <li>Plus besoin de relancer : les rappels partent à ta place, en privé.</li>
                <li>Chaque versement est noté avec sa référence : fini les « j'ai payé » contre « non ».</li>
                <li>L'ordre est tiré au sort avec un code vérifiable : personne ne te soupçonne de favoritisme.</li>
              </ul>
            </div>
            <div className="card gain">
              <span className="itile">
                <Wallet strokeWidth={1.9} aria-hidden />
              </span>
              <b>Tu cotises</b>
              <ul className="plain-list">
                <li>Tu vois à tout moment qui a payé, qui reçoit et quand vient ton tour.</li>
                <li>Ton reçu est gardé : en cas de désaccord, la preuve est là.</li>
                <li>Payer à l'heure fait monter ton score de fiabilité, qui ouvrira l'accès à de plus gros cercles.</li>
              </ul>
            </div>
            <div className="card gain">
              <span className="itile gold">
                <Ticket strokeWidth={1.9} aria-hidden />
              </span>
              <b>Le dimanche</b>
              <ul className="plain-list">
                <li>Chaque versement à l'heure te donne un ticket.</li>
                <li>Des lots offerts par des partenaires sont tirés au sort à {drawTime}, heure de Lomé.</li>
                <li>Ton épargne ne dépend jamais de la chance : le tirage est un bonus.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="comment">
        <div className="wrap">
          <h2 className="section-title">Quatre étapes, puis la tontine tourne toute seule</h2>
          <p className="section-lede">
            Les mêmes règles qu'une tontine entre proches, sans les calculs ni les relances gênantes.
          </p>
          <ol className="steps">
            {STEPS.map(({ title, text }) => (
              <li key={title}>
                <b>{title}</b>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" id="tirage">
        <div className="wrap grid-2">
          <div>
            <h2 className="section-title">Payer à l'heure rapporte des tickets</h2>
            <p className="section-lede">
              Tous les dimanches à {drawTime}, heure de Lomé, des lots offerts par des partenaires sont tirés au sort parmi les
              tickets. Ton épargne, elle, ne dépend jamais de la chance.
            </p>
            <ul className="plain-list">
              <li>1 ticket pour chaque versement fait à l'heure et validé.</li>
              <li>1 ticket quand une personne que tu invites fait son premier versement validé.</li>
              <li>{maxTicketsText}. Les tickets ne s'achètent pas.</li>
              <li>
                Participation gratuite possible sans versement : <Link href="/reglement">lire le règlement du jeu</Link>.
              </li>
            </ul>
          </div>
          <div className="tickets">
            {[
              ['48 213', "Versement à l'heure", 'Les cousins, tour 4'],
              ['48 214', "Versement à l'heure", 'Collègues du bureau, tour 2'],
              ['51 902', 'Invitation', 'Edem a fait son premier versement'],
            ].map(([no, src, det]) => (
              <div key={no} className="ticket">
                <span className="no num">N° {no}</span>
                <span>
                  <b>{src}</b>
                  <span className="sub">{det}</span>
                </span>
              </div>
            ))}
            <div className="ticket empty">
              <span className="no num">N° —</span>
              <span>
                <b>Quatrième ticket</b>
                <span className="sub">Verse ta part à l'heure pour l'obtenir.</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap does">
          <div>
            <h2 className="does-title">Ce que fait Pépite</h2>
            <ul className="does-list">
              {[
                "Tire l'ordre des tours au sort, de façon vérifiable.",
                'Prévient chacun sur son téléphone la veille et le jour de chaque versement.',
                'Garde la trace de chaque versement et de sa référence Mixx ou Flooz.',
                'Calcule un score de fiabilité qui récompense la ponctualité.',
              ].map((t) => (
                <li key={t}>
                  <Check strokeWidth={2} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="does-title">Ce que Pépite ne fait pas</h2>
            <ul className="does-list not">
              {[
                "Garder votre argent : il passe directement d'un membre à l'autre.",
                "Prêter de l'argent ou promettre des gains : une tontine n'est pas un placement.",
                'Remplacer la confiance : choisissez des personnes que vous connaissez.',
              ].map((t) => (
                <li key={t}>
                  <X strokeWidth={2} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="section" id="questions">
        <div className="wrap faq-wrap">
          <h2 className="section-title">Ce qu'on nous demande souvent</h2>
          <div className="faq">
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="closing">
        <div className="wrap">
          <h2>Ton cercle peut commencer ce mois-ci</h2>
          <p>L'inscription prend dix secondes, avec ton prénom.</p>
          <Link href="/connexion" className="btn gold">
            Créer mon compte
          </Link>
        </div>
      </section>
    </>
  );
}
