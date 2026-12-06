-- The existing SELECT policy only permits recipients to read their own notifications.
-- Keep job descriptions and customer details out of the realtime publication.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
