/* Customer directory and business special-request workspace. */
window.MushaDirect = (() => {
  'use strict';
  const E=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  const A=(label,url)=>{const a=E('a','portal-link',label);a.href=url;return a;};
  async function call(db,name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;}
  function button(label,fn,cls='portal-outline'){const b=E('button',cls,label);b.type='button';b.onclick=fn;return b;}
  function message(root,text){root.append(E('p',null,text));}
  function avatar(p){const a=E('span','direct-avatar',p.name.replace(/^MushaPros • /,'').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase());a.setAttribute('aria-hidden','true');return a;}
  const dir='/dashboard/customer/companies/';
  async function directory(root,db,user){
    const params=new URLSearchParams(location.search),id=params.get('company'),kind=params.get('kind'),jobId=params.get('job');
    const suffix=jobId?'?'+new URLSearchParams({job:jobId}):'';
    const companies=await call(db,'company_directory_v1');
    if(id){
      const p=companies.find(x=>x.id===id&&x.kind===kind);
      root.append(A('← Back to companies',dir+suffix));
      if(!p){message(root,'This profile is no longer available.');return;}
      const card=E('section','portal-panel direct-profile');card.append(avatar(p),E('h2',null,p.name),E('p',null,p.description),E('p',null,(p.services||[]).join(' · ')));
      const {data:jobs,error}=await db.from('jobs').select('id,title,requested_service').eq('customer_id',user.id).eq('status','open').order('created_at',{ascending:false}).limit(50);
      if(error)throw error;
      if(!jobs.length){card.append(A('Start a service request','/request/'));message(card,'Create a request first so we can send the job details.');}
      else{
        const select=E('select');select.setAttribute('aria-label','Choose an open request');
        for(const j of jobs){const o=E('option',null,j.requested_service||j.title);o.value=j.id;select.append(o);}
        if(jobs.some(j=>j.id===jobId))select.value=jobId;
        const note=E('textarea');note.maxLength=1000;note.placeholder='Optional message about your request';note.setAttribute('aria-label','Optional message');
        const shareLabel=E('label');const share=E('input');share.type='checkbox';shareLabel.append(share,document.createTextNode(' Share my phone and WhatsApp details with this provider so they can contact me.'));
        const status=E('p');status.setAttribute('role','status');
        const send=button('Submit special request',async()=>{send.disabled=true;try{await call(db,'send_direct_request_v1',{request_id:select.value,target:p.id,kind:p.kind,note:note.value.trim(),share:share.checked});status.textContent='Special request sent. Track it under My special requests.';}catch{status.textContent='Unable to send. Check that your request is still open.';}finally{send.disabled=false;}},'portal-primary');
        card.append(E('label',null,'Choose your service request'),select,note,shareLabel,send,status);
      }
      root.append(card);return;
    }
    const panel=E('section','portal-panel');panel.append(E('h2',null,'Find a company or service desk'));
    const input=E('input');input.type='search';input.placeholder='Search companies or services';input.setAttribute('aria-label','Search companies or services');
    const grid=E('div','direct-grid');panel.append(input,grid);root.append(panel);
    function draw(){const q=input.value.trim().toLowerCase();grid.replaceChildren();const matched=companies.filter(p=>[p.name,p.description,...(p.services||[])].join(' ').toLowerCase().includes(q));
      for(const p of matched){const a=A('',dir+'?'+new URLSearchParams({company:p.id,kind:p.kind,...(jobId?{job:jobId}:{})}));a.className='direct-card';const info=E('div');info.append(E('strong',null,p.name),E('small',null,(p.services||[]).join(' · ')||p.description),E('small',null,p.kind==='managed'?'Managed referral desk':'Approved business'));a.append(avatar(p),info,E('span',null,'›'));grid.append(a);}
      if(!matched.length)message(grid,'No matching profiles. Try a different service.');
    }input.oninput=draw;draw();
    await inbox(root,db,'customer');
  }
  async function inbox(root,db,role){
    const panel=E('section','portal-panel direct-inbox');panel.append(E('h2',null,role==='customer'?'My special requests':'Special requests'));
    root.append(panel);
    const list=E('div','direct-grid');panel.append(list);
    const refresh=async()=>{list.replaceChildren(E('p',null,'Loading…'));try{const rows=await call(db,'direct_request_inbox_v1',{workspace:role});list.replaceChildren();if(!rows.length)message(list,'No special requests yet.');
      for(const s of rows){const item=E('article','direct-card');const info=E('div');info.append(E('strong',null,s.title),E('small',null,s.target_name),E('small',null,[s.urgency,s.budget_usd!=null?'US$'+s.budget_usd:'',s.status,s.job_status==='open'?'Open request':'Request closed'].filter(Boolean).join(' · ')));if(s.message)info.append(E('p',null,s.message));item.append(info);
        if(role==='pro')contactLinks(item,{phone:s.customer_phone,whatsapp:s.customer_whatsapp});
        if(role==='pro'&&s.status==='new'){for(const [label,new_status] of [['Mark reviewed','reviewed'],['Decline','declined']]){const b=button(label,async()=>{b.disabled=true;try{await call(db,'review_direct_request_v1',{request_id:s.id,new_status});await refresh();}catch{b.disabled=false;message(item,'Could not save. Try again.');}});item.append(b);}}
        list.append(item);
      }
    }catch{list.replaceChildren(E('p',null,'Special requests could not be loaded.'));}};
    panel.append(button('Refresh',refresh));await refresh();
  }
  async function contactSettings(root,db,pro){
    const p=E('section','portal-panel');p.append(E('h2',null,'Business contact sharing'),E('p',null,'Optional: these business numbers are shown only to customers whose requests this business has claimed. Leave blank to hide them.'));
    root.append(p);const saved=await call(db,'own_business_contact_v1',{business:pro.id});
    const form=E('form');const inputs=[];
    for(const [label,key] of [['Call number','phone'],['WhatsApp number','whatsapp']]){const l=E('label',null,label);const i=E('input');i.type='tel';i.placeholder='+263…';i.value=saved[key]||'';i.setAttribute('aria-label',label);l.append(i);form.append(l);inputs.push(i);}
    const b=E('button','portal-primary','Save contact preferences');b.type='submit';const status=E('p');status.setAttribute('role','status');form.append(b,status);p.append(form);
    form.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await call(db,'save_business_contact_v1',{business:pro.id,call_number:inputs[0].value.trim(),wa_number:inputs[1].value.trim()});status.textContent='Saved.';}catch{status.textContent='Use international numbers beginning with +, or leave blank.';}finally{b.disabled=false;}};
  }
  async function contacts(db,job){return call(db,'business_contact_v1',{request_id:job});}
  function contactLinks(root,contact){if(!contact)return;for(const [key,label,prefix] of [['phone','Call','tel:'],['whatsapp','WhatsApp','https://wa.me/']]){const n=contact[key];if(!/^\+[1-9][0-9]{6,14}$/.test(n||''))continue;const a=A(label,prefix+(key==='whatsapp'?n.slice(1):n));a.className='portal-outline';if(key==='whatsapp'){a.target='_blank';a.rel='noopener noreferrer';}root.append(a);}}
  return {directory,inbox,contactSettings,contacts,contactLinks};
})();
