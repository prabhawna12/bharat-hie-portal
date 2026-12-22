const BH_IMG={card:'img/bh-card.jpg',pm:'img/bh-pm.jpg',aam:'img/bh-aam.jpg',app:'img/bh-app.png',staff:'img/bh-staff.jpg'};
// ================= One home design for every country; only the details change =================
// Indonesian strings for the new home (other languages fall back to English)
const BH_ID={"360° care for every {d}":"Layanan 360° untuk setiap {d}","We are here for you,":"Kami hadir untuk Anda,","We are there for you,":"Kami hadir untuk Anda,","at every step":"di setiap langkah",
"From your first check-up at the {c} to recovery at home, one connected team looks after you: doctors, nurses, {w}, pharmacists, labs and a helpline that calls you back. One Citizen, One Health Card, and you never have to find your way alone.":"Dari cek kesehatan pertama di {c} sampai pulih di rumah, satu tim yang terhubung menjaga Anda: dokter, perawat, {w}, apoteker, laboratorium, dan layanan yang menelepon balik. Satu warga, satu kartu kesehatan, dan Anda tidak perlu mencari jalan sendirian.",
"The Government is with you, from the village to the district hospital.":"Pemerintah bersama Anda, dari desa sampai rumah sakit daerah.",
"Health check-ups":"Cek kesehatan","Doctors & specialists":"Dokter & spesialis","Medicines & lab tests":"Obat & pemeriksaan lab","Care at home":"Perawatan di rumah","Ambulance {n}":"Ambulans {n}","Health helpline {n}":"Layanan kesehatan {n}",
"What are you looking for":"Apa yang Anda cari","Select location":"Pilih lokasi","Select category":"Pilih kategori","Search":"Cari","All of {s}":"Seluruh {s}","Join Live":"Tonton langsung","{t} of {c}":"{t} {c}",
"At your village":"Di desa Anda","A complete health check at the {c}":"Pemeriksaan kesehatan lengkap di {c}",
"Preventive and diagnostic care, instant tele-consultation, telemedicine and generic medicines, delivered to the doorstep of every village. Every test report is recorded directly in the citizen’s health record.":"Layanan pencegahan dan diagnostik, konsultasi jarak jauh, telemedisin, dan obat generik, sampai ke setiap desa. Setiap hasil pemeriksaan langsung tercatat di rekam kesehatan warga.",
"diagnostic devices on the Setu platform":"alat diagnostik di platform Setu","health parameters in one screening":"parameter kesehatan dalam satu skrining","visit, with results in your record":"kunjungan, hasil langsung di rekam medis",
"Get your Health Card":"Dapatkan kartu kesehatan","Find a centre near me":"Cari fasilitas terdekat","One Citizen, One Health Card":"Satu warga, satu kartu kesehatan","One card that opens your health record anywhere":"Satu kartu untuk membuka rekam kesehatan Anda di mana saja",
"A consent-based complete health record for every citizen, linked to the {id}. Show the card at any connected hospital, clinic, lab or pharmacy and your history opens in seconds.":"Rekam kesehatan lengkap berbasis persetujuan untuk setiap warga, terhubung dengan {id}. Tunjukkan kartu di rumah sakit, klinik, laboratorium, atau apotek yang terhubung dan riwayat Anda terbuka dalam hitungan detik.",
"Linked to your ID":"Terhubung dengan ID Anda","Your national health identity on the card":"Identitas kesehatan nasional di kartu","Complete record":"Rekam medis lengkap","Screenings, reports and prescriptions in one place":"Skrining, hasil, dan resep di satu tempat","Consent-based":"Berbasis persetujuan","Nothing is shared without your permission":"Tidak ada yang dibagikan tanpa izin Anda","Globally accessible":"Dapat diakses di mana saja","A health record card that works wherever you are treated":"Kartu rekam kesehatan yang berlaku di mana pun Anda berobat",
"Sample card. Personal details are masked.":"Contoh kartu. Data pribadi disamarkan.","Sample card":"Contoh kartu","Health Card":"Kartu Kesehatan","Personal Health and Family Welfare":"Kesehatan pribadi dan keluarga","Globally Accessible Health Record Card":"Kartu rekam kesehatan yang berlaku global","Valid from":"Berlaku sejak","Scan for details":"Pindai untuk detail",
"Citizen Health Card & Mobile App":"Kartu kesehatan & aplikasi warga","Your health record, in your pocket":"Rekam kesehatan Anda, di genggaman","Identity, payments and now health: the Health Card brings health security to every citizen.":"Identitas, pembayaran, dan kini kesehatan: kartu kesehatan memberi rasa aman bagi setiap warga.",
"Telemedicine":"Telemedisin","Consult a doctor from home":"Konsultasi dokter dari rumah","Tests & Reports":"Pemeriksaan & hasil","From booking to report":"Dari pemesanan sampai hasil","Health ID":"ID kesehatan","Your digital health identity":"Identitas kesehatan digital Anda","Mother & child":"Ibu & anak","Mother and child health":"Kesehatan ibu dan anak","Health Guidance":"Panduan kesehatan","Mental health & fitness":"Kesehatan jiwa & kebugaran","Generic Medicines":"Obat generik","Affordable medicine information":"Informasi obat terjangkau",
"And more: jobs, farming information, grievance redressal, emergency help and government schemes.":"Dan lainnya: lowongan kerja, informasi pertanian, pengaduan, bantuan darurat, dan program pemerintah.","Log in with your ID":"Masuk dengan ID Anda","Welcome":"Selamat datang","Reports":"Hasil","Profile":"Profil","Help":"Bantuan",
"User journey":"Alur pengguna","What happens, step by step, for each user":"Apa yang terjadi, langkah demi langkah, untuk setiap pengguna","Choose a user to see their journey. Each step opens the matching screen in the portal.":"Pilih pengguna untuk melihat alurnya. Setiap langkah membuka layar yang sesuai di portal.",
"Citizen / patient":"Warga / pasien","{c} staff":"Petugas {c}","Doctor / specialist":"Dokter / spesialis","District and state health office":"Dinas kesehatan daerah",
"Register now":"Daftar sekarang","Open my vitals":"Buka tanda vital","Open my reports":"Buka hasil saya","Open registration":"Buka pendaftaran","Open tests":"Buka pemeriksaan","Open the list":"Buka daftar","Open a record":"Buka rekam medis","Open my queue":"Buka antrean","Open analytics":"Buka analitik","Open medicine analytics":"Buka analitik obat","Open call queue":"Buka antrean panggilan","Open Command Centre":"Buka pusat komando",
"One health card, one login and connected care for every citizen.":"Satu kartu kesehatan, satu akun, dan layanan terhubung untuk setiap warga.","Find healthcare near me":"Cari layanan kesehatan terdekat","Emergency":"Gawat darurat","Contact":"Kontak","Prototype for discussion · Demonstration data":"Prototipe untuk diskusi · Data demonstrasi","Health camps":"Kegiatan kesehatan","FAQ & help":"FAQ & bantuan","Complaints & feedback":"Pengaduan & masukan"};
const T=(s,v)=>{let o=(typeof LANG!=='undefined'&&LANG==='id'&&BH_ID[s])?BH_ID[s]:t(s);if(v)o=o.replace(/\{(\w+)\}/g,(m,k)=>v[k]!=null?v[k]:m);return o};
function bhCtx(){
 const cc=P.cc,india=P.india;
 const c=india?'Ayushman Arogya Mandir':cc==='MY'?'Klinik Kesihatan':cc==='ID'?'Puskesmas':'primary health centre';
 const dem={IN:'Indian',ID:'Indonesian',MY:'Malaysian'}[cc];
 const d=dem?(LANG==='id'&&cc==='ID'?'warga Indonesia':dem):`citizen of ${P.co.n}`;
 const w=india?'ASHAs':cc==='ID'?'kader':cc==='MY'?'KOSPEN volunteers':'community health workers';
 const em0=String(P.pr.em||'').replace(/\s*\(.*\)/,''),em=/\d/.test(em0)?em0:'',help=P.pr.help&&/\d/.test(P.pr.help)?String(P.pr.help).replace(/^[^\d]*/,''):'';
 const id=india?'ABHA':P.pr.id||'National Health ID';
 const flag={IN:'linear-gradient(90deg,#FF9933 0 33.3%,#fff 33.3% 66.6%,#138808 66.6%)',ID:'linear-gradient(90deg,#CE1126 0 50%,#fff 50%)',MY:'linear-gradient(90deg,#010066 0 34%,#CC0001 34% 67%,#FFCC00 67%)'}[cc]||'linear-gradient(90deg,#012D61,#0057B8 60%,#8CC5FF)';
 const h=HOG[cc]||['Head of Government','—'];
 const RTL=['ar','ur','fa','he','ps','prs','sd','ks','dv','ckb','ug','yi','syr','arc'];
 const rtl=RTL.includes(LANG)||RTL.includes(P.co.lg)||document.documentElement.dir==='rtl';
 return{cc,india,c,d,w,em,help,id,flag,h,rtl,photo:india?BH_IMG.pm:pmPhoto()};
}
const BH_CAT=()=>FIND_TYPES.filter(g=>!/animal/i.test(g[0])).map(g=>[g[0],g[1].slice(0,10)]);
function bhUJ(x){
 const call=x.help?`the ${x.help} health helpline`:'the health helpline';
 return{
 citizen:{n:T('Citizen / patient'),who:`Anyone in ${P.co.n} who wants screening, treatment and one health record across the ${x.c}, clinics and hospitals.`,steps:[
  ['Register and get your Health Card',`Register at your ${x.c} with your ${x.id} and mobile number, or online. Your Health Card is created and linked to your record.`,`${x.c} · online`,'open-reg',null,null,T('Register now')],
  ['Get screened',`Blood pressure, sugar, BMI, ECG, SpO₂ and more are checked on the Setu devices at the ${x.c}. Every reading goes straight into your record.`,x.c],
  ['See your results and risk flag','Log in with your ID. Results show a Green, Yellow or Red flag and what it means.','Citizen app','as','citizen','vitals',T('Open my vitals')],
  ['Get a call if you are at risk',`Red flag: ${call} calls within 1 hour. Yellow flag: within 48 hours.${x.em?` In an emergency, call ${x.em}.`:''}`,'Helpline'],
  ['See the doctor','In person or by tele-consultation. The doctor opens your record by ID and sends an e-Prescription.','Doctor'],
  ['Collect medicines and reports','Medicines from the pharmacy against the e-Prescription; the lab uploads reports to your record.','Pharmacy · lab','as','citizen','reports',T('Open my reports')],
  ['Follow-up until controlled','Refill reminders, repeat screening and referral to hospital if needed, with a summary sent back to your centre.','Follow-up']]},
 clinic:{n:T('{c} staff',{c:x.c}),who:`Nurses, midwives and ${x.w} working at the ${x.c}.`,steps:[
  ['Register the citizen',`Enter name, mobile, age, sex, village and ${x.id}. The system creates the Health ID.`,'Register','as','phcop','reg',T('Open registration')],
  ['Run the screening tests','Choose the citizen by ID, run the tests on the Setu devices and save the readings.','Tests','as','phcop','tests',T('Open tests')],
  ['Flags are raised automatically','Abnormal readings create a Red or Yellow flag. Red cases go to the helpline and the doctor’s queue at once.','Automatic'],
  ['Track everyone you registered','See every citizen registered here, their last test and their flag.','Register list','as','phcop','list',T('Open the list')]]},
 doctor:{n:T('Doctor / specialist'),who:'Doctor at a health centre, clinic or hospital connected to the exchange.',steps:[
  ['Open the record by ID','Enter the ID. Vitals, tests, reports and past prescriptions load from every connected facility.','Record','as','doctor','hie',T('Open a record')],
  ['Write the e-Prescription','Add medicines with dose, frequency and days, and order lab tests. It goes to the pharmacy and the record.','e-Prescription'],
  ['Work the queue and follow-ups','See today’s consultations, red-flag patients and scheduled follow-ups.','Queue','as','doctor','queue',T('Open my queue')]]},
 admin:{n:T('District and state health office'),who:'District and regional health officers and the national programme team.',steps:[
  ['Watch live analytics','Registrations, screenings, flags and control rates by district.','Dashboard','as','admin','analytics',T('Open analytics')],
  ['See which medicines are used where','Medicine use by district, rising demand and stock-out risk.','Medicines','as','admin','meds',T('Open medicine analytics')],
  ['Run the helpline queue','Red and yellow flags waiting for a call, with deadlines.','Helpline','as','admin','bpo',T('Open call queue')],
  ['Command Centre for red flags','Every high-risk case tracked until it is resolved.','Command Centre','as','admin','cc',T('Open Command Centre')]]}};
}
function bhJourney(x){
 const UJ=bhUJ(x),k=UJ[S.bj]?S.bj:'citizen',J=UJ[k];
 return`<div class="hw-h"><span class="eyebrow">${T('User journey')}</span><h2>${T('What happens, step by step, for each user')}</h2><p class="muted">${T('Choose a user to see their journey. Each step opens the matching screen in the portal.')}</p></div>
 <div class="bj-tabs" role="tablist">${Object.entries(UJ).map(([id,j])=>`<button role="tab" data-a="bj-tab" data-k="${id}" aria-selected="${id===k}">${j.n}</button>`).join('')}</div>
 <div class="bj-who"><span><b>${J.n}.</b> ${J.who}</span></div>
 <ol class="bj-steps">${J.steps.map((s,i)=>`<li><span class="n">${i+1}</span><div><h3>${s[0]}</h3><p>${s[1]}</p><span class="tag">${s[2]}</span></div>${s[3]?`<button class="btn sm" data-a="${s[3]}" ${s[4]?`data-r="${s[4]}"`:''} ${s[5]?`data-t="${s[5]}"`:''}>${s[6]} →</button>`:'<span class="sp"></span>'}</li>`).join('')}</ol>`;
}
function bhLocOpts(H){
 const map=P.india?IN_D:P.cc==='MY'&&typeof MY_D!=='undefined'?MY_D:P.cc==='ID'&&typeof ID_D!=='undefined'?ID_D:null;
 if(map)return Object.entries(map).map(([st,ds])=>`<optgroup label="${esc(st)}"><option value="${esc(st)}" ${H.loc===st?'selected':''}>${T('All of {s}',{s:esc(st)})}</option>${ds.map(d=>`<option value="${esc(d+', '+st)}" ${H.loc===d+', '+st?'selected':''}>${esc(d)}</option>`).join('')}</optgroup>`).join('');
 const list=(typeof STATES!=='undefined'&&STATES[P.cc])||P.areas||[];
 return list.map(n=>`<option value="${esc(n)}" ${H.loc===n?'selected':''}>${esc(n)}</option>`).join('');
}
function bhHero(x){
 const ic={s:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',pin:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',lay:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/></svg>'};
 const H=S.bh||{},yt='https://www.youtube.com/results?search_query='+encodeURIComponent(x.h[1]+' live');
 const ini=x.h[1].split(/\s+/).filter(w=>/^[A-Z]/.test(w)).slice(0,2).map(w=>w[0]).join('');
 const care=[['M4 12h4l2-5 4 10 2-5h4',T('Health check-ups')],['M6 3v6a4 4 0 0 0 8 0V3M10 13v2a5 5 0 0 0 10 0v-2',T('Doctors & specialists')],['M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7zM7 10l7 7',T('Medicines & lab tests')],['M3 11l9-7 9 7v9H3zM9 20v-6h6v6',T('Care at home')]];
 if(x.em)care.push(['M1 13V7h12v6M13 9h4l3 3v4h-7M1 13h12v3H1zM5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM7 8.5v3M5.5 10h3',T('Ambulance {n}',{n:esc(x.em)})]);
 if(x.help)care.push(['M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',T('Health helpline {n}',{n:esc(x.help)})]);
 const role=T('{t} of {c}',{t:t(x.h[0]),c:P.co.n});
 return`<section class="bx bx-photo${x.rtl?' bx-rtl':''}" aria-labelledby="bxh" style="--flag:${x.flag}"><div class="bx-bg">${x.photo?`<img src="${x.photo}" alt="${esc(x.h[1])}, ${esc(role)}">`:`<div class="bx-noph"><span>${esc(ini||'—')}</span><label for="pmphoto">Add official photo</label><input type="file" id="pmphoto" accept="image/*" hidden></div>`}<span class="bx-blur" aria-hidden="true"></span><div class="bx-cap bx-cap-m"><span>${esc(role)}</span><b>${esc(x.h[1])}</b></div></div><div class="wrapx bx-in">
  <div class="bx-txt">
   <span class="bx-kick">${T('360° care for every {d}',{d:x.d})}</span>
   <h1 id="bxh">${T('We are there for you,')} <em>${T('at every step')}</em></h1>
   <p class="bx-lead">${T('From your first check-up at the {c} to recovery at home, one connected team looks after you: doctors, nurses, {w}, pharmacists, labs and a helpline that calls you back. One Citizen, One Health Card, and you never have to find your way alone.',{c:x.c,w:x.w})}</p>
   <div class="bx-srow"><form class="bx-bar" role="search" onsubmit="return false">
    <label class="f">${ic.s}<input id="bh-q" placeholder="${T('What are you looking for')}" value="${esc(H.q||'')}" aria-label="${T('What are you looking for')}"></label>
    <label class="f">${ic.pin}<select id="bh-loc" aria-label="${T('Select location')}"><option value="">${T('Select location')}</option>${bhLocOpts(H)}</select></label>
    <label class="f">${ic.lay}<select id="bh-cat" aria-label="${T('Select category')}"><option value="">${T('Select category')}</option>${BH_CAT().map(([g,xs])=>`<optgroup label="${esc(t(g))}">${xs.map(o=>`<option value="${o[0]}" ${H.cat===o[0]?'selected':''}>${esc(o[1])}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <button class="bx-go" type="button" data-a="bh-go">${T('Search')} ${ic.s}</button>
   </form></div>
   <div class="bx-cap bx-cap-d"><span>${esc(role)}</span><b>${esc(x.h[1])}</b></div>
  </div>
 </div><div class="bx-live"><span class="bx-live-n"><small>${esc(role)}</small><b>${esc(x.h[1])}</b></span><a href="${yt}" target="_blank" rel="noopener"><span class="live-dot" aria-hidden="true"></span>${T('Join Live')}</a></div></section>`;
}
function bhGo(){
 const q=(document.getElementById('bh-q')||{}).value||'',loc=(document.getElementById('bh-loc')||{}).value||'',cat=(document.getElementById('bh-cat')||{}).value||'';
 S.bh={q,loc,cat};
 const all=FIND_TYPES.flatMap(g=>g[1]);let it=all.find(o=>o[0]===cat);
 if(!it&&q.trim()){const ql=q.trim().toLowerCase();it=all.find(o=>o[1].toLowerCase().includes(ql)||o[2].toLowerCase().includes(ql))}
 S.find={type:it?it[0]:'sp0',loc:loc||P.co.n,q:q.trim()&&!it?q.trim():'',done:true};
 S.view='find';S.sel=null;S.modal=null;render();window.scrollTo(0,0);
}
function bhCardHTML(x){
 const name=P.persona||'—';
 const ini=String(name).split(/\s+/).map(w=>w[0]).slice(0,2).join('');
 const seed=[...P.cc].reduce((a,ch)=>a*31+ch.charCodeAt(0),7);const no=('00'+String(seed*7919+48151623).padStart(14,'0')).slice(0,16).replace(/(\d{4})(?=\d)/g,'$1 ');
 let q='';for(let i=0;i<49;i++){const on=((i*7+3)%5<2)||[0,1,7,8,5,6,12,13,35,36,42,43].includes(i);q+=`<i style="background:${on?'#0D0D33':'transparent'}"></i>`}
 return`<div class="hc-card" role="img" aria-label="${esc(T('Sample card'))}: ${esc(T('Health Card'))}, ${esc(P.co.n)}"><div class="hc-top"><span class="hc-flag">${typeof flagE==='function'?flagE(P.cc):''}</span><span class="hc-cn"><b>${esc(P.co.n)}</b><small>${esc(T('Personal Health and Family Welfare'))}</small></span><span class="hc-title">${esc(T('Health Card'))}</span></div>
  <div class="hc-body"><span class="hc-av">${esc(ini)}</span><div class="hc-id"><b>${esc(name)}</b><span>${esc(x.id)}</span><span>${esc(T('Valid from'))}: 01/26</span></div><div class="hc-qr" aria-hidden="true">${q}</div></div>
  <div class="hc-no">${esc(no)}</div><div class="hc-foot">${esc(T('Globally Accessible Health Record Card'))}<em>${esc(T('Sample card'))}</em></div></div>`;
}
function bhPhoneHTML(x){
 const app=[['M6 3v6a4 4 0 0 0 8 0V3M10 13v2a5 5 0 0 0 10 0v-2','Telemedicine'],['M2 12h4l2-6 3 12 3-9 2 3h6','Tests & Reports'],['M3 6h18v12H3zM3 10h18M7 15h4','Health ID'],['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6','Mother & child'],['M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z','Health Guidance'],['M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7zM7 10l7 7','Generic Medicines']];
 const first=String(P.persona||'').split(/\s+/)[0];
 return`<div class="ph-mock" role="img" aria-label="Citizen app home screen"><div class="ph-scr"><div class="ph-hd"><span class="ph-av">${esc(first[0]||'')}</span>${esc(T('Welcome'))} ${esc(first)}</div>
  <div class="ph-ban"><b>${esc(P.co.n)}</b><span>${esc(T('One Citizen, One Health Card'))}</span></div>
  <div class="ph-grid">${app.map(a=>`<span><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a[0]}"/></svg></i>${esc(T(a[1]))}</span>`).join('')}</div>
  <div class="ph-nav"><span>⌂</span><span>${esc(T('Reports'))}</span><b>${esc(T('Help'))}</b><span>${esc(T('Profile'))}</span></div></div></div>`;
}
function bhHome(){
 if(!bhHome.tr&&typeof TR!=='undefined'){TR.id=TR.id||{};Object.assign(TR.id,BH_ID);bhHome.tr=1}
 const x=bhCtx();
 const app=[['Telemedicine','Consult a doctor from home'],['Tests & Reports','From booking to report'],['Health ID','Your digital health identity'],['Mother & child','Mother and child health'],['Health Guidance','Mental health & fitness'],['Generic Medicines','Affordable medicine information']];
 const feats=[['Linked to your ID','Your national health identity on the card'],['Complete record','Screenings, reports and prescriptions in one place'],['Consent-based','Nothing is shared without your permission'],['Globally accessible','A health record card that works wherever you are treated']];
 return`${bhHero(x)}
 <section class="lx-panel" aria-label="${esc(t('WHO News'))}"><div class="wrapx lx-pin">${ticker()}</div></section>
 <div class="hgrid"><div class="hmain">
 <section class="sec" id="services">${svcSection()}</section>
 <section class="sec bx-feat" id="aam" aria-labelledby="aamh">
  <figure><img src="${x.india?BH_IMG.aam:BH_IMG.staff}" alt="${x.india?'Health workers at an Ayushman Arogya Mandir with Setu screening devices and a medicine counter':'Doctor, nurse and health worker at a primary health centre'}"><figcaption>${x.india?'An HIE-linked Ayushman Arogya Mandir with the Setu screening devices':esc(T('A complete health check at the {c}',{c:x.c}))}</figcaption></figure>
  <div class="txt"><span class="eyebrow">${T('At your village')}</span><h2 id="aamh">${T('A complete health check at the {c}',{c:x.c})}</h2>
   <p class="muted">${T('Preventive and diagnostic care, instant tele-consultation, telemedicine and generic medicines, delivered to the doorstep of every village. Every test report is recorded directly in the citizen’s health record.')}</p>
   <div class="bx-k3"><div><b>18</b><span>${T('diagnostic devices on the Setu platform')}</span></div><div><b>220</b><span>${T('health parameters in one screening')}</span></div><div><b>1</b><span>${T('visit, with results in your record')}</span></div></div>
   <div class="row"><button class="btn pri" data-a="open-reg">${T('Get your Health Card')}</button><button class="btn" data-a="find">${T('Find a centre near me')}</button></div></div>
 </section>
 <section class="sec bx-feat rev bx-cardsec" id="card" aria-labelledby="cardh">
  <div class="txt"><span class="eyebrow">${T('One Citizen, One Health Card')}</span><h2 id="cardh">${T('One card that opens your health record anywhere')}</h2>
   <p class="muted">${T('A consent-based complete health record for every citizen, linked to the {id}. Show the card at any connected hospital, clinic, lab or pharmacy and your history opens in seconds.',{id:esc(x.id)})}</p>
   <ul>${feats.map(a=>`<li><i aria-hidden="true"></i><span><b>${T(a[0])}</b>${T(a[1])}</span></li>`).join('')}</ul>
   <div class="row"><button class="btn pri" data-a="open-reg">${T('Get your Health Card')}</button></div></div>
  <figure class="bx-card">${x.india?`<img src="${BH_IMG.card}" alt="Sample Health Card with the citizen’s photo, health ID number and QR code">`:bhCardHTML(x)}<figcaption>${x.india?T('Sample card. Personal details are masked.'):T('Sample card')}</figcaption></figure>
 </section>
 <section class="sec bx-feat rev" id="app" aria-labelledby="apph">
  <div class="txt"><span class="eyebrow">${T('Citizen Health Card & Mobile App')}</span><h2 id="apph">${T('Your health record, in your pocket')}</h2>
   <p class="muted">${x.india?'Aadhaar gave us identity, UPI made payments easy; now the Health Card will bring health security to every citizen.':T('Identity, payments and now health: the Health Card brings health security to every citizen.')}</p>
   <ul>${app.map(a=>`<li><i aria-hidden="true"></i><span><b>${T(a[0])}</b>${T(a[1])}</span></li>`).join('')}</ul>
   <p class="small muted">${T('And more: jobs, farming information, grievance redressal, emergency help and government schemes.')}</p>
   <div class="row"><button class="btn pri" data-a="open-login">${T('Log in with your ID')}</button></div></div>
  <figure class="app">${x.india?`<img src="${BH_IMG.app}" alt="Citizen mobile app home screen with telemedicine, tests, ABHA and other services">`:bhPhoneHTML(x)}</figure>
 </section>
 <section class="sec bj" id="journey">${bhJourney(x)}</section>
 </div></div>`;
}
document.addEventListener('click',e=>{const el=e.target.closest&&e.target.closest('[data-a="bj-tab"],[data-a="bh-go"]');if(!el)return;e.stopPropagation();e.preventDefault();if(el.dataset.a==='bh-go'){bhGo();return}S.bj=el.dataset.k;render();const j=document.getElementById('journey');if(j)j.scrollIntoView({block:'start'})},true);

// ================= site footer (all countries) =================
function bhFooter(){
 const ic=p=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
 const brand=(typeof CNAME!=='undefined'&&CNAME&&!P.india)?CNAME+' HIE Portal':'Bharat HIE Portal';const x=bhCtx();
 return`<footer id="contact" class="bf"><div class="bf-top"><div class="wrapx bf-top-in">
  <div class="bf-say"><h2>${T('One health card, one login and connected care for every citizen.')}</h2><p>${t("Hospitals, doctors, pharmacies, labs, blood banks and NGOs exchange records through a consent-based exchange aligned with ABDM.")}</p></div>
  <div class="bf-cta"><button class="bf-btn p" data-a="open-reg">${T("Register now")}</button><button class="bf-btn g" data-a="find">${T("Find healthcare near me")}</button></div>
 </div></div>
 <div class="wrapx bf-help">
  <div class="bf-call">${ic('M1 13V7h12v6M13 9h4l3 3v4h-7M1 13h12v3H1zM5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z')}<span><small>${T("Emergency")}</small><b>${x.em?T('Ambulance {n}',{n:esc(x.em)}):T('Emergency')}</b></span></div>
  <div class="bf-call">${ic('M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2')}<span><small>${T("Help")}</small><b>${x.help?T('Health helpline {n}',{n:esc(x.help)}):t('Help')}</b></span></div>
  <div class="bf-call">${ic('M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18')}<span><small>${T("Contact")}</small><b>${t("Support desk: 9 am – 9 pm")}</b></span></div>
 </div>
 <div class="wrapx bf-cols">
  <div class="bf-brand"><b class="bf-name">${esc(brand)}</b><p>${t("Preventive · predictive · connected care")}</p></div>
  <nav aria-label="${t("Citizens")}"><b>${t("Citizens")}</b><button class="flink" data-a="open-login">${t("My Health Record")}</button><button class="flink" data-a="appt">${t("Book appointment")}</button><button class="flink" data-a="find">${T("Find healthcare near me")}</button><button class="flink" data-a="camps">${T("Health camps")}</button></nav>
  <nav aria-label="${t("Providers")}"><b>${t("Providers")}</b><button class="flink" data-a="open-reg">${t("Register facility")}</button><span>${t("API documentation")}</span><span>${t("Integration sandbox")}</span><span>${t("Verification status")}</span></nav>
  <nav aria-label="${T("Help")}"><b>${T("Help")}</b><button class="flink" data-a="faq">${T("FAQ & help")}</button><button class="flink" data-a="griev">${T("Complaints & feedback")}</button><span>${t("Privacy policy")}</span><span>${t("Consent manager")}</span></nav>
 </div>
 <div class="wrapx bf-bt"><span>© 2026 ${esc(brand)}</span><span class="sp"></span><span>${T("Prototype for discussion · Demonstration data")}</span></div>
 </footer>`;
}

// One header: the top-bar options (search, location, language, log in) sit in the main header row
(function(){
 const mq=window.matchMedia('(max-width:760px)');
 const place=()=>{const hdr=document.querySelector('.lx-hdr');if(!hdr)return;const main=hdr.querySelector('.lx-main'),util=hdr.querySelector('.lx-util');if(!main||!util)return;
  if(mq.matches){if(util.parentElement!==hdr||util.nextElementSibling!==main)hdr.insertBefore(util,main);return}
  const pill=main.querySelector('.lx-pill');
  if(pill&&!pill.getAttribute('aria-label')){const n=pill.textContent.trim();if(n){pill.setAttribute('aria-label',n);pill.title=n}}
  if(pill&&pill.parentElement===main){if(util.parentElement!==main||util.nextElementSibling!==pill)main.insertBefore(util,pill)}
  else if(util.parentElement!==main)main.appendChild(util)};
 if(mq.addEventListener)mq.addEventListener('change',place);window.addEventListener('resize',place);
 new MutationObserver(place).observe(document.documentElement,{childList:true,subtree:true});
 if(document.readyState!=='loading')place();else document.addEventListener('DOMContentLoaded',place);
})();

// SOS button next to "Find healthcare near me" in the header
(function(){
 const place=()=>{const h=document.querySelector('.lx-hdr .lx-main'),f=document.querySelector('.fab-sos');if(!h||!f)return;const nav=h.querySelector('.lx-nav'),mob=window.matchMedia('(max-width:760px)').matches;let slot=document.querySelector('.lx-sos-slot');if(!slot){slot=document.createElement('span');slot.className='lx-sos-slot'}
  if(mob||!nav){if(slot.parentElement!==h)h.appendChild(slot)}else{const more=nav.querySelector('.lx-more');if(more){if(slot.nextElementSibling!==more||slot.parentElement!==nav)nav.insertBefore(slot,more)}else if(slot.parentElement!==nav)nav.appendChild(slot)}
  if(f.parentElement!==slot)slot.appendChild(f)};
 window.addEventListener('resize',place);
 new MutationObserver(place).observe(document.documentElement,{childList:true,subtree:true});
 if(document.readyState!=='loading')place();else document.addEventListener('DOMContentLoaded',place);
})();
