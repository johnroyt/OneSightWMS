(function () {
  'use strict';
  const {pages,route,target,path,validID,internal}=window.GrantSite;
  const $=id=>document.getElementById(id);
  const here=route(location.search);
  const current=here?.p;
  const grant=here?.id||'';
  const selected=p=>target(p.key,grant,location.origin,undefined,here?.invoice||'');
  const isDashboard=p=>p?.key==='management'||p?.key==='october';
  const custom={
    layers:'M3 7l9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5',
    calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
    receipt:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M9 10h6 M9 14h6',
    lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
    menu:'M3 6h18M3 12h18M3 18h18',
    external:'M14 4h6v6 M20 4L10 14 M10 5H4v15h15v-6',
    back:'M20 12H4 M10 6l-6 6 6 6',
    close:'M6 6l12 12M6 18 18 6'
  };
  const icon=name=>'<span class="nav-icon" aria-hidden="true">'+(window.WorkspaceIcons[name]||
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+custom[name]+'"/></svg>')+'</span>';
  const href=(p,id='')=>path(p.key,id).replaceAll('&','&amp;');
  const isEmbedded=(p,id)=>!!target(p.key,id)?.embed;
  function launch(p,id='',label=p.title,cls='btn') {
    const dest=target(p.key,id);
    if(!dest?.href || dest.embed) return '<a href="'+href(p,id)+'" class="'+cls+'">'+label+icon('arrowRight')+'</a>';
    return '<a class="'+cls+'" target="_blank" rel="noopener noreferrer" href="'+dest.href.replaceAll('&','&amp;')+'">'+label+icon('external')+'</a>';
  }
  function sidebar(){
    const grouped=Array.from(new Set(Object.values(pages).map(p=>p.section)));
    const sections=grouped.map(name=>{
      const items=Object.values(pages).filter(p=>p.section===name).map(p=>
        '<a class="nav-item'+(p===current||(p===pages.management&&isDashboard(current))||(p===pages.invoices&&current?.key==='evidence')?' active" aria-current="page"':'"')+' href="'+href(p,p.record?grant:'')+'">'+icon(p.icon)+'<span>'+p.title+'</span></a>').join('');
      return '<nav class="nav-section" aria-label="'+name+'"><div class="nav-section-title">'+name+'</div>'+items+'</nav>';
    }).join('');
    $('sidebar-container').innerHTML='<button class="sidebar-overlay" id="shade" aria-label="Dismiss menu" hidden></button>'+
      '<aside class="sidebar" id="main-sidebar" aria-label="Main menu"><div class="logo"><a href="index.html"><img src="images/OSELFlogo.png" width="180" height="30" alt="OneSight EssilorLuxottica Foundation"></a><button id="close-menu" aria-label="Close menu">'+icon('close')+'</button></div>'+
      '<div class="nav-body">'+sections+'</div><button id="auth-info" class="access">'+icon('lock')+'<span>Access through Caspio<small>Sign-in and session help</small></span>'+icon('chevronRight')+'</button></aside>';
    $('header-container').innerHTML='<header class="header"><div class="line"><button id="menu" aria-label="Toggle menu" aria-controls="main-sidebar" aria-expanded="false">'+icon('menu')+'</button><a class="crumb" href="index.html">Grants &amp; Activities</a>'+icon('chevronRight')+'<span class="page-name">'+(current?.title||'Invalid link')+'</span></div><button id="help" class="help">'+icon('info')+'<span>Access help</span></button></header>';
    const media=window.matchMedia('(max-width: 900px)');
    function show(open){
      const visible=open && media.matches;
      $('main-sidebar').classList.toggle('visible',visible);
      $('main-sidebar').inert=media.matches&&!visible;
      $('shade').hidden=!visible;
      document.querySelector('.main-wrapper').inert=visible;
      document.body.classList.toggle('menu-open',visible);
      $('menu').setAttribute('aria-expanded',String(visible));
    }
    const close=()=>{show(false);if(media.matches)$('menu').focus()};
    $('menu').onclick=()=>{show(true);$('close-menu').focus()};
    $('close-menu').onclick=$('shade').onclick=close;
    media.addEventListener('change',()=>show(false));show(false);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('shade').hidden) close()});
    $('help').setAttribute('aria-label','Access help');
    $('auth-info').onclick=$('help').onclick=()=>{if(!$('shade').hidden)close();$('access-help').showModal()};
  }
  function finder(p,id){
    const options=Object.values(pages).filter(x=>x.record).map(item=>'<option value="'+item.key+'"'+(p===item?' selected':'')+'>'+item.title+'</option>').join('');
    return '<div class="finder panel"><div class="finder-copy"><div class="tile-icon">'+icon('search')+'</div><div><h2>Open a grant</h2><p>Use the internal grant ID from the grants desk.</p></div></div>'+
      '<form id="lookup" method="get" action="index.html"><label>Grant ID<input name="GrantID" id="code" type="text" maxlength="80" required autocomplete="off" spellcheck="false" placeholder="Enter grant ID" value="'+id+'"></label>'+
      '<label>Destination<select name="page" id="destination">'+options+'</select></label><button class="btn primary" type="submit">Open'+icon('arrowRight')+'</button></form></div>';
  }
  function bindFinder(){
    const f=$('lookup'); if(!f)return;
    const input=$('code');
    input.oninput=()=>input.setCustomValidity('');
    f.onsubmit=e=>{
      e.preventDefault();
      const id=input.value.trim();
      if(!validID(id)){
        input.setCustomValidity('Enter a grant ID using letters or digits, with optional periods, underscores or hyphens.');
        input.reportValidity(); return;
      }
      const p=pages[$('destination').value];
      if(p?.record)location.assign(path(p.key,id));
    };
  }
  function home(){
    const cards=[
      ['planning','Plan a project','Build a budget, submit a proposal and review changes with or without grant funding.','Planning desk'],
      ['history','Trace a decision','Compare saved submissions, requests for changes and approvals by draft ID.','Version history'],
      ['intake','Request a grant','Choose a partner and an eligible plan to start a request or reopen an existing grant.','Regional grant intake']
    ];
    return '<div class="intro"><div><div class="eyebrow">OneSight Foundation</div><h1>Grants &amp; activities</h1></div><span class="mode">'+icon('lock')+'Caspio access</span></div>'+
      '<section class="hero"><div class="hero-copy"><div class="kicker">Grants desk · Demo records</div><h2>Follow a grant from request to invoice</h2><p>Find a request, check the agreement or trace the evidence behind an invoice.</p>'+
      launch(pages.desk,'','Open grants desk','btn white')+' <a class="btn white" href="'+path('management')+'">Management dashboard'+icon('dashboard')+'</a></div><div class="art" aria-hidden="true"></div></section>'+
      '<div class="section-heading"><h2>Regional planning · Demo only</h2>'+(cards.some(([key])=>!isEmbedded(pages[key],''))?'<span class="hint">'+icon('external')+' Opens in Caspio</span>':'')+'</div>'+
      '<div class="cards">'+cards.map(([key,title,description,label])=>'<section class="tile panel"><div class="tile-icon">'+icon(pages[key].icon)+'</div><h3>'+title+'</h3><p>'+description+'</p>'+launch(pages[key],'',label,'go')+'</section>').join('')+'</div>'+
      '<div class="section-heading"><h2>October 2026 portfolio</h2></div>'+
      '<section class="panel tile"><h3>Optimy snapshot</h3><p>Review outstanding items or search all applications in the monthly report.</p><div class="report-tools">'+launch({key:'october'},'','Review follow-ups','btn')+launch(pages.portfolio,'','Open portfolio','btn')+'</div></section>'+
      finder(pages.overview,'');
  }
  function recordMenu(p,id){
    return '<nav class="tabs" aria-label="Grant sections">'+Object.values(pages).filter(x=>x.record).map(x=>'<a href="'+href(x,id)+'"'+(x===p?' aria-current="page"':'')+'>'+icon(x.icon)+x.title+'</a>').join('')+'</nav>';
  }
  function page(p,id){
    const dest=selected(p);
    const crumb='<div class="intro"><div><div class="eyebrow">'+p.section+'</div><h1>'+p.title+'</h1></div>'+(p.record?'<a class="btn" href="'+href(pages.desk)+'">'+icon('back')+'Grants desk</a>':'')+'</div>';
    if(!dest) return crumb+'<p class="intro-note">'+p.description+'</p>'+finder(p,'')+
      '<div class="footnote">'+icon('info')+'<span>Need the grant ID? '+launch(pages.desk,'','Find it in the grants desk','go')+'</span></div>';
    const context=p.key==='evidence'?'<div class="context">Grant <strong>'+id+'</strong> Invoice <strong>'+here.invoice+'</strong><a href="'+href(pages.invoices,id)+'">Back to invoices</a></div>'+recordMenu(pages.invoices,id):p.record?'<div class="context">Grant <strong>'+id+'</strong><a href="'+href(p)+'">Change grant</a></div>'+recordMenu(p,id):'';
    if(dest.embed && (p===pages.planning||p===pages.proposal)){
      const desk=p===pages.planning;
      return crumb+'<div class="report-tools"><span>'+p.description+'</span>'+
        launch(desk?pages.history:pages.planning,'',desk?'Version history':'Planning desk','go')+
        '<a class="go" target="_blank" rel="noopener noreferrer" href="'+dest.direct+'">Open full screen'+icon('external')+'</a></div>'+
        '<iframe class="panel" title="'+p.title+'" style="display:block;width:100%;height:max(75vh,680px)" src="'+dest.direct+'"></iframe>'+
        '<p class="footnote">If sign-in stalls, return here and <a href="'+href(p)+'">reload this page</a>. Unsaved edits will be lost.</p>';
    }
    if(dest.embed){
      const note=p===pages.history||p===pages.intake?p.description:isDashboard(p)?(p.key==='management'?'Live register · Demo grants':'October 2026 · Optimy snapshot'):p.key==='evidence'?'Routing authorization and payment are separate.':p===pages.portfolio?'October 2026 snapshot · Optimy project IDs':p===pages.desk?'Demo requests · Select a grant ID to open its overview.':'';
      const heading=p===pages.overview?'<div class="intro"><div><div class="eyebrow">Demo grant</div><h1>'+id+'</h1></div><a class="btn" href="'+href(pages.desk)+'">'+icon('back')+'Grants desk</a></div>'+recordMenu(p,id):crumb+context;
      const tools=note?'<span>'+note+'</span>':'<a class="go" href="'+href(p)+'">Change grant</a>';
      const extra=isDashboard(p)?window.GrantDashboard.header(p.key):'';
      return '<div class="report-'+p.key+'">'+heading+extra+'<div class="report-tools">'+tools+'<a class="go" target="_blank" rel="noopener noreferrer" href="'+dest.direct.replaceAll('&','&amp;')+'">Open in Caspio'+icon('external')+'</a></div>'+
        '<section class="dp panel" aria-label="'+p.title+'"><p id="dp-state" role="status">Opening Caspio…</p><div id="dp-root" class="datapage-container"></div>'+
        '<p id="dp-login" class="intro-note" hidden>After signing in, return to this tab if the sign-in screen stays blank. If Login is still here, <button type="button" class="go" id="dp-refresh">refresh this report</button>.</p></section></div>';
    }
    return crumb+'<p>Open the test link on WMS to load this report.</p>';
  }
  function watchLoginReturn(container){
    // Caspio owns the sign-in window. Only retry the original URL after the
    // user has actually opened Login and left this report.
    let pending=false,away=false,reloading=false,retry;
    function reload(){
      if(reloading)return;
      reloading=true;
      clearTimeout(retry);
      location.reload();
    }
    container.addEventListener('click',event=>{
      if(!event.target.closest('.cbLoginButton'))return;
      clearTimeout(retry);
      pending=true;
      away=false;
    },true);
    function leave(){
      if(!pending)return;
      clearTimeout(retry);
      away=true;
    }
    function resume(){
      if(!pending||!away||document.hidden)return;
      away=false;
      // Give the embedded page time to finish its own sign-in callback.
      retry=setTimeout(()=>{
        if(document.hidden){leave();return}
        pending=false;
        if(container.querySelector('.cbLoginButton'))reload();
      },900);
    }
    document.addEventListener('visibilitychange',()=>document.hidden?leave():resume());
    window.addEventListener('blur',leave);
    window.addEventListener('focus',resume);
    window.addEventListener('pageshow',event=>{if(event.persisted)reload()});
    $('dp-refresh').onclick=reload;
  }
  function mount(p,id){
    const dest=selected(p);
    if(!dest?.embed||p===pages.planning||p===pages.proposal)return;
    const container=$('dp-root'),state=$('dp-state');
    const script=document.createElement('script');
    let finished=false;
    watchLoginReturn(container);
    // Caspio emits root-relative /dp/ links on every search. Resolve the known record
    // destinations before clicks, including middle clicks and keyboard navigation.
    function syncReport(){
      $('dp-login').hidden=!container.querySelector('.cbLoginButton');
      if(p===pages.desk||p===pages.management){
        for(const label of container.querySelectorAll('strong')){
          const hint=label.nextSibling;
          if(label.textContent==='Grant register' && hint?.nodeType===3 && hint.data.includes('open its overview in a new tab.')){
            hint.data=hint.data.replace('open its overview in a new tab.','open its overview here.');
          }
        }
      }
      if(p.record||p===pages.intake||p===pages.desk||p===pages.management){
        for(const a of container.querySelectorAll('a[href]:not([download]):not([onclick])')){
          const next=internal(a.getAttribute('href'),p.key,id);
          if(!next)continue;
          const dest=route(next.split('?')[1]||'');
          if(!dest || (p===pages.intake ? ![pages.overview,pages.desk,pages.proposal].includes(dest.p) : p===pages.desk||p===pages.management ? dest.p!==pages.overview :
             !dest.p.record||dest.id!==id))continue;
          if(a.target && a.target!=='_blank' && a.target!=='_self')continue;
          a.setAttribute('href',next);
          a.target='_self';
        }
      }
      if(isDashboard(p))window.GrantDashboard.update(container,p.key);
      done();
    }
    const observer=new MutationObserver(syncReport);
    const timer=setTimeout(()=>fail('The DataPage is taking longer than expected. Check access in Caspio or reload this page.'),20000);
    function done(){
      if(finished || !container.querySelector('form,table,iframe,button,input,[role="alert"],.cbLoginButton,.cbResultSetTable,.cbFormTable'))return;
      finished=true;clearTimeout(timer);state.hidden=true;
    }
    function fail(message){
      if(finished)return;
      state.hidden=false;state.textContent=message+' ';
      const retry=document.createElement('button');retry.textContent='Reload';retry.type='button';retry.className='btn';retry.onclick=()=>location.reload();state.appendChild(retry);
    }
    observer.observe(container,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});
    // Preserve user intent for keyboard modifiers, downloads and links with unrelated actions.
    container.addEventListener('click',e=>{
      if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      const link=e.target.closest('a[href]');
      if(!link||link.hasAttribute('download')||link.hasAttribute('onclick'))return;
      const next=internal(link.getAttribute('href'),p.key,id);
      // Caspio renders the desk's ordinary grant links with target="_blank".
      if(link.target&&link.target!=='_self'&&!(link.target==='_blank'&&p===pages.desk&&next?.startsWith(path('overview')+'&GrantID=')))return;
      if(next){ e.preventDefault();location.assign(next) }
    });
    script.onerror=()=>{clearTimeout(timer);observer.disconnect();fail('Caspio could not load the DataPage. Confirm its deployment and access settings.')};
    script.onload=done;script.src=dest.href;container.appendChild(script);
  }
  sidebar();
  document.title=(current?.title||'Invalid link')+' · OneSight Grants & Activities';
  $('main').innerHTML=!current?'<section class="panel launch"><div><h1>Check this link</h1><p>The page or grant ID is invalid. No record was requested.</p><a class="btn primary" href="index.html">Return home</a></div></section>':
    current===pages.home?home():page(current,grant);
  bindFinder();
  if(current&&current!==pages.home)mount(current,grant);
})();
