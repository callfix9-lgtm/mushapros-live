begin;
do $$
declare customer uuid:=gen_random_uuid(); provider uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); pro uuid:=gen_random_uuid(); first_page jsonb; next_page jsonb; tail jsonb; j uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email_confirmed_at,is_anonymous) values(customer,now(),false),(provider,now(),false),(stranger,now(),false);
 insert into public.profiles(id) values(customer),(provider),(stranger) on conflict do nothing;
 insert into public.professionals(id,owner_id,business_name,status) values(pro,provider,'Queue QA','approved');
 insert into public.lead_preferences values(pro,'blocked-drains','harare-harare-harare');
 insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency)
 select gen_random_uuid(),customer,'Blocked drains','Queue test fixture','local','harare-harare-harare','blocked-drains',50,'Today' from generate_series(1,35);
 insert into public.jobs(id,customer_id,title,description,work_mode,town_slug,service_slug,budget_usd,urgency) values(j,customer,'Blocked drains','Unmatched town fixture','local','bulawayo-bulawayo-bulawayo','blocked-drains',50,'Today');
 perform set_config('request.jwt.claim.sub',provider::text,true);
 set local role authenticated;
 first_page:=public.market_queue_page_v1(pro,'leads','available','blocked drains',null,null);
 if jsonb_array_length(first_page)<>31 then raise exception 'Wrong first page size'; end if;
 tail:=first_page->29;
 next_page:=public.market_queue_page_v1(pro,'leads','available','blocked drains',(tail->>'created_at')::timestamptz,(tail->>'id')::uuid);
 if jsonb_array_length(next_page)<5 or exists(select 1 from jsonb_array_elements(next_page) n join jsonb_array_elements(first_page - 30) f on n->>'id'=f->>'id') then raise exception 'Cursor duplicate or missing jobs'; end if;
 if exists(select 1 from jsonb_array_elements(first_page||next_page) x where x->>'id'=j::text) then raise exception 'Unmatched town exposed'; end if;
 if jsonb_array_length(public.market_queue_page_v1(pro,'leads','available','no such service xyz987',null,null))<>0 then raise exception 'Search filter failed'; end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 begin
 perform public.market_queue_page_v1(pro,'leads','all','',null,null);
 raise exception 'Unauthorized access';
 exception when insufficient_privilege then null; end;
 reset role;
end $$;
rollback;