(() => {
  'use strict';

  function node(tag,text, className) {
    const element=document.createElement(tag);
    if(text)element.textContent=text;
    if(className)element.className=className;
    return element;
  }

  async function contact(root,db,user) {
    const {data,error}=await db.from('profiles').select('full_name,phone').eq('id',user.id).maybeSingle();
    if(error)throw error;
    const values={...data};
    const fields=[
      {key:'full_name',label:'Name',question:'What name should we use?',autocomplete:'name',type:'text',max:100},
      {key:'phone',label:'Phone number',question:'What phone number should we use?',autocomplete:'tel',type:'tel',max:30}
    ];
    const body=node('div');
    const feedback=node('p','','settings-feedback');
    feedback.setAttribute('role','status');
    root.append(body,feedback);

    function showOptions(message='',focusField) {
      body.replaceChildren();
      feedback.textContent=message;
      for(const field of fields){
        const row=node('div','','settings-row');
        const detail=node('div');
        detail.append(node('strong',field.label),node('p',values[field.key]||'Not set'));
        const edit=node('button','Change '+field.label.toLowerCase(),'settings-action');
        edit.type='button';
        edit.onclick=()=>showQuestion(field);
        row.append(detail,edit);body.append(row);
        if(focusField===field.key)edit.focus();
      }
    }

    function showQuestion(field) {
      const form=node('form','','settings-question');
      const label=node('label',field.question);
      const input=node('input');
      Object.assign(input,{id:'setting-'+field.key,type:field.type,autocomplete:field.autocomplete,maxLength:field.max,value:values[field.key]||''});
      label.htmlFor=input.id;
      const clearDraft=MushaPortal.draft('settings:'+user.id+':'+field.key,{value:input});
      const actions=node('div','','settings-actions');
      const back=node('button','Back','settings-action');
      back.type='button';back.onclick=()=>showOptions('',field.key);
      const save=node('button','Save '+field.label.toLowerCase(),'settings-save');save.type='submit';
      actions.append(back,save);form.append(label,input,actions);
      body.replaceChildren(form);
      feedback.textContent='';
      input.focus();
      form.onsubmit=async event=>{
        event.preventDefault();
        if(save.disabled)return;
        save.disabled=true;back.disabled=true;feedback.textContent='Saving…';
        const value=input.value.trim()||null;
        try{
          const result=await db.from('profiles').upsert({id:user.id,[field.key]:value},{onConflict:'id'});
          if(result.error)throw result.error;
          values[field.key]=value;
          clearDraft();
          showOptions(field.label+' updated.',field.key);
        }catch{
          feedback.textContent='Your change could not be saved. Please try again.';
          save.disabled=false;back.disabled=false;
        }
      };
    }
    showOptions();
  }
  window.MushaWorkspaceSettings={contact};
})();
