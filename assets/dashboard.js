
let marketActivityTimer;
function startMarketActivity(client){if(marketActivityTimer)return;const ping=()=>{if(!document.hidden&&navigator.onLine)client.rpc('market_heartbeat').then(()=>{},()=>{});};ping();marketActivityTimer=setInterval(ping,60000);document.addEventListener('visibilitychange',ping);window.addEventListener('online',ping);client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){clearInterval(marketActivityTimer);marketActivityTimer=null;document.removeEventListener('visibilitychange',ping);window.removeEventListener('online',ping);}});}
(()=>{'use strict';if(document.body.dataset.redirecting)return;
const db=window.supabase?.createClient('https://yezxymvgvxcvmmerizww.supabase.co','sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V',{auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});
const root=document.getElementById('dashContent'),status=document.getElementById('dashStatus');
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n};
const add=(p,...nodes)=>{p.append(...nodes);return p};
const link=(txt,href,cls='action')=>{const n=make('a',cls,txt);n.href=href;return n};
const view=document.body.dataset.view;
const overview=view==='overview';
const base='/dashboard/customer/';
const navigate=()=>MushaWorkspace.signIn('customer');
if(!db){MushaWorkspace.failure(status,'Authentication is temporarily unavailable.');return}
const signOut=async()=>{const {error}=await db.auth.signOut();if(error)MushaWorkspace.failure(status,'Sign-out could not be completed. Please try again.');else navigate()};
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')navigate()});
const pretty=s=>(s||'pending').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const date=s=>{try{return new Date(s).toLocaleDateString('en-ZW',{day:'numeric',month:'short',year:'numeric'})}catch{return ''}};
const panel=(title,subtitle)=>{const p=make('section','panel');add(p,make('h2',null,title));if(subtitle)add(p,make('p','panel-sub',subtitle));return p};
async function load(){try{
const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user){if(!user&&(!authError||authError.name==='AuthSessionMissingError'||authError.status===401)){navigate();return}throw authError}
try{startMarketActivity(db);}catch(e){console.warn('Activity tracking unavailable',e);}if(!user.email_confirmed_at){MushaWorkspace.failure(status,'Please confirm your email to open your dashboard.',false);return}

const safe=async task=>{try{return await Promise.race([task,new Promise(resolve=>setTimeout(()=>resolve({error:{message:'Connection timed out. Refresh to retry.'}}),12000))]);}catch(e){return {error:e};}};
const [pr,jr,nr]=await Promise.all([
overview?safe(db.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle()):{},
overview||view==='requests'?safe(db.from('jobs').select('id,title,requested_service,status,created_at,service_slug,town_slug').eq('customer_id',user.id).order('created_at',{ascending:false}).limit(30)): {},
overview||view==='notifications'?safe(db.from('notifications').select('title,body,created_at').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(8)): {}
]);
const name=(pr.data?.full_name||'').trim().split(' ')[0],jobs=jr.data||[],notifications=nr.data||[];
root.replaceChildren();
const shell=make('div','customer-shell'),side=make('aside','customer-sidebar'),content=make('div','customer-main');
const brand=link('','/','sidebar-brand');const logo=make('img','brand-logo');logo.src='/assets/logo.webp';logo.alt='MushaPros logo';add(brand,logo,make('span',null,'MushaPros'));add(side,brand,make('span','sidebar-kicker','CUSTOMER SPACE'));
const nav=make('nav','sidebar-nav');
const navigation=[['⌂','Overview',base,'overview'],['▤','My requests',base+'requests/','requests'],['♧','Notifications',base+'notifications/','notifications'],['⚙','Settings',base+'settings/','settings'],['✦','Explore services','/services/'],['＋','Find a Pro','/request/'],['↗','Marketplace','/']];
for(const [,label,href,id] of navigation){
  const active=id===view;
  const item=link(label,href,active?'active':'');
  if(!id)item.dataset.secondary='true';
  if(active)item.setAttribute('aria-current','page');
  nav.append(item);
}
const signout=make('button','sidebar-logout','↪   Sign out');signout.type='button';signout.onclick=signOut;add(side,nav,make('div','sidebar-foot','Find Pros. Compare Quotes. Get It Done.'),signout);
const top=make('div','customer-top');add(top,make('div','breadcrumb','Customer  /  '+(navigation.find(item=>item[3]===view)?.[1]||'Overview').toUpperCase()),window.MushaProfile?.avatar(user)||link('Account settings','/account/?role=customer&view=settings'));content.append(top);
const hero=make('section','customer-hero');hero.id='overview';
const heroText=make('div');add(heroText,make('h1',null,'Welcome'+(name?', '+name:'')),make('p',null,'Request a service, compare quotations and track your jobs.'));
const buttons=make('div','hero-actions');add(buttons,link('＋  Request a service','/request/','action primary'),link('Explore services','/services/','action light'));heroText.append(buttons);
hero.classList.add('workspace-hero');hero.append(heroText);if(overview)content.append(hero);
const requests=panel('My requests','Track the work you have asked professionals to quote on.');requests.id='requests';
if(jr.error)requests.append(make('p','error-text','Unable to load requests: '+jr.error.message));
else if(!jobs.length){const empty=make('div','empty');add(empty,make('div','empty-icon','▤'),make('h3',null,'No requests yet'),make('p',null,'Tell us what you need to receive quotations from matching professionals.'),link('Request a service','/request/','action primary'));requests.append(empty)}
else{const list=make('div','request-list');jobs.forEach(j=>{const row=make('article','request-row'),info=make('div');row.dataset.job=j.id;add(info,make('strong',null,j.requested_service||j.title||'Service request'),make('small',null,date(j.created_at)));add(row,info,make('span','status-pill',pretty(j.status)));const again=link('Request again','/request/?'+new URLSearchParams({service:j.requested_service||j.service_slug||j.title,location:j.town_slug||''}),'repeat-request');row.append(again);list.append(row)});requests.append(list,link('Request a service','/request/','action subtle'))}
const quick=make('nav','workspace-start');
quick.setAttribute('aria-label','Customer actions');
const latest=jobs[0];
for(const [title,description,href] of [
  ['My requests',jr.error?'Open your requests':latest?'Latest: '+(latest.requested_service||latest.title)+' · '+pretty(latest.status):'Track requests and compare quotes',base+'requests/'],
  ['Notifications',nr.error?'Open your notifications':notifications[0]?.title||'See updates about your requests',base+'notifications/'],
  ['Settings','Change your name, phone number or account security',base+'settings/']
]){
  const item=link('',href,'');item.append(make('strong',null,title),make('span',null,description));quick.append(item);
}
const notes=panel('Notifications','Your latest platform updates.');notes.id='notifications';
if(nr.error)notes.append(make('p','error-text','Notifications unavailable.'));
else if(!notifications.length)notes.append(make('p','muted','You’re all caught up. New updates will appear here.'));
else notifications.forEach(n=>{const item=make('div','notification-item');add(item,make('strong',null,n.title||'Update'),make('p',null,n.body||''),make('small',null,date(n.created_at)));notes.append(item)});
const settings=panel('Contact details','Update the name and phone number saved to your account.');settings.id='settings';const pages={requests,notifications:notes,settings};
if(overview){quick.classList.add('workspace-page-content');content.append(quick);}
else {
 const title=make('h1','workspace-page-title',navigation.find(item=>item[3]===view)[1]);
 if(view!=='settings')pages[view].querySelector('h2').remove();
 content.append(title,pages[view]);
 if(view==='settings'){
   const security=panel('Account security','Manage the email address and password you use to sign in.');
   security.append(link('Email and password settings','/account/?role=customer&view=settings','action subtle'));
   content.append(security);
 }
}
const footer=make('div','customer-footer','MushaPros · Built for Zimbabwe · Your everyday services marketplace');content.append(footer);
shell.append(side,content);root.append(shell);status.hidden=true;
Promise.resolve().then(()=>db.rpc('market_workspace',{action:'reminders'})).catch(()=>{});
if(view==='settings')Promise.resolve().then(()=>window.MushaWorkspaceSettings.contact(settings,db,user)).catch(()=>settings.append(make('p','error-text','Contact details unavailable. Refresh to retry.')));
if(view==='requests')Promise.resolve().then(()=>window.MushaMarket.customer(requests,db,jobs)).catch(()=>requests.append(make('p','error-text','Quotations unavailable. Refresh to retry.')));
}catch(e){console.error('Customer dashboard load failed',e);MushaWorkspace.failure(status,'Unable to open your dashboard. Check your connection and try again.');}}load();
})();