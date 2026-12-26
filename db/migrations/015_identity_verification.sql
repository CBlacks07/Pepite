-- Vérification d'identité, facultative pour chacun : un portrait et la pièce d'identité
-- (carte d'identité ou permis recto verso, ou passeport). L'équipe Pépite compare et décide.
-- Les photos sont chiffrées par l'appli avant d'arriver ici, et effacées dès la décision :
-- il ne reste que « vérifié », le type de pièce, la date et qui a vérifié.
-- Un organisateur peut réserver son cercle aux profils vérifiés.

alter table users
  add column id_verified_at timestamptz,
  add column id_document text check (id_document in ('id_card', 'license', 'passport')),
  add column id_verified_by uuid references users (id) on delete set null;

alter table circles add column verified_only boolean not null default false;

create table identity_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  document text not null check (document in ('id_card', 'license', 'passport')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references users (id) on delete set null
);
-- Une seule demande en attente par personne.
create unique index identity_checks_one_pending on identity_checks (user_id) where status = 'pending';
create index identity_checks_status_idx on identity_checks (status, created_at);

-- Photos chiffrées (AES-256-GCM côté appli), effacées à la décision.
create table identity_files (
  check_id uuid not null references identity_checks (id) on delete cascade,
  kind text not null check (kind in ('portrait', 'front', 'back')),
  iv text not null,
  data text not null,
  primary key (check_id, kind)
);

create function submit_identity(
  p_user uuid, p_document text,
  p_portrait_iv text, p_portrait text,
  p_front_iv text, p_front text,
  p_back_iv text, p_back text
) returns uuid
language plpgsql as $$
declare
  cid uuid;
begin
  if exists (select 1 from users where id = p_user and id_verified_at is not null) then
    raise exception 'pepite:already_verified';
  end if;
  if exists (select 1 from identity_checks where user_id = p_user and status = 'pending') then
    raise exception 'pepite:identity_pending';
  end if;
  if (p_document = 'passport') <> (p_back is null) then
    raise exception 'pepite:bad_request';
  end if;
  insert into identity_checks (user_id, document) values (p_user, p_document) returning id into cid;
  insert into identity_files (check_id, kind, iv, data) values
    (cid, 'portrait', p_portrait_iv, p_portrait),
    (cid, 'front', p_front_iv, p_front);
  if p_back is not null then
    insert into identity_files (check_id, kind, iv, data) values (cid, 'back', p_back_iv, p_back);
  end if;
  return cid;
end $$;

create function admin_decide_identity(p_admin uuid, p_check uuid, p_approve boolean, p_reason text)
returns uuid
language plpgsql as $$
declare
  k identity_checks;
begin
  perform admin_check(p_admin);
  select * into k from identity_checks where id = p_check for update;
  if not found or k.status <> 'pending' then
    raise exception 'pepite:identity_closed';
  end if;
  if not p_approve and coalesce(btrim(p_reason), '') = '' then
    raise exception 'pepite:note_required';
  end if;
  update identity_checks
  set status = case when p_approve then 'approved' else 'rejected' end,
      reason = nullif(btrim(p_reason), ''),
      decided_at = now(),
      decided_by = p_admin
  where id = p_check;
  if p_approve then
    update users set id_verified_at = now(), id_document = k.document, id_verified_by = p_admin where id = k.user_id;
  end if;
  -- Les photos ne servent plus : on les efface tout de suite.
  delete from identity_files where check_id = p_check;
  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, case when p_approve then 'identity_approve' else 'identity_reject' end, 'user', k.user_id::text, p_reason);
  return k.user_id;
end $$;

-- L'organisateur réserve (ou rouvre) son cercle tant qu'il se forme.
-- Les membres déjà entrés restent : la règle vaut pour les prochaines arrivées.
create function set_circle_verified_only(p_user uuid, p_circle uuid, p_on boolean) returns void
language plpgsql as $$
begin
  if not exists (
    select 1 from circle_members where circle_id = p_circle and user_id = p_user and role = 'organizer'
  ) then
    raise exception 'pepite:not_organizer_rules';
  end if;
  if (select status from circles where id = p_circle) <> 'forming' then
    raise exception 'pepite:circle_started';
  end if;
  update circles set verified_only = p_on where id = p_circle;
end $$;

create or replace function join_circle(p_user uuid, p_code text) returns uuid
language plpgsql as $$
declare
  c circles%rowtype;
begin
  select * into c from circles where invite_code = upper(btrim(p_code)) for update;
  if not found then
    raise exception 'pepite:invalid_code';
  end if;
  if exists (select 1 from circle_members where circle_id = c.id and user_id = p_user) then
    return c.id;
  end if;
  if c.status <> 'forming' then
    raise exception 'pepite:circle_started';
  end if;
  if (select count(*) from circle_members where circle_id = c.id) >= c.size then
    raise exception 'pepite:circle_full';
  end if;
  if c.verified_only and not exists (select 1 from users where id = p_user and id_verified_at is not null) then
    raise exception 'pepite:verified_only';
  end if;
  if exists (
    select 1 from circle_members m join users u on u.id = m.user_id
    where m.circle_id = c.id
      and name_key(u.display_name) = (select name_key(display_name) from users where id = p_user)
  ) then
    raise exception 'pepite:name_taken';
  end if;

  insert into circle_members (circle_id, user_id, role, is_new)
  values (
    c.id, p_user, 'member',
    not exists (
      select 1 from contributions where member_id = p_user and status = 'paid' and method is not null
    )
  );
  insert into events (circle_id, kind, actor_id) values (c.id, 'joined', p_user);
  return c.id;
end $$;
