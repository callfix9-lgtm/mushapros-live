'use strict';
window.renderCreditPackages = async function(root,db,user,business) {
  const tiers=[
    ['Starter','4.99',6],['Growth','9.99',15],['Pro','19.99',35],['Business','39.99',80]
  ];
  root.replaceChildren();
  function el(tag,text,cls){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;}
  const box=el('section','','tools-panel');
  box.append(el('h2','Business wallet'));
  const amount=el('strong','Loading…','tools-balance'), activity=el('ul','','tools-transactions'),status=el('p','');
  status.setAttribute('role','status');box.append(amount,status,activity);root.append(box);
  const packs=el('section','','tools-panel');packs.append(el('h2','Launch credit packages'),
    el('p','Free during beta. Each account can claim each package once. Planned prices are shown in US dollars.'));
  const grid=el('div','','tools-packages');packs.append(grid);root.append(packs);
  let claimed=new Set(), claimDataAvailable=false;
  async function readWallet(){
    const [balance,ledger,claims]=await Promise.all([
      db.from('credit_wallets').select('balance').eq('professional_id',business.id).maybeSingle(),
      db.from('credit_transactions').select('delta,reason,created_at').eq('professional_id',business.id).order('created_at',{ascending:false}).limit(12),
      db.from('beta_credit_claims').select('package').eq('owner_id',user.id)
    ]);
    amount.textContent=balance.data?balance.data.balance+' credits':'Balance unavailable';
    activity.replaceChildren();
    if(ledger.error)activity.append(el('li','Credit history unavailable.'));
    else for(const t of ledger.data){const item=el('li','');item.append(el('span',t.reason),el('strong',(t.delta>0?'+':'')+t.delta));activity.append(item);}
    claimDataAvailable=!claims.error;
    claimed=new Set((claims.data||[]).map(c=>c.package));
    if(!claimDataAvailable)status.textContent='Claim history unavailable. Refresh to try again.';
  }
  if(business)await readWallet();
  else {amount.textContent='No wallet yet';status.textContent='Submit your business profile to receive 6 starter credits.';}
  function render(){
    grid.replaceChildren();
    for(const [name,price,qty] of tiers){
      const card=el('article','','tools-package'+(name==='Pro'?' featured':''));
      const prices=el('div','','price');
      prices.append(el('del','US$'+price),el('strong','Free right now'));
      card.append(el('h3',name),prices,el('p',qty+' credits'+(name==='Business'?' · Lowest planned price per credit':'')));
      if(!business){const setup=el('a','Set up your business','business-action');setup.href='/pro/';card.append(setup);}
      else {
        const button=el('button',claimed.has(name)?'Claimed':'Claim '+qty+' free credits');
        button.type='button';button.disabled=claimed.has(name)||!claimDataAvailable||!['pending','approved'].includes(business.status);
        button.onclick=async()=>{
          grid.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='Updating wallet…';
          try {
            const result=await db.rpc('claim_beta_credits',{business:business.id,tier:name});
            if(result.error)throw result.error;
            status.textContent='Your wallet has '+result.data+' credits.';await readWallet();
          }catch{status.textContent='Could not confirm the claim. Refresh to check your wallet before retrying.';}
          render();
        };card.append(button);
      }
      grid.append(card);
    }
  }
  render();
};
