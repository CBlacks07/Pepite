-- Deux façons de retrouver son compte sans l'équipe Pépite :
--  1. Récupération par le cercle : l'organisateur (ou un autre membre si c'est l'organisateur
--     qui a tout perdu) confirme que c'est bien la personne, puis 24 h d'attente pendant
--     lesquelles les anciens appareils peuvent annuler.
--  2. Lien d'appareil : un appareil connecté affiche un QR code, valable 2 minutes et une fois.

create table account_recoveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  circle_id uuid not null references circles (id) on delete cascade,
  token_hash text not null unique,          -- jeton gardé par le nouveau téléphone
  check_code text not null check (check_code ~ '^[0-9]{4}$'), -- lu à voix haute à celui qui confirme
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'refused', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references users (id) on delete set null,
  available_at timestamptz,                 -- fin du délai de sécurité
  completed_at timestamptz,
  expires_at timestamptz not null default now() + interval '48 hours'
);
create index account_recoveries_user_idx on account_recoveries (user_id, status);
create index account_recoveries_circle_idx on account_recoveries (circle_id, status);

/** Qui peut confirmer : l'organisateur, ou n'importe quel autre membre si la demande vient de l'organisateur. */
create function can_decide_recovery(p_recovery uuid, p_user uuid) returns boolean
language sql stable as $$
  select exists (
    select 1
    from account_recoveries a
    join circle_members me on me.circle_id = a.circle_id and me.user_id = p_user
    join circle_members target on target.circle_id = a.circle_id and target.user_id = a.user_id
    join users u on u.id = p_user and u.blocked_at is null
    where a.id = p_recovery and p_user <> a.user_id
      and (me.role = 'organizer' or target.role = 'organizer')
  );
$$;

create function request_recovery(p_code text, p_user uuid, p_token_hash text, p_check text) returns uuid
language plpgsql as $$
declare
  c circles;
  rid uuid;
begin
  select * into c from circles where invite_code = upper(btrim(p_code));
  if not found then
    raise exception 'pepite:invalid_code';
  end if;
  if not exists (select 1 from circle_members where circle_id = c.id and user_id = p_user) then
    raise exception 'pepite:not_member';
  end if;
  if exists (select 1 from users where id = p_user and blocked_at is not null) then
    raise exception 'pepite:blocked';
  end if;
  if (select count(*) from circle_members where circle_id = c.id) < 2 then
    raise exception 'pepite:recovery_alone';
  end if;
  if (select count(*) from account_recoveries
      where user_id = p_user and status in ('pending', 'approved') and expires_at > now()) >= 3 then
    raise exception 'pepite:recovery_too_many';
  end if;
  insert into account_recoveries (user_id, circle_id, token_hash, check_code)
  values (p_user, c.id, p_token_hash, p_check)
  returning id into rid;
  return rid;
end;
$$;

create function decide_recovery(p_recovery uuid, p_user uuid, p_approve boolean) returns void
language plpgsql as $$
declare
  a account_recoveries;
begin
  select * into a from account_recoveries where id = p_recovery for update;
  if not found or a.status <> 'pending' or a.expires_at <= now() then
    raise exception 'pepite:recovery_closed';
  end if;
  if not can_decide_recovery(p_recovery, p_user) then
    raise exception 'pepite:not_recovery_judge';
  end if;
  update account_recoveries
  set status = case when p_approve then 'approved' else 'refused' end,
      decided_at = now(),
      decided_by = p_user,
      available_at = case when p_approve then now() + interval '24 hours' end,
      expires_at = case when p_approve then now() + interval '7 days' else expires_at end
  where id = p_recovery;
end;
$$;

/** « Ce n'est pas moi » : la personne, encore connectée ailleurs, annule toutes ses demandes. */
create function cancel_recoveries(p_user uuid) returns integer
language sql as $$
  with c as (
    update account_recoveries set status = 'cancelled', decided_at = now()
    where user_id = p_user and status in ('pending', 'approved')
    returning 1
  )
  select count(*)::int from c;
$$;

/**
 * Fin de la récupération : nouveau code de secours, toutes les anciennes connexions et
 * clés d'accès sont fermées (le téléphone perdu ne peut plus rien faire).
 */
create function complete_recovery(p_token_hash text, p_recovery_hash text) returns uuid
language plpgsql as $$
declare
  a account_recoveries;
begin
  select * into a from account_recoveries where token_hash = p_token_hash for update;
  if not found or a.status <> 'approved' or a.expires_at <= now() then
    raise exception 'pepite:recovery_closed';
  end if;
  if a.available_at > now() then
    raise exception 'pepite:recovery_not_ready';
  end if;
  if exists (select 1 from users where id = a.user_id and blocked_at is not null) then
    raise exception 'pepite:blocked';
  end if;
  update users set recovery_hash = p_recovery_hash, recovery_reset_at = null where id = a.user_id;
  delete from sessions where user_id = a.user_id;
  delete from passkeys where user_id = a.user_id;
  update account_recoveries set status = 'completed', completed_at = now() where id = a.id;
  -- Les autres demandes en cours pour ce compte n'ont plus lieu d'être.
  update account_recoveries set status = 'cancelled', decided_at = now()
  where user_id = a.user_id and id <> a.id and status in ('pending', 'approved');
  return a.user_id;
end;
$$;

create table device_links (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 minutes',
  claimed_at timestamptz,
  claimed_label text
);
create index device_links_user_idx on device_links (user_id);

/** Nouveau QR code : les anciens non utilisés de la personne sont effacés. */
create function new_device_link(p_user uuid, p_token_hash text) returns timestamptz
language plpgsql as $$
declare
  exp timestamptz;
begin
  delete from device_links where user_id = p_user and claimed_at is null;
  insert into device_links (token_hash, user_id) values (p_token_hash, p_user) returning expires_at into exp;
  return exp;
end;
$$;

create function claim_device_link(p_token_hash text, p_label text) returns uuid
language plpgsql as $$
declare
  l device_links;
begin
  select * into l from device_links where token_hash = p_token_hash for update;
  if not found or l.claimed_at is not null or l.expires_at <= now() then
    raise exception 'pepite:link_expired';
  end if;
  if exists (select 1 from users where id = l.user_id and blocked_at is not null) then
    raise exception 'pepite:blocked';
  end if;
  update device_links set claimed_at = now(), claimed_label = left(p_label, 60) where token_hash = p_token_hash;
  return l.user_id;
end;
$$;

-- Ménage du matin : défis, liens et demandes terminées depuis longtemps.
create or replace function purge_rate_limits() returns void
language sql as $$
  delete from rate_limits where window_start < now() - interval '2 days';
  delete from webauthn_challenges where expires_at < now();
  delete from device_links where expires_at < now() - interval '1 day';
$$;
