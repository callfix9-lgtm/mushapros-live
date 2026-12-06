(()=>{'use strict';if(document.body.dataset.redirecting)return;const url='https://yezxymvgvxcvmmerizww.supabase.co',key='sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V';const view=document.body.dataset.view,overview=view==='overview';const db=window.supabase?.createClient(url,key,{auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});const root=document.getElementById('businessApp');const E=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=String(txt);return x};const add=(parent,...children)=>{parent.append(...children);return parent};const link=(text,href,cls='business-action')=>{const a=E('a',cls,text);a.href=href;return a};const state=(text,error=false)=>{const el=document.getElementById('businessNotice');if(el){el.textContent=text;el.classList.toggle('error',error)}};const icon=(s)=>E('span','business-stat-icon',s);const panel=(title,subtitle)=>{const p=E('section','business-panel');const h=E('div','business-panel-head'),left=E('div');add(left,E('h2',null,title),E('p','business-panel-sub',subtitle));add(h,left);add(p,h);return p};const stat=(label,value,detail,symbol)=>{const p=E('article','business-stat');const top=E('div','business-stat-top');add(top,E('span',null,label),icon(symbol));add(p,top,E('strong',value.length>13?'status-value':null,value),E('small',null,detail));return p};const authRedirect=()=>MushaWorkspace.signIn('pro');if(!db){MushaWorkspace.failure(root,'Authentication is temporarily unavailable.');return}async function render(){const {data:{user},error}=await db.auth.getUser();if(error||!user){if(!user&&(!error||error.name==='AuthSessionMissingError'||error.status===401)){authRedirect();return}throw error}if(!user.email_confirmed_at){MushaWorkspace.failure(root,'Please verify your email to open your business dashboard.',false);return}if(user.user_metadata?.account_type==='customer'){location.replace('/dashboard/customer/');return}
const [profileResult,proResult,notificationResult]=await Promise.all([
  overview?db.from('profiles').select('full_name').eq('id',user.id).maybeSingle():{},
  view!=='notifications'?db.from('professionals').select('id,business_name,status,created_at').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(20):{},
  view!=='profile'?db.from('notifications').select('title,body,created_at').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(8):{}
]);
const {data:profile}=profileResult;
const {data:pros,error:proError}=proResult;
const {data:notifications,error:noticeError}=notificationResult;
const current=pros?.find(item=>item.status==='approved')||pros?.[0];
const wallet=overview&&current?await db.from('credit_wallets').select('balance').eq('professional_id',current.id).maybeSingle():null;
let draft={};try{draft=MushaProDraft.forAccount(user.id)}catch{}const hasProfile=!!pros?.length,hasDraft=!!draft.business_name;const name=(profile?.full_name||'').trim().split(' ')[0];const initial=(user.email||'M').charAt(0).toUpperCase();
const shell=E('div','business-shell'),side=E('aside','business-sidebar'),main=E('div','business-main'),brand=link('','/','business-brand');add(brand,E('span','business-brand-mark','M'));const brandText=E('span');add(brandText,E('span',null,'MushaPros'),E('small',null,'BUSINESS'));brand.append(brandText);side.append(brand);
const nav=E('nav','business-nav');for(const [label,href,symbol]of [['Overview','/dashboard/pro/','◫'],['Business profile','/dashboard/pro/profile/','▣'],['Notifications','/dashboard/pro/notifications/','♧'],['Leads','/dashboard/pro/tools/requests/','☷'],['Jobs','/dashboard/pro/tools/jobs/','▣'],['Credits & pricing','/dashboard/pro/tools/credits/','◈'],['Job estimator','/dashboard/pro/tools/estimator/','▤'],['Business settings','/dashboard/pro/tools/settings/','⚙'],['Marketplace','/','↗']]){const selected=href===location.pathname.replace(/index\.html$/,'');const a=link(symbol+'  '+label,href,selected?'active':'');if(selected)a.setAttribute('aria-current','page');nav.append(a)}side.append(nav);const bottom=E('div','business-side-bottom');add(bottom,E('strong',null,user.email),E('span',null,'Professional account'));const out=E('button',null,'Sign out');out.onclick=async()=>{const {error}=await db.auth.signOut();if(error)state(error.message,true);else authRedirect()};bottom.append(out);side.append(bottom);
const top=E('div','business-topbar');add(top,E('span','business-breadcrumb','BUSINESS WORKSPACE / '+({overview:'OVERVIEW',profile:'PROFILE',notifications:'NOTIFICATIONS'})[view]));const topRight=E('div','business-topright');add(topRight,E('span','business-live','Secure account'),Object.assign(link(initial,'/dashboard/pro/tools/settings/','business-avatar'),{ariaLabel:'Business settings'}));top.append(topRight);main.append(top);
const hero=E('section','business-hero');hero.id='overview';const copy=E('div');add(copy,E('h1',null,'Welcome'+(name?', '+name:'')+'.'),E('p',null,'See requests matched to your business.'));hero.append(copy);if(current?.status!=='approved')hero.append(link(hasProfile?'View business profile':hasDraft?'Continue setup':'Set up your business',hasProfile?'/dashboard/pro/profile/':'/pro/'));if(overview)main.append(hero);
const notice=E('div','business-notice');notice.id='businessNotice';main.append(notice);if(proError)state('Business profiles could not be loaded: '+proError.message,true);
if(overview){
const live=E('div','business-dashboard-leads');
if(current){
  MushaMarket.businessFeed(live,db,{...current,owner_id:user.id},'overview').catch(()=>state('The leads feed could not be opened.',true));
}else{
  const empty=panel('Latest leads',proError?'Your business profile could not be loaded.':'Complete your business profile to get matching leads.');
  empty.append(link('Open business profile','/dashboard/pro/profile/'));live.append(empty);
}
main.append(live);
const start=E('nav','workspace-start');start.setAttribute('aria-label','Business actions');
for(const [label,description,href] of [
  ['Business profile',hasProfile?'Application status: '+(current.status||'pending'):'Set up your profile for approval.','/dashboard/pro/profile/'],
  ['Credits & pricing',wallet?.data?wallet.data.balance+' credits available':current?'View your wallet':'Receive 6 starter credits after setup.','/dashboard/pro/tools/credits/'],
  ['Notifications',notifications?.[0]?.title||'See updates about jobs and quotations.','/dashboard/pro/notifications/'],
  ['Jobs','Track work assigned to your business.','/dashboard/pro/tools/jobs/']
]){
 const item=link('',href,'');item.append(E('strong',null,label),E('span',null,description));start.append(item);
}
main.append(start);
}
const left=E('div');
if(!overview){
  main.append(E('h1','workspace-page-title',view==='profile'?'Business profile':'Notifications'),left);
}
if(view==='profile'){

const business=panel('Business profile','Your public professional identity and registration progress');business.id='profile';
if(!hasProfile){const empty=E('div','business-empty');add(empty,E('div','business-empty-icon','▣'),E('h3',null,hasDraft?'Your profile is almost ready':'Create your business profile'),E('p',null,hasDraft?'We found saved registration details on this browser. Review them before submitting your business for approval.':'Tell customers about your business, the professions you offer and the areas you serve.'));empty.append(link(hasDraft?'Review saved details':'Start business setup','/pro/'));business.append(empty);
if(hasDraft){const submit=E('button','business-action secondary','Submit saved business for review');submit.onclick=async()=>{if(!draft.business_name){state('Complete the business name before submitting.',true);return}submit.disabled=true;state('Submitting your business profile…');try{
  const retryKey='mp-business-application:'+user.id;
  let applicationId=localStorage.getItem(retryKey);
  if(!applicationId){applicationId=crypto.randomUUID();localStorage.setItem(retryKey,applicationId);}
  const services=Array.isArray(draft.services)?draft.services:JSON.parse(draft.services||'[]');
  const {error}=await db.rpc('submit_business_application',{application_id:applicationId,details:{...draft,services}});
  if(error)throw error;
}catch(error){state(error.message||'Could not submit your business. Review the saved details and retry.',true);submit.disabled=false;return;}
state('Your business profile was submitted for review.');render()};business.append(submit)}
}else for(const p of pros){const row=E('div','business-profile-row'),info=E('div');add(info,E('strong',null,p.business_name),E('small',null,'Professional listing'));const badge=E('span','business-pill '+(p.status==='approved'?'approved':p.status==='pending'?'pending':''),p.status||'Pending');add(row,info,badge);business.append(row)}left.append(business);
const previewPanel=panel('Business logo preview','Preview a JPG, PNG or WebP up to 5 MB on this device.');
const upload=E('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp';upload.setAttribute('aria-label','Choose a business logo preview');
const image=E('img','business-logo-preview');image.alt='Business logo preview';image.hidden=true;
const logoStatus=E('p');logoStatus.setAttribute('role','status');
upload.onchange=()=>{
 const file=upload.files?.[0];if(!file)return;
 if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){
   logoStatus.textContent='Choose a JPG, PNG or WebP up to 5 MB.';upload.value='';return;
 }
 const url=URL.createObjectURL(file);
 image.onload=()=>URL.revokeObjectURL(url);image.onerror=()=>{URL.revokeObjectURL(url);image.hidden=true;};
 image.src=url;image.hidden=false;logoStatus.textContent='';
};
previewPanel.append(upload,image,logoStatus);left.append(previewPanel);
}
if(view==='notifications'){
const updates=panel('Latest updates','Recent account and marketplace notifications');updates.id='notifications';if(noticeError)updates.append(E('p','business-panel-sub','Notifications are temporarily unavailable.'));else if(!notifications?.length){const empty=E('div','business-empty');add(empty,E('h3',null,'You’re all caught up'),E('p',null,'New updates about your account will appear here.'));updates.append(empty)}else for(const n of notifications){const item=E('div','business-profile-row'),body=E('div');add(body,E('strong',null,n.title||'Notification'),E('small',null,n.body||''));item.append(body);updates.append(item)}left.append(updates);
}
shell.append(side,main,MushaWorkspace.businessMobileNav());root.replaceChildren(shell);if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()}
db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')authRedirect()});render().catch(e=>{MushaWorkspace.failure(root,'Unable to open your business dashboard. Please try again.')})})();