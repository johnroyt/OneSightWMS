// Summaries live only in the current authenticated report document.
(function(){
'use strict';
const {path,validID,hasOctober}=window.GrantSite;
const txt=x=>String(x??'').replace(/\s+/g,' ').trim();
const esc=x=>String(x??'').replace(/[<>"'&]/g,s=>'&#'+s.charCodeAt(0)+';');
const dollars=x=>x===null?'Unknown':(x/100).toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:x%100?2:0});
const money=x=>{
 if(!x)return null;
 if(!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(x))throw Error('amount');
 const value=Math.round(Number(x.replaceAll(',',''))*100);
 if(!Number.isSafeInteger(value))throw Error('amount');
 return value;
};
function header(key){
 const tab=(k,label)=>'<a href="'+path(k)+'"'+(k===key?' aria-current="page"':'')+'>'+label+'</a>';
 return '<nav class="tabs mg-switch" aria-label="Management views">'+tab('management','Grant operations')+tab('october','October follow-up')+'</nav><div id="mg-view"></div>';
}
function cell(c){
 if(!c.querySelector?.('.cbResultSetLabel'))return txt(c.textContent);
 const copy=c.cloneNode(true);
 for(const label of copy.querySelectorAll('.cbResultSetLabel'))label.remove();
 return txt(copy.textContent);
}
function parse(table){
 const rows=Array.from(table.rows,r=>Array.from(r.cells,cell));
 const columns=['grant id','grant reference','internal stage (demo)','owner id','fund id','currency','requested','awarded','requested on'];
 const first=rows.findIndex(r=>columns.every((k,i)=>r[i]?.toLowerCase()===k));
 if(first<0)throw Error('columns');
 const list=rows.slice(first+1).filter(r=>r.length>=columns.length).map(([id,ref,stage,owner,fund,ccy,request,award])=>{
  if(!validID(id)||(ccy&&!/^[A-Z]{3}$/.test(ccy)))throw Error('row');
  return {id,ref,stage:stage||'Unspecified',owner:owner||'Unassigned',ccy,request:money(request),award:money(award)};
 });
 if(!list.length||new Set(list.map(x=>x.id)).size!==list.length)throw Error('rows');
 return list;
}
function summary(list){
 const currencies=[...new Set(list.map(x=>x.ccy).filter(Boolean))].sort();
 const amounts=currencies.map(code=>{
  const rows=list.filter(x=>x.ccy===code);
  const total=k=>{const v=rows.map(x=>x[k]).filter(x=>x!==null);return v.length?v.reduce((a,b)=>a+b,0):null};
  return {code,requested:total('request'),awarded:total('award'),known:rows.filter(x=>x.award!==null).length,n:rows.length};
 });
 return {amounts,count:list.length,awards:list.filter(x=>x.award!==null).length,missing:list.filter(x=>x.request===null).length,noCurrency:list.filter(x=>!x.ccy).length};
}
function render(host,rows){
 let filter='all',owner='';
 const groups=[...new Set(rows.map(x=>x.owner))].sort();
 const route=(x,k,label)=>{
  const dest=window.GrantSite.target(k,x.id);
  return '<a href="'+esc(path(k,x.id))+'">'+label+'</a>';
 };
 const display=(ccy,value)=>value===null?'Unknown':(ccy?esc(ccy)+' ':'')+dollars(value);
 host.innerHTML='<div class="mg-head"><div><div class="eyebrow">Caspio · Demo records</div><h2>Grant operations</h2></div><label>Owner <select id="mg-owner"><option value="">All owners</option>'+groups.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label></div><div id="mg-summary"></div>';
 const box=host.querySelector('#mg-summary');
 function draw(){
  const base=rows.filter(x=>!owner||owner===x.owner),s=summary(base);
  const stages=[...new Set(base.map(x=>x.stage))].sort();
  const match=x=>filter==='all'||(filter==='missing'?x.request===null:filter==='award'?x.award!==null:filter==='stage-'+x.stage);
  const view=base.filter(match);
  const card=(k,title,n,sub)=>'<button type="button" data-mg="'+esc(k)+'" aria-pressed="'+(filter===k)+'"><span>'+title+'</span><strong>'+n+'</strong><small>'+sub+'</small></button>';
  const bars=stages.map(stage=>{
   const n=base.filter(x=>x.stage===stage).length;
   return '<button type="button" class="mg-bar" data-mg="stage-'+esc(stage)+'" aria-pressed="'+(filter==='stage-'+stage)+'"><span>'+esc(stage)+'</span><span class="mg-track"><i style="width:'+100*n/base.length+'%"></i></span><b>'+n+'</b></button>';
  }).join('');
  const funds=s.amounts.map(x=>'<tr><th>'+x.code+'</th><td>'+dollars(x.requested)+'</td><td>'+dollars(x.awarded)+'</td><td>'+x.known+' / '+x.n+'</td></tr>').join('');
  const queue=view.map(x=>'<tr><th>'+route(x,'overview',esc(x.ref||x.id))+'<small>'+esc(x.id)+'</small></th><td>'+esc(x.owner)+'</td><td><span class="mg-chip">'+esc(x.stage)+'</span></td><td>'+display(x.ccy,x.request)+'</td><td>'+display(x.ccy,x.award)+'</td><td>'+route(x,'agreement','Agreement')+' &nbsp; '+route(x,'invoices','Invoices')+'</td></tr>').join('');
  box.innerHTML='<div class="mg-stats">'+card('all','Requests',s.count,'In this selection')+card('award','Award recorded',s.awards,'Amount on file')+card('missing','Missing request amount',s.missing,'Review before comparing')+'</div>'+
   '<div class="mg-grid"><section class="panel"><h3>Internal stage</h3>'+bars+'</section><section class="panel"><h3>Amounts by currency</h3><table><thead><tr><th>Currency</th><th>Requested</th><th>Awarded</th><th>With award</th></tr></thead><tbody>'+funds+'</tbody></table><small>Only known amounts are included. '+(s.noCurrency?s.noCurrency+' missing currency. ':'')+'Awards do not confirm payment.</small></section></div>'+
   '<section class="panel mg-queue"><div class="mg-head"><h3 aria-live="polite">Review queue · '+view.length+' of '+s.count+'</h3><button type="button" class="go" data-mg="all">Show all</button></div><table><thead><tr><th>Reference</th><th>Owner</th><th>Stage</th><th>Requested</th><th>Awarded</th><th>Review</th></tr></thead><tbody>'+queue+'</tbody></table>'+(!queue?'<p>No requests in this selection.</p>':'')+'</section>'+
   '<p class="intro-note">Based on the current Caspio results below. Owner changes the summaries. Select a count or stage to narrow the queue.</p>';
  for(const table of box.querySelectorAll('table')){
   const labels=Array.from(table.tHead.rows[0].cells,c=>c.textContent);
   for(const c of table.querySelectorAll('tbody td'))c.dataset.label=labels[c.cellIndex];
  }
 }
 host.querySelector('#mg-owner').onchange=e=>{owner=e.target.value;filter='all';draw()};
 box.onclick=e=>{const b=e.target.closest('button[data-mg]');if(!b)return;filter=b.dataset.mg;draw();[...box.querySelectorAll('[data-mg]')].find(x=>x.dataset.mg===filter)?.focus({preventScroll:true})};
 draw();
}
let last='';
function update(container,key){
 const view=document.getElementById('mg-view');
 if(!view)return;
 const clear=()=>{last='';view.replaceChildren()};
 if(container.querySelector('.cbLoginButton')||!container.innerText.trim()){clear();return}
 const matrix=[...container.querySelectorAll('table')].find(t=>[...t.rows].some(r=>/^(grant id|optimy id)$/i.test(txt(r.cells[0]?.textContent))));
 if(!matrix){
  clear();
  if(/No records found/i.test(container.innerText)){
   view.innerHTML='<section class="panel mg-empty"><h2>'+(key==='october'?'No October rows returned':'No matching requests')+'</h2><p>'+(key==='october'?'Check the report filters and the October import. Follow-up counts and budgets stay hidden until the full selection is verified.':'Clear the search filters in the register below.')+'</p></section>';
  }
  return;
 }
 const fingerprint=key+matrix.innerText+container.innerText.slice(-110);
 if(last===fingerprint&&view.childElementCount)return;
 clear();last=fingerprint;
 if(key==='october'){
  const slot=document.createElement('div');view.appendChild(slot);
  if(hasOctober)window.GDManagementOctober.mount(slot,matrix,cell);
  else slot.textContent='Showing the portfolio search. The dedicated October follow-up report is pending. Totals are withheld.';
  return;
 }
 try{
  const rows=parse(matrix),count=container.innerText.replace(/,/g,'').match(/Records?\s+(\d+)\s*[-–]\s*(\d+)\s+of\s+(\d+)/i);
  if(!count||+count[1]!==1||+count[2]!==rows.length||+count[3]!==rows.length)throw Error('pagination');
  render(view,rows);
 }catch{
  view.textContent='Summary unavailable. Use the register below and narrow the search to one complete page of results.';
 }
}
window.GrantDashboard=Object.freeze({header,update,parse,summary});
})();
