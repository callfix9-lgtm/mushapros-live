(()=>{'use strict';
const db=window.supabase?.createClient('https://yezxymvgvxcvmmerizww.supabase.co','sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V',{auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});
const root=document.getElementById('dashContent'),status=document.getElementById('dashStatus'),logout=document.getElementById('dashLogout'),email=document.getElementById('dashEmail');
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n};
const add=(p,...nodes)=>{p.append(...nodes);return p};
const link=(txt,href,cls='action')=>{const n=make('a',cls,txt);n.href=href;return n};
const navigate=()=>location.replace('/account/?role=customer&view=login');
if(!db){status.textContent='Authentication unavailable. Please refresh.';return}
logout.onclick=async()=>{const {error}=await db.auth.signOut();if(error)status.textContent=error.message;else navigate()};
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')navigate()});
const pretty=s=>(s||'pending').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const date=s=>{try{return new Date(s).toLocaleDateString('en-ZW',{day:'numeric',month:'short',year:'numeric'})}catch{return ''}};
const panel=(title,subtitle)=>{const p=make('section','panel');add(p,make('h2',null,title));if(subtitle)add(p,make('p','panel-sub',subtitle));return p};
async function load(){try{
const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user){navigate();return}
if(!user.email_confirmed_at){status.textContent='Please confirm your email to continue.';return}
if(user.user_metadata?.account_type==='pro'){location.replace('/dashboard/pro/');return}
email.textContent=user.email||'My account';
const [pr,jr,nr]=await Promise.all([
db.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle(),
db.from('jobs').select('id,title,status,created_at').eq('customer_id',user.id).order('created_at',{ascending:false}).limit(30),
db.from('notifications').select('title,body,created_at').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(8)
]);
const name=(pr.data?.full_name||'').trim().split(' ')[0],jobs=jr.data||[],notifications=nr.data||[];
status.hidden=true;root.replaceChildren();
const shell=make('div','customer-shell'),side=make('aside','customer-sidebar'),content=make('div','customer-main');
const brand=link('','/','sidebar-brand');const logo=make('img','brand-logo');logo.src='/assets/logo.webp';logo.alt='MushaPros logo';add(brand,logo,make('span',null,'MushaPros'));add(side,brand,make('span','sidebar-kicker','CUSTOMER SPACE'));
const nav=make('nav','sidebar-nav');
[['⌂','Overview','#overview'],['▤','My requests','#requests'],['✦','Explore services','/services/'],['＋','Find a Pro','/request/'],['♧','Notifications','#notifications'],['↗','Marketplace','/']].forEach(([ico,label,href],i)=>{const a=link(ico+'   '+label,href,i===0?'active':'');nav.append(a)});
const signout=make('button','sidebar-logout','↪   Sign out');signout.type='button';signout.onclick=()=>logout.click();add(side,nav,make('div','sidebar-foot','Find Pros. Compare Quotes. Get It Done.'),signout);
const top=make('div','customer-top');add(top,make('div','breadcrumb','CUSTOMER SPACE  /  OVERVIEW'),make('div','top-user',user.email||'Your account'));content.append(top);
const hero=make('section','customer-hero');hero.id='overview';
const heroText=make('div');add(heroText,make('span','eyebrow','YOUR MUSHA PROS DASHBOARD'),make('h1',null,'Welcome'+(name?', '+name:'')+' 👋'),make('p',null,'Your next project starts here. Find trusted local talent, manage requests and stay on top of every update.'));
const buttons=make('div','hero-actions');add(buttons,link('＋  Post a service request','/request/','action primary'),link('Explore services','/services/','action light'));heroText.append(buttons);
const illustration=make('div','hero-art');illustration.setAttribute('aria-hidden','true');add(illustration,make('span','art-circle','✦'),make('span','art-card art-one','✓  Find a professional'),make('span','art-card art-two','▤  Compare quotes'));add(hero,heroText,illustration);content.append(hero);
const metrics=make('div','metric-grid');const open=jobs.filter(j=>!['completed','cancelled','closed'].includes((j.status||'').toLowerCase())).length;
[['My requests',jobs.length,'Total service requests','▤'],['In progress',open,'Requests not yet closed','◷'],['Notifications',notifications.length,'Recent account updates','♧'],['Account status','Verified','Your email is confirmed','✓']].forEach(([label,value,sub,ico])=>{const card=make('article','metric');add(card,make('div','metric-head',label),make('span','metric-icon',ico),make('strong',null,value),make('small',null,sub));metrics.append(card)});content.append(metrics);
const columns=make('div','content-grid'),requests=panel('Recent requests','Track the work you have asked professionals to quote on.');requests.id='requests';
if(jr.error)requests.append(make('p','error-text','Unable to load requests: '+jr.error.message));
else if(!jobs.length){const empty=make('div','empty');add(empty,make('div','empty-icon','▤'),make('h3',null,'No requests yet'),make('p',null,'Tell us what you need and start receiving responses from professionals.'),link('Create your first request','/request/','action primary'));requests.append(empty)}
else{const list=make('div','request-list');jobs.slice(0,8).forEach(j=>{const row=make('article','request-row'),info=make('div');add(info,make('strong',null,j.title||'Service request'),make('small',null,date(j.created_at)));add(row,info,make('span','status-pill',pretty(j.status)));list.append(row)});requests.append(list,link('Create another request','/request/','action subtle'))}
const right=make('div','right-column'),quick=panel('Quick actions','Everything you need, one click away.');
[['＋','Request a service','/request/'],['✦','Browse all services','/services/'],['↗','Visit marketplace','/']].forEach(([ico,title,href])=>{const a=link(ico+'   '+title+'   →',href,'quick-link');quick.append(a)});
const notes=panel('Notifications','Your latest platform updates.');notes.id='notifications';
if(nr.error)notes.append(make('p','error-text','Notifications unavailable.'));
else if(!notifications.length)notes.append(make('p','muted','You’re all caught up. New updates will appear here.'));
else notifications.slice(0,5).forEach(n=>{const item=make('div','notification-item');add(item,make('strong',null,n.title||'Update'),make('p',null,n.body||''),make('small',null,date(n.created_at)));notes.append(item)});
right.append(quick,notes);columns.append(requests,right);content.append(columns);
const footer=make('div','customer-footer','MushaPros · Built for Zimbabwe · Your everyday services marketplace');content.append(footer);
shell.append(side,content);root.append(shell);
}catch(e){status.hidden=false;status.textContent='Unable to load dashboard: '+(e.message||'Please refresh.')}}load();
})();