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
  const townLabel = p => p ? p.name + ', ' + p.province + ' (' + p.district + ')' : '';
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
    if(user)document.querySelector('.request-return').hidden=false;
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
    let index=0,busy=false,photos=[];
    draft.fields ||= {};
    const service=()=>[...searchableServices,...serviceFamilies.filter(item=>item.slug==='other-service')].find(item=>item.slug===draft.service);
    const remoteEligible=item=>!!item&&(item.remote||modes27[item.slug]==='both');
    const remote=()=>remoteEligible(service())&&draft.mode==='remote';
    const emergency=()=>draft.answers.plumbing_work==='Emergency plumbing';
    draft.answers||={};
    let customChoice=null;
    let serviceSearch;
    const steps=()=>[
      ['service','What service do you need?'],
      ...(remoteEligible(service())?[['mode','How should the work be done?']]:[]),
      ...(remote()?[]:[['location','Where do you need the service?']]),
      ...MushaQuestions.questions(draft.service,draft.answers),
      ['description','What needs to be done?'],
      ...(emergency()?[]:[['urgency','When do you need help?']]),
      ['budget','What is your budget in US dollars?'],
      ['name','What is your full name?'],['phone','What is your telephone number?'],
      ['whatsapp','Is your phone number on WhatsApp?'],
      ...(draft.contact?.waMode==='other'?[['whatsapp-number','What is your WhatsApp number?']]:[]),
      ...(remote()?[]:[['site','Where is the job site?']]),
      ...(user?[['photos','Do you have photos of the job?']]:[]),['review','Review your request']
    ];
    if(returning)index=steps().findIndex(([key])=>key==='photos');
    else index=Math.max(0,steps().findIndex(([key])=>key===draft.step));

    function renderService(){
      const input=document.createElement('input');
      Object.assign(input,{id:'service-answer',maxLength:100,required:true,placeholder:'Try plumber or blocked drain',
        value:draft.requestedService||(service()&&customerServiceLabel(service()))||initialQuery});
      input.setAttribute('aria-labelledby','question');
      field.append(input);
      customChoice=draft.requestedService||null;
      serviceSearch=attachSearch(input,{onSelect:()=>{customChoice=null;saveFields();},
        onCustom:query=>{customChoice=query;saveFields();next.focus();}});
      input.addEventListener('input',()=>{customChoice=null;delete input.dataset.serviceSlug;});
    }
    function renderLocation(){
      const town=document.createElement('input');
      Object.assign(town,{id:'town-answer',placeholder:'Enter a town or suburb',required:true,
        value:townLabel(places.find(place=>place.slug===draft.town))});
      town.setAttribute('aria-labelledby','question');
      field.append(town);
      const selected=places.find(place=>place.slug===draft.town);
      if(selected)town.dataset.townSlug=selected.slug;
      town.addEventListener('input',()=>{delete town.dataset.townSlug;});
      attachTownSearch(town,places,{labelOf:townLabel,onSelect:place=>{
        town.dataset.townSlug=place.slug;
        draft.town=place.slug;
        get('error').textContent='';
        saveFields();
      }});
    }

    function inputs() { return [...field.querySelectorAll('input:not([type=file]),select,textarea')]; }
    function saveFields() {
      const step=steps()[index]?.[0];
      if(!step)return;
      draft.step=step;
      draft.fields[step]={values:inputs().map(input=>['checkbox','radio'].includes(input.type)?input.checked:input.value),
        custom:step==='service'?customChoice:null};
      persist();
    }

    function restoreFields() {
      const step=steps()[index][0], saved=draft.fields[step];
      if(!saved)return;
      inputs().forEach((input,i)=>{
        if(saved.values[i]===undefined)return;
        if(['checkbox','radio'].includes(input.type))input.checked=saved.values[i];
        else input.value=saved.values[i];
      });
      if(step==='service')customChoice=saved.custom;
    }

    function updateProgress(current,total,complete=false) {
      const bar = get('progress');
      bar.hidden = false;
      bar.max=total;
      bar.value=current;
      bar.setAttribute('aria-valuetext',complete?'Request submitted':'Step '+current+' of '+total);

    }
    function render(focus = true) {
      const items = steps(), [name,title,questionOptions,multiple] = items[index];
      get('step').textContent = 'Service request · Step ' + (index+1) + ' of ' + items.length;
      updateProgress(index+1,items.length);
      question.textContent = title;
      field.replaceChildren(); get('error').textContent = '';get('skip-photos')?.remove();
      back.hidden = !index; next.hidden = false;
      next.textContent = name === 'review' ? (user?'Submit free request':'Sign in to submit') : 'Continue';
      if(name==='service'){
        renderService();
      }else if(name==='location'){
        renderLocation();
      }else if(['name','phone','whatsapp','whatsapp-number'].includes(name)){
        const input=document.createElement(name==='whatsapp'?'select':'input');
        input.id='contact-answer';input.required=true;input.setAttribute('aria-labelledby','question');
        if(name==='whatsapp'){
          for(const [value,label] of [['','Choose an option'],['same','Yes, same number'],['other','Yes, a different number'],['none','Skip — I don’t use WhatsApp']]) input.add(new Option(label,value));
          input.value=draft.contact?.waMode||'';
        }else{
          input.maxLength=name==='name'?100:30;
          input.type=name==='name'?'text':'tel';
          input.autocomplete=name==='name'?'name':'tel';
          input.value=({name:draft.contact?.name||savedProfile.full_name,phone:draft.contact?.phone||savedProfile.phone,
            'whatsapp-number':draft.contact?.waMode==='other'?draft.contact.whatsapp:''})[name]||'';
          if(name!=='name')input.placeholder='Include the country code';
        }
        field.append(input);
        if(name==='phone')field.append('Approved professionals who claim your request can use this number to contact you.');
      }else if(name==='site'){
        const label=document.createElement('label');
        label.textContent='Job-site address or landmark (optional)';
        const address=Object.assign(document.createElement('textarea'),{id:'site-address',maxLength:300,rows:2,value:draft.site?.address||''});
        label.append(address);
        const pin=Object.assign(document.createElement('button'),{type:'button',textContent:'Use my current location'});
        const clear=Object.assign(document.createElement('button'),{type:'button',className:'secondary',textContent:'Remove pin'});
        const map=Object.assign(document.createElement('button'),{type:'button',className:'secondary',textContent:'Preview on map'});
        const mapFrame=document.createElement('div');mapFrame.className='request-location-map';
        const info=document.createElement('p');info.setAttribute('role','status');
        const town=places.find(place=>place.slug===draft.town);
        const suggestions=document.createElement('div');suggestions.className='zw-address-suggestions';suggestions.setAttribute('aria-label','Address suggestions');
        const searchStatus=document.createElement('p');searchStatus.className='zw-address-status';searchStatus.setAttribute('role','status');
        const attribution=document.createElement('a');attribution.href='https://www.openstreetmap.org/copyright';attribution.target='_blank';attribution.rel='noopener noreferrer';attribution.textContent='Address data © OpenStreetMap contributors';
        address.placeholder='Start typing a street, house number or landmark';
        let sequence=0,timer,chosen=null;
        function dismissSuggestions(){sequence++;clearTimeout(timer);suggestions.replaceChildren();searchStatus.textContent='';}
        function searchAddress(){
          dismissSuggestions();chosen=null;
          if(draft.site?.pinSource==='catalog')draft.site={address:address.value};
          else draft.site={...draft.site,address:address.value};
          persist();update();
          const query=address.value.trim();
          if(query.length<3){searchStatus.textContent='Type at least 3 characters, or enter your address manually.';return;}
          const revision=sequence;
          timer=setTimeout(async()=>{
            searchStatus.textContent='Searching Zimbabwe addresses…';
            try{
              const result=await db.rpc('zw_search_locations',{search_term:query,near_lat:town?.latitude??null,near_lon:town?.longitude??null});
              if(revision!==sequence||!address.isConnected)return;
              if(result.error)throw result.error;
              searchStatus.textContent=result.data?.length?'Choose a match, or enter another address.':'No match found. Enter your address manually.';
              for(const hit of result.data||[]){
                const button=document.createElement('button');button.type='button';button.className='zw-address-result';
                const title=document.createElement('strong');title.textContent=hit.name;
                const sub=document.createElement('small');sub.textContent=[hit.kind==='address'?'Mapped address':hit.kind==='street'?'Street':hit.kind==='settlement'?'Locality':'Landmark',hit.locality,hit.province,!hit.locality&&hit.nearby_place?'Near '+hit.nearby_place:null].filter(Boolean).join(' · ');
                button.append(title,sub);
                button.onclick=()=>{
                  chosen=hit;address.value=[hit.name,hit.locality,hit.province].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', ');
                  draft.site={address:address.value};persist();dismissSuggestions();update();
                  searchStatus.textContent='Address selected. Confirm the map location if you wish to attach a pin.';
                  if(Number.isFinite(hit.latitude)&&Number.isFinite(hit.longitude)){
                    const confirm=document.createElement('button');confirm.type='button';confirm.className='secondary';confirm.textContent='Use this mapped location';
                    confirm.onclick=()=>{if(chosen!==hit)return;draft.site={address:address.value,lat:hit.latitude,lon:hit.longitude,pinSource:'catalog'};persist();dismissSuggestions();update();renderMap(true);};
                    suggestions.append(confirm);
                  }
                };
                suggestions.append(button);
              }
              const other=document.createElement('button');other.type='button';other.className='secondary zw-address-other';other.textContent='Other address — enter manually';
              other.onclick=()=>{chosen=null;dismissSuggestions();address.focus();searchStatus.textContent='Enter your street, number or landmark, then continue.';};
              suggestions.append(other);
            }catch{if(revision===sequence&&address.isConnected)searchStatus.textContent='Address lookup unavailable. You can still enter your address manually.';}
          },300);
        }
        address.addEventListener('input',searchAddress);
        const hasPin=()=>Number.isFinite(draft.site?.lat)&&Number.isFinite(draft.site?.lon);
        function update(){
          info.textContent=hasPin()?(draft.site?.pinSource==='catalog'?'Mapped location pin attached — check that it represents the job site.':'Location pin attached.'):town?'Approximate area: '+townLabel(town):'You can enter an address or continue without a pin.';
          clear.hidden=!hasPin();
          map.hidden=!hasPin()&&!(Number.isFinite(town?.latitude)&&Number.isFinite(town?.longitude));
        }
        pin.onclick=()=>{
          if(!navigator.geolocation){info.textContent='Location unavailable. Enter the address instead.';return;}
          pin.disabled=true;info.textContent='Requesting location permission…';
          navigator.geolocation.getCurrentPosition(pos=>{
            draft.site={address:address.value,lat:pos.coords.latitude,lon:pos.coords.longitude,pinSource:'gps'};
            persist();pin.disabled=false;update();
          },()=>{
            pin.disabled=false;info.textContent='Location unavailable or permission declined. You can enter the address instead.';
          },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
        };
        clear.onclick=()=>{draft.site={address:address.value};persist();mapFrame.replaceChildren();update();
          if(Number.isFinite(town?.latitude)&&Number.isFinite(town?.longitude))renderMap(false);};
        function renderMap(exact){
          const lat=exact?draft.site.lat:town?.latitude,lon=exact?draft.site.lon:town?.longitude;
          if(!window.MushaLocalMap){mapFrame.textContent='Local map unavailable. You can still enter an address.';return;}
          MushaLocalMap.mount(mapFrame,{lat,lon,span:exact?.012:.1,marker:exact,onPick:(pickedLat,pickedLon)=>{
            draft.site={address:address.value,lat:pickedLat,lon:pickedLon,pinSource:'map'};persist();update();
            info.textContent='Your confirmed map pin is attached.';
          }});
        }
        map.onclick=()=>renderMap(hasPin());
        const actions=document.createElement('div');actions.className='request-location-actions';actions.append(pin,map,clear);
        field.append(label,searchStatus,suggestions,attribution,actions,info,mapFrame);update();
      }else if(name==='photos'){
        const note=document.createElement('p');
        note.textContent='Optional. Add up to five JPG, PNG or WebP photos, up to 5 MB each. Matching professionals can see blurred previews. Full photos are available after a claim.';
        const picker=MushaRequestPhotos.picker({files:photos,onChange:items=>{photos=items;},
          onError:message=>{get('error').textContent=message;}});
        field.append(note,picker.root);
      }else if (name === 'review') {
        const list = document.createElement('dl');
        for (const [label,value] of [['Service',draft.requestedService||(service()&&customerServiceLabel(service()))],['Location',remote()?'Remote':townLabel(places.find(p=>p.slug===draft.town))],...MushaQuestions.entries(draft.service,draft.answers),['Details',draft.description],['Timing',emergency()?'Emergency':draft.urgency],['Budget','US$'+draft.budget],['Contact',draft.contact?.name||''],['Phone',draft.contact?.phone||''],['WhatsApp',draft.contact?.whatsapp||'Not available'],['Email',user?.email||'Provided when you verify your account'],['Job photos',String(photos.length)],['Private job-site details',remote()?'Remote':(draft.site?.address||'No address supplied')+(Number.isFinite(draft.site?.lat)?' · Location pin attached':'')]]) {
          list.append(Object.assign(document.createElement('dt'),{textContent:label}),Object.assign(document.createElement('dd'),{textContent:value}));
        }
        field.append(list);
        if(user){
          const consent=document.createElement('label');consent.className='request-consent';
          const checkbox=Object.assign(document.createElement('input'),{type:'checkbox',required:true,id:'share-request'});
          consent.append(checkbox,document.createTextNode('Share my full contact details and job-site address or pin with authorized staff and up to five approved professionals who claim this request.'));
          field.append(consent);
        }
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
          restoreFields();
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
      restoreFields();
      if(focus) question.focus();
    }
    function move(newIndex){saveFields();index=newIndex;draft.step=steps()[index][0];persist();render();}
    field.addEventListener('input',saveFields);
    field.addEventListener('change',saveFields);
    back.onclick=()=>{if(!busy && index)move(index-1);};
    function finish() {
      try {sessionStorage.removeItem(key);} catch {}
      get('skip-photos')?.remove();get('error').textContent='';
      question.textContent='Request submitted';get('step').textContent='Confirmation';updateProgress(steps().length,steps().length,true);
      const message=document.createElement('p');
      message.textContent='Your request has been sent to the MushaPros marketplace. Matching professionals who claim it can contact you directly using the details you provided.';
      field.replaceChildren(message,link('View request (optional)','/dashboard/customer/requests/#job-'+draft.id));
      back.hidden=true;next.hidden=true;question.focus();
    }
    get('requestForm').onsubmit=async event=>{
      event.preventDefault();if(busy || next.hidden)return;
      const [name,,questionOptions,multiple]=steps()[index];
      if(name==='service'){
        const input=get('service-answer');
        const value=input.value.trim(), entry=exactService(input.dataset.serviceSlug||value);
        const requested=customChoice===value&&value.length>=3?value:null;
        if(!entry&&!requested){
          serviceSearch.draw();get('error').textContent='Choose a suggested service, or select your own description.';return;
        }
        const newService=entry?.slug||'other-service';
        if(newService!==draft.service){
          for(const key of Object.keys(draft.answers))delete draft.fields[key];
          draft.answers={};
        }
        draft.service=newService;draft.requestedService=entry?null:requested;
        if(!remoteEligible(entry))draft.mode='local';
        move(index+1);return;
      }
      if(name==='location'){
        const input=get('town-answer'),value=input.value.trim();
        const selected=places.find(place=>place.slug===input.dataset.townSlug&&townLabel(place)===value);
        const town=selected||places.find(place=>townLabel(place)===value)||lookup(places,value);
        if(!town){get('error').textContent='Choose a town from the list.';return;}
        draft.town=town.slug;move(index+1);return;
      }
      if(questionOptions){
        const selected=Array.from(field.querySelectorAll('input:checked'),input=>input.value);
        if(!selected.length||selected.some(value=>!questionOptions.includes(value))){
          get('error').textContent='Choose at least one option.';return;
        }
        draft.answers[name]=multiple?selected:selected[0];
        const active=new Set(MushaQuestions.questions(draft.service,draft.answers).map(([key])=>key));
        for(const key of Object.keys(draft.answers))if(!active.has(key)){delete draft.answers[key];delete draft.fields[key];}
        move(index+1);return;
      }
      if(['name','phone','whatsapp','whatsapp-number'].includes(name)){
        const value=get('contact-answer').value.trim();
        if(!value || (['phone','whatsapp-number'].includes(name)&&value.replace(/[^0-9]/g,'').length<7)){
          get('error').textContent='Enter valid contact details.';return;
        }
        draft.contact ||= {};
        if(name==='name')draft.contact.name=value;
        if(name==='phone')draft.contact.phone=value;
        if(name==='whatsapp'){
          draft.contact.waMode=value;
          draft.contact.whatsapp=value==='same'?draft.contact.phone:null;
        }
        if(name==='whatsapp-number')draft.contact.whatsapp=value;
        move(index+1);return;
      }
      if(name==='site'){draft.site={...draft.site,address:get('site-address').value.trim()};move(index+1);return;}
      if(name==='photos'){move(index+1);return;}
      if(name!=='review'){
        const value=get('answer').value.trim();
        if(name==='description'&&value.length<5){get('error').textContent='Please add a little more detail.';return;}
        draft[name]=value;move(index+1);return;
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
      if(!navigator.onLine){get('error').textContent='You are offline. Your draft is saved in this tab. Reconnect to submit.';return;}
      busy=true;next.disabled=true;back.disabled=true;next.textContent='Submitting…';get('error').textContent='';
      try {
        const auth=await db.auth.getUser();
        if(auth.data.user?.id!==user.id) throw new Error('Your session changed. Sign in again with the account that started this request.');
        const entry=service();
        const result=await db.rpc('market_publish_request',{
          request_id:draft.id,
          request_data:{title:entry.name,service_slug:draft.service,town_slug:remote()?null:draft.town,
            work_mode:remote()?'remote':'local',requested_service:draft.requestedService||null,
            service_answers:draft.answers,description:draft.description,budget_usd:Number(draft.budget),
            urgency:emergency()?'Today':draft.urgency,wa_mode:draft.contact?.waMode||'none'},
          contact_data:{name:draft.contact?.name,phone:draft.contact?.phone,whatsapp:draft.contact?.whatsapp,
            address:remote()?null:draft.site?.address,latitude:remote()?null:draft.site?.lat,
            longitude:remote()?null:draft.site?.lon,share_with_claimants:get('share-request').checked}
        });
        if(result.error)throw result.error;
        if(photos.length){
          next.textContent='Uploading photos…';
          try {await MushaRequestPhotos.upload(db,user.id,draft.id,photos);}
          catch {
            get('error').textContent='Your request is posted. Photos could not be fully uploaded. Retry, or continue without the remaining photos.';
            next.textContent='Retry photos';
            if(!get('skip-photos')){
              const skip=Object.assign(document.createElement('button'),{id:'skip-photos',type:'button',className:'secondary',textContent:'Finish without remaining photos'});
              skip.onclick=finish;get('error').after(skip);
            }
            return;
          }
        }
        finish();
      } catch(err){get('error').textContent=err.message||'Unable to confirm submission. Please retry.';next.textContent='Retry submission';}
      finally{busy=false;next.disabled=false;back.disabled=false;}
    };
    render(false);
  } catch {showForm();question.textContent='Your account could not be checked';field.append(link('Try again',location.href));}
})();
