"use client";

import {
  Award,
  Ban,
  CircleCheck,
  Gift,
  Info,
  PartyPopper,
  Receipt,
  Timer,
  Trophy,
  UserPlus,
} from "@/components/icons";
import { ErrorNotice, PageSkeleton } from "@/components/ui";
import {
  countdown,
  dateLong,
  dateShort,
  fcfa,
  num,
  ticketNo,
} from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { useTickets } from "@/lib/queries";
import type { TicketsData } from "@/lib/types";
import { drawTime, maxTicketsText } from "@/lib/rules";

const SOURCE: Record<TicketsData["tickets"][number]["source"], string> = {
  on_time: "Versement à l'heure",
  loyalty: "Bonus régularité",
  invite: "Invitation acceptée",
  free_entry: "Participation gratuite",
};

export default function Tirage() {
  const q = useTickets();
  const now = useNow();

  if (q.isPending) return <PageSkeleton />;
  if (q.isError)
    return (
      <div className="view">
        <ErrorNotice error={q.error} onRetry={() => q.refetch()} />
      </div>
    );

  const d = q.data;
  const free = Math.max(0, d.max - d.tickets.length);
  const totalPrizes = d.prizes.reduce((s, p) => s + p.quantity, 0);
  const odds =
    totalPrizes && d.inPlay
      ? Math.max(1, Math.round(d.inPlay / totalPrizes))
      : null;

  return (
    <div className="view">
      <div className="page-head">
        <div>
          <div className="eyebrow">Tirage du dimanche</div>
          <h1 className="h-app mt-4">Tes chances cette semaine</h1>
        </div>
      </div>

      <div className="grid-2">
        <div className="col">
          <div className="card cd mt-0">
            <span className="itile gold">
              <Timer strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <div className="sub">
                Prochain tirage : {dateLong(d.drawOn)}, {drawTime} (heure de
                Lomé)
              </div>
              <div className="count-big num">
                {now ? countdown(d.drawOn, now).long : "…"}
              </div>
            </div>
          </div>

          <h2 className="section-h">
            Tes tickets : {d.tickets.length} sur {d.max}
          </h2>
          {d.tickets.length > 0 && (
            <div className="tickets m-0">
              {d.tickets.map((t) => (
                <div
                  key={t.number}
                  className={`ticket${now && now - Date.parse(t.createdAt) < 120_000 ? " is-new" : ""}`}
                >
                  <span className="no num">N° {ticketNo(t.number)}</span>
                  <span>
                    <b>{SOURCE[t.source]}</b>
                    <span className="sub">{t.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
          {free > 0 && (
            <div className="card earn">
              <div
                className="earn-dots"
                aria-label={`${d.tickets.length} ticket(s) sur ${d.max}`}
              >
                {Array.from({ length: d.max }, (_, i) => (
                  <span key={i} className={i < d.tickets.length ? "on" : ""} />
                ))}
              </div>
              <b>
                {d.tickets.length === 0
                  ? "Ton premier ticket t'attend"
                  : `Encore ${free} ticket${free > 1 ? "s" : ""} possible${free > 1 ? "s" : ""} cette semaine`}
              </b>
              <ul className="ilist m-0">
                {d.nextDue ? (
                  <li>
                    <Receipt strokeWidth={1.9} aria-hidden />
                    <span>
                      Paie <b>{fcfa(d.nextDue.amount)}</b> à{" "}
                      {d.nextDue.beneficiary} ({d.nextDue.circle}) avant le{" "}
                      {dateShort(d.nextDue.dueOn)} : +1 ticket dès sa
                      validation.
                    </span>
                  </li>
                ) : (
                  <li>
                    <Receipt strokeWidth={1.9} aria-hidden />
                    <span>
                      Chaque part payée à l'heure et validée dans un cercle : +1
                      ticket.
                    </span>
                  </li>
                )}
                <li>
                  <UserPlus strokeWidth={1.9} aria-hidden />
                  <span>
                    Une personne que tu invites fait son premier versement
                    validé : +1 ticket.
                  </span>
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className="col">
          <h2 className="section-h">Les lots de la semaine</h2>
          {d.prizes.length === 0 ? (
            <div className="card hstack">
              <span className="itile sm gold">
                <Gift strokeWidth={1.9} aria-hidden />
              </span>
              <div>
                <b>Annoncés avec le partenaire de la semaine</b>
                <div className="sub">
                  Les lots sont offerts par des partenaires, jamais pris sur les
                  cagnottes. {num(d.inPlay)}{" "}
                  {d.inPlay > 1 ? "tickets sont en jeu" : "ticket est en jeu"}{" "}
                  pour l'instant.
                </div>
              </div>
            </div>
          ) : (
            <div className="card py-list">
              {d.prizes.map((p, i) => (
                <div key={i} className="pr">
                  <span className="itile sm gold">
                    {i === 0 ? (
                      <Trophy strokeWidth={1.9} aria-hidden />
                    ) : (
                      <Gift strokeWidth={1.9} aria-hidden />
                    )}
                  </span>
                  <span className="q">{p.quantity} ×</span>
                  <span>
                    {p.label} : {fcfa(p.value)}
                  </span>
                </div>
              ))}
              <div className="odds">
                {num(totalPrizes)}{" "}
                {totalPrizes > 1 ? "lots offerts" : "lot offert"}
                {d.sponsor ? ` par ${d.sponsor}` : ""}. {num(d.inPlay)}{" "}
                {d.inPlay > 1 ? "tickets" : "ticket"} en jeu pour l'instant
                {odds
                  ? `, soit environ 1 chance sur ${num(odds)} par ticket.`
                  : "."}
              </div>
            </div>
          )}

          {d.lastDraw && (
            <>
              <h2 className="section-h">
                Dernier tirage, {dateLong(d.lastDraw.drawOn)}
              </h2>
              {d.lastDraw.myWins.length > 0 ? (
                d.lastDraw.myWins.map((w) => (
                  <div key={w.number} className="res win mt-0">
                    <span className="itile gold">
                      <PartyPopper strokeWidth={1.9} aria-hidden />
                    </span>
                    <div>
                      <b>
                        Ton ticket N° {ticketNo(w.number)} gagne : {w.label},{" "}
                        {fcfa(w.value)}.
                      </b>
                      <span className="sub">
                        {w.delivered
                          ? "Lot remis."
                          : "L'équipe Pépite te contacte pour te remettre ton lot."}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="res mt-0">
                  <span className="itile">
                    <Award strokeWidth={1.9} aria-hidden />
                  </span>
                  <div>
                    <b>Pas cette fois.</b>
                    <span className="sub">
                      {num(d.lastDraw.winners)}{" "}
                      {d.lastDraw.winners > 1 ? "gagnants" : "gagnant"} sur{" "}
                      {num(d.lastDraw.ticketsCount ?? 0)} tickets. Ton épargne,
                      elle, avance.
                    </span>
                  </div>
                </div>
              )}
              {d.lastDraw.results.length > 0 && (
                <details className="card results">
                  <summary>
                    <b>Les numéros gagnants</b>
                    <span className="sub">
                      {d.lastDraw.sponsor
                        ? `Lots offerts par ${d.lastDraw.sponsor}. `
                        : ""}
                      Voir la liste
                    </span>
                  </summary>
                  <ul>
                    {d.lastDraw.results.map((r) => (
                      <li
                        key={r.number}
                        className={r.mine ? "mine" : undefined}
                      >
                        <span className="num">N° {ticketNo(r.number)}</span>
                        <span>
                          {r.label}, {fcfa(r.value)}
                          {r.mine ? " · toi" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {d.lastDraw.seed && (
                    <p className="sub m-0">
                      Code de vérification :{" "}
                      <b className="num">{d.lastDraw.seed}</b>. Les tickets sont
                      classés à partir de ce code tiré au hasard au moment du
                      tirage, puis les lots sont attribués dans l'ordre :
                      personne ne peut choisir les gagnants.
                    </p>
                  )}
                </details>
              )}
            </>
          )}

          <h2 className="section-h">Les règles</h2>
          <ul className="ilist">
            <li>
              <CircleCheck strokeWidth={1.9} aria-hidden />
              <span>
                1 ticket pour chaque versement fait à l'heure et validé par le
                bénéficiaire.
              </span>
            </li>
            <li>
              <Award strokeWidth={1.9} aria-hidden />
              <span>
                1 ticket quand une personne que tu invites fait son premier
                versement validé. Bonus régularité après 12 mois sans retard :
                bientôt.
              </span>
            </li>
            <li>
              <Ban strokeWidth={1.9} aria-hidden />
              <span>{maxTicketsText}. Les tickets ne s'achètent pas.</span>
            </li>
            <li>
              <Info strokeWidth={1.9} aria-hidden />
              <span>
                Participation gratuite possible sans versement :{" "}
                <a className="text-link" href="/reglement">
                  voir le règlement du jeu
                </a>
                .
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
