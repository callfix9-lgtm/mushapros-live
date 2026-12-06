-- Launch claims never create a payment. One redemption per account and tier.
create table public.beta_credit_claims (
  owner_id uuid not null references public.profiles,
  package text not null check(package in ('Starter','Growth','Pro','Business')),
  professional_id uuid not null references public.professionals,
  primary key(owner_id,package)
);
alter table public.beta_credit_claims enable row level security;
revoke all on public.beta_credit_claims from public,anon,authenticated;
grant select on public.beta_credit_claims to authenticated;
create policy read_own_beta_claims on public.beta_credit_claims for select to authenticated using(owner_id=(select auth.uid()));

create function private.claim_beta_credits(business uuid, tier text) returns integer language plpgsql security definer set search_path='' as $$
declare credits integer; remaining integer;
begin
  credits:=case tier when 'Starter' then 6 when 'Growth' then 15 when 'Pro' then 35 when 'Business' then 80 end;
  if credits is null or not private.verified_request_user() or not exists (
    select from public.professionals where id=business and owner_id=auth.uid() and status in ('approved','pending')
  ) then raise exception 'A verified business account is required'; end if;
  select balance into strict remaining from public.credit_wallets where professional_id=business for update;
  insert into public.beta_credit_claims values(auth.uid(),tier,business) on conflict(owner_id,package) do nothing;
  if found then
    update public.credit_wallets set balance=balance+credits where professional_id=business returning balance into remaining;
    insert into public.credit_transactions(professional_id,delta,reason) values(business,credits,'Free beta · '||tier);
  end if;
  return remaining;
end $$;
create function public.claim_beta_credits(business uuid,tier text) returns integer language sql security invoker set search_path='' as $$
  select private.claim_beta_credits(business,tier)
$$;
revoke all on function private.claim_beta_credits(uuid,text),public.claim_beta_credits(uuid,text) from public,anon;
grant execute on function private.claim_beta_credits(uuid,text),public.claim_beta_credits(uuid,text) to authenticated;
