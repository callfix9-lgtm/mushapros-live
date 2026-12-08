/* MushaPros local Zimbabwe road map. OSM-derived static data, no external map requests. */
(function(){
'use strict';
const script=document.currentScript;
const base=new URL(window.MUSHA_ZW_MAP_BASE||'maps/zimbabwe/',script?.src||new URL('/assets/zw-local-map.js',location.origin)).href.replace(/\/?$/,'/');
const cache=new Map();
function get(file){
  if(cache.has(file)){const p=cache.get(file);cache.delete(file);cache.set(file,p);return p;}
  const p=fetch(base+file,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Map data unavailable');return r.json();}).catch(e=>{cache.delete(file);throw e;});
  cache.set(file,p);if(cache.size>90)cache.delete(cache.keys().next().value);return p;
}
const E=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
const valid=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-23&&lat<=-15&&lon>=24&&lon<=34;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function mount(root,options){
  if(!valid(options.lat,options.lon)){root.replaceChildren(E('p',null,'Map location unavailable.'));return;}
  let lat=options.lat,lon=options.lon,span=clamp(options.span||.1,.003,3);
  const anchor=[lat,lon],W=800,H=420;
  let candidate=options.marker?[lat,lon]:null;
  let revision=0,manifest,settlements=[],majors=[],cells=new Set(),drag=null,drawTimer;
  const wrap=E('div','zw-map');const canvas=E('canvas','zw-map-canvas');
  canvas.width=W;canvas.height=H;canvas.tabIndex=0;canvas.setAttribute('aria-label','Zimbabwe road map. Arrow keys pan, plus and minus zoom.');canvas.setAttribute('role','application');
  const controls=E('div','zw-map-controls');const status=E('p','zw-map-status');status.setAttribute('role','status');
  const caption=E('div','zw-map-caption');const copyright=E('a',null,'© OpenStreetMap contributors · ODbL 1.0');copyright.href='https://www.openstreetmap.org/copyright';copyright.target='_blank';copyright.rel='noopener noreferrer';
  caption.append(E('span',null,'Zimbabwe road map'),copyright);
  const button=(label,fn)=>{const b=E('button','secondary',label);b.type='button';b.onclick=fn;controls.append(b);return b;};
  function zoom(factor){span=clamp(span*factor,.003,3);schedule();}
  button('+',()=>zoom(.6)).setAttribute('aria-label','Zoom in');
  button('−',()=>zoom(1.65)).setAttribute('aria-label','Zoom out');
  button('Recenter',()=>{[lat,lon]=anchor;schedule();});
  if(options.onPick){
    button('Select map center',()=>{candidate=[lat,lon];canvas.dispatchEvent(new Event('pinchange'));schedule();});
    const confirm=button('Confirm map pin',()=>{if(candidate&&valid(...candidate))options.onPick(candidate[0],candidate[1]);});
    confirm.disabled=!candidate;
    const refreshConfirm=()=>{confirm.disabled=!candidate;};
    canvas.addEventListener('pinchange',refreshConfirm);
  }
  wrap.append(canvas,controls,status,caption);root.replaceChildren(wrap);
  const ctx=canvas.getContext('2d');
  if(!ctx){status.textContent='Map display is unsupported on this browser.';return;}
  function scale(){const cos=Math.max(.3,Math.cos(lat*Math.PI/180));return {dy:span,dx:span*W/H/cos};}
  function project(x,y){const {dx,dy}=scale();return [(x-lon)/dx*W/2+W/2,(lat-y)/dy*H/2+H/2];}
  function coord(x,y){const {dx,dy}=scale();return [lat-(y-H/2)*dy*2/H,lon+(x-W/2)*dx*2/W];}
  function visible(x,y){return x>=0&&x<=W&&y>=0&&y<=H;}
  function draw(rows){
    ctx.fillStyle='#eef2ed';ctx.fillRect(0,0,W,H);
    ctx.lineCap='round';ctx.lineJoin='round';
    const order=[6,5,4,3,2,1,0];
    const colors=['#cf983f','#dfa84e','#e9bc72','#fffdf6','#fff','#fafafa','#c8cfc7'];
    const widths=[3.5,3,2.4,1.7,1.2,.9,.7];
    for(const rank of order){
      ctx.beginPath();
      for(const row of rows){
        if(row[0]!==rank||!Array.isArray(row[2]))continue;
        let first=true;for(const p of row[2]){const [x,y]=project(p[0],p[1]);if(first){ctx.moveTo(x,y);first=false;}else ctx.lineTo(x,y);}
      }
      ctx.strokeStyle=colors[rank];ctx.lineWidth=widths[rank]*(span<.025?1.65:1);ctx.stroke();
    }
    const occupied=new Set();
    function label(text,x,y,fill,font){
      if(!text||!visible(x,y))return;const key=Math.floor(x/95)+':'+Math.floor(y/27);if(occupied.has(key))return;occupied.add(key);
      ctx.font=font;ctx.textAlign='center';ctx.strokeStyle='#f5f8f4';ctx.lineWidth=3;ctx.strokeText(text.slice(0,50),x,y);ctx.fillStyle=fill;ctx.fillText(text.slice(0,50),x,y);
    }
    for(const p of settlements){const [x,y]=project(p[2],p[1]);label(p[0],x,y,'#46594f',span>.4?'bold 11px system-ui':'bold 13px system-ui');}
    if(span<.035){for(const row of rows){if(!row[1]||row[2].length<2)continue;const p=row[2][Math.floor(row[2].length/2)];const [x,y]=project(p[0],p[1]);label(row[1],x,y,'#64716b','10px system-ui');}}
    if(options.radiusKm){
      const [x,y]=project(anchor[1],anchor[0]),{dy}=scale(),rad=options.radiusKm/111.32/dy*H/2;
      ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fillStyle='rgba(22,117,104,.16)';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#167568';ctx.setLineDash([7,4]);ctx.stroke();ctx.setLineDash([]);
    }
    if(candidate){const [x,y]=project(candidate[1],candidate[0]);ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fillStyle='#12685d';ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle='#fff';ctx.stroke();}
    ctx.fillStyle='#314b41';ctx.font='12px system-ui';ctx.textAlign='left';
    const km=span*2*111.32*100/H;ctx.fillRect(14,H-21,100,3);ctx.fillText(km.toFixed(km<2?1:0)+' km',14,H-28);
  }
  async function render(){
    const ticket=++revision;status.textContent='Loading local roads…';
    try{
      if(!manifest){[manifest,settlements,majors]=await Promise.all([get('manifest.json'),get('places.json'),get('major.json')]);cells=new Set(manifest.cells);}
      const {dx,dy}=scale();let rows=majors;
      if(span<=.28){
        const ids=[];
        for(let x=Math.floor((lon-dx)*10);x<=Math.floor((lon+dx)*10);x++)for(let y=Math.floor((lat-dy)*10);y<=Math.floor((lat+dy)*10);y++){const id=x+'_'+y;if(cells.has(id))ids.push(id);}
        const detailed=await Promise.all(ids.map(id=>get(id+'.json')));rows=detailed.flat();
      }
      if(ticket!==revision||!wrap.isConnected)return;draw(rows);
      status.textContent=options.radiusKm?'Approximate area only — not the customer’s exact address.':options.onPick?'Pan or zoom, tap a location, then confirm the pin.':'Road map from the installed OpenStreetMap dataset.';
    }catch{if(ticket===revision)status.textContent='Local map files unavailable. Address entry is still available.';}
  }
  function schedule(){clearTimeout(drawTimer);drawTimer=setTimeout(render,100);}
  const pos=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];};
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={p:pos(e),lat,lon,scale:scale()};canvas.setPointerCapture?.(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const p=pos(e),x=p[0]-drag.p[0],y=p[1]-drag.p[1];if(Math.hypot(x,y)<5&&!drag.moved)return;drag.moved=true;lat=clamp(drag.lat+y*drag.scale.dy*2/H,-23,-15);lon=clamp(drag.lon-x*drag.scale.dx*2/W,24,34);schedule();});
  canvas.addEventListener('pointerup',e=>{if(!drag)return;if(!drag.moved&&options.onPick){const p=coord(...pos(e));if(valid(...p)){candidate=p;canvas.dispatchEvent(new Event('pinchange'));schedule();}}drag=null;});
  canvas.addEventListener('pointercancel',()=>{drag=null;});
  canvas.addEventListener('keydown',e=>{const {dx,dy}=scale();let handled=true;switch(e.key){case '+':case '=':zoom(.6);break;case '-':zoom(1.65);break;case 'ArrowUp':lat=clamp(lat+dy/3,-23,-15);break;case 'ArrowDown':lat=clamp(lat-dy/3,-23,-15);break;case 'ArrowLeft':lon=clamp(lon-dx/3,24,34);break;case 'ArrowRight':lon=clamp(lon+dx/3,24,34);break;default:handled=false;}if(handled){e.preventDefault();schedule();}});
  render();
}
async function resolveArea(area,db,places=[]){
  if(!area)return null;
  if(valid(area.latitude,area.longitude))return {lat:area.latitude,lon:area.longitude,label:area.name};
  const parent=places.find(p=>p.name===area.district&&p.province===area.province&&valid(p.latitude,p.longitude));
  if(db){
    try{
      const {data,error}=await db.rpc('zw_search_locations',{search_term:area.name,near_lat:parent?.latitude??null,near_lon:parent?.longitude??null});
      const matches=(data||[]).filter(p=>p.kind==='settlement'&&p.name.toLowerCase()===area.name.toLowerCase()&&valid(p.latitude,p.longitude));
      const match=parent?matches.find(p=>Math.hypot((p.latitude-parent.latitude)*111.32,(p.longitude-parent.longitude)*105)<50):matches.length===1?matches[0]:null;
      if(!error&&match)return {lat:match.latitude,lon:match.longitude,label:area.name};
    }catch{}
  }
  return parent?{lat:parent.latitude,lon:parent.longitude,label:parent.name+' (district center)'}:null;
}
window.MushaLocalMap={mount,resolveArea};
})();