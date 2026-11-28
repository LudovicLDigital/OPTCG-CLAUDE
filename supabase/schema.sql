-- OPTCG Collection : table de synchronisation (une ligne par carte, deck ou tournoi, par utilisateur).
-- À coller dans Supabase → SQL Editor → New query → Run. Peut être relancé sans risque.

create table if not exists public.items (
  user_id    uuid   not null default auth.uid() references auth.users on delete cascade,
  channel    text   not null default 'prod',            -- 'prod' (app normale) ou 'staging' (version de test)
  kind       text   not null check (kind in ('collection', 'decks', 'tournaments')),
  key        text   not null,                            -- identifiant de la ligne (code carte, id du deck…)
  data       jsonb  not null,                            -- la ligne telle qu'elle est dans l'app
  updated_at bigint not null,                            -- date de modification côté app (ms)
  server_at  timestamptz not null default clock_timestamp(), -- date d'arrivée sur le serveur (curseur de synchro)
  primary key (user_id, channel, kind, key)
);

create index if not exists items_pull on public.items (user_id, channel, server_at);

-- Chaque utilisateur ne voit et ne modifie que ses propres lignes.
alter table public.items enable row level security;
drop policy if exists "chacun ses donnees" on public.items;
create policy "chacun ses donnees" on public.items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- « La plus récente gagne » : une version plus ancienne ou identique n'écrase jamais la version du serveur.
create or replace function public.items_last_write_wins() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at <= old.updated_at then
    return null;
  end if;
  new.server_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists items_last_write_wins on public.items;
create trigger items_last_write_wins before update on public.items
  for each row execute function public.items_last_write_wins();
