-- Keep application details private even after a business listing is approved.
create table public.business_applications (
  professional_id uuid primary key references public.professionals,
  services text[] not null check(cardinality(services) between 1 and 30),
  city text not null, coverage text not null, work_mode text not null,
  experience text not null, about text not null
);
alter table public.business_applications enable row level security;
revoke all on public.business_applications from public,anon,authenticated;
grant select,insert on public.business_applications to authenticated;
create policy application_read on public.business_applications for select to authenticated using (
  private.is_staff() or exists(select from public.professionals p where p.id=professional_id and p.owner_id=(select auth.uid()))
);
create policy application_submit on public.business_applications for insert to authenticated with check (
  exists(select from public.professionals p where p.id=professional_id and p.owner_id=(select auth.uid()) and p.status='pending')
);

create function public.submit_business_application(application_id uuid, details jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare owner uuid:=auth.uid(); occupations text[];
begin
  if not private.verified_request_user() or application_id is null or jsonb_typeof(details)<>'object'
    or length(details::text)>16000 or nullif(trim(details->>'business_name'),'') is null
    then raise exception 'Review your verified account and business details'; end if;
  select array_agg(trim(item)) into occupations from jsonb_array_elements_text(details->'services') item where trim(item)<>'';
  if coalesce(cardinality(occupations),0) not between 1 and 30 then raise exception 'Choose at least one profession'; end if;
  if exists(select from public.business_applications a join public.professionals p on p.id=a.professional_id where a.professional_id=application_id and p.owner_id=owner)
    then return application_id; end if;
  insert into public.profiles(id,full_name,phone) values(owner,details->>'full_name',details->>'phone')
    on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone;
  insert into public.professionals(id,owner_id,business_name,status)
    values(application_id,owner,trim(details->>'business_name'),'pending') on conflict(id) do nothing;
  if not exists(select from public.professionals where id=application_id and owner_id=owner and status='pending')
    then raise exception 'This application could not be saved'; end if;
  insert into public.business_applications values(application_id,occupations,coalesce(details->>'city',''),
    coalesce(details->>'coverage',''),coalesce(details->>'work_mode',''),coalesce(details->>'experience',''),coalesce(details->>'about','')) on conflict(professional_id) do nothing;
  return application_id;
end $$;
revoke all on function public.submit_business_application(uuid,jsonb) from public,anon;
grant execute on function public.submit_business_application(uuid,jsonb) to authenticated;
