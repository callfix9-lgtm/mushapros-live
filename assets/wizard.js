(async () => {
  'use strict';
  const get = id => document.getElementById(id);
  const field = get('field'), question = get('question'), next = get('next'), back = get('back');
  const link = (label, href) => Object.assign(document.createElement('a'), {textContent: label, href, className: 'btn'});
  const params = new URLSearchParams(location.search);
  function showForm() {
    get('requestLoading').hidden=true;
    question.closest('section').hidden=false;
  }
  const lookup = (items, value) => items.find(item => [item.name, item.slug].some(s => s.toLowerCase() === (value || '').toLowerCase()));
  const townLabel = p => p.name + ', ' + p.province + ' (' + p.district + ')';
  try {
    const db = window.supabase.createClient('https://yezxymvgvxcvmmerizww.supabase.co','sb_publishable_11CD3pYf352MwkM5nxhCTw_Cp9kw10V');
    const {data: {user}, error} = await db.auth.getUser();
    showForm();
    if (!user) {
      if (error && error.name !== 'AuthSessionMissingError') throw error;
      question.textContent = 'Sign in to request a service';
      field.textContent = 'Use your verified customer account to track requests and compare quotations. ';
      try {sessionStorage.setItem('mp-request-return', location.pathname + location.search);} catch {}
      field.append(link('Continue to your account','/account/?role=customer&view=login'));
      return;
    }
    if (!user.email_confirmed_at || user.user_metadata?.account_type === 'pro') {
      question.textContent = 'Use a verified customer account';
      field.append(link('Open account settings','/account/'));
      return;
    }
    MushaProfile.mount(get('savedContact'),db,user).catch(()=>{get('savedContact').textContent='Saved contact details are temporarily unavailable.';});
    const initialQuery = (params.get('service')||'').trim().slice(0,100);
    const initialService = exactService(initialQuery)?.slug;
    const initialTown = lookup(places,params.get('location'))?.slug;
    const key = 'mp-request-draft-' + user.id + (initialQuery || initialTown ? ':' + (initialService || normalizeService(initialQuery)) + ':' + (initialTown || '') : '');
    let draft = {id: crypto.randomUUID(), service: initialService, town: initialTown};
    try { const prior = JSON.parse(sessionStorage.getItem(key)); if (prior?.id) draft = prior; } catch {}
    const persist = () => {try {sessionStorage.setItem(key, JSON.stringify(draft));} catch {}};
    let index = 0, busy = false;
    const service = () => [...searchableServices, ...serviceFamilies.filter(s=>s.slug==='other-service')].find(s => s.slug === draft.service);
    const canWorkRemotely = () => service()?.remote || modes27[draft.service] === 'both';
    const remote = () => canWorkRemotely() && draft.mode === 'remote';
    draft.answers ||= {};
    let customChoice=null;
    let serviceSearch;
    const steps = () => [
      ['service','What service do you need?'],
      ...(canWorkRemotely() ? [['mode','Where should the work happen?']] : []),
      ...(remote() ? [] : [['town','Which town is the work in?']]),
      ...MushaQuestions.questions(draft.service,draft.answers).map(([key,label,options])=>[key,label,options]),
      ['description','What needs to be done?'], ['urgency','When do you need help?'],
      ['budget','What is your budget in US dollars?'], ['review','Review your request']
    ];
    function updateProgress(current,total,complete=false) {
      const bar = get('progress');
      bar.hidden = false;
      bar.setAttribute('aria-valuenow',String(current));
      bar.setAttribute('aria-valuemax',String(total));
      bar.setAttribute('aria-valuetext',complete?'Request submitted':'Step '+current+' of '+total);
      bar.firstElementChild.style.setProperty('--request-progress',String(current/total));
      bar.classList.toggle('is-complete',complete);
    }
    function render(focus = true) {
      const items = steps(), [name,title,questionOptions] = items[index];
      get('step').textContent = 'Service request · Step ' + (index+1) + ' of ' + items.length;
      updateProgress(index+1,items.length);
      question.textContent = title;
      field.replaceChildren(); get('error').textContent = '';
      back.hidden = !index; next.hidden = false;
      next.textContent = name === 'review' ? 'Submit free request' : 'Continue';
      if (name === 'review') {
        const list = document.createElement('dl');
        for (const [label,value] of [['Service',draft.requestedService||service()?.name],['Location',remote()?'Remote':townLabel(places.find(p=>p.slug===draft.town))],...MushaQuestions.entries(draft.service,draft.answers),['Details',draft.description],['Timing',draft.urgency],['Budget','US$'+draft.budget]]) {
          list.append(Object.assign(document.createElement('dt'),{textContent:label}),Object.assign(document.createElement('dd'),{textContent:value}));
        }
        field.append(list,draft.requestedService?'Professionals who take other service requests can see this job. Please leave out personal contact information.':'Matching approved professionals can read your request. Please leave out personal contact information.');
      } else {
        const choices = name==='mode' ? [['local','In person'],['remote','Remote']] : name==='urgency' ? ['Today','This week','Flexible'].map(v=>[v,v]) : null;
        if(questionOptions){
          const group=document.createElement('fieldset');group.className='request-choices';group.setAttribute('aria-labelledby','question');
          for(const value of questionOptions){
            const label=document.createElement('label');
            const radio=document.createElement('input');radio.type='radio';radio.name='job-answer';radio.value=value;radio.required=true;
            radio.checked=draft.answers[name]===value;
            label.append(radio,document.createTextNode(value));group.append(label);
          }
          field.append(group);
          if(focus)question.focus();
          return;
        }
        const input = document.createElement(choices?'select':name==='description'?'textarea':'input');
        input.id='answer'; input.setAttribute('aria-labelledby','question'); input.required=true;
        if (choices) { input.add(new Option('Choose an option','')); choices.forEach(([value,label])=>input.add(new Option(label,value))); }
        if (name==='budget') {input.type='number';input.min='0.01';input.max='9999999999.99';input.step='0.01';}
        if (name==='description') {input.minLength=5;input.maxLength=2000;input.rows=4;input.placeholder='Describe the work. Leave out your address, phone number and email.';}
        input.value=draft[name]||''; field.append(input);
        if (name==='service') {
          customChoice=null;
          input.maxLength=100;
          input.placeholder='Try plumber, contractor or blocked drain';
          input.value=draft.requestedService||service()?.name||initialQuery;
          if(draft.requestedService)customChoice=draft.requestedService;
          input.addEventListener('input',()=>{customChoice=null;});
          serviceSearch=attachSearch(input,{onCustom:query=>{
            customChoice=query;get('requestForm').requestSubmit();
          }});
        }
        if (name==='town') {
          const list=document.createElement('datalist');list.id='catalog-options';input.setAttribute('list',list.id);
          const prior=places.find(p=>p.slug===draft.town);input.value=prior?townLabel(prior):'';
          for(const place of places) list.append(new Option(townLabel(place)));
          field.append(list);
        }
      }
      if(focus) question.focus();
    }
    back.onclick=()=>{if(!busy && index){index--;render();}};
    function finish() {
      try {sessionStorage.removeItem(key);} catch {}
      question.textContent='Request submitted';get('step').textContent='Confirmation';updateProgress(steps().length,steps().length,true);
      field.replaceChildren('You can track this request and compare quotations in your dashboard. ',link('View my requests','/dashboard/customer/requests/'));
      back.hidden=true;next.hidden=true;question.focus();
    }
    get('requestForm').onsubmit=async event=>{
      event.preventDefault();if(busy || next.hidden)return;
      const [name,,questionOptions]=steps()[index];
      if(questionOptions){
        const answer=field.querySelector('input:checked')?.value;
        if(!questionOptions.includes(answer))return;
        draft.answers[name]=answer;
        const active=new Set(MushaQuestions.questions(draft.service,draft.answers).map(([key])=>key));
        for(const key of Object.keys(draft.answers))if(!active.has(key))delete draft.answers[key];
        persist();index++;render();return;
      }
      if(name!=='review'){
        let value=get('answer').value.trim();
        if(name==='service'){
          const entry=exactService(value);
          if(entry){value=entry.slug;delete draft.requestedService;}
          else if(customChoice===value&&value.length>=3){draft.requestedService=value;value='other-service';}
          else{
            serviceSearch.draw();
            get('error').textContent='Choose a suggested service, or use your own description.';
            return;
          }
        }
        if(name==='town'){
          const entry=places.find(p=>townLabel(p)===value)||lookup(places,value);
          if(!entry){get('error').textContent='Choose a town from the list.';return;}
          value=entry.slug;
        }
        if(name==='description' && value.length<5){get('error').textContent='Please add a little more detail.';return;}
        if(name==='service' && value!==draft.service){delete draft.mode;draft.answers={};}
        draft[name]=value;persist();index++;render();return;
      }
      busy=true;next.disabled=true;back.disabled=true;next.textContent='Submitting…';get('error').textContent='';
      try {
        const auth=await db.auth.getUser();
        if(auth.data.user?.id!==user.id) throw new Error('Your session changed. Sign in again with the account that started this request.');
        const profile=await db.from('profiles').upsert({id:user.id},{onConflict:'id',ignoreDuplicates:true});
        if(profile.error) throw profile.error;
        const result=await db.from('jobs').insert({id:draft.id,customer_id:user.id,title:service().name,
          service_slug:draft.service,town_slug:remote()?null:draft.town,work_mode:remote()?'remote':'local',
          requested_service:draft.requestedService||null,service_answers:draft.answers,description:draft.description,budget_usd:Number(draft.budget),urgency:draft.urgency}).select('id').single();
        if(result.error){
          if(result.error.code!=='23505') throw result.error;
          const saved=await db.from('jobs').select('id').eq('id',draft.id).eq('customer_id',user.id).maybeSingle();
          if(!saved.data) throw result.error;
        }
        finish();
      } catch(err){get('error').textContent=err.message||'Unable to confirm submission. Please retry.';next.textContent='Retry submission';}
      finally{busy=false;next.disabled=false;back.disabled=false;}
    };
    render(false);
  } catch {showForm();question.textContent='Your account could not be checked';field.append(link('Try again',location.href));}
})();
