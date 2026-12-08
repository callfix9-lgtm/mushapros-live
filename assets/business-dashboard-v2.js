(()=>{'use strict';if(document.body.dataset.redirecting)return;const view=document.body.dataset.view,overview=view==='overview';const db=MushaWorkspace.client();const root=document.getElementById('businessApp');const E=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=String(txt);return x};const add=(parent,...children)=>{parent.append(...children);return parent};const link=(text,href,cls='business-action')=>{const a=E('a',cls,text);a.href=href;return a};const state=(text,error=false)=>{const el=document.getElementById('businessNotice');if(el){el.textContent=text;el.classList.toggle('error',error)}};const icon=(s)=>E('span','business-stat-icon',s);const panel=(title,subtitle)=>{const p=E('section','business-panel');const h=E('div','business-panel-head'),left=E('div');add(left,E('h2',null,title),E('p','business-panel-sub',subtitle));add(h,left);add(p,h);return p};const stat=(label,value,detail,symbol)=>{const p=E('article','business-stat');const top=E('div','business-stat-top');add(top,E('span',null,label),icon(symbol));add(p,top,E('strong',value.length>13?'status-value':null,value),E('small',null,detail));return p};const authRedirect=()=>MushaWorkspace.signIn('pro');if(!db){MushaWorkspace.failure(root,'Authentication is temporarily unavailable.');return}async function render(){const {data:{user},error}=await db.auth.getUser();if(error||!user){if(!user&&(!error||error.name==='AuthSessionMissingError'||error.status===401)){authRedirect();return}throw error}if(!user.email_confirmed_at){MushaWorkspace.failure(root,'Please verify your email to open your business dashboard.',false);return}if(user.user_metadata?.account_type==='customer'){location.replace('/dashboard/customer/');return}
const [profileResult,proResult,notificationResult]=await Promise.all([
  overview?db.from('profiles').select('full_name').eq('id',user.id).maybeSingle():{},
  db.from('professionals').select('id,business_name,status,created_at').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(20),
  overview?db.from('notifications').select(MushaPortal.notificationFields).eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(overview?1:30):{}
]);
const {data:profile}=profileResult;
const {data:pros,error:proError}=proResult;
const {data:notifications}=notificationResult;
const current=pros?.find(item=>item.status==='approved')||pros?.[0];
const logoUrl=await MushaWorkspace.businessLogo(db,user,current).catch(()=>null);
const wallet=overview&&current?await db.from('credit_wallets').select('balance').eq('professional_id',current.id).maybeSingle():null;
let draft={};try{draft=MushaProDraft.forAccount(user.id)}catch{}const hasProfile=!!pros?.length,hasDraft=!!draft.business_name;const name=(profile?.full_name||'').trim().split(' ')[0];

const main=E('main','business-main');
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

const business=panel('Registered businesses','Check approval status and manage your listing.');business.id='profile';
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
if(current){
const preferences=panel('Services and coverage','Your registered trades automatically determine which customer requests you receive. Add more services or locations whenever your business expands.');
const app=await db.from('business_applications').select('services,city,coverage,work_mode').eq('professional_id',current.id).maybeSingle();
if(app.data){preferences.append(E('p',null,'Registered professions: '+(app.data.services||[]).join(', ')),E('p',null,[app.data.city,app.data.coverage,app.data.work_mode].filter(Boolean).join(' · ')));}
preferences.append(link('Manage services and coverage','/dashboard/pro/tools/requests/#matching-preferences'));left.append(preferences);
const previewPanel=panel('Company logo','Upload your company logo. It is saved to your account and displayed in your dashboard on every device. JPG, PNG or WebP, maximum 5 MB.');
const upload=E('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp';upload.hidden=true;
const image=E('img','business-logo-preview');image.alt='Company logo';image.hidden=!logoUrl;if(logoUrl)image.src=logoUrl;
const choose=E('button','business-action',logoUrl?'Change company logo':'Upload company logo');choose.type='button';choose.onclick=()=>upload.click();
const logoStatus=E('p');logoStatus.setAttribute('role','status');
upload.onchange=async()=>{const file=upload.files?.[0];if(!file)return;if(file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){logoStatus.textContent='Choose a JPG, PNG or WebP up to 5 MB.';return;}
choose.disabled=true;logoStatus.textContent='Saving company logo…';
try{const result=await db.storage.from('business-logos').upload(user.id+'/'+current.id+'/logo',file,{upsert:true,contentType:file.type,cacheControl:'60'});if(result.error)throw result.error;await render();}catch(e){logoStatus.textContent=e.message||'Logo could not be saved.';}finally{choose.disabled=false;upload.value='';}};
previewPanel.append(image,choose,upload,logoStatus);left.append(previewPanel);
const portfolio=panel('Previous work portfolio','Upload photos you have permission to share with customers.');left.append(portfolio);MushaMarket.photoPanel(portfolio,db,current.id,'portfolio',user.id).catch(e=>portfolio.append(E('p',null,e.message)));
}
}
if(view==='notifications'){
  const updates=panel('Recent updates','');
  const entries=E('div');
  updates.append(entries);
  let request=0;
  async function refreshNotices(){
    const index=++request;
    try{
      const result=await MushaWorkspace.withTimeout(db.from('notifications')
        .select(MushaPortal.notificationFields+',lead_id').eq('recipient_id',user.id)
        .order('created_at',{ascending:false}).limit(30));
      if(result.error)throw result.error;
      const previews=await MushaMarket.notificationPreviews(db,current,result.data).catch(()=>new Map());
      if(index!==request)return;
      entries.replaceChildren();
      MushaPortal.notifications(entries,db,user,result.data,row=>{
        const summary=previews.get(row.lead_id);
        return summary&&row.title==='New matching request'?MushaMarket.leadNotification(summary):null;
      });
    }catch{
      if(index===request && !entries.childElementCount)MushaWorkspace.failure(entries,'Notifications could not be loaded.');
    }
  }
  refreshNotices();
  const channel=db.channel('musha-pro-notices-'+user.id).on('postgres_changes',{
    event:'INSERT',schema:'public',table:'notifications',filter:'recipient_id=eq.'+user.id
  },refreshNotices).subscribe(status=>{if(status==='SUBSCRIBED')refreshNotices();});
  window.addEventListener('online',refreshNotices);
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return;
    window.removeEventListener('online',refreshNotices);
    db.removeChannel(channel);
  });
  left.append(updates);
}
const signOut=async()=>{const {error}=await db.auth.signOut();if(error)throw error;authRedirect();};
root.replaceChildren(MushaPortal.frame({role:'pro',main,user,name:current?.business_name,avatar:logoUrl,signOut,db}));
if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')authRedirect();});
render().then(()=>{if(document.querySelector('.portal-frame'))MushaWorkspace.trackActivity(db);}).catch(()=>{
  MushaWorkspace.failure(root,'Unable to open your business dashboard. Please try again.');
});
})();
