
async function run(source){
class Params{constructor(v){this.v=typeof v==='string'?{}:v||{}}get(k){return this.v[k]||null}toString(){return Object.entries(this.v).map(([k,v])=>k+'='+v).join('&')}}
class N{constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.className='';this.classList={add:(...v)=>this.className+=' '+v.join(' ')};this.attributes={};this.textContent='';}append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n);}}insertBefore(n,b){n.parentNode=this;const i=this.children.indexOf(b);this.children.splice(i<0?this.children.length:i,0,n);}replaceChildren(...n){this.children=[];this.append(...n);}setAttribute(k,v){this.attributes[k]=v;}addEventListener(){}removeEventListener(){}focus(){}}
const doc={createElement:t=>new N(t),addEventListener(){},removeEventListener(){},hidden:false};
const win={places:[{slug:'harare',name:'Harare',province:'Harare'}],addEventListener(){},removeEventListener(){}};
const loc={search:'',hash:'',assign(){throw Error('Unexpected navigation')}};
const calls=[];
const rows=Array.from({length:31},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),title:'Plumbing '+i,status:'open',created_at:new Date().toISOString(),urgency:'Today',budget_usd:1500,claimed_count:2,town_slug:'harare',work_mode:'local'}));
const db={rpc:async(name,args)=>{calls.push({name,args});if(name!=='market_queue_page_v1')throw Error('List fetched private details');return {data:args.before_id?rows.slice(30):rows};},channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){}};
new Function('window','document','location','navigator','MushaPortal','setInterval','clearInterval','URLSearchParams',source)(win,doc,loc,{onLine:true},{serviceTitle:j=>j.title},()=>0,()=>{},Params);
const root=new N('root');
await win.MushaMarket.businessFeed(root,db,{id:'pro',status:'approved',owner_id:'owner'},'leads');
const find=(n,p)=>p(n)?n:n.children.map(x=>find(x,p)).find(Boolean);
const assert=(v,m)=>{if(!v)throw Error(m)};
const nav=find(root,n=>n.tag==='nav');
assert(nav&&nav.children.length===30,'Expected 30 compact rows');
assert(nav.children.every(n=>n.tag==='a'&&n.href.includes('?job=')),'Expected dedicated links');
assert(!find(root,n=>n.className.includes('lead-detail-page')),'No split detail in queue');
assert(!find(root,n=>n.tag==='iframe'||n.tag==='canvas'),'No maps in queue');
assert(calls.length===1,'One queue RPC');
assert(find(nav,n=>n.textContent==='Urgent'),'Urgency sticker');
assert(find(nav,n=>n.textContent==='High value'),'Value sticker');
assert(find(nav,n=>n.textContent==='2/5'),'Five slot indicator');
const more=find(root,n=>n.textContent==='Next page');assert(more&&!more.hidden,'Next page visible');more.onclick();for(let i=0;i<10;i++)await Promise.resolve();
assert(calls.length===2&&calls[1].args.before_id===rows[29].id,'Cursor sent');
assert(nav.children.length===1,'Second page one row');
return '11 compact professional queue assertions passed';
}
const fs=require('node:fs');const path=require('node:path');run(fs.readFileSync(path.join(__dirname,'../assets/marketplace.js'),'utf8')).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
