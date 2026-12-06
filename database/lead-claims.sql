-- Free beta reservations. Each verified business account can hold one of five slots.
alter table public.jobs add column claimed_count smallint not null default 0
  check (claimed_count between 0 and 5);

create table public.lead_claims (
  job_id uuid not null references public.jobs(id) on delete cascade,
  owner_id uuid not null references public.profiles(id),
  professional_id uuid not null references public.professionals(id),
  claimed_at timestamptz not null default now(),
  primary key(job_id,owner_id)
);
create index lead_claims_owner_job on public.lead_claims(owner_id,job_id);
alter table public.lead_claims enable row level security;
revoke all on public.lead_claims from public,anon,authenticated;
grant select on public.lead_claims to authenticated;
create policy read_own_lead_claims on public.lead_claims for select to authenticated
  using(owner_id=(select auth.uid()));

-- Preserve slots used by historical quotations.
insert into public.lead_claims(job_id,owner_id,professional_id)
  select distinct on (q.job_id,p.owner_id) q.job_id,p.owner_id,p.id
  from public.quotes q join public.professionals p on p.id=q.professional_id
  order by q.job_id,p.owner_id,q.id;
update public.jobs j set claimed_count=c.total
  from (select job_id,count(*)::smallint as total from public.lead_claims group by job_id) c
  where j.id=c.job_id;

create function private.claim_market_lead(lead uuid, business uuid) returns smallint
language plpgsql security definer set search_path='' as $$
declare
  job public.jobs;
  claiming_owner uuid:=auth.uid();
  existing_business uuid;
  slots smallint;
begin
  if claiming_owner is null or not private.verified_request_user() then
    raise exception 'A verified business account is required';
  end if;
  select * into job from public.jobs where id=lead for update;
  if job.id is null or job.status<>'open' or job.customer_id=claiming_owner or not exists (
    select from public.professionals p join public.lead_preferences pref on pref.professional_id=p.id
    where p.id=business and p.owner_id=claiming_owner and p.status='approved'
      and private.service_matches(job.service_slug,pref.service_slug,job.work_mode='remote')
      and pref.coverage=coalesce(job.town_slug,'')
  ) then
    raise exception 'This request is unavailable';
  end if;
  select professional_id into existing_business from public.lead_claims where job_id=lead and owner_id=claiming_owner;
  if existing_business=business then return job.claimed_count; end if;
  if existing_business is not null then raise exception 'You already claimed this lead with another business profile'; end if;
  if job.claimed_count>=5 then raise exception 'This lead is full'; end if;
  insert into public.lead_claims(job_id,owner_id,professional_id) values(lead,claiming_owner,business);
  update public.jobs set claimed_count=claimed_count+1 where id=lead returning claimed_count into slots;
  return slots;
end $$;
revoke all on function private.claim_market_lead(uuid,uuid) from public,anon;
grant execute on function private.claim_market_lead(uuid,uuid) to authenticated;

create function public.claim_market_lead(lead uuid,business uuid) returns smallint
language sql security invoker set search_path='' as $$
  select private.claim_market_lead(lead,business)
$$;
revoke all on function public.claim_market_lead(uuid,uuid) from public,anon;
grant execute on function public.claim_market_lead(uuid,uuid) to authenticated;

alter policy job_insert on public.jobs to authenticated with check (
  customer_id=(select auth.uid()) and (select private.verified_request_user())
  and claimed_count=0 and status='open' and assigned_professional_id is null and urgency is not null and budget_usd is not null
  and description is not null and char_length(trim(description)) between 5 and 2000
  and exists(select 1 from public.request_services s where s.slug=jobs.service_slug and s.title=jobs.title
    and ((jobs.work_mode='local' and jobs.town_slug is not null) or (jobs.work_mode='remote' and s.remote_allowed and jobs.town_slug is null)))
);

-- Keep cached clients compatible. Submitting a quotation also reserves a slot.
create or replace function private.check_market_quote() returns trigger
language plpgsql security definer set search_path='' as $$
declare job public.jobs;
begin
  if new.amount<=0 or new.amount>9999999999 or new.currency<>'USD' or new.status<>'submitted'
    or new.message is null or char_length(trim(new.message)) not between 5 and 1500
    then raise exception 'Enter a positive USD amount and a quotation description'; end if;
  select * into job from public.jobs where id=new.job_id for update;
  if (select count(*) from public.quotes where job_id=new.job_id)>=5 then raise exception 'This request has five quotations'; end if;
  perform private.claim_market_lead(new.job_id,new.professional_id);
  insert into public.notifications(recipient_id,title,body) values(job.customer_id,'New quotation',job.title);
  return new;
end $$;
