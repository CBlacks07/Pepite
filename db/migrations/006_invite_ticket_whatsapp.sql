-- 006 : ticket « invitation » seulement après un vrai premier versement, numéro WhatsApp facultatif.
--
-- Avant : l'organisateur gagnait un ticket dès qu'une personne invitée rejoignait son
-- premier cercle. Avec l'inscription par prénom, 4 faux comptes suffisaient pour remplir
-- ses 4 tickets chaque semaine. Désormais le ticket arrive quand l'invité a fait son
-- premier versement validé (de l'argent a circulé).

-- Numéro WhatsApp facultatif (non vérifié), visible par l'administration seulement :
-- sert à joindre un gagnant ou les deux personnes d'un litige.
alter table users add column whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$');

-- Rejoindre un cercle : plus de ticket ici.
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

-- Appelée juste après qu'un versement est passé à « payé ». Si c'est le tout premier
-- versement validé de ce membre, l'organisateur du cercle gagne un ticket « invitation ».
create function grant_invite_ticket(p_member uuid, p_circle uuid) returns void
language plpgsql as $$
declare
  organizer uuid;
  member_name text;
begin
  if (select count(*) from contributions where member_id = p_member and status = 'paid' and method is not null) <> 1 then
    return;
  end if;
  select created_by into organizer from circles where id = p_circle;
  if organizer is null or organizer = p_member then
    return;
  end if;
  select coalesce(display_name, 'Un invité') into member_name from users where id = p_member;
  perform issue_ticket(organizer, 'invite', member_name || ' a fait son premier versement', null);
end $$;

create or replace function validate_contribution(p_user uuid, p_round uuid, p_member uuid) returns integer
language plpgsql as $$
declare
  r rounds%rowtype;
  c circles%rowtype;
  k contributions%rowtype;
  sent timestamptz;
  ticket integer;
begin
  select * into r from rounds where id = p_round;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  if r.beneficiary_id <> p_user then
    raise exception 'pepite:not_beneficiary';
  end if;
  select * into c from circles where id = r.circle_id;
  select * into k from contributions where round_id = p_round and member_id = p_member for update;
  if not found then
    raise exception 'pepite:not_member';
  end if;
  if k.status = 'paid' then
    raise exception 'pepite:already_paid';
  end if;

  sent := coalesce(k.sent_at, now());
  update contributions
  set status = 'paid', method = coalesce(method, 'cash'), sent_at = sent,
      validated_at = now(), validated_by = p_user
  where id = k.id;

  insert into events (circle_id, kind, actor_id, target_id, amount)
  values (c.id, 'contribution_validated', p_user, p_member, c.amount);

  if (sent at time zone 'Africa/Lome')::date <= r.due_on then
    ticket := issue_ticket(p_member, 'on_time', c.name || ', tour ' || r.number, k.id);
  end if;
  perform grant_invite_ticket(p_member, c.id);

  if not exists (
    select 1 from contributions k2 join rounds r2 on r2.id = k2.round_id
    where r2.circle_id = c.id and k2.status <> 'paid'
  ) then
    update circles set status = 'completed' where id = c.id;
  end if;

  return ticket;
end $$;

create or replace function admin_resolve_contribution(p_admin uuid, p_contribution uuid, p_decision text, p_note text)
returns integer language plpgsql as $$
declare
  k contributions%rowtype;
  r rounds%rowtype;
  c circles%rowtype;
  sent timestamptz;
  ticket integer;
begin
  perform admin_check(p_admin);
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'pepite:note_required';
  end if;
  select * into k from contributions where id = p_contribution for update;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  if k.status = 'paid' then
    raise exception 'pepite:already_paid';
  end if;
  select * into r from rounds where id = k.round_id;
  select * into c from circles where id = r.circle_id;

  if p_decision = 'paid' then
    sent := coalesce(k.sent_at, now());
    update contributions
    set status = 'paid', method = coalesce(method, 'cash'), sent_at = sent,
        validated_at = now(), validated_by = p_admin
    where id = k.id;
    insert into events (circle_id, kind, actor_id, target_id, amount)
    values (c.id, 'contribution_validated', null, k.member_id, c.amount);
    if (sent at time zone 'Africa/Lome')::date <= r.due_on then
      ticket := issue_ticket(k.member_id, 'on_time', c.name || ', tour ' || r.number, k.id);
    end if;
    perform grant_invite_ticket(k.member_id, c.id);
    if not exists (
      select 1 from contributions k2 join rounds r2 on r2.id = k2.round_id
      where r2.circle_id = c.id and k2.status <> 'paid'
    ) then
      update circles set status = 'completed' where id = c.id;
    end if;
  elsif p_decision = 'due' then
    if k.status <> 'sent' then
      raise exception 'pepite:bad_request';
    end if;
    update contributions
    set status = 'due', method = null, reference = null, sent_at = null
    where id = k.id;
  else
    raise exception 'pepite:bad_request';
  end if;

  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, 'resolve_' || p_decision, 'contribution', k.id::text, btrim(p_note));
  return ticket;
end $$;
