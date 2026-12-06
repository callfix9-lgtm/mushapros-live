'use strict';
window.MushaProfile = {
  avatar(user,role='customer') {
    const link = document.createElement('a');
    link.className = 'account-avatar';
    link.href = role==='pro'?'/dashboard/pro/tools/settings/':'/dashboard/customer/settings/';
    link.textContent = Array.from(user.email || '?')[0].toLocaleUpperCase();
    link.setAttribute('aria-label','Account settings for '+user.email);
    link.title = user.email+' · Account settings';
    const colors = ['#176449','#24568a','#983f18','#654481','#176372'];
    const hash = Array.from(user.id).reduce((acc,char)=>(Math.imul(acc,31)+char.charCodeAt(0))>>>0,0);
    link.style.backgroundColor = colors[hash % colors.length];
    return link;
  },
  async mount(root,db,user) {
    const summary = document.createElement('summary');
    summary.textContent = 'Your contact details';
    const details=document.createElement('details'), current=document.createElement('p');
    const editor=document.createElement('form'), status=document.createElement('p');
    status.setAttribute('role','status');
    details.append(summary,editor,status);
    root.append(current,details);
    const {data,error}=await db.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle();
    if(error){current.textContent='Contact details could not be loaded.';details.hidden=true;return;}
    function input(label,value,type,autocomplete) {
      const wrapper=document.createElement('label'), el=document.createElement('input');
      wrapper.textContent=label; Object.assign(el,{value:value||'',type,autocomplete,maxLength:type==='tel'?30:100});
      wrapper.append(el);editor.append(wrapper);return el;
    }
    const name=input('Name',data?.full_name,'text','name'),phone=input('Phone number',data?.phone,'tel','tel');
    const button=document.createElement('button');button.textContent='Save contact details';editor.append(button);
    function display(){current.textContent=[name.value.trim(),phone.value.trim(),user.email].filter(Boolean).join(' · ');}
    display();summary.textContent='Edit saved contact details';
    editor.onsubmit=async e=>{
      e.preventDefault();button.disabled=true;status.textContent='Saving…';
      try {
        const result=await db.from('profiles').upsert({id:user.id,full_name:name.value.trim()||null,phone:phone.value.trim()||null},{onConflict:'id'});
        if(result.error)throw result.error;
        display();status.textContent='Saved to your account.';details.open=false;
      }catch{status.textContent='Unable to save. Your previous details are still on your account.';}
      finally{button.disabled=false;}
    };
  }
};
