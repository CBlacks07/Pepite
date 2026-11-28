-- Code de secours oublié : l'admin peut en donner un nouveau, après avoir vérifié l'identité.
-- Le membre est prévenu à sa prochaine visite (recovery_reset_at), jusqu'à ce qu'il confirme.

alter table users add column recovery_reset_at timestamptz;

create function admin_reset_recovery(p_admin uuid, p_user uuid, p_hash text, p_note text) returns void
language plpgsql as $$
begin
  perform admin_check(p_admin);
  if p_user = p_admin then
    raise exception 'pepite:bad_request';
  end if;
  update users set recovery_hash = p_hash, recovery_reset_at = now() where id = p_user;
  if not found then
    raise exception 'pepite:not_found';
  end if;
  insert into admin_actions (admin_id, action, target_type, target_id, note)
  values (p_admin, 'reset_recovery', 'user', p_user::text, p_note);
end $$;
