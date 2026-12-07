(() => {
  'use strict';
  const {el, anchor, frame, date} = MushaPortal;
  const {client, failure, loadingRow, withTimeout} = MushaWorkspace;
  const app = document.getElementById('staffApp');
  const db = client();
  const path = '/dashboard/staff/';
  const roleNames = {super_admin:'Super Administrator',admin:'Administrator',finance:'Finance',support:'Customer Support'};
  const operations = ['super_admin','admin','support'];
  const managers = ['super_admin','admin'];
  const finance = ['super_admin','finance'];
  const all = Object.keys(roleNames);
  const pages = {
    overview: ['Overview','home',all],
    applications: ['Business approvals','profile',managers],
    customers: ['Customers','people',operations],
    professionals: ['Professionals','people',operations],
    requests: ['Job monitoring','jobs',operations],
    unanswered: ['Unanswered requests','requests',operations],
    quotes: ['Quotations','requests',operations],
    payments: ['Payments & proofs','wallet',finance],
    credits: ['Credit transactions','wallet',finance],
    reports: ['Reporting','requests',['super_admin']],
    permissions: ['Staff permissions','people',['super_admin']],
    audit: ['Audit log','requests',['super_admin']],
    settings: ['Settings','settings',all]
  };
  const cells = {
    applications: [['Business','business_name'],['Location','city'],['Status','status'],['Submitted','created_at']],
    customers: [['Customer','full_name'],['Email','email'],['Phone','phone'],['Verified','email_confirmed_at']],
    professionals: [['Business','business_name'],['Location','city'],['Status','status'],['Registered','created_at']],
    requests: [['Request','title'],['Customer','customer_name'],['Status','status'],['Quotations','quote_count'],['Posted','created_at']],
    unanswered: [['Request','title'],['Customer','customer_name'],['Urgency','urgency'],['Claims','claimed_count'],['Posted','created_at']],
    quotes: [['Request','title'],['Business','business_name'],['Amount','money'],['Status','status'],['Sent','created_at']],
    payments: [['Business','business_name'],['Amount','money'],['Status','status'],['Received','created_at']],
    credits: [['Business','business_name'],['Credits','delta'],['Reason','reason'],['Date','created_at']],
    permissions: [['Email','email'],['Role','role'],['Active','active']],
    audit: [['Action','action'],['Record','entity_type'],['Actor ID','actor_id'],['Date','created_at']]
  };
  const metrics = {
    overview:[['Customers','customers'],['Approved businesses','approved_businesses'],['Pending applications','pending_businesses'],
      ['Open jobs','open_jobs'],['Unanswered requests','unanswered_jobs'],['Pending payments','payments_pending']],
    reports:[['Registrations','registrations'],['Requests','requests'],['Paying businesses','paying_owners'],
      ['Approved payment records','approved_payment_records']]
  };
  const link = page => page==='overview'?path:path+'?'+new URLSearchParams({section:page});
  const login = () => location.replace(path+'?sign-in=1');
  const button = (label, type='button') => Object.assign(el('button','portal-outline',label),{type});
  const input = (label, control) => {
    const field = el('div','staff-field');
    const caption = el('label',null,label);
    control.id = 'staff-field-' + crypto.randomUUID();
    caption.htmlFor = control.id;
    field.append(caption,control);
    return field;
  };

  function clientText(row, key) {
    if (key==='money') return row.currency+' '+row.amount;
    if (key==='created_at') return date(row[key]);
    if (key==='email_confirmed_at' || key==='active') return row[key]?'Yes':'No';
    if (key==='role') return roleNames[row[key]] || '—';
    return row[key] ?? '—';
  }

  function loginForm() {
    const main = el('main','staff-login');
    main.append(el('h1',null,'Staff sign-in'));
    const form = el('form');
    const email = Object.assign(el('input'),{type:'email',autocomplete:'username',required:true});
    const password = Object.assign(el('input'),{type:'password',autocomplete:'current-password',required:true});
    const submit = button('Sign in','submit');
    const status = el('p');
    status.setAttribute('role','status');
    form.append(input('Email',email),input('Password',password),submit,status);
    form.onsubmit = async event => {
      event.preventDefault();
      submit.disabled = true;
      status.textContent = 'Signing in…';
      try {
        const {error} = await db.auth.signInWithPassword({email:email.value,password:password.value});
        if (error) throw error;
        location.replace(path);
      } catch {
        status.textContent = 'Could not sign in. Check your details and try again.';
        submit.disabled = false;
      }
    };
    main.append(form);
    app.replaceChildren(main);
  }

  function actionForm(root, options, onSave) {
    const {operation, target, label, choices, reason} = options;
    const form = el('form','staff-action-form');
    const status = el('p');
    status.setAttribute('role','status');
    const decision = choices && el('select');
    if (decision) {
      decision.required = true;
      decision.add(new Option('Choose an action',''));
      for (const [value,name] of choices) decision.add(new Option(name,value));
      form.append(input('Action',decision));
    }
    const note = reason && Object.assign(el('textarea'),{maxLength:1000,rows:2,required:operation==='followup'});
    if (note) form.append(input(reason,note));
    const save = button(label,'submit');
    form.append(save,status);
    form.onsubmit = async event => {
      event.preventDefault();
      save.disabled = true;
      status.textContent = 'Saving…';
      try {
        const {error} = await withTimeout(db.rpc('portal_staff_action',{
          operation,target:typeof target==='function'?target():target,decision:decision?.value||null,note:note?.value||null
        }));
        if (error) throw error;
        status.textContent = 'Saved.';
        if (note) note.value = '';
        await onSave();
      } catch (error) {
        status.textContent = error.message || 'Could not confirm the change. Refresh and try again.';
      } finally { save.disabled = false; }
    };
    root.append(form);
  }

  function staffContact(job) {
    const panel = el('details','staff-record');
    const body = el('div');
    panel.append(el('summary',null,'Contact, address and request answers'),body);
    let loaded = false, loading = false;
    panel.addEventListener('toggle',async () => {
      if (!panel.open || loaded || loading) return;
      loading = true;
      body.replaceChildren();
      const pending = loadingRow(body);
      try {
        const {data,error} = await withTimeout(db.rpc('market_staff_contact',{lead:job}));
        if (error || !data) throw error || new Error('Request unavailable');
        const list = el('dl');
        for (const [label,value] of [
          ['Name',data.name],['Email',data.email],['Phone',data.phone],['WhatsApp',data.whatsapp],
          ['Address',data.address],['Exact location',Number.isFinite(data.latitude)&&Number.isFinite(data.longitude)
            ? data.latitude+', '+data.longitude : null],['Description',data.description],
          ...MushaQuestions.entries(data.service_slug,data.service_answers||{})
        ]) if (value) list.append(el('dt',null,label),el('dd',null,value));
        body.append(list);
        if(data.photo_paths?.length){
          const photos=el('div','market-gallery');
          const images=await Promise.allSettled(data.photo_paths.map(async path=>{
            const {data,error}=await db.storage.from('market-job-photos').createSignedUrl(path,120);
            if(error)throw error;
            const image=el('img');image.src=data.signedUrl;image.alt='Customer job photo';image.loading='lazy';
            return image;
          }));
          photos.append(...images.filter(image=>image.status==='fulfilled').map(image=>image.value));
          if(!photos.childElementCount)photos.append(el('p',null,'Job photos could not be loaded.'));
          body.append(photos);
        }
        loaded = true;
      } catch { body.append(el('p',null,'Private details unavailable. Close and reopen to retry.')); }
      finally { pending.remove(); loading = false; }
    });
    return panel;
  }

  function details(row, section, reload) {
    const panel = el('details','staff-record');
    panel.append(el('summary',null,'Details'));
    const body = el('div');
    if (row.message || row.about) body.append(el('p',null,row.message||row.about));
    if (row.location) body.append(el('p',null,row.location));
    if (row.budget_usd!=null) body.append(el('p',null,'Budget US$'+row.budget_usd));
    if (row.services?.length) body.append(el('p',null,row.services.join(', ')));
    if (row.coverage) body.append(el('p',null,row.coverage));
    if (row.experience) body.append(el('p',null,row.experience));
    for (const item of row.followups || []) body.append(el('p',null,date(item.created_at)+' · '+item.note));
    if (section==='applications') actionForm(body,{operation:'application',target:row.id,label:'Save decision',
      choices:[['approved','Approve'],['rejected','Reject']],reason:'Reason (required for rejection)'},reload);
    if (['requests','unanswered'].includes(section)) {
      body.append(staffContact(row.id));
      actionForm(body,{operation:'followup',target:row.id,label:'Save follow-up',reason:'Internal follow-up note'},reload);
    }
    if (section==='payments') {
      if (row.proof_path) {
        const view = button('Prepare proof download');
        const status = el('p');
        status.setAttribute('role','status');
        view.onclick = async () => {
          view.disabled = true;
          status.textContent = 'Preparing proof…';
          try {
            const {data,error} = await db.storage.from('payment-proofs').createSignedUrl(row.proof_path,60,{download:true});
            if (error) throw error;
            status.replaceChildren(anchor('Download proof of payment',data.signedUrl,'portal-link'));
          } catch { status.textContent = 'Proof unavailable. Try again.'; }
          finally { view.disabled = false; }
        };
        body.append(view,status);
      } else body.append(el('p',null,'No proof attached.'));
      if (row.status==='pending') actionForm(body,{operation:'payment',target:row.id,label:'Save verification',
        choices:[...(row.proof_path?[['approved','Verify proof']]:[]),['rejected','Reject']]},reload);
    }
    if (section==='permissions' && row.role!=='super_admin') actionForm(body,{operation:'permission',target:row.id,
      label:'Save role',choices:[['admin','Administrator'],['finance','Finance'],['support','Customer Support'],['deactivate','Deactivate']]},reload);
    if (row.entity_id) body.append(el('p',null,'Record ID '+row.entity_id));
    panel.append(body);
    return panel;
  }

  async function render(user, role) {
    const params = new URLSearchParams(location.search);
    const section = params.get('section') || 'overview';
    const available = Object.hasOwn(pages,section) && pages[section][2].includes(role);
    const main = el('main');
    const head = el('div','portal-page-head');
    head.append(el('h1',null,available?pages[section][0]:'Access restricted'));
    main.append(head);
    const navigation = Object.entries(pages).filter(([,page])=>page[2].includes(role))
      .map(([key,[label,glyph]])=>[label,link(key),glyph,key===section]);
    const signOut = async () => {
      const {error} = await db.auth.signOut();
      if (error) throw error;
      login();
    };
    app.replaceChildren(frame({role:'staff',main,user,name:roleNames[role],navigation,signOut}));
    if (!available) {
      main.append(el('p','portal-empty','Your role does not have access to this section.'),anchor('Open overview',path,'portal-link'));
      return;
    }
    const panel = el('section','portal-panel');
    main.append(panel);
    if (section==='settings') {
      panel.append(el('h2',null,'Staff account'),el('p',null,user.email),el('p',null,roleNames[role]),
        anchor('Manage account security','/account/?view=settings','portal-link'));
      return;
    }
    if (metrics[section]) {
      const loading = loadingRow(panel);
      const {data,error} = await withTimeout(db.rpc('portal_staff_read',{section}));
      loading.remove();
      if (error) return failure(panel,'This report could not be loaded.');
      if (section==='reports') panel.append(el('h2',null,'This month in Zimbabwe'));
      const grid = el('dl','staff-metrics');
      for (const [label,key] of metrics[section]) if (data[key]!=null) {
        const metric = el('div');
        metric.append(el('dt',null,label),el('dd',null,String(data[key])));
        grid.append(metric);
      }
      panel.append(grid);
      return;
    }
    const search = Object.assign(el('input'),{maxLength:150,type:'search'});
    const filter = el('form','staff-filter');
    filter.append(input('Search '+pages[section][0].toLowerCase(),search),button('Search','submit'));
    const resultStatus = el('p','staff-result-status');
    resultStatus.setAttribute('role','status');
    const results = el('div');
    const paging = el('div','portal-toolbar');
    const previous = button('Previous page');
    const next = button('Next page');
    paging.append(previous,next);
    panel.append(filter,resultStatus,results,paging);
    let offset = 0, term = '', request = 0;
    async function reload() {
      const index = ++request;
      previous.disabled = next.disabled = true;
      resultStatus.textContent = 'Loading…';
      try {
        const {data,error} = await withTimeout(db.rpc('portal_staff_read',{section,offset_rows:offset,search_text:term}));
        if (index!==request) return;
        if (error) throw error;
        if (!data.length && offset>0) { offset-=25; return reload(); }
        previous.disabled = offset===0;
        next.disabled = data.length<25;
        resultStatus.textContent = data.length ? 'Records '+(offset+1)+'–'+(offset+data.length) : 'No records found.';
        results.replaceChildren();
        if (!data.length) return;
        const table = el('table','staff-table');
        const header = el('tr');
        const showDetails = ['applications','requests','unanswered','quotes','payments','permissions','audit'].includes(section);
        const columns = cells[section];
        for (const [label] of columns) {
          const th = el('th',null,label);
          th.scope = 'col';
          header.append(th);
        }
        if (showDetails) header.append(Object.assign(el('th',null,'Details'),{scope:'col'}));
        const thead = el('thead'), tbody = el('tbody');
        thead.append(header);
        for (const row of data) {
          const tr = el('tr');
          for (const [label,key] of columns) {
            const cell = el('td',null,clientText(row,key));
            cell.dataset.label = label;
            tr.append(cell);
          }
          if (showDetails) {
            const cell = el('td');
            cell.append(details(row,section,reload));
            tr.append(cell);
          }
          tbody.append(tr);
        }
        table.append(thead,tbody);
        results.append(table);
      } catch {
        if (index===request) resultStatus.textContent = 'Records could not be loaded. Search again to retry.';
      }
    }
    filter.onsubmit = event => {event.preventDefault();offset=0;term=search.value.trim();reload();};
    previous.onclick = () => {offset=Math.max(0,offset-25);reload();};
    next.onclick = () => {offset+=25;reload();};
    if (section==='permissions') {
      const add = el('details','staff-record');
      add.append(el('summary',null,'Assign staff access'));
      const userId = Object.assign(el('input'),{required:true,pattern:'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'});
      // Associate the account ID with the action form's native validation.
      actionForm(add,{operation:'permission',target:()=>userId.value,label:'Assign role',
        choices:[['admin','Administrator'],['finance','Finance'],['support','Customer Support']]},reload);
      add.querySelector('form').prepend(input('Verified user account ID',userId));
      panel.prepend(add);
    }
    await reload();
  }

  async function start() {
    if (!db) return failure(app,'Authentication is temporarily unavailable.');
    const {data:{user},error} = await db.auth.getUser();
    if (!user && (!error || error.name==='AuthSessionMissingError' || error.status===401)) return loginForm();
    if (error) throw error;
    db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')login();});
    if (!user.email_confirmed_at) return denied('Verify your email before opening staff operations.');
    const result = await withTimeout(db.rpc('portal_staff_role'));
    if (result.error) return failure(app,'Staff operations could not be opened. Check your connection and try again.');
    if (!Object.hasOwn(roleNames,result.data)) return denied('This account does not have active staff access.');
    await render(user,result.data);
  }

  function denied(message) {
    const main = el('main','staff-login');
    main.append(el('h1',null,'Access restricted'),el('p',null,message));
    const signOut = button('Sign out');
    signOut.onclick = async () => {
      const {error} = await db.auth.signOut();
      if (error) failure(main,'Could not sign out. Try again.');
      else login();
    };
    main.append(signOut);
    app.replaceChildren(main);
  }

  start().catch(()=>failure(app,'Staff operations could not be opened. Please try again.'));
})();
