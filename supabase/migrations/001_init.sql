-- GAG — schéma initial (AUCUN argent réel)
-- À exécuter dans le SQL Editor Supabase ou via CLI.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  coins integer not null default 2026 check (coins >= 0),
  last_daily_reset date not null default (timezone('utc', now()))::date,
  active_skin text not null default 'felt-classic',
  owned_skins text[] not null default array['felt-classic']::text[],
  sip_bank integer not null default 0 check (sip_bank >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 4 and 8),
  host_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'playing', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  chips integer not null default 500 check (chips >= 0),
  is_online boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "rooms_select_authenticated"
  on public.rooms for select
  to authenticated
  using (true);

create policy "rooms_insert_host"
  on public.rooms for insert
  to authenticated
  with check (auth.uid() = host_id);

create policy "room_members_select"
  on public.room_members for select
  to authenticated
  using (true);

create policy "room_members_insert_self"
  on public.room_members for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "room_members_update_self"
  on public.room_members for update
  to authenticated
  using (auth.uid() = user_id);

-- Profil auto à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, coins, last_daily_reset)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    2026,
    (timezone('utc', now()))::date
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
