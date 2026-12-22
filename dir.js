// Maharashtra health directory: real, registry-sourced lists of government centres, hospitals,
// clinics, NABL labs, pharmacies and essential medicines, shown inside each service panel.
(function(){
 const G=[
  {id:'all',n:'All facilities',t:['phc','hwc','sc','chc','hosp','mc','dial','cath','blood','clinic','dental','physio','lab','img','pharm','ayush']},
  {id:'gov',n:'Govt health centres',t:['phc','hwc','sc','chc']},
  {id:'hosp',n:'Hospitals',t:['hosp','mc','dial','cath','blood']},
  {id:'clin',n:'Clinics & doctors',t:['clinic','dental','physio']},
  {id:'lab',n:'Labs & imaging',t:['lab','img'],nabl:1},
  {id:'med',n:'Pharmacy & medicines',t:['pharm'],meds:1},
  {id:'ayush',n:'AYUSH',t:['ayush']}];
 const H={h108:['108','Ambulance (emergency)'],h112:['112','Emergency response'],h104:['104','Health helpline'],h14416:['14416','Tele-MANAS mental health'],h1962:['1962','Mobile Veterinary Unit'],h1097:['1097','NACO HIV/AIDS helpline'],htb:['1800-11-6666','Ni-kshay TB helpline'],htob:['1800-112-356','Tobacco quit line'],h1098:['1098','Child helpline']};
 // service -> [group, types (optional), extra filters, helplines, Google Maps search term]
 const SV={phc:['gov',0,{},['h104','h108'],'Primary Health Centre'],asha:['gov',['sc','hwc'],{},['h104'],'Sub Centre'],phr:['all',0,{abdm:1},['h104'],'ABHA registration centre'],bpo:['hosp',0,{own:'0'},['h104','h108'],'district hospital'],
  consult:['clin',0,{},['h104'],'teleconsultation centre'],clinic:['clin',['clinic'],{},['h104'],'clinic'],doctors:['clin',0,{},['h104'],'doctor'],pharmacy:['med',0,{},['h104'],'pharmacy'],lab:['lab',0,{},['h104'],'pathology lab'],
  radio:['lab',['img'],{},['h104'],'MRI CT scan centre'],govhosp:['hosp',['hosp','mc'],{own:'0'},['h108','h104'],'government hospital'],pvthosp:['hosp',['hosp'],{own:'1'},['h108'],'private hospital'],specialty:['hosp',['dial','cath','mc'],{},['h108'],'speciality hospital'],
  dental:['clin',['dental'],{},['h104'],'dental clinic'],mental:['clin',0,{},['h14416','h104'],'psychiatrist'],ayush:['ayush',0,{},['h104'],'ayurvedic hospital'],physio:['clin',['physio'],{},['h104'],'physiotherapy clinic'],
  homecare:['hosp',['hosp'],{},['h104'],'home nursing service'],device:['all',0,{abdm:1},['h104'],'medical equipment store'],scheme:['hosp',['hosp'],{abdm:1},['h104'],'Ayushman Bharat hospital'],blood:['hosp',['blood','hosp'],{own:'0'},['h104','h108'],'blood bank'],
  billing:['hosp',['hosp'],{},['h104'],'hospital'],supply:['med',0,{},['h104'],'medical wholesaler'],program:['gov',0,{},['h104'],'district health office'],hr:['gov',0,{},['h104'],'district health office'],
  training:['hosp',['mc'],{},['h104'],'medical college'],research:['hosp',['mc'],{},['h104'],'medical research institute'],abha:['all',0,{abdm:1},['h104'],'ABHA registration centre'],immun:['gov',['phc','hwc','sc'],{},['h104'],'vaccination centre'],
  crvs:['gov',['phc','chc'],{},['h104'],'birth and death registration office'],mpi:['all',0,{abdm:1},['h104'],'hospital'],hfr:['all',0,{},['h104'],'hospital'],hpr:['clin',0,{},['h104'],'doctor'],term:['all',0,{abdm:1},['h104'],'hospital'],
  census:['all',0,{},['h104'],'tehsil office'],shr:['all',0,{abdm:1},['h104'],'hospital'],engine:['all',0,{abdm:1},['h104'],'hospital'],analytics:['all',0,{},['h104'],'district health office'],dash:['all',0,{},['h104'],'district health office'],
  gis:['all',0,{},['h104'],'district health office'],env:['gov',0,{},['h104'],'water testing laboratory'],amb:['hosp',['hosp','chc'],{tf:1},['h108','h112'],'hospital emergency'],cc:['hosp',['hosp'],{own:'0'},['h108','h112'],'district hospital'],
  surv:['gov',['phc','chc'],{},['h104'],'district health office'],ngo:['hosp',['hosp','clinic'],{own:'1'},['h104'],'charitable hospital'],yogactr:['ayush',0,{},['h104'],'yoga centre'],nutra:['ayush',0,{},['h104'],'ayurvedic medical store'],
  spiritual:['ayush',0,{},['h14416'],'meditation centre'],stemcell:['hosp',['mc','hosp'],{},['h104'],'stem cell bank'],npncd:['gov',['phc','hwc','chc'],{},['h104'],'NCD clinic'],ntep:['gov',['phc','chc'],{},['htb','h104'],'TB treatment centre'],
  nvbdcp:['gov',['phc','chc'],{},['h104'],'malaria test centre'],polio:['gov',['phc','hwc','sc'],{},['h104'],'vaccination centre'],nipi:['gov',['phc','hwc','sc'],{},['h104','h1098'],'Anganwadi centre'],nphce:['hosp',['hosp','chc'],{own:'0'},['h104'],'geriatric clinic'],
  nmhp:['clin',0,{},['h14416'],'psychiatrist'],pmndp:['hosp',['dial'],{},['h104'],'dialysis centre'],npcbvi:['hosp',['hosp'],{},['h104'],'eye hospital'],nohp:['clin',['dental'],{},['h104'],'dental clinic'],nppcd:['hosp',['hosp'],{},['h104'],'ENT hospital'],
  nacp:['lab',0,{},['h1097','h104'],'ICTC HIV testing centre'],nvhcp:['lab',0,{},['h104'],'hepatitis treatment centre'],nrcp:['gov',['phc','chc'],{},['h104','h108'],'anti rabies vaccination centre'],snake:['hosp',['hosp','chc'],{own:'0'},['h108','h104'],'government hospital'],
  ntcp:['gov',['phc','chc'],{},['htob','h104'],'tobacco cessation centre'],nlep:['gov',['phc','chc'],{},['h104'],'leprosy hospital'],nppcf:['gov',['phc','chc'],{},['h104'],'water testing laboratory'],niddcp:['gov',['phc','hwc'],{},['h104'],'Primary Health Centre'],
  amr:['lab',0,{},['h104'],'microbiology lab'],doorcheck:['lab',0,{},['h104'],'home sample collection lab'],meddel:['med',0,{},['h104'],'medicine home delivery'],meddir:['med',0,{},['h104'],'Jan Aushadhi Kendra'],dignurse:['clin',0,{},['h104'],'home nursing service'],
  matru:['gov',['phc','chc','hwc'],{},['h104','h108'],'maternity hospital'],nutri:['gov',['phc','hwc'],{},['h104'],'dietitian'],organ:['hosp',['hosp','mc'],{},['h104'],'organ transplant hospital'],genetic:['lab',0,{},['h104'],'genetic testing lab'],
  hcoin:['hosp',['hosp'],{abdm:1},['h104'],'hospital'],crowd:['hosp',['hosp'],{own:'1'},['h104'],'charitable hospital'],secure:['all',0,{abdm:1},['h104'],'hospital'],videos:['all',0,{},['h104'],'hospital'],sexed:['gov',['phc','hwc'],{},['h104','h1097'],'adolescent health clinic'],
  pet:[0,0,{},['h1962'],'veterinary hospital'],ecom:[0,0,{},[],'pharmacy'],fmcg:[0,0,{},[],'supermarket'],jobs:[0,0,{},[],'employment exchange'],ewealth:[0,0,{},[],'bank'],lms:[0,0,{},[],'public library'],agri:[0,0,{},[],'Krishi Vigyan Kendra'],
  schoolbus:[0,0,{},['h112'],'school'],aarti:[0,0,{},[],'temple'],ott:[0,0,{},[],'cinema'],matri:[0,0,{},[],'marriage hall'],
  mvu:[0,0,{},['h1962'],'veterinary hospital'],pashu:[0,0,{},['h1962'],'veterinary medical store'],lsd:[0,0,{},['h1962'],'veterinary hospital'],fmd:[0,0,{},['h1962'],'veterinary hospital'],zoonotic:['gov',['phc','chc'],{},['h1962','h104'],'anti rabies vaccination centre'],
  brucella:[0,0,{},['h1962'],'veterinary hospital'],ppr:[0,0,{},['h1962'],'veterinary hospital'],poultry:[0,0,{},['h1962'],'veterinary hospital'],csf:[0,0,{},['h1962'],'veterinary hospital'],ascad:[0,0,{},['h1962'],'veterinary hospital'],
  animsurv:[0,0,{},['h1962'],'animal husbandry office'],npdd:[0,0,{},['h1962'],'milk dairy cooperative'],sdcfpo:[0,0,{},['h1962'],'milk dairy cooperative'],gokul:[0,0,{},['h1962'],'artificial insemination centre'],nlm:[0,0,{},['h1962'],'animal husbandry office'],
  ahidf:[0,0,{},['h1962'],'animal husbandry office'],lcss:[0,0,{},['h1962'],'animal husbandry office'],slaughter:[0,0,{},['h1962'],'municipal slaughter house']};
 window.DIR_SV=SV;window.DIR_G=G;window.DIR_H=H;
 const LV={P:'Primary',S:'Secondary',T:'Tertiary'};
 const X={data:null,loading:null,g:'gov',d:-2,q:'',sub:'',own:'',n:30,svc:''};
 const getData=()=>window.MH_DIR?Promise.resolve(window.MH_DIR):new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='data/mh_dir.js';sc.onload=()=>window.MH_DIR?ok(window.MH_DIR):no(new Error('empty'));sc.onerror=()=>{sc.remove();no(new Error('load'))};document.head.appendChild(sc)});
 const load=()=>X.loading||(X.loading=getData().then(j=>{X.data=j;j.ti={};j.tkeys.forEach((k,i)=>j.ti[k]=i);
   j.fac.forEach(f=>f.s=(f[0]+' '+f[3]+' '+f[4]+' '+f[5]).toLowerCase());j.labs.forEach(l=>l.s=(l[0]+' '+l[2]+' '+l[3]+' '+l[4]+' '+l[8].join(' ')).toLowerCase());
   j.meds.forEach(m=>m.s=(m[0]+' '+m[1]+' '+m[2]).toLowerCase());return j}).catch(e=>{X.loading=null;throw e}));
 const isIN=()=>typeof P!=='undefined'&&(P.india||P.cc==='IN');
 const maps=(q)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);
 const dir=(la,lo,q)=>la!=null?'https://www.google.com/maps/dir/?api=1&destination='+la+','+lo:maps(q);
 const tel=p=>String(p).split(/[\/,;]| or /i)[0].replace(/[^\d+]/g,'');
 const guessD=j=>{const t=String((typeof S!=='undefined'&&S.mloc)||'').toLowerCase();if(t){const i=j.districts.findIndex(d=>d.toLowerCase().split(/[ ()]+/).some(w=>w.length>3&&t.includes(w)));if(i>=0)return i}return j.districts.indexOf('Pune')};
 const ico={pin:'<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  ph:'<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  go:'<svg viewBox="0 0 24 24"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>'};
 const sp=()=>SV[X.svc]||['all',0,{},['h104'],'hospital'];
 const helps=(spc,dn)=>{const hs=(spc[3]||[]).map(h=>H[h]).filter(Boolean);
  return`<div class="dx-help">${hs.map(([n,l])=>`<a class="btn sm pri" href="tel:${n.replace(/\D/g,'')}">${ico.ph}<span><b>${n}</b> ${esc(l)}</span></a>`).join('')}<a class="btn sm" href="${maps(spc[4]+' near me')}" target="_blank" rel="noopener">${ico.go}Directions: ${esc(spc[4])} near me</a>${dn?`<a class="btn sm" href="${maps(spc[4]+' in '+dn+', Maharashtra')}" target="_blank" rel="noopener">${ico.pin}${esc(spc[4])} in ${esc(dn.replace(/ \(.*\)/,''))}</a>`:''}</div>`};
 function shell(s){
  const spc=sp();
  return`<div class="dx" id="dx"><div class="dx-h">${ico.pin}<div><b>${esc(String(svName(s)).replace(/<[^>]*>/g,''))}: Maharashtra dashboard and directory</b><span>${spc[0]?'Real data from official registries, all 36 districts':'Helplines and live directions'}</span></div></div>
   ${helps(spc,'')}
   ${spc[0]?`<div class="dx-tabs" role="tablist">${G.map(g=>`<button type="button" class="dx-tab${g.id===X.g?' on':''}" data-dx="g" data-v="${g.id}" role="tab" aria-selected="${g.id===X.g}">${g.n}</button>`).join('')}</div>`:''}
   <div id="dx-body"><p class="small muted dx-load">Loading Maharashtra data…</p></div></div>`;
 }
 function filters(j,g){
  const ts=X.ts||g.t;
  const subs=ts.length>1?`<div class="dx-subs"><button type="button" class="chip${!X.sub?' on':''}" data-dx="sub" data-v="">All</button>${ts.map(k=>`<button type="button" class="chip${X.sub===k?' on':''}" data-dx="sub" data-v="${k}">${esc(j.types[j.ti[k]])}</button>`).join('')}</div>`:'';
  return`<div class="dx-f"><label><span>District</span><select class="inp" data-dx="d"><option value="-1"${X.d===-1?' selected':''}>All 36 districts</option>${j.districts.map((d,i)=>`<option value="${i}"${X.d===i?' selected':''}>${esc(d)}</option>`).join('')}</select></label>
   <label><span>Search name, taluka, village or PIN</span><input class="inp" data-dx="q" value="${esc(X.q)}" placeholder="e.g. Haveli, Wagholi or 412207" autocomplete="off"></label>
   <label><span>Ownership</span><select class="inp" data-dx="own"><option value="">All</option><option value="0"${X.own==='0'?' selected':''}>Government</option><option value="1"${X.own==='1'?' selected':''}>Private</option></select></label></div>
   <div class="dx-subs">${subs?'':''}<label class="dx-chk"><input type="checkbox" data-dx="abdm"${X.abdm?' checked':''}> ABDM linked only</label><label class="dx-chk"><input type="checkbox" data-dx="tf"${X.tf?' checked':''}> Open 24×7 only</label></div>${subs}`;
 }
 function facRow(j,f){
  const dn=j.districts[f[2]],own=['Government','Private','PPP'][f[8]],ty=j.types[f[1]];
  const where=[f[4],f[3]&&f[3]!==f[4]?f[3]+' taluka':'',dn,f[5]].filter(Boolean).join(', ');
  return`<li class="dx-r"><div class="dx-n">${esc(f[0])}</div><div class="dx-b"><span class="dx-tag">${esc(ty)}</span><span class="dx-tag ${f[8]===0?'gov':'pvt'}">${own}</span>${f[9]?'<span class="dx-tag abdm">ABDM linked</span>':''}${f[10]?'<span class="dx-tag">24×7</span>':''}</div>
   <div class="dx-a">${esc(where)}</div><div class="dx-act"><a class="btn sm" href="${dir(f[6],f[7],f[0]+', '+dn)}" target="_blank" rel="noopener">${ico.go}Directions</a><a class="btn sm" href="${maps(f[0]+' '+(f[3]||'')+' '+dn+' Maharashtra')}" target="_blank" rel="noopener">${ico.ph}Find phone on Maps</a></div></li>`;
 }
 function labRow(j,l){
  const dn=l[1]>=0?j.districts[l[1]]:l[2];const where=[l[3],l[2],l[4]].filter(Boolean).join(', ');const t=tel(l[5]);
  return`<li class="dx-r"><div class="dx-n">${esc(l[0])}</div><div class="dx-b"><span class="dx-tag nabl">NABL accredited</span>${l[6]?`<span class="dx-tag">Cert ${esc(l[6])}</span>`:''}${l[7]?`<span class="dx-tag">Valid till ${esc(l[7])}</span>`:''}</div>
   <div class="dx-a">${esc(where)}</div>${l[8].length?`<div class="dx-a small">${esc(l[8].join(' · '))}</div>`:''}
   <div class="dx-act">${t?`<a class="btn sm pri" href="tel:${t}">${ico.ph}${esc(l[5])}</a>`:''}<a class="btn sm" href="${maps(l[0]+', '+dn)}" target="_blank" rel="noopener">${ico.go}Directions</a></div></li>`;
 }
 function medRow(m){
  return`<li class="dx-r"><div class="dx-n">${esc(m[0])}</div><div class="dx-b"><span class="dx-tag">${esc(m[1])}</span>${m[3]?`<span class="dx-tag">${m[3].split('').map(c=>LV[c]||c).join(', ')} care</span>`:''}</div><div class="dx-a">${esc(m[2])}</div></li>`;
 }
 const fmt=n=>Number(n).toLocaleString('en-IN');
 const pct=(a,b)=>b?Math.round(a*100/b)+'%':'–';
 function bars(rows,max,sel,clickable){
  return`<ul class="dx-bars">${rows.map(([lab,v,i])=>`<li class="${sel===i?'on':''}"${clickable?` data-dx="bd" data-v="${i}" role="button" tabindex="0"`:''} title="${esc(lab)}: ${fmt(v)}"><span class="dx-bl">${esc(lab)}</span><span class="dx-bt"><i style="width:${max?Math.max(1.5,v*100/max):0}%"></i></span><b>${fmt(v)}</b></li>`).join('')}</ul>`;
 }
 function dash(j,g,F){
  const T=F.length,gov=F.filter(f=>f[8]===0).length,ab=F.filter(f=>f[9]).length,tf=F.filter(f=>f[10]).length;
  const byD=j.districts.map((d,i)=>[d.replace(/ \(.*\)/,''),0,i]);F.forEach(f=>byD[f[2]][1]++);byD.sort((a,b)=>b[1]-a[1]);
  const byT={};F.forEach(f=>byT[f[1]]=(byT[f[1]]||0)+1);const tr=Object.entries(byT).map(([k,v])=>[j.types[k],v,+k]).sort((a,b)=>b[1]-a[1]);
  const dsel=X.d>=0?byD.find(r=>r[2]===X.d):null,rank=dsel?byD.indexOf(dsel)+1:0;
  let extra='';
  if(g.nabl){const L=j.labs.filter(l=>l[1]>=0);const bl=j.districts.map((d,i)=>[d.replace(/ \(.*\)/,''),0,i]);L.forEach(l=>bl[l[1]][1]++);bl.sort((a,b)=>b[1]-a[1]);
   extra=`<div class="dx-card"><b>NABL accredited labs by district (${fmt(j.labs.length)} labs, all with phone)</b>${bars(bl.filter(r=>r[1]).slice(0,12),bl[0][1],X.d,1)}</div>`}
  if(g.meds){const bs={};j.meds.forEach(m=>bs[m[1]]=(bs[m[1]]||0)+1);const r=Object.entries(bs).sort((a,b)=>b[1]-a[1]).slice(0,10);
   extra=`<div class="dx-card"><b>Essential medicines (NLEM 2022) by therapeutic group: ${fmt(j.meds.length)} medicines</b>${bars(r.map(([k,v])=>[k.replace(/^Medicines (used )?(in|for) (the )?/i,''),v,-9]),r[0][1],-1,0)}</div>`}
  return`<div class="dx-dash"><div class="dx-kpis">
    <div class="dx-k"><b>${fmt(T)}</b><span>facilities in Maharashtra</span></div>
    <div class="dx-k"><b>${pct(gov,T)}</b><span>government (${fmt(gov)})</span></div>
    <div class="dx-k"><b>${pct(ab,T)}</b><span>ABDM linked (${fmt(ab)})</span></div>
    <div class="dx-k"><b>${pct(tf,T)}</b><span>open 24×7 (${fmt(tf)})</span></div>
    ${dsel?`<div class="dx-k sel"><b>${fmt(dsel[1])}</b><span>in ${esc(dsel[0])}, rank ${rank} of 36</span></div>`:''}</div>
   <div class="dx-grid"><div class="dx-card"><b>By district (tap a district to see its list)</b>${bars(byD.filter(r=>r[1]),byD[0][1],X.d,1)}</div>
   <div class="dx-col">${tr.length>1?`<div class="dx-card"><b>By facility type</b>${bars(tr,tr[0][1],-1,0)}</div>`:''}${extra}</div></div></div>`;
 }
 function body(){
  const el=document.getElementById('dx-body');if(!el)return;const j=X.data;const spc=sp();
  if(!j){el.innerHTML='<p class="small muted dx-load">Loading Maharashtra data…</p>';load().then(body,()=>{const e=document.getElementById('dx-body');if(e)e.innerHTML='<p class="small muted">The directory could not be loaded. Check your connection and open this service again.</p>'});return}
  if(X.d===-2)X.d=guessD(j);
  if(!spc[0]){
   const T=j.fac.length;
   el.innerHTML=`<div class="dx-note">Government health registries do not list places for this service, so there is no official Maharashtra directory or count for it yet. Use the directions and helpline buttons above, which search live on Google Maps.</div>
    <p class="dx-src">For reference, Maharashtra's registered health facilities: ${fmt(T)} in 36 districts, including ${fmt(j.fac.filter(f=>f[1]===j.ti.phc).length)} PHCs and ${fmt(j.fac.filter(f=>f[1]===j.ti.hosp).length)} hospitals.</p>`;return}
  const g=G.find(x=>x.id===X.g),q=X.q.trim().toLowerCase(),qs=q.split(/\s+/).filter(Boolean),hit=s=>qs.every(w=>s.includes(w));
  const base=(X.sub?[X.sub]:(X.ts||g.t)).map(k=>j.ti[k]);
  const F=j.fac.filter(f=>base.includes(f[1])&&(X.own===''||String(f[8])===X.own||(X.own==='1'&&f[8]===2))&&(!X.abdm||f[9])&&(!X.tf||f[10]));
  let h=dash(j,g,F)+`<div class="dx-dir"><b class="dx-dh">Directory with contact and directions</b>`+filters(j,g);
  if(g.id==='clin')h+=`<div class="dx-note"><b>About doctors:</b> this list shows registered clinics and hospitals where doctors practise. Doctors' personal mobile numbers are not published. To check a doctor's registration, use the <a href="https://www.nmc.org.in/information-desk/indian-medical-register/" target="_blank" rel="noopener">NMC Indian Medical Register</a>. For a free online consultation, use <a href="https://esanjeevani.mohfw.gov.in/" target="_blank" rel="noopener">eSanjeevani</a>.</div>`;
  let mh='';
  if(g.meds){
   const ms=j.meds.filter(m=>!qs.length||hit(m.s));
   mh=`<div class="dx-sec"><b>Essential medicines (NLEM 2022): ${ms.length.toLocaleString('en-IN')} of ${j.meds.length}</b><span class="small muted">Buy them as low-cost generics at a <a href="${maps('Jan Aushadhi Kendra '+(X.d>=0?j.districts[X.d]:'')+' Maharashtra')}" target="_blank" rel="noopener">Jan Aushadhi Kendra near you</a>. Prices: <a href="https://janaushadhi.gov.in/productportfolio/ProductmrpList" target="_blank" rel="noopener">Jan Aushadhi MRP list</a>.</span></div>
    <ul class="dx-l">${ms.slice(0,X.n).map(medRow).join('')}</ul>${ms.length>X.n?`<button type="button" class="btn dx-more" data-dx="more">Show more medicines (${(ms.length-X.n).toLocaleString('en-IN')} left)</button>`:''}`;
  }
  if(g.nabl&&(!X.sub||X.sub==='lab')){
   const ls=j.labs.filter(l=>(X.d<0||l[1]===X.d)&&(!qs.length||hit(l.s)));
   h+=`<div class="dx-sec"><b>NABL accredited labs with phone: ${ls.length}</b><span class="small muted">From the NABL directory. Call to confirm tests, timings and home collection.</span></div><ul class="dx-l">${ls.slice(0,X.n).map(l=>labRow(j,l)).join('')||'<li class="dx-empty">No NABL lab found here. Try All districts or a nearby city.</li>'}</ul>`;
  }
  const fs=F.filter(f=>(X.d<0||f[2]===X.d)&&(!qs.length||hit(f.s)));
  h+=`<div class="dx-sec"><b>${g.meds?'Registered pharmacies':g.nabl?'Other registered labs and imaging centres':g.n}: ${fs.length.toLocaleString('en-IN')}</b><span class="small muted">${X.d>=0?esc(j.districts[X.d]):'All districts'} · National Health Authority facility registry</span></div>
    <ul class="dx-l">${fs.slice(0,X.n).map(f=>facRow(j,f)).join('')||'<li class="dx-empty">Nothing found. Try another district, or clear the search and filters.</li>'}</ul>${fs.length>X.n?`<button type="button" class="btn dx-more" data-dx="more">Show more (${(fs.length-X.n).toLocaleString('en-IN')} left)</button>`:''}`;
  h+=mh+`</div><p class="dx-src">Sources: ${esc(j.src.fac)}; ${esc(j.src.labs)}; ${esc(j.src.meds)}. Government registries do not publish phone numbers for most PHCs and hospitals, so use "Find phone on Maps" or the health helpline 104. In an emergency call 108. Details can change, so confirm before you visit.</p>`;
  el.innerHTML=h;
 }
 const orig=window.svcPanel;
 if(typeof orig==='function'){
  window.svcPanel=function(s){const h=orig(s);if(!isIN()||!SV[s.k])return h;
   if(X.svc!==s.k){X.svc=s.k;const spc=SV[s.k];X.g=spc[0]||'all';X.ts=spc[1]||null;X.sub='';X.n=30;X.q='';X.own=spc[2].own||'';X.abdm=!!spc[2].abdm;X.tf=!!spc[2].tf}
   const i=h.indexOf('<div class="ss-body">');setTimeout(body,0);return i<0?h+shell(s):h.slice(0,i+21)+shell(s)+h.slice(i+21)};
 }
 let tq;
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-dx]');if(!b||!b.closest('#dx'))return;const k=b.dataset.dx;
  if(k==='g'){X.g=b.dataset.v;X.sub='';X.ts=null;X.n=30;document.querySelectorAll('#dx .dx-tab').forEach(t=>{const on=t.dataset.v===X.g;t.classList.toggle('on',on);t.setAttribute('aria-selected',on)});body()}
  else if(k==='sub'){X.sub=b.dataset.v;X.n=30;body()}
  else if(k==='more'){X.n+=30;body()}
  else if(k==='bd'){X.d=+b.dataset.v;X.n=30;body();const l=document.querySelector('#dx .dx-dir');if(l)l.scrollIntoView({behavior:'smooth',block:'start'})}});
 document.addEventListener('keydown',e=>{const b=e.target.closest&&e.target.closest('#dx [data-dx="bd"]');if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();b.click()}});
 document.addEventListener('change',e=>{const t=e.target;if(!t.closest||!t.closest('#dx'))return;if(t.dataset.dx==='d'){X.d=+t.value;X.n=30;body()}if(t.dataset.dx==='own'){X.own=t.value;X.n=30;body()}if(t.dataset.dx==='abdm'){X.abdm=t.checked;X.n=30;body()}if(t.dataset.dx==='tf'){X.tf=t.checked;X.n=30;body()}});
 document.addEventListener('input',e=>{const t=e.target;if(!t.closest||!t.closest('#dx')||t.dataset.dx!=='q')return;X.q=t.value;X.n=30;clearTimeout(tq);tq=setTimeout(()=>{const pos=t.selectionStart;body();const n=document.querySelector('#dx [data-dx="q"]');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}},220)});
 const st=document.createElement('style');
 st.textContent=`.dx{min-width:0;max-width:100%;border:1px solid #CFE0F5;background:#fff;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;margin-bottom:14px}
 .dx svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
 .dx-h{display:flex;gap:12px;align-items:flex-start;color:#012D61}.dx-h>svg{width:24px;height:24px;margin-top:2px}.dx-h b{display:block;font-size:19px}.dx-h span{font-size:14px;color:#5D6D82}
 .dx-tabs{max-width:100%;min-width:0;display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}.dx-tab{flex:none;border:1px solid #CFE0F5;background:#F3F8FE;color:#012D61;border-radius:999px;padding:9px 14px;font:600 14.5px/1 inherit;cursor:pointer}
 .dx-tab.on{background:#0B57D0;border-color:#0B57D0;color:#fff}
 .dx-f{display:grid;grid-template-columns:1fr 1.4fr .8fr;gap:10px}.dx-f label{display:flex;flex-direction:column;gap:5px;font-weight:600;font-size:14px;min-width:0}.dx-f .inp{height:46px;font-size:15.5px;width:100%}
 .dx-subs{display:flex;flex-wrap:wrap;gap:6px}.dx-subs .chip{cursor:pointer}.dx-subs .chip.on{background:#012D61;color:#fff;border-color:#012D61}
 .dx-note{background:#FFF6E5;border:1px solid #F2D9A6;border-radius:12px;padding:12px 14px;font-size:14.5px;line-height:1.5;color:#4A3608}.dx-note a{color:#0B57D0}
 .dx-sec{display:flex;flex-direction:column;gap:2px;margin-top:4px}.dx-sec b{font-size:16px;color:#012D61}.dx-sec a{color:#0B57D0}
 .dx-l{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;border:1px solid #E3EAF3;border-radius:12px;overflow:hidden}
 .dx-r{padding:12px 14px;display:flex;flex-direction:column;gap:6px;border-top:1px solid #E3EAF3}.dx-r:first-child{border-top:0}
 .dx-n{font-weight:700;font-size:16px;color:#14213D}.dx-a{font-size:14px;color:#4A5568;line-height:1.45}
 .dx-b{display:flex;flex-wrap:wrap;gap:5px}.dx-tag{font-size:12px;font-weight:600;padding:3px 8px;border-radius:999px;background:#EEF2F8;color:#33445C}.dx-tag.gov{background:#E6F4EA;color:#137333}.dx-tag.pvt{background:#F3E8FD;color:#6A1B9A}.dx-tag.abdm{background:#E8F0FE;color:#0B57D0}.dx-tag.nabl{background:#E6F4EA;color:#137333}
 .dx-act{display:flex;flex-wrap:wrap;gap:8px}.dx-act .btn{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;font-size:14px;text-decoration:none}
 .dx-more{align-self:flex-start;min-height:44px}.dx-empty{padding:14px;color:#5D6D82;font-size:14.5px}.dx-src{margin:0;font-size:12.5px;color:#5D6D82;line-height:1.5}
 @media(max-width:760px){.dx-f{grid-template-columns:1fr}}
 .dx-help{display:flex;flex-wrap:wrap;gap:8px}.dx-help .btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:6px 12px;font-size:14px;text-decoration:none;max-width:100%;white-space:normal;text-align:left;line-height:1.3}.dx-help .btn b{font-weight:800}
 .dx-dash{display:flex;flex-direction:column;gap:12px}.dx-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
 .dx-k{background:#F3F8FE;border:1px solid #DCE8F7;border-radius:12px;padding:12px}.dx-k b{display:block;font-size:24px;color:#012D61;line-height:1.1}.dx-k span{font-size:13px;color:#4A5568}.dx-k.sel{background:#012D61;border-color:#012D61}.dx-k.sel b,.dx-k.sel span{color:#fff}
 .dx-grid{display:grid;grid-template-columns:1.1fr 1fr;gap:10px}.dx-col{display:flex;flex-direction:column;gap:10px;min-width:0}
 .dx-card{border:1px solid #E3EAF3;border-radius:12px;padding:12px;min-width:0}.dx-card>b{display:block;font-size:14.5px;color:#14213D;margin-bottom:8px}
 .dx-bars{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;max-height:330px;overflow:auto}
 .dx-bars li{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;align-items:center;gap:8px;font-size:13px;padding:3px 4px;border-radius:6px}
 .dx-bars li[data-dx]{cursor:pointer}.dx-bars li[data-dx]:hover{background:#F3F8FE}.dx-bars li.on{background:#E8F0FE;font-weight:700}
 .dx-bl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#33445C}.dx-bt{height:10px;background:#EEF2F8;border-radius:3px;overflow:hidden}.dx-bt i{display:block;height:100%;background:#0B57D0;border-radius:0 4px 4px 0}.dx-bars li.on .dx-bt i{background:#012D61}
 .dx-bars b{font-size:12.5px;color:#14213D;min-width:44px;text-align:right}
 .dx-dir{display:flex;flex-direction:column;gap:12px;border-top:1px solid #E3EAF3;padding-top:12px}.dx-dh{font-size:17px;color:#012D61}
 .dx-chk{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:600;color:#33445C;margin-right:8px}.dx-chk input{width:18px;height:18px}
 @media(max-width:760px){.dx-grid{grid-template-columns:1fr}}`;
 document.head.appendChild(st);
})();
