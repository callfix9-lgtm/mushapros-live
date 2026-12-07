-- Website Supabase only. Apply after the lead history and staff portal migrations.
begin;

alter table public.job_contacts add column contact_name text,
  add column share_with_claimants boolean not null default false,
  add column private_description text,
  add column private_service_answers jsonb;

create table private.market_lead_launch (
  singleton boolean primary key default true check (singleton),
  paid_claims boolean not null default false
);
insert into private.market_lead_launch default values;
revoke all on private.market_lead_launch from public,anon,authenticated;

-- These masks are produced server-side. The preview never carries the raw value.
create function private.market_email_preview(address text) returns text
language sql immutable set search_path='' as $$
  select case when address ~ '^[^@[:space:]]+@[^@[:space:]]+$'
    then (case when length(split_part(address,'@',1))>1 then left(address,1) else '' end)
      ||'###@'||split_part(address,'@',2) end
$$;

create function private.market_phone_preview(phone text) returns text
language sql immutable set search_path='' as $$
  select case when length(n)>=7 then '## ### ##'||right(n,2) end
  from (select regexp_replace(phone,'[^0-9]','','g') n) as digits
$$;

-- The preview bucket holds only small derivatives. Original photos stay in
-- market-job-photos under its existing claim-aware policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('market-job-previews','market-job-previews',false,3072,array['image/jpeg'])
on conflict (id) do nothing;

create function private.market_thumbnail_allowed(path text,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
  select (select private.verified_request_user()) and exists(
    select 1 from public.job_attachments a join public.jobs j on j.id=a.job_id
    where a.storage_path=path and split_part(path,'/',1)=j.customer_id::text
      and split_part(path,'/',2)=j.id::text and (
      j.customer_id=(select auth.uid()) or (
        not write_access and (coalesce(private.portal_staff_role(),'') in ('super_admin','admin','support')
          or (j.status='open' and exists(
            select 1 from public.professionals p join public.lead_preferences pref on pref.professional_id=p.id
            where p.owner_id=(select auth.uid()) and p.status='approved'
              and private.service_matches(j.service_slug,pref.service_slug,j.work_mode='remote')
              and pref.coverage=coalesce(j.town_slug,'')
          ))
        )
      )
    )
  )
$$;

create policy request_thumbnail_read on storage.objects for select to authenticated using (
  bucket_id='market-job-previews' and private.market_thumbnail_allowed(name,false)
);
create policy request_thumbnail_upload on storage.objects for insert to authenticated with check (
  bucket_id='market-job-previews' and private.market_thumbnail_allowed(name,true)
);

create policy request_thumbnail_remove on storage.objects for delete to authenticated using (
  bucket_id='market-job-previews' and private.market_thumbnail_allowed(name,true)
);

create function private.market_lead_previews(business uuid, targets uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if not private.verified_request_user() or not exists (
    select 1 from public.professionals p where p.id=business and p.owner_id=actor and p.status='approved'
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  if coalesce(cardinality(targets),0)>150 then raise exception 'Too many leads'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',j.id,
      'first_name',case when c.share_with_claimants then left(split_part(trim(c.contact_name),' ',1),40) end,
      'email_mask',case when c.share_with_claimants then private.market_email_preview(c.email) end,
      'phone_mask',case when c.share_with_claimants then private.market_phone_preview(c.phone) end,
      'photo_count',(select count(*) from public.job_attachments a where a.job_id=j.id),
      'preview_paths',coalesce((
        select jsonb_agg(x.storage_path) from (
          select a.storage_path from public.job_attachments a join storage.objects o on o.name=a.storage_path
          where a.job_id=j.id and o.bucket_id='market-job-previews' order by a.storage_path limit 3
        ) x
      ),'[]'::jsonb),
      'repeat_customer',j.repeat_customer,
      'claim_cost',case when launch.paid_claims then j.unlock_cost else 0 end
    ))
    from public.jobs j left join public.job_contacts c on c.job_id=j.id
    cross join private.market_lead_launch launch
    where j.id=any(targets) and j.customer_id<>actor and (
      (j.status='open' and exists(
        select 1 from public.lead_preferences pref where pref.professional_id=business
          and private.service_matches(j.service_slug,pref.service_slug,j.work_mode='remote')
          and pref.coverage=coalesce(j.town_slug,'')
      )) or j.assigned_professional_id=business or exists(
        select 1 from public.lead_claims claim where claim.job_id=j.id and claim.professional_id=business and claim.owner_id=actor
      )
    )
  ),'[]'::jsonb);
end
$$;

create function private.market_claim_details(business uuid, lead uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if not private.verified_request_user() or not exists(
    select 1 from public.lead_claims c join public.professionals p on p.id=c.professional_id
    where c.job_id=lead and c.professional_id=business and c.owner_id=actor and p.owner_id=actor and p.status='approved'
  ) then raise exception 'Claim the lead before opening private details' using errcode='42501'; end if;
  return (
    select jsonb_build_object(
      'description',coalesce(c.private_description,j.description),
      'service_answers',coalesce(c.private_service_answers,j.service_answers),
      'name',case when c.share_with_claimants then c.contact_name end,
      'phone',case when c.share_with_claimants then c.phone end,
      'whatsapp',case when c.share_with_claimants then c.whatsapp end,
      'email',case when c.share_with_claimants then c.email end,
      'address',case when c.share_with_claimants and j.work_mode='local' then c.address end,
      'latitude',case when c.share_with_claimants and j.work_mode='local' then c.exact_lat end,
      'longitude',case when c.share_with_claimants and j.work_mode='local' then c.exact_lon end
    )
    from public.jobs j left join public.job_contacts c on c.job_id=j.id where j.id=lead
  );
end
$$;

create function private.market_claim_at_price(lead uuid,business uuid,expected_credits integer)
returns smallint language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  job public.jobs;
  existing_business uuid;
  cost integer;
  slots smallint;
begin
  if not private.verified_request_user() or not exists(
    select 1 from public.professionals p where p.id=business and p.owner_id=actor and p.status='approved'
  ) then raise exception 'A verified and approved business is required' using errcode='42501'; end if;
  select * into job from public.jobs where id=lead for update;
  if not found or job.customer_id=actor then raise exception 'This request is unavailable'; end if;
  perform 1 from public.professionals p where p.id=business and p.owner_id=actor and p.status='approved' for share;
  if not found then raise exception 'Business approval is required' using errcode='42501'; end if;
  select c.professional_id into existing_business from public.lead_claims c where c.job_id=lead and c.owner_id=actor;
  if existing_business=business then return job.claimed_count; end if;
  if existing_business is not null then raise exception 'You already claimed this lead with another business profile'; end if;
  if job.status<>'open' or not exists(
    select 1 from public.lead_preferences pref where pref.professional_id=business
      and private.service_matches(job.service_slug,pref.service_slug,job.work_mode='remote')
      and pref.coverage=coalesce(job.town_slug,'')
  ) then raise exception 'This request is unavailable'; end if;
  if job.claimed_count>=5 then raise exception 'This lead is full'; end if;
  select case when paid_claims then job.unlock_cost else 0 end into cost from private.market_lead_launch;
  if cost is null or cost<0 then raise exception 'No current price is available'; end if;
  if (expected_credits is not null and expected_credits<>cost) or (expected_credits is null and cost>0)
    then raise exception 'Review the current lead price before claiming'; end if;
  if cost>0 then
    update public.credit_wallets w set balance=w.balance-cost where w.professional_id=business and w.balance>=cost;
    if not found then raise exception 'Not enough credits to claim this lead'; end if;
    insert into public.credit_transactions(professional_id,delta,reason) values(business,-cost,'Lead claim · '||lead::text);
  end if;
  insert into public.lead_claims(job_id,owner_id,professional_id) values(lead,actor,business);
  update public.jobs set claimed_count=claimed_count+1 where id=lead returning claimed_count into slots;
  return slots;
end
$$;

-- Quote triggers and existing free clients can still use the old entry point.
-- Once charging is enabled, a legacy client must update before making a paid claim.
create or replace function private.claim_market_lead(lead uuid,business uuid) returns smallint
language sql security definer set search_path='' as $$
  select private.market_claim_at_price(lead,business,null)
$$;

create function public.market_claim_at_price(lead uuid,business uuid,expected_credits integer) returns smallint
language sql security invoker set search_path='' as $$
  select private.market_claim_at_price(lead,business,expected_credits)
$$;

create function public.market_lead_previews(business uuid,targets uuid[]) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.market_lead_previews(business,targets)
$$;

create function public.market_claim_details(business uuid,lead uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.market_claim_details(business,lead)
$$;

create function private.market_verified_email() returns text
language sql stable security definer set search_path='' as $$
  select email from auth.users where id=(select auth.uid()) and email_confirmed_at is not null and not is_anonymous
$$;

-- Publish the request and its consented private contact together. The caller's
-- RLS context applies to every insert, and a client-generated ID makes retries safe.
create function public.market_publish_request(request_id uuid,request_data jsonb,contact_data jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  actor uuid:=auth.uid();
  request_owner uuid;
  name text:=trim(contact_data->>'name');
  phone text:=trim(contact_data->>'phone');
  whatsapp text:=nullif(trim(contact_data->>'whatsapp'),'');
  email text:=private.market_verified_email();
  mode text:=request_data->>'work_mode';
  lat double precision:=(contact_data->>'latitude')::double precision;
  lon double precision:=(contact_data->>'longitude')::double precision;
begin
  if not private.verified_request_user() or email is null then raise exception 'Verify your email first' using errcode='42501'; end if;
  if (contact_data->>'share_with_claimants')::boolean is distinct from true then raise exception 'Confirm who can contact you'; end if;
  if length(coalesce(trim(request_data->>'description'),'')) not between 5 and 2000
    or (request_data ? 'service_answers' and (jsonb_typeof(request_data->'service_answers')<>'object'
      or length((request_data->'service_answers')::text)>12000))
    then raise exception 'Check the job description and answers'; end if;
  if name is null or length(name) not between 1 and 100 or phone is null or length(phone)>30
    or length(regexp_replace(phone,'[^0-9]','','g'))<7
    or (whatsapp is not null and (length(whatsapp)>30 or length(regexp_replace(whatsapp,'[^0-9]','','g'))<7))
    or length(coalesce(contact_data->>'address',''))>300
    or (lat is null)<>(lon is null) or (lat is not null and (lat not between -90 and 90 or lon not between -180 and 180))
    then raise exception 'Check the contact details and location'; end if;
  insert into public.jobs(id,customer_id,title,service_slug,town_slug,work_mode,requested_service,
    service_answers,description,budget_usd,urgency,wa_mode)
  values(request_id,actor,request_data->>'title',request_data->>'service_slug',
    case when mode='local' then request_data->>'town_slug' end,mode,nullif(request_data->>'requested_service',''),
    '{}'::jsonb,'Work details available after claiming',
    (request_data->>'budget_usd')::numeric,request_data->>'urgency',request_data->>'wa_mode')
  on conflict (id) do nothing;
  select j.customer_id into request_owner from public.jobs j where j.id=request_id;
  if request_owner is distinct from actor then raise exception 'Request unavailable' using errcode='42501'; end if;
  insert into public.job_contacts(job_id,customer_id,contact_name,phone,whatsapp,email,address,exact_lat,exact_lon,share_with_claimants,private_description,private_service_answers)
  values(request_id,actor,name,phone,whatsapp,email,
    case when mode='local' then nullif(trim(contact_data->>'address'),'') end,
    case when mode='local' then lat end,case when mode='local' then lon end,true,
    trim(request_data->>'description'),coalesce(request_data->'service_answers','{}'::jsonb))
  on conflict(job_id) do nothing;
  return request_id;
end
$$;

create function private.market_staff_original_allowed(path text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(private.portal_staff_role(),'') in ('super_admin','admin','support')
    and exists(select 1 from public.job_attachments a where a.storage_path=path)
$$;

create policy staff_request_original_read on storage.objects for select to authenticated using (
  bucket_id='market-job-photos' and private.market_staff_original_allowed(name)
);

create function private.market_staff_contact(lead uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(private.portal_staff_role(),'') not in ('super_admin','admin','support')
    then raise exception 'Access denied' using errcode='42501'; end if;
  return (
    select jsonb_build_object('name',coalesce(c.contact_name,p.full_name),'phone',coalesce(c.phone,p.phone),
      'whatsapp',c.whatsapp,'email',coalesce(c.email,u.email),'address',c.address,'latitude',c.exact_lat,'longitude',c.exact_lon,
      'description',coalesce(c.private_description,j.description),'service_answers',coalesce(c.private_service_answers,j.service_answers),
      'service_slug',j.service_slug,'photo_paths',coalesce((
        select jsonb_agg(x.storage_path) from (
          select a.storage_path from public.job_attachments a where a.job_id=j.id order by a.storage_path limit 12
        ) x
      ),'[]'::jsonb))
    from public.jobs j join auth.users u on u.id=j.customer_id
    left join public.job_contacts c on c.job_id=j.id left join public.profiles p on p.id=j.customer_id
    where j.id=lead
  );
end
$$;
create function public.market_staff_contact(lead uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.market_staff_contact(lead)
$$;

revoke all on function private.market_email_preview(text),private.market_phone_preview(text),
  private.market_claim_at_price(uuid,uuid,integer),private.market_lead_previews(uuid,uuid[]),
  private.market_claim_details(uuid,uuid),private.market_staff_contact(uuid),private.market_verified_email(),private.market_thumbnail_allowed(text,boolean),private.market_staff_original_allowed(text),
  public.market_claim_at_price(uuid,uuid,integer),public.market_lead_previews(uuid,uuid[]),
  public.market_claim_details(uuid,uuid),public.market_publish_request(uuid,jsonb,jsonb),public.market_staff_contact(uuid)
  from public,anon,authenticated;
grant execute on function private.market_claim_at_price(uuid,uuid,integer),private.market_lead_previews(uuid,uuid[]),
  private.market_claim_details(uuid,uuid),private.market_staff_contact(uuid),private.market_verified_email(),private.market_thumbnail_allowed(text,boolean),private.market_staff_original_allowed(text),
  public.market_claim_at_price(uuid,uuid,integer),public.market_lead_previews(uuid,uuid[]),
  public.market_claim_details(uuid,uuid),public.market_publish_request(uuid,jsonb,jsonb),public.market_staff_contact(uuid)
  to authenticated;
commit;
