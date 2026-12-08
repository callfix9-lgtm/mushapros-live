-- Server-side keyset pagination for the professional queue.
create index if not exists market_jobs_open_queue on public.jobs(created_at desc,id desc) where status='open';
create index if not exists market_jobs_assigned_queue on public.jobs(assigned_professional_id,created_at desc,id desc) where status in ('assigned','completed');
create index if not exists market_claims_business_job on public.lead_claims(professional_id,job_id);
create index if not exists market_quotes_business_job on public.quotes(professional_id,job_id);
create or replace function private.market_queue_page_v1(business uuid, queue_view text, queue_filter text, search_term text, before_created timestamptz, before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if not private.verified_request_user() or not exists(select 1 from public.professionals p where p.id=business and p.owner_id=actor and p.status='approved') then raise exception 'Access denied' using errcode='42501'; end if;
 if queue_view not in ('leads','jobs') or queue_filter not in ('all','available','claimed','quoted','assigned','completed') then raise exception 'Invalid queue'; end if;
 with eligible as (
 select j.id,j.title,j.service_slug,j.requested_service,j.status,j.work_mode,j.town_slug,j.budget_usd,j.urgency,j.created_at,j.claimed_count,
 (lc.job_id is not null) claimed,q.status quote_status,q.amount quote_amount
 from public.jobs j
 left join public.lead_claims lc on lc.job_id=j.id and lc.owner_id=actor and lc.professional_id=business
 left join public.quotes q on q.job_id=j.id and q.professional_id=business
 left join public.request_towns t on t.slug=j.town_slug
 where j.customer_id<>actor
 and ((queue_view='jobs' and j.assigned_professional_id=business and j.status in ('assigned','completed'))
 or (queue_view='leads' and (lc.job_id is not null or j.assigned_professional_id=business or (j.status='open' and exists(
 select 1 from public.lead_preferences pref where pref.professional_id=business and private.service_matches(j.service_slug,pref.service_slug,j.work_mode='remote') and pref.coverage=coalesce(j.town_slug,''))))))
 and (queue_filter='all' or (queue_filter='available' and j.status='open' and j.claimed_count<5 and lc.job_id is null and q.job_id is null)
 or (queue_filter='claimed' and lc.job_id is not null) or (queue_filter='quoted' and q.job_id is not null)
 or (queue_filter='assigned' and j.status='assigned') or (queue_filter='completed' and j.status='completed'))
 and (coalesce(trim(search_term),'')='' or strpos(lower(concat_ws(' ',j.title,j.requested_service,j.service_slug,j.town_slug,t.label)),lower(trim(left(search_term,100))))>0)
 and (before_created is null or (j.created_at,j.id)<(before_created,before_id))
 order by j.created_at desc,j.id desc limit 31
 )
 select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc,e.id desc),'[]'::jsonb) into result from eligible e;
 return result;
end $$;
create or replace function public.market_queue_page_v1(business uuid, queue_view text, queue_filter text, search_term text, before_created timestamptz, before_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$ select private.market_queue_page_v1(business,queue_view,queue_filter,search_term,before_created,before_id) $$;
revoke all on function private.market_queue_page_v1(uuid,text,text,text,timestamptz,uuid),public.market_queue_page_v1(uuid,text,text,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function private.market_queue_page_v1(uuid,text,text,text,timestamptz,uuid),public.market_queue_page_v1(uuid,text,text,text,timestamptz,uuid) to authenticated;
