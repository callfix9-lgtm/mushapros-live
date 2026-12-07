// Run from the repository root with @electric-sql/pglite available on NODE_PATH.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');

const ids = Object.fromEntries(['super_admin','admin','support','finance','customer','pro','inactive','unverified','target','other']
  .map((role, index) => [role, '20000000-0000-0000-0000-'+String(index+1).padStart(12,'0')]));
const proId = '30000000-0000-0000-0000-000000000001';
const leadId = '30000000-0000-0000-0000-000000000002';
const payId = '30000000-0000-0000-0000-000000000003';
const roles = ['super_admin','admin','support','finance'];
const db = new PGlite();

// Minimal local copy of the relations used by the migrations. Existing
// Super Administrator reporting RPCs are fixture stubs with the actual shape.
const schema = `
create role authenticated; create role anon;
create schema private; create schema auth; create schema storage;
grant usage on schema auth,storage to authenticated;
create function auth.uid() returns uuid language sql stable as
  $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',is_anonymous boolean default false);
create table public.profiles(id uuid primary key,full_name text,phone text);
create table public.staff_members(user_id uuid primary key references public.profiles,role text,active boolean);
create table public.professionals(id uuid primary key,owner_id uuid references public.profiles,business_name text,status text,created_at timestamptz default now());
create table public.business_applications(professional_id uuid references public.professionals,services text[],city text,coverage text,about text,experience text);
create table public.business_review_log(professional_id uuid,reviewer uuid,decision text,reason text);
create table public.notifications(recipient_id uuid,title text,body text);
create table public.jobs(id uuid primary key,customer_id uuid references public.profiles,title text,requested_service text,description text,status text default 'open',created_at timestamptz default now(),urgency text,budget_usd numeric,work_mode text,town_slug text,service_slug text,assigned_professional_id uuid);
create table public.quotes(id uuid primary key default gen_random_uuid(),job_id uuid references public.jobs,professional_id uuid references public.professionals,amount numeric,currency text default 'USD',status text default 'submitted',message text,created_at timestamptz default now());
create table public.job_contacts(job_id uuid references public.jobs,phone text);
create table public.request_towns(slug text,label text);
create table public.request_services(slug text,title text,remote_allowed boolean);
create table public.lead_preferences(professional_id uuid references public.professionals,service_slug text,coverage text);
create table private.staff_job_followups(job_id uuid references public.jobs,actor_id uuid,note text,created_at timestamptz default now());
create table public.payment_submissions(id uuid primary key,professional_id uuid references public.professionals,amount numeric,currency text,status text,proof_path text,created_at timestamptz default now());
create table public.credit_transactions(id uuid primary key,professional_id uuid references public.professionals,delta integer,reason text,created_at timestamptz default now());
create table public.credit_wallets(professional_id uuid primary key,balance integer default 6);
create table public.audit_logs(id uuid default gen_random_uuid(),actor_id uuid,action text,entity_type text,entity_id uuid,created_at timestamptz default now());
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant select on storage.objects to authenticated;
create function private.staff_market_statistics() returns jsonb language sql as $$ select '{"customers":1}'::jsonb $$;
create function private.staff_operations(text,integer,text) returns jsonb language sql as $$ select '{"requests":1}'::jsonb $$;
create function private.staff_review_business(uuid,text,text) returns void language sql as $$ select $$;
create function private.verified_request_user() returns boolean language sql stable security definer set search_path='' as
  $$select exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null and not is_anonymous)$$;
create function private.service_matches(text,text,boolean) returns boolean language sql as $$ select true $$;
grant usage on schema private to authenticated;
grant select on public.professionals,public.jobs,public.request_services,public.credit_wallets to authenticated;
grant insert on public.jobs,public.quotes to authenticated;
alter table public.jobs enable row level security;
create policy job_insert on public.jobs for insert to authenticated with check (true);
create policy visible_job on public.jobs for select to authenticated using (customer_id=auth.uid() or status='open');
`;

async function as(role, sql, params = []) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role] || '']);
  await db.exec('set role '+(role==='anon'?'anon':'authenticated'));
  try { return await db.query(sql,params); }
  finally { await db.exec('reset role'); }
}

async function seed() {
  for (const [name,id] of Object.entries(ids)) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,case when $3 then now() end)',
      [id,name+'@example.test',name!=='unverified']);
    await db.query('insert into profiles(id,full_name) values($1,$2)',[id,name]);
  }
  for (const role of roles) await db.query('insert into staff_members values($1,$2,true)',[ids[role],role]);
  await db.query("insert into staff_members values($1,'finance',false),($2,'finance',true)",[ids.inactive,ids.unverified]);
  await db.query("insert into professionals(id,owner_id,business_name,status) values($1,$2,'Fixture Business','pending')",[proId,ids.pro]);
  await db.query("insert into business_applications values($1,array['Cleaning'],'Harare','Harare','Public description','Details')",[proId]);
  await db.query("insert into jobs(id,customer_id,title,description) values($1,$2,'Fixture job','Fixture description')",[leadId,ids.customer]);
  await db.query("insert into payment_submissions values($1,$2,50,'USD','pending','receipt/test.png',now())",[payId,proId]);
  await db.query("insert into credit_wallets values($1,6)",[proId]);
}

async function run() {
  await db.exec(schema);
  await seed();
  for (const path of ['database/lead-claims.sql','database/professional-claimed-history.sql','database/staff-portal.sql'])
    await db.exec(readFileSync(path,'utf8'));
  await db.exec(`
    create trigger check_quote before insert on public.quotes for each row execute function private.check_market_quote();
    insert into public.request_services values('blocked-drains','Blocked drains',false);
    create function public.seed_test_wallet() returns trigger language plpgsql as
    $$ begin insert into public.credit_wallets values(new.id,6); return new; end $$;
    create trigger seed_test_wallet after insert on public.professionals for each row execute function public.seed_test_wallet();
  `);
  await db.exec(readFileSync('tests/lead-claims-rollback.sql','utf8'));

  const section = (role,key) => as(role,'select public.portal_staff_read($1) as data',[key]);
  const action = (role,operation,target,decision,note=null) =>
    as(role,'select public.portal_staff_action($1,$2,$3,$4)',[operation,target,decision,note]);
  const denied = error => error.code==='42501';
  for (const role of ['customer','pro','inactive','unverified']) {
    const result = await as(role,'select public.portal_staff_role() as role');
    assert.equal(result.rows[0].role,null);
    await assert.rejects(section(role,'overview'),denied);
    await assert.rejects(action(role,'application',proId,'approved'),denied);
  }
  await assert.rejects(section('anon','overview'),denied);
  const areas = {
    super_admin: ['overview','customers','professionals','applications','requests','unanswered','quotes','payments','credits','reports','permissions','audit'],
    admin: ['overview','customers','professionals','applications','requests','unanswered','quotes'],
    support: ['overview','customers','professionals','requests','unanswered','quotes'],
    finance: ['overview','payments','credits']
  };
  for (const role of roles) {
    const result = await as(role,'select public.portal_staff_role() as role');
    assert.equal(result.rows[0].role,role);
    for (const area of areas.super_admin) {
      if (areas[role].includes(area)) assert.ok((await section(role,area)).rows[0].data);
      else await assert.rejects(section(role,area),denied);
    }
  }
  await assert.rejects(action('support','application',proId,'approved'),denied);
  await assert.rejects(action('admin','permission',ids.target,'finance'),denied);
  await assert.rejects(action('finance','followup',leadId,null,'Called customer'),denied);
  await assert.rejects(action('admin','payment',payId,'approved'),denied);
  await assert.rejects(action('finance','payment',payId,'approved'),/has no proof/);
  await action('admin','application',proId,'approved');
  await assert.rejects(action('admin','application',proId,'approved'),/already reviewed/);
  await action('support','followup',leadId,null,'Called customer');
  await db.exec("insert into storage.objects values('payment-proofs','receipt/test.png'),('payment-proofs','unrelated.png')");
  for (const [role,count] of [['support',0],['pro',0],['finance',1],['super_admin',1]]) {
    assert.equal((await as(role,'select * from storage.objects')).rows.length,count);
  }
  await action('finance','payment',payId,'approved');
  assert.equal((await db.query('select balance from credit_wallets where professional_id=$1',[proId])).rows[0].balance,6);
  await action('super_admin','permission',ids.target,'support');
  assert.equal((await as('target','select public.portal_staff_role() as role')).rows[0].role,'support');
  await action('super_admin','permission',ids.target,'deactivate');
  await assert.rejects(section('target','overview'),denied);
  await assert.rejects(action('super_admin','permission',ids.super_admin,'deactivate'),/valid staff role/);
  assert.equal((await section('super_admin','audit')).rows[0].data.length,5);

  await db.query("update public.jobs set status='completed' where id=$1",[leadId]);
  await db.query("insert into public.lead_claims(job_id,owner_id,professional_id) values($1,$2,$3)",[leadId,ids.pro,proId]);
  assert.equal((await as('pro','select id from public.jobs where id=$1',[leadId])).rows.length,1);
  assert.equal((await as('other','select id from public.jobs where id=$1',[leadId])).rows.length,0);
  await db.query("update public.professionals set status='rejected' where id=$1",[proId]);
  assert.equal((await as('pro','select id from public.jobs where id=$1',[leadId])).rows.length,0);
  console.log('Local PostgreSQL checks passed for five free slots, claimed history, staff permissions, proof access, audit and payment decisions.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.close());
