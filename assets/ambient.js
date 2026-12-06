// Shared MushaPros Three.js background and clean directory navigation.
// Existing folder/index.html pages are available at /folder/ on Amplify.
for (const a of document.querySelectorAll('a[href]')) {
  const raw=a.getAttribute('href');
  if (!raw || /^(?:https?:|mailto:|tel:|#|javascript:)/i.test(raw)) continue;
  try { const u=new URL(raw,location.href); if(u.origin===location.origin && /\/index\.html$/i.test(u.pathname)) {u.pathname=u.pathname.replace(/index\.html$/i,'');a.href=u.pathname+u.search+u.hash;} } catch {}
}
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('ambient-reduced-motion');
}

import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
const scene=new T.Scene(),cam=new T.OrthographicCamera(-8,8,5,-5,.1,100);cam.position.z=20;
const r=new T.WebGLRenderer({alpha:true,antialias:true});r.setPixelRatio(Math.min(devicePixelRatio,1.25));document.body.prepend(r.domElement);r.domElement.className="ambient25";
scene.add(new T.HemisphereLight(0xffffff,0x456779,2.6));for(const [x,y,z,c] of [[-5,6,8,0xffffff],[6,-3,5,0xffbd77]]){let l=new T.DirectionalLight(c,3);l.position.set(x,y,z);scene.add(l)}
const shapes=[new T.TorusGeometry(.85,.23,24,80),new T.CylinderGeometry(.85,.85,.28,5),new T.SphereGeometry(.65,40,24),new T.TorusGeometry(.67,.12,20,64),new T.IcosahedronGeometry(.75,0),new T.TorusKnotGeometry(.47,.13,100,12)];
const positions=[[-.78,.66],[.77,.69],[-.87,-.05],[.88,-.13],[-.69,-.72],[.68,-.75]];
const colors=[0x16858b,0xffb33e,0x9ddbd3,0x40a9a3,0xffc95a,0x65c7be];
const objects=shapes.map((g,i)=>{let m=new T.Mesh(g,new T.MeshPhysicalMaterial({color:colors[i],metalness:.15,roughness:.32,clearcoat:.65,transparent:true,opacity:.82}));scene.add(m);return m});
let w=8,h=5;function resize(){w=5*innerWidth/innerHeight;cam.left=-w;cam.right=w;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);objects.forEach(o=>o.scale.setScalar(innerWidth<650?.55:1))}resize();addEventListener('resize',resize);
const logo=new T.Group();const mat=new T.MeshStandardMaterial({color:0x08776b});function bar(x,y,xx,yy,m=mat){let mesh=new T.Mesh(new T.BoxGeometry(Math.hypot(xx-x,yy-y),.10,.13),m);mesh.position.set((x+xx)/2,(y+yy)/2,0);mesh.rotation.z=Math.atan2(yy-y,xx-x);logo.add(mesh)}bar(-.6,0,0,.6);bar(0,.6,.6,0);bar(-.45,.1,-.45,-.5);bar(-.45,-.5,.45,-.5);bar(.45,-.5,.45,.1);let gold=new T.MeshStandardMaterial({color:0xffc95a});for(let x of [-.13,.13])for(let y of [-.08,-.33]){let m=new T.Mesh(new T.BoxGeometry(.19,.19,.13),gold);m.position.set(x,y,0);logo.add(m)}let orange=new T.MeshStandardMaterial({color:0xff9418});bar(.12,-.25,.32,-.43,orange);bar(.32,-.43,.77,.14,orange);scene.add(logo);logo.position.set(0,4.1,0);let t=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;r.setAnimationLoop(()=>{if(document.hidden)return;if(!reduced)t+=.009;objects.forEach((o,i)=>{o.position.set(positions[i][0]*w,positions[i][1]*h+Math.sin(t+i)*.15,0);o.rotation.set(.35+i*.42+t*.12,.5+i*.7+t*.16,i*.3+t*.08)});logo.rotation.y=Math.sin(t*.4)*.25;r.render(scene,cam)});
// Animated customer-to-business mode transition, respecting reduced motion.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const style=document.createElement('style');style.textContent='body>.mp-business-wipe{position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:#061f49;clip-path:circle(0% at 88% 8%);transition:clip-path .62s cubic-bezier(.22,.75,.22,1)}body>.mp-business-wipe.active{clip-path:circle(155% at 88% 8%)}body.mp-enter{animation:mpFade .5s ease-out both}@keyframes mpFade{from{opacity:.2;filter:blur(3px)}to{opacity:1;filter:blur(0)}}';document.head.appendChild(style);
  if(location.pathname.startsWith('/pro/'))document.body.classList.add('mp-enter');
  document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank')return;const u=new URL(a.href,location.href);if(u.origin!==location.origin||!/^\/pro\/(?:index\.html)?$/.test(u.pathname)||location.pathname.startsWith('/pro/'))return;e.preventDefault();const wipe=document.createElement('div');wipe.className='mp-business-wipe';document.body.append(wipe);requestAnimationFrame(()=>wipe.classList.add('active'));setTimeout(()=>location.assign(u.href),650)});
}
