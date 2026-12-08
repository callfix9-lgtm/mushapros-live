-- Apply to the website Supabase project after its existing marketplace/staff migrations.
-- Existing staff RPCs, roles, RLS policies and financial balances remain intact.
begin;

create function private.portal_staff_role() returns text
language sql stable security definer set search_path='' as $$
  select s.role from public.staff_members s
  join auth.users u on u.id=s.user_id
  where s.user_id=(select auth.uid()) and s.active and u.email_confirmed_at is not null
$$;

create function private.portal_staff_read(section text, offset_rows integer, search_text text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor_role text := private.portal_staff_role();
  result jsonb;
  term text := coalesce(search_text,'');
begin
  if actor_role is null then raise exception 'Access denied' using errcode='42501'; end if;
  if offset_rows is null or offset_rows < 0 or length(term)>150 then raise exception 'Invalid filter'; end if;

  if section='overview' then
    if actor_role='super_admin' then
      return private.staff_market_statistics() - 'unanswered_queue';
    elsif actor_role='finance' then
      return jsonb_build_object('payments_pending',(select count(*) from public.payment_submissions where status='pending'));
    else
      return jsonb_build_object(
        'open_jobs',(select count(*) from public.jobs where status in ('open','quoted')),
        'unanswered_jobs',(select count(*) from public.jobs j where j.status in ('open','quoted')
          and not exists(select 1 from public.quotes q where q.job_id=j.id))
      );
    end if;
  elsif section in ('customers','professionals','applications','requests','unanswered','quotes')
      and actor_role in ('super_admin','admin','support') then
    if section='customers' then
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select u.id,p.full_name,u.email,p.phone,u.created_at,u.email_confirmed_at
        from auth.users u left join public.profiles p on p.id=u.id
        where coalesce(u.raw_user_meta_data->>'account_type','customer')<>'pro'
          and not exists(select 1 from public.staff_members s where s.user_id=u.id)
          and not exists(select 1 from public.professionals b where b.owner_id=u.id)
          and (term='' or strpos(lower(concat_ws(' ',p.full_name,u.email,p.phone)),lower(term))>0)
        order by u.created_at desc,u.id limit 25 offset offset_rows
      ) x;
    elsif section in ('professionals','applications') then
      if section='applications' and actor_role='support' then raise exception 'Access denied' using errcode='42501'; end if;
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select p.id,p.business_name,p.status,p.created_at,a.city,a.services,
          case when section='applications' then a.coverage end as coverage,
          case when section='applications' then a.about end as about,
          case when section='applications' then a.experience end as experience
        from public.professionals p left join public.business_applications a on a.professional_id=p.id
        where (section='professionals' or (p.status='pending' and a.professional_id is not null))
          and (term='' or strpos(lower(concat_ws(' ',p.business_name,a.city)),lower(term))>0)
        order by p.created_at desc,p.id limit 25 offset offset_rows
      ) x;
    elsif section in ('requests','unanswered') then
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select j.id,coalesce(j.requested_service,j.title) title,j.status,j.created_at,j.urgency,j.budget_usd,
          case when j.work_mode='remote' then 'Remote' else t.label end as location,
          f.full_name customer_name,coalesce(c.phone,f.phone) phone,j.claimed_count,j.description,
          (select count(*) from public.quotes q where q.job_id=j.id) quote_count,
          (select coalesce(jsonb_agg(row_to_json(n) order by n.created_at desc),'[]'::jsonb)
             from (select note,created_at from private.staff_job_followups n where n.job_id=j.id
                   order by created_at desc limit 10) n) followups
        from public.jobs j left join public.profiles f on f.id=j.customer_id
        left join public.job_contacts c on c.job_id=j.id left join public.request_towns t on t.slug=j.town_slug
        where (section='requests' or (j.status in ('open','quoted') and not exists (
          select 1 from public.quotes q where q.job_id=j.id)))
          and (term='' or strpos(lower(concat_ws(' ',j.title,j.requested_service,t.label,f.full_name)),lower(term))>0)
        order by j.created_at desc,j.id limit 25 offset offset_rows
      ) x;
    else
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select q.id,coalesce(j.requested_service,j.title) title,p.business_name,q.amount,q.currency,
          q.status,q.created_at,q.message
        from public.quotes q join public.jobs j on j.id=q.job_id
        join public.professionals p on p.id=q.professional_id
        where term='' or strpos(lower(concat_ws(' ',j.title,j.requested_service,p.business_name)),lower(term))>0
        order by q.created_at desc,q.id limit 25 offset offset_rows
      ) x;
    end if;
  elsif section in ('payments','credits') and actor_role in ('super_admin','finance') then
    if section='payments' then
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select s.id,p.business_name,s.amount,s.currency,s.status,s.proof_path,s.created_at
        from public.payment_submissions s join public.professionals p on p.id=s.professional_id
        where term='' or strpos(lower(concat_ws(' ',p.business_name,s.status)),lower(term))>0
        order by s.created_at desc,s.id limit 25 offset offset_rows
      ) x;
    else
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select t.id,p.business_name,t.delta,t.reason,t.created_at
        from public.credit_transactions t join public.professionals p on p.id=t.professional_id
        where term='' or strpos(lower(concat_ws(' ',p.business_name,t.reason)),lower(term))>0
        order by t.created_at desc,t.id limit 25 offset offset_rows
      ) x;
    end if;
  elsif actor_role='super_admin' then
    if section='reports' then return private.staff_operations('monthly',0,''); end if;
    if section='permissions' then
      select jsonb_agg(to_jsonb(x) order by x.id) into result from (
        select s.user_id id,s.role,s.active,u.email
        from public.staff_members s join auth.users u on u.id=s.user_id
        where term='' or strpos(lower(concat_ws(' ',u.email,s.role)),lower(term))>0
        order by s.user_id limit 25 offset offset_rows
      ) x;
    elsif section='audit' then
      select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) into result from (
        select id,actor_id,action,entity_type,entity_id,created_at
        from public.audit_logs
        where term='' or strpos(lower(concat_ws(' ',action,entity_type)),lower(term))>0
        order by created_at desc,id limit 25 offset offset_rows
      ) x;
    else
      raise exception 'Unknown staff section' using errcode='22023';
    end if;
  else
    raise exception 'Access denied' using errcode='42501';
  end if;
  return coalesce(result,'[]'::jsonb);
end
$$;

create function private.portal_staff_action(operation text,target uuid,decision text,note text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor_role text := private.portal_staff_role();
  actor uuid := auth.uid();
  entity text;
  account uuid;
  changed uuid;
  clean_note text := coalesce(trim(note),'');
begin
  if actor_role is null then raise exception 'Access denied' using errcode='42501'; end if;
  if operation='application' and actor_role in ('super_admin','admin') then
    entity := 'professional';
    if decision is null or decision not in ('approved','rejected') or length(clean_note)>1000
       or (decision='rejected' and length(clean_note)<3) then raise exception 'Enter a valid decision and reason'; end if;
    if actor_role='super_admin' then
      perform private.staff_review_business(target,decision,clean_note);
    else
      update public.professionals p set status=decision
      where p.id=target and p.status='pending' and exists (
        select 1 from public.business_applications a where a.professional_id=p.id
      ) returning p.owner_id into account;
      if account is null then raise exception 'Application is missing or already reviewed'; end if;
      insert into public.business_review_log(professional_id,reviewer,decision,reason)
      values(target,actor,decision,clean_note);
      insert into public.notifications(recipient_id,title,body) values(account,'Business application '||decision,
        case when decision='approved' then 'Your business is approved. Matching leads are now available.'
             else 'Your business application was rejected: '||clean_note end);
    end if;
  elsif operation='followup' and actor_role in ('super_admin','admin','support') then
    entity := 'job';
    if length(clean_note) not between 3 and 1000 then raise exception 'Enter a valid follow-up note'; end if;
    insert into private.staff_job_followups(job_id,actor_id,note) values(target,actor,clean_note);
  elsif operation='payment' and actor_role in ('super_admin','finance') then
    entity := 'payment';
    if decision is null or decision not in ('approved','rejected') then raise exception 'Enter a valid decision'; end if;
    update public.payment_submissions s set status=decision
      where s.id=target and s.status='pending' and (decision='rejected' or exists (
        select 1 from storage.objects o where o.bucket_id='payment-proofs' and o.name=s.proof_path
      )) returning s.id into changed;
    if changed is null then raise exception 'Payment already reviewed, missing, or has no proof'; end if;
  elsif operation='permission' and actor_role='super_admin' then
    entity := 'staff_member';
    if target=actor or decision is null or decision not in ('admin','finance','support','deactivate')
      then raise exception 'Enter a valid staff role'; end if;
    if decision='deactivate' then
      update public.staff_members s set active=false where s.user_id=target and s.role<>'super_admin'
      returning s.user_id into changed;
    else
      insert into public.staff_members as s(user_id,role,active)
      select u.id,decision,true from auth.users u
      join public.profiles p on p.id=u.id where u.id=target and u.email_confirmed_at is not null
      on conflict (user_id) do update set role=excluded.role,active=true where s.role<>'super_admin'
      returning s.user_id into changed;
    end if;
    if changed is null then raise exception 'Only verified non-super-administrator accounts can be managed here'; end if;
  else
    raise exception 'Access denied' using errcode='42501';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id)
  values(actor,operation||coalesce('.'||decision,''),entity,target);
end
$$;

create function private.portal_can_read_proof(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.portal_staff_role() in ('super_admin','finance') and exists (
    select 1 from public.payment_submissions s where s.proof_path=path
  )
$$;

create function public.portal_staff_role() returns text
language sql stable security invoker set search_path='' as $$ select private.portal_staff_role() $$;
create function public.portal_staff_read(section text, offset_rows integer default 0, search_text text default '')
returns jsonb language sql stable security invoker set search_path='' as $$
  select private.portal_staff_read(section,offset_rows,search_text)
$$;
create function public.portal_staff_action(operation text, target uuid, decision text default null, note text default null)
returns void language sql security invoker set search_path='' as $$
  select private.portal_staff_action(operation,target,decision,note)
$$;

revoke all on function private.portal_staff_role(),private.portal_staff_read(text,integer,text),
  private.portal_staff_action(text,uuid,text,text),private.portal_can_read_proof(text),
  public.portal_staff_role(),public.portal_staff_read(text,integer,text),public.portal_staff_action(text,uuid,text,text)
  from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.portal_staff_role(),private.portal_staff_read(text,integer,text),
  private.portal_staff_action(text,uuid,text,text),private.portal_can_read_proof(text),
  public.portal_staff_role(),public.portal_staff_read(text,integer,text),public.portal_staff_action(text,uuid,text,text)
  to authenticated;

insert into storage.buckets(id,name,public) values('payment-proofs','payment-proofs',false)
on conflict (id) do nothing;
create policy staff_portal_proof_read on storage.objects for select to authenticated using (
  bucket_id='payment-proofs' and private.portal_can_read_proof(name)
);
commit;
