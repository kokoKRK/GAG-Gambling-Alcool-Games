-- GAG — salons en ligne + présence (AUCUN argent réel)
-- Appliquer après 001_init.sql et 002_profiles_hardening.sql

-- 1) Présence : horodatage du dernier battement de cœur (détecte les onglets fermés)
alter table public.room_members
  add column if not exists last_seen timestamptz not null default now();

-- 2) Quitter un salon : un membre ne peut supprimer que sa propre ligne
drop policy if exists "room_members_delete_self" on public.room_members;
create policy "room_members_delete_self"
  on public.room_members for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3) L'hôte peut changer le statut de son salon (open / playing / closed)
drop policy if exists "rooms_update_host" on public.rooms;
create policy "rooms_update_host"
  on public.rooms for update
  to authenticated
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

-- 4) Rejoindre : uniquement un salon non fermé, et seulement pour soi-même
drop policy if exists "room_members_insert_self" on public.room_members;
create policy "room_members_insert_self"
  on public.room_members for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.rooms r
      where r.id = room_id and r.status <> 'closed'
    )
  );

-- 5) Voir pseudo + GAG$ personnels des autres membres de MES salons
--    (lecture seule ; les soldes ne sont jamais additionnés côté serveur)
drop policy if exists "profiles_select_room_mates" on public.profiles;
create policy "profiles_select_room_mates"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.room_members me
      join public.room_members them on them.room_id = me.room_id
      where me.user_id = auth.uid()
        and them.user_id = profiles.id
    )
  );

-- 6) Battement de cœur de présence (invoker : RLS room_members_update_self s'applique)
create or replace function public.bump_presence(p_room_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.room_members
     set is_online = true,
         last_seen = now()
   where room_id = p_room_id
     and user_id = auth.uid();
$$;

revoke all on function public.bump_presence(uuid) from public;
grant execute on function public.bump_presence(uuid) to authenticated;

-- 7) Realtime : publier les tables + anciennes valeurs complètes pour les DELETE filtrés
alter table public.room_members replica identity full;
alter table public.rooms replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_members'
    ) then
      alter publication supabase_realtime add table public.room_members;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
    ) then
      alter publication supabase_realtime add table public.rooms;
    end if;
  end if;
end
$$;
