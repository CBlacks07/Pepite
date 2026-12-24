-- Notifications sur le téléphone (Web Push) : rappels, reçus à valider, versements confirmés…
-- Un abonnement = un navigateur ou une application installée. Quelques-uns par personne au plus.

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on push_subscriptions (user_id, created_at desc);

-- Notifications du matin déjà envoyées : jamais deux fois la même le même jour.
create table push_log (
  user_id uuid not null references users (id) on delete cascade,
  kind text not null,
  ref text not null,
  sent_on date not null default lome_today(),
  primary key (user_id, kind, ref, sent_on)
);

-- Enregistrer l'abonnement de cet appareil. Un appareil passé à un autre compte change de
-- propriétaire ; au-delà de 5 appareils, les plus anciens sont oubliés.
create function save_push_subscription(p_user uuid, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql as $$
begin
  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (p_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from push_subscriptions
  where user_id = p_user
    and id not in (select id from push_subscriptions where user_id = p_user order by created_at desc limit 5);
end $$;

-- Désabonner un appareil (par son propriétaire), ou oublier un abonnement expiré (p_user nul :
-- appelé par le serveur quand le service de notifications répond qu'il n'existe plus).
create function delete_push_subscription(p_user uuid, p_endpoint text) returns void
language sql as $$
  delete from push_subscriptions where endpoint = p_endpoint and (p_user is null or user_id = p_user);
$$;

-- Réserver une notification du matin : vrai si elle n'a pas encore été envoyée aujourd'hui.
create function claim_push(p_user uuid, p_kind text, p_ref text) returns boolean
language plpgsql as $$
begin
  insert into push_log (user_id, kind, ref) values (p_user, p_kind, p_ref) on conflict do nothing;
  if not found then
    return false;
  end if;
  return true;
end $$;

-- Ménage quotidien du journal des notifications du matin.
create function purge_push_log() returns void
language sql as $$
  delete from push_log where sent_on < lome_today() - 30;
$$;
