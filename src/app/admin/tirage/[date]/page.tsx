import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { DeliveredButton } from '@/components/admin/actions';
import { ChevronLeft } from '@/components/icons';
import { WhatsappLink } from '@/components/WhatsappLink';
import { dateLong, dateTime, fcfa, num, ticketNo } from '@/lib/format';
import { getDrawDetail, requireAdminPage } from '@/server/admin';

export const metadata: Metadata = { title: 'Détail du tirage' };

export default async function AdminDrawDetail({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  await requireAdminPage(`/admin/tirage/${date}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  const d = await getDrawDetail(date);
  if (!d) notFound();
  const delivered = d.winners.filter((w) => w.delivered).length;

  return (
    <div className="view wide">
      <Link href="/admin/tirage" className="back">
        <ChevronLeft strokeWidth={1.9} aria-hidden />
        Tirages
      </Link>
      <div className="page-head">
        <div>
          <h1 className="h-app">Tirage du {dateLong(d.drawOn)}</h1>
          <div className="sub">
            {d.status === 'done'
              ? `Effectué${d.drawnAt ? ` le ${dateTime(d.drawnAt)}` : ''}${d.drawnBy ? ` par ${d.drawnBy}` : ''}`
              : d.status === 'closed'
                ? `Clos sans gagnant${d.drawnAt ? ` le ${dateTime(d.drawnAt)}` : ''}${d.drawnBy ? ` par ${d.drawnBy}` : ''}`
                : 'Pas encore effectué'}
            {d.sponsorName ? ` · partenaire : ${d.sponsorName}` : ''}
            {d.sponsorContact ? ` (${d.sponsorContact})` : ''}
          </div>
        </div>
      </div>

      <div className="grid-4">
        <div className="card kpi">
          <span className="label">Tickets en jeu</span>
          <b className="value">{num(d.tickets)}</b>
        </div>
        <div className="card kpi">
          <span className="label">Gagnants</span>
          <b className="value">{num(d.winners.length)}</b>
        </div>
        <div className="card kpi">
          <span className="label">Lots remis</span>
          <b className="value">
            {delivered}/{d.winners.length}
          </b>
        </div>
        <div className="card kpi">
          <span className="label">Code de vérification</span>
          <b className="value">{d.seed ?? '–'}</b>
        </div>
      </div>

      <h2 className="section-h">Gagnants</h2>
      {d.winners.length === 0 ? (
        <div className="card sub">
          {d.status === 'closed' ? "Aucun gagnant : le tirage a été clos sans être lancé." : 'Aucun gagnant.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Gagnant</th>
                <th>Ticket</th>
                <th>Lot</th>
                <th className="r">Remise</th>
              </tr>
            </thead>
            <tbody>
              {d.winners.map((w) => (
                <tr key={w.id}>
                  <td>
                    <Link className="link" href={`/admin/membres/${w.userId}`}>
                      {w.name}
                    </Link>{' '}
                    <WhatsappLink
                      number={w.whatsapp}
                      text={`Bonjour ${w.name}, c'est l'équipe Pépite : ton ticket N° ${ticketNo(w.number)} a gagné ${w.label} au tirage du ${dateLong(w.drawOn)}.`}
                    />
                  </td>
                  <td className="num">N° {ticketNo(w.number)}</td>
                  <td>
                    {w.label}, {fcfa(w.value)}
                  </td>
                  <td className="r">
                    {w.delivered ? (
                      <span className="pill p-paid">Remis{w.deliveredAt ? ` le ${dateTime(w.deliveredAt)}` : ''}</span>
                    ) : (
                      <DeliveredButton winnerId={w.id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {d.prizes.length > 0 && (
        <>
          <h2 className="section-h">Lots prévus</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Lot</th>
                  <th className="r">Valeur</th>
                  <th className="r">Quantité</th>
                </tr>
              </thead>
              <tbody>
                {d.prizes.map((p) => (
                  <tr key={p.id}>
                    <td className="strong">{p.label}</td>
                    <td className="r num">{fcfa(p.value)}</td>
                    <td className="r num">{p.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
