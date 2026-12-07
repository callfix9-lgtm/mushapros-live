-- Read historical requests only when the signed-in, verified, approved business
-- owns a reservation for that request. Keep all existing job policies in place.
begin;
create policy own_claimed_job_history on public.jobs for select to authenticated using (
  (select private.verified_request_user())
  and exists (
    select 1 from public.lead_claims c
    join public.professionals p on p.id=c.professional_id
    where c.job_id=jobs.id and c.owner_id=(select auth.uid())
      and p.owner_id=(select auth.uid()) and p.status='approved'
  )
);
commit;
