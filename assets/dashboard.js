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
    const titles = {overview:'Your dashboard',requests:'My requests',companies:'Companies and special requests',notifications:'Notifications',settings:'Settings'};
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
    const requests = panel(isOverview?'Recent requests':'Request history');
    main.append(requests);
    const loading = MushaWorkspace.loadingRow(requests);
    const result = await MushaWorkspace.withTimeout(db.from('jobs').select('id,title,requested_service,status,created_at,service_slug,town_slug,claimed_count,customer_closed_at')
      .eq('customer_id',user.id).order('created_at',{ascending:false}).limit(isOverview?5:50));
    loading.remove();
    if (result.error) return failure(requests,'Requests could not be loaded.');
    const jobs = result.data;
    if (!jobs.length) {
      requests.append(el('p','portal-empty','No requests yet. Start a request to connect with matching professionals.'));
      return;
    }
    if (isOverview) {
      const list = el('ul','portal-notifications');
      for (const job of jobs) {
        const row = el('li','portal-notification');
        const details = el('div');
        details.append(anchor(serviceTitle(job),base+'requests/#job-'+job.id,'portal-link'),
          el('p',null,date(job.created_at)));
        row.append(details,el('span','portal-status',job.customer_closed_at ? 'Closed — professional found' : pretty(job.status)));
        list.append(row);
      }
      requests.append(list,anchor('View all requests',base+'requests/','portal-link'));
      return;
    }
    const filters = el('div','portal-toolbar');
    const list = el('div','portal-request-list');
    let active = 'all';
    for (const [key,label] of [['all','All'],['active','In progress'],['completed','Closed / completed']]) {
      const button = el('button','portal-outline',label);
      button.type = 'button';
      button.dataset.filter = key;
      button.onclick = () => { active = key; applyFilter(); };
      filters.append(button);
    }
    const noMatches = el('p','portal-empty','No requests in this view.');
    function applyFilter() {
      let visible = 0;
      for (const row of list.children) {
        row.hidden = active==='completed' ? !['completed','cancelled'].includes(row.dataset.status) :
          active==='active' && ['completed','cancelled'].includes(row.dataset.status);
        if (!row.hidden) visible++;
      }
      for (const button of filters.children) button.setAttribute('aria-pressed',String(button.dataset.filter===active));
      noMatches.hidden = visible>0;
    }
    requests.append(filters,list,noMatches);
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
    applyFilter();
    const selected = document.getElementById(location.hash.slice(1));
    if (selected) selected.scrollIntoView({block:'nearest'});
    await MushaMarket.customer(requests,db,jobs,user.id);
  }

  if (!db) failure(status,'Authentication is temporarily unavailable.');
  else {
    db.auth.onAuthStateChange(event => { if (event==='SIGNED_OUT') navigate(); });
    load().catch(() => failure(status,'Your dashboard could not be opened. Check your connection and try again.'));
  }
})();
