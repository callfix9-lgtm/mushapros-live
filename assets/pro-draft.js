// A signed-in account has its own device draft. Before sign-in, keep drafts in this tab.
window.MushaProDraft = (() => {
  const prefix='mushapros_pro_draft:';
  let userId=null;
  try {
    const session=JSON.parse(localStorage.getItem('sb-yezxymvgvxcvmmerizww-auth-token')||'null');
    if(session?.user?.user_metadata?.account_type==='pro')userId=session.user.id;
  }catch{}
  const storage=userId?localStorage:sessionStorage;
  const key=prefix+(userId||'guest');
  function forAccount(id){
    const ownKey=prefix+id;
    const own=localStorage.getItem(ownKey);
    if(own)return JSON.parse(own);
    const guest=sessionStorage.getItem(prefix+'guest');
    if(!guest||sessionStorage.getItem(prefix+'handoff')!=='yes')return {};
    localStorage.setItem(ownKey,guest);
    sessionStorage.removeItem(prefix+'guest');
    sessionStorage.removeItem(prefix+'handoff');
    return JSON.parse(guest);
  }
  return {storage,key,forAccount,beginHandoff(){if(!userId)sessionStorage.setItem(prefix+'handoff','yes');}};
})();
