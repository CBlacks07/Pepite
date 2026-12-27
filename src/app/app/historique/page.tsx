'use client';

import { useState } from 'react';

import { A } from '@/components/A';
import { ChevronLeft, Gift, HandCoins, Receipt } from '@/components/icons';
import { ErrorNotice, PageSkeleton, StatusPill } from '@/components/ui';
import { dateShort, fcfa, ticketNo, todayLome } from '@/lib/format';
import { METHOD } from '@/lib/labels';
import { useHistory } from '@/lib/queries';

type Tab = 'paid' | 'received' | 'wins';

export default function Historique() {
  const q = useHistory();
  const [tab, setTab] = useState<Tab>('paid');

  if (q.isPending) return <PageSkeleton />;
  if (q.isError)
    return (
      <div className="view">
        <ErrorNotice error={q.error} onRetry={() => q.refetch()} />
      </div>
    );

  const d = q.data;
  const today = todayLome();
  const totalPaid = d.paid.filter((k) => k.status === 'paid').reduce((s, k) => s + k.amount, 0);
  const pastReceived = d.received.filter((r) => r.dueOn <= today);
  const totalReceived = pastReceived.reduce((s, r) => s + r.collected, 0);

  return (
    <div className="view">
      <A href="/app/profil" className="back">
        <ChevronLeft strokeWidth={1.9} aria-hidden />
        Profil
      </A>
      <div className="page-head">
        <div>
          <h1 className="h-app">Mon historique</h1>
          <div className="sub">Tous tes versements, les cagnottes reçues et les lots gagnés, avec les références.</div>
        </div>
      </div>

      <div className="hist-sum">
        <div className="card kpi">
          <span className="label">Versé et validé</span>
          <span className="value num">{fcfa(totalPaid)}</span>
        </div>
        <div className="card kpi">
          <span className="label">Reçu</span>
          <span className="value num">{fcfa(totalReceived)}</span>
        </div>
        <div className="card kpi">
          <span className="label">Lots gagnés</span>
          <span className="value num">{d.wins.length}</span>
        </div>
      </div>

      <div className="seg m-t14" role="group" aria-label="Historique">
        <button type="button" aria-pressed={tab === 'paid'} onClick={() => setTab('paid')}>
          <Receipt strokeWidth={1.9} aria-hidden />
          Versements ({d.paid.length})
        </button>
        <button type="button" aria-pressed={tab === 'received'} onClick={() => setTab('received')}>
          <HandCoins strokeWidth={1.9} aria-hidden />
          Reçu ({d.received.length})
        </button>
        <button type="button" aria-pressed={tab === 'wins'} onClick={() => setTab('wins')}>
          <Gift strokeWidth={1.9} aria-hidden />
          Lots ({d.wins.length})
        </button>
      </div>

      {tab === 'paid' &&
        (d.paid.length === 0 ? (
          <div className="card sub m-t14">Aucun versement pour l'instant. Ils s'afficheront ici dès le premier tour.</div>
        ) : (
          <ul className="hist-list">
            {d.paid.map((k) => (
              <li key={k.id}>
                <div className="hist-main">
                  <b>
                    {fcfa(k.amount)} à {k.beneficiary}
                  </b>
                  <span className="sub">
                    <A href={`/app/cercle/${k.circleId}`} className="text-link">
                      {k.circle}
                    </A>
                    , tour {k.number}, échéance {dateShort(k.dueOn)}
                  </span>
                  {(k.method || k.reference) && (
                    <span className="sub">
                      {k.method ? METHOD[k.method] : ''}
                      {k.reference ? ` · réf. ${k.reference}` : ''}
                      {k.validatedAt ? ` · validé le ${dateShort(k.validatedAt.slice(0, 10))}` : ''}
                    </span>
                  )}
                </div>
                <StatusPill status={k.status} late={k.status === 'due' && k.dueOn < today} />
              </li>
            ))}
          </ul>
        ))}

      {tab === 'received' &&
        (d.received.length === 0 ? (
          <div className="card sub m-t14">Ton tour n'est pas encore arrivé. Il s'affichera ici avec le montant reçu.</div>
        ) : (
          <ul className="hist-list">
            {d.received.map((r) => (
              <li key={r.id}>
                <div className="hist-main">
                  <b>{r.dueOn > today ? `${fcfa(r.pot)} à recevoir` : `${fcfa(r.collected)} reçus sur ${fcfa(r.pot)}`}</b>
                  <span className="sub">
                    <A href={`/app/cercle/${r.circleId}`} className="text-link">
                      {r.circle}
                    </A>
                    , tour {r.number}, le {dateShort(r.dueOn)}
                  </span>
                </div>
                <span className={`pill ${r.dueOn > today ? 'p-muted' : r.complete ? 'p-paid' : 'p-sent'}`}>
                  {r.dueOn > today ? 'À venir' : r.complete ? 'Complet' : 'En cours'}
                </span>
              </li>
            ))}
          </ul>
        ))}

      {tab === 'wins' &&
        (d.wins.length === 0 ? (
          <div className="card sub m-t14">
            Pas encore de lot gagné. Chaque versement fait à l'heure te donne un ticket pour le tirage du dimanche.
          </div>
        ) : (
          <ul className="hist-list">
            {d.wins.map((w) => (
              <li key={w.id}>
                <div className="hist-main">
                  <b>
                    {w.label}, {fcfa(w.value)}
                  </b>
                  <span className="sub">
                    Ticket N° {ticketNo(w.number)}, tirage du {dateShort(w.drawOn)}
                  </span>
                </div>
                <span className={`pill ${w.delivered ? 'p-paid' : 'p-gold'}`}>{w.delivered ? 'Remis' : 'À recevoir'}</span>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
