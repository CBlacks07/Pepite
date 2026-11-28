import { dateLong, fcfa, per } from '@/lib/format';
import { whatsappShareLink } from '@/lib/phone';
import type { TodoItem } from '@/lib/types';

import { A } from './A';
import { CircleCheck, Dices, ListChecks, Receipt, Share } from './icons';

function inviteText(t: Extract<TodoItem, { kind: 'invite' }>, origin: string) {
  return (
    `Rejoins mon cercle « ${t.circle} » sur Pépite : ${fcfa(t.amount)} ${per(t.frequency, t.periodDays)}, ${t.size} membres. ` +
    `Code d'invitation : ${t.inviteCode}${origin ? `\n${origin}/rejoindre?code=${t.inviteCode}` : ''}`
  );
}

/** En haut de l'accueil : ce que la personne doit faire maintenant, avec le bouton direct. */
export function TodoCard({ items, origin }: { items: TodoItem[]; origin: string }) {
  if (items.length === 0) return null;
  const shown = items.slice(0, 4);
  return (
    <section className="todo" aria-labelledby="todo-h">
      <h2 className="todo-h" id="todo-h">
        <ListChecks strokeWidth={1.9} aria-hidden />
        À faire maintenant
      </h2>
      {shown.map((t, i) => {
        if (t.kind === 'pay') {
          return (
            <div key={i} className={`todo-item${t.late ? ' late' : ''}`}>
              <div>
                <b>
                  Payer {fcfa(t.amount)} à {t.beneficiary}
                </b>
                <span className="sub">
                  {t.circle}, {t.late ? `en retard depuis le ${dateLong(t.dueOn)}` : `avant le ${dateLong(t.dueOn)}`}
                </span>
              </div>
              <A href={`/app/cercle/${t.circleId}?payer=${t.roundId}`} className="btn small">
                <Receipt strokeWidth={1.9} aria-hidden />
                J'ai payé
              </A>
            </div>
          );
        }
        if (t.kind === 'validate') {
          return (
            <div key={i} className="todo-item">
              <div>
                <b>
                  {t.count > 1 ? `${t.count} reçus à valider` : '1 reçu à valider'}
                </b>
                <span className="sub">{t.circle} : vérifie que l'argent est arrivé, puis valide.</span>
              </div>
              <A href={`/app/cercle/${t.circleId}#membres`} className="btn small">
                <CircleCheck strokeWidth={1.9} aria-hidden />
                Valider
              </A>
            </div>
          );
        }
        if (t.kind === 'draw') {
          return (
            <div key={i} className="todo-item">
              <div>
                <b>Lancer le tirage de l'ordre</b>
                <span className="sub">{t.circle} est complet.</span>
              </div>
              <A href={`/app/cercle/${t.circleId}/ordre`} className="btn small gold">
                <Dices strokeWidth={1.9} aria-hidden />
                Lancer le tirage
              </A>
            </div>
          );
        }
        return (
          <div key={i} className="todo-item">
            <div>
              <b>
                {t.missing > 1 ? `Inviter ${t.missing} personnes` : 'Inviter 1 personne'}
              </b>
              <span className="sub">
                {t.circle} : {t.size - t.missing} sur {t.size} ont rejoint.
              </span>
            </div>
            <a
              className="btn small wa"
              href={whatsappShareLink(inviteText(t, origin))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Share strokeWidth={1.9} aria-hidden />
              Inviter sur WhatsApp
            </a>
          </div>
        );
      })}
    </section>
  );
}
