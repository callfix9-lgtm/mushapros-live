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
  async function professional(root,db,pro) {
    const form=element('form');form.className='tools-panel';form.id='matching-preferences';
    form.append(element('h2','Choose the requests you want to see'));
    const service=field(form,'Service',select([...serviceFamilies,...services].map(s=>[s.slug,s.name])));
    const area=field(form,'Work location',select(places.map(p=>[p.slug,p.name+', '+p.province+' ('+p.district+')'])));
    service.onchange=()=>{
      area.querySelector('option[value="remote"]')?.remove();
      if(modes27[service.value]==='both'||serviceFamilies.find(item=>item.slug===service.value)?.remote) area.add(new Option('Remote · anywhere','remote'),1);
    };
    root.append(form);
    const prefs=element('div');form.append(prefs);
    async function refreshPreferences() {
      const {data,error}=await db.from('lead_preferences').select('service_slug,coverage').eq('professional_id',pro.id);
      if(error)throw error;
      prefs.replaceChildren();
      for(const pref of data){
        const name=[...serviceFamilies,...services].find(s=>s.slug===pref.service_slug)?.name||pref.service_slug;
        const place=places.find(p=>p.slug===pref.coverage);
        const row=element('p',name+' · '+(place?place.name+', '+place.province:'Remote')+' ');
        const remove=element('button','Remove');remove.type='button';remove.setAttribute('aria-label','Remove '+row.textContent.trim());
        remove.onclick=async()=>{
          remove.disabled=true;
          const result=await db.from('lead_preferences').delete().eq('professional_id',pro.id).eq('service_slug',pref.service_slug).eq('coverage',pref.coverage);
          if(result.error){remove.disabled=false;row.append('Could not remove preference.');return;}
          location.reload();
        };
        row.append(remove);prefs.append(row);
      }
    }
    submit(form,'Add service and location',async()=>{
      const result=await db.from('lead_preferences').insert({professional_id:pro.id,service_slug:service.value,coverage:area.value==='remote'?'':area.value});
      if(result.error?.code==='23505')return 'This preference is already saved.';
      if(result.error)throw result.error;
      location.reload();return 'Preference saved.';
    });
    try {await refreshPreferences();} catch {prefs.textContent='Saved preferences could not be loaded.';}
    if (pro.status!=='approved') {
      root.append(element('p','You can save your preferences now. Matching requests appear here once your business is approved.'));
      return;
    }
    const list=element('section');list.className='tools-panel';list.append(element('h2','Matching requests'));root.append(list);
    const refresh = element('button','Refresh requests');refresh.type='button';
    const status = element('p');status.setAttribute('role','status');
    const results = element('div');list.append(refresh,status,results);
    const entries = new Map();
    let updating=false, refreshPending=false, connected=false;

    function createCard(job,prior) {
      const card=element('article');card.className='tools-request';
      const area=places.find(p=>p.slug===job.town_slug);
      card.append(element('h3',job.requested_service||job.title),element('p',job.description),
        element('p',[area?.name||'Remote',job.urgency,'US$'+job.budget_usd,job.status].join(' · ')));

      if(prior)card.append(element('p','Your quotation · US$'+prior.amount+' · '+prior.status));
      else if(job.status==='open'){
        const form=element('form'),amount=field(form,'Quotation in US dollars',element('input'));
        Object.assign(amount,{type:'number',step:'.01',min:'.01',max:'9999999999'});
        const message=field(form,'What does your price include?',element('textarea'));message.minLength=5;message.maxLength=1500;
        submit(form,'Send quotation',async()=>{
          const result=await db.from('quotes').insert({job_id:job.id,professional_id:pro.id,amount:Number(amount.value),message:message.value.trim()});
          if(result.error)throw result.error;
          form.replaceWith(element('p','Quotation submitted · US$'+amount.value));return 'Sent';
        });card.append(form);
      }
      return card;
    }

    async function refreshJobs() {
      if (updating) {refreshPending=true;return;}
      updating=true;
      try {
        const [jobResult,offerResult] = await Promise.all([
          db.from('jobs').select('id,title,requested_service,description,status,work_mode,town_slug,budget_usd,urgency,assigned_professional_id').in('status',['open','assigned','completed']).neq('customer_id',pro.owner_id).order('created_at',{ascending:false}).limit(50),
          db.from('quotes').select('job_id,status,amount').eq('professional_id',pro.id)
        ]);
        if (jobResult.error || offerResult.error) throw jobResult.error || offerResult.error;
        const jobs=jobResult.data, offers=new Map(offerResult.data.map(q=>[q.job_id,q]));
        const ids=new Set(jobs.map(job=>job.id));
        for (const [id,entry] of entries) {
          if (!ids.has(id)) {entry.card.remove();entries.delete(id);}
        }
        jobs.forEach((job,index)=>{
          const prior=offers.get(job.id);
          const state=JSON.stringify([job,prior]);
          let entry=entries.get(job.id);
          if (entry?.state!==state) {
            const card=createCard(job,prior);
            if (entry) entry.card.replaceWith(card);
            entry={state,card};entries.set(job.id,entry);
          }
          if (results.children[index]!==entry.card) results.insertBefore(entry.card,results.children[index]||null);
        });
        const message=jobs.length
          ? jobs.length+' matching '+(jobs.length===1?'request':'requests')+' · '+(connected?'Live updates':'Auto-refresh on')
          : 'No matching requests yet. Choose the services and towns you cover, or add an eligible remote service.';
        if (status.textContent!==message) status.textContent=message;
      } catch {
        status.textContent='Requests could not be refreshed. Use Refresh requests to retry.';
      } finally {
        updating=false;
        if (refreshPending) {refreshPending=false;refreshJobs();}
      }
    }
    refresh.onclick=refreshJobs;
    const refreshVisible=()=>{if(!document.hidden)refreshJobs();};
    document.addEventListener('visibilitychange',refreshVisible);
    const poll=setInterval(refreshVisible,20000);
    const channel=db.channel('musha-pro-lead-notices').on('postgres_changes',{
      event:'INSERT',schema:'public',table:'notifications',filter:'recipient_id=eq.'+pro.owner_id
    },refreshJobs).subscribe(state=>{
      const wasConnected=connected;
      connected=state==='SUBSCRIBED';
      if (connected || wasConnected) refreshJobs();
    });
    function stopLiveUpdates(event){
      if(event.persisted)return;
      clearInterval(poll);
      document.removeEventListener('visibilitychange',refreshVisible);
      db.removeChannel(channel);
      window.removeEventListener('pagehide',stopLiveUpdates);
    }
    window.addEventListener('pagehide',stopLiveUpdates);
    await refreshJobs();
  }
  async function customer(root,db,jobs) {
    if(!jobs.length)return;
    const result=await db.from('quotes').select('id,job_id,amount,message,status,professionals(business_name)').in('job_id',jobs.map(j=>j.id)).order('created_at');
    if(result.error){root.append(element('p','Quotations could not be loaded. Refresh to retry.'));return;}
    for(const job of jobs){
      const offers=result.data.filter(q=>q.job_id===job.id);
      const row=root.querySelector('[data-job="'+job.id+'"]');
      if(!row)continue;
      const details=element('details'),summary=element('summary',offers.length+' quotation'+(offers.length===1?'':'s'));details.append(summary);
      if(!offers.length)details.append(element('p','Matching professionals can send a quotation here.'));
      for(const q of offers){
        const card=element('div');card.append(element('strong',(q.professionals?.business_name||'Professional')+' · US$'+q.amount),element('p',q.message));
        if(job.status==='open' && q.status==='submitted'){
          const form=element('form');submit(form,'Select this professional',async()=>{
            const {error}=await db.rpc('select_market_quote',{chosen:q.id});if(error)throw error;
            location.reload();return 'Professional selected.';
          });card.append(form);
        }else card.append(element('p',q.status));
        details.append(card);
      }
      if(job.status==='assigned'){
        const form=element('form');
        submit(form,'Mark work complete',async()=>{
          const {error}=await db.rpc('complete_market_job',{request_id:job.id});if(error)throw error;
          location.reload();return 'Job completed.';
        });details.append(form);
      }
      row.after(details);
    }
  }
  return {professional,customer};
})();
