// All-India official figures for the 111 services: a dashboard page and a line in every service panel (India only).
(function(){
 if(typeof SV==='undefined')return;
 // [figure, what it counts, source, as of]
 const D={
  abha:['96.43 crore','ABHA health IDs created','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  phr:['110 crore','health records linked to ABHA','ABDM figures via Digital Health News','12 Aug 2026'],
  phc:['1.86 lakh','Ayushman Arogya Mandirs functional; 31,882 primary and 6,359 community health centres (HDI 2022-23)','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  consult:['50,00,92,730','eSanjeevani teleconsultations (cumulative)','MoHFW figures','15 Sep 2026'],
  doctors:['13,88,185','registered allopathic doctors','PIB, Parliament reply','27 Mar 2026'],
  hpr:['10.50 lakh','healthcare professionals on HPR','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  hfr:['5.47 lakh','health facilities on HFR','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  ayush:['7,51,768','registered AYUSH practitioners (12,500 AYUSH Arogya Mandirs)','PIB, Parliament reply','27 Mar 2026'],
  lab:['2,283','NABL-accredited medical laboratories','NABL directory','2026'],
  pharmacy:['20,149','Jan Aushadhi Kendras in 776 districts','Department of Pharmaceuticals','30 Jun 2026'],
  meddir:['2,110','medicines in the Jan Aushadhi basket (plus 315 surgicals)','Department of Pharmaceuticals','30 Jun 2026'],
  govhosp:['714','district hospitals (plus 1,340 sub-divisional hospitals)','Health Dynamics of India 2022-23, MoHFW','2023'],
  pvthosp:['18,882','private hospitals empanelled under AB PM-JAY','National Health Authority','Aug 2026'],
  scheme:['39,728','hospitals empanelled under AB PM-JAY (20,846 public)','National Health Authority','Aug 2026'],
  billing:['13.25 crore','hospital admissions under AB PM-JAY, worth Rs 2.03 lakh crore','National Health Authority','31 Aug 2026'],
  pmndp:['1,856','PMNDP dialysis centres with 13,535 machines in 751 districts','PIB factsheet','30 Jun 2026'],
  specialty:['524','Day Care Cancer Centres (plus 770 district NCD clinics)','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  npncd:['6,410','NCD clinics at Community Health Centres','PIB factsheet, Ayushman Bharat','12 Aug 2026'],
  blood:['4,263','licensed blood centres','DGHS, Blood Transfusion Services','2026'],
  mental:['47,75,644','Tele-MANAS calls handled (helpline 14416)','MoHFW figures','Oct 2026'],
  nmhp:['53','Tele-MANAS cells in 36 States/UTs','MoHFW figures','Oct 2026'],
  ntep:['26.07 lakh','TB cases notified in 2024 (6,77,541 Ni-kshay Mitras)','NTEP, MoHFW','2025'],
  training:['818','medical colleges, including 23 AIIMS','PIB','2026'],
  immun:['11.87 crore','children registered on U-WIN (and 3.96 crore pregnant women)','PIB','Mar 2026']
 };
 window.IN111=D;
 const name=s=>String(svName(s)).replace(/<[^>]*>/g,'');
 const GN=k=>{try{return t(GROUPS[k]||'')}catch(e){return GROUPS[k]||''}};
 /* ---- dashboard page (modal) ---- */
 let open=false,q='',only=false;
 function page(){
  const rows=SV.filter(s=>(!only||D[s.k])&&(!q||(name(s)+' '+(D[s.k]?D[s.k][1]:'')).toLowerCase().includes(q.toLowerCase())));
  const have=SV.filter(s=>D[s.k]).length;
  return`<div class="i1-scrim" data-i1="close"></div><div class="i1-modal" role="dialog" aria-label="All-India data for 111 services">
   <div class="i1-h"><div><span class="i1-eye">Bharat · All-India</span><h2>Official data for all 111 services</h2><p>${have} services have a published national figure. The rest show "No official national figure" instead of an estimate.</p></div><button class="i1-x" data-i1="close" aria-label="Close">×</button></div>
   <div class="i1-k">${['abha','phc','consult','scheme','pharmacy','doctors'].map(k=>D[k]?`<div><b>${D[k][0]}</b><span>${D[k][1]}</span></div>`:'').join('')}</div>
   <div class="i1-f"><input class="inp" id="i1-q" placeholder="Search a service" value="${esc(q)}"><label><input type="checkbox" id="i1-only"${only?' checked':''}> Only services with data</label></div>
   <div class="i1-t"><table><thead><tr><th>#</th><th>Service</th><th>Group</th><th class="r">All-India figure</th><th>What it counts</th><th>Source · as of</th></tr></thead><tbody>
   ${rows.map((s,i)=>{const d=D[s.k];return`<tr><td>${SV.indexOf(s)+1}</td><td><button class="i1-l" data-a="svc-pick" data-s="${s.k}">${esc(name(s))}</button></td><td>${esc(GN(s.grp))}</td>
    ${d?`<td class="r"><b>${esc(d[0])}</b></td><td>${esc(d[1])}</td><td class="i1-s">${esc(d[2])} · ${esc(d[3])}</td>`:`<td class="r i1-na">—</td><td class="i1-na" colspan="2">No official national figure</td>`}</tr>`}).join('')}
   </tbody></table></div></div>`;
 }
 function draw(){let el=document.getElementById('i1-root');if(!open){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='i1-root';document.body.appendChild(el)}el.innerHTML=page()}
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-i1]');if(b){e.preventDefault();open=b.dataset.i1==='open';draw();return}
  if(e.target.closest&&e.target.closest('#i1-root [data-a="svc-pick"]')){open=false;draw()}});
 document.addEventListener('input',e=>{if(e.target.id==='i1-q'){q=e.target.value;const p=e.target.selectionStart;draw();const n=document.getElementById('i1-q');if(n){n.focus();n.setSelectionRange(p,p)}}});
 document.addEventListener('change',e=>{if(e.target.id==='i1-only'){only=e.target.checked;draw()}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){open=false;draw()}});
 /* ---- button above the services, and a line in every panel ---- */
 const osec=window.svcSection;
 if(typeof osec==='function')window.svcSection=function(){const h=osec.apply(this,arguments);if(!P.india)return h;
  const btn=`<div class="i1-bar"><span>All-India official data for the 111 services</span><button class="btn" data-i1="open">📊 Open the 111-service data page</button></div>`;
  const i=h.indexOf('<div class="svx-grid"');const j=i>=0?i:h.indexOf('<div class="lp-path"');const k=j>=0?j:h.indexOf('<div class="ss-wrap');return k<0?btn+h:h.slice(0,k)+btn+h.slice(k)};
 const opan=window.svcPanel;
 if(typeof opan==='function')window.svcPanel=function(s){const h=opan.apply(this,arguments);if(!P.india)return h;const d=D[s.k];
  const box=`<div class="i1-box"><span class="i1-eye">All-India</span>${d?`<b>${esc(d[0])}</b><span>${esc(d[1])}</span><small>Source: ${esc(d[2])} · ${esc(d[3])}</small>`:`<span>No official national figure is published for this service.</span>`}<button class="i1-lnk" data-i1="open">All 111 services →</button></div>`;
  const i=h.indexOf('<div class="ss-body">');return i<0?h+box:h.slice(0,i+21)+box+h.slice(i+21)};
 const st=document.createElement('style');
 st.textContent=`.i1-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid #E1E8F2;border-radius:14px;padding:12px 16px;margin:4px 0 16px;background:#fff}.i1-bar span{font-weight:700;color:#14213D}
 .i1-box{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;border:1px solid #E1E8F2;border-radius:14px;padding:12px 14px;margin-bottom:14px;background:#fff}.i1-box b{font-size:22px;color:#14213D}.i1-box small{flex-basis:100%;color:#5D6D82}
 .i1-eye{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#1A73E8}.i1-lnk{margin-left:auto;background:none;border:0;color:#1A73E8;font-weight:700;cursor:pointer}
 .i1-scrim{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:300}
 .i1-modal{position:fixed;inset:4vh 4vw;z-index:301;background:#fff;border-radius:18px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.25)}
 .i1-h{display:flex;justify-content:space-between;gap:12px;padding:20px 24px 8px}.i1-h h2{margin:4px 0;font-size:26px}.i1-h p{margin:0;color:#5D6D82}
 .i1-x{width:40px;height:40px;border-radius:50%;border:1px solid #D1D5DB;background:#fff;font-size:22px;cursor:pointer}
 .i1-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;padding:8px 24px}.i1-k div{border:1px solid #E1E8F2;border-radius:12px;padding:10px 12px}.i1-k b{display:block;font-size:20px}.i1-k span{font-size:12.5px;color:#5D6D82}
 .i1-f{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:8px 24px}.i1-f .inp{height:42px;min-width:240px;flex:1}.i1-f label{display:flex;gap:6px;align-items:center;font-weight:600}
 .i1-t{overflow:auto;padding:0 24px 20px;flex:1}.i1-t table{width:100%;border-collapse:collapse;font-size:14px}.i1-t th{position:sticky;top:0;background:#fff;text-align:left;padding:10px 8px;border-bottom:2px solid #E1E8F2;font-size:12.5px;color:#5D6D82;text-transform:uppercase;letter-spacing:.04em}
 .i1-t td{padding:9px 8px;border-bottom:1px solid #EEF2F7;vertical-align:top}.i1-t .r{text-align:right;white-space:nowrap}.i1-s{color:#5D6D82;font-size:12.5px}.i1-na{color:#9AA4B2}
 .i1-l{background:none;border:0;padding:0;font:inherit;font-weight:700;color:#14213D;cursor:pointer;text-align:left}.i1-l:hover{color:#1A73E8}
 @media(max-width:760px){.i1-modal{inset:0;border-radius:0}.i1-t td:nth-child(3),.i1-t th:nth-child(3){display:none}}`;
 document.head.appendChild(st);
 if(typeof render==='function')try{render()}catch(e){}
})();
