-- Durcissement profils : le client ne doit pas s'écrire des GAG$ arbitraires.
-- Appliquer après 001_init.sql

create or replace function public.claim_daily_reset()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
  today date := (timezone('utc', now()))::date;
begin
  update public.profiles
     set coins = 2026,
         last_daily_reset = today
   where id = auth.uid()
     and (last_daily_reset is null or last_daily_reset < today)
   returning * into p;

  if p.id is null then
    select * into p from public.profiles where id = auth.uid();
  end if;
  return p;
end;
$$;

revoke all on function public.claim_daily_reset() from public;
grant execute on function public.claim_daily_reset() to authenticated;

-- Cosmétiques seulement pour l'UPDATE direct (si le rôle a déjà UPDATE global, restreindre via policy + colonnes)
-- Note: selon le plan Supabase, préférer RPC pour coins. On documente ici le reset serveur.

-- Trigger inscription : pseudo borné, search_path vide
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))), '');
  safe_name text := left(coalesce(raw_name, 'joueur'), 32);
begin
  insert into public.profiles (id, display_name, coins, last_daily_reset)
  values (
    new.id,
    safe_name,
    2026,
    (timezone('utc', now()))::date
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
