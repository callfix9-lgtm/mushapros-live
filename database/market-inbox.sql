-- Requires lead-intake-and-unlock.sql for consent-aware display names.
begin;

create table private.market_inbox_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seen_at timestamptz not null,
  seen_message uuid not null,
  primary key(conversation_id,user_id)
);
alter table private.market_inbox_reads enable row level security;
revoke all on private.market_inbox_reads from public,anon,authenticated;

create index if not exists marketplace_messages_inbox_order
  on public.messages(conversation_id,created_at desc,id desc);

create function private.market_inbox_participants(workspace text)
returns table(thread uuid,job uuid,peer text,title text,opened timestamptz)
language sql stable security definer set search_path='' as $$
  select c.id,j.id,case when workspace='customer' then p.business_name
    else coalesce(case when contact.share_with_claimants and exists(
      select 1 from public.lead_claims claim where claim.job_id=j.id and claim.professional_id=p.id
        and claim.owner_id=(select auth.uid())
    ) then contact.contact_name end,'Customer') end,
    coalesce(j.requested_service,j.title),c.created_at
  from public.conversations c join public.jobs j on j.id=c.job_id
  join public.professionals p on p.id=c.professional_id
  left join public.job_contacts contact on contact.job_id=j.id
  where (select private.verified_request_user()) and (
    (workspace='customer' and j.customer_id=(select auth.uid())) or
    (workspace='pro' and p.owner_id=(select auth.uid()) and p.status='approved')
  )
$$;

create function private.market_inbox(workspace text) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.updated_at desc,x.id),'[]'::jsonb)
  from (
    select t.thread id,t.job job_id,t.peer,t.title,coalesce(latest.created_at,t.opened) updated_at,
      left(latest.body,180) last_message, latest.sender_id=(select auth.uid()) last_mine,
      (select count(*) from public.messages m
        where m.conversation_id=t.thread and m.sender_id<>(select auth.uid())
          and (r.seen_at is null or (m.created_at,m.id)>(r.seen_at,r.seen_message))) unread
    from private.market_inbox_participants(workspace) t
    left join private.market_inbox_reads r on r.conversation_id=t.thread and r.user_id=(select auth.uid())
    left join lateral (
      select m.body,m.sender_id,m.created_at,m.id from public.messages m where m.conversation_id=t.thread
      order by m.created_at desc,m.id desc limit 1
    ) latest on true
    order by updated_at desc,id limit 50
  ) x
$$;

create function private.market_inbox_unread(workspace text) returns integer
language sql stable security definer set search_path='' as $$
  select count(*)::integer
  from private.market_inbox_participants(workspace) t
  join public.messages m on m.conversation_id=t.thread
  left join private.market_inbox_reads r on r.conversation_id=t.thread and r.user_id=(select auth.uid())
  where m.sender_id<>(select auth.uid()) and (r.seen_at is null or (m.created_at,m.id)>(r.seen_at,r.seen_message))
$$;

create function private.market_inbox_mark_read(workspace text,thread_id uuid,through_message uuid)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if not exists(select 1 from private.market_inbox_participants(workspace) t where t.thread=thread_id)
    then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  insert into private.market_inbox_reads as r(conversation_id,user_id,seen_at,seen_message)
  select m.conversation_id,actor,m.created_at,m.id
  from public.messages m where m.id=through_message and m.conversation_id=thread_id and m.sender_id<>actor
  on conflict(conversation_id,user_id) do update set seen_at=excluded.seen_at,seen_message=excluded.seen_message
  where (r.seen_at,r.seen_message)<(excluded.seen_at,excluded.seen_message);
end
$$;

create function public.market_inbox(workspace text) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.market_inbox(workspace) $$;
create function public.market_inbox_unread(workspace text) returns integer
language sql stable security invoker set search_path='' as $$ select private.market_inbox_unread(workspace) $$;
create function public.market_inbox_mark_read(workspace text,thread_id uuid,through_message uuid) returns void
language sql security invoker set search_path='' as $$
  select private.market_inbox_mark_read(workspace,thread_id,through_message)
$$;

revoke all on function private.market_inbox_participants(text),private.market_inbox(text),private.market_inbox_unread(text),
  private.market_inbox_mark_read(text,uuid,uuid),public.market_inbox(text),public.market_inbox_unread(text),
  public.market_inbox_mark_read(text,uuid,uuid) from public,anon,authenticated;
grant execute on function private.market_inbox(text),private.market_inbox_unread(text),
  private.market_inbox_mark_read(text,uuid,uuid),public.market_inbox(text),public.market_inbox_unread(text),
  public.market_inbox_mark_read(text,uuid,uuid) to authenticated;
commit;
