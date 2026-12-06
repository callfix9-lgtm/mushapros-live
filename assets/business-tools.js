(()=>{'use strict';
const root=document.getElementById('businessTools'),url='https://yezxymvgvxcvmmerizww.supabase.co',key='sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V';
const view=document.body.dataset.view;
const {tools:pages,businessTools,signIn,failure}=MushaWorkspace;
const pageUrl=id=>businessTools+id+'/';
const db=window.supabase?.createClient(url,key,{auth:{detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
const E=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n};
const add=(p,...nodes)=>{p.append(...nodes);return p};const heading=(title,sub)=>{const p=E('div');add(p,E('h2',null,title),E('p',null,sub));return p};
const panel=(title,sub)=>{const p=E('section','tools-panel');p.append(heading(title,sub));return p};
const field=(form,label,name,type='text',options=null)=>{const l=E('label',null,label);l.htmlFor='tool_'+name;let input;if(options){input=E('select');for(const [v,t]of options){const o=E('option',null,t);o.value=v;input.append(o)}}else input=E(type==='textarea'?'textarea':'input');input.id='tool_'+name;input.name=name;if(!options&&type!=='textarea')input.type=type;form.append(l,input);return input};
const button=(text,fn)=>{const b=E('button',null,text);b.type='button';b.onclick=fn;return b};
const note=(p,s)=>p.append(E('p','tools-status',s));
function estimate({budget,urgency,complexity,size,property,ready}){const v=Math.max(0,Number(budget)||0);const base=v<50?8:v<150?10:v<400?12:v<1000?16:v<2500?24:30;const u={flexible:-10,week:0,today:25}[urgency]||0;const c={simple:-10,standard:0,complex:25}[complexity]||0;const s={single:-5,multiple:10,large:20}[size]||0;const p={residential:0,commercial:10,industrial:15}[property]||0;const r={exploring:-20,planning:0,ready:10}[ready]||0;const adjustment=Math.max(-40,Math.min(75,u+c+s+p+r));return {base,adjustment,credits:Math.max(1,Math.ceil(base*(1+adjustment/100)))}} 
async function init(){if(!db){failure(root,'Authentication is temporarily unavailable.');return}const {data:{user},error}=await db.auth.getUser();if(error||!user){if(!user&&(!error||error.name==='AuthSessionMissingError'||error.status===401)){signIn('pro');return}throw error}if(!user.email_confirmed_at){failure(root,'Please verify your email to open business tools.',false);return}if(user.user_metadata?.account_type==='customer'){location.replace('/dashboard/customer/');return}
const {data:pros,error:pe}=await db.from('professionals').select('id,business_name,status').eq('owner_id',user.id).order('created_at',{ascending:false});const current=pros?.find(item=>item.status==='approved')||pros?.[0];
root.replaceChildren();const shell=E('div','business-shell'),side=E('aside','business-sidebar'),main=E('main','tools-main');const brand=E('a','business-brand');brand.href='/dashboard/pro/';add(brand,E('span','business-brand-mark','M'),E('span',null,'MushaPros Business'));side.append(brand);const sideNav=E('nav','tools-sidebar-nav');for(const [label,href]of [['Overview','/dashboard/pro/'],['Business profile','/dashboard/pro/profile/'],['Notifications','/dashboard/pro/notifications/'],...Object.entries(pages).map(([id,label])=>[label,pageUrl(id)]),['Marketplace','/']]){const active=href===pageUrl(view);const a=E('a',active?'active':'',label);a.href=href;if(active)a.setAttribute('aria-current','page');sideNav.append(a)}side.append(sideNav);const bottom=E('div','business-side-bottom');add(bottom,E('strong',null,user.email),E('span',null,'Professional workspace'));side.append(bottom);
const top=E('div','tools-head'),left=E('div');add(left,E('div','business-eyebrow','PROFESSIONAL WORKSPACE'),E('h1',null,pages[view]));top.append(left);const home=E('a','business-action secondary','← Overview');home.href='/dashboard/pro/';top.append(home);main.append(top);
const nav=E('nav','tools-tabs');nav.setAttribute('aria-label','Business tools');
for(const [id,label] of Object.entries(pages)){
  const item=E('a','tools-tab'+(id===view?' active':''),label);item.href=pageUrl(id);
  if(id===view)item.setAttribute('aria-current','page');
  nav.append(item);
}
const section=E('section','tools-section');section.id=view;main.append(nav,section);
shell.append(side,main,MushaWorkspace.businessMobileNav());root.append(shell);
if(view==='requests'){
const requests=section;const intro=panel('Available customer requests','Review requests and assess whether a job matches your services. Choose your services and coverage to receive relevant requests. Quotations are free during beta.');requests.append(intro);const requestList=E('div');intro.append(requestList);if(pe){requestList.append(E('p','tools-empty','Business profile could not be loaded. Please refresh to retry.'))}else if(!current){requestList.append(E('div','tools-empty','Complete and submit your business profile before browsing requests.'))}else{Promise.resolve().then(()=>window.MushaMarket.professional(requestList,db,{...current,owner_id:user.id})).then(()=>{if(location.hash==='#matching-preferences')document.getElementById('matching-preferences')?.scrollIntoView()}).catch(()=>requestList.append(E('p','tools-empty','Matching requests could not be loaded. Refresh to retry.')))}

return;
}
if(view==='jobs'){
  if(pe){failure(section,'Your business profile could not be loaded.');return;}
  if(!current){section.append(panel('Set up your business','Assigned jobs will appear here after setup and approval.'));return;}
  const estimatorLink=E('a','business-action secondary','Job estimator');
  estimatorLink.href=pageUrl('estimator');
  section.append(estimatorLink);
  await MushaMarket.businessFeed(section,db,{...current,owner_id:user.id},'jobs');
  return;
}
if(view==='credits'){
  await window.renderCreditPackages(section,db,user,current);
  return;
}
if(view==='estimator'){
const estimator=section;const eg=E('div','tools-grid');estimator.append(eg);const form=panel('Estimate lead credit cost','Uses project budget plus urgency, complexity, size, property type and hiring readiness. These are estimates, not live deductions.');const budget=field(form,'Estimated job value (USD)','budget','number');budget.min='0';budget.value='150';const urgency=field(form,'How soon is the work needed?','urgency','text',[['flexible','Flexible'],['week','Within a week'],['today','Emergency / today']]);const complexity=field(form,'Job complexity','complexity','text',[['simple','Simple repair'],['standard','Standard work'],['complex','Complex project']]);const size=field(form,'Project size','size','text',[['single','Single task / unit'],['multiple','Multiple tasks / units'],['large','Large project']]);const property=field(form,'Property type','property','text',[['residential','Residential'],['commercial','Commercial'],['industrial','Industrial']]);const ready=field(form,'Customer hiring readiness','ready','text',[['exploring','Exploring options'],['planning','Planning / comparing quotes'],['ready','Budget secured / ready to hire']]);const result=E('div','tools-result');const update=()=>{const r=estimate({budget:budget.value,urgency:urgency.value,complexity:complexity.value,size:size.value,property:property.value,ready:ready.value});result.replaceChildren(E('strong',null,r.credits+' credits'),E('p',null,'Base '+r.base+' credits · '+(r.adjustment>=0?'+':'')+r.adjustment+'% adjustment · Rounded up'));};[budget,urgency,complexity,size,property,ready].forEach(x=>x.addEventListener('input',update));form.append(result);update();eg.append(form);const how=panel('How the calculation works','The customer answers questions; the system estimates the credit cost before a professional unlocks a lead.');how.append(E('p',null,'Base credits by estimated job value: under $50 → 8; $50–149 → 10; $150–399 → 12; $400–999 → 16; $1,000–2,499 → 24; $2,500+ → 30.'));how.append(E('p',null,'Urgency, complexity, project size, property type and readiness adjust the base by a combined −40% to +75%. The result is rounded up to a whole credit.'));how.append(E('div','tools-banner','Preview only. No credits are deducted by this calculator. Customer request integration and secure lead unlocking are separate launch tasks.'));eg.append(how);
return;
}
const settings=section;const sg=E('div','business-settings-grid');settings.append(sg);
const identity=panel('Contact details','The name and phone number on your account.');
sg.append(identity);
MushaWorkspaceSettings.contact(identity,db,user).catch(()=>identity.append(E('p','tools-status','Contact details could not be loaded. Refresh to try again.')));
if(current)identity.append(E('p','tools-muted','Registered business: '+current.business_name));
const matching=panel('Matching preferences','Save the services you provide and the towns you cover. Eligible services can receive remote jobs from anywhere.');
const manage=E('a','business-action settings-link','Manage matching preferences');manage.href=pageUrl('requests')+'#matching-preferences';matching.append(manage);
const security=panel('Account security','Manage the email address and password you use to sign in.');
const securityLink=E('a','business-action settings-link','Manage account security');securityLink.href='/account/?role=pro&view=settings';security.append(securityLink);
const account=panel('Business profile','Manage your registered business details and approval.');
const profileLink=E('a','business-action settings-link','View business profile');profileLink.href='/dashboard/pro/profile/';account.append(profileLink);
const signOutStatus=E('p','tools-status');signOutStatus.setAttribute('role','status');
const signOut=button('Sign out',async()=>{
  signOut.disabled=true;
  const {error}=await db.auth.signOut();
  if(error){signOutStatus.textContent='Could not sign out. Please try again.';signOut.disabled=false;return;}
  location.replace('/account/?role=pro&view=login');
});
signOut.className='business-action secondary settings-link';
security.append(signOut,signOutStatus);
sg.append(matching,account,security);
}
init().catch(()=>{
  const target=root.querySelector('.tools-section')||root;
  failure(target,'Unable to open this business page. Please try again.');
});
})();
