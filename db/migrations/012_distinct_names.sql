-- Deux membres d'un même cercle ne peuvent pas porter le même prénom : sinon le bénéficiaire
-- peut valider le versement du mauvais « Koffi », ou relancer le mauvais. On demande alors une
-- précision (Koffi M., Koffi de Bè…), comme dans une tontine sur cahier.

-- Forme de comparaison : sans majuscules, sans accents, espaces simplifiés.
-- « KOFFI », « koffi » et « Kôffi » sont le même prénom ; « Koffi M. » est différent.
-- (Même règle côté écrans : src/lib/names.ts.)
create function name_key(p text) returns text
language sql immutable as $$
  select lower(regexp_replace(
    translate(btrim(coalesce(p, '')),
      'àâäáãåéèêëíìîïóòôöõúùûüçñÿÀÂÄÁÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÇÑŸ',
      'aaaaaaeeeeiiiiooooouuuucnyAAAAAAEEEEIIIIOOOOOUUUUCNY'),
    '\s+', ' ', 'g'));
$$;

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

-- Changer de prénom : refusé s'il est déjà porté par quelqu'un d'un de ses cercles.
create function set_display_name(p_user uuid, p_name text) returns void
language plpgsql as $$
begin
  if exists (
    select 1
    from circle_members mine
    join circle_members other on other.circle_id = mine.circle_id and other.user_id <> p_user
    join users u on u.id = other.user_id
    where mine.user_id = p_user and name_key(u.display_name) = name_key(p_name)
  ) then
    raise exception 'pepite:name_taken';
  end if;
  update users set display_name = btrim(p_name) where id = p_user;
end $$;
