-- 017 : connexion des admins par email + mot de passe, et admins exemptés de la limite de cercles.
-- Le mot de passe n'est jamais stocké : seulement son empreinte scrypt (sel aléatoire), calculée par l'appli.

alter table users
  add column admin_email text check (admin_email is null or (char_length(admin_email) <= 254 and admin_email = lower(admin_email))),
  add column admin_password_hash text check (admin_password_hash is null or char_length(admin_password_hash) <= 300),
  add column admin_password_at timestamptz;
create unique index users_admin_email_key on users (admin_email) where admin_email is not null;

-- Définit (ou change) l'email et le mot de passe de connexion d'un admin.
create function set_admin_credentials(p_admin uuid, p_email text, p_hash text) returns void
language plpgsql as $$
begin
  perform admin_check(p_admin);
  if exists (select 1 from users where admin_email = lower(btrim(p_email)) and id <> p_admin) then
    raise exception 'pepite:admin_email_taken';
  end if;
  update users
  set admin_email = lower(btrim(p_email)), admin_password_hash = p_hash, admin_password_at = now()
  where id = p_admin;
  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, 'set_admin_password', 'user', p_admin::text, null);
end $$;

-- Limite de 3 cercles en cours par organisateur (016), sauf pour les admins.
create or replace function create_circle(
  p_user uuid, p_name text, p_amount integer, p_frequency text, p_period_days integer,
  p_size integer, p_new_last boolean, p_deposit boolean, p_code text
) returns uuid language plpgsql as $$
declare
  cid uuid;
begin
  perform pg_advisory_xact_lock(hashtext('create_circle:' || p_user::text));
  if not coalesce((select is_admin from users where id = p_user), false)
     and (select count(*) from circles where created_by = p_user and status in ('forming', 'active')) >= 3 then
    raise exception 'pepite:circle_limit';
  end if;

  insert into circles (name, amount, frequency, period_days, size, new_members_last, deposit_required, invite_code, created_by)
  values (btrim(p_name), p_amount, p_frequency, case when p_frequency = 'days' then p_period_days end,
          p_size, p_new_last, p_deposit, p_code, p_user)
  returning id into cid;
  insert into circle_members (circle_id, user_id, role, is_new)
  values (
    cid, p_user, 'organizer',
    not exists (
      select 1 from contributions where member_id = p_user and status = 'paid' and method is not null
    )
  );
  return cid;
end $$;
