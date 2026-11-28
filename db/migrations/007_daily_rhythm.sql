-- 007 : nouveaux rythmes de versement. En plus de « chaque semaine » et « chaque mois » :
-- « chaque jour » (tontine journalière) et « tous les N jours » (N choisi à la création).

alter table circles add column period_days integer check (period_days between 2 and 90);
alter table circles drop constraint circles_frequency_check;
alter table circles add constraint circles_frequency_check
  check (frequency in ('daily', 'weekly', 'monthly', 'days'));
alter table circles add constraint circles_period_matches_frequency
  check ((frequency = 'days') = (period_days is not null));

-- Nouvelle signature (avec le nombre de jours) : l'ancienne est retirée.
drop function create_circle(uuid, text, integer, text, integer, boolean, boolean, text);

create function create_circle(
  p_user uuid, p_name text, p_amount integer, p_frequency text, p_period_days integer,
  p_size integer, p_new_last boolean, p_deposit boolean, p_code text
) returns uuid language plpgsql as $$
declare
  cid uuid;
begin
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

create or replace function draw_order(p_user uuid, p_circle uuid, p_seed text, p_starts_on date) returns void
language plpgsql as $$
declare
  c circles%rowtype;
  step interval;
begin
  select * into c from circles where id = p_circle for update;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  if c.created_by <> p_user then
    raise exception 'pepite:not_organizer';
  end if;
  if c.status <> 'forming' then
    raise exception 'pepite:already_drawn';
  end if;
  if (select count(*) from circle_members where circle_id = c.id) <> c.size then
    raise exception 'pepite:circle_not_full';
  end if;
  if p_starts_on < (now() at time zone 'Africa/Lome')::date then
    raise exception 'pepite:bad_start';
  end if;

  step := case c.frequency
    when 'daily' then interval '1 day'
    when 'weekly' then interval '1 week'
    when 'days' then make_interval(days => c.period_days)
    else interval '1 month'
  end;

  -- Ordre vérifiable : tri par md5(code || identifiant), nouveaux en dernier si l'option est active.
  with ordered as (
    select m.user_id,
           row_number() over (
             order by case when c.new_members_last and m.is_new then 1 else 0 end,
                      md5(p_seed || m.user_id::text)
           ) as pos
    from circle_members m
    where m.circle_id = c.id
  )
  update circle_members m set position = o.pos
  from ordered o
  where m.circle_id = c.id and m.user_id = o.user_id;

  insert into rounds (circle_id, number, beneficiary_id, due_on)
  select c.id, m.position, m.user_id, (p_starts_on + (m.position - 1) * step)::date
  from circle_members m
  where m.circle_id = c.id;

  insert into contributions (round_id, member_id, status, sent_at, validated_at, validated_by)
  select r.id, m.user_id,
         case when m.user_id = r.beneficiary_id then 'paid' else 'due' end,
         case when m.user_id = r.beneficiary_id then now() end,
         case when m.user_id = r.beneficiary_id then now() end,
         case when m.user_id = r.beneficiary_id then m.user_id end
  from rounds r
  join circle_members m on m.circle_id = r.circle_id
  where r.circle_id = c.id;

  update circles
  set status = 'active', draw_seed = p_seed, drawn_at = now(), starts_on = p_starts_on
  where id = c.id;

  insert into events (circle_id, kind, actor_id) values (c.id, 'order_drawn', p_user);
end $$;
