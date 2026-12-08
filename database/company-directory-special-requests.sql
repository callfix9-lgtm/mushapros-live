-- Run after customer-request-closure.sql and existing marketplace migrations.
begin;
create table if not exists private.managed_service_desks(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 slot integer not null, name text not null, description text not null,
 unique(owner_id,slot));
create table if not exists private.direct_service_requests(
 id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id),
 customer_id uuid not null references auth.users(id), recipient_id uuid not null references auth.users(id),
 target_id uuid not null, target_kind text not null check(target_kind in ('business','managed')),
 target_name text not null, message text not null default '' check(char_length(message)<=1000), share_contact boolean not null default false, created_at timestamptz not null default now(),
 status text not null default 'new' check(status in ('new','reviewed','declined')),
 unique(job_id,target_kind,target_id));
create table if not exists private.business_contact_opt_in(
 professional_id uuid primary key references public.professionals(id) on delete cascade,
 phone text, whatsapp text,
 check(phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
 check(whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{6,14}$'));
alter table private.managed_service_desks enable row level security;
alter table private.direct_service_requests enable row level security;
alter table private.business_contact_opt_in enable row level security;
revoke all on private.managed_service_desks,private.direct_service_requests,private.business_contact_opt_in from public,anon,authenticated;
-- These are referral desks, not independent companies or verified tradespeople.
insert into private.managed_service_desks(owner_id,slot,name,description)
select u.id,v.slot,v.name,v.description from auth.users u
cross join (values (1,'Plumbing & drainage','Get help arranging drain unblocking, leak repairs, pipework and plumbing installations for homes and businesses.'),
(2,'Construction','Find assistance with building projects, extensions, masonry and general construction. Tell us your project scope and preferred schedule.'),
(3,'Renovations','Plan your home or commercial upgrade, from kitchen and bathroom renovations to interior improvements and finishing work.'),
(4,'Electrical','Request help with electrical faults, wiring, lighting and installations. Appropriate electrical qualifications should be confirmed before work begins.'),
(5,'Solar & backup power','Explore solar panels, inverters and battery backup options suited to your property and power requirements.'),
(6,'Cleaning','Arrange residential, office, deep or post-construction cleaning based on your space and schedule.'),
(7,'Gardening','Request lawn care, garden maintenance, landscaping and outdoor improvements tailored to your property.'),
(8,'Roofing & waterproofing','Get help arranging roof repairs, leak assessments and waterproofing for residential or commercial properties.'),
(9,'Painting & decorating','Discuss interior and exterior painting, surface preparation and decorative finishing for your property.'),
(10,'Carpentry & joinery','Request assistance with cabinetry, shelving, doors, joinery and custom woodwork.'),
(11,'Appliance repairs','Find help diagnosing and repairing household appliances, including refrigerators and washing machines.'),
(12,'Security systems','Explore CCTV, alarm and access-control installation and maintenance. Confirm provider qualifications where required.'),
(13,'IT support','Request computer troubleshooting, network setup and technical support for home or business use.'),
(14,'Web development','Discuss website development, online stores, maintenance and digital tools for your business.'),
(15,'Graphic design','Request logo design, visual identity, marketing artwork and other creative design services.'),
(16,'Photography','Arrange photography or video coverage for events, products, properties and personal occasions.'),
(17,'Events & catering','Find assistance with event planning, catering, decorations and equipment arrangements.'),
(18,'Moving & transport','Request help arranging furniture removals, deliveries and transport based on your location and load.'),
(19,'Vehicle services','Find assistance arranging vehicle servicing, diagnostics and repair referrals.'),
(20,'Tutoring','Request tutoring assistance for school subjects and study support, matched to your learning goals.')) v(slot,name,description)
where lower(u.email)='callfix9@gmail.com' and u.email_confirmed_at is not null
on conflict(owner_id,slot) do nothing;
-- Only the exact submitted logo of an approved business is shared with verified users.
-- The bucket remains private; no other application files are exposed.
create or replace function private.directory_logo_allowed(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select private.verified_request_user() and exists (
  select 1 from public.professionals p
  where p.status='approved' and object_name=p.owner_id::text||'/'||p.id::text||'/logo'
 )
$$;
revoke all on function private.directory_logo_allowed(text) from public,anon,authenticated;
grant execute on function private.directory_logo_allowed(text) to authenticated;
drop policy if exists directory_approved_business_logo_read on storage.objects;
create policy directory_approved_business_logo_read on storage.objects for select to authenticated
 using (bucket_id='business-logos' and private.directory_logo_allowed(name));

create or replace function private.company_directory_v1() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.name),'[]'::jsonb) from (
 select p.id,'business'::text kind,p.business_name name,coalesce(a.services,array[]::text[]) services,
 'Approved business profile'::text description, o.name logo_path, null::integer icon_slot
 from public.professionals p left join public.business_applications a on a.professional_id=p.id
 join storage.objects o on o.bucket_id='business-logos' and o.name=p.owner_id::text||'/'||p.id::text||'/logo'
 where p.status='approved' and p.owner_id<>auth.uid() and private.verified_request_user()
 union all
 select d.id,'managed', 'MushaPros • '||d.name,array[d.name],
 d.description||'. Managed referral desk; availability and provider credentials must be confirmed.',null::text,d.slot
 from private.managed_service_desks d where d.owner_id<>auth.uid() and private.verified_request_user()
 ) x
$$;
create or replace function private.send_direct_request_v1(request_id uuid,target uuid,kind text,note text,share boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare j public.jobs; recipient uuid; label text; saved uuid;
begin
 if not private.verified_request_user() then raise exception 'Verified account required'; end if;
 select * into j from public.jobs where id=request_id and customer_id=auth.uid() for update;
 if not found or j.status<>'open' then raise exception 'Choose an open request'; end if;
 if kind='business' then
 select p.owner_id,p.business_name into recipient,label from public.professionals p where p.id=target and p.status='approved'
 and exists(select 1 from storage.objects o where o.bucket_id='business-logos' and o.name=p.owner_id::text||'/'||p.id::text||'/logo');
 elsif kind='managed' then
 select owner_id,'MushaPros • '||name into recipient,label from private.managed_service_desks where id=target;
 end if;
 if char_length(coalesce(note,''))>1000 then raise exception 'Message is too long'; end if;
 if recipient is null or recipient=auth.uid() then raise exception 'Provider unavailable'; end if;
 insert into private.direct_service_requests(job_id,customer_id,recipient_id,target_id,target_kind,target_name,message,share_contact)
 values(j.id,auth.uid(),recipient,target,kind,label,coalesce(note,''),coalesce(share,false)) on conflict(job_id,target_kind,target_id) do nothing returning id into saved;
 if saved is null then select id into saved from private.direct_service_requests where job_id=j.id and target_id=target and target_kind=kind; end if;
 return saved;
end $$;
create or replace function private.direct_request_inbox_v1(workspace text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
 select s.id,s.target_name,s.status,s.created_at,j.title,j.status job_status,j.town_slug,j.urgency,j.budget_usd,s.message,
 case when workspace='pro' and s.share_contact then c.phone end customer_phone,
 case when workspace='pro' and s.share_contact then c.whatsapp end customer_whatsapp
 from private.direct_service_requests s join public.jobs j on j.id=s.job_id left join public.job_contacts c on c.job_id=j.id
 where private.verified_request_user() and ((workspace='customer' and s.customer_id=auth.uid())
 or (workspace='pro' and s.recipient_id=auth.uid() and (s.target_kind='managed' or exists(select 1 from public.professionals p where p.id=s.target_id and p.owner_id=auth.uid() and p.status='approved'))))
 order by s.created_at desc limit 100) x
$$;
create or replace function private.review_direct_request_v1(request_id uuid,new_status text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.verified_request_user() or new_status not in ('reviewed','declined') then raise exception 'Invalid action'; end if;
 update private.direct_service_requests s set status=new_status where s.id=request_id and s.recipient_id=auth.uid()
 and (s.target_kind='managed' or exists(select 1 from public.professionals p where p.id=s.target_id and p.owner_id=auth.uid() and p.status='approved'));
 if not found then raise exception 'Request unavailable'; end if;
end $$;
create or replace function private.save_business_contact_v1(business uuid,call_number text,wa_number text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.verified_request_user() or not exists(select 1 from public.professionals where id=business and owner_id=auth.uid() and status='approved') then raise exception 'Business unavailable'; end if;
 insert into private.business_contact_opt_in values(business,nullif(trim(call_number),''),nullif(trim(wa_number),''))
 on conflict(professional_id) do update set phone=excluded.phone,whatsapp=excluded.whatsapp;
end $$;
create or replace function private.business_contact_v1(request_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('professional_id',p.id,'phone',b.phone,'whatsapp',b.whatsapp)),'[]'::jsonb)
 from public.jobs j join public.lead_claims l on l.job_id=j.id join public.professionals p on p.id=l.professional_id
 join private.business_contact_opt_in b on b.professional_id=p.id
 where j.id=request_id and j.customer_id=auth.uid() and p.status='approved' and private.verified_request_user()
$$;
create or replace function private.own_business_contact_v1(business uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('phone',b.phone,'whatsapp',b.whatsapp) from private.business_contact_opt_in b
 join public.professionals p on p.id=b.professional_id where p.id=business and p.owner_id=auth.uid() and private.verified_request_user()),'{}'::jsonb)
$$;
create or replace function public.company_directory_v1() returns jsonb language sql security invoker set search_path='' as $$ select private.company_directory_v1() $$;
revoke all on function private.company_directory_v1(),public.company_directory_v1() from public,anon,authenticated;
grant execute on function private.company_directory_v1(),public.company_directory_v1() to authenticated;
create or replace function public.send_direct_request_v1(request_id uuid,target uuid,kind text,note text,share boolean) returns uuid language sql security invoker set search_path='' as $$ select private.send_direct_request_v1(request_id,target,kind,note,share) $$;
revoke all on function private.send_direct_request_v1(uuid,uuid,text,text,boolean),public.send_direct_request_v1(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function private.send_direct_request_v1(uuid,uuid,text,text,boolean),public.send_direct_request_v1(uuid,uuid,text,text,boolean) to authenticated;
create or replace function public.direct_request_inbox_v1(workspace text) returns jsonb language sql security invoker set search_path='' as $$ select private.direct_request_inbox_v1(workspace) $$;
revoke all on function private.direct_request_inbox_v1(text),public.direct_request_inbox_v1(text) from public,anon,authenticated;
grant execute on function private.direct_request_inbox_v1(text),public.direct_request_inbox_v1(text) to authenticated;
create or replace function public.review_direct_request_v1(request_id uuid,new_status text) returns void language sql security invoker set search_path='' as $$ select private.review_direct_request_v1(request_id,new_status) $$;
revoke all on function private.review_direct_request_v1(uuid,text),public.review_direct_request_v1(uuid,text) from public,anon,authenticated;
grant execute on function private.review_direct_request_v1(uuid,text),public.review_direct_request_v1(uuid,text) to authenticated;
create or replace function public.save_business_contact_v1(business uuid,call_number text,wa_number text) returns void language sql security invoker set search_path='' as $$ select private.save_business_contact_v1(business,call_number,wa_number) $$;
revoke all on function private.save_business_contact_v1(uuid,text,text),public.save_business_contact_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function private.save_business_contact_v1(uuid,text,text),public.save_business_contact_v1(uuid,text,text) to authenticated;
create or replace function public.business_contact_v1(request_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select private.business_contact_v1(request_id) $$;
revoke all on function private.business_contact_v1(uuid),public.business_contact_v1(uuid) from public,anon,authenticated;
grant execute on function private.business_contact_v1(uuid),public.business_contact_v1(uuid) to authenticated;
create or replace function public.own_business_contact_v1(business uuid) returns jsonb language sql security invoker set search_path='' as $$ select private.own_business_contact_v1(business) $$;
revoke all on function private.own_business_contact_v1(uuid),public.own_business_contact_v1(uuid) from public,anon,authenticated;
grant execute on function private.own_business_contact_v1(uuid),public.own_business_contact_v1(uuid) to authenticated;
commit;
