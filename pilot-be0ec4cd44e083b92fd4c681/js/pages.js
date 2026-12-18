/* Only application-owned routes. No IDs, hosts or deployment state are accepted from URL overrides.
   Add an entry to deployed only after checking the protected page on the intended HTTPS origin. */
(function (global) {
  'use strict';
  const origin = 'https://c2ect483.caspio.com';
  const deploymentOrigin='https://apps.onesightclinics.org';
  const financeEnabled=true, evidenceKey='97594000ca8de2d963c34bf5b2d8', octoberKey='975940000dea628590b94ebb91f6';
  const allowed=['https://wms.onesightclinics.org','http://127.0.0.1:48931'].includes(global.location.origin)
    && ['/pilot-be0ec4cd44e083b92fd4c681/','/pilot-be0ec4cd44e083b92fd4c681/index.html'].includes(global.location.pathname);
  const routes = {
    home:       ['Workspace', 'Home', 'dashboard', '', ''],
    portfolio:  ['Workspace', 'Grant portfolio', 'layers', '975940006784b64d5162421c9f73',
      'Search the October 2026 snapshot by project, partner, region or Optimy status. Use the Optimy ID here. The grant finder uses a separate internal ID.'],
    planning:   ['Planning', 'Planning desk', 'calendar', '975940002edf3f088dc74096b581',
      'Choose New proposal to save a practice submission. Changes to built-in examples reset on refresh.'],
    history:    ['Planning', 'Version history', 'layers', '975940000405a29438384dc7bc4b',
      'Search by draft ID or title. Each row is a saved version. Read amounts in the listed currency.'],
    proposal:   ['Planning', 'Proposal worksheet', 'purchase', '975940007fb2fd8c108f49fa8f51',
      'Download a working copy here. To save and review proposals in Caspio, use the planning desk.'],
    desk:       ['Grants', 'Grants desk', 'inbox', '97594000f10920f58af94f769d37',
      'Search requests by reference, stage or owner. Select a grant in the register to see its agreement and invoices.'],
    intake:     ['Grants', 'Regional grant intake', 'plus', '975940006624d6a7d4ea4f6fbdd0',
      'Use demo data only. Choose a submitted plan with a partner. Practice approvals do not create grant requests.'],
    overview:   ['Grants', 'Grant overview', 'eye', '97594000fc31ab1767eb4e4981ac',
      'Review the selected grant, its project, partner and funding decision.', true],
    agreement:  ['Grants', 'Agreement readiness', 'orders', '9759400098bb2a1613d047119a6d',
      'Check the recorded decision, agreement terms and milestones for this grant.', true],
    invoices:   ['Finance', 'Grant invoices', 'receipt', '97594000481db3260e0647cba9fd',
      'Select an invoice to inspect its supporting evidence. Authorization to route an invoice does not confirm payment.', true]
  };
  const evidence={key:'evidence',section:'Finance',title:'Invoice evidence',id:evidenceKey,record:true,description:'Review evidence for this grant and invoice only.'};
  const october={key:'october',section:'Workspace',title:'Management dashboard',id:octoberKey||routes.portfolio[3],description:'Review October follow-ups.'};
  routes.management=['Workspace','Management dashboard','dashboard',routes.desk[3],'Review the grant register and the October snapshot separately.'];
  const pages = Object.freeze(Object.fromEntries(Object.entries(routes).map(([key,[section,title,icon,id,description,record=false]]) =>
    [key,Object.freeze({key,section,title,icon,id,description,record})])));
  const validID = id => typeof id==='string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id);
  const get = key => key==='evidence'?evidence:key==='october'?october:Object.hasOwn(pages,key) ? pages[key] : null;
  function route(search) {
    const params = new URLSearchParams(search);
    if ([...params.keys()].some(k=>!['page','GrantID','InvoiceID'].includes(k))) return null;
    const keys=params.getAll('page'), ids=params.getAll('GrantID');
    const p=get(keys.length ? keys[0] : 'home');
    if (!p || keys.length>1 || ids.length>1 || (ids.length && (!p.record || !validID(ids[0])))) return null;
    const invoices=params.getAll('InvoiceID');
    if(p===evidence ? ids.length!==1||invoices.length!==1||!validID(invoices[0]) : invoices.length) return null;
    return {p,id:ids[0]||'',invoice:invoices[0]||''};
  }
  function path(key,id='',invoice='') {
    const p=get(key);
    if (!p || (id && (!p.record || !validID(id)))) throw Error('Invalid route');
    const params=new URLSearchParams({page:key});
    if(id) params.set('GrantID',id);
    if(p===evidence ? !id||!validID(invoice) : invoice)throw Error('Invalid invoice route');
    if(invoice)params.set('InvoiceID',invoice);
    return key==='home' ? 'index.html' : 'index.html?'+params.toString();
  }
  function target(key,id='',siteOrigin=global.location.origin,config,invoice='') {
    const p=get(key);
    if(!p?.id || (p.record ? !validID(id) : !!id) || (p===evidence ? !validID(invoice) : !!invoice)) return null;
    if(!allowed || siteOrigin!==global.location.origin)return {embed:false};
    const base=deploymentOrigin+'/dp/'+p.id;
    const q=(p.record?'?GrantID='+encodeURIComponent(id):'')+(invoice?'&InvoiceID='+encodeURIComponent(invoice):'');
    return {embed:true,href:base+'/emb'+q,direct:base+q};
  }
  // Preserve Caspio's own navigation for actions, login, logout, unknown pages and extra parameters.
  function internal(href,from='',grant='') {
    let u;
    try { u=new URL(href,origin+'/'); } catch { return null; }
    if (![origin,deploymentOrigin].includes(u.origin) || u.hash || u.username || u.password) return null;
    const p=[...Object.values(pages),evidence].find(p=>p.id && u.pathname==='/dp/'+p.id);
    if(!p || [...u.searchParams.keys()].some(k=>!['cbUI','cbResetParam','GrantID','InvoiceID'].includes(k))) return null;
    for(const k of ['cbUI','cbResetParam']){
      const values=u.searchParams.getAll(k);
      if(values.length>1 || (values.length && values[0]!=='1'))return null;
    }
    const ids=u.searchParams.getAll('GrantID');
    if (p.record ? ids.length!==1 || !validID(ids[0]) : ids.length) return null;
    const invoices=u.searchParams.getAll('InvoiceID');
    if(p===evidence)return allowed&&from==='invoices'&&ids[0]===grant&&invoices.length===1&&validID(invoices[0])?path('evidence',grant,invoices[0]):null;
    if(invoices.length || (grant && p.record && ids[0]!==grant))return null;
    if(!allowed || !target(p.key,ids[0])?.embed)return null;
    if(from==='intake'&&!grant&&['overview','desk','proposal'].includes(p.key))return path(p.key,ids[0]);
    if(['desk','management'].includes(from) ? p!==pages.overview || grant :
      !['overview','agreement','invoices','evidence'].includes(from) || !p.record || ids[0]!==grant)return null;
    return path(p.key,ids[0]);
  }
  global.GrantSite=Object.freeze({pages,validID,route,path,target,internal,financeEnabled,hasOctober:!!octoberKey});
})(window);
