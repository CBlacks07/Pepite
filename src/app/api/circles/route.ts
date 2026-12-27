import { CODE_ALPHABET, randomString, requireMember } from '@/server/auth';
import { db } from '@/server/db';
import { HttpError, json, readJson, route, v } from '@/server/http';
import { CIRCLE } from '@/lib/rules';

// Créer un cercle. L'organisateur en devient le premier membre.
export const POST = route(async (request) => {
  const user = await requireMember(request);
  const body = await readJson(request);
  const name = v.text(body.name, 'Nom du cercle', { max: CIRCLE.nameMax });
  const amount = v.int(body.amount, 'Montant', CIRCLE.amountMin, CIRCLE.amountMax);
  const frequency = v.oneOf(body.frequency, 'Rythme', ['daily', 'weekly', 'monthly', 'days'] as const);
  const periodDays =
    frequency === 'days' ? v.int(body.periodDays, 'Nombre de jours', CIRCLE.periodDaysMin, CIRCLE.periodDaysMax) : null;
  const size = v.int(body.size, 'Nombre de membres', CIRCLE.sizeMin, CIRCLE.sizeMax);
  const newLast = v.bool(body.newMembersLast, 'Nouveaux en dernier');
  const deposit = v.bool(body.depositRequired, 'Caution');
  const verifiedOnly = body.verifiedOnly === undefined ? false : v.bool(body.verifiedOnly, 'Profils vérifiés uniquement');

  // Cercle réservé aux profils vérifiés : l'organisateur doit l'être aussi (vérifié avant de créer quoi que ce soit).
  if (verifiedOnly) {
    const [me] = await db()`select id_verified_at from users where id = ${user.id}`;
    if (!me?.id_verified_at) {
      throw new HttpError(
        403,
        'organizer_not_verified',
        "Pour réserver ton cercle aux profils vérifiés, ta propre identité doit d'abord être vérifiée. Envoie ton portrait et ta pièce depuis ton profil, puis active l'option une fois validée.",
      );
    }
  }

  // Le code est tiré côté serveur ; en cas de collision (rarissime), on retire.
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = randomString(6, CODE_ALPHABET);
    try {
      const [row] = await db()`
        select create_circle(${user.id}, ${name}, ${amount}, ${frequency}, ${periodDays}::integer, ${size}, ${newLast}, ${deposit}, ${code}) as id
      `;
      if (verifiedOnly) await db()`select set_circle_verified_only(${user.id}, ${row.id}, true)`;
      return json({ id: row.id, inviteCode: code }, 201);
    } catch (err) {
      if ((err as { code?: string }).code !== '23505') throw err;
    }
  }
  throw new Error("Impossible de générer un code d'invitation.");
});
