(()=>{'use strict';
const field=document.getElementById('serviceSearch'),addButton=document.getElementById('serviceAdd'),suggestions=document.getElementById('serviceSuggestions'),chips=document.getElementById('serviceChips'),count=document.getElementById('serviceCount'),value=document.getElementById('servicesValue'),category=document.getElementById('categoryValue');
if(!field)return;
const catalog={
'Construction and renovations':['General contracting','House construction','Home renovations','Bricklaying','Plastering','Painting','Tiling','Roofing','Carpentry','Kitchen renovation','Bathroom renovation','Building plans','Civil engineering','Quantity surveying','Architectural design','Project management','Waterproofing'],
'Plumbing and drainage':['Plumbing','Blocked drain cleaning','Drain jetting','Leak detection','Geyser installation','Pipe repairs','Sewer repairs','CCTV drain inspection','Bathroom plumbing'],
'Electrical and solar':['Electrical installation','Electrical repairs','Solar installation','Solar geysers','Inverter installation','Electrical inspections','Generator installation','House wiring'],
'Home maintenance and repairs':['Handyman services','Appliance repairs','Furniture assembly','Air conditioning repairs','House painting','Welding','Paving','Glazing'],
'Cleaning and pest control':['House cleaning','Office cleaning','Deep cleaning','Domestic worker','Maid services','Laundry services','Pest control','Carpet cleaning','Window cleaning'],
'Gardening and landscaping':['Gardening','Landscaping','Lawn mowing','Tree cutting','Irrigation installation','Garden maintenance'],
'Security and surveillance':['CCTV installation','Alarm systems','Security guarding','Access control','Electric fencing'],
'Tutoring and education':['Mathematics tutoring','English tutoring','Computer lessons','Exam preparation','Private tutoring','Language lessons'],
'IT and software development':['Web development','Website design','Mobile app development','Frontend development','Backend development','Software engineering','WordPress development','IT support','Network installation','Cybersecurity','Database administration','Computer repairs','UI/UX design','E-commerce website development'],
'Business and accounting':['Bookkeeping','Accounting','Tax consulting','Business registration','Business consulting','Virtual assistance'],
'Marketing and design':['Graphic design','Logo design','Digital marketing','Social media management','SEO services','Content writing','Branding','Advertising'],
'Events and weddings':['Event planning','Wedding planning','Catering','Event decoration','DJ services','Sound hire'],
'Photography and videography':['Photography','Wedding photography','Videography','Video editing','Product photography'],
'Health and wellness':['Personal wellness coaching','Nutrition consulting','Counseling','Physiotherapy'],
'Sports and fitness':['Personal training','Fitness coaching','Sports coaching','Yoga instruction'],
'Beauty and personal care':['Hairdressing','Barber services','Makeup artistry','Nail services','Beauty therapy'],
'Transport and logistics':['Delivery services','Courier services','Moving services','Furniture transport','Freight transport'],
'Automotive services':['Car repairs','Auto electrical','Car wash','Vehicle diagnostics','Panel beating','Mobile mechanic'],
'Legal and property services':['Legal consulting','Property management','Real estate services','Conveyancing','Property valuation'],
'Agriculture and farming':['Farming services','Agricultural consulting','Livestock services','Crop spraying'],
'Pet services':['Pet grooming','Pet sitting','Dog walking','Pet training']
};
const all=Object.entries(catalog).flatMap(([group,names])=>names.map(name=>({name,group})));
const normalize=s=>s.trim().replace(/\s+/g,' ').slice(0,80);
let selected=[];try{const saved=JSON.parse(localStorage.getItem('mushapros_pro_draft')||'{}');if(saved.services){const v=JSON.parse(saved.services);if(Array.isArray(v))selected=v.filter(x=>typeof x==='string').map(normalize).filter(Boolean).slice(0,30)}else if(saved.category)selected=[saved.category]}catch{}
const groupFor=s=>all.find(x=>x.name.toLowerCase()===s.toLowerCase())?.group||'Other services';
function render(){chips.replaceChildren();selected.forEach((name,i)=>{const pill=document.createElement('span');pill.className='service-chip';pill.append(document.createTextNode(name));const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+name);remove.onclick=()=>{selected.splice(i,1);render()};pill.append(remove);chips.append(pill)});value.value=JSON.stringify(selected);category.value=selected.length?groupFor(selected[0]):'';count.textContent=selected.length+' service'+(selected.length===1?'':'s')+' selected (maximum 30)';try{const draft=JSON.parse(localStorage.getItem('mushapros_pro_draft')||'{}');draft.services=value.value;draft.category=category.value;localStorage.setItem('mushapros_pro_draft',JSON.stringify(draft))}catch{}}
function add(name){name=normalize(name);if(!name)return;if(selected.length>=30){count.textContent='Maximum 30 services. Remove one before adding more.';return}if(selected.some(x=>x.toLowerCase()===name.toLowerCase())){field.value='';suggestions.hidden=true;return}selected.push(name);field.value='';suggestions.hidden=true;render();field.focus()}
function search(){const q=normalize(field.value).toLowerCase();suggestions.replaceChildren();if(!q){suggestions.hidden=true;return}const matches=all.filter(x=>x.name.toLowerCase().includes(q)&&!selected.some(s=>s.toLowerCase()===x.name.toLowerCase())).slice(0,8);matches.forEach(x=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.textContent=x.name+' · '+x.group;b.onclick=()=>add(x.name);suggestions.append(b)});suggestions.hidden=!matches.length}
field.addEventListener('input',search);field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();add(field.value)}if(e.key==='Escape')suggestions.hidden=true});addButton.onclick=()=>add(field.value);document.addEventListener('click',e=>{if(!e.target.closest('#servicesStep'))suggestions.hidden=true});render();
})();