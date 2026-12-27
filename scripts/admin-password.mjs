// Définit l'email et le mot de passe de connexion d'un compte admin, depuis ce terminal.
// Usage : npm run admin:password
// Le mot de passe est tapé sans être affiché, puis seule son empreinte scrypt est enregistrée
// (même format que src/server/password.ts).
import { neon } from "@neondatabase/serverless";
import { randomBytes, scrypt } from "node:crypto";
import readline from "node:readline";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant (lance avec npm run admin:password).");
  process.exit(1);
}
const sql = neon(url);

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(question, (a) => (rl.close(), resolve(a.trim()))),
  );
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        } else if (ch === "\u0003") {
          process.stdout.write("\n");
          process.exit(1);
        } else if (ch === "\u007f" || ch === "\b") {
          value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };
    stdin.on("data", onData);
  });
}

const admins = await sql`
  select id, display_name, admin_email, created_at,
         (select max(created_at) from sessions s where s.user_id = users.id) as last_session
  from users where is_admin and blocked_at is null order by created_at
`;
if (!admins.length) {
  console.error(
    "Aucun compte admin. Donne d'abord les droits avec npm run admin:grant.",
  );
  process.exit(1);
}
console.log("Comptes admin :");
admins.forEach((a, i) => {
  const last = a.last_session
    ? `, dernière connexion ${a.last_session.toISOString().slice(0, 10)}`
    : "";
  console.log(
    `  ${i + 1}. ${a.display_name} (inscrit le ${a.created_at.toISOString().slice(0, 10)}${last})${a.admin_email ? ` [${a.admin_email}]` : ""}`,
  );
});
const pick =
  admins.length === 1
    ? 1
    : Number(await ask(`Quel compte (1 à ${admins.length}) ? `));
const admin = admins[pick - 1];
if (!admin) {
  console.error("Choix invalide.");
  process.exit(1);
}

const email = (await ask("Email de connexion : ")).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
  console.error("Adresse email invalide.");
  process.exit(1);
}
const password = await askHidden(
  "Mot de passe (10 caractères minimum, rien ne s'affiche) : ",
);
if (password.length < 10 || password.length > 200) {
  console.error("Le mot de passe doit faire au moins 10 caractères.");
  process.exit(1);
}
if ((await askHidden("Retape le mot de passe : ")) !== password) {
  console.error("Les deux mots de passe ne sont pas identiques.");
  process.exit(1);
}

const salt = randomBytes(16);
const key = await new Promise((res, rej) =>
  scrypt(
    password.normalize("NFKC"),
    salt,
    64,
    { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    (e, k) => (e ? rej(e) : res(k)),
  ),
);
const hash = `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
await sql`select set_admin_credentials(${admin.id}, ${email}, ${hash})`;
// Les échecs de connexion admin déjà comptés ne bloquent plus.
await sql`delete from rate_limits where bucket = 'adminLoginFailures'`;
console.log(
  `C'est enregistré pour ${admin.display_name}. Connecte-toi sur /connexion/admin avec ${email}.`,
);
