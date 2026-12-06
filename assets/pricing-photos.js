/* MushaPros pricing gallery: illustrative stock photography for 100 service tiles. */
(()=> {
const photos={
 construction:['1504307651254-35680f356dfd','1487958449943-2429e8be8625','1503387762-592deb58ef4e','1511818966892-d7d671e672a2','1600585154340-be6161a56a0c','1600607687939-ce8a6c25118c','1600566753190-17f0baa2a6c3','1600607687920-4e2a09cf159d','1600585152915-d208bec867a1','1600573472591-ee6b68d14c68','1600566752355-35792bedcfea','1600566753086-00f18fb6b3ea'],
 plumbing:['1585704032915-c3400ca199e7','1504148455328-c376907d081c','1607472586893-edb57bdc0e39','1620626011761-996317b8d101'],
 electrical:['1624397640148-949b1732bb0a','1509391366360-2e959784a276','1486406146926-c627a92ad1ab','1473341304170-971dccb5ac1e'],
 maintenance:['1504148455328-c376907d081c','1600607687920-4e2a09cf159d','1600566752355-35792bedcfea','1487958449943-2429e8be8625']
};
function imageFor(slug){
const path=location.pathname;
const groups=slug.match(/^(blocked|drain|cctv|leak|burst|geyser|toilet|tap-|water-|sewer|stormwater|septic|bathroom-plumbing|kitchen-plumbing|pipe-|emergency-plumbing)/)?'plumbing':slug.match(/^(electrical|house-wiring|commercial-wiring|solar|inverter|battery|generator|lighting|socket|distribution|electric-fence|surge|outdoor-lighting|fault-finding|earthing)/)?'electrical':slug.match(/^(roof|waterproof|interior-painting|exterior-painting|tiling|carpentry|door-|window-|furniture|locksmith|appliance|refrigerator|washing-machine|air-conditioning|glass-|paving|gutter|handyman|floor-sanding)/)?'maintenance':'construction';
const pool=photos[groups];let hash=0;for(let i=0;i<slug.length;i++)hash=(hash*31+slug.charCodeAt(i))>>>0;
return 'https://images.unsplash.com/photo-'+pool[hash%pool.length]+'?auto=format&fit=crop&w=520&h=320&q=75';
}
function run(){
document.querySelectorAll('main a.tile[href*="/pricing/"]').forEach(a=>{
if(a.dataset.pricingPhoto)return;
const match=new URL(a.href,location.href).pathname.match(/\/pricing\/([^/]+)\/(?:index\.html)?$/);
if(!match)return;a.dataset.pricingPhoto='1';
const img=document.createElement('img');img.className='pricing-card-photo';img.src=imageFor(match[1]);img.alt='Illustrative photograph for '+a.textContent.trim();img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.onerror=()=>{img.style.display='none';a.classList.add('pricing-image-failed')};a.prepend(img);a.classList.add('pricing-photo-card');
});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();