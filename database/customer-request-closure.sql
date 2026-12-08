-- Customer-controlled closure without requiring a quotation.
begin;
alter table public.jobs add column if not exists customer_closed_at timestamptz;
create or replace function public.close_customer_request(request_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare j public.jobs;
begin
 if auth.uid() is null or not private.verified_request_user() then
   raise exception 'Verified customer required';
 end if;
 select * into j from public.jobs where id=request_id and customer_id=auth.uid() for update;
 if not found then raise exception 'Request unavailable'; end if;
 if j.customer_closed_at is not null then return; end if;
 if j.status <> 'open' then raise exception 'Only open requests can be closed here'; end if;
 update public.jobs set status='cancelled', customer_closed_at=now() where id=j.id;
end;
$$;
revoke all on function public.close_customer_request(uuid) from public,anon;
grant execute on function public.close_customer_request(uuid) to authenticated;
commit;
