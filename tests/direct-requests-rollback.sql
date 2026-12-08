-- Run only against a staging database with all marketplace migrations installed.
begin;
do $$
declare
 customer uuid:=gen_random_uuid(); provider uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 pro uuid:=gen_random_uuid(); job uuid:=gen_random_uuid(); request uuid;
begin
 insert into auth.users(id,email_confirmed_at,is_anonymous) values(customer,now(),false),(provider,now(),false),(stranger,now(),false);
 insert into public.profiles(id) values(customer),(provider),(stranger) on conflict do nothing;
 insert into public.professionals(id,owner_id,business_name,status) values(pro,provider,'Direct QA business','approved');
 insert into storage.objects(bucket_id,name) values('business-logos',provider::text||'/'||pro::text||'/logo');
 insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency)
 values(job,customer,'Blocked drains','QA request for direct referrals','local','harare-harare-harare','blocked-drains',50,'Today');
 insert into public.lead_claims(job_id,owner_id,professional_id) values(job,provider,pro);
 perform set_config('request.jwt.claim.sub',provider::text,true);
 set local role authenticated;
 perform public.save_business_contact_v1(pro,'+263771234567','+263771234568');
 perform set_config('request.jwt.claim.sub',customer::text,true);
 if not exists(select 1 from jsonb_array_elements(public.company_directory_v1()) x where x->>'id'=pro::text) then raise exception 'Directory listing missing'; end if;
 if not exists(select 1 from storage.objects where bucket_id='business-logos' and name=provider::text||'/'||pro::text||'/logo') then raise exception 'Approved logo not accessible'; end if;
 if jsonb_array_length(public.business_contact_v1(job))<>1 then raise exception 'Claim contact missing'; end if;
 request:=public.send_direct_request_v1(job,pro,'business','QA note',false);
 if public.send_direct_request_v1(job,pro,'business','QA note',false)<>request then raise exception 'Duplicate direct request'; end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if jsonb_array_length(public.business_contact_v1(job))<>0 then raise exception 'Contact exposed to unrelated account'; end if;
 if jsonb_array_length(public.direct_request_inbox_v1('pro'))<>0 then raise exception 'Inbox exposed to unrelated account'; end if;
 begin
  perform public.send_direct_request_v1(job,pro,'business','Unauthorized',false);
  raise exception 'Unauthorized submission succeeded';
 exception when raise_exception then if sqlerrm<>'Choose an open request' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',provider::text,true);
 if not exists(select 1 from jsonb_array_elements(public.direct_request_inbox_v1('pro')) x where x->>'id'=request::text and x->>'customer_phone' is null) then raise exception 'Recipient inbox or consent failed'; end if;
 perform public.review_direct_request_v1(request,'reviewed');
 perform set_config('request.jwt.claim.sub',customer::text,true);
 if not exists(select 1 from jsonb_array_elements(public.direct_request_inbox_v1('customer')) x where x->>'id'=request::text and x->>'status'='reviewed') then raise exception 'Review status missing'; end if;
 perform public.close_customer_request(job);
 begin
  perform public.send_direct_request_v1(job,pro,'business','Closed',false);
  raise exception 'Closed request accepted';
 exception when raise_exception then if sqlerrm<>'Choose an open request' then raise; end if; end;
 reset role;
end $$;
rollback;
