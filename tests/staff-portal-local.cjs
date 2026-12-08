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
create table public.jobs(id uuid primary key,customer_id uuid references public.profiles,title text,requested_service text,description text,status text default 'open',created_at timestamptz default now(),urgency text,budget_usd numeric,work_mode text,town_slug text,service_slug text,assigned_professional_id uuid,service_answers jsonb,wa_mode text,repeat_customer boolean default false,unlock_cost integer default 5);
create table public.quotes(id uuid primary key default gen_random_uuid(),job_id uuid references public.jobs,professional_id uuid references public.professionals,amount numeric,currency text default 'USD',status text default 'submitted',message text,created_at timestamptz default now());
create table public.job_contacts(job_id uuid primary key references public.jobs,customer_id uuid references public.profiles,
  address text,phone text,whatsapp text,email text,exact_lat double precision,exact_lon double precision);
create table public.job_attachments(job_id uuid references public.jobs,storage_path text);
create table public.conversations(id uuid primary key,job_id uuid references public.jobs,professional_id uuid references public.professionals,created_at timestamptz default now());
create table public.messages(id uuid primary key,conversation_id uuid references public.conversations,sender_id uuid references auth.users,body text,created_at timestamptz default now());

alter table public.job_contacts enable row level security;
grant select,insert on public.job_contacts to authenticated;
create policy contact_read on public.job_contacts for select to authenticated using(customer_id=auth.uid());
create policy contact_insert on public.job_contacts for insert to authenticated with check(customer_id=auth.uid());
create table public.request_towns(slug text,label text);
create table public.request_services(slug text,title text,remote_allowed boolean);
create table public.lead_preferences(professional_id uuid references public.professionals,service_slug text,coverage text);
create table private.staff_job_followups(job_id uuid references public.jobs,actor_id uuid,note text,created_at timestamptz default now());
create table public.payment_submissions(id uuid primary key,professional_id uuid references public.professionals,amount numeric,currency text,status text,proof_path text,created_at timestamptz default now());
create table public.credit_transactions(id uuid primary key default gen_random_uuid(),professional_id uuid references public.professionals,delta integer,reason text,created_at timestamptz default now());
create table public.credit_wallets(professional_id uuid primary key,balance integer default 6);
create table public.audit_logs(id uuid default gen_random_uuid(),actor_id uuid,action text,entity_type text,entity_id uuid,created_at timestamptz default now());
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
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
  for (const path of ['database/lead-claims.sql','database/professional-claimed-history.sql','database/staff-portal.sql','database/lead-intake-and-unlock.sql','database/market-inbox.sql','database/lead-notification-previews.sql'])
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
  const newJob = '30000000-0000-0000-0000-000000000004';
  const extraJob = '30000000-0000-0000-0000-000000000005';
  const request = {title:'Blocked drains', service_slug:'blocked-drains', town_slug:'harare-harare-harare',
    work_mode:'local',description:'Private description from the customer',service_answers:{property_type:'House'},
    budget_usd:50,urgency:'Today',wa_mode:'other'};
  const contact = {name:'Customer Surname',phone:'+263712345678',whatsapp:'+263723456789',
    address:'Private street 10',latitude:-17.8292,longitude:31.0522,share_with_claimants:true};
  const publish = (role,id,details=contact)=>as(role,'select public.market_publish_request($1,$2,$3)',[id,request,details]);
  await assert.rejects(publish('unverified',newJob),denied);
  await assert.rejects(publish('customer',newJob,{...contact,share_with_claimants:false}),/Confirm who/);
  await db.query("update public.professionals set status='approved' where id=$1",[proId]);
  await db.query("insert into public.lead_preferences values($1,'blocked-drains','harare-harare-harare')",[proId]);
  await db.exec('create trigger notify_matching_professionals after insert on public.jobs for each row execute function private.notify_matching_professionals()');
  await publish('customer',newJob);
  await publish('customer',newJob);
  const notices=await db.query('select recipient_id,title,body,lead_id from public.notifications where lead_id=$1',[newJob]);
  assert.deepEqual(notices.rows,[{recipient_id:ids.pro,title:'New matching request',body:request.title,lead_id:newJob}]);
  const photoPath=ids.customer+'/'+newJob+'/fixture.jpg';
  await db.query("insert into public.job_attachments values($1,$2)",[newJob,photoPath]);
  await db.query("insert into storage.objects values('market-job-previews',$1),('market-job-photos',$1)",[photoPath]);

  const preview = async role => (await as(role,'select public.market_lead_previews($1,$2) as data',[proId,[newJob]])).rows[0].data[0];
  const unlocked = role => as(role,'select public.market_claim_details($1,$2) as data',[proId,newJob]);
  const claim = (id,expected) => as('pro','select public.market_claim_at_price($1,$2,$3)',[id,proId,expected]);
  const staffContact = role => as(role,'select public.market_staff_contact($1) as data',[newJob]);
  const getBalance = async ()=>(await db.query('select balance from credit_wallets where professional_id=$1',[proId])).rows[0].balance;
  const previewBefore = await preview('pro');
  assert.equal(previewBefore.first_name,'Customer');
  assert.equal(previewBefore.email_mask,'c***@***.test');
  assert.equal(previewBefore.phone_mask,'+263 *** ****');
  assert.equal(previewBefore.claim_cost,0);
  assert.equal(previewBefore.photo_count,1);
  assert.deepEqual(previewBefore.preview_paths,[photoPath]);
  assert.equal((await as('pro',"select count(*)::int n from storage.objects where bucket_id='market-job-previews'")).rows[0].n,1);
  assert.equal((await as('other',"select count(*)::int n from storage.objects where bucket_id='market-job-previews'")).rows[0].n,0);
  assert.equal((await as('pro',"select count(*)::int n from storage.objects where bucket_id='market-job-photos'")).rows[0].n,0);
  assert.ok(!JSON.stringify(previewBefore).includes('Private'));
  assert.ok(!JSON.stringify(previewBefore).includes('Surname'));
  const rawPreview = await as('pro','select description,service_answers from public.jobs where id=$1',[newJob]);
  assert.equal(rawPreview.rows[0].description,'Work details available after claiming');
  assert.deepEqual(rawPreview.rows[0].service_answers,{});
  assert.equal((await as('pro','select * from public.job_contacts where job_id=$1',[newJob])).rows.length,0);
  await assert.rejects(preview('other'),denied);
  await assert.rejects(unlocked('pro'),denied);
  await assert.rejects(staffContact('finance'),denied);
  const staffJob=(await staffContact('support')).rows[0].data;
  assert.equal(staffJob.address,contact.address);
  assert.deepEqual(staffJob.photo_paths,[photoPath]);
  assert.equal((await as('support',"select count(*)::int n from storage.objects where bucket_id='market-job-photos'")).rows[0].n,1);
  assert.equal((await as('finance',"select count(*)::int n from storage.objects where bucket_id='market-job-photos'")).rows[0].n,0);
  await assert.rejects(claim(newJob,5),/Review the current lead price/);
  await claim(newJob,0);
  assert.equal(await getBalance(),6);
  const opened = (await unlocked('pro')).rows[0].data;
  assert.equal(opened.name,contact.name);
  assert.equal(opened.address,contact.address);
  assert.equal(opened.latitude,contact.latitude);
  assert.equal(opened.description,request.description);
  assert.deepEqual(opened.service_answers,request.service_answers);
  await assert.rejects(unlocked('other'),denied);

  await publish('customer',extraJob);
  await db.exec("update private.market_lead_launch set paid_claims=true");
  await assert.rejects(as('pro','select public.claim_market_lead($1,$2)',[extraJob,proId]),/Review the current lead price/);
  await assert.rejects(claim(extraJob,0),/Review the current lead price/);
  await claim(extraJob,5);
  await claim(extraJob,5);
  assert.equal(await getBalance(),1);
  const paid = await db.query('select delta from credit_transactions where professional_id=$1',[proId]);
  assert.deepEqual(paid.rows,[{delta:-5}]);
  const thirdJob = '30000000-0000-0000-0000-000000000006';
  await publish('customer',thirdJob);
  await assert.rejects(claim(thirdJob,5),/Not enough credits/);
  assert.equal((await db.query('select claimed_count from jobs where id=$1',[thirdJob])).rows[0].claimed_count,0);
  const thread = '40000000-0000-0000-0000-000000000001';
  const early = '40000000-0000-0000-0000-000000000002';
  const late = '40000000-0000-0000-0000-000000000003';
  const response = '40000000-0000-0000-0000-000000000004';
  await db.query("insert into conversations(id,job_id,professional_id) values($1,$2,$3)",[thread,newJob,proId]);
  await db.query(`insert into messages values ($1,$2,$3,'First incoming','2026-12-07T10:00:00Z'),
     ($4,$2,$3,'Newest incoming','2026-12-07T10:01:00Z'),($5,$2,$6,'Customer reply','2026-12-07T10:02:00Z')`,
    [early,thread,ids.pro,late,response,ids.customer]);
  const inbox = async (role,view)=>(await as(role,'select public.market_inbox($1) data',[view])).rows[0].data;
  const unread = async (role,view)=>(await as(role,'select public.market_inbox_unread($1) data',[view])).rows[0].data;
  const mark = (role,view,message)=>as(role,'select public.market_inbox_mark_read($1,$2,$3)',[view,thread,message]);
  assert.deepEqual(await inbox('other','customer'),[]);
  assert.deepEqual(await inbox('super_admin','pro'),[]);
  assert.equal((await inbox('customer','customer'))[0].unread,2);
  assert.equal((await inbox('pro','pro'))[0].last_message,'Customer reply');
  assert.equal(await unread('pro','pro'),1);
  await assert.rejects(mark('other','customer',late),denied);
  await mark('customer','customer',response);
  assert.equal(await unread('customer','customer'),2);
  await mark('customer','customer',early);
  assert.equal(await unread('customer','customer'),1);
  await mark('customer','customer',late);
  await mark('customer','customer',early);
  assert.equal(await unread('customer','customer'),0);
  assert.equal(await unread('pro','pro'),1);
  console.log('Inbox participant access and independent, monotonic unread counts passed.');
  console.log('Lead intake, masked previews, private details, payment confirmation, and retries passed.');
  console.log('Local PostgreSQL checks passed for five free slots, claimed history, staff permissions, proof access, audit and payment decisions.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.close());
