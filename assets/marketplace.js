'use strict';
window.MushaMarket = (() => {
  function element(tag,text) {
    const node=document.createElement(tag);
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function field(form,label,input) {
    const wrapper=element('label',label);
    input.id='market-field-'+crypto.randomUUID();
    wrapper.htmlFor=input.id;form.append(wrapper,input);input.required=true;
    return input;
  }
  function select(items) {
    const input=element('select');input.add(new Option('Choose an option',''));
    for(const [value,label] of items) input.add(new Option(label,value));
    return input;
  }
  function submit(form,label,handler) {
    const button=element('button',label),status=element('p');button.type='submit';
    status.setAttribute('role','status');form.append(button,status);
    form.onsubmit=async event=>{
      event.preventDefault();if(button.disabled)return;button.disabled=true;status.textContent='Saving…';
      try {status.textContent=await handler();} catch(e){status.textContent=e.message||'Unable to save. Please try again.';}
      finally{button.disabled=false;}
    };
  }
  function searchablePicker(label,items,placeholder,onPick){
    const box=element('div');box.className='preference-picker';
    const input=element('input');input.type='search';input.placeholder=placeholder;input.autocomplete='off';input.setAttribute('aria-label',label);
    const results=element('div');results.className='preference-results';results.hidden=true;
    let options=items;
    const normalize=v=>String(v||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim();
    function render(){const q=normalize(input.value),words=q.split(/\s+/).filter(Boolean);results.replaceChildren();
      const matches=options.filter(x=>words.every(word=>normalize(x.label+' '+(x.search||'')).includes(word))).sort((a,b)=>Number(!normalize(a.label).startsWith(q))-Number(!normalize(b.label).startsWith(q))).slice(0,6);
      for(const item of matches){const b=element('button',item.label);b.type='button';b.addEventListener('pointerdown',e=>e.preventDefault());b.onclick=()=>{input.value='';results.hidden=true;onPick(item);input.blur();};results.append(b);}
      if(!matches.length)results.append(element('p','No matching results. Try another spelling.'));
      results.hidden=false;
    }
    input.addEventListener('input',render);input.addEventListener('focus',render);
    input.addEventListener('keydown',e=>{if(e.key==='Escape')results.hidden=true;if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click();}if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus();}});
    box.addEventListener('focusout',e=>{if(!box.contains(e.relatedTarget))results.hidden=true;});
    box.append(results,input);return {box,input,setItems(items){options=items;results.hidden=true;}};
  }
  async function professional(root,db,pro) {
    const catalogue=[...serviceFamilies,...services],nameOf=slug=>catalogue.find(x=>x.slug===slug)?.name||slug;
    const locationOf=slug=>{const p=places.find(x=>x.slug===slug);return slug===''?'Remote · anywhere':p?p.name+', '+p.province:slug;};
    const panel=element('section');panel.className='tools-panel preferences-panel';panel.id='matching-preferences';
    const details=element('details');details.open=location.hash==='#matching-preferences';details.append(element('summary','Manage services and coverage'));panel.append(details);
    details.append(element('p','Search for a service or location, select it, then save. Choose all your existing services to expand their coverage in one step.'));
    const status=element('p');status.setAttribute('role','status');
    const chosenServices=new Map(),chosenAreas=new Map();let saved=[],ready=false;
    const serviceChips=element('div'),areaChips=element('div');serviceChips.className=areaChips.className='preference-chips';
    const draw=(target,map)=>{target.replaceChildren();for(const [key,label] of map){const b=element('button',label+' ×');b.type='button';b.setAttribute('aria-label','Remove '+label);b.onclick=()=>{map.delete(key);draw(target,map);updateRemote();};target.append(b);}};
    const servicePicker=searchablePicker('Search services',catalogue.map(x=>({key:x.slug,label:x.name,search:[x.category,...(x.aliases||[])].join(' ')})),'Search plumber, construction, electrical…',x=>{chosenServices.set(x.key,x.label);draw(serviceChips,chosenServices);updateRemote();});
    const locations=places.map(x=>({key:x.slug,label:x.name+', '+x.province,search:x.district+' '+x.type}));
    const areaPicker=searchablePicker('Search locations',locations,'Type Harare, Bulawayo, suburb…',x=>{chosenAreas.set(x.key,x.label);draw(areaChips,chosenAreas);});
    function updateRemote(){const remote=chosenServices.size>0&&[...chosenServices.keys()].every(k=>modes27[k]==='both'||serviceFamilies.find(x=>x.slug===k)?.remote);areaPicker.setItems(remote?[{key:'',label:'Remote · anywhere'},...locations]:locations);if(!remote&&chosenAreas.delete(''))draw(areaChips,chosenAreas);}
    const all=element('button','Use all my saved services');all.type='button';all.className='preference-secondary';all.onclick=()=>{for(const p of saved)chosenServices.set(p.service_slug,nameOf(p.service_slug));draw(serviceChips,chosenServices);updateRemote();};
    const serviceLabel=element('h3','1. Select services'),areaLabel=element('h3','2. Select locations');const save=element('button','Save services and locations');save.type='button';save.disabled=true;
    details.append(serviceLabel,servicePicker.box,all,serviceChips,areaLabel,areaPicker.box,areaChips,save,status);
    const list=element('div');list.className='preference-saved';details.append(element('h3','Saved coverage'),list);
    const feed=element('div');root.append(feed,panel);
    function showSaved(){list.replaceChildren();if(!saved.length){list.append(element('p','No saved coverage yet.'));return;}
      const grouped=new Map();for(const p of saved){if(!grouped.has(p.coverage))grouped.set(p.coverage,[]);grouped.get(p.coverage).push(p.service_slug);}
      for(const [coverage,slugs] of grouped){const row=element('details');row.className='preference-location';row.append(element('summary',locationOf(coverage)+' · '+slugs.length+' services'));
        for(const slug of slugs){const line=element('div');line.className='preference-row';const remove=element('button','Remove');remove.type='button';remove.className='preference-secondary';remove.setAttribute('aria-label','Remove '+nameOf(slug)+' from '+locationOf(coverage));remove.onclick=async()=>{remove.disabled=true;try{const result=await db.from('lead_preferences').delete().eq('professional_id',pro.id).eq('service_slug',slug).eq('coverage',coverage);if(result.error)throw result.error;await reload();status.textContent='Preference removed.';feed.dispatchEvent(new Event('preferences-changed'));}catch(e){status.textContent=e.message||'Could not remove preference.';remove.disabled=false;}};line.append(element('span',nameOf(slug)),remove);row.append(line);}list.append(row);}
    }
    async function reload(){const rows=[];for(let offset=0;;offset+=1000){const result=await db.from('lead_preferences').select('service_slug,coverage').eq('professional_id',pro.id).order('service_slug').order('coverage').range(offset,offset+999);if(result.error)throw result.error;rows.push(...result.data);if(result.data.length<1000)break;}saved=rows;showSaved();ready=true;save.disabled=false;}
    save.onclick=async()=>{if(!ready)return;if(!chosenServices.size||!chosenAreas.size){status.textContent='Select at least one service and one location.';return;}
      const rows=[];const keys=new Set(saved.map(p=>JSON.stringify([p.service_slug,p.coverage])));for(const service_slug of chosenServices.keys())for(const coverage of chosenAreas.keys())if(!keys.has(JSON.stringify([service_slug,coverage])))rows.push({professional_id:pro.id,service_slug,coverage});
      if(!rows.length){status.textContent='These preferences are already saved.';return;}save.disabled=true;status.textContent='Saving…';
      try{const result=await db.from('lead_preferences').upsert(rows,{onConflict:'professional_id,service_slug,coverage',ignoreDuplicates:true});if(result.error)throw result.error;await reload();chosenAreas.clear();draw(areaChips,chosenAreas);status.textContent='Saved '+rows.length+' service and location combinations.';feed.dispatchEvent(new Event('preferences-changed'));}catch(e){status.textContent=e.message||'Could not save. Try again.';}finally{save.disabled=false;}
    };
    reload().then(()=>{
      for(const preference of saved)chosenServices.set(preference.service_slug,nameOf(preference.service_slug));
      draw(serviceChips,chosenServices);updateRemote();
    }).catch(()=>{status.textContent='Could not load saved preferences. Refresh to retry.';});
    return businessFeed(feed,db,pro);
  }

  async function businessFeed(root,db,pro,view='leads') {
    const overview=view==='overview';
    const jobsView=view==='jobs';
    const list=element('section');
    list.className=overview?'business-panel business-live-feed':'tools-panel business-live-feed';
    const header=element('div');header.className='feed-heading';
    header.append(element('h2',overview?'Latest leads':jobsView?'Assigned and completed jobs':'Matching requests'));
    list.append(header);root.append(list);
    if(pro.status!=='approved'){
      list.append(element('p',jobsView?'Assigned work will appear here once your business is approved.':'Matching requests appear here once your business is approved.'));
      return;
    }
    const refresh = element('button','Refresh');refresh.setAttribute('aria-label',jobsView?'Refresh jobs':'Refresh requests');refresh.type='button';
    const status = element('p');status.setAttribute('role','status');
    refresh.className='feed-refresh';
    status.className='feed-status';
    status.textContent=jobsView?'Checking your jobs…':'Checking for matching leads…';
    const results=element('div');results.className='feed-results';header.append(refresh);list.append(status);
    const leadIndex=element('nav');
    leadIndex.className='lead-index';leadIndex.setAttribute('aria-label','Matching leads');
    const split=element('div');
    if(view==='leads'){split.className='lead-workspace';split.append(leadIndex,results);list.append(split);}
    else list.append(results);
    if(overview){
      const all=element('a','See all leads');all.href='/dashboard/pro/tools/requests/';all.className='feed-lead-link';list.append(all);
    }
    const entries = new Map();
    const filters = element('div');filters.className='portal-toolbar';
    let activeFilter=jobsView?'all':'available';
    let rendered=[];
    const filterOptions=jobsView?[['all','All jobs'],['assigned','Assigned'],['completed','Completed']]:
      [['available','Available'],['claimed','Claimed'],['quoted','Quotations'],['all','All leads']];
    const labels=Object.fromEntries(filterOptions);
    const emptyFilter=element('p');emptyFilter.className='portal-empty';emptyFilter.hidden=true;
    if(!overview){
      list.insertBefore(filters,split.parentNode===list?split:results);
      list.append(emptyFilter);
      for(const [key,label] of filterOptions){
        const button=element('button',label);button.type='button';button.className='portal-outline';button.dataset.filter=key;
        button.onclick=()=>{activeFilter=key;renderFilter();};filters.append(button);
      }
    }
    function renderFilter(){
      if(overview)return;
      const shown=rendered.filter(job=>{
        const entry=entries.get(job.id);
        const visible=activeFilter==='all'||(jobsView?job.status===activeFilter:
          activeFilter==='available'?job.status==='open'&&!entry.claimed&&!entry.quoted&&(job.claimed_count??0)<5:
          activeFilter==='claimed'?entry.claimed:entry.quoted);
        entry.card.hidden=!visible;
        return visible;
      });
      for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.filter===activeFilter));
      emptyFilter.hidden=shown.length>0;
      emptyFilter.textContent='No results in '+labels[activeFilter].toLowerCase()+'.';
      if(!jobsView)updateLeadIndex(shown);
    }
    let updating=false, refreshPending=false, connected=false, focusedJob=false, selectedLead;
    let indexState='';
    function selectLead(id,focus=false){
      const entry=entries.get(id);
      if(!entry)return;
      const changed=selectedLead!==id;
      selectedLead=id;
      const wide=matchMedia('(min-width:1000px)').matches;
      for(const [jobId,item] of entries)item.card.classList.toggle('lead-selected',jobId===id);
      for(const button of leadIndex.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.lead===id));
      if(focus||(wide&&changed)){
        const answers=entry.card.querySelector('details');
        if(answers)answers.open=true;
      }
      if(focus){entry.card.tabIndex=-1;entry.card.focus({preventScroll:true});entry.card.scrollIntoView({block:'nearest'});}
    }
    function updateLeadIndex(jobs){
      const state=JSON.stringify(jobs.map(job=>[job.id,job.title,job.requested_service,job.town_slug,job.claimed_count]));
      if(state!==indexState){
        const focused=document.activeElement?.dataset.lead;
        leadIndex.replaceChildren();
        for(const job of jobs){
          const item=element('button');item.type='button';item.dataset.lead=job.id;
          const place=window.places?.find(town=>town.slug===job.town_slug);
          item.append(element('strong',job.requested_service||job.title),
            element('span',[(job.work_mode==='remote'?'Remote':place?.name),(job.claimed_count??0)+'/5 claimed'].filter(Boolean).join(' · ')));
          item.onclick=()=>selectLead(job.id,true);
          leadIndex.append(item);
          if(focused===job.id)item.focus({preventScroll:true});
        }
        indexState=state;
      }
      const hash=location.hash.slice(1);
      const requested=!focusedJob&&hash.startsWith('job-')?hash.slice(4):null;
      if(requested&&entries.has(requested)){
        focusedJob=true;
        selectLead(requested,true);
        entries.get(requested).card.scrollIntoView({block:'nearest'});
      }else if(jobs.length){selectLead(entries.has(selectedLead)?selectedLead:jobs[0].id);}
    }

    function createCard(job,prior,claimed) {
      const card=element('article');card.className='tools-request';
      card.id='job-'+job.id;
      const area=window.places?.find(p=>p.slug===job.town_slug);
      const locationLabel=job.work_mode==='remote'?'Remote':area?.name||'On-site';
      const title=element('h3',job.requested_service||job.title);
      const posted=new Date(job.created_at);
      const date=Number.isNaN(posted.valueOf())?null:element('time',new Intl.DateTimeFormat('en-ZW',{
        day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Harare'
      }).format(posted)+' CAT');
      if(date)date.dateTime=posted.toISOString();
      const meta=element('dl');meta.className='lead-meta';
      for(const [label,value] of [
        ['Category',window.services?.find(item=>item.slug===job.service_slug)?.category||job.title],['Location',locationLabel],['Urgency',job.urgency],
        ['Budget',job.budget_usd!=null?'US$'+job.budget_usd:'—'],
        ...(jobsView?[['Status',job.status==='completed'?'Completed':'Assigned']]:[])
      ]) if(value)meta.append(element('dt',label),element('dd',value));
      for(const term of Array.from(meta.querySelectorAll('dt'))){
        const pair=element('div'),value=term.nextElementSibling;term.before(pair);pair.append(term,value);
      }
      card.append(title,meta);
      if(date)card.append(date);
      if(!jobsView){
        const capacity=element('p');capacity.className='lead-capacity';card.append(capacity);
      }
      if(overview){
        const open=element('a','Open lead');
        open.href='/dashboard/pro/tools/requests/#'+card.id;
        open.className='feed-lead-link';card.append(open);
        return card;
      }
      const answers=element('details');answers.className='lead-answers';
      const answerList=element('dl');
      for(const [question,answer] of [
        ['What service do you need?',job.requested_service||job.title],
        ['Where is the work?',locationLabel],
        ...(window.MushaQuestions?.entries(job.service_slug,job.service_answers||{})||[]),
        ['When do you need it?',job.urgency],
        ['What is your budget?',job.budget_usd!=null?'US$'+job.budget_usd:null],
        ['Describe the work',job.description]
      ]){
        if(answer)answerList.append(element('dt',question),element('dd',answer));
      }
      answers.append(element('summary','Customer answers'),answerList);
      if(area&&job.work_mode==='local'){
        const map=element('a','View service area on map');
        map.href='https://www.openstreetmap.org/search?query='+encodeURIComponent(area.name+', '+area.province+', Zimbabwe');
        map.target='_blank';map.rel='noopener noreferrer';map.className='feed-lead-link';
        answers.append(map);
      }
      card.append(answers);
      if(claimed||jobsView)lazy(card,'Conversation and job photos',body=>professionalFeatures(body,db,job,pro));

      if(prior)card.append(element('p','Your quotation · US$'+prior.amount+' · '+prior.status));
      else if(job.status==='open'&&claimed){
        const form=element('form'),amount=field(form,'Quotation in US dollars',element('input'));
        Object.assign(amount,{type:'number',step:'.01',min:'.01',max:'9999999999'});
        const message=field(form,'What does your price include?',element('textarea'));message.minLength=5;message.maxLength=1500;
        const clearDraft=MushaPortal.draft('quote:'+pro.owner_id+':'+pro.id+':'+job.id,{amount,message});
        submit(form,'Send quotation',async()=>{
          const result=await db.from('quotes').insert({job_id:job.id,professional_id:pro.id,amount:Number(amount.value),message:message.value.trim()});
          if(result.error)throw result.error;
          clearDraft();
          form.replaceWith(element('p','Quotation submitted · US$'+amount.value));
          await refreshJobs();
          return 'Sent';
        });card.append(form);
      }
      if(job.status==='open'&&!claimed&&!prior){
        const claim=element('button','Claim lead free');claim.type='button';claim.className='lead-claim';
        const notice=element('p');notice.setAttribute('role','status');
        claim.onclick=async()=>{
          claim.disabled=true;
          try{
            const {error}=await db.rpc('claim_market_lead',{lead:job.id,business:pro.id});
            if(error)throw error;
            activeFilter='claimed';
            await refreshJobs();
            selectLead(job.id,true);
          }catch(error){
            notice.textContent=error.message||'Could not claim this lead. Please try again.';
            await refreshJobs();
          }finally{if(claim.isConnected)claim.disabled=card.dataset.full==='true';}
        };
        card.append(claim,notice);
      }
      return card;
    }

    async function refreshJobs() {
      if (!navigator.onLine) {status.textContent='Offline. Your current view is still available.';return;}
      if (updating) {refreshPending=true;return;}
      updating=true;
      try {
        const [jobResult,offerResult,claimResult] = await Promise.all([
          listJobQuery(db,pro,view),
          overview?{data:[]}:db.from('quotes').select('job_id,status,amount').eq('professional_id',pro.id).order('created_at',{ascending:false}).limit(50),
          view==='leads'?db.from('lead_claims').select('job_id').eq('professional_id',pro.id).order('claimed_at',{ascending:false}).limit(50):{data:[]}
        ]);
        if (jobResult.error || offerResult.error || claimResult.error) throw jobResult.error || offerResult.error || claimResult.error;
        let jobs=jobResult.data;
        const offers=new Map(offerResult.data.map(q=>[q.job_id,q]));
        const claims=new Set(claimResult.data.map(row=>row.job_id));
        const ids=new Set(jobs.map(job=>job.id));
        if(view==='leads'){
          const missing=[...new Set([...claims,...offers.keys()])].filter(id=>!ids.has(id)).slice(0,50);
          if(missing.length){
            const history=await db.from('jobs').select(jobFields).in('id',missing).order('created_at',{ascending:false});
            if(history.error)throw history.error;
            jobs=[...jobs,...history.data].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
            history.data.forEach(job=>ids.add(job.id));
          }
        }
        for (const [id,entry] of entries) {
          if (!ids.has(id)) {entry.card.remove();entries.delete(id);}
        }
        jobs.forEach((job,index)=>{
          const prior=offers.get(job.id);
          const {claimed_count,...details}=job;
          const claimed=claims.has(job.id);
          const state=JSON.stringify([details,prior,claimed]);
          let entry=entries.get(job.id);
          if (entry?.state!==state) {
            const card=createCard(job,prior,claimed);
            if (entry) {
              if(entry.card.querySelector('details')?.open)card.querySelector('details').open=true;
              entry.card.replaceWith(card);
            }
            entry={state,card,claimed,quoted:!!prior};entries.set(job.id,entry);
          }
          const capacity=entry.card.querySelector('.lead-capacity');
          if(capacity){
            const count=claimed_count??0;
            const meter=count>=5?'5/5 claimed · Lead full':(5-count)+' of 5 slots available';
            if(capacity.dataset.count!==String(count)){capacity.dataset.count=String(count);capacity.replaceChildren(element('span',meter));const slots=element('span');slots.className='market-slots';for(let i=0;i<5;i++){const bar=element('i');if(i<count)bar.className='filled';slots.append(bar);}capacity.append(slots);}
            const full=count>=5;
            const button=entry.card.querySelector('.lead-claim');
            if(button){
              if(entry.card.dataset.full!==String(full))button.disabled=full;
              button.textContent=full?'Lead full':'Claim lead free';
            }
            entry.card.dataset.full=String(full);
          }
          if (results.children[index]!==entry.card) results.insertBefore(entry.card,results.children[index]||null);
        });
        const countText=jobsView?jobs.length+(jobs.length===1?' job':' jobs')
          :jobs.length+(overview?' latest':'')+(jobs.length===1?' matching request':' matching requests');
        const empty=jobsView?'No assigned or completed jobs yet.':'No matching leads yet. Review your services and coverage to receive relevant requests.';
        const message=(jobs.length?countText:empty)+' · '+(connected?'Live updates':'Auto-refresh on');
        rendered=jobs;
        if(view==='leads' && !focusedJob && location.hash.startsWith('#job-')) {
          const entry=entries.get(location.hash.slice(5));
          if(entry) activeFilter=entry.claimed?'claimed':'all';
        }
        renderFilter();
        if (status.textContent!==message) status.textContent=message;
      } catch {
        status.textContent='Could not refresh. Use Refresh to try again.';
      } finally {
        updating=false;
        if (refreshPending) {refreshPending=false;refreshJobs();}
      }
    }
    refresh.onclick=refreshJobs;
    root.addEventListener('preferences-changed',refreshJobs);
    const refreshVisible=()=>{if(!document.hidden)refreshJobs();};
    document.addEventListener('visibilitychange',refreshVisible);
    window.addEventListener('pageshow',refreshVisible);
    window.addEventListener('online',refreshVisible);
    window.addEventListener('offline',refreshVisible);
    const poll=setInterval(refreshVisible,20000);
    const channel=db.channel('musha-pro-lead-notices-'+view).on('postgres_changes',{
      event:'INSERT',schema:'public',table:'notifications',filter:'recipient_id=eq.'+pro.owner_id
    },refreshJobs).subscribe(state=>{
      const wasConnected=connected;
      connected=state==='SUBSCRIBED';
      if (connected || wasConnected) refreshJobs();
    });
    function stopLiveUpdates(event){
      if(event.persisted)return;
      clearInterval(poll);
      root.removeEventListener('preferences-changed',refreshJobs);
      document.removeEventListener('visibilitychange',refreshVisible);
      window.removeEventListener('pageshow',refreshVisible);
      window.removeEventListener('online',refreshVisible);
      window.removeEventListener('offline',refreshVisible);
      db.removeChannel(channel);
      window.removeEventListener('pagehide',stopLiveUpdates);
    }
    window.addEventListener('pagehide',stopLiveUpdates);
    await refreshJobs();
  }
  const jobFields='id,title,service_slug,service_answers,requested_service,description,status,work_mode,town_slug,budget_usd,urgency,created_at,claimed_count';
  function listJobQuery(db,pro,view){
    let query=db.from('jobs').select(jobFields)
      .neq('customer_id',pro.owner_id);
    query=view==='jobs'?query.in('status',['assigned','completed']).eq('assigned_professional_id',pro.id):query.in('status',['open']);
    return query.order('created_at',{ascending:false}).limit(view==='overview'?3:50);
  }
  async function rpc(db,action,job=null,business=null,payload={}){const r=await db.rpc('market_workspace',{action,job,business,payload});if(r.error)throw r.error;return r.data;}
  function task(root,label,fn){const b=element('button',label),status=element('p');b.type='button';status.setAttribute('role','status');b.onclick=async()=>{b.disabled=true;try{await fn();status.textContent='Saved.';}catch(e){status.textContent=e.message||'Please retry.'; }finally{b.disabled=false;}};root.append(b,status);return b;}
  async function photoPanel(root,db,target,kind,owner){
    const bucket=kind==='job'?'market-job-photos':'market-portfolios',table=kind==='job'?'job_attachments':'market_portfolio_photos',key=kind==='job'?'job_id':'professional_id';
    const gallery=element('div');gallery.className='market-gallery';root.append(gallery);
    async function load(){const r=await db.from(table).select('id,storage_path').eq(key,target).limit(30);if(r.error)throw r.error;gallery.replaceChildren();for(const photo of r.data){const url=await db.storage.from(bucket).createSignedUrl(photo.storage_path,600);if(url.error)continue;const box=element('div'),img=element('img');img.src=url.data.signedUrl;img.alt=kind==='job'?'Customer job photo':'Previous work photo';img.loading='lazy';box.append(img);if(owner)task(box,'Remove',async()=>{const deleted=await db.from(table).delete().eq('id',photo.id);if(deleted.error)throw deleted.error;await db.storage.from(bucket).remove([photo.storage_path]);await load();});gallery.append(box);}if(!r.data.length)gallery.append(element('p','No photos yet.'));}
    if(owner){const input=element('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.multiple=true;input.setAttribute('aria-label','Choose photos');root.append(input);task(root,'Upload photos',async()=>{const files=[...input.files];if(!files.length||files.length>5)throw Error('Select 1–5 photos.');for(const f of files){if(f.size>5242880||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('Use JPG, PNG or WebP, up to 5 MB each.');}for(const f of files){const path=owner+'/'+target+'/'+crypto.randomUUID();const upload=await db.storage.from(bucket).upload(path,f,{contentType:f.type});if(upload.error)throw upload.error;const row={[key]:target,storage_path:path};if(kind==='job')row.uploaded_by=owner;const saved=await db.from(table).insert(row);if(saved.error){await db.storage.from(bucket).remove([path]);throw saved.error;}}input.value='';await load();});}
    await load();
  }
  function lazy(root,title,load){
    const details=element('details');details.className='market-feature';
    const body=element('div');
    details.append(element('summary',title),body);
    let loaded=false, loading=false;
    details.addEventListener('toggle',async()=>{
      if(!details.open||loaded||loading)return;
      loading=true;
      const skeleton=MushaWorkspace.loadingRow(body);
      const content=element('div');body.append(content);
      try { await load(content);loaded=true; }
      catch { content.remove();body.textContent='Could not load. Close and reopen to retry.'; }
      finally { skeleton.remove();loading=false; }
    });
    details.addEventListener('toggle',()=>{if(!details.open&&!loaded&&!loading)body.replaceChildren();});
    root.append(details);
    return details;
  }
  async function threadPanel(root,db,t,uid){
    const messages=element('div');messages.className='market-messages';root.append(messages);
    const form=element('form'),input=field(form,'Message',element('textarea'));input.maxLength=5000;input.rows=2;
    const clearDraft=MushaPortal.draft('message:'+uid+':'+t.id,{body:input});
    async function refresh(){if(!root.isConnected)return;const r=await db.from('messages').select('body,sender_id,created_at').eq('conversation_id',t.id).order('created_at',{ascending:false}).limit(100);if(r.error)throw r.error;messages.replaceChildren();if(!r.data.length)messages.append(element('p','No messages yet.'));for(const m of r.data.reverse()){const bubble=element('p',(m.sender_id===uid?'You: ':'Other participant: ')+m.body);bubble.className=m.sender_id===uid?'mine':'theirs';messages.append(bubble);}}
    submit(form,'Send message',async()=>{const r=await db.from('messages').insert({conversation_id:t.id,sender_id:uid,body:input.value.trim()});if(r.error)throw r.error;input.value='';clearDraft();await refresh().catch(()=>{});return 'Sent';});root.append(form);task(root,'Refresh messages',refresh);await refresh();
    const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return;}if(!document.hidden)refresh().catch(()=>{});},10000);
  }
  function ratingPanel(root,db,t,kind){const form=element('form');const label=kind==='response'?'Rate communication / response':'Rate completed workmanship';const stars=field(form,label,select([1,2,3,4,5].map(n=>[String(n),n+' / 5'])));const comment=field(form,'Optional feedback',element('textarea'));comment.required=false;comment.maxLength=1000;submit(form,'Submit rating',async()=>{await rpc(db,'rate',t.job_id,t.professional_id,{kind,rating:Number(stars.value),comment:comment.value});form.replaceWith(element('p','Thank you for your rating.'));return 'Saved';});root.append(form);}
  async function customerFeatures(root,db,job,uid){
    lazy(root,'Matching professionals / special requests',async body=>{const people=await rpc(db,'directory',job.id);if(!people.length)body.append(element('p','No matching approved professionals yet.'));for(const p of people){const c=element('article');c.className='market-feature';c.append(element('h3',p.business_name),element('p',[p.city,p.services?.join(', ')].filter(Boolean).join(' · ')),element('p',p.about||''),element('p',p.rating==null?'No workmanship ratings yet':'Workmanship: '+p.rating+'/5 ('+p.review_count+' reviews)'),element('p',p.response_rating==null?'No response ratings yet':'Response: '+p.response_rating+'/5'));lazy(c,'View previous work',x=>photoPanel(x,db,p.id,'portfolio',null));if(job.status==='open'&&!p.requested)task(c,'Send special request',async()=>{await rpc(db,'special',job.id,p.id);c.append(element('p','Special request sent.'));});else if(p.requested)c.append(element('p','Special request sent'));body.append(c);}});
    lazy(root,'Add job photos (optional)',body=>photoPanel(body,db,job.id,'job',uid));
    const threads=await rpc(db,'threads',job.id);for(const t of threads){const d=lazy(root,'Message '+t.business_name,body=>threadPanel(body,db,t,uid));if(t.claimed_at&&Date.now()-Date.parse(t.claimed_at)>=14400000&&!t.response_rated)ratingPanel(root,db,t,'response');if(t.status==='completed'&&t.assigned_professional_id===t.professional_id&&!t.work_rated)ratingPanel(root,db,t,'workmanship');}
  }
  async function professionalFeatures(root,db,job,pro){
    const pin=await rpc(db,'pin',job.id);root.append(element('p',pin.pin_supplied?'Customer supplied a private location pin':'Approximate service area only'));
    const threads=await rpc(db,'threads',job.id);const t=threads.find(t=>t.professional_id===pro.id);if(t){lazy(root,'Message customer',body=>threadPanel(body,db,t,pro.owner_id));lazy(root,'Customer job photos',body=>photoPanel(body,db,job.id,'job',null));}
  }
  async function customer(root,db,jobs,uid) {
    if(!jobs.length)return;
    rpc(db,'reminders').catch(()=>{});
    const result=await db.from('quotes').select('id,job_id,amount,message,status,professionals(business_name)').in('job_id',jobs.map(j=>j.id)).order('created_at');
    if(result.error){root.append(element('p','Quotations could not be loaded. Refresh to retry.'));return;}
    for(const job of jobs){
      const offers=result.data.filter(q=>q.job_id===job.id);
      const row=root.querySelector('[data-job="'+job.id+'"]');
      if(!row)continue;
      const body=row.querySelector('.portal-request-body');
      const quotePanel=element('details');quotePanel.className='market-feature';
      quotePanel.open=location.hash==='#'+row.id;
      quotePanel.append(element('summary',offers.length ? 'Compare '+offers.length+' quotation'+(offers.length===1?'':'s') : 'Quotations'));
      if(!offers.length)quotePanel.append(element('p','Matching professionals can send a quotation here.'));
      const grid=element('div');grid.className='portal-quote-grid';
      for(const q of offers){
        const card=element('article');
        card.append(element('h4',q.professionals?.business_name||'Professional'),element('strong','US$'+q.amount),element('p',q.message));
        if(job.status==='open' && q.status==='submitted'){
          const form=element('form');submit(form,'Select this professional',async()=>{
            const {error}=await db.rpc('select_market_quote',{chosen:q.id});if(error)throw error;
            location.hash=row.id;
            location.reload();return 'Professional selected.';
          });card.append(form);
        }else card.append(element('p',q.status));
        grid.append(card);
      }
      if(offers.length)quotePanel.append(grid);
      if(job.status==='assigned'){
        const form=element('form');
        submit(form,'Mark work complete',async()=>{
          const {error}=await db.rpc('complete_market_job',{request_id:job.id});if(error)throw error;
          location.hash=row.id;
          location.reload();return 'Job completed.';
        });quotePanel.append(form);
      }
      body.prepend(quotePanel);
      lazy(body,'Professionals, messages and reviews',target=>customerFeatures(target,db,job,uid));
    }
  }
  return {professional,businessFeed,customer,photoPanel,rpc,threadPanel,lazy};
})();
