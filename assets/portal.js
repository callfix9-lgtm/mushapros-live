(() => {
  'use strict';

  const icons = {
    home: ['M3 10l9-7 9 7v10H3z', 'M9 20v-7h6v7'],
    requests: ['M5 3h14v18H5z', 'M8 8h8M8 12h8M8 16h5'],
    jobs: ['M3 7h18v13H3z', 'M8 7V4h8v3M3 12h18'],
    wallet: ['M3 5h17v14H3z', 'M20 10h-6v4h6'],
    bell: ['M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z', 'M10 20h4'],
    settings: ['M4 7h16M4 12h16M4 17h16', 'M8 5v4m8 1v4m-6 1v4'],
    chat: ['M3 5h18v12H9l-5 4v-4H3z', 'M7 9h10m-10 4h7'],
    people: ['M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3M22 21v-3a4 4 0 0 0-3-4', 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z'],
    profile: ['M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2', 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z'],
    add: ['M12 5v14M5 12h14'],
    exit: ['M10 4H4v16h6M8 12h13m-5-5 5 5-5 5']
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [key, value] of Object.entries({viewBox:'0 0 24 24', width:20, height:20, fill:'none', stroke:'currentColor',
      'stroke-width':1.7, 'stroke-linecap':'round', 'stroke-linejoin':'round', 'aria-hidden':'true'})) svg.setAttribute(key, value);
    for (const shape of icons[name] || icons.requests) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', shape);
      svg.append(path);
    }
    return svg;
  }

  function anchor(label, href, className) {
    const a = el('a', className, label);
    a.href = href;
    return a;
  }

  const customer = '/dashboard/customer/';
  const pro = '/dashboard/pro/';
  const tools = pro + 'tools/';
  const routes = {
    customer: [
      ['Overview',customer,'home'], ['My requests',customer+'requests/','requests'], ['Find a professional',customer+'companies/','profile'],
      ['Messages',customer+'messages/','chat'], ['Notifications',customer+'notifications/','bell'], ['Settings',customer+'settings/','settings']
    ],
    pro: [
      ['Overview',pro,'home'], ['Leads',tools+'requests/','requests'], ['Jobs',tools+'jobs/','jobs'],
      ['Credit wallet',tools+'credits/','wallet'], ['Business profile',pro+'profile/','profile'],
      ['Messages',pro+'messages/','chat'], ['Notifications',pro+'notifications/','bell'], ['Settings',tools+'settings/','settings']
    ]
  };
  const formatDate = new Intl.DateTimeFormat('en-ZW', {
    dateStyle:'medium', timeZone:'Africa/Harare'
  });
  const date = value => value && !Number.isNaN(Date.parse(value)) ? formatDate.format(new Date(value)) : '—';

  function connection() {
    const indicator = el('span','portal-connection');
    indicator.setAttribute('role','status');
    function update() {
      indicator.dataset.online = String(navigator.onLine);
      indicator.textContent = navigator.onLine ? 'Online' : 'Offline';
    }
    update();
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return indicator;
  }

  const messageListeners = new WeakMap();
  function listenForMessages(db,user,callback) {
    let listeners = messageListeners.get(db);
    if (!listeners) {
      listeners = new Set();
      messageListeners.set(db,listeners);
      const refresh = () => { if (!document.hidden && navigator.onLine) listeners.forEach(run=>run()); };
      const channel = db.channel('musha-inbox-'+user.id).on('postgres_changes',{
        event:'INSERT',schema:'public',table:'notifications',filter:'recipient_id=eq.'+user.id
      }, payload=>{ if (payload.new.title==='New marketplace message') refresh(); }).subscribe();
      const timer=setInterval(refresh,15000);
      document.addEventListener('visibilitychange',refresh);
      window.addEventListener('online',refresh);
      window.addEventListener('pagehide',event=>{
        if (event.persisted) return;
        clearInterval(timer);
        document.removeEventListener('visibilitychange',refresh);
        window.removeEventListener('online',refresh);
        db.removeChannel(channel);
      });
    }
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function unreadBadge(db,user,role,links) {
    const badges = links.map(link=>{
      const badge=el('span','portal-unread');
      badge.hidden=true;
      badge.setAttribute('aria-hidden','true');
      link.append(badge);
      return badge;
    });
    const announcement=el('span','workspace-sr-only');
    announcement.setAttribute('role','status');
    links[0].after(announcement);
    let updating=false, previous;
    async function refresh() {
      if (!links.some(link=>link.isConnected)) {
        stop();
        window.removeEventListener('musha-inbox-updated',refresh);
        return;
      }
      if (updating || !navigator.onLine) return;
      updating=true;
      try {
        const {data,error}=await MushaWorkspace.withTimeout(db.rpc('market_inbox_unread',{workspace:role}));
        if(error||data==null)return;
        if(data>0 && previous!=null && data>previous)announcement.textContent='You have '+data+' unread '+(data===1?'message':'messages')+'.';
        previous=data;
        for (let index=0;index<badges.length;index++) {
          const badge=badges[index];
          badge.hidden=data===0;
          badge.textContent=data>99?'99+':String(data);
          links[index].setAttribute('aria-label',data>0?'Messages, '+data+' unread':'Messages');
        }
      } catch {} finally { updating=false; }
    }
    const stop=listenForMessages(db,user,refresh);
    window.addEventListener('musha-inbox-updated',refresh);
    queueMicrotask(refresh);
  }

  function frame({role, main, user, name, avatar, signOut, db, navigation = routes[role]}) {
    main.id = 'portal-main';
    main.tabIndex = -1;
    const shell = el('div','portal-frame');
    shell.dataset.workspace = role;
    const skip = anchor('Skip to content','#portal-main','portal-skip');
    const rail = el('aside','portal-rail');
    const brand = anchor('',role==='staff'?'/dashboard/staff/':role==='pro'?pro:customer,'portal-brand');
    const logo = el('img');
    logo.src = role==='pro'?'/assets/business-logo.svg':'/assets/logo.webp';
    logo.alt = '';
    logo.width = logo.height = 32;
    const identity = el('span');
    identity.append(el('strong',null,'MushaPros'),el('small',null,({customer:'Customer workspace',pro:'Professional workspace',staff:'Staff operations'})[role]));
    brand.append(logo,identity);
    const nav = el('nav','portal-nav');
    nav.id = 'portal-navigation';
    nav.setAttribute('aria-label','Workspace navigation');
    const path = location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
    let inboxLink;
    for (const [label, href, glyph, active] of navigation) {
      const item = anchor('',href);
      item.append(icon(glyph),el('span',null,label));
      if (active ?? path===href) item.setAttribute('aria-current','page');
      nav.append(item);
      if(label==='Messages')inboxLink=item;
    }
    const menu = el('button','portal-menu','Menu');
    menu.type = 'button';
    menu.setAttribute('aria-expanded','false');
    menu.setAttribute('aria-controls',nav.id);
    menu.onclick = () => menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded')==='false'));
    rail.addEventListener('keydown', event => {
      if (event.key==='Escape' && menu.getAttribute('aria-expanded')==='true') {
        menu.setAttribute('aria-expanded','false');
        menu.focus();
      }
    });
    const bottom = el('div','portal-account');
    const display = name || user.email || 'Your account';
    const initial = el('span','portal-initial',Array.from(display)[0].toUpperCase());
    if (avatar) {
      const image = el('img');
      image.src = avatar;
      image.alt = '';
      image.onload = () => initial.replaceChildren(image);
    }
    const accountLine = el('div','portal-account-line');
    accountLine.append(initial,el('span',null,display));
    const logout = el('button','portal-logout');
    logout.type = 'button';
    logout.append(icon('exit'),el('span',null,'Sign out'));
    const message = el('div','portal-signout-status');
    message.setAttribute('role','status');
    logout.onclick = async () => {
      logout.disabled = true;
      message.textContent = '';
      try { await signOut(); }
      catch { message.textContent = 'Could not sign out. Try again.'; logout.disabled = false; }
    };
    bottom.append(accountLine,logout,message);
    rail.append(brand,menu,nav,bottom);
    const content = el('div','portal-content');
    const top = el('header','portal-top');
    top.append(el('span','portal-location',nav.querySelector('[aria-current]')?.textContent || 'Workspace'));
    const tools = el('div','portal-top-actions');
    if (inboxLink) {
      const quickInbox=anchor('',inboxLink.href,'portal-quick-inbox');
      quickInbox.append(icon('chat'),el('span',null,'Messages'));
      tools.append(quickInbox);
      if (db) unreadBadge(db,user,role,[inboxLink,quickInbox]);
    }
    tools.append(connection());
    top.append(tools);
    content.append(top,main);
    shell.append(skip,rail,content);
    return shell;
  }

  const serviceTitle = job => job.requested_service || (job.title || 'Service request').replace(/\s*\(any job\)$/i,'');

  const notificationFields = 'id,title,body,read_at,created_at';

  function notifications(root, db, user, rows, decorate) {
    if (!rows.length) {
      root.append(el('p','portal-empty','You’re all caught up. Updates will appear here.'));
      return;
    }
    const list = el('ul','portal-notifications');
    for (const row of rows) {
      const item = el('li','portal-notification');
      const body = el('div');
      body.append(el('strong',null,row.title || 'Notification'),el('p',null,row.body),el('small',null,date(row.created_at)));
      if(row.title==='New marketplace message')body.append(anchor('Open messages','/dashboard/'+document.body.dataset.role+'/messages/','portal-link'));
      const preview=decorate?.(row);
      if(preview){body.classList.add('lead-notice-body');body.append(preview);}
      item.append(body);
      if (!row.read_at) {
        const button = el('button','portal-outline','Mark as read');
        const status = el('span','portal-read-status');
        status.setAttribute('role','status');
        button.type = 'button';
        button.onclick = async () => {
          button.disabled = true;
          try {
            const {error} = await db.from('notifications').update({read_at:new Date().toISOString()})
              .eq('id',row.id).eq('recipient_id',user.id);
            if (error) throw error;
            status.textContent = 'Read';
            button.remove();
          } catch {
            status.textContent = 'Could not mark as read. Try again.';
            button.disabled = false;
          }
        };
        const actions = el('div','portal-notification-actions');
        actions.append(button,status);
        item.append(actions);
      }
      list.append(item);
    }
    root.append(list);
  }

  function draft(key, fields) {
    const storageKey = 'mp-workspace-draft:' + key;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved) for (const [name, field] of Object.entries(fields)) field.value = saved[name] ?? '';
    } catch {}
    const save = () => {
      try {
        sessionStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(
          Object.entries(fields).map(([name, field]) => [name, field.value])
        )));
      } catch {}
    };
    Object.values(fields).forEach(field => field.addEventListener('input',save));
    return () => { try { sessionStorage.removeItem(storageKey); } catch {} };
  }

  window.MushaPortal = {frame, connection, notifications, notificationFields, el, anchor, icon, date, draft, serviceTitle, listenForMessages};
})();
