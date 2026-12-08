(() => {
  'use strict';
  const {el, frame, date} = MushaPortal;
  const {client, failure, loadingRow, signIn, withTimeout} = MushaWorkspace;
  const root = document.getElementById('inbox');
  const workspace = document.body.dataset.role;
  const db = client();
  const navigate = () => signIn(workspace);
  const validThread = /^#thread-([0-9a-f-]{36})$/i;

  function timestamp(value) {
    return new Intl.DateTimeFormat('en-ZW',{hour:'numeric',minute:'2-digit',timeZone:'Africa/Harare'}).format(new Date(value));
  }

  const dayKey = value => new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Africa/Harare'}).format(new Date(value));
  const threadTime = value => dayKey(value)===dayKey(Date.now())?timestamp(value):date(value);
  async function open() {
    const {data:{user},error} = await db.auth.getUser();
    if (!user && (!error || error.name==='AuthSessionMissingError' || error.status===401)) return navigate();
    if (error) throw error;
    if (!user.email_confirmed_at) return failure(root,'Confirm your email to open your messages.',false);
    if (workspace==='pro' && user.user_metadata?.account_type==='customer') return location.replace('/dashboard/customer/messages/');
    if (workspace==='customer' && user.user_metadata?.account_type==='pro') return location.replace('/dashboard/pro/messages/');
    const signOut = async () => {
      const {error} = await db.auth.signOut();
      if (error) throw error;
      navigate();
    };

    const main = el('main','inbox-main');
    const layout = el('div','inbox-layout');
    const list = el('section','inbox-list');
    list.setAttribute('aria-label','Conversations');
    const conversation = el('section','inbox-conversation');
    conversation.setAttribute('aria-label','Selected conversation');
    const exitThread = el('button','portal-outline inbox-back','Back to conversations');
    exitThread.type = 'button';
    exitThread.onclick = () => { location.hash=''; };
    const results = el('div','inbox-results');
    const listStatus = el('p','inbox-list-status');
    listStatus.setAttribute('role','status');
    list.append(listStatus,results);
    layout.append(list,conversation);
    main.append(el('h1',null,'Messages'),layout);
    root.replaceChildren(frame({role:workspace,main,user,signOut,db}));

    let threads = [], ready = false, current, session, listRequest = 0;
    const marked = new Map();
    const search = el('input','inbox-search');
    Object.assign(search,{type:'search',placeholder:'Search conversations',autocomplete:'off'});
    search.setAttribute('aria-label','Search conversations');
    const filters=el('div','inbox-filters');
    filters.setAttribute('aria-label','Conversation filters');
    let unreadOnly=false;
    for(const [label,value] of [['All',false],['Unread',true]]){
      const button=el('button','inbox-filter',label);button.type='button';button.setAttribute('aria-pressed',String(!value));
      button.onclick=()=>{unreadOnly=value;for(const option of filters.children)option.setAttribute('aria-pressed',String(option===button));drawList();};
      filters.append(button);
    }
    list.prepend(search,filters);

    function drawList() {
      const focused = document.activeElement?.dataset.thread;
      const term = search.value.trim().toLocaleLowerCase();
      const filter = threads.filter(thread=>(!unreadOnly||thread.unread>0)&&[thread.title,thread.peer,thread.last_message]
        .some(value=>String(value||'').toLocaleLowerCase().includes(term)));
      results.replaceChildren();
      if (!filter.length && ready) results.append(el('p','portal-empty',
        term || unreadOnly ? 'No matching conversations.' : 'No conversations yet. Messages appear here after a lead is claimed.'));
      for (const thread of filter) {
        const item = el('a','inbox-thread');
        item.href = '#thread-'+thread.id;
        item.dataset.thread = thread.id;
        if (thread.id===current) item.setAttribute('aria-current','true');
        const initials = el('span','inbox-avatar',String(thread.peer||'Customer').trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase());
        initials.setAttribute('aria-hidden','true');
        const text = el('span','inbox-thread-copy');
        const title = el('span','inbox-thread-title');
        title.append(el('strong',null,thread.peer),el('small',null,threadTime(thread.updated_at)));
        const preview = el('span','inbox-thread-preview',
          thread.last_message ? (thread.last_mine?'You: ':'')+thread.last_message : thread.title);
        text.append(title,el('span','inbox-thread-job',thread.title),preview);
        item.append(initials,text);
        if (thread.unread>0) {
          const count=el('span','portal-unread',thread.unread>99?'99+':String(thread.unread));
          count.setAttribute('aria-label',thread.unread+' unread messages');
          item.append(count);
        }
        results.append(item);
        if(focused===thread.id)item.focus({preventScroll:true});
      }
    }
    search.addEventListener('input',drawList);

    async function loadThreads() {
      const request=++listRequest;
      if(!ready)listStatus.textContent='Loading conversations…';
      try {
        const {data,error} = await withTimeout(db.rpc('market_inbox',{workspace}));
        if(request!==listRequest)return;
        if(error)throw error;
        threads=data;
        ready=true;
        listStatus.textContent='';
        drawList();
        selectFromHash();
      } catch {
        if(request===listRequest)listStatus.textContent='Could not refresh conversations. Check your connection.';
      }
    }

    function selectFromHash() {
      const requested=location.hash.match(validThread)?.[1];
      const thread=threads.find(item=>item.id===requested);
      if (current===thread?.id && conversation.childElementCount) return;
      const wasReading=!!current;
      current=thread?.id;
      layout.classList.toggle('inbox-open',!!thread);
      drawList();
      session=null;
      conversation.replaceChildren();
      if (!thread) {
        conversation.append(el('p','inbox-placeholder',requested&&ready
          ?'That conversation is unavailable.':'Choose a conversation to read and reply.'));
        if(wasReading && !requested)search.focus({preventScroll:true});
        return;
      }
      session = showThread(thread);
      session.refresh();
    }
    window.addEventListener('hashchange',selectFromHash);

    function showThread(thread) {
      const header=el('div','inbox-conversation-head');
      const title=el('div');
      const heading=el('h2',null,thread.peer);
      heading.tabIndex=-1;
      title.append(heading,el('p',null,thread.title));
      header.append(exitThread,title);
      const messages=el('ol','inbox-messages');
      messages.setAttribute('aria-label','Messages in this conversation');
      messages.tabIndex=0;
      const status=el('p','inbox-thread-status');
      status.setAttribute('role','status');
      const form=el('form','inbox-compose');
      const field=el('textarea');
      Object.assign(field,{maxLength:5000,rows:2,required:true,placeholder:'Write a message'});
      field.setAttribute('aria-label','Message');
      const send=el('button','portal-primary inbox-send','Send');
      send.type='submit';
      const clearDraft=MushaPortal.draft('inbox:'+user.id+':'+thread.id,{body:field});
      field.addEventListener('keydown',event=>{
        if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&!event.repeat&&matchMedia('(pointer:fine)').matches){
          event.preventDefault();form.requestSubmit();
        }
      });
      form.append(field,send);
      conversation.append(header,messages,status,form);
      heading.focus({preventScroll:true});
      let lastRender='', request=0, busy=false, liveReadPending=false, historyLimit=100;
      async function markRead(last) {
        if(!last||marked.get(thread.id)===last.id||document.hidden||current!==thread.id||liveReadPending)return;
        if(messages.scrollHeight-messages.scrollTop-messages.clientHeight>64)return;
        liveReadPending=true;
        try{
          const {error}=await withTimeout(db.rpc('market_inbox_mark_read',{workspace,thread_id:thread.id,through_message:last.id}));
          if(error)throw error;
          marked.set(thread.id,last.id);
          window.dispatchEvent(new Event('musha-inbox-updated'));
          await loadThreads();
        }catch{} finally{liveReadPending=false;}
      }
      let lastIncoming;
      messages.addEventListener('scroll',()=>markRead(lastIncoming),{passive:true});
      async function refresh() {
        const index=++request;
        try{
          const {data,error}=await withTimeout(db.from('messages').select('id,body,sender_id,created_at')
            .eq('conversation_id',thread.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(historyLimit));
          if(index!==request||current!==thread.id)return;
          if(error)throw error;
          const key=data.map(item=>item.id).join(',')||'empty';
          lastIncoming=data.find(item=>item.sender_id!==user.id);
          if(lastRender!==key){
            const follow=lastRender===''||messages.scrollHeight-messages.scrollTop-messages.clientHeight<=64;
            const oldHeight=messages.scrollHeight,oldTop=messages.scrollTop;
            messages.replaceChildren();
            if(data.length===historyLimit&&historyLimit<500){const older=el('button','portal-outline inbox-older','Load earlier messages');older.type='button';older.onclick=()=>{historyLimit+=100;refresh();};const row=el('li','inbox-day');row.append(older);messages.append(row);}
            if(!data.length)messages.append(el('li','inbox-placeholder','Start the conversation with a message.'));
            let day;
            for(const item of [...data].reverse()){
              const itemDay=date(item.created_at);
              if(itemDay!==day){messages.append(el('li','inbox-day',itemDay));day=itemDay;}
              const mine=item.sender_id===user.id;
              const bubble=el('li','inbox-message '+(mine?'is-mine':'is-theirs'));
              bubble.append(el('span','inbox-message-author',mine?'You':thread.peer),el('p',null,item.body),
                el('time',null,timestamp(item.created_at)));
              bubble.lastChild.dateTime=item.created_at;
              messages.append(bubble);
            }
            if(follow)messages.scrollTop=messages.scrollHeight;else messages.scrollTop=Math.max(0,oldTop+messages.scrollHeight-oldHeight);
            lastRender=key;
          }
          await markRead(lastIncoming);
        }catch{
          if(current===thread.id&&!busy)status.textContent='Messages could not be refreshed. Reconnect to try again.';
        }
      }
      form.onsubmit=async event=>{
        event.preventDefault();
        const body=field.value.trim();
        if(busy||!body)return;
        if(!navigator.onLine){status.textContent='You’re offline. Your message is saved in this tab.';return;}
        busy=true;send.disabled=true;status.textContent='Sending…';
        try{
          const {error}=await withTimeout(db.from('messages').insert({conversation_id:thread.id,sender_id:user.id,body}));
          if(error)throw error;
          if(field.value.trim()===body){field.value='';clearDraft();}
          status.textContent='Sent';
          await Promise.all([refresh(),loadThreads()]);
        }catch{status.textContent='Could not confirm delivery. Check the conversation before trying again.';}
        finally{busy=false;send.disabled=false;}
      };
      return {refresh};
    }

    const refresh=()=>{
      if(document.hidden||!navigator.onLine)return;
      loadThreads();
      session?.refresh();
    };
    MushaPortal.listenForMessages(db,user,refresh);
    await loadThreads();
  }
  if (!db) failure(root,'Authentication is temporarily unavailable.');
  else {
    db.auth.onAuthStateChange(event=>{if (event==='SIGNED_OUT') navigate();});
    open().catch(()=>failure(root,'Messages could not be opened. Check your connection and try again.'));
  }
})();
