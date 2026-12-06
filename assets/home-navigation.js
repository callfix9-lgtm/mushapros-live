(() => {
  'use strict';
  const header=document.querySelector('.home-header');
  const toggle=header.querySelector('.home-menu-toggle');
  const navigation=header.querySelector('.home-navigation');
  const compact=matchMedia('(max-width:790px)');
  function setExpanded(expanded) {
    toggle.setAttribute('aria-expanded',String(expanded));
    navigation.hidden=compact.matches&&!expanded;
  }
  function applyLayout(){
    toggle.hidden=!compact.matches;
    setExpanded(false);
  }
  toggle.addEventListener('click',()=>{
    const expanded=toggle.getAttribute('aria-expanded')==='false';
    setExpanded(expanded);
    if(expanded)navigation.querySelector('a').focus();
  });
  header.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){
      setExpanded(false);
      toggle.focus();
    }
  });
  document.addEventListener('click',event=>{
    if(!header.contains(event.target)&&toggle.getAttribute('aria-expanded')==='true')setExpanded(false);
  });
  compact.addEventListener('change',applyLayout);
  header.classList.add('home-nav-ready');
  applyLayout();
})();
