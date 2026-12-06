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
  return searchableServices.find(service=>service.slug===value||normalizeService(service.name)===normalized)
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
function attachSearch(input,{onCustom,onSelect}={}) {
  const list=document.createElement('div');
  list.className='suggestions suggestions-above';
  list.id=input.id+'-suggestions';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label','Suggested services');
  input.parentElement.style.position='relative';
  input.before(list);
  input.setAttribute('autocomplete','off');
  input.setAttribute('role','combobox');
  input.setAttribute('aria-controls',list.id);
  input.setAttribute('aria-autocomplete','list');
  let active=-1;
  function close(){
    active=-1;list.replaceChildren();input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  }
  function choose(label,handler){
    const item=document.createElement('button');
    item.type='button';item.tabIndex=-1;item.id=list.id+'-'+list.children.length;item.textContent=label;
    item.setAttribute('role','option');item.setAttribute('aria-selected','false');
    item.addEventListener('pointerdown',event=>event.preventDefault());
    item.onclick=()=>{close();handler();};
    list.append(item);
  }
  function draw(){
    close();
    const query=input.value.trim();
    if(query.length<2)return;
    for(const service of matches(query)){
      choose(service.name+(service.name===service.category?'':' · '+service.category),()=>{
        input.value=service.name;input.focus();onSelect?.(service);
      });
    }
    if(onCustom&&query.length>=3&&!exactService(query))choose('Use “'+query+'” as a different service',()=>onCustom(query));
    input.setAttribute('aria-expanded',String(list.children.length>0));
  }
  input.addEventListener('input',draw);
  input.addEventListener('keydown',event=>{
    const items=Array.from(list.children);
    if(event.key==='Escape'){close();return;}
    if(event.key==='Tab'){close();return;}
    if((event.key==='ArrowDown'||event.key==='ArrowUp')&&items.length){
      event.preventDefault();
      active=event.key==='ArrowDown'?Math.min(active+1,items.length-1):active<=0?items.length-1:active-1;
      for(const [index,item] of items.entries()){
        item.classList.toggle('active',index===active);item.setAttribute('aria-selected',String(index===active));
      }
      input.setAttribute('aria-activedescendant',items[active].id);
      items[active].scrollIntoView({block:'nearest'});
    }
    if(event.key==='Enter'&&items[active]){event.preventDefault();items[active].click();}
  });
  input.addEventListener('focusout',event=>{if(!list.contains(event.relatedTarget))close();});
  close();
  return {draw};
}

function attachTownSearch(input,items,{labelOf=p=>p.name+', '+p.province,onSelect,valueOf=labelOf}={}){
 input.removeAttribute('list');input.autocomplete='off';
 const list=document.createElement('div');list.className='suggestions suggestions-above town-suggestions';list.id=(input.id||'town')+'-suggestions';list.setAttribute('role','listbox');list.setAttribute('aria-label','Suggested locations');input.before(list);
 input.setAttribute('role','combobox');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');
 function close(){list.replaceChildren();input.setAttribute('aria-expanded','false');}
 function draw(){close();const q=normalizeService(input.value);if(q.length<2)return;const hits=items.filter(p=>q.split(' ').every(w=>normalizeService([p.name,p.province,p.district].join(' ')).includes(w))).sort((a,b)=>Number(!normalizeService(a.name).startsWith(q))-Number(!normalizeService(b.name).startsWith(q))).slice(0,6);
 for(const p of hits){const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.textContent=labelOf(p);b.addEventListener('pointerdown',e=>e.preventDefault());b.onclick=()=>{input.value=valueOf(p);close();input.dispatchEvent(new Event('change',{bubbles:true}));onSelect?.(p);input.blur();};list.append(b);}if(!hits.length){const p=document.createElement('p');p.textContent='No matching locations. Try a nearby town.';list.append(p);}input.setAttribute('aria-expanded','true');}
 input.addEventListener('input',draw);input.addEventListener('focusout',e=>{if(!list.contains(e.relatedTarget))close();});input.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='ArrowDown'&&list.querySelector('button')){e.preventDefault();list.querySelector('button').focus();}});list.addEventListener('focusout',e=>{if(!list.contains(e.relatedTarget)&&e.relatedTarget!==input)close();});return {draw,close};
}
