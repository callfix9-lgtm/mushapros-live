-- SQL integration checks. Run only inside this rollback transaction.
begin;
do $$
declare
  customer uuid:=gen_random_uuid(); provider uuid:=gen_random_uuid(); professional uuid:=gen_random_uuid(); job uuid:=gen_random_uuid(); offer uuid:=gen_random_uuid(); live_job uuid:=gen_random_uuid(); wrong_town_job uuid:=gen_random_uuid();
begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(customer,now(),false),(provider,now(),false);
  insert into public.profiles(id) values(customer),(provider) on conflict do nothing;
  insert into public.professionals(id,owner_id,business_name,status) values(professional,provider,'Rollback QA','approved');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency)
    values(job,customer,'Blocked drains','Rollback verification','local','harare-harare-harare','blocked-drains',50,'Today');
  if not exists(select from public.jobs where id=job) then raise exception 'Missing owner request'; end if;
  perform set_config('request.jwt.claim.sub',provider::text,true);
  if exists(select from public.jobs where id=job) then raise exception 'Unmatched request visible'; end if;
  if (select balance from public.credit_wallets where professional_id=professional)<>6 then raise exception 'Starter balance incorrect'; end if;
  if public.claim_beta_credits(professional,'Starter')<>12 or public.claim_beta_credits(professional,'Starter')<>12 then raise exception 'Free redemption incorrect'; end if;
  if (select count(*) from public.credit_transactions where professional_id=professional)<>2 then raise exception 'Duplicate ledger row'; end if;
  insert into public.lead_preferences values(professional,'blocked-drains','harare-harare-harare');
  if not exists(select from public.jobs where id=job) then raise exception 'Eligible request missing'; end if;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency)
    values(live_job,customer,'Blocked drains','Rollback matching notice','local','harare-harare-harare','blocked-drains',60,'Today'),
          (wrong_town_job,customer,'Blocked drains','Rollback unrelated location','local','bulawayo-bulawayo-bulawayo','blocked-drains',60,'Today');
  if exists(select from public.notifications where recipient_id=provider) then raise exception 'Matching notice exposed to another account'; end if;
  perform set_config('request.jwt.claim.sub',provider::text,true);
  if not exists(select from public.jobs where id=live_job)
     or exists(select from public.jobs where id=wrong_town_job)
     or (select count(*) from public.notifications where recipient_id=provider and title='New matching request')<>1
    then raise exception 'Live matching notification failed'; end if;
  insert into public.quotes(id,job_id,professional_id,amount,message) values(offer,job,professional,49,'Rollback quote');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  reset role;
  for sequence_number in 2..6 loop
    declare next_user uuid:=gen_random_uuid(); next_pro uuid:=gen_random_uuid();
    begin
      insert into auth.users(id,email_confirmed_at,is_anonymous) values(next_user,now(),false);
      insert into public.profiles(id) values(next_user) on conflict do nothing;
      insert into public.professionals(id,owner_id,business_name,status) values(next_pro,next_user,'Rollback provider','approved');
      perform set_config('request.jwt.claim.sub',next_user::text,true);
      set local role authenticated;
      insert into public.lead_preferences values(next_pro,'blocked-drains','harare-harare-harare');
      begin
        insert into public.quotes(job_id,professional_id,amount,message) values(job,next_pro,50,'Rollback quotation');
        if sequence_number=6 then raise exception 'Cap missing'; end if;
      exception when raise_exception then
        if sequence_number<>6 or sqlerrm<>'This request has five quotations' then raise; end if;
      end;
      reset role;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  if (select count(*) from public.quotes where job_id=job)<>5 then raise exception 'Comparison count incorrect'; end if;
  perform public.select_market_quote(offer);
  if not exists(select from public.jobs where id=job and status='assigned') or not exists(select from public.notifications where recipient_id=customer) then raise exception 'Assignment verification failed'; end if;
  perform set_config('request.jwt.claim.sub',provider::text,true);
  if not exists(select from public.jobs where id=job and status='assigned') or not exists(select from public.notifications where recipient_id=provider) then raise exception 'Professional notification or tracking failed'; end if;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform public.complete_market_job(job);
  perform public.complete_market_job(job);
  perform set_config('request.jwt.claim.sub',provider::text,true);
  if not exists(select from public.jobs where id=job and status='completed') then raise exception 'Completion missing'; end if;
  reset role;
end $$;
do $$
declare account uuid:=gen_random_uuid(); app uuid:=gen_random_uuid();
  payload jsonb:='{"business_name":"QA rollback","services":["Plumber"],"city":"Harare","about":"Approval flow verification"}';
begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(account,now(),false);
  perform set_config('request.jwt.claim.sub',account::text,true);
  set local role authenticated;
  perform public.submit_business_application(app,payload);
  perform public.submit_business_application(app,payload);
  if (select count(*) from public.professionals where id=app and status='pending')<>1
    or (select count(*) from public.business_applications where professional_id=app and services=array['Plumber'])<>1
    or (select balance from public.credit_wallets where professional_id=app)<>6
    then raise exception 'Business application verification failed'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if exists(select from public.business_applications where professional_id=app)
    then raise exception 'Application visible outside the owner account'; end if;
  reset role;
end $$;
rollback;
