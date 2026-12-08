// Search names, trade families, local terminology and common spelling variations.
const normalizeService = text => String(text||'').toLowerCase().normalize('NFKD')
  .replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const serviceWords = text => normalizeService(text).split(' ').filter(word=>
  word && !['i','we','need','want','an','a','to','for','the','my','our','with','and','of','in','someone','please'].includes(word)
);
const searchableServices = [...services,...window.serviceFamilies.filter(item=>item.slug!=='other-service')];
const vocabulary = searchableServices.map(service=>{
  const aliases=[...(window.serviceTerms[service.slug]||[]),...(service.aliases||[])];
  if(service.aliases && !['group-contractor','group-renovation'].includes(service.slug))aliases.push(service.category);
  const names=[service.name,service.slug,...aliases].map(normalizeService);
  return {service,names,words:new Set(names.flatMap(serviceWords)),category:serviceWords(service.category)};
});
function exactService(value){
  const normalized=normalizeService(value);
  if(!normalized)return null;
  return searchableServices.find(service=>service.slug===value||normalizeService(service.name)===normalized||normalizeService(customerServiceLabel(service))===normalized)
    ||vocabulary.find(entry=>entry.names.includes(normalized))?.service||null;
}
function oneEdit(left,right) {
  if(Math.abs(left.length-right.length)>1)return false;
  let a=0,b=0,edits=0;
  while(a<left.length&&b<right.length){
    if(left[a]===right[b]){a++;b++;continue;}
    if(edits++)return false;
    if(left.length>=right.length)a++;
    if(right.length>=left.length)b++;
  }
  return edits+left.length-a+right.length-b<=1;
}
function matches(query) {
  const phrase=normalizeService(query).slice(0,160),words=serviceWords(phrase);
  const exact=exactService(phrase);
  if(!words.length)return [];
  return vocabulary.map(entry=>{
    if(entry.service.slug===exact?.slug)return [entry.service,1000];
    const phraseScore=entry.names.some(name=>name.length>3&&(' '+phrase+' ').includes(' '+name+' '))?20:0;
    const score=words.reduce((sum,word)=>{
      if(entry.words.has(word))return sum+9;
      if(word.length>=3&&Array.from(entry.words).some(candidate=>candidate.startsWith(word)||word===candidate+'s'))return sum+5;
      if(word.length>=4&&Array.from(entry.words).some(candidate=>oneEdit(candidate,word)))return sum+4;
      return sum+(entry.category.includes(word)?2:0);
    },0);
    return [entry.service,phraseScore+score];
  }).filter(([,score])=>score>0).sort((left,right)=>right[1]-left[1]).slice(0,8).map(([service])=>service);
}
// Keep storage and database titles stable while using natural names in customer search.
const customerServiceNames = {
  'group-plumbing-and-drainage':'Plumber',
  'group-construction-and-renovations':'Builder',
  'group-electrical-and-solar':'Electrician',
  'group-cleaning-and-pest-control':'Cleaner',
  'group-cleaning':'Cleaner',
  'group-contractor':'Contractor',
  'group-renovation':'Renovation contractor'
};
function customerServiceLabel(service) {
  return customerServiceNames[service.slug] || service.name;
}

function attachOptions(input,label,options) {
  const field=document.createElement('div');
  field.className='suggestion-field';
  input.before(field);
  field.append(input);
  const list=document.createElement('div');
  list.className='suggestions service-options';
  list.id=input.id+'-suggestions';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label',label);
  field.append(list);
  input.autocomplete='off';
  input.setAttribute('role','combobox');
  input.setAttribute('aria-controls',list.id);
  input.setAttribute('aria-autocomplete','list');
  let active=-1, pending=null;
  function close(){
    pending=null;
    active=-1;
    list.replaceChildren();
    list.hidden=true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  function draw(){
    close();
    const choices=options(input.value.trim());
    for(const {label,category,select} of choices){
      const item=document.createElement('div');
      item.id=list.id+'-'+list.children.length;
      item.setAttribute('role','option');
      item.setAttribute('aria-selected','false');
      const name=document.createElement('strong');
      name.textContent=label;
      item.append(name);
      if(category){
        const details=document.createElement('small');
        details.textContent=category;
        item.append(details);
      }
      const commit=()=>{if(!list.contains(item))return;close();select();};
      item.addEventListener('pointerdown',event=>{
        if(event.button!==0||event.isPrimary===false)return;
        pending={item,id:event.pointerId,x:event.clientX,y:event.clientY};
        // Keep focus during mouse/pen selection; allow touch scrolling.
        if(event.pointerType!=='touch')event.preventDefault();
      });
      item.addEventListener('pointerup',event=>{
        const press=pending;
        if(!press||press.item!==item||press.id!==event.pointerId)return;
        pending=null;
        if(Math.hypot(event.clientX-press.x,event.clientY-press.y)<=12){
          event.preventDefault();commit();
        }
      });
      item.addEventListener('pointercancel',()=>{if(pending?.item===item)pending=null;});
      item.onclick=()=>commit();
      list.append(item);
    }
    list.hidden=!list.children.length;
    input.setAttribute('aria-expanded',String(!list.hidden));
  }
  input.addEventListener('input',draw);
  input.addEventListener('focusout',event=>{
    // Mobile browsers can blur the input before the option's tap completes.
    if(pending||field.contains(event.relatedTarget))return;
    close();
  });
  // A canceled touch-scroll can leave the input blurred. Close on the next
  // outside interaction, and detach the listener after this widget is removed.
  const outside=event=>{
    if(!field.isConnected){document.removeEventListener('pointerdown',outside,true);return;}
    if(!field.contains(event.target))close();
  };
  document.addEventListener('pointerdown',outside,true);
  input.addEventListener('keydown',event=>{
    if(event.key==='Escape'||event.key==='Tab'){close();return;}
    const items=Array.from(list.children);
    if((event.key==='ArrowDown'||event.key==='ArrowUp')&&items.length){
      event.preventDefault();
      active=event.key==='ArrowDown'?Math.min(active+1,items.length-1):active<=0?items.length-1:active-1;
      for(const [index,item] of items.entries())item.setAttribute('aria-selected',String(index===active));
      input.setAttribute('aria-activedescendant',items[active].id);
      items[active].scrollIntoView({block:'nearest'});
    }
    if(event.key==='Enter'&&items[active]){event.preventDefault();items[active].click();}
  });
  close();
  return {draw,close};
}

function attachSearch(input,{onCustom,onSelect}={}) {
  return attachOptions(input,'Suggested services',query=>{
    if(query.length<2)return [];
    const choices=matches(query).map(service=>({
      label:customerServiceLabel(service),
      category:service.category===customerServiceLabel(service)?null:service.category,
      select:()=>{
        input.value=customerServiceLabel(service);
        input.dataset.serviceSlug=service.slug;
        onSelect?.(service);
      }
    }));
    if(onCustom&&query.length>=3&&!exactService(query))choices.push({
      label:'Use “'+query+'”',category:'Describe another service',select:()=>onCustom(query)
    });
    return choices;
  });
}

function attachTownSearch(input,items,settings={}){
  const {labelOf=p=>p.name+', '+p.province,onSelect}=settings;
  const valueOf=Object.prototype.hasOwnProperty.call(settings,'valueOf')&&typeof settings.valueOf==='function'?settings.valueOf:labelOf;
  input.removeAttribute('list');
  return attachOptions(input,'Suggested locations',query=>{
    const text=normalizeService(query);
    if(text.length<2)return [];
    return items.filter(place=>text.split(' ').every(word=>normalizeService(
      [place.name,place.province,place.district].join(' ')).includes(word)))
      .sort((a,b)=>Number(!normalizeService(a.name).startsWith(text))-Number(!normalizeService(b.name).startsWith(text)))
      .slice(0,6).map(place=>({label:labelOf(place),select:()=>{
        input.value=valueOf(place);
        input.dispatchEvent(new Event('change',{bubbles:true}));
        onSelect?.(place);
      }}));
  });
}
