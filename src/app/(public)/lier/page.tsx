import type { Metadata } from 'next';

import { Lier } from './Lier';

export const metadata: Metadata = { title: 'Connecter cet appareil', robots: { index: false } };

// Ouverte en scannant le QR code affiché dans le profil d'un appareil déjà connecté.
// Le jeton est après le « # » : il n'est jamais envoyé dans l'adresse demandée au serveur.
export default function Page() {
  return (
    <section className="section">
      <div className="wrap invite-missing">
        <Lier />
      </div>
    </section>
  );
}
