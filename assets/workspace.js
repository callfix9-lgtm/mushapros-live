(() => {
  'use strict';
  const root = '/dashboard/';
  const businessTools = root + 'pro/tools/';
  const tools = {requests:'Leads',jobs:'Jobs',credits:'Credit wallet',estimator:'Job estimator',settings:'Business settings'};
  const dashboardRoutes = {
    customer: ['', 'requests/', 'messages/', 'notifications/', 'settings/'],
    pro: ['', 'profile/', 'messages/', 'notifications/', ...Object.keys(tools).map(name=>'tools/'+name+'/')]
  };
  const legacy = {
    '/dashboard/customer/': {overview:'',requests:'requests/',notifications:'notifications/',settings:'settings/'},
    '/dashboard/pro/': {overview:'',profile:'profile/',notifications:'notifications/'}
  };
  const page = location.pathname.replace(/index\.html$/, '');
  const fragment = location.hash.slice(1);
  if (document.body.hasAttribute('data-tools-redirect')) {
    location.replace(businessTools+(Object.hasOwn(tools,fragment)?fragment:'requests')+'/');
    return;
  }
  if (fragment && legacy[page] && Object.hasOwn(legacy[page],fragment)) {
    const target = page+legacy[page][fragment]+location.search;
    if (legacy[page][fragment]) {document.body.dataset.redirecting='true';location.replace(target);}
    else history.replaceState(null,'',target);
  }
  function signIn(role) {
    const base = root+role+'/';
    const explicit = dashboardRoutes[role]?.map(path=>base+path).includes(page) ? page+location.hash : base;
    location.replace('/account/?'+new URLSearchParams({role,view:'login',next:explicit}));
  }
  function failure(container,message,canRetry=true) {
    const box=document.createElement('section');
    box.className='workspace-error';box.setAttribute('role','alert');
    const text=document.createElement('p');text.textContent=message;box.append(text);
    if(canRetry){
      const retry=document.createElement('button');retry.type='button';retry.textContent='Try again';
      retry.onclick=()=>location.reload();box.append(retry);
    }
    container.replaceChildren(box);container.hidden=false;
  }
  const status=document.querySelector('.workspace-loading');
  if(status){
    let waiting;
    let overlay;
    document.addEventListener('click',event=>{
      const link=event.target.closest?.('a[href]');
      if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download'))return;
      const destination=new URL(link.href);
      if(destination.origin!==location.origin||!destination.pathname.startsWith(root)||destination.pathname===location.pathname)return;
      clearTimeout(waiting);
      waiting=setTimeout(()=>{
        overlay=status.cloneNode(true);
        overlay.classList.add('workspace-loading--navigation');
        document.body.append(overlay);
      },150);
    });
    function clearTransition(){
      clearTimeout(waiting);
      overlay?.remove();
      overlay=null;
    }
    window.addEventListener('pagehide',clearTransition);
    window.addEventListener('pageshow',clearTransition);
  }
  async function businessLogo(db,user,pro){
    if(!pro)return null;
    const {data}=await db.storage.from('business-logos').createSignedUrl(user.id+'/'+pro.id+'/logo',3600);
    return data?.signedUrl||null;
  }
  function client() {
    return window.supabase?.createClient('https://yezxymvgvxcvmmerizww.supabase.co',
      'sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V',
      {auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});
  }
  function withTimeout(request) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),12000);
    return Promise.resolve(request.abortSignal(controller.signal)).finally(() => clearTimeout(timer));
  }
  function loadingRow(container) {
    const element = document.createElement('div');
    element.className = 'portal-skeleton';
    element.setAttribute('role','status');
    element.textContent = 'Loading…';
    container.append(element);
    return element;
  }
  let activityStarted = false;
  function trackActivity(db) {
    if (activityStarted) return;
    activityStarted = true;
    const ping = () => {
      if (!document.hidden && navigator.onLine) db.rpc('market_heartbeat').then(() => {}, () => {});
    };
    ping();
    const timer = setInterval(ping,60000);
    document.addEventListener('visibilitychange',ping);
    window.addEventListener('online',ping);
    db.auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return;
      activityStarted = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',ping);
      window.removeEventListener('online',ping);
    });
  }
  window.MushaWorkspace={tools,businessTools,signIn,failure,businessLogo,client,withTimeout,loadingRow,trackActivity};
})();
