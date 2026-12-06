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
    if (!user && error && error.name !== 'AuthSessionMissingError' && error.status!==401) throw error;
    if (user && (!user.email_confirmed_at || user.user_metadata?.account_type === 'pro')) {
      question.textContent = 'Use a verified customer account';
      field.append(link('Open account settings','/account/'));
      return;
    }
    if(user)MushaProfile.mount(get('savedContact'),db,user).catch(()=>{get('savedContact').textContent='Saved contact details are temporarily unavailable.';});
    const initialQuery = (params.get('service')||'').trim().slice(0,100);
    const initialService = exactService(initialQuery)?.slug;
    const initialTown = lookup(places,params.get('location'))?.slug;
    const suffix=initialQuery||initialTown?':'+(initialService||normalizeService(initialQuery))+':'+(initialTown||''):'';
    const key='mp-request-draft-'+(user?.id||'guest')+suffix;
    const resumeToken=params.get('resume-request');
    let draft={id:crypto.randomUUID(),service:initialService,town:initialTown};
    let returning=false;let savedProfile={};if(user){const p=await db.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle();savedProfile=p.data||{};}
    try {
      const prior=JSON.parse(sessionStorage.getItem(key));
      if(prior?.id)draft=prior;
      if(user&&/^[0-9a-f-]{36}$/i.test(resumeToken||'')){
        const handoffKey='mp-request-handoff-'+resumeToken;
        const handoff=JSON.parse(sessionStorage.getItem(handoffKey));
        if(handoff?.id){
          draft=handoff;returning=true;
          sessionStorage.setItem(key,JSON.stringify(draft));
          sessionStorage.removeItem(handoffKey);
          sessionStorage.removeItem('mp-request-draft-guest'+suffix);
        }
        params.delete('resume-request');
        history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
      }
    }catch{}
    const persist=()=>{try{sessionStorage.setItem(key,JSON.stringify(draft));}catch{}};
    let index=0,busy=false;
    const service=()=>[...searchableServices,...serviceFamilies.filter(item=>item.slug==='other-service')].find(item=>item.slug===draft.service);
    const remoteEligible=item=>!!item&&(item.remote||modes27[item.slug]==='both');
    const remote=()=>remoteEligible(service())&&draft.mode==='remote';
    const emergency=()=>draft.answers.plumbing_work==='Emergency plumbing';
    draft.answers||={};
    let customChoice=null;
    let serviceSearch;
    const steps=()=>[
      ['start','Place a new request'],
      ...MushaQuestions.questions(draft.service,draft.answers),
      ['description','What needs to be done?'],
      ...(emergency()?[]:[['urgency','When do you need help?']]),
      ['budget','What is your budget in US dollars?'],['contact','How can we contact you?'],...(remote()?[]:[['site','Where is the job site?']]),['review','Review your request']
    ];
    if(returning)index=draft.contact?steps().length-1:steps().findIndex(x=>x[0]==='contact');

    function renderStart(){
      const serviceInput=document.createElement('input');
      serviceInput.id='service-answer';serviceInput.maxLength=100;serviceInput.required=true;
      serviceInput.placeholder='Try plumber, contractor or blocked drain';
      serviceInput.value=draft.requestedService||service()?.name||initialQuery;
      const serviceLabel=document.createElement('label');
      serviceLabel.htmlFor=serviceInput.id;serviceLabel.textContent='What service do you need?';
      const searchGroup=document.createElement('div');searchGroup.append(serviceLabel,serviceInput);
      const town=document.createElement('input');
      town.id='town-answer';town.placeholder='Enter a town or suburb';
      const prior=places.find(place=>place.slug===draft.town);
      town.value=prior?townLabel(prior):'';
      const townLabelEl=document.createElement('label');
      townLabelEl.htmlFor=town.id;townLabelEl.textContent='Where do you need it?';
      const locationGroup=document.createElement('div');locationGroup.append(townLabelEl,town);
      attachTownSearch(town,places,{labelOf:townLabel});
      const remoteLabel=document.createElement('label');remoteLabel.className='request-remote-option';
      const remoteChoice=document.createElement('input');remoteChoice.id='remote-answer';remoteChoice.type='checkbox';remoteChoice.checked=remote();
      remoteLabel.append(remoteChoice,document.createTextNode('Remote or online'));
      field.append(searchGroup,remoteLabel,locationGroup);
      customChoice=draft.requestedService||null;
      function syncLocation(){
        remoteLabel.hidden=!remoteEligible(exactService(serviceInput.value));
        const isRemote=!remoteLabel.hidden&&remoteChoice.checked;
        locationGroup.hidden=isRemote;town.required=!isRemote;
      }
      serviceSearch=attachSearch(serviceInput,{onSelect:syncLocation,onCustom:query=>{customChoice=query;syncLocation();town.focus();}});
      serviceInput.addEventListener('input',()=>{customChoice=null;syncLocation();});
      remoteChoice.addEventListener('change',syncLocation);
      syncLocation();
    }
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
      const items = steps(), [name,title,questionOptions,multiple] = items[index];
      get('step').textContent = 'Service request · Step ' + (index+1) + ' of ' + items.length;
      updateProgress(index+1,items.length);
      question.textContent = title;
      field.replaceChildren(); get('error').textContent = '';
      back.hidden = !index; next.hidden = false;
      next.textContent = name === 'review' ? (user?'Submit free request':'Sign in to submit') : 'Continue';
      if(name==='start'){
        renderStart();
      }else if(name==='contact'){
        const add=(id,label,value,type='text')=>{const l=document.createElement('label'),i=document.createElement('input');l.textContent=label;i.id=id;i.type=type;i.value=value||'';i.maxLength=100;l.append(i);field.append(l);return i;};
        const n=add('contact-name','Your full name',draft.contact?.name||savedProfile.full_name);n.required=true;n.autocomplete='name';
        const p=add('contact-phone','Telephone number (include country code)',draft.contact?.phone||savedProfile.phone,'tel');p.required=true;p.autocomplete='tel';
        const label=document.createElement('label');label.textContent='Is this also your WhatsApp number?';const mode=document.createElement('select');mode.id='contact-wa-mode';for(const [v,t] of [['same','Yes, same number'],['other','Different WhatsApp number'],['none','No WhatsApp']])mode.add(new Option(t,v));mode.value=draft.contact?.waMode||'none';label.append(mode);field.append(label);
        const wa=add('contact-wa','WhatsApp number with country code',draft.contact?.whatsapp,'tel');const sync=()=>{wa.parentElement.hidden=mode.value!=='other';wa.required=mode.value==='other';};mode.onchange=sync;sync();
        field.append('Your contact details are shared privately with authorized MushaPros staff to coordinate your request.');
      }else if(name==='site'){
        const label=document.createElement('label');label.textContent='Job-site address or landmark (optional)';const address=document.createElement('textarea');address.id='site-address';address.maxLength=300;address.rows=2;address.value=draft.site?.address||'';label.append(address);field.append(label);
        const note=document.createElement('p');note.textContent='If you are at the job site, share a one-time location pin. Otherwise skip or enter the job-site address. Staff can use it to coordinate assistance.';
        const pin=document.createElement('button');pin.type='button';pin.textContent='Share current job-site location';const clear=document.createElement('button');clear.type='button';clear.className='secondary';clear.textContent='Remove location pin';const info=document.createElement('p');info.setAttribute('role','status');
        const show=()=>{const has=Number.isFinite(draft.site?.lat)&&Number.isFinite(draft.site?.lon);info.textContent=has?'Location pin attached privately.':'No location pin attached.';clear.hidden=!has;};
        pin.onclick=()=>{if(!navigator.geolocation){info.textContent='Location unavailable. Enter the address instead.';return;}pin.disabled=true;info.textContent='Requesting permission…';navigator.geolocation.getCurrentPosition(pos=>{draft.site={...draft.site,address:address.value,lat:pos.coords.latitude,lon:pos.coords.longitude};persist();pin.disabled=false;show();},()=>{pin.disabled=false;info.textContent='Location unavailable or permission declined. You can continue without it.';},{enableHighAccuracy:true,timeout:15000,maximumAge:0});};
        clear.onclick=()=>{draft.site={address:address.value};persist();show();};field.append(note,pin,clear,info);show();
      }else if (name === 'review') {
        const list = document.createElement('dl');
        for (const [label,value] of [['Service',draft.requestedService||service()?.name],['Location',remote()?'Remote':townLabel(places.find(p=>p.slug===draft.town))],...MushaQuestions.entries(draft.service,draft.answers),['Details',draft.description],['Timing',emergency()?'Emergency':draft.urgency],['Budget','US$'+draft.budget],['Contact',draft.contact?.name||''],['Phone',draft.contact?.phone||''],['WhatsApp',draft.contact?.whatsapp||'Not available'],['Private job-site details',remote()?'Remote':(draft.site?.address||'No address supplied')+(Number.isFinite(draft.site?.lat)?' · Location pin attached':'')]]) {
          list.append(Object.assign(document.createElement('dt'),{textContent:label}),Object.assign(document.createElement('dd'),{textContent:value}));
        }
        field.append(list,draft.requestedService?'Professionals who take other service requests can see this job. Please leave out personal contact information.':'Matching approved professionals can read your request. Please leave out personal contact information.');
      } else {
        const choices = name==='mode' ? [['local','In person'],['remote','Remote']] : name==='urgency' ? ['Today','This week','Flexible'].map(v=>[v,v]) : null;
        if(questionOptions){
          const group=document.createElement('fieldset');group.className='request-choices';group.setAttribute('aria-labelledby','question');
          for(const value of questionOptions){
            const label=document.createElement('label');
            const radio=document.createElement('input');radio.type=multiple?'checkbox':'radio';radio.name='job-answer';radio.value=value;radio.required=!multiple;
            radio.checked=multiple?(Array.isArray(draft.answers[name])&&draft.answers[name].includes(value)):draft.answers[name]===value;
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
      const [name,,questionOptions,multiple]=steps()[index];
      if(name==='start'){
        const value=get('service-answer').value.trim();
        const entry=exactService(value);
        const requested=customChoice===value&&value.length>=3?value:null;
        if(!entry&&!requested){
          serviceSearch.draw();get('error').textContent='Choose a suggested service, or use your own description.';return;
        }
        const isRemote=remoteEligible(entry)&&get('remote-answer').checked;
        const townValue=get('town-answer').value.trim();
        const town=isRemote?null:places.find(place=>townLabel(place)===townValue)||lookup(places,townValue);
        if(!isRemote&&!town){get('error').textContent='Choose a town from the list.';return;}
        const newService=entry?.slug||'other-service';
        if(newService!==draft.service)draft.answers={};
        draft.service=newService;draft.requestedService=entry?null:requested;
        draft.mode=isRemote?'remote':'local';draft.town=town?.slug;
        persist();index++;render();return;
      }
      if(questionOptions){
        const selected=Array.from(field.querySelectorAll('input:checked'),input=>input.value);
        if(!selected.length||selected.some(value=>!questionOptions.includes(value))){
          get('error').textContent='Choose at least one option.';return;
        }
        draft.answers[name]=multiple?selected:selected[0];
        const active=new Set(MushaQuestions.questions(draft.service,draft.answers).map(([key])=>key));
        for(const key of Object.keys(draft.answers))if(!active.has(key))delete draft.answers[key];
        persist();index++;render();return;
      }
      if(name==='contact'){const phone=get('contact-phone').value.trim(),mode=get('contact-wa-mode').value,wa=get('contact-wa').value.trim(),person=get('contact-name').value.trim();if(!person||phone.replace(/[^0-9]/g,'').length<7||(mode==='other'&&wa.replace(/[^0-9]/g,'').length<7)){get('error').textContent='Enter valid contact details.';return;}draft.contact={name:person,phone,waMode:mode,whatsapp:mode==='other'?wa:mode==='same'?phone:null};persist();index++;render();return;}
      if(name==='site'){draft.site={...draft.site,address:get('site-address').value.trim()};persist();index++;render();return;}
      if(name!=='review'){
        const value=get('answer').value.trim();
        if(name==='description'&&value.length<5){get('error').textContent='Please add a little more detail.';return;}
        draft[name]=value;persist();index++;render();return;
      }
      if(!user){
        try{
          const token=crypto.randomUUID();
          sessionStorage.setItem('mp-request-handoff-'+token,JSON.stringify(draft));
          params.set('resume-request',token);
          sessionStorage.setItem('mp-request-return',location.pathname+'?'+params);
        }catch{
          get('error').textContent='Your browser could not save the request for sign-in. Allow session storage and try again.';return;
        }
        location.assign('/account/?role=customer&view=login');return;
      }
      busy=true;next.disabled=true;back.disabled=true;next.textContent='Submitting…';get('error').textContent='';
      try {
        const auth=await db.auth.getUser();
        if(auth.data.user?.id!==user.id) throw new Error('Your session changed. Sign in again with the account that started this request.');
        const profile=await db.from('profiles').upsert({id:user.id,full_name:draft.contact?.name||savedProfile.full_name||null,phone:draft.contact?.phone||savedProfile.phone||null},{onConflict:'id'});
        if(profile.error) throw profile.error;
        const result=await db.from('jobs').insert({id:draft.id,customer_id:user.id,title:service().name,
          service_slug:draft.service,town_slug:remote()?null:draft.town,work_mode:remote()?'remote':'local',
          requested_service:draft.requestedService||null,service_answers:draft.answers,description:draft.description,budget_usd:Number(draft.budget),urgency:emergency()?'Today':draft.urgency,wa_mode:draft.contact?.waMode||'none'}).select('id').single();
        if(result.error){
          if(result.error.code!=='23505') throw result.error;
          const saved=await db.from('jobs').select('id').eq('id',draft.id).eq('customer_id',user.id).maybeSingle();
          if(!saved.data) throw result.error;
        }
        const contact=await db.from('job_contacts').upsert({job_id:draft.id,customer_id:user.id,phone:draft.contact?.phone||null,whatsapp:draft.contact?.whatsapp||null,email:user.email,address:remote()?null:(draft.site?.address||null),exact_lat:remote()?null:(draft.site?.lat??null),exact_lon:remote()?null:(draft.site?.lon??null)},{onConflict:'job_id'});if(contact.error)throw contact.error;
        finish();
      } catch(err){get('error').textContent=err.message||'Unable to confirm submission. Please retry.';next.textContent='Retry submission';}
      finally{busy=false;next.disabled=false;back.disabled=false;}
    };
    render(false);
  } catch {showForm();question.textContent='Your account could not be checked';field.append(link('Try again',location.href));}
})();
