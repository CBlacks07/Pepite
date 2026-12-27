-- 019 : pour réserver un cercle aux profils vérifiés, l'organisateur doit lui-même être vérifié.
create or replace function set_circle_verified_only(p_user uuid, p_circle uuid, p_on boolean) returns void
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
  if p_on and (select id_verified_at from users where id = p_user) is null then
    raise exception 'pepite:organizer_not_verified';
  end if;
  update circles set verified_only = p_on where id = p_circle;
end $$;
