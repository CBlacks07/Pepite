-- Connexion par empreinte ou visage (clés d'accès WebAuthn). Le téléphone garde la clé
-- privée et ne la donne jamais ; Pépite ne garde que la clé publique, qui ne permet pas
-- de se connecter à elle seule. Le code de secours reste le dernier recours.

create table passkeys (
  id text primary key,                       -- identifiant de la clé, en base64url
  user_id uuid not null references users (id) on delete cascade,
  public_key text not null,                  -- clé publique, en base64url
  counter bigint not null default 0,
  transports text[] not null default '{}',
  backed_up boolean not null default false,  -- sauvegardée dans le compte Google ou iCloud
  label text not null check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user_idx on passkeys (user_id);

-- Défis à usage unique, valables 5 minutes.
create table webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge text not null,
  user_id uuid references users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '5 minutes'
);

create function new_webauthn_challenge(p_challenge text, p_user uuid) returns uuid
language sql as $$
  insert into webauthn_challenges (challenge, user_id) values (p_challenge, p_user) returning id;
$$;

-- Lit et supprime le défi : il ne peut servir qu'une fois.
create function take_webauthn_challenge(p_id uuid) returns table (challenge text, user_id uuid)
language sql as $$
  delete from webauthn_challenges w where w.id = p_id and w.expires_at > now()
  returning w.challenge, w.user_id;
$$;

create function save_passkey(
  p_user uuid, p_id text, p_key text, p_counter bigint, p_transports text[], p_backed_up boolean, p_label text
) returns void
language plpgsql as $$
begin
  if (select count(*) from passkeys where user_id = p_user) >= 10 then
    raise exception 'pepite:too_many_passkeys';
  end if;
  if exists (select 1 from passkeys where id = p_id and user_id <> p_user) then
    raise exception 'pepite:passkey_taken';
  end if;
  insert into passkeys (id, user_id, public_key, counter, transports, backed_up, label)
  values (p_id, p_user, p_key, p_counter, coalesce(p_transports, '{}'), p_backed_up, left(btrim(p_label), 60))
  on conflict (id) do nothing;
end;
$$;

create function use_passkey(p_id text, p_counter bigint) returns void
language sql as $$
  update passkeys set counter = greatest(counter, p_counter), last_used_at = now() where id = p_id;
$$;

create function delete_passkey(p_user uuid, p_id text) returns boolean
language sql as $$
  with d as (delete from passkeys where user_id = p_user and id = p_id returning 1)
  select exists (select 1 from d);
$$;

-- Le ménage du matin efface aussi les défis expirés.
create or replace function purge_rate_limits() returns void
language sql as $$
  delete from rate_limits where window_start < now() - interval '2 days';
  delete from webauthn_challenges where expires_at < now();
$$;
