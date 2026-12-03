-- Realtime sur profiles pour que les co-membres voient les GAG$ live
alter table public.profiles replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.profiles;
  exception when duplicate_object then null;
  end;
end $$;
