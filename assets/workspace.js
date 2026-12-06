(() => {
  'use strict';
  const root = '/dashboard/';
  const businessTools = root + 'pro/tools/';
  const tools = {requests:'Leads',jobs:'Jobs',credits:'Credits & pricing',estimator:'Job estimator',settings:'Business settings'};
  const dashboardRoutes = {
    customer: ['', 'requests/', 'notifications/', 'settings/'],
    pro: ['', 'profile/', 'notifications/', ...Object.keys(tools).map(name=>'tools/'+name+'/')]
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
  function businessMobileNav(){
    const nav=document.createElement('nav');
    nav.className='business-mobile-nav';
    nav.setAttribute('aria-label','Business navigation');
    for(const [label,glyph,href,section] of [
      ['Home','⌂',root+'pro/',[root+'pro/',root+'pro/profile/']],
      ['Leads','☷',businessTools+'requests/',[businessTools+'requests/']],
      ['Jobs','▣',businessTools+'jobs/',[businessTools+'jobs/',businessTools+'estimator/']],
      ['Credits','◈',businessTools+'credits/',[businessTools+'credits/']],
      ['Settings','⚙',businessTools+'settings/',[businessTools+'settings/']]
    ]){
      const link=document.createElement('a');link.href=href;
      const icon=document.createElement('span');icon.textContent=glyph;icon.setAttribute('aria-hidden','true');
      link.append(icon,document.createTextNode(label));
      if(section.includes(page))link.classList.add('active');
      if(href===page)link.setAttribute('aria-current','page');
      nav.append(link);
    }
    return nav;
  }
  async function businessLogo(db,user,pro){
    if(!pro)return null;
    const {data}=await db.storage.from('business-logos').createSignedUrl(user.id+'/'+pro.id+'/logo',3600);
    return data?.signedUrl||null;
  }
  function businessHeader(user,businessName,logoUrl){
    const header=document.createElement('header');
    header.className='business-header';
    const brand=document.createElement('a');brand.className='business-header-brand';brand.href=root+'pro/';
    const logo=document.createElement('img');logo.src='/assets/logo.webp';logo.alt='';logo.width=34;logo.height=34;
    brand.append(logo,document.createTextNode('MushaPros Business'));
    const nav=businessMobileNav();nav.className='business-desktop-nav';
    const account=document.createElement('a');account.href=businessTools+'settings/';account.className='business-header-account';
    account.setAttribute('aria-label','Business account settings');
    const name=businessName||user.email||'Business account';
    const initial=document.createElement('span');initial.className='business-header-initial';initial.textContent=Array.from(name)[0].toLocaleUpperCase();
    const colors=['#235a88','#235e45','#864216','#62417b','#17646a'];
    const hash=Array.from(user.id).reduce((total,character)=>(Math.imul(total,31)+character.charCodeAt(0))>>>0,0);
    initial.style.backgroundColor=colors[hash%colors.length];
    if(logoUrl){const image=document.createElement('img');image.src=logoUrl;image.alt='Company logo';image.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';image.onload=()=>initial.replaceChildren(image);logo.src=logoUrl;logo.style.cssText='border-radius:50%;object-fit:cover';logo.onerror=()=>{logo.onerror=null;logo.src='/assets/logo.webp';};}
    const label=document.createElement('span');label.className='business-header-name';label.textContent=name;
    account.append(initial,label);header.append(brand,nav,account);
    return header;
  }
  window.MushaWorkspace={tools,businessTools,signIn,failure,businessMobileNav,businessHeader,businessLogo};
})();
