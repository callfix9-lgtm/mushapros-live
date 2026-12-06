-- Exercise published request scopes and application defaults without retaining test records.
begin;
do $$
declare
  customer uuid:=gen_random_uuid();
  plumber uuid:=gen_random_uuid();
  cleaner uuid:=gen_random_uuid();
  plumber_profile uuid:=gen_random_uuid();
  cleaner_profile uuid:=gen_random_uuid();
  contractor_job uuid:=gen_random_uuid();
  drain_job uuid:=gen_random_uuid();
  remote_job uuid:=gen_random_uuid();
  custom_job uuid:=gen_random_uuid();
begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(customer,now(),false),(plumber,now(),false),(cleaner,now(),false);
  insert into public.profiles(id) values(customer);
  perform set_config('request.jwt.claim.sub',plumber::text,true);
  set local role authenticated;
  perform public.submit_business_application(plumber_profile,'{"business_name":"QA Plumber","services":["Plumber"],"city":"Harare","work_mode":"On-site / local"}');
  if not exists(select from public.lead_preferences where professional_id=plumber_profile and service_slug='group-plumbing-and-drainage' and coverage='harare-harare-harare')
    then raise exception 'Plumbing application did not create its local preference'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',cleaner::text,true);
  set local role authenticated;
  perform public.submit_business_application(cleaner_profile,'{"business_name":"QA Cleaner","services":["Cleaner"],"city":"Harare","work_mode":"On-site / local"}');
  reset role;
  update public.professionals set status='approved' where id in (plumber_profile,cleaner_profile);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency,requested_service)
    values(contractor_job,customer,'General contractor','QA mixed renovation work','local','harare-harare-harare','group-contractor',50,'Today',null),
          (drain_job,customer,'Blocked drains','QA blocked drains','local','harare-harare-harare','blocked-drains',50,'Today',null),
          (remote_job,customer,'General contractor','QA remote design work','remote',null,'group-contractor',50,'Today',null),
          (custom_job,customer,'Other service','QA unlisted service','local','harare-harare-harare','other-service',50,'Today','Piano moving and tuning');
  perform set_config('request.jwt.claim.sub',cleaner::text,true);
  if exists(select from public.jobs where id in (contractor_job,drain_job,remote_job,custom_job))
    then raise exception 'Unrelated professional received a job'; end if;
  perform set_config('request.jwt.claim.sub',plumber::text,true);
  if (select count(*) from public.jobs where id in(contractor_job,drain_job))<>2
     or exists(select from public.jobs where id in(remote_job,custom_job))
     or (select count(*) from public.notifications where recipient_id=plumber and title='New matching request')<>2
    then raise exception 'Trade matching or delivery failed'; end if;
  insert into public.quotes(job_id,professional_id,amount,message) values(contractor_job,plumber_profile,45,'QA contractor quotation');
  insert into public.lead_preferences values(plumber_profile,'other-service','harare-harare-harare');
  if not exists(select from public.jobs where id=custom_job and requested_service='Piano moving and tuning')
    then raise exception 'Custom service was unavailable to an opted-in provider'; end if;
  reset role;
end $$;
rollback;
