-- 008 : compatibilité. L'ancienne signature de create_circle (sans nombre de jours) reste
-- disponible pour les versions de l'appli déjà déployées ; elle appelle la nouvelle.
create function create_circle(
  p_user uuid, p_name text, p_amount integer, p_frequency text,
  p_size integer, p_new_last boolean, p_deposit boolean, p_code text
) returns uuid language sql as $$
  select create_circle(p_user, p_name, p_amount, p_frequency, null::integer, p_size, p_new_last, p_deposit, p_code)
$$;
