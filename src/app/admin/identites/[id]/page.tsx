import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { IdentityButtons } from '@/components/admin/actions';
import { ChevronLeft } from '@/components/icons';
import { WhatsappLink } from '@/components/WhatsappLink';
import { relative } from '@/lib/format';
import { DOC_LABEL } from '@/lib/labels';
import { requireAdminPage } from '@/server/admin';
import { db } from '@/server/db';
import { decryptPhoto } from '@/server/identity';

export const metadata: Metadata = { title: 'Vérifier une identité' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLOT: Record<string, string> = { portrait: 'Portrait', front: 'Recto', back: 'Verso' };

export default async function AdminIdentity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/identites/${id}`);
  if (!UUID.test(id)) notFound();
  const sql = db();
  const [k] = await sql`
    select k.id, k.document, k.status, k.created_at, k.reason,
           u.id as user_id, u.display_name, u.created_at as joined_at, u.whatsapp,
           (select string_agg(c.name, ', ' order by c.name) from circle_members m join circles c on c.id = m.circle_id
              where m.user_id = u.id) as circles
    from identity_checks k join users u on u.id = k.user_id
    where k.id = ${id}
  `;
  if (!k) notFound();
  const files = k.status === 'pending' ? await sql`select kind, iv, data from identity_files where check_id = ${id}` : [];
  // Déchiffrées seulement ici, pour cet écran ; jamais écrites en clair nulle part.
  const photos = await Promise.all(
    ['portrait', 'front', 'back']
      .map((kind) => files.find((f) => f.kind === kind))
      .filter((f): f is NonNullable<typeof f> => !!f)
      .map(async (f) => ({
        kind: f.kind as string,
        src: `data:image/jpeg;base64,${(await decryptPhoto(f.iv, f.data)).toString('base64')}`,
      })),
  );
  const docLabel = DOC_LABEL[k.document as keyof typeof DOC_LABEL];

  return (
    <div className="view wide">
      <Link href="/admin/identites" className="back">
        <ChevronLeft strokeWidth={1.9} aria-hidden />
        Identités
      </Link>
      <div className="page-head">
        <div>
          <h1 className="h-app">{k.display_name}</h1>
          <div className="sub">
            {docLabel} · envoyée {relative(k.created_at)} · inscrit {relative(k.joined_at)}
            {k.circles ? ` · ${k.circles}` : ''} <WhatsappLink number={k.whatsapp} />
          </div>
        </div>
      </div>

      {k.status !== 'pending' ? (
        <div className="card sub">
          Demande déjà traitée ({k.status === 'approved' ? 'identité vérifiée' : `refusée : ${k.reason ?? ''}`}). Les photos ont
          été effacées.
        </div>
      ) : (
        <>
          <div className="id-photos">
            {photos.map((p) => (
              <figure key={p.kind}>
                {/* eslint-disable-next-line @next/next/no-img-element -- image déchiffrée à la volée, jamais mise en cache */}
                <img src={p.src} alt={`${SLOT[p.kind]} de ${k.display_name}`} />
                <figcaption>{p.kind === 'front' && k.document === 'passport' ? 'Page avec la photo' : SLOT[p.kind]}</figcaption>
              </figure>
            ))}
          </div>
          <div className="card">
            <b>Avant de valider</b>
            <ul className="plain-list">
              <li>Le visage du portrait est bien celui de la pièce.</li>
              <li>
                Le prénom sur la pièce correspond à « {k.display_name} » (un surnom courant ou une précision comme « Koffi M. »
                est acceptable).
              </li>
              <li>La pièce est entière, lisible, et ne semble pas expirée ni retouchée.</li>
            </ul>
            <IdentityButtons checkId={k.id} name={k.display_name} />
          </div>
        </>
      )}
    </div>
  );
}
