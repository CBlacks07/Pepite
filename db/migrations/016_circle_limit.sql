-- 016 : un organisateur mène au plus 3 cercles en cours (en formation ou démarrés).
-- Il peut supprimer un cercle tant que l'ordre n'est pas tiré, pour libérer une place.
-- La limite est aussi écrite dans src/lib/rules.ts (CIRCLE.maxRunning) : changer les deux.

create or replace function create_circle(
  p_user uuid, p_name text, p_amount integer, p_frequency text, p_period_days integer,
  p_size integer, p_new_last boolean, p_deposit boolean, p_code text
) returns uuid language plpgsql as $$
declare
  cid uuid;
begin
  -- Deux créations simultanées du même compte passent l'une après l'autre.
  perform pg_advisory_xact_lock(hashtext('create_circle:' || p_user::text));
  if (select count(*) from circles where created_by = p_user and status in ('forming', 'active')) >= 3 then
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

-- Supprime un cercle pas encore démarré. Renvoie les autres membres, à prévenir.
create function delete_circle(p_user uuid, p_circle uuid)
returns table (member_id uuid) language plpgsql as $$
declare
  c circles;
begin
  select * into c from circles where id = p_circle for update;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  if c.created_by <> p_user then
    raise exception 'pepite:not_circle_owner';
  end if;
  if c.status <> 'forming' then
    raise exception 'pepite:circle_started';
  end if;
  return query
    select m.user_id from circle_members m where m.circle_id = p_circle and m.user_id <> p_user;
  delete from circles where id = p_circle;
end $$;
