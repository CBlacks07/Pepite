// Test de bout en bout de l'API et de l'admin, sur la vraie base Neon.
// Prérequis : le serveur tourne (npm run build puis npm run start).
// Usage : npm run test:e2e   (les données de test, prénoms « E2E-… », sont supprimées à la fin)
import { createHash } from 'node:crypto';

import { neon } from '@neondatabase/serverless';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const PREFIX = 'E2E-';
const TEST_DRAW = '2000-01-02'; // un dimanche passé, réservé aux tests
const sql = neon(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);

let passed = 0;
function ok(cond, label, extra) {
  if (!cond) {
    console.error(`  ÉCHEC  ${label}`, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400));
    throw new Error(label);
  }
  passed++;
  console.log(`  ok     ${label}`);
}

async function call(path, { method, body, cookie, contentType, headers: extra } = {}) {
  const headers = { ...extra };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = contentType ?? 'application/json';
  const res = await fetch(BASE + path, {
    method: method ?? (body !== undefined ? 'POST' : 'GET'),
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    redirect: 'manual',
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, text, location: res.headers.get('location'), setCookie: res.headers.getSetCookie?.() ?? [] };
}

async function cleanup() {
  const like = PREFIX + '%';
  await sql`delete from draws where draw_on between '2000-01-01' and '2000-01-31'`;
  await sql`delete from circles where created_by in (select id from users where display_name like ${like})`;
  await sql`delete from users where display_name like ${like}`;
}

const sessionOf = (r) => r.setCookie.find((c) => c.startsWith('pepite_session='))?.split(';')[0];

async function signUp(name) {
  const r = await call('/api/auth/signup', { body: { displayName: `${PREFIX}${name}` } });
  const cookie = sessionOf(r);
  ok(r.status === 201 && cookie && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(r.data?.recoveryCode ?? ''), `${name} s'inscrit avec son prénom (code de secours reçu)`, r.data);
  ok(r.setCookie.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c)), `${name} : cookie de session HttpOnly`);
  return { name, cookie, id: r.data.user.id, code: r.data.recoveryCode };
}

const plusDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

try {
  await cleanup();

  console.log('\nSanté et site public');
  const h = await call('/api/health');
  ok(h.status === 200 && h.data.ok, `API et base Neon joignables (schéma ${h.data?.schema})`);
  for (const p of ['/', '/connexion', '/reglement', '/conditions', '/confidentialite', '/manifest.webmanifest', '/sw.js']) {
    const r = await call(p);
    ok(r.status === 200, `page publique ${p} : 200`);
  }
  ok((await call('/app')).status === 307, "espace membre sans connexion : redirection vers /connexion");
  ok((await call('/api/home')).status === 401, 'API sans connexion : 401');

  console.log('\nInscription et code de secours');
  const afi = await signUp('Afi');
  const komlan = await signUp('Komlan');
  const abla = await signUp('Abla');
  const users = { [afi.id]: afi, [komlan.id]: komlan, [abla.id]: abla };
  ok((await call('/api/auth/signup', { body: { displayName: '   ' } })).status === 400, 'prénom vide refusé');

  const rec = await call('/api/auth/recover', { body: { code: abla.code.toLowerCase().replace('-', ' ') } });
  ok(rec.status === 200 && rec.data.user.id === abla.id && sessionOf(rec), 'reconnexion avec le code de secours (minuscules et espace acceptés)');
  ok((await call('/api/auth/recover', { body: { code: 'ZZZZ-ZZZZ' } })).status === 404, 'code de secours inconnu refusé');
  const regen = await call('/api/me/recovery', { cookie: abla.cookie, body: {} });
  ok(regen.status === 200 && regen.data.recoveryCode !== abla.code, 'nouveau code de secours généré');
  ok((await call('/api/auth/recover', { body: { code: abla.code } })).status === 404, "l'ancien code ne marche plus");
  abla.code = regen.data.recoveryCode;
  ok((await call('/api/circles', { body: 'name=x', contentType: 'text/plain', cookie: afi.cookie })).status === 415, 'envoi hors JSON refusé (protection CSRF)');

  console.log('\nCercle, invitations et tirage de l\'ordre');
  const created = await call('/api/circles', {
    cookie: afi.cookie,
    body: { name: 'Test e2e', amount: 25000, frequency: 'monthly', size: 3, newMembersLast: false, depositRequired: false },
  });
  ok(created.status === 201, `Afi crée un cercle (code ${created.data?.inviteCode})`);
  const circleId = created.data.id;
  const code = created.data.inviteCode;
  const oldLink = await call(`/rejoindre?code=${code.toLowerCase()}`);
  ok(oldLink.status === 307 && oldLink.location?.endsWith(`/rejoindre/${code}`), 'ancien lien ?code= : redirigé vers la page d\'invitation');
  const invitePage = await call(`/rejoindre/${code}`);
  ok(invitePage.status === 200 && invitePage.text.includes('Test e2e') && invitePage.text.includes('E2E-Afi'), "page d'invitation publique : cercle et organisatrice visibles sans compte");
  ok(/<meta property="og:image" content="https?:\/\/[^"]+\/rejoindre\/[A-Z0-9]{6}\/opengraph-image/.test(invitePage.text.replace(/&amp;/g, '&')), 'aperçu WhatsApp : image déclarée avec une adresse absolue');
  ok(invitePage.text.includes('og:title') && invitePage.text.includes("t&#x27;invite dans"), 'aperçu WhatsApp : titre « … t\'invite dans … »');
  const ogUrl = new URL(/<meta property="og:image" content="([^"]+)"/.exec(invitePage.text)?.[1] ?? '/x', BASE);
  const og = await fetch(`${BASE}${ogUrl.pathname}${ogUrl.search}`);
  ok(og.status === 200 && og.headers.get('content-type') === 'image/png' && (await og.arrayBuffer()).byteLength > 10000, "image d'aperçu générée (PNG)");
  ok((await call('/rejoindre/ZZZZZZ')).text.includes('ne marche pas'), 'code inconnu : message clair et nouvelle saisie');
  ok((await call(`/rejoindre/${code}`, { cookie: afi.cookie })).status === 307, 'déjà membre : directement vers le cercle');
  ok((await call(`/api/circles/${circleId}`, { cookie: komlan.cookie })).status === 404, "Komlan ne voit pas le cercle avant d'y entrer");
  ok((await call('/api/circles/join', { cookie: komlan.cookie, body: { code: created.data.inviteCode.toLowerCase() } })).data?.id === circleId, 'Komlan rejoint');
  ok((await call('/api/circles/join', { cookie: abla.cookie, body: { code: created.data.inviteCode } })).data?.id === circleId, 'Abla rejoint');
  let c = (await call(`/api/circles/${circleId}`, { cookie: afi.cookie })).data;
  ok(c.members.length === 3 && c.members.every((m) => m.isNew), 'cercle complet, tous nouveaux (tirage équitable)');
  const invitesOf = async (id) => (await sql`select count(*)::int as n from draw_tickets where user_id = ${id} and source = 'invite'`)[0].n;
  ok((await invitesOf(afi.id)) === 0, "rejoindre un cercle ne donne plus de ticket « invitation » (anti faux comptes)");
  ok((await call(`/api/circles/${circleId}/draw`, { cookie: abla.cookie, body: { startsOn: plusDays(7) } })).status === 403, "seule l'organisatrice lance le tirage");
  const drawn = await call(`/api/circles/${circleId}/draw`, { cookie: afi.cookie, body: { startsOn: plusDays(7) } });
  ok(drawn.status === 200, `ordre tiré (code ${drawn.data?.seed})`);
  c = (await call(`/api/circles/${circleId}`, { cookie: komlan.cookie })).data;
  const expected = Object.keys(users).sort((a, b) =>
    createHash('md5').update(c.circle.drawSeed + a).digest('hex').localeCompare(createHash('md5').update(c.circle.drawSeed + b).digest('hex')),
  );
  ok(JSON.stringify(c.rounds.map((r) => r.beneficiaryId)) === JSON.stringify(expected), "l'ordre se recalcule avec le code de vérification");

  const ben = users[c.current.beneficiaryId];
  const [payer, other] = Object.values(users).filter((u) => u.id !== ben.id);
  const roundId = c.current.roundId;
  const contribOf = async (memberId) =>
    (await sql`select k.id, k.status from contributions k where k.round_id = ${roundId} and k.member_id = ${memberId}`)[0];

  console.log('\nVersements et rappels');
  ok((await call(`/api/rounds/${roundId}/contribution`, { cookie: payer.cookie, body: { method: 'mobile_money', reference: 'MIXX-TEST-1' } })).status === 200, `${payer.name} déclare un versement Mixx`);
  ok((await call(`/api/rounds/${roundId}/validate`, { cookie: other.cookie, body: { memberId: payer.id } })).status === 403, `${other.name} ne peut pas valider à la place de ${ben.name}`);
  const val = await call(`/api/rounds/${roundId}/validate`, { cookie: ben.cookie, body: { memberId: payer.id } });
  ok(val.status === 200 && Number.isInteger(val.data.ticket), `${ben.name} valide : ticket N° ${val.data?.ticket} pour ${payer.name}`);
  let expectedInvites = payer.id !== afi.id ? 1 : 0;
  ok((await invitesOf(afi.id)) === expectedInvites, `ticket « invitation » pour l'organisatrice après le 1er versement validé de ${payer.name} : ${expectedInvites}`);
  const msg = `Petit rappel pour la cagnotte de ${ben.name}.`;
  ok((await call(`/api/rounds/${roundId}/remind`, { cookie: ben.cookie, body: { memberId: other.id, message: msg } })).status === 200, `rappel privé à ${other.name}`);
  const home = (await call('/api/home', { cookie: other.cookie })).data;
  ok(home.reminders.length === 1, `${other.name} voit le rappel dans sa cloche`);

  console.log('\nAdministration');
  ok((await call('/admin', { cookie: afi.cookie })).status === 404, 'membre simple : /admin introuvable (404)');
  ok((await call('/api/admin/draws', { cookie: afi.cookie, body: { drawOn: TEST_DRAW } })).status === 403, 'membre simple : API admin refusée (403)');
  await sql`update users set is_admin = true where id = ${afi.id}`;
  const adminPage = await call('/admin', { cookie: afi.cookie });
  ok(adminPage.status === 200 && adminPage.text.includes('Statistiques'), 'admin : page des statistiques');
  for (const p of ['/admin/membres', `/admin/membres/${abla.id}`, '/admin/cercles', `/admin/cercles/${circleId}`, '/admin/litiges', '/admin/tirage']) {
    ok((await call(p, { cookie: afi.cookie })).status === 200, `admin : ${p}`);
  }

  // Litige 1 : reçu refusé puis versement validé par le support.
  ok((await call(`/api/rounds/${roundId}/contribution`, { cookie: other.cookie, body: { method: 'mobile_money', reference: 'FAUX-RECU' } })).status === 200, `${other.name} déclare un reçu`);
  const k = await contribOf(other.id);
  ok((await call(`/api/admin/contributions/${k.id}/resolve`, { cookie: afi.cookie, body: { decision: 'due', note: '' } })).status === 400, 'litige : une note est obligatoire');
  ok((await call(`/api/admin/contributions/${k.id}/resolve`, { cookie: afi.cookie, body: { decision: 'due', note: 'Référence introuvable chez Mixx' } })).status === 200, "litige : reçu refusé par l'admin");
  ok((await contribOf(other.id)).status === 'due', 'le versement repasse en attente');
  const forced = await call(`/api/admin/contributions/${k.id}/resolve`, { cookie: afi.cookie, body: { decision: 'paid', note: 'Espèces confirmées par les deux' } });
  ok(forced.status === 200 && (await contribOf(other.id)).status === 'paid', "litige : versement validé par l'admin");
  expectedInvites += other.id !== afi.id ? 1 : 0;
  ok((await invitesOf(afi.id)) === expectedInvites, `validation par l'admin : ticket « invitation » aussi accordé (${expectedInvites} au total)`);
  const feed = (await call('/api/home', { cookie: ben.cookie })).data.feed;
  ok(feed.some((e) => e.kind === 'contribution_validated' && e.actor === null), 'le fil affiche une validation par le support');

  // Suspension.
  ok((await call(`/api/admin/users/${abla.id}/block`, { cookie: afi.cookie, body: { blocked: true, reason: 'Test de suspension' } })).status === 200, 'Abla suspendue');
  ok((await call('/api/me', { cookie: abla.cookie })).status === 401, 'sa session est fermée');
  ok((await call('/api/auth/recover', { body: { code: abla.code } })).status === 403, 'reconnexion refusée tant que le compte est suspendu');
  ok((await call(`/api/admin/users/${abla.id}/block`, { cookie: afi.cookie, body: { blocked: false } })).status === 200, 'Abla rétablie');
  const ablaBack = await call('/api/auth/recover', { body: { code: abla.code } });
  ok(ablaBack.status === 200, 'Abla peut se reconnecter');
  abla.cookie = sessionOf(ablaBack);

  // Participation gratuite.
  const free = await call(`/api/admin/users/${komlan.id}/ticket`, { cookie: afi.cookie, body: { note: 'Demande par message' } });
  ok(free.status === 200 && Number.isInteger(free.data.number), `ticket gratuit N° ${free.data?.number} pour Komlan`);
  const kt = (await call('/api/tickets', { cookie: komlan.cookie })).data;
  ok(kt.tickets.some((t) => t.source === 'free_entry'), 'il apparaît dans ses tickets');

  // Tirage du dimanche, sur une date de test passée.
  ok((await call('/api/admin/draws', { cookie: afi.cookie, body: { drawOn: '2000-01-03' } })).status === 400, 'un tirage hors dimanche est refusé');
  ok((await call('/api/admin/draws', { cookie: afi.cookie, body: { drawOn: TEST_DRAW, sponsorName: 'Partenaire test' } })).status === 200, 'tirage préparé avec un partenaire');
  ok((await call(`/api/admin/draws/${TEST_DRAW}/run`, { cookie: afi.cookie, body: {} })).status === 409, 'impossible de lancer un tirage sans lot');
  ok((await call(`/api/admin/draws/${TEST_DRAW}/prizes`, { cookie: afi.cookie, body: { label: 'Crédit téléphone', value: 2000, quantity: 2 } })).status === 201, 'lot ajouté : 2 x 2 000 F CFA');
  for (const [i, u] of Object.values(users).entries()) {
    await sql`insert into draw_tickets (user_id, draw_on, number, source) values (${u.id}, ${TEST_DRAW}, ${10001 + i}, 'on_time')`;
  }
  const run = await call(`/api/admin/draws/${TEST_DRAW}/run`, { cookie: afi.cookie, body: { note: 'Test automatique' } });
  ok(run.status === 200 && run.data.winners === 2, `tirage effectué : 2 gagnants sur 3 tickets (code ${run.data?.seed})`);
  const winners = await sql`select w.id, t.number from draw_winners w join draw_tickets t on t.id = w.ticket_id where w.draw_on = ${TEST_DRAW}`;
  const order = [10001, 10002, 10003].sort((a, b) =>
    createHash('md5').update(run.data.seed + a).digest('hex').localeCompare(createHash('md5').update(run.data.seed + b).digest('hex')),
  );
  ok(winners.map((w) => w.number).sort().join() === order.slice(0, 2).sort().join(), 'les gagnants se recalculent avec le code du tirage');
  ok((await call(`/api/admin/draws/${TEST_DRAW}/run`, { cookie: afi.cookie, body: {} })).status === 409, 'impossible de relancer le même tirage');
  ok((await call(`/api/admin/winners/${winners[0].id}/delivered`, { cookie: afi.cookie, body: {} })).status === 200, 'lot marqué comme remis');
  const actions = await sql`select count(*)::int as n from admin_actions where admin_id = ${afi.id}`;
  ok(actions[0].n >= 8, `${actions[0].n} actions inscrites au journal`);

  console.log('\nGestion des tirages : clore, reporter, modifier, reprendre');
  const PAST2 = '2000-01-09';
  const PAST3 = '2000-01-16';
  await call(`/api/admin/draws/${PAST2}/prizes`, { cookie: afi.cookie, body: { label: 'Bon d\'achat', value: 5000, quantity: 1 } });
  const [pz] = await sql`select id from draw_prizes where draw_on = ${PAST2}`;
  ok((await call(`/api/admin/prizes/${pz.id}`, { method: 'PATCH', cookie: komlan.cookie, body: { label: 'X', value: 1, quantity: 1 } })).status === 403, 'un membre ne peut pas modifier un lot');
  ok((await call(`/api/admin/prizes/${pz.id}`, { method: 'PATCH', cookie: afi.cookie, body: { label: 'Bon d\'achat marché', value: 7500, quantity: 2 } })).status === 200, 'lot modifié');
  ok((await sql`select value, quantity from draw_prizes where id = ${pz.id}`)[0].quantity === 2, 'nouvelle valeur et quantité enregistrées');
  await sql`insert into draw_tickets (user_id, draw_on, number, source) values (${abla.id}, ${PAST2}, 10050, 'on_time')`;
  const closeTickets = await call(`/api/admin/draws/${PAST2}/close`, { cookie: afi.cookie, body: { carry: false } });
  ok(closeTickets.status === 409 && closeTickets.data?.code === 'draw_has_tickets', 'tickets et lots en jeu : clore refusé, il faut lancer le tirage');
  await sql`delete from draw_tickets where draw_on = ${PAST2}`;
  ok((await call(`/api/admin/draws/${PAST2}/close`, { cookie: afi.cookie, body: { carry: false } })).status === 200, 'sans ticket : tirage clos sans gagnant');
  ok((await sql`select status from draws where draw_on = ${PAST2}`)[0].status === 'closed', 'statut « clos »');
  ok((await call(`/api/admin/draws/${PAST2}/close`, { cookie: afi.cookie, body: { carry: false } })).status === 409, 'impossible de clore deux fois');
  ok((await call(`/api/admin/prizes/${pz.id}`, { method: 'PATCH', cookie: afi.cookie, body: { label: 'Y', value: 1, quantity: 1 } })).status === 409, 'lot d\'un tirage clos : plus modifiable');
  const copied = await call(`/api/admin/draws/${PAST3}/copy`, { cookie: afi.cookie, body: {} });
  ok(copied.status === 200 && copied.data.copied === 1, 'lots repris du dimanche précédent');
  ok((await sql`select label from draw_prizes where draw_on = ${PAST3}`)[0]?.label === 'Bon d\'achat marché', 'même lot recopié');
  // Le report touche le vrai prochain dimanche : vérifié dans une transaction annulée.
  try {
    // Bloc DO : pas de paramètres possibles, l'identifiant (uuid de test) et la date sont écrits en clair.
    if (!/^[0-9a-f-]{36}$/.test(afi.id)) throw new Error('identifiant inattendu');
    await sql.query(`do $$
      declare moved date; n int;
      begin
        moved := admin_close_draw('${afi.id}'::uuid, '${PAST3}'::date, true);
        select count(*) into n from draw_prizes where draw_on = moved and label = 'Bon d''achat marché';
        raise exception 'e2e-carry:%:%', moved = next_draw_on(), n;
      end $$`);
  } catch (e) {
    ok(/e2e-carry:t:1/.test(e.message), `report des lots au prochain dimanche (vérifié puis annulé : ${e.message.split(':').slice(1).join(':')})`);
  }
  ok((await sql`select status from draws where draw_on = ${PAST3}`)[0].status === 'planned', 'rien n\'a changé après la vérification');
  const hist = await call('/api/history', { cookie: abla.cookie });
  ok(hist.status === 200 && Array.isArray(hist.data.paid) && Array.isArray(hist.data.wins), 'historique du membre lisible');
  ok((await call('/api/history')).status === 401, 'historique refusé sans connexion');

  console.log('\nRythmes « chaque jour » et « tous les N jours »');
  const rhythmCircle = async (body) => {
    const r = await call('/api/circles', { cookie: komlan.cookie, body: { name: 'Rythme', amount: 500, size: 3, newMembersLast: false, depositRequired: false, ...body } });
    if (r.status !== 201) return r;
    for (const u of [afi, abla]) await call('/api/circles/join', { cookie: u.cookie, body: { code: r.data.inviteCode } });
    await call(`/api/circles/${r.data.id}/draw`, { cookie: komlan.cookie, body: { startsOn: plusDays(1) } });
    return { status: 201, id: r.data.id, rounds: (await call(`/api/circles/${r.data.id}`, { cookie: komlan.cookie })).data.rounds };
  };
  const gaps = (rounds) => rounds.slice(1).map((r, i) => (Date.parse(r.dueOn) - Date.parse(rounds[i].dueOn)) / 864e5);
  const daily = await rhythmCircle({ frequency: 'daily' });
  ok(daily.status === 201 && daily.rounds.length === 3 && gaps(daily.rounds).every((g) => g === 1), 'cercle « chaque jour » : un tour par jour, 500 F CFA accepté');
  const every3 = await rhythmCircle({ frequency: 'days', periodDays: 3 });
  ok(every3.status === 201 && every3.rounds.length === 3 && gaps(every3.rounds).every((g) => g === 3), 'cercle « tous les 3 jours » : tours espacés de 3 jours');
  ok((await call('/api/circles', { cookie: komlan.cookie, body: { name: 'X', amount: 500, size: 3, frequency: 'days', newMembersLast: false, depositRequired: false } })).status === 400, 'tous les N jours sans nombre de jours : refusé');
  ok((await call('/api/circles', { cookie: komlan.cookie, body: { name: 'X', amount: 500, size: 3, frequency: 'days', periodDays: 1, newMembersLast: false, depositRequired: false } })).status === 400, 'tous les 1 jour : refusé (utiliser « chaque jour »)');

  console.log('\nNuméro WhatsApp facultatif');
  ok((await call('/api/me', { method: 'PATCH', cookie: komlan.cookie, body: { whatsapp: '123' } })).status === 400, 'numéro invalide refusé');
  ok((await call('/api/me', { method: 'PATCH', cookie: komlan.cookie, body: { whatsapp: '90 12 34 56' } })).status === 200, 'numéro togolais à 8 chiffres accepté');
  ok((await sql`select whatsapp from users where id = ${komlan.id}`)[0].whatsapp === '+22890123456', 'enregistré au format +228…');
  ok((await call('/api/profile', { cookie: komlan.cookie })).data.user.whatsapp === '+22890123456', 'visible dans son profil');
  const asOther = await call(`/api/circles/${circleId}`, { cookie: abla.cookie });
  ok(!JSON.stringify(asOther.data).includes('22890123456'), "invisible pour les autres membres du cercle");
  ok((await call(`/admin/membres/${komlan.id}`, { cookie: afi.cookie })).text.includes('90 12 34 56'), "visible par l'admin");
  ok((await call('/api/me', { method: 'PATCH', cookie: komlan.cookie, body: { whatsapp: '' } })).status === 200 && (await sql`select whatsapp from users where id = ${komlan.id}`)[0].whatsapp === null, 'numéro retiré');

  console.log("\nCode de secours oublié : nouveau code donné par l'admin");
  const resetPath = `/api/admin/users/${komlan.id}/recovery`;
  ok((await call(`/api/admin/users/${abla.id}/recovery`, { cookie: komlan.cookie, body: { note: "Vérifié par WhatsApp" } })).status === 403, "un membre ne peut pas changer le code d'un autre");
  ok((await call(resetPath, { cookie: afi.cookie, body: {} })).status === 400, "vérification d'identité obligatoire (note)");
  ok((await call(`/api/admin/users/${afi.id}/recovery`, { cookie: afi.cookie, body: { note: 'Vérifié par WhatsApp' } })).status === 400, "l'admin ne change pas son propre code ici (profil)");
  const reset = await call(resetPath, { cookie: afi.cookie, body: { note: 'Message reçu depuis son numéro WhatsApp' } });
  ok(reset.status === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(reset.data?.recoveryCode ?? ''), 'nouveau code créé et montré une fois');
  ok((await call('/api/auth/recover', { body: { code: komlan.code } })).status === 404, "l'ancien code de Komlan ne marche plus");
  const back = await call('/api/auth/recover', { body: { code: reset.data.recoveryCode } });
  ok(back.status === 200 && back.data.user.id === komlan.id, 'Komlan se reconnecte avec le nouveau code');
  ok(!!(await call('/api/home', { cookie: komlan.cookie })).data.recoveryResetAt, "Komlan voit l'alerte « code remplacé »");
  ok((await sql`select count(*)::int as n from admin_actions where action = 'reset_recovery' and target_id = ${komlan.id}`)[0].n === 1, 'opération notée dans le journal admin');
  ok((await call(`/admin/membres/${komlan.id}`, { cookie: afi.cookie })).text.includes('Nouveau code de secours donné'), "visible dans l'historique de la fiche membre");
  ok((await call('/api/me', { method: 'PATCH', cookie: komlan.cookie, body: { ackRecoveryReset: true } })).status === 200 && (await call('/api/home', { cookie: komlan.cookie })).data.recoveryResetAt === null, "« C'est bien moi » : alerte retirée");
  komlan.code = reset.data.recoveryCode;

  console.log('\nDeux membres du même prénom');
  const homo = await call('/api/circles', { cookie: komlan.cookie, body: { name: 'Homonymes', amount: 500, size: 3, frequency: 'weekly', newMembersLast: false, depositRequired: false } });
  const twin = await call('/api/auth/signup', { body: { displayName: `  ${PREFIX}KÔMLAN ` } });
  const twinCookie = sessionOf(twin);
  const twinJoin = await call('/api/circles/join', { cookie: twinCookie, body: { code: homo.data.inviteCode } });
  ok(twinJoin.status === 409 && twinJoin.data?.code === 'name_taken', "même prénom (majuscules, accent, espaces) : entrée refusée avec une demande de précision");
  ok((await call(`/rejoindre/${homo.data.inviteCode}`)).status === 200, "page d'invitation toujours visible");
  ok((await call('/api/me', { method: 'PATCH', cookie: twinCookie, body: { displayName: `${PREFIX}Komlan de Bè` } })).status === 200, 'précision ajoutée : « Komlan de Bè »');
  ok((await call('/api/circles/join', { cookie: twinCookie, body: { code: homo.data.inviteCode } })).status === 200, 'puis entrée acceptée');
  const back2 = await call('/api/me', { method: 'PATCH', cookie: twinCookie, body: { displayName: `${PREFIX}komlan` } });
  ok(back2.status === 409 && back2.data?.code === 'name_taken', 'impossible ensuite de reprendre le prénom de Komlan dans le profil');

  console.log('\nConnexion admin par email et mot de passe');
  const adminEmail = `e2e-${Date.now()}@pepite.test`;
  const adminPass = 'une phrase de test assez longue';
  ok((await call('/api/admin/credentials', { cookie: komlan.cookie, body: { email: adminEmail, password: adminPass } })).status === 403, "un membre ne peut pas se créer d'accès admin");
  ok((await call('/api/admin/credentials', { cookie: afi.cookie, body: { email: adminEmail, password: 'court' } })).status === 400, 'mot de passe trop court refusé');
  ok((await call('/api/admin/credentials', { cookie: afi.cookie, body: { email: adminEmail, password: adminPass } })).status === 200, "Afi (admin) choisit son email et son mot de passe");
  const hashRow = (await sql`select admin_password_hash as h from users where id = ${afi.id}`)[0].h;
  ok(hashRow.startsWith('scrypt$') && !hashRow.includes(adminPass), 'seule une empreinte scrypt est gardée');
  ok((await call('/api/auth/admin', { body: { email: adminEmail, password: 'mauvais mot de passe' } })).status === 401, 'mauvais mot de passe refusé');
  ok((await call('/api/auth/admin', { body: { email: 'inconnu@pepite.test', password: adminPass } })).status === 401, 'email inconnu refusé (même message)');
  const adminLogin = await call('/api/auth/admin', { body: { email: adminEmail.toUpperCase(), password: adminPass } });
  const adminCookie = sessionOf(adminLogin);
  ok(adminLogin.status === 200 && adminLogin.data.user.isAdmin, 'connexion admin réussie (email en majuscules accepté)');
  ok((await call('/admin', { cookie: adminCookie })).status === 200, "accès à l'administration avec cette session");
  ok((await call('/api/admin/credentials', { cookie: afi.cookie, body: { email: adminEmail, password: 'un autre mot de passe long' } })).status === 403, "changement sans l'ancien mot de passe refusé");
  ok((await call('/api/admin/credentials', { cookie: afi.cookie, body: { email: adminEmail, password: 'un autre mot de passe long', currentPassword: adminPass } })).status === 200, "changement avec l'ancien mot de passe accepté");
  ok((await call('/api/auth/admin', { body: { email: adminEmail, password: adminPass } })).status === 401, "l'ancien mot de passe ne marche plus");
  ok((await call('/admin')).location?.includes('/connexion/admin'), "sans session : renvoi vers la connexion admin");
  await sql`update users set admin_email = null, admin_password_hash = null where id = ${afi.id}`;

  console.log('\nLimite de cercles par organisateur');
  const running = (await sql`select count(*)::int as n from circles where created_by = ${komlan.id} and status in ('forming', 'active')`)[0].n;
  ok(running === 3, `Komlan organise ${running} cercles en cours`);
  const fourth = await call('/api/circles', { cookie: komlan.cookie, body: { name: 'Quatrième', amount: 500, size: 3, frequency: 'weekly', newMembersLast: false, depositRequired: false } });
  ok(fourth.status === 409 && fourth.data?.code === 'circle_limit', 'un 4e cercle en cours : refusé');
  ok((await call(`/api/circles/${homo.data.id}`, { method: 'DELETE', cookie: twinCookie })).status === 403, "un simple membre ne peut pas supprimer le cercle");
  const delStarted = await call(`/api/circles/${daily.id}`, { method: 'DELETE', cookie: komlan.cookie });
  ok(delStarted.status === 409, `un cercle démarré ne peut pas être supprimé (${delStarted.status} ${JSON.stringify(delStarted.data)})`);
  ok((await call(`/api/circles/${homo.data.id}`, { method: 'DELETE', cookie: komlan.cookie })).status === 200, "l'organisateur supprime un cercle pas encore démarré");
  ok((await sql`select count(*)::int as n from circles where id = ${homo.data.id}`)[0].n === 0, 'cercle et membres effacés');
  const again = await call('/api/circles', { cookie: komlan.cookie, body: { name: 'Quatrième', amount: 500, size: 3, frequency: 'weekly', newMembersLast: false, depositRequired: false } });
  ok(again.status === 201, 'place libérée : nouveau cercle accepté');
  const adminCircles = [];
  for (let i = 0; i < 4; i++) {
    adminCircles.push((await call('/api/circles', { cookie: afi.cookie, body: { name: `Admin ${i}`, amount: 500, size: 3, frequency: 'weekly', newMembersLast: false, depositRequired: false } })).status);
  }
  ok(adminCircles.every((s) => s === 201), 'un admin n\'est pas limité (5 cercles en cours)');

  console.log('\nNotifications sur le téléphone');
  const pushInfo = await call('/api/push', { cookie: komlan.cookie });
  ok(pushInfo.status === 200 && typeof pushInfo.data.enabled === 'boolean', `état des notifications lisible (serveur : ${pushInfo.data?.enabled ? 'activées' : 'sans clés'})`);
  ok((await call('/api/push')).status === 401, 'abonnement impossible sans connexion');
  const keys = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' };
  for (const bad of ['https://evil.example.com/push', 'http://fcm.googleapis.com/fcm/send/x', 'https://fcm.googleapis.com.evil.com/x', 'https://localhost:3000/api/admin']) {
    ok((await call('/api/push', { cookie: komlan.cookie, body: { endpoint: bad, keys } })).status === 400, `adresse refusée : ${bad}`);
  }
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${Date.now()}`;
  const subsOf = async (id) => (await sql`select count(*)::int as n from push_subscriptions where user_id = ${id}`)[0].n;
  ok((await call('/api/push', { cookie: komlan.cookie, body: { endpoint, keys } })).status === 201 && (await subsOf(komlan.id)) === 1, 'appareil abonné (service Google)');
  ok((await call('/api/push', { cookie: komlan.cookie, body: { endpoint, keys } })).status === 201 && (await subsOf(komlan.id)) === 1, 'même appareil : pas de doublon');
  await call('/api/push', { method: 'DELETE', cookie: afi.cookie, body: { endpoint } });
  ok((await subsOf(komlan.id)) === 1, "un autre compte ne peut pas désabonner l'appareil de Komlan");
  ok((await call('/api/push', { method: 'DELETE', cookie: komlan.cookie, body: { endpoint } })).status === 200 && (await subsOf(komlan.id)) === 0, 'appareil désabonné');
  ok((await call('/api/cron/daily')).status !== 200, 'rappels du matin : refusés sans le secret de Vercel');
  ok((await call('/api/cron/daily', { headers: { authorization: 'Bearer faux' } })).status !== 200, 'rappels du matin : refusés avec un faux secret');
  const claim = async () => (await sql`select claim_push(${komlan.id}, 'due-today', 'e2e') as c`)[0].c;
  ok((await claim()) === true && (await claim()) === false, 'une notification du matin ne part jamais deux fois le même jour');

  console.log("\nConnexion par empreinte (les cérémonies elles-mêmes sont testées dans un vrai navigateur)");
  {
    const origin = { origin: BASE };
    ok((await call('/api/auth/passkey/login/options', { body: {} })).status === 400, 'connexion refusée sans origine');
    ok((await call('/api/auth/passkey/login/options', { body: {}, headers: { origin: 'https://evil.example' } })).status === 400, 'connexion refusée depuis un autre site');
    const opts = await call('/api/auth/passkey/login/options', { body: {}, headers: origin });
    ok(opts.status === 200 && typeof opts.data?.challenge === 'string' && opts.setCookie.some((c) => c.startsWith('pepite_wa=')), 'défi de connexion préparé');
    ok((await call('/api/auth/passkey/login', { body: { response: { id: 'inconnue' } }, headers: origin })).status === 400, 'connexion refusée sans défi');
    ok((await call('/api/auth/passkey/register/options', { body: {}, headers: origin })).status === 401, 'ajout de clé impossible sans connexion');
    const reg = await call('/api/auth/passkey/register/options', { body: {}, cookie: komlan.cookie, headers: origin });
    ok(reg.status === 200 && reg.data?.authenticatorSelection?.residentKey === 'required', "ajout de clé préparé pour un membre connecté");
    const list = await call('/api/auth/passkey', { cookie: komlan.cookie });
    ok(list.status === 200 && Array.isArray(list.data?.passkeys), 'liste des clés dans le profil');
    ok((await call('/api/auth/passkey', { method: 'DELETE', body: { id: 'inconnue' }, cookie: komlan.cookie })).status === 404, "on ne retire pas une clé qui n'est pas à soi");
  }

  console.log('\nRécupération par le cercle');
  {
    const yao = await signUp('Yao');
    const edem = await signUp('Edem');
    const mine = await call('/api/circles', { cookie: yao.cookie, body: { name: 'E2E Récupération', amount: 5000, frequency: 'weekly', size: 3, newMembersLast: false, depositRequired: false } });
    await call('/api/circles/join', { cookie: edem.cookie, body: { code: mine.data.inviteCode } });
    ok((await call('/api/recovery/members', { body: { code: 'ZZZZZZ' } })).status === 404, 'code de cercle inconnu refusé');
    const found = await call('/api/recovery/members', { body: { code: `https://pepite0.vercel.app/rejoindre/${mine.data.inviteCode}` } });
    ok(found.status === 200 && found.data.members.length === 2, 'cercle retrouvé avec le lien entier collé');
    ok((await call('/api/recovery', { body: { code: mine.data.inviteCode, memberId: komlan.id } })).status === 403, "on ne peut pas viser quelqu'un qui n'est pas du cercle");
    const req = await call('/api/recovery', { body: { code: mine.data.inviteCode, memberId: edem.id } });
    ok(req.status === 201 && /^\d{4}$/.test(req.data?.checkCode ?? ''), 'demande envoyée, code de vérification à 4 chiffres');
    const token = req.data.token;
    ok((await call('/api/recovery/status', { body: { token: 'x' } })).status === 400, 'jeton mal formé refusé');
    const inbox = await call('/api/recovery/inbox', { cookie: yao.cookie });
    const item = inbox.data?.toDecide?.find((x) => x.checkCode === req.data.checkCode);
    ok(!!item, "l'organisateur voit la demande et le même code");
    ok((await call('/api/recovery/inbox', { cookie: edem.cookie })).data?.aboutMe?.length === 1, 'la personne visée voit la demande sur son appareil');
    ok((await call(`/api/recovery/${item.id}/decide`, { cookie: edem.cookie, body: { approve: true } })).status === 403, 'on ne confirme pas sa propre demande');
    ok((await call(`/api/recovery/${item.id}/decide`, { cookie: yao.cookie, body: { approve: true } })).status === 200, "l'organisateur confirme");
    ok((await call('/api/recovery/complete', { body: { token } })).status === 409, 'rien avant la fin des 24 h');
    await sql`update account_recoveries set available_at = now() - interval '1 minute' where token_hash is not null and user_id = ${edem.id}`;
    const done = await call('/api/recovery/complete', { body: { token } });
    ok(done.status === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(done.data?.recoveryCode ?? ''), 'compte récupéré, nouveau code de secours');
    ok((await call('/api/me', { cookie: edem.cookie })).status === 401, 'les anciennes sessions sont fermées');
    ok((await call('/api/auth/recover', { body: { code: edem.code } })).status === 404, "l'ancien code de secours ne marche plus");
    ok((await call('/api/recovery/complete', { body: { token } })).status === 409, 'la demande ne sert qu\'une fois');

    console.log('\nConnecter un autre appareil (QR code)');
    ok((await call('/api/link', { body: {} })).status === 401, 'QR code impossible sans être connecté');
    const link = await call('/api/link', { cookie: yao.cookie, body: {} });
    ok(link.status === 201 && /^[A-Za-z0-9]{40}$/.test(link.data?.token ?? ''), 'QR code créé');
    ok((await call('/api/link/peek', { body: { token: link.data.token } })).data?.name === `${PREFIX}Yao`, 'le nouvel appareil voit le prénom du compte');
    const claim = await call('/api/link/claim', { body: { token: link.data.token } });
    const linkedCookie = sessionOf(claim);
    ok(claim.status === 200 && (await call('/api/me', { cookie: linkedCookie })).data?.user?.id === yao.id, 'nouvel appareil connecté au bon compte');
    ok((await call('/api/link/claim', { body: { token: link.data.token } })).status === 410, 'un QR code ne sert qu\'une fois');
    ok((await call('/api/link/status', { cookie: yao.cookie, body: { token: link.data.token } })).data?.claimed === true, "l'appareil d'origine voit la connexion");
  }

  console.log("\nVérification d'identité et cercle réservé aux profils vérifiés");
  {
    // Fausse photo : en-tête JPEG et assez d'octets pour passer les contrôles de forme.
    const jpeg = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(8000, 7)]).toString('base64')}`;
    const host = await signUp('Dela');
    const guest = await signUp('Sena');
    const boss = await signUp('Admin');
    await sql`update users set is_admin = true where id = ${boss.id}`;
    const vcBody = { name: 'E2E Vérifiés', amount: 5000, frequency: 'weekly', size: 3, newMembersLast: false, depositRequired: false, verifiedOnly: true };
    const notYet = await call('/api/circles', { cookie: host.cookie, body: vcBody });
    ok(notYet.status === 403 && notYet.data?.code === 'organizer_not_verified' && /ta propre identité/.test(notYet.data?.error ?? ''), 'organisateur non vérifié : cercle réservé refusé, avec un message clair');
    const plain = await call('/api/circles', { cookie: host.cookie, body: { ...vcBody, name: 'E2E Ouvert', verifiedOnly: false } });
    const turnOn = await call(`/api/circles/${plain.data.id}/verified-only`, { cookie: host.cookie, body: { on: true } });
    ok(turnOn.status === 403 && turnOn.data?.code === 'organizer_not_verified', 'ni en activant l\'option plus tard');
    await call(`/api/circles/${plain.data.id}`, { method: 'DELETE', cookie: host.cookie });
    await sql`update users set id_verified_at = now(), id_document = 'passport' where id = ${host.id}`;
    const vc = await call('/api/circles', { cookie: host.cookie, body: vcBody });
    ok(vc.status === 201, 'cercle « profils vérifiés uniquement » créé');
    ok((await call('/api/circles/join', { cookie: guest.cookie, body: { code: vc.data.inviteCode } })).data?.code === 'verified_only', 'profil non vérifié refusé à l\'entrée');
    ok((await call('/api/identity', { cookie: guest.cookie, body: { document: 'id_card', portrait: jpeg, front: jpeg } })).status === 400, 'carte sans verso refusée');
    ok((await call('/api/identity', { cookie: guest.cookie, body: { document: 'id_card', portrait: 'data:image/png;base64,AAAA', front: jpeg, back: jpeg } })).status === 400, 'fichier non JPEG refusé');
    ok((await call('/api/identity', { cookie: guest.cookie, body: { document: 'id_card', portrait: jpeg, front: jpeg, back: jpeg } })).status === 201, 'portrait, recto et verso envoyés');
    const [stored] = await sql`select count(*)::int as n, bool_and(left(f.data, 4) <> '/9j/') as encrypted from identity_files f join identity_checks k on k.id = f.check_id where k.user_id = ${guest.id}`;
    ok(stored.n === 3 && stored.encrypted, 'photos gardées chiffrées');
    ok((await call('/api/identity', { cookie: guest.cookie })).data?.pending?.document === 'id_card', 'le membre voit sa vérification en cours');
    const [check] = await sql`select id from identity_checks where user_id = ${guest.id} and status = 'pending'`;
    ok((await call(`/api/admin/identity/${check.id}`, { cookie: host.cookie, body: { approve: true } })).status === 403, 'un membre ne peut pas valider une identité');
    ok((await call(`/api/admin/identity/${check.id}`, { cookie: boss.cookie, body: { approve: true } })).status === 200, "l'admin valide");
    const [after] = await sql`select id_verified_at is not null as verified, (select count(*)::int from identity_files f join identity_checks k on k.id = f.check_id where k.user_id = ${guest.id}) as files from users where id = ${guest.id}`;
    ok(after.verified && after.files === 0, 'profil vérifié, photos effacées');
    ok((await call('/api/circles/join', { cookie: guest.cookie, body: { code: vc.data.inviteCode } })).status === 200, 'le profil vérifié entre dans le cercle');
    const members = (await call(`/api/circles/${vc.data.id}`, { cookie: host.cookie })).data?.members ?? [];
    ok(members.find((m) => m.id === guest.id)?.verified === true && vc.data && members.find((m) => m.id === host.id)?.verified === true, 'la coche « vérifié » suit chaque membre');
    ok((await call(`/api/circles/${vc.data.id}/verified-only`, { cookie: guest.cookie, body: { on: false } })).status === 403, "seul l'organisateur change la règle");
    ok((await call(`/api/circles/${vc.data.id}/verified-only`, { cookie: host.cookie, body: { on: false } })).status === 200, "l'organisateur rouvre le cercle à tous");
    ok((await call('/api/identity', { cookie: boss.cookie, body: { document: 'passport', portrait: jpeg, front: jpeg } })).status === 201, 'passeport : pas de verso');
    const [bc] = await sql`select id from identity_checks where user_id = ${boss.id} and status = 'pending'`;
    ok((await call(`/api/admin/identity/${bc.id}`, { cookie: boss.cookie, body: { approve: false } })).status === 400, 'refus impossible sans motif');
    ok((await call(`/api/admin/identity/${bc.id}`, { cookie: boss.cookie, body: { approve: false, reason: 'Photo floue, reprends-la.' } })).status === 200, 'refus avec motif');
    ok((await call('/api/identity', { cookie: boss.cookie })).data?.lastRejection?.reason === 'Photo floue, reprends-la.', 'le membre voit le motif du refus');
  }

  console.log('\nDéconnexion');
  const out = await call('/api/auth/logout', { cookie: payer.cookie, body: {} });
  ok(out.status === 200 && out.setCookie.some((x) => /Max-Age=0/.test(x)), 'cookie effacé');
  ok((await call('/api/me', { cookie: payer.cookie })).status === 401, 'ancienne session refusée');

  console.log(`\n${passed} vérifications réussies.`);
} catch (err) {
  console.error(`\nTest interrompu après ${passed} vérifications : ${err.message}`);
  process.exitCode = 1;
} finally {
  await cleanup();
  console.log('Données de test supprimées.');
}
