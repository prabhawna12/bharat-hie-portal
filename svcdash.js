// One dashboard per service. Clicking a service opens it directly:
// 1) how many in Maharashtra and in India, 2) near me, 3) directory with contacts (category-wise for doctors), 4) FAQ, 5) citizen tools.
// Lists: government registry (data/mh_dir.js, Maharashtra) + OpenStreetMap extracts per state (data/osm/*.js); nothing redirects to a map.
(function(){
 if(typeof SV==='undefined')return;
 const D={data:null,loading:null,svc:'',d:-1,q:'',sub:'',own:'',n:25,me:null,geoErr:'',geoBusy:false};
 const fmt=n=>Number(n).toLocaleString('en-IN');
 const nm=s=>String(svName(s)).replace(/<[^>]*>/g,'');
 const TK=['phc','sc','hwc','chc','hosp','mc','clinic','dental','lab','img','dial','pharm','ayush','physio','blood','cath'];
 const TN=['Primary Health Centre','Sub Centre','Ayushman Arogya Mandir (HWC)','Community Health Centre / Rural Hospital','Hospital','Medical College','Clinic / Dispensary','Dental','Diagnostic Laboratory','Imaging Centre','Dialysis Centre','Pharmacy','AYUSH','Physiotherapy','Blood Bank','Cath Lab'];
 const SOUTH=['Andhra Pradesh','Karnataka','Kerala','Tamil Nadu','Telangana','Puducherry','Lakshadweep','Andaman and Nicobar Islands'];
 const slug=x=>String(x).toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'');
 const curSt=()=>(P.st&&P.st!=='all')?P.st:'Maharashtra';
 const script=src=>new Promise((ok,no)=>{const sc=document.createElement('script');sc.src=src;sc.onload=ok;sc.onerror=()=>{sc.remove();no(new Error('load'))};document.head.appendChild(sc)});
 D.cache={};D.pend={};
 const OSO=o=>{const f=[o[0],o[1],o[2],o[3],o[4],o[5],o[6],o[7],o[8],0,o[9],o[10]];f.osm=1;f.sp=o[11];f.ok=o[6]!=null;return f};
 function load(){const st=curSt();if(D.cache[st]){D.data=D.cache[st];return Promise.resolve(D.data)}
  if(D.pend[st])return D.pend[st];D.data=null;D.err=0;
  const osmP=SOUTH.includes(st)?Promise.resolve(null):(window.OSM_DIR&&window.OSM_DIR[st]?Promise.resolve(window.OSM_DIR[st]):script('data/osm/'+slug(st)+'.js').then(()=>(window.OSM_DIR||{})[st]||null,()=>null));
  const mhP=st==='Maharashtra'?(window.MH_DIR?Promise.resolve(window.MH_DIR):script('data/mh_dir.js').then(()=>window.MH_DIR)):Promise.resolve(null);
  return D.pend[st]=Promise.all([mhP,osmP]).then(([mh,os])=>{let J;
   if(mh){const j=mh;if(!j.ti){j.ti={};j.tkeys.forEach((k,i)=>j.ti[k]=i)}
    if(!j._ok){const med=j.districts.map((_,i)=>{const a=j.fac.filter(f=>f[2]===i&&f[6]!=null),m=k=>{const v=a.map(f=>f[k]).sort((x,y)=>x-y);return v[v.length>>1]};return a.length?[m(6),m(7)]:null});
     j.fac.forEach(f=>{const m=med[f[2]];f.ok=f[6]!=null&&m&&dist(f[6],f[7],m[0],m[1])<=70&&dist(f[6],f[7],18.52043,73.85674)>0.15});j._ok=1}
    const phs=os?os.phones||{}:{};j.fac.forEach((f,i)=>{if(phs[i]){f[11]=phs[i];f.phosm=1}});
    J={name:'Maharashtra',districts:j.districts,ti:j.ti,types:j.types,fac:j.fac.concat(os?os.fac.map(OSO):[]),labs:j.labs,meds:j.meds,src:{fac:j.src.fac,labs:j.src.labs,meds:j.src.meds,osm:os?os.src:''},reg:1}}
   else if(os){const ti={};TK.forEach((k,i)=>ti[k]=i);J={name:st,districts:os.districts,ti,types:TN,fac:os.fac.map(OSO),labs:[],meds:[],src:{fac:'',osm:os.src},reg:0}}
   else J={name:st,none:1,districts:[],fac:[],labs:[],meds:[],src:{}};
   D.cache[st]=J;if(curSt()===st)D.data=J;D.pend[st]=null;paint();return J}).catch(e=>{D.pend[st]=null;D.err=1;paint()});
 }
 const spec=k=>(window.DIR_SV||{})[k]||null;
 const group=id=>(window.DIR_G||[]).find(g=>g.id===id);
 const DOC=['doctors','hpr','consult','clinic','mental','nmhp'];
 const LABS=['lab','doorcheck','amr','genetic','nacp','nvhcp','radio'];
 const LABEL_DOC={clinic:'General physicians (clinics & dispensaries)',dental:'Dentists',physio:'Physiotherapists',ayush:'AYUSH doctors (Ayurveda, Yoga, Unani, Siddha, Homoeopathy)',hosp:'Specialists (hospitals)',mc:'Specialists & teaching doctors (medical colleges)',chc:'Government doctors (CHC / rural hospitals)',phc:'Government doctors (PHCs)'};
 function types(j,k){const sp=spec(k);if(!sp||!sp[0])return null;
  if(DOC.includes(k))return['clinic','dental','physio','ayush','hosp','mc','chc','phc'];
  const g=group(sp[0]);return sp[1]||(g?g.t:null)}
 function facList(j,k){const ts=types(j,k);if(!ts)return null;const sp=spec(k),idx=ts.map(x=>j.ti[x]);
  return j.fac.filter(f=>idx.includes(f[1])&&(!sp[2].own||String(f[8])===sp[2].own||(sp[2].own==='1'&&f[8]===2))&&(!sp[2].abdm||f[9]||f.osm)&&(!sp[2].tf||f[10]||f.osm))}
 const dist=(a,b,c,d)=>{const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 12742*Math.asin(Math.sqrt(x))};
 const tel=p=>String(p).split(/[\/,;]| or /i)[0].replace(/[^\d+]/g,'');
 const ph='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
 const pin='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';

 /* ---------- sections ---------- */
 function counts(s){
  const j=D.data,inF=(window.IN111||{})[s.k];
  let mh='';
  if(P.india){
   if(!j)mh=`<div class="sd-k"><b>…</b><span>Loading ${esc(curSt())} data</span></div>`;
   else if(j.none)mh=`<div class="sd-k na"><b>—</b><span>${esc(j.name)}: data not loaded yet</span><small>Needs the OpenStreetMap southern-zone file</small></div>`;
   else{const F=facList(j,s.k);
    if(LABS.includes(s.k)&&s.k!=='radio'&&j.labs.length)mh=`<div class="sd-k"><b>${fmt(j.labs.length)}</b><span>NABL accredited labs in ${esc(j.name)}</span><small>Source: NABL directory</small></div>`+(F?`<div class="sd-k"><b>${fmt(F.length)}</b><span>other labs and imaging centres in ${esc(j.name)}</span><small>Source: ${srcLine(j)}</small></div>`:'');
    else if(F)mh=`<div class="sd-k"><b>${fmt(F.length)}</b><span>${esc(DOC.includes(s.k)?'clinics, hospitals and centres where doctors practise':'places for this service')} in ${esc(j.name)}</span><small>Source: ${srcLine(j)}</small></div>`;
    else mh=`<div class="sd-k na"><b>—</b><span>No official ${esc(j.name)} list for this service</span></div>`;
    if(j.meds.length&&['pharmacy','meddir','meddel','supply'].includes(s.k))mh+=`<div class="sd-k"><b>${fmt(j.meds.length)}</b><span>essential medicines (NLEM 2022)</span><small>Source: ${esc(j.src.meds)}</small></div>`}
  }
  const ind=P.india?(inF?`<div class="sd-k in"><b>${esc(inF[0])}</b><span>${esc(inF[1])} in India</span><small>Source: ${esc(inF[2])} · ${esc(inF[3])}</small></div>`:`<div class="sd-k na"><b>—</b><span>No official India-wide figure published</span></div>`)
   :(String(s.count||'').trim()&&s.count!=='—'?`<div class="sd-k in"><b>${esc(s.count)}</b><span>${esc(s.unit||'')} in ${esc(P.co.n)}</span></div>`:`<div class="sd-k na"><b>—</b><span>No official figure for ${esc(P.co.n)}</span></div>`);
  return`<div class="sd-sec"><h2>${P.india?'How many in '+esc(curSt())+' and in India':'How many in '+esc(P.co.n)}</h2><div class="sd-ks">${P.india?mh:''}${ind}</div></div>`;
 }
 const srcLine=j=>esc([j.src.fac,j.src.osm?'© '+j.src.osm:''].filter(Boolean).join(' + '));
 function rowFac(j,f){
  const own=['Government','Private','PPP'][f[8]]||'';const src=f.osm?'<span class="o">OpenStreetMap</span>':'';const dn=j.districts[f[2]]||'';
  const where=[f[4],f[3]&&f[3]!==f[4]?f[3]:'',dn,f[5]].filter(Boolean).join(', ');
  const km=D.me&&f.ok?dist(D.me[0],D.me[1],f[6],f[7]):null;
  return`<li class="sd-r"><div class="sd-rt"><b>${esc(f[0])}</b>${km!=null?`<span class="sd-km">${km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km'}</span>`:''}</div>
   <div class="sd-tags"><span>${esc(j.types[f[1]])}</span>${own?`<span class="${f[8]===0?'g':'p'}">${own}</span>`:''}${src}${f[9]?'<span class="a">ABDM linked</span>':''}${f[10]?'<span>Open 24×7</span>':''}</div>
   <div class="sd-ad">${pin}${esc(where)}</div>
   ${f.sp?`<div class="sd-ad sm">Speciality: ${esc(String(f.sp).replace(/[_;]/g,' ').replace(/ +/g,' '))}</div>`:''}
   <div class="sd-ph">${ph}${f[11]?`<a class="sd-call" href="tel:${tel(f[11])}">${esc(f[11])}</a><span class="sd-s">${f.osm||f.phosm?'OpenStreetMap':''}</span>`:'<span>Phone not published · Health helpline <a href="tel:104">104</a></span>'}</div></li>`;
 }
 function rowLab(j,l){const t=tel(l[5]);const where=[l[3],l[2],l[4]].filter(Boolean).join(', ');
  const km=null;
  return`<li class="sd-r"><div class="sd-rt"><b>${esc(l[0])}</b></div><div class="sd-tags"><span class="a">NABL accredited</span>${l[6]?`<span>Cert ${esc(l[6])}</span>`:''}${l[7]?`<span>Valid till ${esc(l[7])}</span>`:''}</div>
   <div class="sd-ad">${pin}${esc(where)}</div>${l[8].length?`<div class="sd-ad sm">${esc(l[8].join(' · '))}</div>`:''}
   <div class="sd-ph">${ph}${t?`<a class="sd-call" href="tel:${t}">${esc(l[5])}</a>`:'<span>Phone not listed</span>'}</div></li>`}
 function directory(s){
  if(!P.india)return`<div class="sd-sec"><h2>Directory</h2><p class="sd-note">An official directory for ${esc(P.co.n)} is not connected yet.</p></div>`;
  const j=D.data;if(!j)return`<div class="sd-sec"><h2>Near me and directory</h2><p class="sd-note">${D.err?'The directory could not be loaded. Check your connection and reopen this page.':'Loading the '+esc(curSt())+' directory…'}</p></div>`;
  if(j.none)return`<div class="sd-sec"><h2>Near me and directory</h2><p class="sd-note">The directory for ${esc(j.name)} needs the OpenStreetMap southern-zone file, which has not been added yet.</p></div>`;
  const F=facList(j,s.k);const isLab=LABS.includes(s.k)&&s.k!=='radio'&&j.labs.length;
  if(!F&&!isLab)return`<div class="sd-sec"><h2>Near me and directory</h2><p class="sd-note">Government registries do not list places for this service, so there is no official directory for it yet.</p></div>`;
  const ts=types(j,s.k)||[];const isDoc=DOC.includes(s.k);
  const q=D.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit=f=>{if(!q.length)return true;const t=(f[0]+' '+f[3]+' '+f[4]+' '+f[5]).toLowerCase();return q.every(w=>t.includes(w))};
  let L=(F||[]).filter(f=>(D.d<0||f[2]===D.d)&&(!D.sub||f[1]===j.ti[D.sub])&&(D.own===''||String(f[8])===D.own||(D.own==='1'&&f[8]===2))&&hit(f)&&(!D.ph||f[11]));
  if(D.me)L=L.filter(f=>f.ok).map(f=>[dist(D.me[0],D.me[1],f[6],f[7]),f]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  const cnt={};(F||[]).forEach(f=>cnt[f[1]]=(cnt[f[1]]||0)+1);
  const chips=ts.length>1?`<div class="sd-chips" role="group" aria-label="${isDoc?'Doctor category':'Type'}"><button type="button" class="${!D.sub?'on':''}" data-sd="sub" data-v="">All <i>${fmt((F||[]).length)}</i></button>${ts.filter(k=>cnt[j.ti[k]]).map(k=>`<button type="button" class="${D.sub===k?'on':''}" data-sd="sub" data-v="${k}">${esc(isDoc?(LABEL_DOC[k]||j.types[j.ti[k]]):j.types[j.ti[k]])} <i>${fmt(cnt[j.ti[k]])}</i></button>`).join('')}</div>`:'';
  let labs='';
  if(isLab){const LL=j.labs.filter(l=>(D.d<0||l[1]===D.d)&&(!q.length||q.every(w=>(l[0]+' '+l[2]+' '+l[3]+' '+l[4]).toLowerCase().includes(w))));
   labs=`<h3 class="sd-h3">NABL accredited labs with phone: ${fmt(LL.length)}</h3><ul class="sd-l">${LL.slice(0,D.n).map(l=>rowLab(j,l)).join('')||'<li class="sd-empty">No lab found. Try another district or search.</li>'}</ul>${LL.length>D.n?`<button type="button" class="btn sd-more" data-sd="more">Show more (${fmt(LL.length-D.n)} left)</button>`:''}`}
  return`<div class="sd-sec" id="sd-near"><h2>Near me</h2>
   <div class="sd-near"><button type="button" class="btn sd-loc" data-sd="loc"${D.geoBusy?' disabled':''}>${pin}${D.me?'Sorted by distance from you · refresh':D.geoBusy?'Finding your location…':'Use my location'}</button>
    ${D.me?'<button type="button" class="btn" data-sd="noloc">Clear location</button>':''}
    <span class="sd-or">or choose</span>
    <select class="inp" data-sd="d" aria-label="District"><option value="-1">All ${j.districts.length} districts</option>${j.districts.map((d,i)=>`<option value="${i}"${D.d===i?' selected':''}>${esc(d)}</option>`).join('')}</select>
    <input class="inp" data-sd="q" value="${esc(D.q)}" placeholder="Name, taluka, village or PIN" aria-label="Search the directory" autocomplete="off"></div>
   ${D.geoErr?`<p class="sd-warn">${esc(D.geoErr)}</p>`:''}</div>
   <div class="sd-sec"><h2>${isDoc?'Doctors by category':'Directory with contact'}</h2>
   ${isDoc?'<p class="sd-note">Doctors and clinics by category. Doctor names and specialities appear where they are listed on OpenStreetMap; the government registry lists the clinics and hospitals where doctors practise.</p>':''}
   ${labs}
   ${F?`${chips}<div class="sd-f"><label class="sd-chk"><input type="checkbox" data-sd="ph"${D.ph?' checked':''}> With phone only</label><label>Ownership <select class="inp" data-sd="own"><option value="">All</option><option value="0"${D.own==='0'?' selected':''}>Government</option><option value="1"${D.own==='1'?' selected':''}>Private</option></select></label><span class="sd-c">${fmt(L.length)} ${isLab?'other registered labs and centres':'places'}${D.d>=0?' in '+esc(j.districts[D.d]):''}${D.me?', nearest first (places without a checked location are left out)':''}</span></div>
   <ul class="sd-l">${L.slice(0,D.n).map(f=>rowFac(j,f)).join('')||'<li class="sd-empty">Nothing found. Try another district, clear the search or remove a filter.</li>'}</ul>
   ${L.length>D.n?`<button type="button" class="btn sd-more" data-sd="more">Show more (${fmt(L.length-D.n)} left)</button>`:''}`:''}
   <p class="sd-src">Sources: ${srcLine(j)}${isLab?'; '+esc(j.src.labs):''}. Phone numbers come from NABL and from OpenStreetMap where someone has added them; the government registry does not publish phone numbers. Call to confirm before you go.</p></div>`;
 }
 function faq(s){let h='';try{const tpl=document.createElement('template');tpl.innerHTML=window.svcPanel(s);const b=tpl.content.querySelector('#fq-box');h=b?b.outerHTML:''}catch(e){}
  return h?`<div class="sd-sec"><h2>Questions people ask</h2>${h}</div>`:''}
 function tools(orig){const tpl=document.createElement('template');tpl.innerHTML=orig;const tabs=tpl.content.querySelector('.md-tabs'),tool=tpl.content.querySelector('.md-tool');
  return tabs&&tool?`<div class="sd-sec"><h2>Citizen tools</h2>${tabs.outerHTML}${tool.outerHTML}</div>`:''}
 const omod=window.modPage;
 window.modPage=function(){const s=SV.find(x=>x.k===S.mod)||SV[0];
  if(D.svc!==s.k){D.svc=s.k;D.sub='';D.n=25;D.q='';D.own=''}
  if(P.india){if(!D.data||D.data.name!==curSt()||D.data.none&&!SOUTH.includes(curSt())){D.d=-1;D.data=D.cache[curSt()]||null;load()}}
  let orig='';try{orig=omod.apply(this,arguments)}catch(e){}
  return`<section class="sec sd" id="sd"><div class="sd-head">${sico(s)}<div><span class="eyebrow">${t(GROUPS[s.grp])}</span><h1>${svName(s)}</h1><p>${esc(s.desc)}</p></div><button class="btn" data-a="home">← ${t('Home')}</button></div>
   <div id="sd-body">${counts(s)}${directory(s)}${faq(s)}${tools(orig)}</div></section>`};
 function paint(){const b=document.getElementById('sd-body');if(!b||S.view!=='mod')return;const s=SV.find(x=>x.k===S.mod);if(!s)return;
  const fq=document.getElementById('fq-box');const keep=fq?fq.outerHTML:null;
  const a=document.activeElement,id=a&&a.dataset&&a.dataset.sd,pos=a&&a.selectionStart;
  const tpl=document.createElement('template');tpl.innerHTML=counts(s)+directory(s);
  b.querySelectorAll(':scope>.sd-sec:not(.mh):not(:has(#fq-box)):not(:has(.md-tabs))').forEach(e=>e.remove());
  const mh=b.querySelector(':scope>#mh');if(mh)mh.after(tpl.content);else b.prepend(tpl.content);
  if(id){const e=b.querySelector(`[data-sd="${id}"]`);if(e){e.focus();try{e.setSelectionRange(pos,pos)}catch(x){}}}}
 /* clicking a service opens its dashboard */
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="svc-pick"]');if(!b||!b.dataset.s)return;
  e.preventDefault();e.stopImmediatePropagation();S.view='mod';S.mod=b.dataset.s;S.tool=null;S.more=false;S.modal=null;S.sel=null;D.me=D.me;window.scrollTo(0,0);render()},true);
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#sd [data-sd]');if(!b)return;const k=b.dataset.sd;
  if(k==='sub'){D.sub=b.dataset.v;D.n=25;paint()}
  else if(k==='more'){D.n+=25;paint()}
  else if(k==='noloc'){D.me=null;D.geoErr='';D.n=25;paint()}
  else if(k==='loc'){if(!navigator.geolocation){D.geoErr='Location is not available in this browser. Choose your district instead.';return paint()}
   D.geoBusy=true;D.geoErr='';paint();
   navigator.geolocation.getCurrentPosition(p=>{D.geoBusy=false;D.me=[p.coords.latitude,p.coords.longitude];D.d=-1;D.n=25;paint()},
    er=>{D.geoBusy=false;D.geoErr=er&&er.code===1?'Location permission was not given. Choose your district or type your PIN code instead.':'Your location could not be found. Choose your district or type your PIN code instead.';paint()},{enableHighAccuracy:false,timeout:12000,maximumAge:300000})}});
 document.addEventListener('change',e=>{const t=e.target;if(!t.closest||!t.closest('#sd'))return;
  if(t.dataset.sd==='d'){D.d=+t.value;D.n=25;paint()}if(t.dataset.sd==='own'){D.own=t.value;D.n=25;paint()}if(t.dataset.sd==='ph'){D.ph=t.checked;D.n=25;paint()}});
 let tq;document.addEventListener('input',e=>{const t=e.target;if(!t.closest||!t.closest('#sd')||t.dataset.sd!=='q')return;D.q=t.value;D.n=25;clearTimeout(tq);tq=setTimeout(paint,250)});
 const st=document.createElement('style');
 st.textContent=`.sd{display:flex;flex-direction:column;gap:22px}
 .sd h1,.sd h2,.sd h3{font-family:inherit!important;font-weight:800;letter-spacing:-.01em}
 .sd-head{display:flex;gap:16px;align-items:flex-start}.sd-head>div{flex:1;min-width:0}.sd-head h1{margin:4px 0 6px;font-size:34px}.sd-head p{margin:0;color:#4A5568;font-size:17px}
 .sd-sec{border:1px solid #E1E8F2;border-radius:18px;padding:20px 22px;background:#fff;display:flex;flex-direction:column;gap:14px}
 .sd-sec h2{margin:0;font-size:22px;color:#14213D}.sd-h3{margin:4px 0 0;font-size:17px;color:#14213D}
 .sd-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
 .sd-k{border:1px solid #D6E4F7;border-radius:14px;padding:16px;background:#F5F9FE;display:flex;flex-direction:column;gap:4px}
 .sd-k b{font-size:30px;color:#14213D;line-height:1.1}.sd-k span{font-size:15px;color:#33445C}.sd-k small{font-size:12.5px;color:#5D6D82}
 .sd-k.in{background:#1A73E8;border-color:#1A73E8}.sd-k.in b,.sd-k.in span{color:#fff}.sd-k.in small{color:#DCE9FC}.sd-k.na{background:#fff}.sd-k.na b{color:#9AA4B2}
 .sd svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
 .sd-near{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.sd-near .inp{height:46px;font-size:16px}.sd-near select.inp{min-width:210px}.sd-near input.inp{flex:1;min-width:220px}
 .sd-loc{display:inline-flex;align-items:center;gap:8px;min-height:46px;font-weight:700}.sd-or{color:#5D6D82;font-size:14px}
 .sd-warn{margin:0;color:#8A4B00;background:#FFF6E5;border:1px solid #F2D9A6;border-radius:10px;padding:10px 12px;font-size:14.5px}
 .sd-note{margin:0;color:#4A5568;font-size:15px;line-height:1.5}
 .sd-chips{display:flex;flex-wrap:wrap;gap:8px}.sd-chips button{border:1px solid #D1D5DB;background:#fff;border-radius:999px;padding:9px 14px;font:600 14.5px/1.2 inherit;color:#14213D;cursor:pointer}
 .sd-chips button i{font-style:normal;color:#5D6D82;font-weight:600;margin-left:4px}.sd-chips button.on{border-color:#1A73E8;box-shadow:inset 0 0 0 1px #1A73E8;color:#1A73E8}
 .sd-f{display:flex;flex-wrap:wrap;align-items:center;gap:12px;justify-content:space-between}.sd-f label{display:flex;align-items:center;gap:8px;font-weight:600}.sd-f .inp{height:42px}.sd-c{color:#5D6D82;font-weight:600}
 .sd-l{list-style:none;margin:0;padding:0;border:1px solid #E1E8F2;border-radius:14px;overflow:hidden}
 .sd-r{padding:14px 16px;border-top:1px solid #EEF2F7;display:flex;flex-direction:column;gap:6px}.sd-r:first-child{border-top:0}
 .sd-rt{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.sd-rt b{font-size:16.5px;color:#14213D}.sd-km{flex:none;font-weight:700;color:#1A73E8;font-size:14px}
 .sd-tags{display:flex;flex-wrap:wrap;gap:6px}.sd-tags span{font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px;background:#EEF2F8;color:#33445C}.sd-tags .g{background:#E6F4EA;color:#137333}.sd-tags .p{background:#F3E8FD;color:#6A1B9A}.sd-tags .a{background:#E8F0FE;color:#1A56B8}
 .sd-ad,.sd-ph{display:flex;gap:8px;align-items:flex-start;font-size:14.5px;color:#4A5568;line-height:1.45}.sd-ad.sm{font-size:13px;padding-left:26px}.sd-ph a{color:#1A73E8;font-weight:700}.sd-call{font-size:15.5px}
 .sd-tags .o{background:#FFF4E5;color:#8A4B00}.sd-s{font-size:12px;color:#5D6D82}.sd-chk{display:inline-flex;align-items:center;gap:6px;font-weight:600}.sd-chk input{width:18px;height:18px}
 .sd-more{align-self:flex-start;min-height:44px}.sd-empty{padding:16px;color:#5D6D82}.sd-src{margin:0;font-size:12.5px;color:#5D6D82;line-height:1.5}
 @media(max-width:760px){.sd-head{flex-wrap:wrap}.sd-head h1{font-size:26px}.sd-sec{padding:16px}.sd-near select.inp,.sd-near input.inp{flex:1 1 100%;min-width:0}}`;
 document.head.appendChild(st);
})();
