// Care loop: one shared patient record across all 111 services.
// Any service can open a patient by Bharat HIE ID or mobile, see where they are in the care pathway,
// record what it did, and hand over to the next service. Healthcare services are ordered by the care flow.
(function(){
 if(typeof SV==='undefined'||typeof storeSave!=='function')return;
 /* ---------- 1. Care pathway ---------- */
 const STEPS=[
  {n:1,k:'id',t:'Identity',d:'ABHA and Health Card',sv:['abha','phr'],req:1},
  {n:2,k:'contact',t:'First contact',d:'104 helpline, ASHA or app',sv:['bpo','asha','phr'],req:0},
  {n:3,k:'screen',t:'Screening',d:'PHC, Ayushman Arogya Mandir or doorstep check-up',sv:['phc','doorcheck'],req:1},
  {n:4,k:'consult',t:'Consultation',d:'Doctor or tele-consultation',sv:['doctors','consult','clinic'],req:1},
  {n:5,k:'dx',t:'Diagnostics',d:'Lab tests and imaging',sv:['lab','radio'],req:'tests'},
  {n:6,k:'rx',t:'Medicines',d:'Pharmacy or home delivery',sv:['pharmacy','meddel','meddir'],req:'meds'},
  {n:7,k:'ref',t:'Referral and hospital care',d:'Hospital, ambulance, blood, scheme',sv:['govhosp','pvthosp','specialty','amb','blood','scheme','billing','cc'],req:0},
  {n:8,k:'follow',t:'Follow-up',d:'Call-back, ASHA visit, home care',sv:['bpo','asha','homecare','device','dignurse'],req:1},
  {n:9,k:'close',t:'Loop closed',d:'Everything is in the shared health record',sv:['shr','phr'],req:1}];
 const SSTEP={abha:1,phr:1,bpo:2,asha:2,phc:3,doorcheck:3,consult:4,clinic:4,doctors:4,dental:4,mental:4,ayush:4,physio:4,lab:5,radio:5,genetic:5,pharmacy:6,meddel:6,meddir:6,
  govhosp:7,pvthosp:7,specialty:7,amb:7,cc:7,blood:7,scheme:7,billing:7,organ:7,homecare:8,device:8,dignurse:8,matru:8,immun:8,nutri:8,shr:9};
 ['npncd','ntep','nvbdcp','polio','nipi','nphce','nmhp','pmndp','npcbvi','nohp','nppcd','nacp','nvhcp','nrcp','snake','ntcp','nlep','nppcf','niddcp','amr'].forEach(k=>SSTEP[k]=SSTEP[k]||3);
 const ACTS={1:['ABHA created or linked','Health Card issued'],2:['Call received on 104','ASHA home visit done','Booked through the app'],3:['Screening done at PHC / AAM','Screening done at home'],
  4:['Doctor consultation done','Tele-consultation done'],5:['Sample collected','Report ready and shared','Imaging done and shared'],6:['Medicines dispensed','Medicines delivered home'],
  7:['Referred to hospital','Admitted','Discharged with summary','Ambulance trip completed','Blood issued','Scheme claim approved'],8:['Follow-up call done','ASHA follow-up visit done','Vitals rechecked at home'],
  9:['Record reviewed and loop closed'],0:['Service given','Information or counselling given']};
 const ORDER=['abha','phr','bpo','asha','doorcheck','phc','consult','clinic','doctors','lab','radio','pharmacy','meddel','meddir','govhosp','pvthosp','specialty','amb','cc','blood','billing','scheme',
  'homecare','device','dignurse','dental','mental','ayush','physio','matru','immun',
  'npncd','ntep','nvbdcp','polio','nipi','nphce','nmhp','pmndp','npcbvi','nohp','nppcd','nacp','nvhcp','nrcp','snake','ntcp','nlep','nppcf','niddcp','amr','surv','ngo',
  'nutri','organ','genetic','hcoin','crowd','secure','videos','sexed','yogactr','nutra','spiritual','stemcell',
  'supply','program','hr','training','research','crvs','mpi','hfr','hpr','term','census','shr','engine','analytics','dash','gis','env',
  'mvu','pashu','lsd','fmd','zoonotic','brucella','ppr','poultry','csf','ascad','animsurv','npdd','sdcfpo','gokul','nlm','ahidf','lcss','slaughter',
  'pet','ecom','fmcg','jobs','ewealth','lms','agri','schoolbus','aarti','ott','matri'];
 const LIFE=['pet','ecom','fmcg','jobs','ewealth','lms','agri','schoolbus','aarti','ott','matri'];
 /* ---------- 2. Reorder: healthcare first, lifestyle last ---------- */
 try{
  LIFE.forEach(k=>{const s=SV.find(x=>x.k===k);if(s)s.grp='L'});
  const gOrder=['A','G','E','H','F','B','C','D','I','L'],names=Object.assign({},GROUPS,{L:'Lifestyle & community'});
  Object.keys(GROUPS).forEach(k=>delete GROUPS[k]);gOrder.forEach(k=>{if(names[k])GROUPS[k]=names[k]});
  const pos=k=>{const i=ORDER.indexOf(k);return i<0?500:i};
  const sorted=SV.slice().sort((a,b)=>pos(a.k)-pos(b.k));SV.length=0;sorted.forEach(s=>SV.push(s));
 }catch(e){}
 /* ---------- 3. Shared record helpers ---------- */
 const name=k=>{const s=SV.find(x=>x.k===k);return s?String(svName(s)).replace(/<[^>]*>/g,''):k};
 const evts=hid=>mine('hieevt').filter(x=>x.hid===hid).sort((a,b)=>b.at-a.at);
 const L={hid:null,inp:'',err:'',ok:'',step:0};
 const dt=t=>new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
 function status(reg){
  const tt=hieTests(reg.hid),rx=hieRx(reg.hid),ev=evts(reg.hid);
  const last=n=>ev.find(e=>e.step===n);
  const lastRx=rx[0],needTests=!!(lastRx&&lastRx.tests&&lastRx.tests.length),needMeds=!!(lastRx&&lastRx.meds&&lastRx.meds.length);
  const after=(e,t)=>e&&(!t||e.at>=t);
  const st={};
  st[1]={done:true,at:reg.at,by:reg.phc||'Registration'};
  const e2=last(2);st[2]={done:!!e2,at:e2&&e2.at,by:e2&&name(e2.svc),opt:1};
  const e3=last(3);st[3]=tt[0]?{done:true,at:tt[0].at,by:tt[0].phc}:{done:!!e3,at:e3&&e3.at,by:e3&&name(e3.svc)};
  const e4=last(4);st[4]=lastRx?{done:true,at:lastRx.at,by:lastRx.doctor+' (e-Prescription '+lastRx.no+')'}:{done:!!e4,at:e4&&e4.at,by:e4&&name(e4.svc)};
  const e5=last(5);st[5]={done:after(e5,lastRx&&lastRx.at),at:e5&&e5.at,by:e5&&name(e5.svc),na:!needTests&&!e5,info:needTests?'Ordered: '+lastRx.tests.join(', '):''};
  const e6=last(6);st[6]={done:after(e6,lastRx&&lastRx.at),at:e6&&e6.at,by:e6&&name(e6.svc),na:!needMeds&&!e6,info:needMeds?'Prescribed: '+lastRx.meds.map(m=>m.name||m).filter(Boolean).slice(0,4).join(', '):''};
  const e7=last(7);st[7]={done:!!e7,at:e7&&e7.at,by:e7&&name(e7.svc),opt:1};
  const e8=last(8);st[8]={done:after(e8,st[4].at),at:e8&&e8.at,by:e8&&name(e8.svc)};
  const req=[1,3,4,5,6,8].filter(n=>!st[n].na);
  const closed=req.every(n=>st[n].done);const e9=last(9);
  st[9]={done:closed,at:closed?(e9?e9.at:Math.max(...req.map(n=>st[n].at||0))):null,by:closed?'Shared health record':''};
  const next=closed?null:req.find(n=>!st[n].done);
  return{st,next,closed,tt,rx,ev};
 }
 function timeline(reg,S_){
  const items=[{at:reg.at,t:'Registered with Bharat HIE ID',by:reg.phc||''}]
   .concat(S_.tt.map(x=>({at:x.at,t:'Screening: '+(x.reasons||[]).slice(0,2).join(' · '),by:x.phc})))
   .concat(S_.rx.map(x=>({at:x.at,t:'e-Prescription '+x.no+(x.diag?': '+x.diag:''),by:x.doctor})))
   .concat(S_.ev.map(x=>({at:x.at,t:x.act+(x.note?' · '+x.note:''),by:name(x.svc)+(x.by?' · '+x.by:'')})))
   .sort((a,b)=>b.at-a.at).slice(0,12);
  return`<ol class="lp-tl">${items.map(i=>`<li><span class="lp-when">${dt(i.at)}</span><b>${esc(i.t)}</b><span class="small muted">${esc(i.by||'')}</span></li>`).join('')}</ol>`;
 }
 function stepper(S_,cur){
  return`<ol class="lp-steps">${STEPS.map(s=>{const x=S_.st[s.n];const cls=x.done?'done':x.na?'na':S_.next===s.n?'next':(x.opt?'opt':'todo');
   const lab=x.done?'Done':x.na?'Not needed':S_.next===s.n?'Next':x.opt?'If needed':'Pending';
   return`<li class="lp-s ${cls}${cur===s.n?' cur':''}"><span class="lp-dot">${x.done?'✓':s.n}</span><div><b>${s.t}</b><span class="lp-st">${lab}</span>
    <span class="small muted">${x.done&&x.at?esc(dt(x.at)+(x.by?' · '+x.by:'')):esc(x.info||s.d)}</span>
    <div class="lp-go">${s.sv.filter(k=>SV.some(v=>v.k===k)).slice(0,3).map(k=>`<button type="button" class="chip" data-a="svc-pick" data-s="${k}">${esc(name(k))}</button>`).join('')}</div></div></li>`}).join('')}</ol>`;
 }
 function recordView(reg,svcK,withForm){
  const S_=status(reg),cur=SSTEP[svcK]||0,f=S_.tt[0];
  const nx=S_.next?STEPS[S_.next-1]:null;
  const acts=ACTS[cur]||ACTS[0];
  return`<div class="lp-who"><span class="avatar">${esc(reg.name[0])}</span><div><b>${esc(reg.name)}</b><span class="small muted">${reg.age} yrs · ${reg.sex==='F'?'Female':reg.sex==='M'?'Male':'Other'} · ${esc(reg.area||'')}</span><span class="mono small">ID ${hidFmt(reg.hid)}${reg.abha?' · ABHA '+esc(reg.abha):''}</span></div>${f?flagPill(f.flag):S_.st[3].done?'<span class="pill">Screened</span>':'<span class="pill">Not screened yet</span>'}</div>
   <div class="lp-banner ${S_.closed?'ok':''}">${S_.closed?'<b>✓ Care loop closed.</b> Every step is recorded in the shared health record and visible to all connected services.':`<b>Next step: ${nx.n}. ${nx.t}</b> <span>${esc(nx.d)}</span> ${nx.sv.filter(k=>SV.some(v=>v.k===k)).slice(0,2).map(k=>`<button type="button" class="btn sm pri" data-a="svc-pick" data-s="${k}">Open ${esc(name(k))}</button>`).join(' ')}`}</div>
   ${stepper(S_,cur)}
   ${withForm?`<div class="lp-form"><b>Record what ${esc(name(svcK))} did for this patient</b><span class="small muted">${cur?`This completes step ${cur}: ${STEPS[cur-1].t}.`:'Saved to the shared record and visible to every service.'}</span>
    <div class="lp-row"><select class="inp" id="lp-act">${acts.map(a=>`<option>${esc(a)}</option>`).join('')}</select><input class="inp" id="lp-note" placeholder="Note, result or reference (optional)" maxlength="160"><button type="button" class="btn pri" data-lp="save">Save to record</button></div>
    ${L.ok?`<p class="small lp-ok">${esc(L.ok)}</p>`:''}</div>`:''}
   <div class="lp-sub"><b>Shared timeline (all services)</b>${timeline(reg,S_)}</div>`;
 }
 function block(s){
  const regs=hieRegs(),reg=regs.find(r=>r.hid===L.hid),cur=SSTEP[s.k]||0;
  return`<div class="lp" id="lp"><div class="lp-h"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg><div><b>Patient record and care loop</b><span>${cur?`${esc(name(s.k))} is step ${cur} of 9: ${STEPS[cur-1].t}. `:''}Open the patient's shared record, see what every other service has done, and record your part.</span></div></div>
   <div class="lp-row"><input class="inp" id="lp-id" list="lp-ids" placeholder="Enter Bharat HIE ID or mobile number" value="${reg?hidFmt(reg.hid):esc(L.inp)}"><datalist id="lp-ids">${regs.map(r=>`<option value="${hidFmt(r.hid)}">${esc(r.name)}</option>`).join('')}</datalist><button type="button" class="btn pri" data-lp="open">Open record</button>${reg?'<button type="button" class="btn" data-lp="close">Close</button>':''}</div>
   ${L.err?`<p class="small lp-err">${esc(L.err)}</p>`:''}
   ${!regs.length&&!reg?`<p class="small muted">No patients registered yet on this device. Register one at a PHC or by a doctor, or <button type="button" class="lp-link" data-lp="demo">add a sample patient</button> to try the loop.</p>`:''}
   ${reg?recordView(reg,s.k,true):''}</div>`;
 }
 /* ---------- 4. Wire into every service panel and the doctor's view ---------- */
 const orig=window.svcPanel;
 if(typeof orig==='function'){
  window.svcPanel=function(s){const h=orig(s);if(L.svc!==s.k){L.svc=s.k;L.ok='';L.err=''}const i=h.indexOf('<div class="ss-body">');return i<0?h+block(s):h.slice(0,i+21)+block(s)+h.slice(i+21)};
 }
 const odr=window.drHieTab;
 if(typeof odr==='function'){
  window.drHieTab=function(){const h=odr.apply(this,arguments);const reg=hieRegs().find(r=>r.hid===S.drCid);if(!reg)return h;
   const S_=status(reg);return h.replace('</section>',`</section><section class="panel sec lp lp-dr"><h3>Care loop across services</h3>${stepper(S_,4)}<div class="lp-sub"><b>Shared timeline (all services)</b>${timeline(reg,S_)}</div></section>`)};
 }
 function open(){const raw=(document.getElementById('lp-id')||{}).value||'';L.inp=raw;const dg=hidDigits(raw);
  const r=hieRegs().find(x=>x.hid===dg)||(dg.length===10?hieRegs().find(x=>x.mobile===dg):null);
  if(!r){L.err='No patient found with this ID or mobile number on this device.';L.hid=null}else{L.err='';L.hid=r.hid}L.ok='';render()}
 async function save(){const reg=hieRegs().find(r=>r.hid===L.hid);if(!reg)return;
  const k=L.svc,act=(document.getElementById('lp-act')||{}).value||'Service given',note=((document.getElementById('lp-note')||{}).value||'').trim();
  await storeSave({type:'hieevt',hid:reg.hid,svc:k,step:SSTEP[k]||0,act,note,by:(S.user&&S.user.name)||'',at:Date.now()});
  L.ok='Saved to '+reg.name.split(' ')[0]+"'s shared record. Every connected service now sees it.";render()}
 async function demo(){
  const mob='98'+String(Date.now()).slice(-8),age=46;
  const reg={type:'hiereg',hid:makeHid(mob,age,0),name:'Sample Patient',age,sex:'F',area:'Haveli, Pune',mobile:mob,phc:'PHC Haveli',at:Date.now()};
  await storeSave(reg);L.hid=reg.hid;L.err='';render()}
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-lp]');if(!b)return;const k=b.dataset.lp;
  if(k==='open')open();else if(k==='close'){L.hid=null;L.inp='';L.ok='';render()}else if(k==='save')save();else if(k==='demo')demo()});
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='lp-id'){e.preventDefault();open()}});
 /* ---------- 5. Care pathway strip above the service list ---------- */
 const osec=window.svcSection;
 const CARE=new Set(ORDER.slice(0,ORDER.indexOf('ngo')+1).concat(['nutri','organ','genetic']));
 const tile=s=>`<button class="ss-tile" data-a="svc-pick" data-s="${s.k}" aria-haspopup="dialog">${sico(s)}<b>${svName(s)}</b></button>`;
 if(typeof osec==='function'){
  window.svcSection=function(){const h=osec.apply(this,arguments);
   if((S.sq||'').trim())return h;const i=h.indexOf('<div class="ss-wrap');if(i<0)return h;
   const care=SV.filter(s=>CARE.has(s.k)),rest=SV.filter(s=>!CARE.has(s.k));
   let x={c:'primary health centre',id:'health ID',em:'',help:''};try{if(typeof bhCtx==='function')x=bhCtx()}catch(e){}
   const mid=`<div class="sv-mid"><div class="svm-h"><span class="svm-ic" aria-hidden="true">🔗</span><div><h3>${t('One health record connects every service')}</h3><p>One ${esc(x.id)}, one shared record, seen by every service only with your consent.</p></div></div><div class="svm-k"><div><span aria-hidden="true">🩺</span><b>Get checked early</b><small>BP, sugar and other screening at your ${esc(x.c)}</small></div><div><span aria-hidden="true">📄</span><b>No repeat paperwork</b><small>Tests and medicines reach the lab and pharmacy directly</small></div><div><span aria-hidden="true">📞</span><b>Help anytime</b><small>${x.help?esc(x.help)+' for advice':'Health helpline for advice'}${x.em?' · '+esc(x.em)+' emergency':''}</small></div></div></div>`;
   return h.slice(0,i)+`<div class="ss-wrap ss-full"><div class="ss-left sv-split"><div class="ss-grp"><div class="sv-gh"><h3>${t('Healthcare services')}</h3><span class="small muted">${care.length} services, in the order care usually flows</span></div><div class="ss-tiles">${care.map(tile).join('')}</div></div>${mid}<div class="ss-grp"><div class="sv-gh"><h3>${t('More services')}</h3><span class="small muted">${rest.length} services for wellness, programme administration, health data, animal health and everyday life</span></div><div class="ss-tiles">${rest.map(tile).join('')}</div></div></div></div>`};
 }
 if(0){
  window.svcSection=function(){const h=osec.apply(this,arguments);
   const strip=`<div class="lp-path"><b>How care flows: the citizen's journey through connected services</b><ol>${STEPS.map(s=>`<li><span class="lp-dot">${s.n}</span><div><b>${s.t}</b><span>${s.sv.filter(k=>SV.some(v=>v.k===k)).slice(0,3).map(k=>`<button type="button" class="lp-pl" data-a="svc-pick" data-s="${k}">${esc(name(k))}</button>`).join('')||esc(s.d)}</span></div></li>`).join('')}</ol><span class="small muted">Healthcare services are listed first, in this order. Lifestyle and community services are at the end.</span></div>`;
   if((S.sq||'').trim())return h;const i=h.indexOf('<div class="ss-wrap');return i<0?h+strip:h.slice(0,i)+strip+h.slice(i)};
 }
 const st=document.createElement('style');
 st.textContent=`.lp{border:1px solid #D6E4F5;background:#fff;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;margin-bottom:14px;min-width:0}
 .lp-h{display:flex;gap:12px;align-items:flex-start;color:#012D61}.lp-h svg{width:24px;height:24px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;margin-top:2px}.lp-h b{display:block;font-size:19px}.lp-h span{font-size:14px;color:#4A5568;line-height:1.45}
 .lp-row{display:flex;gap:8px;flex-wrap:wrap}.lp-row .inp{flex:1 1 220px;min-width:0;height:46px;font-size:15.5px}.lp-row .btn{min-height:46px}
 .lp-err{color:#B3261E;margin:0}.lp-ok{color:#137333;margin:0;font-weight:600}.lp-link{background:none;border:0;padding:0;color:#0B57D0;text-decoration:underline;cursor:pointer;font:inherit}
 .lp-who{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.lp-who>div{display:flex;flex-direction:column;flex:1 1 200px;min-width:0}.lp-who b{font-size:17px}
 .lp-banner{background:#FFF6E5;border:1px solid #F2D9A6;border-radius:12px;padding:12px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:14.5px;color:#4A3608}.lp-banner .btn{max-width:100%;white-space:normal;text-align:left;line-height:1.3;min-height:38px;height:auto;padding:6px 12px}.lp-banner.ok{background:#E6F4EA;border-color:#B7DFC2;color:#0D5226}
 .lp-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}
 .lp-s{display:flex;gap:10px;align-items:flex-start;border:1px solid #E3EAF3;border-radius:12px;padding:10px;background:#fff}.lp-s>div{display:flex;flex-direction:column;gap:2px;min-width:0}.lp-s b{font-size:14.5px;color:#14213D}
 .lp-dot{width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:800;font-size:13px;background:#EEF2F8;color:#33445C}
 .lp-s.done{border-color:#B7DFC2;background:#F3FBF5}.lp-s.done .lp-dot{background:#137333;color:#fff}.lp-s.next{border-color:#F2B35B;background:#FFF8EC}.lp-s.next .lp-dot{background:#E37400;color:#fff}.lp-s.na{opacity:.6}.lp-s.cur{box-shadow:0 0 0 2px #0B57D0}
 .lp-st{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#5D6D82}.lp-s.done .lp-st{color:#137333}.lp-s.next .lp-st{color:#B45309}
 .lp-go{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.lp-go .chip{font-size:12px;padding:3px 8px;cursor:pointer;text-align:left;white-space:normal;line-height:1.3;height:auto;min-height:0}
 .lp-form{border:1px solid #CFE0F5;background:#F3F8FE;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}.lp-form>b{font-size:15.5px;color:#012D61}
 .lp-sub>b{display:block;font-size:15px;color:#012D61;margin-bottom:6px}
 .lp-tl{list-style:none;margin:0;padding:0 0 0 14px;border-left:2px solid #D6E4F5;display:flex;flex-direction:column;gap:8px}.lp-tl li{display:flex;flex-direction:column;position:relative;font-size:14px}.lp-tl li::before{content:"";position:absolute;left:-20px;top:5px;width:10px;height:10px;border-radius:50%;background:#0B57D0}
 .lp-when{font-size:12px;color:#5D6D82}
 .lp-path{border:1px solid #D6E4F5;background:#F7FAFE;border-radius:16px;padding:14px 16px;margin:6px 0 16px;display:flex;flex-direction:column;gap:10px}.lp-path>b{font-size:17px;color:#012D61}
 .lp-path ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}.lp-path li{display:flex;gap:8px;align-items:flex-start;background:#fff;border:1px solid #E3EAF3;border-radius:12px;padding:10px}
 .lp-path li>div{display:flex;flex-direction:column;gap:2px;min-width:0}.lp-path li b{font-size:14px}.lp-path li span{font-size:13px;color:#4A5568;display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.lp-pl{background:#EEF4FD;border:1px solid #D6E4F5;border-radius:999px;padding:3px 9px;font:600 12.5px/1.3 inherit;color:#0B57D0;cursor:pointer;text-align:left;white-space:normal}.lp-pl:hover{background:#DCE8FB}.lp-path li span.lp-dot{display:grid;place-items:center;margin-top:0;background:#0B57D0;color:#fff;font-size:13px}
 .sv-split{display:flex;flex-direction:column;gap:26px}.sv-gh{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin-bottom:12px}.sv-gh h3{margin:0;color:#012D61}
 .sv-mid{border-radius:20px;padding:22px 24px;display:flex;flex-direction:column;gap:18px;background:linear-gradient(120deg,#1A73E8,#4A90F0);color:#fff;box-shadow:0 14px 34px rgba(26,115,232,.22)}
 .svm-h{display:flex;gap:14px;align-items:center}.svm-ic{flex:none;width:52px;height:52px;border-radius:14px;background:rgba(255,255,255,.18);display:grid;place-items:center;font-size:26px}
 .sv-mid h3{margin:0;color:#fff!important;font-size:24px}.sv-mid p{margin:4px 0 0;color:#E8F1FD;line-height:1.5}
 .svm-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.svm-k>div{background:#fff;border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:4px;color:#14213D}
 .svm-k span{font-size:24px}.svm-k b{font-size:16.5px;color:#14213D}.svm-k small{font-size:13.5px;color:#5D6D82;line-height:1.4}
 @media(max-width:760px){.svm-k{grid-template-columns:1fr}.sv-mid h3{font-size:20px}}
 .lp-dr .lp-steps{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}`;
 document.head.appendChild(st);
 if(typeof render==='function')try{render()}catch(e){}
})();
