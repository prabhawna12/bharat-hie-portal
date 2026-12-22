// Country details, part 2: honorific titles for every head of government, Indian Governors and
// Chief Ministers with their honorifics, country Health Card and app with the leader's photo,
// per-country centre photo, bigger logo, a bigger fresh-blue WHO belt and a clean white page.
(function(){
 if(typeof HOG==='undefined')return;
 /* ---------- 1. Honorifics for heads of government ---------- */
 const BY_CC={IN:'Shri',AE:'H.H.',KW:'H.H.',SA:'HRH',BH:'HRH',OM:'His Majesty',BN:'His Majesty',VA:'His Holiness',
  GB:'The Rt Hon',CA:'The Rt Hon',NZ:'The Rt Hon',AU:'The Hon',MY:"YAB Dato' Seri",NP:'Rt. Hon.',BD:"Hon'ble",LK:'Hon.',QA:'H.E.'};
 const BY_TITLE=[[/captains regent|co-presidents/i,'Their Excellencies'],[/king|sultan/i,'His Majesty'],[/president/i,'H.E.'],[/prime minister|premier|chancellor|head of government|chair|chairman|minister of state|taoiseach/i,'H.E.']];
 const honor=(cc,title)=>{if(BY_CC[cc])return BY_CC[cc];for(const[re,h]of BY_TITLE)if(re.test(title||''))return h;return'H.E.'};
 window.HONOR_RAW=window.HONOR_RAW||{};
 Object.keys(HOG).forEach(cc=>{const v=HOG[cc];if(!v||!v[1]||v[1]==='—')return;
  if(!HONOR_RAW[cc])HONOR_RAW[cc]=v[1];const raw=HONOR_RAW[cc],pre=honor(cc,v[0]);
  if(raw.indexOf(pre)!==0)v[1]=pre+' '+raw});
 /* ---------- 2. Chief Ministers and Governors of India ---------- */
 const FEMALE=['Rekha Gupta','Anandiben Patel'];
 const shri=n=>(FEMALE.includes(n)?'Smt. ':'Shri ')+n;
 if(typeof CM!=='undefined'){window.CM_RAW=window.CM_RAW||Object.assign({},CM);Object.keys(CM_RAW).forEach(k=>{CM[k]=shri(CM_RAW[k])})}
 // Source: Wikipedia "List of current Indian governors" (stored copy of 30 Nov 2026) and "2026 in India"
 const GOV={"Andhra Pradesh":["Governor","Syed Abdul Nazeer"],"Arunachal Pradesh":["Governor","Kaiwalya Trivikram Parnaik"],"Assam":["Governor","Lakshman Acharya"],
  "Bihar":["Governor","Syed Ata Hasnain"],"Chhattisgarh":["Governor","Ramen Deka"],"Goa":["Governor","Ashok Gajapati Raju"],"Gujarat":["Governor","Acharya Devvrat"],
  "Haryana":["Governor","Ashim Kumar Ghosh"],"Himachal Pradesh":["Governor","Kavinder Gupta"],"Jharkhand":["Governor","Santosh Kumar Gangwar"],"Karnataka":["Governor","Thawar Chand Gehlot"],
  "Kerala":["Governor","Rajendra Arlekar"],"Madhya Pradesh":["Governor","Mangubhai C. Patel"],"Maharashtra":["Governor","Jishnu Dev Varma"],"Manipur":["Governor","Ajay Kumar Bhalla"],
  "Meghalaya":["Governor","C. H. Vijayashankar"],"Mizoram":["Governor","V. K. Singh"],"Nagaland":["Governor","Nand Kishore Yadav"],"Odisha":["Governor","Kambhampati Hari Babu"],
  "Punjab":["Governor","Gulab Chand Kataria"],"Rajasthan":["Governor","Haribhau Bagade"],"Sikkim":["Governor","Om Prakash Mathur"],"Tamil Nadu":["Governor (additional charge)","Rajendra Arlekar"],
  "Telangana":["Governor","Shiv Pratap Shukla"],"Tripura":["Governor","N. Indrasena Reddy"],"Uttar Pradesh":["Governor","Anandiben Patel"],"Uttarakhand":["Governor","Gurmit Singh"],
  "West Bengal":["Governor","R. N. Ravi"],"Andaman and Nicobar Islands":["Lieutenant Governor","Devendra Kumar Joshi"],"Chandigarh":["Administrator","Gulab Chand Kataria"],
  "Delhi":["Lieutenant Governor","Taranjit Singh Sandhu"],"Jammu and Kashmir":["Lieutenant Governor","Manoj Sinha"],"Ladakh":["Lieutenant Governor","Vinai Kumar Saxena"]};
 window.GOV_IN=GOV;
 function govBox(){
  if(!P.india)return'';
  if(!P.st)return`<section class="sbox gov"><div class="sbh"><span class="eyebrow">Hon'ble Governors</span></div><p class="small muted">Choose a state at the top to see its Hon'ble Governor.</p></section>`;
  const g=GOV[P.st];
  if(!g)return`<section class="sbox gov"><div class="sbh"><span class="eyebrow">Hon'ble Administrator</span><span class="flagc">${esc(P.st)}</span></div><p class="small muted">The current name for ${esc(P.st)} is being verified.</p></section>`;
  const ini=g[1].split(/\s+/).filter(w=>/^[A-Z]/.test(w)).slice(0,2).map(w=>w[0]).join('');
  return`<section class="sbox gov"><div class="sbh"><span class="eyebrow">Hon'ble ${esc(g[0])}</span><span class="flagc">${esc(P.st)}</span></div>
   <div class="gov-row"><span class="avatar" aria-hidden="true">${esc(ini)}</span><div><p class="muted small">Hon'ble ${esc(g[0])} of ${esc(P.st)}</p><h3>${esc(shri(g[1]))}</h3></div></div></section>`;
 }
 window.govBox=govBox;
 /* ---------- 3. Country Health Card and app with the leader's photo ---------- */
 const leader=()=>{const h=HOG[P.cc]||['',''];let ph='';try{ph=P.india?BH_IMG.pm:(typeof pmPhoto==='function'?pmPhoto():'')}catch(e){}return{role:h[0],name:h[1],ph}};
 const cname=()=>P.india?'Bharat':P.co.n;
 // Card and app keep the original images; only the leader photo on the card changes with the country.
 window.bhCardHTML=function(x){const L=leader();
  return`<span class="hc-wrap"><img src="${BH_IMG.card}" alt="Sample Health Card with the citizen’s photo, health ID number and QR code">${L.ph?`<span class="hc-lead"><img src="${L.ph}" alt="${esc(L.name)}"></span>`:''}</span>`};
 window.bhPhoneHTML=function(x){const L=leader();
  return`<span class="ap-wrap"><img src="${BH_IMG.app}" alt="Citizen mobile app home screen with telemedicine, tests, ABHA and other services">${L.ph?`<span class="ap-ban"><img src="${L.ph}" alt="${esc(L.name)}"></span><span class="ap-av"><img src="${L.ph}" alt=""></span>`:''}</span>`};
 /* ---------- 4. Centre photo per country ---------- */
 const STAFF_SVG=`<svg viewBox="0 0 640 400" role="img" aria-label="Health centre"><rect width="640" height="400" fill="#EEF4FD"/><rect x="150" y="150" width="340" height="190" rx="10" fill="#fff" stroke="#C9D8EE" stroke-width="4"/><path d="M130 160 320 70l190 90" fill="none" stroke="#1A73E8" stroke-width="10" stroke-linejoin="round"/><rect x="290" y="250" width="60" height="90" fill="#DCE8FB"/><rect x="190" y="190" width="70" height="50" rx="6" fill="#DCE8FB"/><rect x="380" y="190" width="70" height="50" rx="6" fill="#DCE8FB"/><rect x="304" y="112" width="32" height="88" rx="5" fill="#1A73E8"/><rect x="276" y="140" width="88" height="32" rx="5" fill="#1A73E8"/></svg>`;
 const staffPhoto=()=>{try{return localStorage.getItem('setu-staff-'+P.cc)||''}catch(e){return''}};
 const obh=window.bhHome;
 if(typeof obh==='function'){
  window.bhHome=function(){let h=obh.apply(this,arguments);const x=bhCtx();
   // Centre section: no photo, content only (all countries).
   h=h.replace(/(<section class="sec bx-feat" id="aam"[^>]*>)\s*<figure>[\s\S]*?<\/figure>/,'$1');
   return h};
 }
 document.addEventListener('change',e=>{if(e.target&&e.target.id==='st-file'&&e.target.files&&e.target.files[0]){const rd=new FileReader();rd.onload=()=>{
  const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),sc=Math.min(1,1200/im.width);c.width=im.width*sc;c.height=im.height*sc;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
   try{localStorage.setItem('setu-staff-'+P.cc,c.toDataURL('image/jpeg',.82))}catch(err){}render()};im.src=rd.result};rd.readAsDataURL(e.target.files[0])}});
 /* ---------- 5. Look ---------- */
 const st=document.createElement('style');
 st.textContent=`
 #aam.bx-feat{display:block}#aam .txt{max-width:none}
 .bx-feat .app .ap-wrap{position:relative;display:inline-block;line-height:0;max-width:100%}
 .bx-feat .app .ap-wrap>img{display:block;max-width:100%;height:auto}
 .bx-feat .app .ap-ban{position:absolute;left:56.5%;right:17.3%;top:19.46%;bottom:65.6%;overflow:hidden;border-radius:0 7px 7px 0;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 28%);mask-image:linear-gradient(90deg,transparent 0,#000 22%)}
 .bx-feat .app .ap-av{position:absolute;left:17.1%;width:7.6%;top:12.16%;aspect-ratio:1;border-radius:50%;overflow:hidden;background:#fff}
 .bx-feat .app .ap-ban img,.bx-feat .app .ap-av img{width:100%;height:100%;object-fit:cover;object-position:center 18%;filter:none;display:block}
 .bx-cardsec .bx-card .hc-wrap{position:relative;display:block;line-height:0;border-radius:22px;box-shadow:0 30px 60px rgba(6,26,58,.28);transform:perspective(1400px) rotateY(-8deg) rotateX(3deg);transition:transform .3s}
 .bx-cardsec .bx-card .hc-wrap:hover{transform:none}
 .bx-cardsec .bx-card .hc-wrap img{display:block;width:100%;height:auto;transform:none!important;box-shadow:none!important;border-radius:22px}
 .bx-cardsec .bx-card .hc-lead{position:absolute;left:64.5%;top:20%;right:.4%;bottom:.4%;overflow:hidden;background:#fff;border-radius:0 0 22px 0}
 .bx-cardsec .bx-card .hc-lead img{width:100%;height:100%!important;object-fit:cover;object-position:center 15%;border-radius:0!important}
 @media(max-width:860px){.bx-cardsec .bx-card .hc-wrap{transform:none}}
 html body .lx-brand{zoom:1.2}
 html[data-cc] .lx-panel,html[data-cc]:not(#_) .lx-panel{background:#1A73E8!important}
 html body .lx-panel .ticker{background:transparent!important;padding:10px 0!important}
 html body .lx-panel .tk-in{min-height:58px;font-size:17px!important}
 html body .lx-panel .tk-lab{font-size:16px!important;padding:8px 14px!important;background:#fff!important;color:#1A73E8!important;border-radius:999px}
 html body .lx-panel .tk-track a{color:#fff!important;font-size:17px!important}
 html body .lx-panel .tk-track time,html body .lx-panel .tk-note,html body .lx-panel .tk-sep{color:#DCE8FB!important;font-size:15px!important}
 html body,html body #app,html body main,html body .bj-who,html body .hgrid,html body .hmain,html body #services{background:#fff!important}
 .hc2{position:relative}.hc2 .hc-top{align-items:center}
 .hc2 .hc-pm{margin-left:auto;display:flex;flex-direction:column;align-items:center;gap:2px;max-width:96px;text-align:center}
 .hc2 .hc-pm img{width:58px;height:58px;border-radius:50%;object-fit:cover;object-position:center 12%;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.18)}
 .hc2 .hc-pm small{font-size:9.5px;line-height:1.15;font-weight:700}
 .ph2 .ph-hd{display:flex;align-items:center;gap:8px}.ph2 .ph-hd b{flex:1}
 .ph2 .ph-lead{display:flex;align-items:center;gap:10px;background:#EEF4FD;border-radius:14px;padding:8px 10px;margin:8px 0}
 .ph2 .ph-lead img{width:46px;height:46px;border-radius:50%;object-fit:cover;object-position:center 12%}
 .ph2 .ph-lead span{display:flex;flex-direction:column;min-width:0}.ph2 .ph-lead small{font-size:10.5px;color:#5E5E6C}.ph2 .ph-lead b{font-size:12.5px;line-height:1.2}
 .ph2 .ph-hi{font-weight:700;margin:4px 2px 8px}
 .ph2 .ph-grid{grid-template-columns:repeat(3,1fr)!important}
 .ph2 .ph-grid span{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
 .ph2 .ph-grid span img,.ph2 .ph-grid span svg{width:34px;height:34px}
 .ph2 .ph-grid em{font-style:normal;font-size:10px;line-height:1.2}
 #aam figure{position:relative}#aam figure>svg{width:100%;height:auto;display:block;border-radius:16px}
 .st-up{position:absolute;left:12px;top:12px;background:#fff;border:1px solid #D1D5DB;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;cursor:pointer}
 .sbox.gov .gov-row{display:flex;gap:12px;align-items:center}.sbox.gov h3{font-size:18px;margin:2px 0 0}.sbox.gov .avatar{width:52px;height:52px;font-size:18px}`;
 document.head.appendChild(st);
 if(typeof render==='function')try{render()}catch(e){}
})();
