(() => {
  'use strict';

  const allowedTypes = ['image/jpeg','image/png','image/webp'];
  const limit = 5;

  function validate(files) {
    if (files.length>limit) throw new Error('Choose up to five photos.');
    if (files.some(file=>!allowedTypes.includes(file.type)||file.size>5*1024*1024)) {
      throw new Error('Use JPG, PNG or WebP images up to 5 MB each.');
    }
  }

  async function renderJpeg(image, width, quality) {
    const scale = Math.min(1,width/Math.max(image.width,image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(image.width*scale));
    canvas.height = Math.max(1,Math.round(image.height*scale));
    const context = canvas.getContext('2d',{alpha:false});
    context.fillStyle = '#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return new Promise((resolve,reject)=>canvas.toBlob(
      blob=>blob ? resolve(blob) : reject(new Error('The photo could not be prepared.')),'image/jpeg',quality));
  }

  async function prepare(file) {
    const image = await createImageBitmap(file);
    try {
      const original = await renderJpeg(image,1600,.84);
      const preview = await renderJpeg(image,16,.4);
      return {original,preview};
    } finally {
      image.close();
    }
  }

  async function upload(db, owner, job, files) {
    validate(files);
    for (const file of files) {
      const {original,preview} = await prepare(file);
      const digest = await crypto.subtle.digest('SHA-256',await original.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
      const path = [owner,job,hash+'.jpg'].join('/');
      const prior = await db.from('job_attachments').select('id').eq('job_id',job).eq('storage_path',path).limit(1);
      if (prior.error) throw prior.error;
      if (!prior.data.length) {
        const saved = await db.storage.from('market-job-photos').upload(path,original,{contentType:'image/jpeg',upsert:false});
        if (saved.error && String(saved.error.statusCode)!=='409') throw saved.error;
        const record = await db.from('job_attachments').insert({job_id:job,uploaded_by:owner,storage_path:path});
        if (record.error && record.error.code!=='23505') throw record.error;
      }
      const thumbnail = await db.storage.from('market-job-previews').upload(path,preview,{contentType:'image/jpeg',upsert:false});
      if (thumbnail.error && String(thumbnail.error.statusCode)!=='409') throw thumbnail.error;
    }
  }

  function picker({files=[],onChange=()=>{},onError=()=>{}}={}) {
    const root=document.createElement('div');
    root.className='musha-photo-picker';
    const input=Object.assign(document.createElement('input'),{
      type:'file',accept:allowedTypes.join(','),multiple:true,id:'job-photos-'+crypto.randomUUID()
    });
    input.className='request-photo-input';
    const label=document.createElement('label');
    label.htmlFor=input.id;label.className='request-photo-picker';label.textContent='Choose job photos';
    const list=document.createElement('ul');list.className='request-photo-list';
    const count=document.createElement('p');count.className='photo-selection-count';count.setAttribute('role','status');
    let selected=[...files];
    let urls=[];
    function draw() {
      for(const url of urls)URL.revokeObjectURL(url);
      urls=[];list.replaceChildren();
      count.textContent=selected.length?selected.length+' of '+limit+' photos selected':'';
      for(const [index,file] of selected.entries()){
        const item=document.createElement('li');
        const image=Object.assign(document.createElement('img'),{alt:'',width:56,height:56});
        const locator=URL.createObjectURL(file);urls.push(locator);
        image.src=locator;
        image.onload=image.onerror=()=>URL.revokeObjectURL(locator);
        const filename=document.createElement('span');filename.textContent=file.name;
        const remove=Object.assign(document.createElement('button'),{type:'button',className:'portal-outline secondary',textContent:'Remove'});
        remove.setAttribute('aria-label','Remove '+file.name);
        remove.onclick=()=>{selected.splice(index,1);onChange([...selected]);draw();};
        item.append(image,filename,remove);list.append(item);
      }
    }
    input.onchange=()=>{
      const additions=[...input.files];
      input.value='';
      const next=[...selected];
      for(const file of additions)if(!next.some(item=>item.name===file.name&&item.size===file.size&&item.lastModified===file.lastModified))next.push(file);
      try {validate(next);selected=next;onError('');onChange([...selected]);draw();}
      catch(error){onError(error.message);}
    };
    root.append(input,label,count,list);
    draw();
    return {root,files:()=>[...selected],clear:()=>{selected=[];onChange([]);draw();}};
  }

  window.MushaRequestPhotos={validate,upload,picker,limit};
})();
