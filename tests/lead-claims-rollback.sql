-- Exercise retries and the final slot without retaining fixtures.
begin;
do $$
declare
  customer uuid:=gen_random_uuid();
  lead uuid:=gen_random_uuid();
  member uuid;
  business uuid;
  first_member uuid;
  first_business uuid;
begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(customer,now(),false);
  insert into public.profiles(id) values(customer);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency)
    values(lead,customer,'Blocked drains','QA lead capacity','local','harare-harare-harare','blocked-drains',40,'Today');
  reset role;
  for slot in 1..6 loop
    member:=gen_random_uuid();business:=gen_random_uuid();
    insert into auth.users(id,email_confirmed_at,is_anonymous) values(member,now(),false);
    insert into public.profiles(id) values(member) on conflict do nothing;
    insert into public.professionals(id,owner_id,business_name,status) values(business,member,'QA business','approved');
    insert into public.lead_preferences values(business,'group-plumbing-and-drainage','harare-harare-harare');
    perform set_config('request.jwt.claim.sub',member::text,true);
    set local role authenticated;
    if slot<=5 then
      if public.claim_market_lead(lead,business)<>slot or public.claim_market_lead(lead,business)<>slot
        then raise exception 'Claim or retry number did not match'; end if;
      if (select count(*) from public.lead_claims where job_id=lead)<>1
        then raise exception 'Another owner claim is visible'; end if;
      if slot=1 then first_member:=member;first_business:=business;end if;
    else
      begin
        perform public.claim_market_lead(lead,business);
        raise exception 'A sixth owner claimed the lead';
      exception when raise_exception then
        if sqlerrm<>'This lead is full' then raise;end if;
      end;
      begin
        insert into public.quotes(job_id,professional_id,amount,message) values(lead,business,45,'QA full lead quote');
        raise exception 'A sixth owner quoted the lead';
      exception when raise_exception then
        if sqlerrm<>'This lead is full' then raise;end if;
      end;
    end if;
    reset role;
  end loop;
  perform set_config('request.jwt.claim.sub',first_member::text,true);
  set local role authenticated;
  insert into public.quotes(job_id,professional_id,amount,message) values(lead,first_business,45,'Claimed business quotation');
  if (select claimed_count from public.jobs where id=lead)<>5 then raise exception 'Quoting changed capacity';end if;
  if (select balance from public.credit_wallets where professional_id=first_business)<>6 then raise exception 'Free claim used credits';end if;
  reset role;
end
$$;
rollback;
