// Live, real places for each service: opens Google Maps for the service near the chosen area.
(function(){
 const IN={phc:['Primary Health Centre','Community Health Centre','Ayushman Arogya Mandir','Sub Centre'],asha:['Primary Health Centre','Anganwadi centre'],
  bpo:['district hospital'],clinic:['clinic','general physician'],doctors:['doctor','general physician','cardiologist','diabetologist','gynaecologist','paediatrician'],
  pharmacy:['pharmacy','Jan Aushadhi Kendra','24 hour medical store'],lab:['pathology lab','diagnostic centre','blood test lab'],radio:['MRI centre','CT scan centre','X-ray centre','ultrasound centre'],
  govhosp:['government hospital','district hospital','civil hospital'],pvthosp:['private hospital','nursing home','multispeciality hospital'],specialty:['dialysis centre','cancer hospital','heart hospital','eye hospital'],
  dental:['dental clinic'],mental:['psychiatrist','mental health clinic','de-addiction centre'],ayush:['ayurvedic hospital','homeopathy clinic','unani clinic'],physio:['physiotherapy clinic','rehabilitation centre'],
  homecare:['home nursing service','palliative care','old age home'],device:['medical equipment store','surgical store'],scheme:['Ayushman Bharat PMJAY hospital','Ayushman card centre'],blood:['blood bank'],
  supply:['district drug warehouse','medical wholesaler'],program:['district health office'],hr:['district health office'],training:['medical college','nursing college'],research:['medical research institute'],
  abha:['Ayushman card centre','Common Service Centre'],immun:['vaccination centre','Primary Health Centre'],crvs:['birth and death registration office','municipal corporation office'],
  hfr:['hospital'],hpr:['doctor'],census:['tehsil office'],dash:['district health office'],gis:['district health office'],env:['pollution control board office','water testing laboratory'],
  amb:['ambulance service','hospital emergency'],cc:['district hospital'],surv:['district health office','district hospital'],ngo:['health NGO','charitable hospital'],
  yogactr:['yoga centre'],nutra:['ayurvedic medical store','nutrition store'],spiritual:['meditation centre'],stemcell:['stem cell bank','IVF centre'],
  npncd:['NCD clinic','diabetes clinic','hypertension clinic'],ntep:['TB treatment centre','DOTS centre','chest hospital'],nvbdcp:['malaria test centre','dengue test lab'],polio:['vaccination centre','child immunisation centre'],
  nipi:['Anganwadi centre','Primary Health Centre'],nphce:['geriatric clinic','old age home'],nmhp:['psychiatrist','mental hospital'],pmndp:['dialysis centre'],npcbvi:['eye hospital','eye clinic'],
  nohp:['dental clinic','dental college'],nppcd:['ENT hospital','hearing aid centre'],nacp:['ICTC HIV testing centre','ART centre'],nvhcp:['hepatitis treatment centre','gastroenterologist'],
  nrcp:['anti rabies vaccination centre'],snake:['hospital emergency','government hospital'],ntcp:['tobacco cessation centre','de-addiction centre'],nlep:['leprosy hospital','skin specialist'],
  nppcf:['water testing laboratory'],niddcp:['Primary Health Centre'],matru:['maternity hospital','gynaecologist','women and children hospital'],aarti:['temple','gurudwara','church','mosque'],
  mvu:['veterinary hospital','veterinary doctor'],pashu:['veterinary medical store'],lsd:['veterinary hospital'],fmd:['veterinary hospital'],brucella:['veterinary hospital'],ppr:['veterinary hospital'],
  poultry:['veterinary hospital','poultry farm supplies'],csf:['veterinary hospital'],ascad:['veterinary hospital'],npdd:['milk dairy cooperative'],sdcfpo:['milk dairy cooperative'],
  gokul:['artificial insemination centre cattle','veterinary hospital'],nlm:['animal husbandry office'],ahidf:['animal husbandry office'],lcss:['animal husbandry office'],billing:['hospital']};
 const NONE=['phr','consult','mpi','term','shr','engine','analytics','kpo','rx','follow','new','schemes','Jun'];
 const terms=s=>{if(NONE.includes(s.k))return[];if(P.india&&IN[s.k])return IN[s.k];const n=String(svName(s)).replace(/<[^>]*>/g,'').replace(/\s*\(.*?\)/g,'');return IN[s.k]?[n]:[n]};
 const defLoc=()=>S.mloc||(P.si&&P.si!=='all'&&P.st?`${P.st}, ${P.co.n}`:P.co.n);
 const url=(q,loc)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(loc?`${q} in ${loc}`:`${q} near me`);
 const pin='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
 function block(s){
  const ts=terms(s);
  if(!ts.length)return`<div class="mq"><div class="mq-h"><b>Online service</b></div><p class="small muted">This service works online through the portal, so there is no place to visit. Log in to use it.</p></div>`;
  const loc=defLoc();
  return`<div class="mq" data-mq="${esc(s.k)}"><div class="mq-h">${pin}<b>Find a real ${esc(ts[0].toLowerCase())} near you</b></div>
   <p class="small muted">Live results from Google Maps: name, village or area, address, phone number, opening hours and directions. Tap a result in Maps to call or get directions.</p>
   <label class="mq-l"><span>Village, city or PIN code</span><input class="inp" id="mq-loc" value="${esc(loc)}" autocomplete="off" placeholder="e.g. Wagholi, Pune or 412207"></label>
   <div class="mq-btns"><a class="btn pri mq-go" data-q="${esc(ts[0])}" href="${url(ts[0],loc)}" target="_blank" rel="noopener">${pin}Show ${esc(ts[0].toLowerCase())} on map</a><a class="btn" href="${url(ts[0],'')}" target="_blank" rel="noopener">Near my location</a></div>
   ${ts.length>1?`<div class="mq-chips"><span class="small muted">Also search:</span>${ts.slice(1).map(q=>`<a class="chip mq-go" data-q="${esc(q)}" href="${url(q,loc)}" target="_blank" rel="noopener">${esc(q)}</a>`).join('')}</div>`:''}
   <p class="mq-note">Places, names and phone numbers come from Google Maps and are not checked by this portal.</p></div>`;
 }
 const orig=window.svcPanel;
 if(typeof orig==='function'){
  window.svcPanel=function(s){const h=orig(s);const i=h.indexOf('<div class="ss-body">');return i<0?h+block(s):h.slice(0,i+21)+block(s)+h.slice(i+21)};
 }
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='mq-loc'){S.mloc=e.target.value;const loc=e.target.value.trim();document.querySelectorAll('.mq-go').forEach(a=>{a.href=url(a.dataset.q,loc)})}});
 const st=document.createElement('style');
 st.textContent=`.mq{border:1px solid #CFE0F5;background:#F3F8FE;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px;margin-bottom:14px}
 .mq-h{display:flex;align-items:center;gap:10px;font-size:18px;color:#012D61}.mq-h svg,.mq-btns svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
 .mq-l{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:15px}.mq-l .inp{height:48px;font-size:16px}
 .mq-btns{display:flex;flex-wrap:wrap;gap:10px}.mq-btns .btn{display:inline-flex;align-items:center;gap:8px;min-height:46px;text-decoration:none}
 .mq-chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mq-chips .chip{text-decoration:none}
 .mq-note{margin:0;font-size:13px;color:#5D6D82}`;
 document.head.appendChild(st);
})();
