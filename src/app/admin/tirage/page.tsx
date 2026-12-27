import type { Metadata } from 'next';
import Link from 'next/link';

import {
  AddPrizeForm,
  CloseDrawButtons,
  CopyPrizesButton,
  DeletePrizeButton,
  DeliveredButton,
  DrawSponsorForm,
  EditPrizeButton,
  RunDrawButton,
} from '@/components/admin/actions';
import { CircleCheck, Gift, History, PackageCheck, TriangleAlert } from '@/components/icons';
import { WhatsappLink } from '@/components/WhatsappLink';
import { dateLong, dateShort, fcfa, num, plural, ticketNo } from '@/lib/format';
import { drawTime, drawWhen } from '@/lib/rules';
import { getDraws, requireAdminPage, type DrawRow } from '@/server/admin';

export const metadata: Metadata = { title: 'Tirage du dimanche' };

const countPrizes = (d: DrawRow) => d.prizes.reduce((s, p) => s + p.quantity, 0);

export default async function AdminDraws({ searchParams }: { searchParams: Promise<{ semaine?: string | string[] }> }) {
  await requireAdminPage('/admin/tirage');
  const { semaine } = await searchParams;
  const data = await getDraws();
  const week = data.upcoming.find((d) => d.drawOn === semaine) ?? data.upcoming[0];
  const isNext = week.drawOn === data.nextDrawOn;
  const weekPrizes = countPrizes(week);
  const nextLabel = dateShort(data.nextDrawOn);

  return (
    <div className="view wide">
      <div className="page-head">
        <div>
          <h1 className="h-app">Tirage du dimanche</h1>
          <p className="sub page-intro">
            Les lots sont offerts par des partenaires, jamais pris sur les cagnottes. Le tirage se lance à partir du {drawWhen}.
          </p>
        </div>
      </div>

      {data.pending.length > 0 && (
        <>
          <h2 className="section-h mt-0">À traiter</h2>
          <div className="col">
            {data.pending.map((d) => {
              const prizes = countPrizes(d);
              return (
                <div key={d.drawOn} className="card draw-todo">
                  <div className="hstack">
                    <span className="itile sm">
                      <TriangleAlert strokeWidth={1.9} aria-hidden />
                    </span>
                    <div>
                      <b>Tirage du {dateLong(d.drawOn)}</b>
                      <div className="sub">
                        {plural(d.tickets, 'ticket', 'tickets')}, {plural(prizes, 'lot', 'lots')}
                        {d.sponsorName ? `, offerts par ${d.sponsorName}` : ''}.{' '}
                        {d.tickets > 0 && prizes > 0
                          ? 'Prêt à être lancé.'
                          : d.tickets > 0
                            ? "Des tickets sont en jeu mais aucun lot n'est saisi : ajoute un lot pour lancer le tirage, ou clos-le."
                            : "Aucun ticket n'était en jeu : il n'y a personne à tirer."}
                      </div>
                    </div>
                  </div>
                  {d.tickets > 0 && prizes > 0 ? (
                    <RunDrawButton drawOn={d.drawOn} tickets={d.tickets} />
                  ) : (
                    <>
                      <CloseDrawButtons drawOn={d.drawOn} hasPrizes={prizes > 0 && d.tickets === 0} nextLabel={nextLabel} />
                      {d.tickets > 0 && (
                        <details className="m-t14">
                          <summary className="linkbtn">Ajouter un lot à ce tirage</summary>
                          <AddPrizeForm drawOn={d.drawOn} />
                        </details>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <h2 className="section-h">
        Lots à remettre{data.toDeliver.length ? ` (${data.toDeliver.length})` : ''}
      </h2>
      {data.toDeliver.length === 0 ? (
        <div className="card sub hstack">
          <CircleCheck className="text-brand" strokeWidth={1.9} aria-hidden />
          Tous les lots gagnés ont été remis.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Gagnant</th>
                <th>Tirage</th>
                <th>Ticket</th>
                <th>Lot</th>
                <th className="r">Remise</th>
              </tr>
            </thead>
            <tbody>
              {data.toDeliver.map((w) => (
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
                  <td>
                    <Link className="link" href={`/admin/tirage/${w.drawOn}`}>
                      {dateShort(w.drawOn)}
                    </Link>
                  </td>
                  <td className="num">N° {ticketNo(w.number)}</td>
                  <td>
                    {w.label}, {fcfa(w.value)}
                  </td>
                  <td className="r">
                    <DeliveredButton winnerId={w.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="section-h">Calendrier des dimanches</h2>
      <nav className="week-tabs" aria-label="Dimanches à préparer">
        {data.upcoming.map((d) => {
          const n = countPrizes(d);
          return (
            <Link
              key={d.drawOn}
              href={`/admin/tirage?semaine=${d.drawOn}`}
              scroll={false}
              aria-current={d.drawOn === week.drawOn ? 'page' : undefined}
            >
              <b>{dateShort(d.drawOn)}</b>
              <span className={n ? 'ok' : 'warn'}>{n ? plural(n, 'lot', 'lots') : 'Aucun lot'}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid-2 m-t14">
        <div className="col">
          <div className="card">
            <DrawSponsorForm key={week.drawOn} drawOn={week.drawOn} sponsorName={week.sponsorName} sponsorContact={week.sponsorContact} />
          </div>
          <div className="card">
            <AddPrizeForm key={week.drawOn} drawOn={week.drawOn} />
          </div>
        </div>
        <div className="col">
          <div>
            <b>
              {dateLong(week.drawOn)}, {drawTime}
            </b>
            <div className="sub">
              {isNext
                ? `Prochain tirage. ${plural(week.tickets, 'ticket', 'tickets')} en jeu pour l'instant${
                    weekPrizes ? `, soit environ 1 chance sur ${num(Math.max(1, Math.round(week.tickets / weekPrizes)))} par ticket` : ''
                  }.`
                : 'Les tickets arrivent pendant la semaine qui précède.'}
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Lot</th>
                  <th className="r">Valeur</th>
                  <th className="r">Quantité</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {week.prizes.map((p) => (
                  <tr key={p.id}>
                    <td className="strong">{p.label}</td>
                    <td className="r num">{fcfa(p.value)}</td>
                    <td className="r num">{p.quantity}</td>
                    <td className="r nowrap">
                      <EditPrizeButton prize={p} /> <DeletePrizeButton prizeId={p.id} />
                    </td>
                  </tr>
                ))}
                {week.prizes.length === 0 && (
                  <tr>
                    <td colSpan={4} className="sub">
                      Aucun lot pour ce dimanche. Les membres voient « annoncés avec le partenaire de la semaine ».
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {week.prizes.length === 0 && (
            <div>
              <CopyPrizesButton drawOn={week.drawOn} />
            </div>
          )}
        </div>
      </div>

      <h2 className="section-h">Historique</h2>
      {data.history.length === 0 ? (
        <div className="card sub">Aucun tirage passé pour l'instant.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Dimanche</th>
                <th>Résultat</th>
                <th className="r">Tickets</th>
                <th className="r">Gagnants</th>
                <th className="r">Remis</th>
                <th className="r">Valeur</th>
                <th>Partenaire</th>
                <th>Code</th>
              </tr>
            </thead>
            <tbody>
              {data.history.map((d) => (
                <tr key={d.drawOn}>
                  <td>
                    <Link className="link" href={`/admin/tirage/${d.drawOn}`}>
                      {dateShort(d.drawOn)}
                    </Link>
                  </td>
                  <td>
                    {d.status === 'done' ? (
                      <span className="pill p-paid">
                        <Gift strokeWidth={1.9} aria-hidden />
                        Effectué
                      </span>
                    ) : (
                      <span className="pill p-muted">
                        <History strokeWidth={1.9} aria-hidden />
                        Clos sans gagnant
                      </span>
                    )}
                  </td>
                  <td className="r num">{num(d.tickets)}</td>
                  <td className="r num">{num(d.winners)}</td>
                  <td className="r num">
                    {d.winners ? (
                      d.delivered === d.winners ? (
                        <span className="inline-icon">
                          <PackageCheck className="icon-sm text-brand" strokeWidth={1.9} aria-hidden />
                          {d.delivered}/{d.winners}
                        </span>
                      ) : (
                        `${d.delivered}/${d.winners}`
                      )
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="r num">{d.totalValue ? fcfa(d.totalValue) : '–'}</td>
                  <td>{d.sponsorName ?? '–'}</td>
                  <td className="num">{d.seed ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
