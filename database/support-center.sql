-- Staging migration: requires staff-portal.sql and existing auth/profile schema.
-- Separate from the marketplace conversations and messages tables.
begin;
create table public.support_threads (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 subject text not null default 'General support' check(length(subject) between 1 and 120),
 status text not null default 'open' check(status in ('open','pending','resolved')),
 assigned_to uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.support_messages (
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null references public.support_threads(id) on delete cascade,
 sender_id uuid not null references auth.users(id),
 sender_role text not null check(sender_role in ('customer','staff')),
 body text not null check(length(btrim(body)) between 1 and 5000),
 created_at timestamptz not null default now()
);
create index support_threads_owner on public.support_threads(owner_id,updated_at desc);
create index support_messages_thread on public.support_messages(thread_id,created_at,id);
alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_threads,public.support_messages from public,anon,authenticated;
grant select on public.support_threads,public.support_messages to authenticated;
create policy support_thread_read on public.support_threads for select to authenticated using (
 owner_id=(select auth.uid()) or (select private.portal_staff_role()) in ('super_admin','admin','support')
);
create policy support_message_read on public.support_messages for select to authenticated using (
 exists(select 1 from public.support_threads t where t.id=thread_id)
);
-- The private routines validate identity, membership and scope before every mutation.
create function private.support_start(p_subject text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); t uuid;
begin
 if actor is null or not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
 then raise exception 'Verify your account first' using errcode='42501'; end if;
 if coalesce(length(btrim(p_subject)),0) not between 1 and 120 or coalesce(length(btrim(p_body)),0) not between 1 and 5000 then raise exception 'Invalid message'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if (select count(*) from public.support_threads where owner_id=actor and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many new conversations; use an existing one'; end if;
 insert into public.support_threads(owner_id,subject) values(actor,btrim(p_subject)) returning id into t;
 insert into public.support_messages(thread_id,sender_id,sender_role,body) values(t,actor,'customer',btrim(p_body));
 return t;
end $$;
create function private.support_reply(p_thread uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner uuid; st text; kind text; mid uuid;
begin
 if actor is null or not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
 then raise exception 'Verify your account first' using errcode='42501'; end if;
 select owner_id,status into owner,st from public.support_threads where id=p_thread for update;
 if not found then raise exception 'Conversation unavailable' using errcode='42501'; end if;
 if owner=actor then kind:='customer';
 elsif private.portal_staff_role() in ('super_admin','admin','support') then kind:='staff';
 else raise exception 'Conversation unavailable' using errcode='42501'; end if;
 if st='resolved' then raise exception 'Conversation is resolved; start a new request or reopen it'; end if;
 if coalesce(length(btrim(p_body)),0) not between 1 and 5000 then raise exception 'Invalid message'; end if;
 if (select count(*) from public.support_messages where thread_id=p_thread and sender_id=actor and created_at>now()-interval '1 minute')>=30 then raise exception 'Please slow down'; end if;
 insert into public.support_messages(thread_id,sender_id,sender_role,body) values(p_thread,actor,kind,btrim(p_body)) returning id into mid;
 update public.support_threads set updated_at=now() where id=p_thread;
 return mid;
end $$;
create function private.support_set_status(p_thread uuid,p_status text,p_assign_self boolean default false) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(private.portal_staff_role(),'') not in ('super_admin','admin','support') then raise exception 'Access denied' using errcode='42501'; end if;
 if p_status is null or p_status not in ('open','pending','resolved') then raise exception 'Invalid status'; end if;
 update public.support_threads set status=p_status,assigned_to=case when p_assign_self then auth.uid() else assigned_to end,updated_at=now() where id=p_thread;
 if not found then raise exception 'Conversation unavailable'; end if;
end $$;
create function public.support_start(p_subject text,p_body text) returns uuid language sql security invoker set search_path='' as $$ select private.support_start(p_subject,p_body) $$;
create function public.support_reply(p_thread uuid,p_body text) returns uuid language sql security invoker set search_path='' as $$ select private.support_reply(p_thread,p_body) $$;
create function public.support_set_status(p_thread uuid,p_status text,p_assign_self boolean default false) returns void language sql security invoker set search_path='' as $$ select private.support_set_status(p_thread,p_status,p_assign_self) $$;
revoke all on function private.support_start(text,text),private.support_reply(uuid,text),private.support_set_status(uuid,text,boolean),public.support_start(text,text),public.support_reply(uuid,text),public.support_set_status(uuid,text,boolean) from public,anon,authenticated;
grant execute on function private.support_start(text,text),private.support_reply(uuid,text),private.support_set_status(uuid,text,boolean),public.support_start(text,text),public.support_reply(uuid,text),public.support_set_status(uuid,text,boolean) to authenticated;
-- Real-time delivery uses authorized INSERT/UPDATE events only.
do $ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables) then
  alter publication supabase_realtime add table public.support_threads,public.support_messages;
 end if;
end $;
create function private.support_staff_directory() returns jsonb
language plpgsql stable security definer set search_path='' as $
begin
 if coalesce(private.portal_staff_role(),'') not in ('super_admin','admin','support') then raise exception 'Access denied' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(t) order by t.updated_at desc),'[]'::jsonb) from (
 select s.id,s.subject,s.status,s.assigned_to,s.updated_at,coalesce(nullif(p.full_name,''),u.email,'Customer') as customer,
 (select left(m.body,160) from public.support_messages m where m.thread_id=s.id order by m.created_at desc,m.id desc limit 1) as preview
 from public.support_threads s join auth.users u on u.id=s.owner_id left join public.profiles p on p.id=s.owner_id
 order by s.updated_at desc limit 200) t);
end $;
create function public.support_staff_directory() returns jsonb language sql stable security invoker set search_path='' as $ select private.support_staff_directory() $;
revoke all on function private.support_staff_directory(),public.support_staff_directory() from public,anon,authenticated;
grant execute on function private.support_staff_directory(),public.support_staff_directory() to authenticated;
commit;
