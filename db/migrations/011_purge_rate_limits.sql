-- Ménage quotidien (tâche du matin) : les compteurs anti-abus des fenêtres passées ne servent plus.
create function purge_rate_limits() returns void
language sql as $$
  delete from rate_limits where window_start < now() - interval '2 days';
$$;
