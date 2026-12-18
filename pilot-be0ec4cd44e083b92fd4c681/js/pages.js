/* Only application-owned routes. No IDs, hosts or deployment state are accepted from URL overrides.
   Add an entry to deployed only after checking the protected page on the intended HTTPS origin. */
(function (global) {
  'use strict';
  const origin = 'https://c2ect483.caspio.com';
  const deploymentOrigin='https://apps.onesightclinics.org';
  const allowed=['https://wms.onesightclinics.org','http://127.0.0.1:48931'].includes(global.location.origin)
    && ['/pilot-be0ec4cd44e083b92fd4c681/','/pilot-be0ec4cd44e083b92fd4c681/index.html'].includes(global.location.pathname);
  const routes = {
    home:       ['Workspace', 'Home', 'dashboard', '', ''],
    portfolio:  ['Workspace', 'Grant portfolio', 'layers', '975940006784b64d5162421c9f73',
      'Search the October 2026 snapshot by project, partner, region or Optimy status. Use the Optimy ID here. The grant finder uses a separate internal ID.'],
    desk:       ['Grants', 'Grants desk', 'inbox', '97594000f10920f58af94f769d37',
      'Search requests by reference, stage or owner. Select a grant in the register to review the project and funding decision.'],
    overview:   ['Grants', 'Grant overview', 'eye', '97594000fc31ab1767eb4e4981ac',
      'Review the selected grant, its project, partner and funding decision.', true],
  };
  routes.management=['Workspace','Management dashboard','dashboard',routes.desk[3],'Review the grant register and the October snapshot separately.'];
  const pages = Object.freeze(Object.fromEntries(Object.entries(routes).map(([key,[section,title,icon,id,description,record=false]]) =>
    [key,Object.freeze({key,section,title,icon,id,description,record})])));
  const validID = id => typeof id==='string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id);
  const get = key => Object.hasOwn(pages,key) ? pages[key] : null;
  function route(search) {
    const params = new URLSearchParams(search);
    if ([...params.keys()].some(k=>!['page','GrantID'].includes(k))) return null;
    const keys=params.getAll('page'), ids=params.getAll('GrantID');
    const p=get(keys.length ? keys[0] : 'home');
    if (!p || keys.length>1 || ids.length>1 || (ids.length && (!p.record || !validID(ids[0])))) return null;
    return {p,id:ids[0]||''};
  }
  function path(key,id='') {
    const p=get(key);
    if (!p || (id && (!p.record || !validID(id)))) throw Error('Invalid route');
    const params=new URLSearchParams({page:key});
    if(id) params.set('GrantID',id);
    return key==='home' ? 'index.html' : 'index.html?'+params.toString();
  }
  function target(key,id='') {
    const p=get(key);
    if(!p?.id || (p.record ? !validID(id) : !!id)) return null;
    if(!allowed)return {embed:false};
    const base=deploymentOrigin+'/dp/'+p.id;
    const q=p.record?'?GrantID='+encodeURIComponent(id):'';
    return {embed:true,href:base+'/emb'+q,direct:base+q};
  }
  // Preserve Caspio's own navigation for actions, login, logout, unknown pages and extra parameters.
  function internal(href,from='',grant='') {
    let u;
    try { u=new URL(href,origin+'/'); } catch { return null; }
    if (![origin,deploymentOrigin].includes(u.origin) || u.hash || u.username || u.password) return null;
    const p=Object.values(pages).find(p=>p.id && u.pathname==='/dp/'+p.id);
    if(!p || [...u.searchParams.keys()].some(k=>!['cbUI','cbResetParam','GrantID'].includes(k))) return null;
    for(const k of ['cbUI','cbResetParam']){
      const values=u.searchParams.getAll(k);
      if(values.length>1 || (values.length && values[0]!=='1'))return null;
    }
    const ids=u.searchParams.getAll('GrantID');
    if (p.record ? ids.length!==1 || !validID(ids[0]) : ids.length) return null;
    if (!allowed || p!==pages.overview || !['desk','management'].includes(from) || grant) return null;
    return path(p.key,ids[0]);
  }
  global.GrantSite=Object.freeze({pages,validID,route,path,target,internal});
})(window);
