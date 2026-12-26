import type { Metadata } from 'next';

import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Confidentialité' };

export default function Confidentialite() {
  return (
    <LegalPage eyebrow="Informations légales" title="Politique de confidentialité" updated="27 novembre 2026">
      <h2>1. Responsable</h2>
      <p>[Raison sociale], [adresse], Lomé, Togo. Contact pour toute question sur vos données : [contact].</p>

      <h2>2. Données collectées</h2>
      <ul>
        <li>Votre prénom.</li>
        <li>
          L'empreinte de votre code de secours (le code lui-même n'est jamais conservé ; en cas d'oubli, l'équipe Pépite peut en créer un nouveau après avoir vérifié votre identité, et cette opération est notée dans un journal) et un cookie de session pour
          rester connecté.
        </li>
        <li>
          Si vous activez la connexion par empreinte : une clé publique et le nom de l'appareil (par exemple
          « Téléphone Android · Chrome »). Votre empreinte et votre visage ne quittent jamais votre téléphone ; Pépite
          ne les reçoit pas. Vous pouvez retirer un appareil à tout moment depuis votre profil.
        </li>
        <li>
          Si vous demandez à récupérer votre compte par votre cercle : la demande, le cercle choisi, la personne qui l'a
          confirmée ou refusée, et les dates. La personne qui confirme voit seulement votre prénom et un code de
          vérification, rien de votre compte. Si vous connectez un autre appareil avec un QR code, le nom de cet appareil
          est noté.
        </li>
        <li>
          Si vous choisissez de vérifier votre identité : un portrait et la photo de votre pièce (carte d'identité ou
          permis recto verso, ou passeport). Les photos sont réduites et débarrassées de leurs métadonnées sur votre
          téléphone, chiffrées avant d'être conservées, vues uniquement par l'équipe Pépite, puis effacées dès la
          décision. Il ne reste ensuite que : identité vérifiée ou non, le type de pièce, la date et la personne de
          l'équipe qui a vérifié. Les membres de vos cercles voient seulement une coche à côté de votre prénom.
        </li>
        <li>Vos cercles, vos versements déclarés (moyen de paiement, référence, dates) et leurs validations.</li>
        <li>
          Si vous activez les notifications : l'adresse technique que votre navigateur fournit pour vous les envoyer
          (service de Google, Apple, Mozilla ou Microsoft selon l'appareil). Elle est effacée quand vous les coupez ou
          désinstallez l'application.
        </li>
        <li>Les rappels envoyés et reçus, vos tickets et vos éventuels gains au Tirage du dimanche.</li>
        <li>
          Une empreinte de votre adresse IP (pas l'adresse elle-même) lors d'une inscription ou d'un code de secours
          erroné, pour limiter les abus. Elle est effacée au bout de deux jours.
        </li>
        <li>
          Votre numéro WhatsApp, seulement si vous l'ajoutez dans votre profil. Il n'est visible que par l'équipe Pépite,
          jamais par les autres membres, et sert à vous joindre si vous gagnez un lot ou en cas de litige.
        </li>
      </ul>
      <p>
        Le numéro WhatsApp est facultatif. Pépite ne demande ni adresse, ni pièce d'identité, sauf, pour remettre un lot,
        la vérification prévue au règlement du jeu.
      </p>

      <h2>3. Pourquoi</h2>
      <p>
        Uniquement pour faire fonctionner le service : organiser les cercles, suivre les versements, calculer le score
        de fiabilité, organiser le Tirage du dimanche et aider en cas de litige. Aucune donnée n'est vendue ni utilisée
        pour de la publicité.
      </p>

      <h2>4. Qui voit quoi</h2>
      <ul>
        <li>Les membres d'un cercle voient les prénoms des autres membres et l'état de leurs versements dans ce cercle.</li>
        <li>Un rappel n'est visible que par la personne qui l'envoie et celle qui le reçoit.</li>
        <li>L'équipe Pépite peut consulter les données pour aider les membres, régler un litige ou lutter contre la fraude.</li>
      </ul>

      <h2>5. Hébergement</h2>
      <p>
        L'application est hébergée par Vercel et la base de données par Neon, sur des serveurs situés aux États-Unis.
        Vos données sont donc stockées hors du Togo, chez ces prestataires techniques.
      </p>

      <h2>6. Durée de conservation</h2>
      <p>
        Les données sont conservées tant que le compte est actif, puis supprimées ou anonymisées dans un délai de [durée]
        après la fermeture du compte, sauf obligation légale de les garder plus longtemps.
      </p>

      <h2>7. Vos droits</h2>
      <p>
        Vous pouvez demander à consulter, corriger ou supprimer vos données en écrivant à [contact]. Vous pouvez aussi
        saisir l'autorité togolaise chargée de la protection des données personnelles.
      </p>

      <h2>8. Cookies</h2>
      <p>
        Pépite utilise un seul cookie, nécessaire pour rester connecté. Il n'y a ni cookie publicitaire, ni outil de
        mesure d'audience tiers.
      </p>
    </LegalPage>
  );
}
