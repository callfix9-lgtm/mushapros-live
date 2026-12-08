-- Apply after lead-intake-and-unlock.sql. Store only the job reference on the notice.
begin;
alter table public.notifications add column lead_id uuid references public.jobs(id) on delete set null;

create or replace function private.notify_matching_professionals() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.notifications(recipient_id,title,body,lead_id)
  select distinct p.owner_id,'New matching request',new.title,new.id
  from public.professionals p join public.lead_preferences pref on pref.professional_id=p.id
  where p.status='approved' and p.owner_id<>new.customer_id
    and private.service_matches(new.service_slug,pref.service_slug,new.work_mode='remote')
    and pref.coverage=coalesce(new.town_slug,'');
  return new;
end
$$;
revoke all on function private.notify_matching_professionals() from public,anon,authenticated;

create or replace function private.market_email_preview(address text) returns text
language sql immutable set search_path='' as $$
  select case when address ~ '^[^@[:space:]]+@[^@[:space:]]+$'
    then (case when length(split_part(address,'@',1))>1 then left(address,1) else '' end)
      ||'***@***'||coalesce(substring(split_part(address,'@',2) from '[.][A-Za-z]{2,24}$'),'') end
$$;

create or replace function private.market_phone_preview(phone text) returns text
language sql immutable set search_path='' as $$
  select case when length(n)>=7 then (case when trim(phone) like '+%' then '+' else '' end)
    ||left(n,3)||' *** ****' end
  from (select regexp_replace(phone,'[^0-9]','','g') n) as digits
$$;
commit;
