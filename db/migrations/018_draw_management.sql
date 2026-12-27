-- 018 : gestion des tirages. Un tirage passé qui n'a pas pu avoir lieu peut être clos
-- (sans gagnant), avec ou sans report de ses lots au prochain dimanche. Les lots se modifient
-- et se recopient d'une semaine à l'autre.

alter table draws drop constraint draws_status_check;
alter table draws add constraint draws_status_check check (status in ('planned', 'done', 'closed'));

-- Clore un tirage passé non effectué. Possible seulement s'il n'y a rien à tirer
-- (aucun ticket, ou aucun lot) : sinon il faut lancer le tirage.
create function admin_close_draw(p_admin uuid, p_draw_on date, p_carry boolean) returns date
language plpgsql as $$
declare
  d draws%rowtype;
  total integer;
  has_prizes boolean;
  target date := next_draw_on();
  moved integer := 0;
begin
  perform admin_check(p_admin);
  select * into d from draws where draw_on = p_draw_on for update;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  if d.status <> 'planned' then
    raise exception 'pepite:draw_done';
  end if;
  if now() < (p_draw_on + time '20:00') at time zone 'Africa/Lome' then
    raise exception 'pepite:draw_too_early';
  end if;
  select count(*) into total from draw_tickets where draw_on = p_draw_on;
  has_prizes := exists (select 1 from draw_prizes where draw_on = p_draw_on);
  if total > 0 and has_prizes then
    raise exception 'pepite:draw_has_tickets';
  end if;

  if p_carry and has_prizes then
    insert into draws (draw_on) values (target) on conflict (draw_on) do nothing;
    if (select status from draws where draw_on = target) <> 'planned' then
      raise exception 'pepite:draw_done';
    end if;
    update draw_prizes set draw_on = target where draw_on = p_draw_on;
    get diagnostics moved = row_count;
    -- Le partenaire suit ses lots si le prochain dimanche n'en a pas encore.
    update draws t set sponsor_name = d.sponsor_name, sponsor_contact = d.sponsor_contact
    where t.draw_on = target and t.sponsor_name is null and d.sponsor_name is not null;
  end if;

  update draws
  set status = 'closed', tickets_count = total, drawn_at = now(), drawn_by = p_admin
  where draw_on = p_draw_on;

  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (
    p_admin, 'close_draw', 'draw', p_draw_on::text,
    case when moved > 0 then moved || ' lot(s) reporté(s) au ' || to_char(target, 'DD/MM/YYYY') else 'Clos sans gagnant' end
  );
  return case when moved > 0 then target else null end;
end $$;

-- Modifier un lot d'un tirage pas encore effectué.
create function admin_update_prize(p_admin uuid, p_prize uuid, p_label text, p_value integer, p_quantity integer)
returns void language plpgsql as $$
declare
  day date;
begin
  perform admin_check(p_admin);
  select p.draw_on into day from draw_prizes p join draws d on d.draw_on = p.draw_on
  where p.id = p_prize and d.status = 'planned' for update of p;
  if not found then
    raise exception 'pepite:draw_done';
  end if;
  update draw_prizes set label = btrim(p_label), value = p_value, quantity = p_quantity where id = p_prize;
  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, 'update_prize', 'draw', day::text, p_quantity || ' x ' || btrim(p_label) || ' (' || p_value || ' F CFA)');
end $$;

-- Recopier les lots (et le partenaire, s'il manque) du dernier dimanche qui en avait.
create function admin_copy_prizes(p_admin uuid, p_draw_on date) returns integer
language plpgsql as $$
declare
  src draws%rowtype;
  n integer;
begin
  perform admin_check(p_admin);
  if extract(isodow from p_draw_on) <> 7 then
    raise exception 'pepite:not_sunday';
  end if;
  insert into draws (draw_on) values (p_draw_on) on conflict (draw_on) do nothing;
  if (select status from draws where draw_on = p_draw_on) <> 'planned' then
    raise exception 'pepite:draw_done';
  end if;
  select d.* into src from draws d
  where d.draw_on < p_draw_on and exists (select 1 from draw_prizes p where p.draw_on = d.draw_on)
  order by d.draw_on desc limit 1;
  if not found then
    raise exception 'pepite:no_prizes_to_copy';
  end if;
  insert into draw_prizes (draw_on, label, value, quantity)
  select p_draw_on, label, value, quantity from draw_prizes where draw_on = src.draw_on order by value desc, created_at;
  get diagnostics n = row_count;
  update draws set sponsor_name = src.sponsor_name, sponsor_contact = src.sponsor_contact
  where draw_on = p_draw_on and sponsor_name is null;
  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, 'copy_prizes', 'draw', p_draw_on::text, n || ' lot(s) repris du ' || to_char(src.draw_on, 'DD/MM/YYYY'));
  return n;
end $$;
