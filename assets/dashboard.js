(() => {
  'use strict';
  if (document.body.dataset.redirecting) return;
  const {el, anchor, frame, date, notifications, notificationFields, serviceTitle} = MushaPortal;
  const {failure, signIn} = MushaWorkspace;
  const root = document.getElementById('dashContent');
  const status = document.getElementById('dashStatus');
  const view = document.body.dataset.view;
  const base = '/dashboard/customer/';
  const navigate = () => signIn('customer');
  const db = MushaWorkspace.client();
  const requestLink = () => anchor('New request','/request/','portal-primary');
  const pretty = value => ({open:'Finding professionals',quoted:'Quotations received',assigned:'Professional selected',
    completed:'Completed',cancelled:'Cancelled'})[value] || 'Pending';

  function panel(title) {
    const section = el('section','portal-panel');
    section.append(el('h2',null,title));
    return section;
  }

  async function load() {
    const {data:{user},error} = await db.auth.getUser();
    if (!user && (!error || error.name==='AuthSessionMissingError' || error.status===401)) return navigate();
    if (error) throw error;
    if (!user.email_confirmed_at) return failure(status,'Confirm your email to open your dashboard.',false);
    if (user.user_metadata?.account_type==='pro') return location.replace('/dashboard/pro/');
    const signOut = async () => {
      const result = await db.auth.signOut();
      if (result.error) throw result.error;
      navigate();
    };
    const main = el('main');
    const isOverview = view==='overview';
    const head = el('div','portal-page-head');
    const titles = {overview:'Your dashboard',requests:'My requests',companies:'Find a professional',notifications:'Notifications',settings:'Settings'};
    const heading = el('div');
    heading.append(el('h1',null,titles[view]));
    if (isOverview) heading.append(el('p',null,'Request a service and keep track of the work.'));
    head.append(heading);
    if (isOverview || view==='requests') head.append(requestLink());
    main.append(head);
    root.replaceChildren(frame({role:'customer',main,user,signOut,db}));
    status.hidden = true;
    MushaWorkspace.trackActivity(db);
    if (view==='companies') {
      try { await MushaDirect.directory(main,db,user); } catch { failure(main,'Company directory could not be loaded.'); }
      return;
    }
    if (view==='settings') {
      const contact = panel('Contact details');
      const security = panel('Account security');
      security.append(anchor('Manage email and password','/account/?role=customer&view=settings','portal-link'));
      main.append(contact,security);
      try { await MushaWorkspaceSettings.contact(contact,db,user); }
      catch { failure(contact,'Contact details could not be loaded.'); }
      return;
    }
    if (view==='notifications') {
      const notices = panel('Recent updates');
      main.append(notices);
      const loading = MushaWorkspace.loadingRow(notices);
      const result = await MushaWorkspace.withTimeout(db.from('notifications').select(notificationFields)
        .eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(30));
      loading.remove();
      if (result.error) return failure(notices,'Notifications could not be loaded.');
      notifications(notices,db,user,result.data);
      return;
    }
    const target=new URLSearchParams(location.search).get('request')||(/^#job-/.test(location.hash)?location.hash.slice(5):null);
    const detailId=!isOverview&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target||'')?target:null;
    const detailUrl=id=>base+'requests/?'+new URLSearchParams({request:id});
    const requests=panel(detailId?'Request details':isOverview?'Recent requests':'Request history');main.append(requests);
    const list=el('div','portal-request-list');
    const fields='id,title,requested_service,status,created_at,service_slug,town_slug,claimed_count,customer_closed_at,urgency,budget_usd,work_mode';
    function summary(job){
      const row=anchor('',detailUrl(job.id),'queue-row customer-queue-row');
      const top=el('div','compact-lead-top');top.append(el('strong',null,serviceTitle(job)),el('b',null,job.budget_usd==null?'':'US$'+job.budget_usd));
      const place=window.places?.find(p=>p.slug===job.town_slug);
      const where=job.work_mode==='remote'?'Remote':([place?.name,place?.province].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')||job.town_slug?.replaceAll('-',' ')||'On-site');
      const meta=el('span','compact-lead-location',where+' · '+date(job.created_at));
      const badges=el('div','compact-lead-badges');
      function sticker(label,kind){const s=el('span',null,label);s.dataset.kind=kind;badges.append(s);}
      sticker(job.customer_closed_at?'Closed — professional found':job.status==='assigned'?'In progress':pretty(job.status),job.status==='completed'?'done':job.status==='cancelled'?'closed':'assigned');
      if(job.status==='open'&&(job.urgency==='Today'||/urgent|emergency/i.test(job.urgency||'')))sticker('Urgent','urgent');
      if(job.status==='open'&&Number.isInteger(job.claimed_count)){
        const meter=el('span','market-slots');meter.setAttribute('aria-hidden','true');
        for(let i=0;i<5;i++)meter.append(el('i',i<job.claimed_count?'filled':null));
        badges.append(meter,el('small',null,job.claimed_count+'/5 claimed'));
      }
      row.append(top,meta,badges,el('span','queue-view-more','View more ›'));return row;
    }
    if(!detailId){
      let active='all',page=0,revision=0;
      const filters=el('div','portal-toolbar'),paging=el('div','portal-toolbar queue-pagination'),note=el('p','feed-status');
      const previous=el('button','portal-outline','Previous page'),next=el('button','portal-outline','Next page');previous.type=next.type='button';
      const options=[['all','All'],['active','In progress'],['completed','Closed / completed']];
      async function refresh(){
        const run=++revision;previous.disabled=next.disabled=true;note.textContent='Loading requests…';
        let q=db.from('jobs').select(fields).eq('customer_id',user.id).order('created_at',{ascending:false}).order('id',{ascending:false});
        if(active==='active')q=q.not('status','in','(completed,cancelled)');
        if(active==='completed')q=q.in('status',['completed','cancelled']);
        const size=isOverview?5:30;
        const result=await MushaWorkspace.withTimeout(q.range(page*size,page*size+size));
        if(run!==revision)return;
        if(result.error){note.textContent='Requests could not be loaded. Reload to retry.';return;}
        const rows=result.data||[];list.replaceChildren(...rows.slice(0,size).map(summary));
        note.textContent=rows.length?(isOverview?'Recent activity':'Page '+(page+1)):'No requests in this view.';
        previous.hidden=page===0;next.hidden=rows.length<=size;previous.disabled=next.disabled=false;
        for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.filter===active));
      }
      for(const [key,label] of options){const button=el('button','portal-outline',label);button.type='button';button.dataset.filter=key;button.onclick=()=>{active=key;page=0;refresh().catch(()=>{note.textContent='Could not load requests.';});};filters.append(button);}
      previous.onclick=()=>{if(page>0){page--;refresh().catch(()=>{note.textContent='Could not load requests.';});}};
      next.onclick=()=>{page++;refresh().catch(()=>{note.textContent='Could not load requests.';});};
      if(!isOverview)requests.append(filters);
      requests.append(note,list);if(isOverview)requests.append(anchor('View all requests',base+'requests/','portal-link'));else {paging.append(previous,next);requests.append(paging);}
      await refresh();return;
    }
    requests.append(anchor('← Back to requests',base+'requests/','portal-link'),list);
    const loading=MushaWorkspace.loadingRow(requests);
    const result=await MushaWorkspace.withTimeout(db.from('jobs').select(fields).eq('customer_id',user.id).eq('id',detailId).maybeSingle());
    loading.remove();
    if(result.error||!result.data)return failure(requests,'Request unavailable.');
    const jobs=[result.data];
    for (const job of jobs) {
      const row = el('article','portal-request');
      row.dataset.job = job.id;
      row.dataset.status = job.status;
      row.id = 'job-'+job.id;
      const title = el('div','portal-request-heading');
      const copy = el('div');
      copy.append(el('h3',null,serviceTitle(job)),el('small',null,date(job.created_at)));
      title.append(copy,el('span','portal-status',job.customer_closed_at ? 'Closed — professional found' : pretty(job.status)));
      const tools = el('div','portal-request-body');
      tools.append(anchor('Request again','/request/?'+new URLSearchParams({
        service:job.requested_service||job.service_slug||job.title,location:job.town_slug||''
      }),'portal-link'));
      const progress = el('p','portal-status');
      const count = job.claimed_count;
      if(job.status==='open'&&(job.urgency==='Today'||/urgent|emergency/i.test(job.urgency||'')))title.append(el('span','queue-urgent-sticker','Urgent'));
      progress.textContent = Number.isInteger(count) ? count+' of 5 professionals claimed' : 'Claim count unavailable';
      const next = el('p',null,job.status==='open' ? (count>0 ? 'Review interested professionals and contact them when available.' : 'We are finding matching professionals for your request.') : 'Review your request details below.');
      tools.prepend(progress,next);
      progress.className='portal-request-progress';
      if(Number.isInteger(count)) {
        const meter=el('span','market-slots');
        meter.setAttribute('aria-hidden','true');
        for(let i=0;i<5;i++) meter.append(el('i',i<count?'filled':null));
        progress.append(meter);
      }
      if (job.status==='open') {
        const closure = el('section','market-feature');
        closure.append(el('h4',null,'Have you found a professional?'));
        const yes = el('button','portal-primary','Yes, close request');
        const no = el('button','portal-outline','Keep looking');
        const notice = el('p'); notice.setAttribute('role','status');
        yes.type = no.type = 'button';
        no.onclick = () => { notice.textContent = 'Your request remains open.'; };
        yes.onclick = async () => {
          if (!window.confirm('Close this request and stop new professionals from claiming it?')) return;
          yes.disabled = no.disabled = true;
          try {
            const result = await MushaWorkspace.withTimeout(db.rpc('close_customer_request',{request_id:job.id}));
            if (result.error) throw result.error;
            location.hash = row.id;
            location.reload();
          } catch {
            notice.textContent = 'Could not close your request. Please try again.';
            yes.disabled = no.disabled = false;
          }
        };
        closure.append(yes,no,notice);
        tools.append(anchor('Browse companies / send special request','/dashboard/customer/companies/?'+new URLSearchParams({job:job.id}),'portal-outline'));
        tools.append(closure);
      }
      row.append(title,tools);
      list.append(row);
    }
    const selected = document.getElementById(location.hash.slice(1));
    if (selected) selected.scrollIntoView({block:'nearest'});
    await MushaMarket.customer(requests,db,jobs,user.id);
    const job=jobs[0],body=list.querySelector('.portal-request-body');
    if(!body)return;
    const closure=Array.from(body.children).find(n=>n.querySelector('h4')?.textContent==='Have you found a professional?');
    if(closure)body.append(closure);
    if(job.work_mode==='local'){
      const locationPanel=el('section','market-feature');locationPanel.append(el('h4',null,'Job location'));
      const area=window.places?.find(p=>p.slug===job.town_slug);
      const data=await db.from('job_contacts').select('address,exact_lat,exact_lon,private_description').eq('job_id',job.id).eq('customer_id',user.id).maybeSingle();
      const own=data.error?null:data.data;
      if(own?.private_description){const work=el('section','market-feature');work.append(el('h4',null,'Your job description'),el('p',null,own.private_description));body.prepend(work);}
      if(own?.address)locationPanel.append(el('p',null,own.address));
      if(area)locationPanel.append(el('p',null,[area.name,area.province].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')));
      const pin=Number.isFinite(own?.exact_lat)&&Number.isFinite(own?.exact_lon);
      const center=pin?{lat:own.exact_lat,lon:own.exact_lon}:await window.MushaLocalMap?.resolveArea(area,db,window.places||[]);
      const lat=center?.lat,lon=center?.lon;
      const host=el('div');locationPanel.append(host);
      const interested=Array.from(body.children).find(n=>n.querySelector('h4')?.textContent==='Interested professionals');
      body.insertBefore(locationPanel,interested||closure||null);
      if(window.MushaLocalMap&&Number.isFinite(lat)&&Number.isFinite(lon)){if(!pin&&center.label)locationPanel.insertBefore(el('small',null,'Approximate center: '+center.label),host);MushaLocalMap.mount(host,{lat,lon,span:pin?.012:.085,marker:pin,radiusKm:pin?0:7});}
      else host.textContent='No mapped location pin is available for this request.';
    }
  }

  if (!db) failure(status,'Authentication is temporarily unavailable.');
  else {
    db.auth.onAuthStateChange(event => { if (event==='SIGNED_OUT') navigate(); });
    load().catch(() => failure(status,'Your dashboard could not be opened. Check your connection and try again.'));
  }
})();
