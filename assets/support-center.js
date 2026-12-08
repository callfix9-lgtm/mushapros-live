(() => {
'use strict';
const avatar='data:image/webp;base64,UklGRkACAABXRUJQVlA4IDQCAACwDACdASpaAEAAPsFSpE4npCMiKrQKgPAYCWUAz+G6+dOGz2uZrir4aH5G3yhtcuOczPgLWixrGq5fbhcGby3WY7hogGDYWs9QxYVTBedf9XSvVNm6rVxVLYggnguaet2l5HbsJQzkE8k7EuvZQAD++E0ITnW0XrVkPlw7fOVYLjCIt7ORNV+dcjZI4Cf6r56eN4Vn9XrWvzF0oO2ZzlJxpaTGW87O03PNITND8NwtpD68PXinbfR2iAfWGcV2ZX6Tulf973UvB++x3SU/0BO4MD3vgf8WAudhjFEv8KM5O4obo1fWNg4SyXx2dI6meJK/OUQ2kFBB9URYyncBq1aEdiBS/nwgTzFV6PHGm47g2IrV7fHVrYkxS6SPhftNK9injhf8RjNWN7xEtidBWlnP1P7WT9TrF+wMb+wfNZVmp3PcoPq91egTRUATH/yPyV97RyeMCIL3NxCsm9U31unPv5vGzdDeymPFv81S48vsBq6go4yMiU362qmmsC5m6pmqjEm7GzGMe9UL1FBaLNSr/iDhcq7w9CafJHihMS5/v0hdbH3PBn8rtvz9ZcSIyERVcqekMxggJayrrtGu/eif18qbzIOtMdMwa+OM8JmLinM6gCJLOHjcLyzCAJ9lSa1C3U+r8uHY7Ge+XU2iupeDQ0Z4ySlb6rTt22WLgeNEecWoDFO2FkqQVeeDdMe809E8AVRaLVs5jpRkn2ZrkpDUwe+f5cwWEWrp9WOCPx/+YsRAAAA=';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(label,fn)=>{const b=el('button','ms-button',label);b.type='button';b.onclick=fn;return b};
const time=v=>new Intl.DateTimeFormat('en-ZW',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Harare'}).format(new Date(v));
function style(){if(document.getElementById('musha-support-css'))return;const l=el('link');l.id='musha-support-css';l.rel='stylesheet';l.href='/assets/support-center.css';document.head.append(l)}
let sdk;
async function client(){
 if(window.MushaWorkspace)return MushaWorkspace.client();
 if(!window.supabase){sdk||=new Promise((resolve,reject)=>{const s=el('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js';s.onload=resolve;s.onerror=()=>{sdk=null;reject(new Error('Connection unavailable'))};document.head.append(s)});await sdk}
 return window.supabase.createClient('https://yezxymvgvxcvmmerizww.supabase.co','sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V');
}
function mount(root,db,user,staff){
 style();root.classList.add('ms-root');root.replaceChildren();
 const status=el('div','ms-status','Connecting…');status.setAttribute('role','status');
 const layout=el('div','ms-layout'),list=el('section','ms-list'),chat=el('section','ms-chat'),search=el('input','ms-search');
 search.type='search';search.placeholder='Search conversations';search.setAttribute('aria-label','Search conversations');
 const rows=el('div','ms-rows');list.append(search,rows);
 const head=el('div','ms-head'),history=el('div','ms-history'),form=el('form','ms-compose'),field=el('textarea'),send=el('button','ms-button','Send');
 field.placeholder='Type your message';field.setAttribute('aria-label','Message');field.maxLength=5000;field.required=true;send.type='submit';
 const subject=el('input','ms-subject');subject.placeholder='What do you need help with?';subject.maxLength=120;subject.setAttribute('aria-label','Subject');
 form.append(subject,field,send);chat.append(head,history,form);layout.append(list,chat);root.append(status,layout);
 let threads=[],selected=null,stopped=false,busy=false,seq=0,active=false,connected=false,lastKey='',channel,queued=false;
 const check=async p=>{const r=await p;if(r.error)throw r.error;return r.data};
 const report=()=>{status.textContent=!navigator.onLine?'Offline — reconnect to send':connected?'Live connection active':'Reconnecting — automatic refresh enabled'};
 function draw(){
  rows.replaceChildren();
  const q=search.value.trim().toLowerCase();
  for(const t of threads.filter(t=>[t.subject,t.status,t.customer,t.preview].some(v=>String(v||'').toLowerCase().includes(q)))){
   const row=button('',()=>choose(t.id));row.className='ms-row';row.setAttribute('aria-pressed',String(t.id===selected));
   row.append(el('strong','',staff?(t.customer||'Customer'):t.subject),el('span','',staff?t.subject:t.status),el('small','',t.status+' · '+time(t.updated_at)));if(t.preview)row.append(el('span','ms-preview',t.preview));rows.append(row)
  }
  if(!rows.children.length)rows.append(el('p','ms-empty',q?'No matches':'No support conversations yet.'));
 }
 function heading(){
  const t=threads.find(t=>t.id===selected);head.replaceChildren();
  if(t){head.append(el('strong','',staff?t.customer:t.subject),el('small','',t.subject+' · '+t.status));
   if(staff){const controls=el('div','ms-controls');for(const s of ['open','pending','resolved'])controls.append(button(s,async()=>{try{await check(db.rpc('support_set_status',{p_thread:t.id,p_status:s,p_assign_self:false}));await refresh()}catch{status.textContent='Could not update status'}}));
   controls.append(button('Assign to me',async()=>{try{await check(db.rpc('support_set_status',{p_thread:t.id,p_status:t.status,p_assign_self:true}));await refresh()}catch{status.textContent='Could not assign conversation'}}));head.append(controls)}
  }else head.append(el('strong','',staff?'Select a conversation':'New support request'));
  subject.hidden=!!t||staff;subject.required=!t&&!staff;form.hidden=staff&&!t||t?.status==='resolved';
 }
 function choose(id){selected=id;lastKey='';history.replaceChildren();field.value='';layout.classList.toggle('ms-open',true);draw();heading();refresh()}
 if(!staff){const newThread=button('New conversation',()=>choose(null));list.prepend(newThread);head.addEventListener('click',e=>{if(e.target.closest('.ms-button'))return});}
 const back=button('Conversations',()=>layout.classList.remove('ms-open'));root.insertBefore(back,layout);
 search.oninput=draw;
 async function refresh(){
  if(stopped||!navigator.onLine)return;if(active){queued=true;return}active=true;const request=++seq;
  try{
   threads=staff?await check(db.rpc('support_staff_directory')):await check(db.from('support_threads').select('id,subject,status,updated_at').eq('owner_id',user.id).order('updated_at',{ascending:false}).limit(100));
   if(stopped||request!==seq)return;draw();heading();const target=selected;
   const messages=target?await check(db.from('support_messages').select('id,sender_id,sender_role,body,created_at').eq('thread_id',target).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(200)):[];
   if(stopped||selected!==target)return;
   const key=messages.map(m=>m.id).join(',')||'empty';
   if(key!==lastKey){const follow=!lastKey||history.scrollHeight-history.scrollTop-history.clientHeight<64;history.replaceChildren();for(const m of [...messages].reverse()){
     const b=el('article','ms-bubble '+(m.sender_id===user.id?'mine':'theirs'));b.append(el('small','',m.sender_id===user.id?'You':m.sender_role==='staff'?'Support':'Customer'),el('p','',m.body),el('time','',time(m.created_at)));b.lastChild.dateTime=m.created_at;history.append(b)
    }if(!messages.length)history.append(el('p','ms-empty',staff?'Select a conversation to read messages.':'Tell us how we can help.'));if(follow)history.scrollTop=history.scrollHeight;lastKey=key}
   report();
  }catch{status.textContent='Support is unavailable. Check your connection or try again.'}
  finally{active=false;if(queued&&!stopped){queued=false;refresh()}}
 }
 form.onsubmit=async e=>{e.preventDefault();if(busy||!navigator.onLine)return;const body=field.value.trim();if(!body)return;busy=true;send.disabled=true;try{
  if(selected)await check(db.rpc('support_reply',{p_thread:selected,p_body:body}));
  else if(!staff){selected=await check(db.rpc('support_start',{p_subject:subject.value.trim(),p_body:body}));subject.value='';layout.classList.add('ms-open')}
  field.value='';lastKey='';await refresh();
 }catch{status.textContent='Message could not be confirmed. Please check before retrying.'}finally{busy=false;send.disabled=false}};
 channel=db.channel('support-'+crypto.randomUUID());
 for(const table of ['support_threads','support_messages'])for(const event of ['INSERT','UPDATE'])channel.on('postgres_changes',{event,schema:'public',table},refresh);
 channel.subscribe(s=>{connected=s==='SUBSCRIBED';report();if(connected)refresh()});
 const timer=setInterval(()=>{if(!document.hidden)refresh()},15000);window.addEventListener('online',refresh);window.addEventListener('offline',report);document.addEventListener('visibilitychange',refresh);
 const stop=()=>{if(stopped)return;stopped=true;seq++;clearInterval(timer);db.removeChannel(channel);window.removeEventListener('online',refresh);window.removeEventListener('offline',report);document.removeEventListener('visibilitychange',refresh);auth?.unsubscribe()};
 const {data:{subscription:auth}}=db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){stop();root.replaceChildren(el('p','','Sign in again to access support.'))}});
 refresh();return stop;
}
window.MushaSupport={mountStaff:(root,db,user)=>mount(root,db,user,true)};
if(location.pathname.startsWith('/dashboard/staff/'))return;
style();const shell=el('aside','ms-widget'),launch=button('Help Center',toggle),img=el('img');img.src=avatar;img.alt='';launch.prepend(img);launch.className='ms-launch';launch.setAttribute('aria-expanded','false');
const panel=el('div','ms-panel');panel.hidden=true;panel.setAttribute('aria-label','MushaPros Help Center');const bar=el('header','ms-bar');bar.append(el('strong','','MushaPros Help Center'),button('Minimize',toggle));const content=el('div','ms-content');panel.append(bar,content);shell.append(launch,panel);document.body.append(shell);
let stop,loading=false,db;
async function toggle(){panel.hidden=!panel.hidden;launch.setAttribute('aria-expanded',String(!panel.hidden));if(panel.hidden){stop?.();stop=null;launch.focus();return}bar.querySelector('button').focus();if(loading)return;loading=true;content.replaceChildren(el('p','','Connecting to support…'));try{
 db||=await client();const {data:{user},error}=await db.auth.getUser();if(panel.hidden)return;if(error&&!user&&error.name!=='AuthSessionMissingError')throw error;
 if(!user?.email_confirmed_at){const a=el('a','ms-button','Sign in to chat');a.href='/account/';content.replaceChildren(el('p','','Sign in and verify your email to contact our support team.'),a);return}
 stop=mount(content,db,user,false);
 }catch{if(!panel.hidden)content.replaceChildren(el('p','','Help Center could not connect. Close and reopen to retry.'))}finally{loading=false}}
shell.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)toggle()});
})();
