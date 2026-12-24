// Saisie d'un code d'invitation. Simple formulaire HTML : marche même avant le chargement du JavaScript.
import { UserPlus } from '@/components/icons';
import { CIRCLE } from '@/lib/rules';

export function CodeForm({ initial = '' }: { initial?: string }) {
  return (
    <form className="card code-form" action="/rejoindre" method="get">
      <label className="fl mt-0" htmlFor="invite-code">
        Code d'invitation
      </label>
      <input
        id="invite-code"
        name="code"
        className="input big narrow"
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={CIRCLE.inviteCodeLength + 1}
        placeholder="VX8K2M"
        defaultValue={initial}
        required
      />
      <div>
        <button className="btn mt-16">
          <UserPlus strokeWidth={1.9} aria-hidden />
          Voir l'invitation
        </button>
      </div>
    </form>
  );
}
