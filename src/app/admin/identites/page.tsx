import type { Metadata } from 'next';
import Link from 'next/link';

import { DOC_LABEL } from '@/lib/labels';
import { relative } from '@/lib/format';
import { requireAdminPage } from '@/server/admin';
import { db } from '@/server/db';

export const metadata: Metadata = { title: 'Identités' };

export default async function AdminIdentities() {
  await requireAdminPage('/admin/identites');
  const sql = db();
  const [pending, recent] = await Promise.all([
    sql`
      select k.id, k.document, k.created_at, u.id as user_id, u.display_name,
             (select count(*)::int from circle_members m where m.user_id = u.id) as circles
      from identity_checks k join users u on u.id = k.user_id
      where k.status = 'pending'
      order by k.created_at
    `,
    sql`
      select k.id, k.document, k.status, k.reason, k.decided_at, u.id as user_id, u.display_name, a.display_name as admin
      from identity_checks k join users u on u.id = k.user_id left join users a on a.id = k.decided_by
      where k.status <> 'pending'
      order by k.decided_at desc
      limit 30
    `,
  ]);

  return (
    <div className="view wide">
      <div className="page-head">
        <div>
          <h1 className="h-app">Identités</h1>
          <div className="sub">
            Compare le portrait et la pièce, vérifie que le prénom correspond. Les photos sont effacées dès ta décision.
          </div>
        </div>
      </div>

      <h2 className="section-h">À vérifier ({pending.length})</h2>
      {pending.length === 0 ? (
        <div className="card sub">Aucune demande en attente.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Membre</th>
                <th>Pièce</th>
                <th className="r">Cercles</th>
                <th>Envoyée</th>
                <th className="r" />
              </tr>
            </thead>
            <tbody>
              {pending.map((k) => (
                <tr key={k.id}>
                  <td>
                    <Link className="link" href={`/admin/membres/${k.user_id}`}>
                      {k.display_name}
                    </Link>
                  </td>
                  <td>{DOC_LABEL[k.document as keyof typeof DOC_LABEL]}</td>
                  <td className="r num">{k.circles}</td>
                  <td>{relative(k.created_at)}</td>
                  <td className="r">
                    <Link className="btn small" href={`/admin/identites/${k.id}`}>
                      Vérifier
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="section-h">Dernières décisions</h2>
      {recent.length === 0 ? (
        <div className="card sub">Aucune décision pour l'instant.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Membre</th>
                <th>Pièce</th>
                <th>Décision</th>
                <th>Par</th>
                <th>Quand</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((k) => (
                <tr key={k.id}>
                  <td>
                    <Link className="link" href={`/admin/membres/${k.user_id}`}>
                      {k.display_name}
                    </Link>
                  </td>
                  <td>{DOC_LABEL[k.document as keyof typeof DOC_LABEL]}</td>
                  <td>
                    {k.status === 'approved' ? (
                      <span className="pill p-paid">Vérifiée</span>
                    ) : (
                      <>
                        <span className="pill p-due">Refusée</span>
                        {k.reason && <div className="sub">{k.reason}</div>}
                      </>
                    )}
                  </td>
                  <td>{k.admin ?? '-'}</td>
                  <td>{relative(k.decided_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
