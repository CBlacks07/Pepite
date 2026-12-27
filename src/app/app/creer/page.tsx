'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { BadgeCheck, CalendarDays, CirclePlus, Clock, HandCoins, Repeat, Shield, Timer, UserPlus } from '@/components/icons';
import { OrganizerMustVerify, useIdentity } from '@/components/Identity';
import { NumberField } from '@/components/NumberField';
import { useToast } from '@/components/Toast';
import { FormError, Spinner, SwitchRow } from '@/components/ui';
import { duration, fcfa, per } from '@/lib/format';
import { useCreateCircle } from '@/lib/queries';
import type { Frequency } from '@/lib/types';
import { CIRCLE } from '@/lib/rules';

// Pas du montant avec − et + : 100 jusqu'à 1 000, 500 jusqu'à 10 000, 5 000 jusqu'à 100 000, puis 25 000.
function amountStep(v: number, dir: 1 | -1): number {
  if (dir > 0) return v < 1_000 ? v + 100 : v < 10_000 ? v + 500 : v < 100_000 ? v + 5_000 : v + 25_000;
  return v <= 1_000 ? v - 100 : v <= 10_000 ? v - 500 : v <= 100_000 ? v - 5_000 : v - 25_000;
}

const RHYTHMS: { id: Frequency; label: string; Icon: typeof Clock }[] = [
  { id: 'daily', label: 'Chaque jour', Icon: Clock },
  { id: 'weekly', label: 'Chaque semaine', Icon: Repeat },
  { id: 'monthly', label: 'Chaque mois', Icon: CalendarDays },
  { id: 'days', label: 'Tous les N jours', Icon: Timer },
];

export default function Creer() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number>(CIRCLE.amountDefault);
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [periodDays, setPeriodDays] = useState<number>(CIRCLE.periodDaysDefault);
  const [size, setSize] = useState<number>(CIRCLE.sizeDefault);
  const [newLast, setNewLast] = useState(true);
  const [deposit, setDeposit] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [verifyBlocked, setVerifyBlocked] = useState(false);
  const identity = useIdentity();
  const create = useCreateCircle();
  const toast = useToast();

  const days = frequency === 'days' ? periodDays : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { name: name.trim(), amount, frequency, periodDays: days, size, newMembersLast: newLast, depositRequired: deposit, verifiedOnly },
      {
        onSuccess: (r) => {
          toast('Cercle créé. Partage le code avec les membres.');
          router.push(`/app/cercle/${r.id}`);
        },
      },
    );
  };

  return (
    <form className="view" onSubmit={submit}>
      <div className="page-head">
        <div>
          <h1 className="h-app">Nouveau cercle</h1>
          <p className="sub m-t4">
            Tu inviteras ensuite les membres avec un code. L'ordre des tours est tiré quand tout le monde est là.
          </p>
        </div>
      </div>

      <div className="grid-2">
        <div className="col">
          <div className="field">
            <label className="fl mt-0" htmlFor="f-name">
              Nom du cercle
            </label>
            <input
              id="f-name"
              className="input"
              maxLength={CIRCLE.nameMax}
              autoComplete="off"
              placeholder="Les voisins de Bè"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid-2 even gap-16">
            <div className="field">
              <label className="fl mt-0" htmlFor="f-amount">
                Montant par personne
              </label>
              <NumberField
                id="f-amount"
                label="Montant par personne"
                value={amount}
                min={CIRCLE.amountMin}
                max={CIRCLE.amountMax}
                step={amountStep}
                suffix="F CFA"
                onChange={setAmount}
              />
            </div>
            <div className="field">
              <label className="fl mt-0" htmlFor="f-size">
                Nombre de membres
              </label>
              <NumberField
                id="f-size"
                label="Nombre de membres"
                value={size}
                min={CIRCLE.sizeMin}
                max={CIRCLE.sizeMax}
                onChange={setSize}
              />
            </div>
          </div>

          <div className="field">
            <span className="fl mt-0">Rythme des versements</span>
            <div className="seg four" role="group" aria-label="Rythme des versements">
              {RHYTHMS.map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={frequency === id} onClick={() => setFrequency(id)}>
                  <Icon strokeWidth={1.9} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
            {frequency === 'days' && (
              <div className="period-row">
                <label className="fl" htmlFor="f-days">
                  Un versement tous les
                </label>
                <NumberField
                  id="f-days"
                  label="Nombre de jours entre deux versements"
                  value={periodDays}
                  min={CIRCLE.periodDaysMin}
                  max={CIRCLE.periodDaysMax}
                  suffix="jours"
                  onChange={setPeriodDays}
                />
              </div>
            )}
          </div>

          <div className="field">
            <span className="fl mt-0">Règles</span>
            <SwitchRow
              id="f-last"
              icon={<UserPlus strokeWidth={1.9} aria-hidden />}
              title="Nouveaux en dernier"
              text="Un membre sans historique reçoit la cagnotte en fin d'ordre."
              checked={newLast}
              onChange={setNewLast}
            />
            <SwitchRow
              id="f-dep"
              icon={<Shield strokeWidth={1.9} aria-hidden />}
              title="Caution d'un versement"
              text="Rendue à chacun à la fin du cercle. À gérer entre vous pour l'instant."
              checked={deposit}
              onChange={setDeposit}
            />
            <SwitchRow
              id="f-verified"
              icon={<BadgeCheck strokeWidth={1.9} aria-hidden />}
              title="Profils vérifiés uniquement"
              text="Seuls les invités qui ont vérifié leur identité (portrait et pièce) pourront entrer."
              checked={verifiedOnly}
              onChange={(v) => {
                if (v && !identity.data?.verifiedAt) {
                  setVerifyBlocked(true);
                  return;
                }
                setVerifyBlocked(false);
                setVerifiedOnly(v);
              }}
            />
            {verifyBlocked && <OrganizerMustVerify then="/app/creer" />}
          </div>
        </div>

        <div className="col sticky">
          <div className="summary mt-0">
            <div className="t">
              <HandCoins strokeWidth={1.9} aria-hidden />
              {fcfa(amount)} {per(frequency, days)}, {size} membres
            </div>
            <div>
              Chacun verse {fcfa(amount)} {per(frequency, days)} pendant {size} tours ({duration(frequency, days, size)}), et
              reçoit <b className="num">{fcfa(amount * size)}</b> une fois. Personne ne perd ce qu'il a versé.
            </div>
            {deposit && <div className="sub">Caution de {fcfa(amount)} par membre, rendue à la fin.</div>}
            {verifiedOnly && <div className="sub">Réservé aux profils vérifiés.</div>}
            {newLast && <div className="sub">Les nouveaux sans historique reçoivent en fin d'ordre.</div>}
          </div>
          <FormError error={create.error} />
          <button className="btn" disabled={create.isPending || !name.trim()}>
            {create.isPending ? <Spinner /> : <CirclePlus strokeWidth={1.9} aria-hidden />}
            <span>Créer le cercle</span>
          </button>
          {!name.trim() && <p className="sub m-0">Donne un nom au cercle pour pouvoir le créer.</p>}
        </div>
      </div>
    </form>
  );
}
