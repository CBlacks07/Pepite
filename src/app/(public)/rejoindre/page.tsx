import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { cleanCode } from '@/server/invite';

import { CodeForm } from './CodeForm';

export const metadata: Metadata = { title: 'Rejoindre un cercle' };

// /rejoindre?code=XXXXXX (anciens liens, formulaire) mène à la page d'invitation /rejoindre/XXXXXX.
export default async function JoinByCode({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const code = cleanCode((await searchParams).code);
  if (code.length === 6) redirect(`/rejoindre/${code}`);
  return (
    <section className="section">
      <div className="wrap invite-missing">
        <h1>Rejoindre un cercle</h1>
        <p className="lede">Entre le code de 6 caractères reçu dans l'invitation de l'organisateur.</p>
        <CodeForm initial={code} />
      </div>
    </section>
  );
}
