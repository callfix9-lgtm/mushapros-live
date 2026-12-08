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

  const relativeTime=new Intl.RelativeTimeFormat('en',{numeric:'always'});
  function leadAge(value, now=Date.now()){
    const minutes=Math.max(0,Math.floor((now-Date.parse(value))/60000));
    if(!Number.isFinite(minutes))return '';
    if(minutes===0)return 'Just posted';
    if(minutes<60)return relativeTime.format(-minutes,'minute');
    if(minutes<1440){
      const hours=Math.floor(minutes/60);
      if(minutes%60>=30)return (hours===1?'An hour and a half':hours+' and a half hours')+' ago';
      return hours===1?'An hour ago':relativeTime.format(-hours,'hour');
    }
    return relativeTime.format(-Math.floor(minutes/1440),'day');
  }

  function externalLink(label,url){
    const link=element('a',label);
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.className='feed-lead-link';
    return link;
  }

  async function claimDetails(root,db,job,pro){
    const result=await db.rpc('market_claim_details',{lead:job.id,business:pro.id});
    if(result.error)throw result.error;
    const details=result.data;
    const contact=element('dl');
    const fields=[['Full name',details.name],['Phone',details.phone],['WhatsApp',details.whatsapp],['Email',details.email]];
    for(const [label,value] of fields){
      if(!value)continue;
      const item=element('dd');
      const number=String(value).replace(/[^0-9+]/g,'');
      if(label==='Phone'&&/^\+?[0-9]{7,15}$/.test(number)){
        const link=element('a',value);link.href='tel:'+number;item.append(link);
      }else if(label==='WhatsApp'&&/^\+[1-9][0-9]{6,14}$/.test(number)){
        item.append(externalLink(value,'https://wa.me/'+number.slice(1)));
      }else if(label==='Email'){
        const link=element('a',value);link.href='mailto:'+encodeURIComponent(value).replace('%40','@');item.append(link);
      }else item.textContent=value;
      contact.append(element('dt',label),item);
    }
    if(contact.children.length)root.append(contact);
    else root.append(element('p','This request uses in-app contact.'));
    const work=element('dl');
    for(const [question,answer] of [['Job description',details.description],
      ...(window.MushaQuestions?.entries(job.service_slug,details.service_answers||{})||[])]){
      if(answer)work.append(element('dt',question),element('dd',answer));
    }
    if(work.children.length)root.append(work);
    if(job.work_mode==='local'&&(details.address||Number.isFinite(details.latitude))){
      const location=element('details');location.className='market-feature';
      location.append(element('summary','Job-site address and directions'));
      const coordinates=Number.isFinite(details.latitude)&&Number.isFinite(details.longitude)
        ?details.latitude+','+details.longitude:null;
      const place=window.places?.find(item=>item.slug===job.town_slug);
      const address=[details.address,place?.name,place?.province,'Zimbabwe'].filter(Boolean).join(', ');
      const destination=coordinates||address;
      if(details.address)location.append(element('p',address));
      if(coordinates){
        location.append(element('p',coordinates));
        const host=element('div');let mounted=false;
        location.addEventListener('toggle',()=>{if(location.open&&!mounted){mounted=true;if(window.MushaLocalMap)MushaLocalMap.mount(host,{lat:details.latitude,lon:details.longitude,span:.012,marker:true});else host.textContent='Local map unavailable.';}});
        location.append(host);
      }
      const maps=new URL('https://www.google.com/maps/dir/');
      maps.search=new URLSearchParams({api:'1',destination});
      location.append(externalLink('Get directions in Google Maps',maps.href));
      task(location,'Copy location',async()=>navigator.clipboard.writeText(destination));
      root.append(location);
      if(coordinates)location.open=true;
    }
  }

  function leadSummary(job,preview,showMap=false,claimed=false,db=null){
    const box=element('div');box.className='lead-summary';
    const facts=element('dl');facts.className='lead-summary-facts';
    const area=window.places?.find(place=>place.slug===job.town_slug);
    const locationLabel=job.work_mode==='remote'?'Remote':area?[area.name,area.province].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', '):'On-site';
    const add=(label,value)=>{
      const row=element('div');row.append(element('dt',label),element('dd',value));facts.append(row);
    };
    add('Service area',locationLabel);
    if(preview.phone_mask)add('Phone',preview.phone_mask);
    if(preview.email_mask)add('Email',preview.email_mask);
    if(job.status==='open' && (job.claimed_count??0)<5 && preview.claim_cost!=null){
      add('Claim cost',preview.claim_cost===0?'Free during launch':preview.claim_cost+' credits');
    }
    box.append(facts);
    if(job.work_mode==='local'&&area){
      const side=element('div');side.className='lead-summary-area';
      if(showMap||(Number.isFinite(area.latitude)&&Number.isFinite(area.longitude))){
        const detail=element('details');detail.className='lead-area-map';
        detail.append(element('summary','Approximate area · 7 km radius'));
        const host=element('div');let mounted=false;
        detail.addEventListener('toggle',async()=>{if(!detail.open||mounted)return;mounted=true;
          if(!window.MushaLocalMap){host.textContent='Local map unavailable.';return;}
          const center=await MushaLocalMap.resolveArea(area,db,window.places||[]);
          if(!host.isConnected)return;
          if(!center){host.textContent='No mapped locality center available.';return;}
          detail.querySelector('summary').textContent='Approximate area · '+center.label+' · 7 km radius';
          MushaLocalMap.mount(host,{lat:center.lat,lon:center.lon,span:.085,radiusKm:7});
        });
        detail.append(host);side.append(detail);
        if(showMap&&!claimed)detail.open=true;
      }
      const query=[area.name,area.province,'Zimbabwe'].filter(Boolean).join(', ');
      side.append(externalLink('View approximate area',
        'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query})));
      box.append(side);
    }
    return box;
  }

  async function notificationPreviews(db,pro,rows){
    const targets=[...new Set(rows.filter(row=>row.title==='New matching request').map(row=>row.lead_id).filter(Boolean))];
    if(!targets.length||pro?.status!=='approved')return new Map();
    const [jobs,previews]=await Promise.all([
      MushaWorkspace.withTimeout(db.from('jobs').select(jobFields).in('id',targets)),
      MushaWorkspace.withTimeout(db.rpc('market_lead_previews',{business:pro.id,targets}))
    ]);
    if(jobs.error||previews.error)throw jobs.error||previews.error;
    const byId=new Map(previews.data.map(preview=>[preview.id,preview]));
    return new Map(jobs.data.filter(job=>byId.has(job.id)).map(job=>[job.id,{job,preview:byId.get(job.id)}]));
  }

  function leadNotification({job,preview}){
    const block=element('div');block.className='lead-notice-preview';
    if(preview.first_name)block.append(element('p',preview.first_name+' is looking for help with '+MushaPortal.serviceTitle(job)+'.'));
    block.append(leadSummary(job,preview));
    block.append(element('p',(job.claimed_count??0)+' of 5 slots claimed · '+leadAge(job.created_at)));
    block.append(MushaPortal.anchor('View request','/dashboard/pro/tools/requests/#job-'+job.id,'portal-primary'));
    return block;
  }

  async function businessFeed(root,db,pro,view='leads') {
    const overview=view==='overview';
    const jobsView=view==='jobs';
    const pageUrl=jobsView?'/dashboard/pro/tools/jobs/':'/dashboard/pro/tools/requests/';
    const target=new URLSearchParams(location.search).get('job')||(/^#job-/.test(location.hash)?location.hash.slice(5):null);
    const detailId=!overview&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target||'')?target:null;
    const detailUrl=id=>pageUrl+'?'+new URLSearchParams({job:id});
    const list=element('section');
    list.className=overview?'business-panel business-live-feed':'tools-panel business-live-feed';
    const header=element('div');header.className='feed-heading';
    header.append(element('h2',detailId?(jobsView?'Job details':'Lead details'):overview?'Latest leads':jobsView?'Your jobs':'Matching requests'));
    if(detailId){const back=element('a',jobsView?'← Back to jobs':'← Back to leads');back.href=pageUrl;back.className='feed-lead-link';list.append(back);}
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
    const split=element('div');split.className='lead-queue-full';
    if(detailId){split.append(results);results.classList.add('lead-detail-page');}
    else {split.append(leadIndex);leadIndex.classList.add('lead-queue-list');}
    list.append(split);
    if(overview){
      const all=element('a','See all leads');all.href='/dashboard/pro/tools/requests/';all.className='feed-lead-link';list.append(all);
    }
    const entries = new Map();
    const filters = element('div');filters.className='portal-toolbar';
    let activeFilter=jobsView?'all':location.hash.startsWith('#job-')?'all':'available';
    let rendered=[], searchText='', shownLimit=30, cursor=null, cursorHistory=[], nextCursor=null, queryRevision=0, searchTimer;
    const search=element('input');search.type='search';search.placeholder='Search service, town or suburb';search.setAttribute('aria-label','Search matching requests nationwide');search.className='lead-search';
    const more=element('button','Show more');more.type='button';more.className='portal-outline';more.hidden=true;more.onclick=()=>{if(updating||!nextCursor)return;cursorHistory.push(cursor);cursor=nextCursor;queryRevision++;refreshJobs();};
    const previous=element('button','Previous page');previous.type='button';previous.className='portal-outline';previous.hidden=true;previous.onclick=()=>{if(updating||!cursorHistory.length)return;cursor=cursorHistory.pop();queryRevision++;refreshJobs();};
    function resetPage(){cursor=null;cursorHistory=[];nextCursor=null;queryRevision++;}
    search.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{searchText=search.value.trim().toLowerCase();resetPage();refreshJobs();},300);};
    const filterOptions=jobsView?[['all','All jobs'],['assigned','Assigned'],['completed','Completed']]:
      [['available','Available'],['claimed','Claimed'],['quoted','Quotations'],['all','All leads']];
    const labels=Object.fromEntries(filterOptions);
    const emptyFilter=element('p');emptyFilter.className='portal-empty';emptyFilter.hidden=true;
    if(!overview&&!detailId){
      list.insertBefore(filters,split.parentNode===list?split:results);
      list.insertBefore(search,filters);const paging=element('div');paging.className='portal-toolbar queue-pagination';paging.append(previous,more);list.append(emptyFilter,paging);
      for(const [key,label] of filterOptions){
        const button=element('button',label);button.type='button';button.className='portal-outline';button.dataset.filter=key;
        button.onclick=()=>{activeFilter=key;resetPage();refreshJobs();};filters.append(button);
      }
    }
    function renderFilter(){
      if(overview||detailId){if(!detailId)updateLeadIndex(rendered);return;}
      const shown=rendered;
      const visibleJobs=shown,ids=new Set(visibleJobs.map(j=>j.id));
      // Queue rows contain summaries only; details load on their own screen.
      for(const button of filters.children){button.setAttribute('aria-pressed',String(button.dataset.filter===activeFilter));button.textContent=labels[button.dataset.filter];}
      emptyFilter.hidden=shown.length>0;
      emptyFilter.textContent='No results in '+labels[activeFilter].toLowerCase()+'.';
      more.hidden=!nextCursor;more.textContent='Next page';
      previous.hidden=!cursorHistory.length;
      updateLeadIndex(visibleJobs);
    }
    let updating=false, refreshPending=false, connected=false, focusedJob=false, selectedLead;
    let indexState='';
    function selectLead(id){if(detailId===id){const card=entries.get(id)?.card;card?.loadPhotoPreviews?.();const details=card?.querySelector('[data-claimed-details]');if(details&&!details.dataset.opened){details.dataset.opened='true';details.open=true;}}else location.assign(detailUrl(id));}
    function updateLeadIndex(jobs){
      const state=JSON.stringify(jobs.map(job=>[job.id,job.title,job.requested_service,job.town_slug,job.claimed_count,job.urgency,job.budget_usd,job.status,entries.get(job.id)?.claimed,entries.get(job.id)?.quoted,leadAge(job.created_at)]));
      if(state!==indexState){
        const focused=document.activeElement?.dataset.lead;
        leadIndex.replaceChildren();
        for(const job of jobs){
          const item=element('a');item.href=detailUrl(job.id);item.className='queue-row';item.dataset.lead=job.id;
          const place=window.places?.find(town=>town.slug===job.town_slug);
          const top=element('div');top.className='compact-lead-top';top.append(element('strong',MushaPortal.serviceTitle(job)),element('b',job.budget_usd==null?'Budget unknown':'US$'+job.budget_usd));
          const area=job.work_mode==='remote'?'Remote':([place?.name,place?.province].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')||'On-site');
          const meta=element('span',area+' · '+leadAge(job.created_at));meta.className='compact-lead-location';
          const badges=element('div');badges.className='compact-lead-badges';
          const sticker=(label,kind)=>{const s=element('span',label);s.dataset.kind=kind;badges.append(s);};
          const entry=entries.get(job.id);
          if(job.status==='completed')sticker('Completed','done');else if(job.status==='cancelled')sticker('Closed','closed');else if(job.status==='assigned')sticker('In progress','assigned');else {
            if(job.urgency==='Today'||/emergency|urgent/i.test(job.urgency||''))sticker('Urgent','urgent');else if(job.urgency)sticker(job.urgency,'scheduled');
            if(entry?.claimed||job.claimed)sticker('Claimed','done');if(entry?.quoted||job.quote_status)sticker('Quoted','assigned');
            if((job.claimed_count??0)>=5)sticker('Full','closed');
          }
          if(job.status==='open'&&job.budget_usd>=1000)sticker('High value','value');
          const slots=element('span');slots.className='market-slots';slots.setAttribute('aria-label',(job.claimed_count??0)+' of 5 claimed');for(let i=0;i<5;i++){const dot=element('i');if(i<(job.claimed_count??0))dot.className='filled';slots.append(dot);}if(!jobsView)badges.append(slots,element('small',(job.claimed_count??0)+'/5'));
          const action=element('span','View more ›');action.className='queue-view-more';item.append(top,meta,badges,action);
          leadIndex.append(item);
          if(focused===job.id)item.focus({preventScroll:true});
        }
        indexState=state;
      }
    }

    function createCard(job,prior,claimed,preview) {
      const card=element('article');card.className='tools-request';
      card.id='job-'+job.id;
      const service=MushaPortal.serviceTitle(job);
      const head=element('div');head.className='lead-card-heading';
      head.append(element('h3',service));
      const age=leadAge(job.created_at);
      if(age){
        const time=element('time',age);time.dateTime=new Date(job.created_at).toISOString();head.append(time);
      }
      card.append(head);
      const badges=element('div');badges.className='lead-badges';
      if(job.status==='open'&&job.urgency==='Today')badges.append(element('span','Needed today'));
      if(preview.repeat_customer)badges.append(element('span','Returning customer'));
      if(badges.childElementCount)card.append(badges);
      if(preview.first_name)card.append(element('p',preview.first_name+' is looking for help with this job.'));
      const meta=element('dl');meta.className='lead-meta';
      for(const [label,value] of [
        ['Category',window.services?.find(item=>item.slug===job.service_slug)?.category||job.title],['Urgency',job.urgency],
        ['Budget',job.budget_usd!=null?'US$'+job.budget_usd:'—'],
        ...(jobsView?[['Status',job.status==='completed'?'Completed':'Assigned']]:[])
      ]) if(value)meta.append(element('dt',label),element('dd',value));
      for(const term of Array.from(meta.querySelectorAll('dt'))){
        const pair=element('div'),value=term.nextElementSibling;term.before(pair);pair.append(term,value);
      }
      card.append(leadSummary(job,preview,true,claimed,db),meta);
      if(!jobsView){
        const capacity=element('p');capacity.className='lead-capacity';card.append(capacity);
      }
      if(overview){
        const open=element('a','Open lead');
        open.href='/dashboard/pro/tools/requests/#'+card.id;
        open.className='feed-lead-link';card.append(open);
        return card;
      }
      if(claimed){
        const details=lazy(card,'Customer details and job answers',body=>claimDetails(body,db,job,pro));
        details.dataset.claimedDetails='';
      }else if(!jobsView){
        const masked=element('div');masked.className='lead-locked';
        if(Number(preview.photo_count)>0){
          const images=element('div');images.className='lead-photo-placeholders';images.setAttribute('aria-hidden','true');
          for(let i=0;i<Math.min(3,preview.photo_count);i++)images.append(element('span'));
          const paths=preview.preview_paths||[];
          if(paths.length)card.loadPhotoPreviews=async()=>{
            delete card.loadPhotoPreviews;
            await Promise.allSettled(paths.map(async(path,index)=>{
              const {data,error}=await db.storage.from('market-job-previews').createSignedUrl(path,120);
              if(error||!data?.signedUrl||!card.isConnected)return;
              const image=element('img');image.alt='';image.src=data.signedUrl;
              images.children[index]?.replaceChildren(image);
            }));
          };
          masked.append(images,element('p',preview.photo_count+' job '+(preview.photo_count===1?'photo':'photos')+' available after claim'));
        }
        if(masked.childElementCount)card.append(masked);
      }
      if(claimed||jobsView)lazy(card,'Job photos and conversation link',body=>professionalFeatures(body,db,job,pro));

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
      if(job.status==='open'&&!claimed&&!prior&&preview.claim_cost!=null){
        const claimLabel=preview.claim_cost>0?'Review claim · '+preview.claim_cost+' credits':'Claim lead — free';
        const claim=element('button',claimLabel);claim.dataset.claimLabel=claimLabel;claim.type='button';claim.className='lead-claim';
        const notice=element('p');notice.setAttribute('role','status');
        const accept=async()=>{
          claim.disabled=true;
          try{
            const {error}=await db.rpc('market_claim_at_price',{lead:job.id,business:pro.id,expected_credits:preview.claim_cost});
            if(error)throw error;
            activeFilter='claimed';resetPage();
            await refreshJobs();
            selectLead(job.id,true);
          }catch(error){
            notice.textContent=error.message||'Could not claim this lead. Please try again.';
            await refreshJobs();
          }finally{if(claim.isConnected)claim.disabled=card.dataset.full==='true';}
        };
        if(preview.claim_cost>0){
          const confirm=element('div');confirm.className='lead-price-confirm';confirm.hidden=true;
          const apply=element('button','Confirm claim');apply.type='button';apply.className='portal-primary';
          const cancel=element('button','Cancel');cancel.type='button';cancel.className='portal-outline';
          const balance=element('p');balance.setAttribute('role','status');
          claim.onclick=async()=>{
            confirm.hidden=false;claim.hidden=true;apply.focus();balance.textContent='Checking wallet…';
            try {
              const {data,error}=await MushaWorkspace.withTimeout(db.from('credit_wallets').select('balance').eq('professional_id',pro.id).maybeSingle());
              if(error||data?.balance==null)throw error||new Error('Balance unavailable');
              const left=data.balance-preview.claim_cost;
              balance.textContent=left>=0?'Wallet: '+data.balance+' credits now, '+left+' after this claim.':'Your wallet has '+data.balance+' credits. This claim requires '+preview.claim_cost+'.';
            } catch { balance.textContent='Wallet balance unavailable.'; }
          };
          cancel.onclick=()=>{confirm.hidden=true;claim.hidden=false;claim.focus();};
          apply.onclick=async()=>{apply.disabled=true;cancel.disabled=true;await accept();apply.disabled=false;cancel.disabled=false;};
          confirm.append(element('p',preview.claim_cost+' credits will be deducted from your wallet.'),balance,apply,cancel);
          card.closePriceConfirmation=()=>{confirm.hidden=true;claim.hidden=false;};
          card.append(claim,confirm,notice);
        }else{claim.onclick=accept;card.append(claim,notice);}
      }
      return card;
    }

    async function refreshJobs() {
      if (!navigator.onLine) {status.textContent='Offline. Your current view is still available.';return;}
      if (updating) {refreshPending=true;return;}
      updating=true;
      try {
        const revision=queryRevision;
        let jobs,offers=new Map(),claims=new Set();
        if(detailId){
          const [jobResult,claimResult,offerResult]=await Promise.all([
            (jobsView?db.from('jobs').select(jobFields).eq('id',detailId).eq('assigned_professional_id',pro.id):db.from('jobs').select(jobFields).eq('id',detailId)).maybeSingle(),
            db.from('lead_claims').select('job_id').eq('professional_id',pro.id).eq('job_id',detailId).maybeSingle(),
            db.from('quotes').select('job_id,status,amount').eq('professional_id',pro.id).eq('job_id',detailId).maybeSingle()
          ]);
          if(jobResult.error||claimResult.error||offerResult.error)throw jobResult.error||claimResult.error||offerResult.error;
          jobs=jobResult.data?[jobResult.data]:[];
          if(jobsView&&jobs.some(j=>!['assigned','completed'].includes(j.status)))jobs=[];
          if(claimResult.data)claims.add(detailId);
          if(offerResult.data)offers.set(detailId,offerResult.data);
        }else{
          const result=await db.rpc('market_queue_page_v1',{business:pro.id,queue_view:jobsView?'jobs':'leads',queue_filter:overview?'available':activeFilter,search_term:searchText,before_created:cursor?.created_at??null,before_id:cursor?.id??null});
          if(result.error)throw result.error;
          if(revision!==queryRevision)return;
          const rows=result.data||[];
          jobs=rows.slice(0,overview?3:30);
          nextCursor=!overview&&rows.length>30?jobs[jobs.length-1]:null;
          for(const j of jobs){
            if(j.claimed)claims.add(j.id);
            if(j.quote_status!=null)offers.set(j.id,{job_id:j.id,status:j.quote_status,amount:j.quote_amount});
          }
        }
        if(!detailId){
          entries.clear();
          for(const j of jobs)entries.set(j.id,{claimed:claims.has(j.id),quoted:offers.has(j.id)});
          rendered=jobs;renderFilter();
          status.textContent=jobs.length?(overview?jobs.length+' latest leads':jobs.length+' '+(jobsView?'jobs':'leads')+' · Page '+(cursorHistory.length+1)):(jobsView?'No jobs found.':'No matching leads in this view.');
          return;
        }
        const ids=new Set();
        const byId=new Map();
        // The authorization RPC permits at most 150 targets. Keep calls bounded.
        for(let i=0;i<jobs.length;i+=100){
          const previews=await db.rpc('market_lead_previews',{business:pro.id,targets:jobs.slice(i,i+100).map(job=>job.id)});
          if(previews.error)throw previews.error;
          for(const row of previews.data||[])byId.set(row.id,row);
        }
        if(revision!==queryRevision)return;
        jobs=jobs.filter(job=>byId.has(job.id));
        ids.clear();
        jobs.forEach(job=>ids.add(job.id));
        for (const [id,entry] of entries) {
          if (!ids.has(id)) {entry.card.remove();entries.delete(id);}
        }
        jobs.forEach((job,index)=>{
          const prior=offers.get(job.id);
          const {claimed_count,...details}=job;
          const claimed=claims.has(job.id);
          const preview=byId.get(job.id);
          const state=JSON.stringify([details,prior,claimed,preview]);
          let entry=entries.get(job.id);
          if (entry?.state!==state) {
            const card=createCard(job,prior,claimed,preview);
            if (entry) {
              if(entry.card.querySelector('[data-claimed-details]')?.open){
                const panel=card.querySelector('[data-claimed-details]');if(panel)panel.open=true;
              }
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
              button.textContent=full?'Lead full':button.dataset.claimLabel;
              if(full)entry.card.closePriceConfirmation?.();
            }
            entry.card.dataset.full=String(full);
          }
          const time=entry.card.querySelector('time');
          if(time)time.textContent=leadAge(job.created_at);
          if (results.children[index]!==entry.card) results.insertBefore(entry.card,results.children[index]||null);
        });
        const countText=overview?jobs.length+' latest matching requests':jobs.length+' '+(jobsView?'jobs':'leads')+' · Page '+(cursorHistory.length+1);
        const empty=jobsView?'No assigned or completed jobs yet.':'No matching leads yet. Review your services and coverage to receive relevant requests.';
        const message=(jobs.length?countText:empty)+' · '+(connected?'Live updates':'Auto-refresh on');
        rendered=jobs;
        if(jobs.length){selectLead(jobs[0].id);status.textContent='';}
        else status.textContent='This job is unavailable or you do not have access.';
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
    const poll=setInterval(()=>{if(!connected||!cursor)refreshVisible();},60000+Math.floor(Math.random()*15000));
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
  const jobFields='id,title,service_slug,requested_service,status,work_mode,town_slug,budget_usd,urgency,created_at,claimed_count';
  function listJobQuery(db,pro,view){
    let query=db.from('jobs').select(jobFields)
      .neq('customer_id',pro.owner_id);
    query=view==='jobs'?query.in('status',['assigned','completed']).eq('assigned_professional_id',pro.id):query.in('status',['open']);
    return query.order('created_at',{ascending:false}).limit(view==='overview'?3:200);
  }
  async function rpc(db,action,job=null,business=null,payload={}){const r=await db.rpc('market_workspace',{action,job,business,payload});if(r.error)throw r.error;return r.data;}
  function task(root,label,fn){const b=element('button',label),status=element('p');b.type='button';status.setAttribute('role','status');b.onclick=async()=>{b.disabled=true;try{await fn();status.textContent='Saved.';}catch(e){status.textContent=e.message||'Please retry.'; }finally{b.disabled=false;}};root.append(b,status);return b;}
  async function photoPanel(root,db,target,kind,owner){
    const isJob=kind==='job';
    const bucket=isJob?'market-job-photos':'market-portfolios';
    const table=isJob?'job_attachments':'market_portfolio_photos';
    const key=isJob?'job_id':'professional_id';
    const gallery=element('div');gallery.className='market-gallery';
    root.append(gallery);
    async function load(){
      const result=await db.from(table).select('id,storage_path').eq(key,target).limit(30);
      if(result.error)throw result.error;
      gallery.replaceChildren();
      if(!result.data.length){gallery.append(element('p','No photos yet.'));return;}
      const pictures=await Promise.all(result.data.map(async photo=>{
        const url=await db.storage.from(bucket).createSignedUrl(photo.storage_path,300);
        if(url.error)return null;
        const box=element('div'),img=element('img');
        img.src=url.data.signedUrl;img.alt=isJob?'Customer job photo':'Previous work photo';
        img.loading='lazy';box.append(img);
        if(owner)task(box,'Remove photo',async()=>{
          if(isJob)await db.storage.from('market-job-previews').remove([photo.storage_path]);
          const deleted=await db.from(table).delete().eq('id',photo.id);
          if(deleted.error)throw deleted.error;
          const removed=await db.storage.from(bucket).remove([photo.storage_path]);
          await load();
          if(removed.error)throw removed.error;
        });
        return box;
      }));
      gallery.append(...pictures.filter(Boolean));
      if(!gallery.childElementCount)gallery.append(element('p','Photos could not be loaded.'));
    }
    if(owner){
      const notice=element('p');notice.setAttribute('role','status');
      const picker=MushaRequestPhotos.picker({onChange:()=>{notice.textContent='';},
        onError:message=>{notice.textContent=message;}});
      const hint=element('p',isJob
        ?'Choose up to five job photos. Matching professionals see blurred previews until they claim.'
        :'Choose up to five photos of your previous work.');
      root.append(hint,picker.root,notice);
      const upload=task(root,'Upload selected photos',async()=>{
        const files=picker.files();
        MushaRequestPhotos.validate(files);
        if(!files.length)throw Error('Choose at least one photo.');
        if(isJob)await MushaRequestPhotos.upload(db,owner,target,files);
        else for(const file of files){
          const path=owner+'/'+target+'/'+crypto.randomUUID();
          const uploaded=await db.storage.from(bucket).upload(path,file,{contentType:file.type});
          if(uploaded.error)throw uploaded.error;
          const saved=await db.from(table).insert({[key]:target,storage_path:path});
          if(saved.error){await db.storage.from(bucket).remove([path]);throw saved.error;}
        }
        picker.clear();
        await load();
      });
      upload.className='portal-primary';
    }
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
  function inboxLink(root,text,role,thread){
    const link=element('a',text);link.className='portal-link';
    link.href='/dashboard/'+role+'/messages/#thread-'+thread.id;root.append(link);
  }
  function ratingPanel(root,db,t,kind){const form=element('form');const label=kind==='response'?'Rate communication / response':'Rate completed workmanship';const stars=field(form,label,select([1,2,3,4,5].map(n=>[String(n),n+' / 5'])));const comment=field(form,'Optional feedback',element('textarea'));comment.required=false;comment.maxLength=1000;submit(form,'Submit rating',async()=>{await rpc(db,'rate',t.job_id,t.professional_id,{kind,rating:Number(stars.value),comment:comment.value});form.replaceWith(element('p','Thank you for your rating.'));return 'Saved';});root.append(form);}
  async function customerFeatures(root,db,job,uid){
    lazy(root,'Matching professionals / special requests',async body=>{const people=await rpc(db,'directory',job.id);if(!people.length)body.append(element('p','No matching approved professionals yet.'));for(const p of people){const c=element('article');c.className='market-feature';c.append(element('h3',p.business_name),element('p',[p.city,p.services?.join(', ')].filter(Boolean).join(' · ')),element('p',p.about||''),element('p',p.rating==null?'No workmanship ratings yet':'Workmanship: '+p.rating+'/5 ('+p.review_count+' reviews)'),element('p',p.response_rating==null?'No response ratings yet':'Response: '+p.response_rating+'/5'));lazy(c,'View previous work',x=>photoPanel(x,db,p.id,'portfolio',null));if(job.status==='open'&&!p.requested)task(c,'Send special request',async()=>{await rpc(db,'special',job.id,p.id);c.append(element('p','Special request sent.'));});else if(p.requested)c.append(element('p','Special request sent'));body.append(c);}});
    lazy(root,'Add job photos (optional)',body=>photoPanel(body,db,job.id,'job',uid));
    const threads=await rpc(db,'threads',job.id);for(const t of threads){inboxLink(root,'Message '+t.business_name,'customer',t);if(t.claimed_at&&Date.now()-Date.parse(t.claimed_at)>=14400000&&!t.response_rated)ratingPanel(root,db,t,'response');if(t.status==='completed'&&t.assigned_professional_id===t.professional_id&&!t.work_rated)ratingPanel(root,db,t,'workmanship');}
  }
  async function professionalFeatures(root,db,job,pro){
    lazy(root,'Customer job photos',body=>photoPanel(body,db,job.id,'job',null));
    const threads=await rpc(db,'threads',job.id);
    const t=threads.find(t=>t.professional_id===pro.id);
    if(t)inboxLink(root,'Open conversation','pro',t);
  }
  async function customer(root,db,jobs,uid) {
    if(!jobs.length)return;
    rpc(db,'reminders').catch(()=>{});
    const result=await db.from('quotes').select('id,job_id,amount,message,status,professionals(business_name)').in('job_id',jobs.map(j=>j.id)).order('created_at');
    if(result.error)root.append(element('p','Quotations could not be loaded. Refresh to retry.'));
    for(const job of jobs){
      const offers=(result.data||[]).filter(q=>q.job_id===job.id);
      const row=root.querySelector('[data-job="'+job.id+'"]');
      if(!row)continue;
      const body=row.querySelector('.portal-request-body');
      const quotePanel=element('section');quotePanel.className='market-feature';
      quotePanel.append(element('h4',offers.length ? 'Compare '+offers.length+' quotation'+(offers.length===1?'':'s') : 'Quotations'));
      if(!offers.length)quotePanel.append(element('p','No quotations yet. You can still contact interested professionals directly.'));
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
      body.append(quotePanel);
      const interested=element('section');interested.className='market-feature';
      interested.append(element('h4','Interested professionals'));
      body.insertBefore(interested,quotePanel);
      try {
        const threads=await rpc(db,'threads',job.id);
        const claimed=threads.filter(t=>t.claimed_at);
        const contacts=window.MushaDirect ? await MushaDirect.contacts(db,job.id).catch(()=>[]) : [];
        const contactById=new Map(contacts.map(x=>[x.professional_id,x]));
        if(!claimed.length)interested.append(element('p','No interested professionals yet. Check back for updates.'));
        for(const t of claimed){
          const person=element('article');
          person.append(element('strong',t.business_name||'Professional'));
          inboxLink(person,'Send message','customer',t);
          window.MushaDirect?.contactLinks(person,contactById.get(t.professional_id));
          interested.append(person);
        }
      } catch {
        interested.append(element('p','Interested professionals could not be loaded. Refresh to retry.'));
      }
      lazy(body,'Browse professionals, photos and reviews',target=>customerFeatures(target,db,job,uid));
    }
  }
  return {professional,businessFeed,customer,photoPanel,rpc,lazy,leadAge,notificationPreviews,leadNotification};
})();
