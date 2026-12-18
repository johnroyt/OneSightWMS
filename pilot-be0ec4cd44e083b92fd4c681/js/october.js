/* GD portfolio renderer. Use only inside the restricted October report after checking
   its saved markup. Call with a dedicated empty container and the native results table.
   Refuse to render unverified or partial data. Never remove the source report. */
(function(global){
'use strict';
const columns=["Optimy ID","Project","Region","Country","Partner","Optimy status","Start date","End date","Currency","Approved budget","Second ID","Source row"],expected='8c928e6cd76b4e0220a4881267f4cdfbf71daeac454cdbc1d339da95f34cdc53';
function halt(ok){if(!ok)throw Error('Incomplete or changed October report. Check filters, native fields and the full export before using totals.')}
const trim=s=>String(s??'').replace(/\s+/g,' ').trim();
function readDate(x){
 if(!x)return '';
 const s=x.replace(/(?: 12:00:00 AM|[ T]00:00:00(?:\.0+)?)$/i,'');
 const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 const iso=m?m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0'):s;
 halt(/^\d{4}-\d\d-\d\d$/.test(iso)&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso);
 return iso
}
function cents(x){
 if(x==='')return null;
 halt(/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d\d?)?$/.test(x));
 const c=Math.round(+x.replaceAll(',','')*100);halt(Number.isSafeInteger(c));return c
}
async function collect(table,readCell=c=>trim(c.textContent)){
 halt(table&&table.rows);
 const rr=Array.from(table.rows).map(r=>Array.from(r.cells,readCell));
 const idx=rr.findIndex(r=>columns.every((s,i)=>r[i]?.toLowerCase()===s.toLowerCase()));
 halt(idx>=0);
 const rows=rr.slice(idx+1).filter(r=>r.length>=columns.length);halt(rows.length>0);
 const grants=rows.map(([id,title,region,country,partner,stage,start,end,ccy,cost,second,row])=>({
 id,title:title||'Untitled application',region:region||'Unspecified',partner:partner||null,ccy:ccy||null,cost:cents(cost),start:readDate(start),end:readDate(end),second:second||null,country:country||null,row:Number(row),stage
 }));
 halt(new Set(grants.map(x=>x.id)).size===rows.length&&new Set(grants.map(x=>x.row)).size===rows.length);
 grants.sort((a,b)=>a.row-b.row);
 const raw=new TextEncoder().encode(JSON.stringify(grants));
 const digest=Array.from(new Uint8Array(await global.crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 halt(digest===expected);return grants
}
function draw(host,grants){
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="\u003cstyle\u003e\n:host{--ink:#122f45;--quiet:#52697a;--line:#dce5eb;--green:#007566;--light:#e8f6f2;--paper:#f3f6f8;--amber:#9d490e}\n*{box-sizing:border-box}:host{display:block;margin:0;color:var(--ink);font:14px/1.45 \"Segoe UI\",Arial,sans-serif;background:var(--paper);font-variant-numeric:tabular-nums}\nmain,.frame{width:min(1390px,93%);margin:auto}header{background:#102f43;color:white}\n.flex,.nav,.group{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.flex,.nav{justify-content:space-between}\n.nav{min-height:68px}.brand{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:650;letter-spacing:-.3px}\nbutton,select,input{color:inherit;font:inherit}button{cursor:pointer;background:none;border:none;text-align:left}button:disabled{opacity:.42;cursor:default}\nbutton:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid #ef9b32;outline-offset:2px}\nnav{align-self:stretch;display:flex;gap:20px}nav button{font-weight:600;color:#c2d3de;border-bottom:3px solid transparent;padding:4px 6px 0}nav button[aria-pressed=true]{color:white;border-color:#65dcc1}\n.private{font-size:12px;color:#cfdee6;display:flex;align-items:center;gap:7px}\nh1,h2,h3,p{margin:0}h1{letter-spacing:-1px;font-weight:670;font-size:clamp(25px,2.3vw,35px)}h2{font-size:18px;letter-spacing:-.38px;font-weight:650}h3{font-size:15px}\n.lead{padding:25px 0 19px}.muted,.lead p,footer{color:var(--quiet);font-size:13px}.lead p{font-size:14px;margin-top:3px}\nselect,input,.btn{border:1px solid #cbd8e0;border-radius:7px;background:white;font-size:13px;padding:9px 11px;max-width:100%;min-height:38px}.btn,select{font-weight:600}.btn:hover:not(:disabled),select:hover{border-color:var(--green);color:var(--green)}\n.primary{color:white;background:var(--green);border-color:var(--green)}.primary:hover:not(:disabled){color:white;background:#00594f}label{display:block;color:var(--quiet);font-weight:600;font-size:12px}label select{display:block;margin-top:4px;color:var(--ink)}\n.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}\n.card,section{border-radius:12px;border:1px solid var(--line);background:white;box-shadow:0 2px 3px #102f4304}\n.card{padding:16px 19px;position:relative;transition:.12s}.card:hover,.card.active{border-color:var(--green);box-shadow:inset 0 0 0 1px var(--green)}\n.card .cap{font-weight:620;font-size:14px}.card b{display:block;font-weight:650;font-size:33px;letter-spacing:-1px;line-height:1.25;margin:3px 0}\n.card .minor{font-size:12px;color:var(--quiet)}.card .icon{position:absolute;top:16px;right:16px;padding:8px;color:var(--green);background:var(--light);display:grid;place-items:center;border-radius:10px}\n.card:nth-child(2) .icon{color:var(--amber);background:#fff1dd}.card:nth-child(3) .icon{color:#3e60ac;background:#eff3ff}.card:nth-child(4) .icon{color:#674596;background:#f3effa}\n.duo{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(340px,1fr);gap:16px;margin:16px 0}section{padding:19px 21px;min-width:0}\n#legend{display:flex;gap:14px;flex-wrap:wrap;margin:9px 0 13px}#legend button{font-size:12px;color:var(--quiet);padding:0}\n.dot{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px}.chartline{display:grid;grid-template-columns:142px 1fr 30px;align-items:center;gap:11px;min-height:30px}\n.chartline\u003ebutton{padding:3px 0;font-size:13px}.chartline\u003ebutton:last-child{font-weight:650;text-align:right}.chartline\u003ebutton:hover,#legend button:hover,.link:hover{text-decoration:underline}\n.track{display:flex;background:#eff3f5;border-radius:4px;height:15px}.segment{min-width:2px;padding:0;display:grid;place-items:center;font-size:10px;font-weight:650;color:white;height:100%;border-right:1px solid white}.segment:hover{filter:brightness(.84)}.segment:first-child{border-radius:4px 0 0 4px}.segment:last-child{border-radius:0 4px 4px 0}\n#funds{margin:10px 0}.amount{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--line);padding:9px 0;font-size:13px}.amount strong{font-weight:650;font-size:21px;letter-spacing:-.45px}.amount strong span{font-size:13px;color:var(--quiet);margin-right:8px}\n.callout{font-size:13px;color:#774112;background:#fff6e9;margin-top:10px;padding:11px 12px;border-radius:7px;display:block;width:100%}.callout:hover{background:#ffedd2}.callout strong{display:block;margin-bottom:2px}.small{font-size:12px;color:var(--quiet)}#fundnote{margin-top:6px}\n#register{padding:0;overflow:hidden}.regtop{padding:17px 20px 12px}.tools{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.tools input{flex:1;min-width:155px}.link{padding:0;color:var(--green);font-weight:650;font-size:13px}\ntable{width:100%;border-collapse:collapse;min-width:880px;text-align:left;font-size:13px}.scroll{overflow:auto}th,td{padding:11px 15px;vertical-align:middle;border-bottom:1px solid #e5ebee}th{font-size:11px;color:#4c6376;letter-spacing:.6px;text-transform:uppercase;background:#f6f8fa}td:first-child,th:first-child{padding-left:20px;width:30%}td:last-child,th:last-child{padding-right:20px}td{overflow-wrap:anywhere}td .small{display:block;margin-top:3px}tr:hover td{background:#f7fbfa}td:nth-child(5),th:nth-child(5){text-align:right;white-space:nowrap}td:nth-child(6){width:20%}td:nth-child(4){white-space:nowrap}\n.pill{padding:4px 8px;border-radius:5px;font-size:12px;display:inline-block;font-weight:600}.late{color:var(--amber);font-weight:600}\n#pager{padding:12px 20px}.empty{padding:28px;text-align:center}\ndialog{width:min(600px,96vw);max-height:92vh;overflow:auto;position:fixed;color:var(--ink);border:0;border-radius:15px;box-shadow:0 22px 80px #14314738;padding:25px}dialog::backdrop{background:#09253680}\n#detail h2{margin:12px 0 6px;font-size:24px;line-height:1.25}#detail h3{margin:20px 0 6px}#detail p{margin-bottom:9px;overflow-wrap:anywhere}\ndl{margin:10px 0;display:grid;grid-template-columns:36% 64%;font-size:14px}dt,dd{margin:0;padding:9px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}dt{color:var(--quiet)}dd{font-weight:600}\n.advice{background:var(--light);padding:14px;border-radius:8px;margin-top:14px}.advice b{color:var(--green)}.advice ul{margin:6px 0 0;padding-left:20px}.advice li+li{margin-top:6px}\nfooter{margin:16px 0 28px}.footlinks a{color:var(--green);font-weight:600;text-decoration:none}\n[hidden]{display:none!important}\n@media(max-width:1000px){.duo{grid-template-columns:1fr}.stats{grid-template-columns:1fr 1fr}.nav{padding-top:10px}.private{display:none}nav{min-height:52px}}\n@media(max-width:620px){.stats{gap:8px}.card{padding:12px}.card .icon{display:none}.card .cap{font-size:13px}.card b{font-size:27px}.lead{padding:15px 0}.duo{grid-template-columns:minmax(0,1fr)}section{padding:15px}.chartline{grid-template-columns:87px 1fr 24px;gap:6px}.segment{font-size:0}.regtop{padding:13px}.group{gap:8px}.nav{gap:4px}.brand{width:100%}.amount strong{font-size:17px}nav{gap:12px}.tools\u003e*{width:100%}.tools input{flex:auto}}\n@media print{:host{display:block;background:white}main{width:100%}header,.controls,.tools,#pager,dialog,.footlinks,.icon,#legend button:empty{display:none!important}.card,section{box-shadow:none}*{print-color-adjust:exact}table{min-width:0;font-size:10px}.scroll,#register{overflow:visible}th,td{padding:5px!important;white-space:normal!important}.link,.pill,td .small{font-size:10px}.duo{grid-template-columns:1.35fr 1fr}.chartline{grid-template-columns:95px 1fr 22px}.stats{grid-template-columns:repeat(4,1fr)}tr,.card,.duo{break-inside:avoid}}\n\u003c/style\u003e\n\u003cheader\u003e\u003cdiv class=\"frame nav\"\u003e\u003cdiv class=\"brand\"\u003e\u003csvg width=\"40\" height=\"34\" viewBox=\"0 0 44 36\" aria-hidden=\"true\"\u003e\u003cpath d=\"M2 18Q22 -7 42 18Q22 43 2 18Z\" fill=\"none\" stroke=\"#8de1d0\" stroke-width=\"3\"/\u003e\u003ccircle cx=\"22\" cy=\"18\" r=\"7\" fill=\"#fff\"/\u003e\u003ccircle cx=\"24\" cy=\"16\" r=\"3\" fill=\"#108477\"/\u003e\u003c/svg\u003eGrants \u0026amp; activities\u003c/div\u003e\n\u003cnav hidden aria-label=\"Dashboard views\"\u003e\u003cbutton type=\"button\" id=\"portfolio\" aria-pressed=\"true\"\u003eGrant portfolio\u003c/button\u003e\u003cbutton type=\"button\" id=\"planning\" aria-pressed=\"false\"\u003eActivity planning\u003c/button\u003e\u003c/nav\u003e\n\u003cdiv class=\"private\"\u003e\u003csvg width=\"15\" height=\"17\" viewBox=\"0 0 18 20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"\u003e\u003crect x=\"2\" y=\"8\" width=\"14\" height=\"10\" rx=\"2\"/\u003e\u003cpath d=\"M5 8V5a4 4 0 0 1 8 0v3\"/\u003e\u003c/svg\u003eOctober report\u003c/div\u003e\u003c/div\u003e\u003c/header\u003e\n\u003cmain\u003e\u003cdiv class=\"lead flex\"\u003e\u003cdiv\u003e\u003ch1\u003eManagement dashboard\u003c/h1\u003e\u003cp id=\"source\"\u003e\u003c/p\u003e\u003c/div\u003e\u003cdiv class=\"group controls\"\u003e\u003cselect id=\"period\" aria-label=\"Planning period\" hidden\u003e\u003c/select\u003e\u003cselect id=\"region\" aria-label=\"Region\"\u003e\u003c/select\u003e\u003cbutton type=\"button\" class=\"btn\" id=\"reset\"\u003eReset\u003c/button\u003e\u003cbutton type=\"button\" class=\"btn primary\" id=\"print\"\u003ePrint view\u003c/button\u003e\u003c/div\u003e\u003c/div\u003e\n\u003cdiv class=\"stats\" id=\"stats\"\u003e\u003c/div\u003e\n\u003cdiv class=\"duo\"\u003e\u003csection\u003e\u003cdiv class=\"flex\"\u003e\u003ch2 id=\"chartTitle\"\u003e\u003c/h2\u003e\u003cspan class=\"small\"\u003eSelect a bar to see records\u003c/span\u003e\u003c/div\u003e\u003cdiv id=\"legend\"\u003e\u003c/div\u003e\u003cdiv id=\"bars\"\u003e\u003c/div\u003e\u003c/section\u003e\n\u003csection\u003e\u003cdiv class=\"flex\"\u003e\u003ch2 id=\"fundTitle\"\u003e\u003c/h2\u003e\u003cspan class=\"small\" id=\"coverage\"\u003e\u003c/span\u003e\u003c/div\u003e\u003cdiv id=\"funds\"\u003e\u003c/div\u003e\u003cp class=\"small\" id=\"fundnote\"\u003e\u003c/p\u003e\u003cbutton type=\"button\" id=\"gap\" class=\"callout\"\u003e\u003c/button\u003e\u003c/section\u003e\u003c/div\u003e\n\u003csection id=\"register\"\u003e\u003cdiv class=\"regtop\"\u003e\u003cdiv class=\"flex\"\u003e\u003ch2 id=\"regTitle\"\u003e\u003c/h2\u003e\u003cbutton type=\"button\" class=\"link controls\" id=\"all\"\u003eClear list filters\u003c/button\u003e\u003c/div\u003e\n\u003cp id=\"count\" class=\"muted\" aria-live=\"polite\"\u003e\u003c/p\u003e\u003cdiv class=\"tools\"\u003e\u003cinput type=\"search\" id=\"search\" aria-label=\"Find a record\"\u003e\u003cselect id=\"stage\" aria-label=\"Stage\"\u003e\u003c/select\u003e\u003cselect id=\"check\" aria-label=\"Review filter\"\u003e\u003c/select\u003e\u003cselect id=\"order\" aria-label=\"Sort\"\u003e\u003c/select\u003e\u003c/div\u003e\u003c/div\u003e\n\u003cdiv class=\"scroll\"\u003e\u003ctable\u003e\u003cthead id=\"heads\"\u003e\u003c/thead\u003e\u003ctbody id=\"table\"\u003e\u003c/tbody\u003e\u003c/table\u003e\u003c/div\u003e\n\u003cdiv class=\"flex\" id=\"pager\"\u003e\u003cspan class=\"muted\" id=\"pages\"\u003e\u003c/span\u003e\u003cdiv class=\"group\"\u003e\u003cbutton type=\"button\" id=\"prev\" class=\"btn\"\u003ePrevious\u003c/button\u003e\u003cbutton type=\"button\" id=\"next\" class=\"btn\"\u003eNext\u003c/button\u003e\u003c/div\u003e\u003c/div\u003e\u003c/section\u003e\n\u003cfooter class=\"flex\"\u003e\u003cp id=\"foot\"\u003e\u003c/p\u003e\u003c/footer\u003e\u003c/main\u003e\n\u003cdialog id=\"drawer\" aria-labelledby=\"recordTitle\"\u003e\u003cdiv class=\"flex\"\u003e\u003cstrong id=\"detailID\"\u003e\u003c/strong\u003e\u003cbutton type=\"button\" id=\"close\" class=\"btn\"\u003eClose \u00d7\u003c/button\u003e\u003c/div\u003e\u003cdiv id=\"detail\"\u003e\u003c/div\u003e\u003c/dialog\u003e\n";
 const data={grants,plans:[]};
 
const $=id=>root.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const labels=['On Going','Recently Completed (Final Progress Report Pending)','Approved : Contract pending','On Hold'];
const colors=['#087d72','#4166af','#b45b15','#76529d'],light=['#ddf5ef','#e7efff','#fff0da','#f2eafa'];
const fmt=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
const amount=(ccy,n)=>n==null?'Unknown':(ccy?esc(ccy)+' ':'')+fmt(n)+(ccy?'':' · currency missing');
const date=x=>x?new Date(x+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Unknown';
const cutoff='2026-10-31',missing=x=>x.cost==null||!x.ccy,late=x=>x.stage===labels[0]&&x.end&&x.end<=cutoff;
const checkID=x=>x.second!==x.id;
const flagged=x=>late(x)||missing(x)||checkID(x)||!x.partner;
const noProof=x=>x.reviews.some(v=>v.outcome==='Approved'&&!v.reference);
const icons=['M3 4h18v16H3z M3 9h18 M8 10v10','M12 3a9 9 0 1 0 .01 0 M12 7v5l3 2','M5 2h10l4 4v16H5z M9 11h6 M9 15h6 M9 7h2','M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M9 15l2 2 4-4'];
const opts=(arr)=>arr.map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n)+'</option>').join('');
const unique=a=>Array.from(new Set(a)).sort();
let plan=false,base=[],view=[],groups=[],page=0,checks,stages,short,tiles;
const size=10;
function activeQuarter(x,q){
 if(!q)return true;
 if(q==='none')return !x.start||!x.end;
 return !!x.start&&!!x.end&&x.start<='2027-'+['','03-31','06-30','09-30','12-31'][+q]&&x.end>='2027-'+['','01-01','04-01','07-01','10-01'][+q];
}
function setup(on){
 plan=on;const list=plan?data.plans:data.grants;
 stages=plan?['Approved','Pending','Forecast']:labels;
 short=plan?['Approved','Awaiting decision','Forecast']:['Ongoing','Final report pending','Contract pending','On hold'];
 checks=plan?{any:['All routes & checks',()=>true],grant:['Grant route',x=>x.route==='Grant'],local:['Regional only',x=>x.route==='Regional'],gap:['Budget missing',missing],proof:['Decision reference missing',noProof],prior:['Revised after review',x=>x.prior.length],undated:['Dates missing',x=>!x.start||!x.end]}:{any:['All checks',()=>true],late:['Check end date',late],gap:['Budget or currency missing',missing],id:['Check both IDs',checkID],partner:['Missing partner',x=>!x.partner],flag:['Any check',flagged],ok:['No checks flagged',x=>!flagged(x)]};
 tiles=plan?[['Current plans','','any','Latest revision per scope'],['Awaiting decision','1','any','At least one review pending'],['Approved','0','any','All listed reviews approved'],['Forecast','2','any','Outside the approval queue']]:[['Follow-ups','','any','Across four Optimy statuses'],['Check end date','','late','Ongoing at or past listed end'],['Reports pending','1','any','Completed · report pending'],['Contracts pending','2','any','Approved · contract outstanding']];
 $('portfolio').setAttribute('aria-pressed',String(!on));$('planning').setAttribute('aria-pressed',String(on));
 $('region').innerHTML=opts([['','All regions'],...unique(list.map(x=>x.region)).map(r=>[r,r])]);$('region').value='';
 $('period').hidden=!plan;$('period').innerHTML=opts([['','All 2027 plans'],...['1','2','3','4'].map(q=>[q,'2027 Q'+q]),['none','Unscheduled']]);$('period').value='';
 $('stage').innerHTML=opts([['','All statuses'],...short.map((n,i)=>[i,n])]);
 $('check').innerHTML=opts(Object.entries(checks).map(([k,v])=>[k,v[0]]));
 $('order').innerHTML=opts([['priority',plan?'Pending first':'End-date checks first'],['end','End date ↑'],['name','Project A–Z'],['region','Region A–Z']]);
 $('search').placeholder=plan?'Find a plan, grant or location':'Find a project, partner, country or ID';
 $('chartTitle').textContent=plan?'Plans by region':'Follow-ups by region';$('fundTitle').textContent=plan?'Plan budgets':'Approved budgets';
 $('regTitle').textContent=plan?'Plan register':'Follow-up queue';
 $('heads').innerHTML='<tr>'+(plan?['Plan / route','Region','Review','Ends','Plan budget','Next step']:['Project / partner','Region','Optimy status','Ends','Approved budget','Next step']).map(s=>'<th>'+s+'</th>').join('')+'</tr>';
 $('foot').textContent=plan?'Synthetic examples only. No delivery results have been validated or sent to global reporting.':'Private October snapshot. Suggested checks leave the recorded Optimy status unchanged.';
 scope();
}
function scope(){
 const r=$('region').value,q=$('period').value;
 base=(plan?data.plans:data.grants).filter(x=>(!r||x.region===r)&&(!plan||activeQuarter(x,q)));
 $('source').textContent=(plan?'2027 planning examples · Synthetic data · '+(q==='none'?'Unscheduled':q?'Active in Q'+q:'All periods'):'October 2026 · Optimy snapshot · Verified follow-up rows')+' · '+(r||'All regions');
 chart();budgets();choose('','any',false);
}
function chart(){
 groups=unique(base.map(x=>x.region)).map(name=>({name,a:base.filter(x=>x.region===name)})).sort((a,b)=>b.a.length-a.a.length||a.name.localeCompare(b.name));
 const max=groups[0]?.a.length||1;
 $('legend').innerHTML=short.map((s,i)=>'<button type="button" data-status="'+i+'"><span class="dot" style="background:'+colors[i]+'"></span>'+s+' · '+base.filter(x=>x.stage===stages[i]).length+'</button>').join('');
 $('bars').innerHTML=groups.map(({name,a},i)=>{
 const label='<button type="button" data-group="'+i+'">'+esc(name)+'</button>';
 return '<div class="chartline">'+label+'<div class="track">'+stages.map((s,j)=>{
 const n=a.filter(x=>x.stage===s).length,p=n/max*100,desc=esc(name+' · '+short[j]+' · '+n);
 return n?'<button type="button" class="segment" aria-label="'+desc+'" title="'+desc+'" data-group="'+i+'" data-status="'+j+'" style="background:'+colors[j]+';width:'+p+'%">'+(p>=6?n:'')+'</button>':''
 }).join('')+'</div><button type="button" data-group="'+i+'" aria-label="'+esc(name)+' total '+a.length+'">'+a.length+'</button></div>'
 }).join('')||'<p class="empty">No plans in this selection. Try another quarter.</p>'
}
function budgets(){
 const ok=base.filter(x=>!missing(x)),excluded=base.length-ok.length;
 const by=unique(ok.map(x=>x.ccy));
 $('coverage').textContent=ok.length+' of '+base.length+' included';
 $('funds').innerHTML=by.map(k=>{const a=ok.filter(x=>x.ccy===k);return '<div class="amount"><strong><span>'+esc(k)+'</span>'+fmt(a.reduce((n,x)=>n+x.cost,0))+'</strong><span class="muted">'+a.length+' '+(plan?'plan':'application')+(a.length===1?'':'s')+'</span></div>'}).join('')||'<p class="muted">No amount with a known currency.</p>';
 $('fundnote').textContent=plan?'Full plan values across review stages. Quarter filters show overlapping plans without prorating.':'Only follow-ups with a stated amount and currency. Payments are tracked separately.';
 $('gap').hidden=!excluded;$('gap').innerHTML='<strong>'+excluded+' excluded from totals →</strong>'+(plan?'Confirm the missing plan budgets.':base.filter(x=>x.cost==null).length+' missing amounts · '+base.filter(x=>x.cost!=null&&!x.ccy).length+' missing currencies');
}
function choose(stage,check,scroll=true){
 $('stage').value=stage;$('check').value=check;$('search').value='';$('order').value='priority';filter();
 if(scroll)$('register').scrollIntoView({block:'start'});
}
function next(x){
 if(plan){
 if(x.stage==='Forecast')return 'Prepare submission';
 if(noProof(x))return 'Locate decision reference';
 if(x.reviews.some(v=>v.name==='Local partner review'&&v.outcome==='Pending'))return 'Complete partner review';
 if(x.prior.length&&x.stage==='Pending')return 'Review resubmission';
 if(x.stage==='Pending')return x.route==='Grant'?'Confirm grant decision':'Review quarterly plan';
 return 'Confirm delivery schedule';
 }
 if(late(x))return 'Confirm end date';
 return ['Check progress', 'Request final report','Follow up on contract','Review hold'][labels.indexOf(x.stage)];
}
const match=(x,s,k)=>(s===''||x.stage===stages[+s])&&checks[k][1](x);
const priority=x=>plan?['Pending','Approved','Forecast'].indexOf(x.stage):late(x)?0:[4,1,2,3][labels.indexOf(x.stage)];
function filter(){
 const s=$('stage').value,k=$('check').value,q=$('search').value.toLowerCase().trim(),order=$('order').value;
 $('stats').innerHTML=tiles.map(([label,status,check,note],i)=>'<button type="button" class="card '+(s===status&&check===k&&!q?'active':'')+'" data-tile="'+i+'"><span class="icon"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[i]+'"/></svg></span><span class="cap">'+label+'</span><b>'+base.filter(x=>match(x,status,check)).length+'</b><span class="minor">'+note+'</span></button>').join('');
 const cmp=(x,y)=>(order==='priority'?priority(x)-priority(y):order==='region'?x.region.localeCompare(y.region):order==='name'?x.title.localeCompare(y.title):0)||((x.end||'z').localeCompare(y.end||'z'))||x.id.localeCompare(y.id);
 view=base.filter(x=>match(x,s,k)&&(!q||[x.title,x.id,x.partner,x.country,x.region,x.second,x.grant,x.place].some(v=>v&&v.toLowerCase().includes(q)))).sort(cmp);
 $('count').textContent=[view.length+' of '+base.length+' in scope',s!==''?short[+s]:'',k!=='any'?checks[k][0]:'',q?'“'+q+'”':'','List filters keep the totals above in view.'].filter(Boolean).join(' · ');
 page=0;render();
}
function render(print=false){
 const start=print?0:page*size;
 $('table').innerHTML=view.slice(start,print?undefined:start+size).map((x,i)=>{
 const j=stages.indexOf(x.stage);
 return '<tr><td><button type="button" class="link" data-index="'+(start+i)+'">'+esc(x.title)+'</button><span class="small">'+esc(x.id)+' · '+esc(plan?x.route:x.partner||'Partner unknown')+'</span></td><td>'+esc(x.region)+'</td><td><span class="pill" style="color:'+colors[j]+';background:'+light[j]+'">'+short[j]+'</span></td><td class="'+(!plan&&late(x)?'late':'')+'">'+date(x.end)+'</td><td>'+amount(x.ccy,x.cost)+'</td><td><button type="button" class="link" data-index="'+(start+i)+'">'+next(x)+' ›</button></td></tr>'
 }).join('')||'<tr><td class="empty" colspan="6">No matches. Clear list filters or reset the dashboard.</td></tr>';
 $('pages').textContent=view.length?(start+1)+'–'+Math.min(view.length,start+size)+' of '+view.length:'No matching records';
 $('prev').disabled=!page;$('next').disabled=start+size>=view.length;
}
const dl=items=>'<dl>'+items.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b||'Unknown')+'</dd>').join('')+'</dl>';
function detail(x){
 const period=date(x.start)+' – '+date(x.end);
 let html='<h2 id="recordTitle">'+esc(x.title)+'</h2><p class="muted">'+esc(x.region)+' · '+esc(x.stage)+'</p>',tips=[];
 if(plan){
 html+=dl([['Review route',x.route],['Location',x.place],['Period',period],['Full plan budget',amount(x.ccy,x.cost)],['Planned targets',x.targets.join(' · ')||'No target recorded']]);
 html+='<p>'+esc(x.objective)+'</p>';
 const routes=rs=>rs.map(r=>'<p><b>'+esc(r.name)+' · '+esc(r.outcome)+'</b><br>'+esc([r.reason,r.reference].filter(Boolean).join(' · '))+'</p>').join('');
 html+='<h3>Review history</h3>'+ (routes(x.reviews)||'<p>Forecast only. No submission recorded.</p>');
 for(const old of x.prior){
 html+='<h3>Earlier revision · excluded from totals</h3><p>'+esc(old.id)+' · '+esc(old.place)+' · '+amount(old.ccy,old.cost)+'</p>'+routes(old.reviews);
 if(x.ccy&&old.ccy===x.ccy&&x.cost!=null&&old.cost!=null)html+='<p>Budget change from this revision &nbsp; '+amount(x.ccy,x.cost-old.cost)+'</p>';
 }
 if(x.route==='Grant')html+='<h3>Grant record</h3>'+(x.grant?dl([['Grant ID',x.grant],['Requested',amount(x.grantCurrency,x.requested)],['Awarded',amount(x.grantCurrency,x.award)]]):'<p>No linked grant in the example.</p>');
 tips.push(next(x)+'.');if(!x.start||!x.end)tips.push('Confirm start and end dates.');if(missing(x))tips.push('Confirm plan budget independently of grant funding.');
 tips.push('Plan targets remain separate from validated results. No global submission is shown.');
 }else{
 html+=dl([['Partner',x.partner],['Country',x.country],['Project period',period],['Approved budget',amount(x.ccy,x.cost)],['Second ID',x.second],['Source','Optimy · October 2026 · row '+x.row]]);
 tips.push(late(x)?'This project was still On Going at the listed end date or later. Ask the region to confirm an extension or the latest progress report.':['Confirm current progress with the region.','Request the final progress report and confirm receipt before closure.','Confirm whether the agreement has been signed.','Confirm the reason and next review date for the hold.'][labels.indexOf(x.stage)]);
 if(checkID(x))tips.push('The second identifier is missing or differs. Check both IDs before linking.');
 if(!x.partner)tips.push('Confirm the partner name with the region.');
 if(missing(x))tips.push('Confirm amount and currency. This application is excluded from budget totals.');
 }
 return html+'<div class="advice"><b>Suggested follow-up</b><ul>'+tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></div>';
}
$('portfolio').onclick=()=>setup(false);$('reset').onclick=()=>setup(plan);
$('region').onchange=$('period').onchange=scope;
$('stage').onchange=$('check').onchange=$('order').onchange=$('search').oninput=filter;
$('all').onclick=()=>choose('','any',false);$('gap').onclick=()=>choose('','gap');
$('stats').onclick=e=>{const b=e.target.closest('button[data-tile]');if(b){const t=tiles[b.dataset.tile];choose(t[1],t[2])}};
$('legend').onclick=e=>{const b=e.target.closest('button[data-status]');if(b)choose(b.dataset.status,'any')};
$('bars').onclick=e=>{const b=e.target.closest('button[data-group]');if(b){$('region').value=groups[+b.dataset.group].name;scope();choose(b.dataset.status??'','any')}};
$('prev').onclick=()=>{if(page>0)page--;render()};$('next').onclick=()=>{if((page+1)*size<view.length)page++;render()};
$('table').onclick=e=>{const b=e.target.closest('button[data-index]');if(!b)return;const x=view[+b.dataset.index];$('detailID').textContent=x.id;$('detail').innerHTML=detail(x);$('drawer').showModal()};
$('close').onclick=()=>$('drawer').close();$('drawer').onclick=e=>{if(e.target===$('drawer')&&e.target.getBoundingClientRect().left>e.clientX)e.target.close()};
setup(false);
}
const tickets=new WeakMap();
async function mount(slot,table,readCell){
 halt(slot&&slot!==table&&!slot.contains(table));
 const ticket={};tickets.set(slot,ticket);slot.textContent='Checking the October report…';
 try{
 const list=await collect(table,readCell);
 if(tickets.get(slot)!==ticket)return false;
 halt(slot.isConnected&&table.isConnected);
 const host=document.createElement('div');slot.replaceChildren(host);draw(host,list);return true
 }catch{
 if(tickets.get(slot)===ticket)slot.textContent='Dashboard totals unavailable. Check October report access, all expected rows and source formatting. Review the native report below.';
 return false
 }
}
global.GDManagementOctober={mount};
})(window);
