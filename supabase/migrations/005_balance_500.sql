-- Équilibrage : solde quotidien / départ = 500 GAG$

alter table public.profiles
  alter column coins set default 500;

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
     set coins = 500,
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
    500,
    (timezone('utc', now()))::date
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
