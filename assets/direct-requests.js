/* Customer directory and business special-request workspace. */
window.MushaDirect = (() => {
  'use strict';
  const E=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  const A=(label,url)=>{const a=E('a','portal-link',label);a.href=url;return a;};
  async function call(db,name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;}
  function button(label,fn,cls='portal-outline'){const b=E('button',cls,label);b.type='button';b.onclick=fn;return b;}
  function message(root,text){root.append(E('p',null,text));}
  const serviceIcons=["M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4z","M3 21V9l9-6 9 6v12M8 21v-7h8v7M2 21h20","M3 12l9-8 9 8M5 11v10h14V11M9 21v-6h6v6","M13 2L4 14h7l-1 8 10-12h-7z","M3 9h18l-2 10H5zM8 9l-1 10M16 9l1 10M3 14h18M12 2v4","M8 3h8v4H8zM7 7h10l2 14H5zM9 11h6M12 14v4","M12 22V10M12 15C3 15 3 7 3 7c7 0 9 4 9 8M12 12c0-6 4-9 9-9 0 6-4 9-9 9","M2 12L12 3l10 9M5 12v9h14v-9M12 12v5","M3 4h14v7H3zM17 7h4v6h-9v3M10 16h4v6h-4z","M3 6h18v12H3zM3 12h18M8 6v12M16 6v12","M5 3h14v18H5zM5 7h14M9 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0","M12 3l8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6zM9 12l2 2 4-4","M3 4h18v13H3zM8 21h8M12 17v4","M3 5h18v14H3zM3 9h18M9 12l-3 2 3 2M15 12l3 2-3 2","M12 3a9 9 0 1 0 0 18h1c2 0 3-2 1-3s-1-3 1-3h3a3 3 0 0 0 3-3 9 9 0 0 0-9-9zM7 10h.1M10 6h.1M15 6h.1M18 10h.1","M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0","M4 5v7c0 3 4 3 4 0V5M6 5v16M16 5c-3 2-4 5-4 8h5v8M17 5v8","M2 6h13v12H2zM15 10h4l3 4v4h-7M5 18a2 2 0 1 0 4 0M16 18a2 2 0 1 0 4 0","M3 13l2-6h14l2 6v6H3zM3 13h18M6 16h2M16 16h2","M2 6l10-4 10 4-10 4zM6 8v8c3 4 9 4 12 0V8M22 6v9"];
  function avatar(p){
    const a=E('span','direct-avatar');a.setAttribute('aria-hidden','true');
    if(p.kind==='business'&&p.logo_url){
      const img=E('img');img.src=p.logo_url;img.alt='';img.loading='lazy';img.onerror=()=>{const card=a.closest('.direct-card,.direct-profile');if(card)card.hidden=true;};a.append(img);return a;
    }
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
    const path=document.createElementNS(ns,'path');path.setAttribute('d',serviceIcons[(p.icon_slot||1)-1]||serviceIcons[0]);svg.append(path);a.append(svg);
    a.dataset.slot=String(p.icon_slot||1);return a;
  }
  const dir='/dashboard/customer/companies/';
  async function directory(root,db,user){
    const params=new URLSearchParams(location.search),id=params.get('company'),kind=params.get('kind'),jobId=params.get('job');
    const suffix=jobId?'?'+new URLSearchParams({job:jobId}):'';
    const records=await call(db,'company_directory_v1');
    const logos=records.filter(p=>p.kind==='business'&&p.logo_path);
    const urls=new Map();
    for(let i=0;i<logos.length;i+=100){
      const {data,error}=await db.storage.from('business-logos').createSignedUrls(logos.slice(i,i+100).map(p=>p.logo_path),3600);
      if(!error)for(const item of data||[])if(item.signedUrl)urls.set(item.path,item.signedUrl);
    }
    const companies=records.filter(p=>p.kind==='managed'||urls.has(p.logo_path)).map(p=>({...p,logo_url:urls.get(p.logo_path)}));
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
    const grid=E('div','direct-grid direct-directory-list');panel.append(input,grid);root.append(panel);
    function draw(){const q=input.value.trim().toLowerCase();grid.replaceChildren();const matched=companies.filter(p=>[p.name,p.description,...(p.services||[])].join(' ').toLowerCase().includes(q));
      for(const p of matched){const a=A('',dir+'?'+new URLSearchParams({company:p.id,kind:p.kind,...(jobId?{job:jobId}:{})}));a.className='direct-card';const info=E('div');info.append(E('strong',null,p.name),E('small','direct-description',p.kind==='managed'?p.description.split('. Managed referral desk;')[0]:(p.services||[]).join(' · ')||p.description),E('small',null,p.kind==='managed'?'Managed referral desk':'Approved business'));a.append(avatar(p),info,E('span',null,'›'));grid.append(a);}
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
