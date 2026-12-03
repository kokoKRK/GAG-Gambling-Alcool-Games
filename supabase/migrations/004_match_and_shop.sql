-- Partie partagée + boutique serveur (GAG$)

create table if not exists public.room_matches (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  game text not null check (game in ('blackjack', 'roulette', 'poker')),
  phase text not null default 'lobby'
    check (phase in ('lobby', 'betting', 'playing', 'reveal', 'settled')),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.room_matches enable row level security;

create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid()
  );
$$;

revoke all on function public.is_room_member(uuid) from public;
grant execute on function public.is_room_member(uuid) to authenticated;

drop policy if exists "room_matches_select_members" on public.room_matches;
create policy "room_matches_select_members"
  on public.room_matches for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "room_matches_upsert_members" on public.room_matches;
create policy "room_matches_upsert_members"
  on public.room_matches for insert to authenticated
  with check (public.is_room_member(room_id));

drop policy if exists "room_matches_update_members" on public.room_matches;
create policy "room_matches_update_members"
  on public.room_matches for update to authenticated
  using (public.is_room_member(room_id))
  with check (public.is_room_member(room_id));

-- Hôte démarre une table
create or replace function public.start_match(p_room_id uuid, p_game text)
returns public.room_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.rooms;
  m public.room_matches;
begin
  if p_game not in ('blackjack', 'roulette', 'poker') then
    raise exception 'jeu invalide';
  end if;
  select * into r from public.rooms where id = p_room_id;
  if r.id is null then raise exception 'salon introuvable'; end if;
  if r.host_id <> auth.uid() then raise exception 'seul l''hôte lance la table'; end if;
  if r.status = 'closed' then raise exception 'salon fermé'; end if;

  update public.rooms set status = 'playing' where id = p_room_id;

  insert into public.room_matches (room_id, game, phase, state, updated_by, updated_at)
  values (p_room_id, p_game, 'betting', jsonb_build_object('version', 1), auth.uid(), now())
  on conflict (room_id) do update
    set game = excluded.game,
        phase = 'betting',
        state = jsonb_build_object('version', 1),
        updated_by = auth.uid(),
        updated_at = now()
  returning * into m;
  return m;
end;
$$;

revoke all on function public.start_match(uuid, text) from public;
grant execute on function public.start_match(uuid, text) to authenticated;

-- Patch d'état (mise à jour JSON) — membre du salon
create or replace function public.patch_match_state(
  p_room_id uuid,
  p_phase text,
  p_state jsonb
)
returns public.room_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.room_matches;
begin
  if not public.is_room_member(p_room_id) then
    raise exception 'pas membre';
  end if;
  if p_phase is not null and p_phase not in ('lobby', 'betting', 'playing', 'reveal', 'settled') then
    raise exception 'phase invalide';
  end if;

  update public.room_matches
     set phase = coalesce(p_phase, phase),
         state = coalesce(p_state, state),
         updated_by = auth.uid(),
         updated_at = now()
   where room_id = p_room_id
  returning * into m;

  if m.room_id is null then
    raise exception 'pas de partie';
  end if;
  return m;
end;
$$;

revoke all on function public.patch_match_state(uuid, text, jsonb) from public;
grant execute on function public.patch_match_state(uuid, text, jsonb) to authenticated;

-- Retour lobby (hôte)
create or replace function public.end_match(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.rooms;
begin
  select * into r from public.rooms where id = p_room_id;
  if r.id is null or r.host_id <> auth.uid() then
    raise exception 'hôte uniquement';
  end if;
  update public.rooms set status = 'open' where id = p_room_id;
  delete from public.room_matches where room_id = p_room_id;
end;
$$;

revoke all on function public.end_match(uuid) from public;
grant execute on function public.end_match(uuid) to authenticated;

-- Boutique : acheter un skin (prix fixe côté serveur)
create or replace function public.buy_skin(p_skin_id text, p_price integer)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
begin
  if p_price is null or p_price < 0 or p_price > 100000 then
    raise exception 'prix invalide';
  end if;
  if p_skin_id is null or char_length(p_skin_id) < 2 or char_length(p_skin_id) > 40 then
    raise exception 'skin invalide';
  end if;

  update public.profiles
     set coins = coins - p_price,
         owned_skins = case
           when p_skin_id = any(owned_skins) then owned_skins
           else array_append(owned_skins, p_skin_id)
         end,
         active_skin = p_skin_id
   where id = auth.uid()
     and coins >= p_price
     and not (p_skin_id = any(owned_skins))
  returning * into p;

  if p.id is null then
    select * into p from public.profiles where id = auth.uid();
    if p.id is null then raise exception 'profil introuvable'; end if;
    if p_skin_id = any(p.owned_skins) then raise exception 'déjà possédé'; end if;
    if p.coins < p_price then raise exception 'GAG$ insuffisants'; end if;
    raise exception 'achat impossible';
  end if;
  return p;
end;
$$;

revoke all on function public.buy_skin(text, integer) from public;
grant execute on function public.buy_skin(text, integer) to authenticated;

create or replace function public.buy_sip_pack(p_sips integer, p_price integer)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
begin
  if p_sips is null or p_sips <= 0 or p_sips > 100 then raise exception 'pack invalide'; end if;
  if p_price is null or p_price < 0 or p_price > 100000 then raise exception 'prix invalide'; end if;

  update public.profiles
     set coins = coins - p_price,
         sip_bank = sip_bank + p_sips
   where id = auth.uid()
     and coins >= p_price
  returning * into p;

  if p.id is null then raise exception 'GAG$ insuffisants'; end if;
  return p;
end;
$$;

revoke all on function public.buy_sip_pack(integer, integer) from public;
grant execute on function public.buy_sip_pack(integer, integer) to authenticated;

create or replace function public.set_active_skin(p_skin_id text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
begin
  update public.profiles
     set active_skin = p_skin_id
   where id = auth.uid()
     and p_skin_id = any(owned_skins)
  returning * into p;
  if p.id is null then raise exception 'skin non possédé'; end if;
  return p;
end;
$$;

revoke all on function public.set_active_skin(text) from public;
grant execute on function public.set_active_skin(text) to authenticated;

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.room_matches;
  exception when duplicate_object then null;
  end;
end $$;

alter table public.room_matches replica identity full;
