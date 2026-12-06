(()=>{'use strict';
const url='https://yezxymvgvxcvmmerizww.supabase.co',key='sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V';
const client=window.supabase?.createClient(url,key,{auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});
const role=document.body.dataset.role,main=document.getElementById('dashContent'),state=document.getElementById('dashStatus'),logout=document.getElementById('dashLogout');
const el=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=String(txt);if(cls)x.className=cls;return x};
const card=(title,detail)=>{const box=el('article',undefined,'dash-card');box.append(el('h3',title),el('p',detail));return box};
const status=(msg)=>state.textContent=msg;
const redirect=()=>{location.replace('/account/?role='+role+'&view=login')};
if(!client){status('Unable to load authentication. Refresh the page.');return}
logout.addEventListener('click',async()=>{const {error}=await client.auth.signOut();if(error)status(error.message);else redirect()});
async function load(){
try{
const {data:{user},error:authError}=await client.auth.getUser();if(authError||!user){redirect();return}
if(!user.email_confirmed_at){status('Please verify your email before using your dashboard. Check your inbox and spam folder.');return}
const declared=user.user_metadata?.account_type;
if(declared&&declared!==role){location.replace('/dashboard/'+(declared==='pro'?'pro':'customer')+'/');return}
document.getElementById('dashEmail').textContent=user.email||'Your account';
main.replaceChildren();status('Account verified. Your dashboard is ready.');
const {data:profile,error:profileError}=await client.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle();
if(profileError)status('Account verified. Some profile details could not be loaded: '+profileError.message);
const welcome=el('section',undefined,'dash-welcome');welcome.append(el('h2','Welcome'+(profile?.full_name?', '+profile.full_name:'')+'!'),el('p',role==='pro'?'Manage your professional account and track your approval status.':'Find professionals and manage your service requests.'));main.append(welcome);
const cards=el('div',undefined,'dash-grid');main.append(cards);
if(role==='customer'){
const {data:jobs,error}=await client.from('jobs').select('id,title,status,created_at').eq('customer_id',user.id).order('created_at',{ascending:false}).limit(20);
cards.append(card('My requests',error?'Unable to load requests':(jobs?.length||0)+' requests'),card('Account status','Email verified'),card('Marketplace','Browse services across Zimbabwe'));
const section=el('section',undefined,'dash-section');section.append(el('h2','Recent service requests'));
if(error)section.append(el('p',error.message));else if(!jobs?.length)section.append(el('p','No requests yet. Explore the services to get started.'));else for(const job of jobs)section.append(card(job.title||'Service request','Status: '+job.status));
const a=el('a','Explore services','dash-button');a.href='/services/';section.append(a);main.append(section);
}else{
const {data:pros,error}=await client.from('professionals').select('id,business_name,status,created_at').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(10);
cards.append(card('Business profiles',error?'Unable to load':(pros?.length||0)+' registered'),card('Account status','Email verified'),card('Applications',pros?.[0]?.status||'Not yet submitted'));
const section=el('section',undefined,'dash-section');section.append(el('h2','Your professional profiles'));
if(error)section.append(el('p',error.message));else if(!pros?.length)section.append(el('p','No business profile submitted yet. Complete the onboarding questions, then submit your profile for review.'));else for(const p of pros)section.append(card(p.business_name,'Approval: '+p.status));
const draft=(()=>{try{return JSON.parse(localStorage.getItem('mushapros_pro_draft')||'{}')}catch{return {}}})();
if(!pros?.length&&draft.business_name){const button=el('button','Submit saved business profile for review','dash-button');button.onclick=async()=>{button.disabled=true;status('Submitting business profile…');const {error:pe}=await client.from('profiles').upsert({id:user.id,full_name:draft.full_name||null,phone:draft.phone||null},{onConflict:'id'});if(pe){status('Could not save contact details: '+pe.message);button.disabled=false;return}const {error:be}=await client.from('professionals').insert({owner_id:user.id,business_name:draft.business_name,status:'pending'});if(be){status('Could not submit business: '+be.message);button.disabled=false;return}status('Business profile submitted for staff review.');load()};section.append(button)}
const a=el('a','Complete professional onboarding','dash-button');a.href='/pro/#profile';section.append(a);main.append(section);
}
const {data:notifications,error:notifError}=await client.from('notifications').select('title,body,created_at').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(5);
const notes=el('section',undefined,'dash-section');notes.append(el('h2','Notifications'));if(notifError)notes.append(el('p','Notifications unavailable.'));else if(!notifications?.length)notes.append(el('p','No notifications yet.'));else for(const n of notifications)notes.append(card(n.title,n.body));main.append(notes);
}catch(e){status('Dashboard error: '+(e.message||'Please refresh the page.'))}}
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')redirect()});
load();
})();