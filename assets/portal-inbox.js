(() => {
  'use strict';
  const {el, frame, date} = MushaPortal;
  const {client, failure, loadingRow, signIn, withTimeout} = MushaWorkspace;
  const root = document.getElementById('inbox');
  const role = document.body.dataset.role;
  const db = client();
  const navigate = () => signIn(role);

  async function open() {
    const {data:{user},error} = await db.auth.getUser();
    if (!user && (!error || error.name==='AuthSessionMissingError' || error.status===401)) return navigate();
    if (error) throw error;
    if (!user.email_confirmed_at) return failure(root,'Confirm your email to open your messages.',false);
    if (role==='pro' && user.user_metadata?.account_type==='customer') return location.replace('/dashboard/customer/messages/');
    if (role==='customer' && user.user_metadata?.account_type==='pro') return location.replace('/dashboard/pro/messages/');
    const signOut = async () => {
      const {error} = await db.auth.signOut();
      if (error) throw error;
      navigate();
    };
    const main = el('main');
    const panel = el('section','portal-panel');
    main.append(el('h1',null,'Messages'),panel);
    root.replaceChildren(frame({role,main,user,signOut}));
    const loading = loadingRow(panel);
    try {
      let query = db.from('conversations').select(role==='pro' ?
        'id,created_at,jobs(title,requested_service),professionals!inner(owner_id,status)' :
        'id,created_at,jobs!inner(title,requested_service,customer_id),professionals(business_name)');
      query = role==='pro'
        ? query.eq('professionals.owner_id',user.id).eq('professionals.status','approved')
        : query.eq('jobs.customer_id',user.id);
      const result = await withTimeout(query.order('created_at',{ascending:false}).limit(50));
      if (result.error) throw result.error;
      if (!result.data.length) panel.append(el('p','portal-empty','No conversations yet. Messages appear here after a lead is claimed.'));
      for (const thread of result.data) {
        const title = thread.jobs?.requested_service || thread.jobs?.title || 'Service request';
        const business = thread.professionals?.business_name;
        MushaMarket.lazy(panel,[title,business,date(thread.created_at)].filter(Boolean).join(' · '),
          body=>MushaMarket.threadPanel(body,db,thread,user.id));
      }
    } catch { failure(panel,'Messages could not be loaded.'); }
    finally { loading.remove(); }
  }
  if (!db) failure(root,'Authentication is temporarily unavailable.');
  else {
    db.auth.onAuthStateChange(event=>{if (event==='SIGNED_OUT') navigate();});
    open().catch(()=>failure(root,'Messages could not be opened. Check your connection and try again.'));
  }
})();
