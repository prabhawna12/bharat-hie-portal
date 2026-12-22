// Layout tweaks: CM Live and online-doctor banners beside the services, no floating health-assistant
// button, and no tricolour / orange / green lines anywhere.
(function(){
 /* ---- 1. CM Live + Doctor on duty beside the services grid ---- */
 function sideHtml(){
  if(typeof sideBoxes!=='function')return'';
  let raw='';try{raw=sideBoxes()}catch(e){return''}
  const tpl=document.createElement('template');tpl.innerHTML=raw;
  const secs=[...tpl.content.querySelectorAll('section.sbox')];
  const cm=secs.find(s=>s.classList.contains('cm'));
  const out=(cm?cm.outerHTML:'');
  return out?`<aside class="svx-side" aria-label="Chief Minister and Governor">${out}</aside>`:'';
 }
 /* CM Live as a landscape banner right below the WHO News belt (India only) */
 function cmBanner(){
  if(!P.india||!P.st||typeof CM==='undefined'||!CM[P.st])return'';
  const n=CM[P.st];let ph='';try{ph=cmPhoto(P.st)}catch(e){}
  const ini=n.split(/\s+/).filter(w=>/^[A-Z]/.test(w)&&!/\.$/.test(w)).slice(0,2).map(w=>w[0]).join('');
  const yt='https://www.youtube.com/results?search_query='+encodeURIComponent(n+' '+P.st+' CM live');
  return`<section class="cmb" aria-label="${esc(t('Chief Minister'))}"><div class="wrapx cmb-in">
   <div class="cmb-ph">${ph?`<img src="${ph}" alt="${esc(n)}">`:`<span class="avatar" aria-hidden="true">${ini}</span>`}</div>
   <div class="cmb-tx"><span class="eyebrow">${LANG==='en'?'Chief Minister of '+esc(P.st):esc(t('Chief Minister'))+' · '+esc(P.st)}</span><h3>${esc(n)}</h3></div>
   <a class="btn live cmb-btn" href="${yt}" target="_blank" rel="noopener"><span class="live-dot" aria-hidden="true"></span>${t('Join Live')}</a></div></section>`;
 }
 const ohome=window.bhHome;
 if(typeof ohome==='function'){
  window.bhHome=function(){let h=ohome.apply(this,arguments);
   if(P.india){const lead=(typeof LANG!=='undefined'&&LANG==='hi')
     ?'स्वस्थ नागरिक, विकसित भारत। निवारक (प्रिवेंटिव) जाँच, आयुष्मान भारत से इलाज, जन औषधि दवाइयाँ, रियल-टाइम हेल्थ एनालिटिक्स और ABHA रिकॉर्ड — हर गाँव, हर नागरिक तक।'
     :'Healthy citizens, Viksit Bharat. Preventive check-ups, Ayushman Bharat treatment, Jan Aushadhi medicines, real-time health analytics and your ABHA record, for every citizen in every village.';
    h=h.replace(/(<p class="bx-lead">)[\s\S]*?(<\/p>)/,(m,a,b)=>a+esc(lead)+b)}
   const b=cmBanner();if(!b)return h;
   const i=h.indexOf('<section class="lx-panel"');if(i<0)return h;const j=h.indexOf('</section>',i);if(j<0)return h;
   return h.slice(0,j+10)+b+h.slice(j+10)};
 }
 /* Service panel: dashboard first; no care loop and no state directory block */
 const opan=window.svcPanel;
 if(typeof opan==='function'){
  window.svcPanel=function(){const h=opan.apply(this,arguments);
   const tpl=document.createElement('template');tpl.innerHTML=h;const body=tpl.content.querySelector('.ss-body');if(!body)return h;
   body.querySelectorAll(':scope>.lp,:scope>.dx,:scope>.panel.sec').forEach(e=>e.remove());
   // only sourced figures: drop the simulated "records this month" and, in India, the state counts (the All-India box above has the sourced figure)
   const stt=body.querySelector(':scope>.ss-stats');
   if(stt){const c=[...stt.children];c.slice(1).forEach(e=>e.remove());const b=c[0]&&c[0].querySelector('b');
    if(P.india||!b||b.textContent.trim()==='—')stt.remove()}
   const first=body.querySelector(':scope>.i1-box')?body.querySelector(':scope>.i1-box').nextSibling:body.firstChild;
   const dash=[body.querySelector(':scope>.ss-stats'),body.querySelector(':scope>.row')].filter(Boolean);
   dash.forEach(d=>body.insertBefore(d,first));
   return tpl.innerHTML};
 }
 /* Real data only in the service dashboard and details: no simulated records, uptime, sync, charts or provider lists */
 window.provSection=function(){return''};
 function realFig(s){
  if(P.india){const d=(window.IN111||{})[s.k];
   return d?{b:d[0],u:d[1]+' (All-India)',src:'Source: '+d[2]+' · '+d[3]}:null}
  const c=String(s.count||'').trim();return c&&c!=='—'?{b:c,u:s.unit||'',src:''}:null}
 const figHtml=(f,cls)=>f?`<div class="${cls}"><b>${esc(f.b)}</b><span>${esc(f.u)}</span>${f.src?`<small>${esc(f.src)}</small>`:''}</div>`:`<div class="${cls}"><b>—</b><span>No official figure published</span></div>`;
 const clean=(h,fn)=>{const tpl=document.createElement('template');tpl.innerHTML=h;fn(tpl.content);return tpl.innerHTML};
 const dropByH3=(root,re)=>root.querySelectorAll('.panel.sec,.fx-card').forEach(p=>{const h=p.querySelector('h3');if(h&&re.test(h.textContent))p.remove()});
 const RE=/Records exchanged|Top districts/i;
 const omod=window.modPage;
 if(typeof omod==='function')window.modPage=function(){const h=omod.apply(this,arguments);const s=SV.find(x=>x.k===S.mod)||SV[0];
  return clean(h,r=>{const k=r.querySelector('.md-kpis');if(k){const tools=k.children[3];k.innerHTML=figHtml(realFig(s),'md-real')+(tools?tools.outerHTML:'')}dropByH3(r,RE)})};
 const omodal=window.svcModal;
 if(typeof omodal==='function')window.svcModal=function(){const h=omodal.apply(this,arguments);const s=SV.find(x=>x.k===S.svc);if(!s)return h;
  return clean(h,r=>{const k=r.querySelector('.kpis');if(k)k.innerHTML=figHtml(realFig(s),'md-real');dropByH3(r,RE);r.querySelectorAll('.note').forEach(n=>{if(/No live traffic/.test(n.textContent))n.remove()})})};
 /* Bigger flag beside the country selector */
 function bigFlag(){const sel=document.getElementById('ctry');if(!sel||typeof flagE!=='function')return;
  let w=sel.parentElement;if(!w.classList.contains('ctry-wrap')){w=document.createElement('span');w.className='ctry-wrap';sel.parentElement.insertBefore(w,sel);w.appendChild(sel)}
  let f=w.querySelector('.ctry-flag');if(!f){f=document.createElement('span');f.className='ctry-flag';f.setAttribute('aria-hidden','true');w.insertBefore(f,sel)}
  let nm=w.querySelector('.ctry-name');if(!nm){nm=document.createElement('span');nm.className='ctry-name';nm.setAttribute('aria-hidden','true');w.insertBefore(nm,sel)}
  let cv=w.querySelector('.ctry-cv');if(!cv){cv=document.createElement('span');cv.className='ctry-cv';cv.setAttribute('aria-hidden','true');cv.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';w.insertBefore(cv,sel)}
  const fe=flagE(P.cc);if(f.textContent!==fe)f.textContent=fe;
  const o=sel.options[sel.selectedIndex];let txt=o?o.text:'';if(fe&&txt.startsWith(fe))txt=txt.slice(fe.length).trim();
  if(nm.textContent!==txt)nm.textContent=txt}
 function fitHeader(){const h=document.querySelector('.lx-hdr');if(!h||innerWidth<1001)return;
  const els=[...h.querySelectorAll('.lx-nav>button,.lx-more>button,.lx-util>.lx-txt')];if(!els.length)return;
  h.classList.remove('fit1','fit2','fit3');els.forEach(e=>e.style.removeProperty('font-size'));
  const over=()=>h.scrollWidth>h.clientWidth+1;
  let fs=parseFloat(getComputedStyle(els[0]).fontSize)||19;
  const shrink=min=>{while(over()&&fs>min){fs-=1;els.forEach(e=>e.style.setProperty('font-size',fs+'px','important'))}};
  shrink(16);if(over())h.classList.add('fit1');if(over())h.classList.add('fit2');shrink(14);if(over())h.classList.add('fit3');shrink(12)}
 addEventListener('resize',()=>requestAnimationFrame(fitHeader));
 let bfq=false;new MutationObserver(()=>{if(bfq)return;bfq=true;requestAnimationFrame(()=>{bfq=false;bigFlag();fitHeader()})}).observe(document.body,{childList:true,subtree:true});
 document.addEventListener('change',e=>{if(e.target&&e.target.id==='ctry')setTimeout(bigFlag,50)});
 setTimeout(bigFlag,0);
 /* ---- 2 & 3. Styles ---- */
 const st=document.createElement('style');
 st.textContent=`
 .fab-chat{display:none!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-main{padding-top:3px!important;padding-bottom:3px!important}
 html:not(#_):not(#__):not(#___) body .bx-txt .bx-bar{zoom:.82;max-width:700px!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit1 select:not(#ctry){max-width:130px!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit1 .lx-brand .brand-en{display:none}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit2 .lx-search{display:none!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit3 .lang span{display:none}
 html:not(#_):not(#__):not(#___) body .lx-hdr .ctry-wrap{position:relative;display:inline-flex;align-items:center;gap:10px;flex:0 0 auto;order:2;height:50px;padding:0 14px 0 12px;background:#fff;border:1px solid #D1D5DB;border-radius:999px;cursor:pointer;margin-left:10px}
 html:not(#_):not(#__):not(#___) body .lx-hdr .ctry-wrap:focus-within{outline:3px solid rgba(255,255,255,.7);outline-offset:2px}
 .ctry-flag{font-size:32px;line-height:1;pointer-events:none}
 .ctry-name{font-size:19px;font-weight:800;color:#14213D;white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
 .ctry-cv{display:inline-flex;pointer-events:none}.ctry-cv svg{width:18px;height:18px;fill:none;stroke:#14213D;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
 html:not(#_):not(#__):not(#___) body .lx-hdr .ctry-wrap select#ctry{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;opacity:0!important;cursor:pointer;margin:0!important;padding:0!important;border:0!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-search{margin-left:6px!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit1 .ctry-name{font-size:17px;max-width:140px}
 html:not(#_):not(#__):not(#___) body .lx-hdr.fit2 .ctry-wrap{height:46px}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-brand .brand-logo{width:68px!important;height:68px!important;max-width:none!important}
 html body .md-real{grid-column:span 3;display:block!important;border:1px solid #E1E8F2;border-radius:14px;padding:14px 16px;background:#fff}html body .md-real b{display:block;font-size:26px;color:#14213D}html body .md-real span{display:block;color:#3D4B5F;margin-top:2px}html body .md-real small{display:block!important;position:static!important;margin-top:6px;color:#5D6D82;font-size:13px}
 html:not(#_):not(#__):not(#___) body .bx h1 em{color:#17171F!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt{font-size:19px!important;padding-left:6px!important;padding-right:6px!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr select,html:not(#_):not(#__):not(#___) body .lx-hdr .lang,html:not(#_):not(#__):not(#___) body .lx-hdr .lang span{font-size:16.5px!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr select{height:44px!important;padding-left:10px!important;padding-right:24px!important;width:auto!important;min-width:0!important;max-width:170px!important;flex:0 0 auto!important;field-sizing:content}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util{gap:4px!important}html:not(#_):not(#__):not(#___) body .lx-hdr .lang{padding-left:10px!important;padding-right:12px!important}html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav{gap:0!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr,html:not(#_):not(#__):not(#___) body .lx-hdr.ov,html[data-cc] body .lx-hdr{background:#1A73E8!important;border-bottom:0!important;box-shadow:none!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr .brand-hi,html:not(#_):not(#__):not(#___) body .lx-hdr .brand-en,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt:not(.lx-reg){color:#fff!important;font-weight:800!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button:hover,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button:hover,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt:not(.lx-reg):hover{background:rgba(255,255,255,.14)!important}
 html:not(#_):not(#__):not(#___) body .lx-hdr select,html:not(#_):not(#__):not(#___) body .lx-hdr .lang,html:not(#_):not(#__):not(#___) body .lx-hdr .lang span,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-reg{font-weight:800!important;color:#14213D!important;background-color:#fff!important}
 html[data-cc] .lx-hdr .lx-nav>button[aria-current="page"],html:not(#_):not(#__):not(#___) .lx-hdr .lx-nav>button[aria-current="page"],html:not(#_):not(#__):not(#___) .lx-hdr .lx-more>button[aria-current="page"]{box-shadow:inset 0 -3px 0 #fff!important}
 .cmb{background:#fff;padding:22px 0 4px}
 html body .cmb .cmb-in{display:flex;align-items:center;gap:28px;padding:18px 28px;border:1px solid #D6E4F7;border-radius:20px;background:linear-gradient(90deg,#EEF4FD,#fff 70%);box-shadow:0 10px 28px rgba(26,115,232,.08)}
 .cmb-ph{flex:0 0 auto;width:132px;height:132px;border-radius:18px;overflow:hidden;background:#EEF4FD;display:grid;place-items:center}
 .cmb-ph img{width:100%;height:100%;object-fit:cover;object-position:center top}
 .cmb-ph .avatar{font-size:40px;font-weight:800;color:#1A73E8}
 .cmb-tx{flex:1;min-width:0}.cmb-tx .eyebrow{font-size:14px}html body .cmb .cmb-tx h3{margin:6px 0 0;font-size:32px!important;font-weight:800;line-height:1.15;color:#14213D}
 .cmb .live-dot{width:10px;height:10px;border-radius:50%;background:#E53935!important;display:inline-block;animation:none}
 html body .cmb .cmb-btn{flex:0 0 auto;height:56px;padding:0 34px!important;font-size:18px!important;font-weight:700;display:inline-flex;align-items:center;gap:10px}
 @media(max-width:700px){.cmb-in{gap:14px;flex-wrap:wrap}.cmb-ph{width:84px;height:84px}html body .cmb .cmb-tx h3{font-size:22px!important}html body .cmb .cmb-btn{flex:1 1 100%;justify-content:center}}
 html body .lx-panel .tk-in{min-height:72px!important;align-items:center!important;justify-content:center!important}
 html body .lx-panel .tk-track a{font-size:21px!important;font-weight:600}
 html body .lx-panel .tk-lab{font-size:18px!important;padding:9px 18px!important}
 html body .lx-panel .tk-track time,html body .lx-panel .tk-sep{font-size:18px!important}
 html body .lx-panel .tk-note{font-size:16px!important}
 html body .lx-panel .tk-view{display:flex;align-items:center}

 .bx::after{display:none!important;content:none!important}
 .bx h1 em::after,.bx-gov::before{display:none!important;content:none!important}
 html[data-cc] .lx-nav>button[aria-current="page"],html[data-cc] .lx-more>button[aria-current="page"],html[data-cc]:not(#_) .lx-nav>button[aria-current="page"],html[data-cc]:not(#_) .lx-more>button[aria-current="page"]{box-shadow:inset 0 -2px 0 #1F2937!important}
 .svx-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px;align-items:start}
 .svx-main{min-width:0}
 .svx-side{display:flex;flex-direction:column;gap:14px;position:sticky;top:96px}
 .svx-side .sbox{margin:0}
 html:not(#_):not(#__):not(#___) body .lx-hdr .lx-pill.sm[data-a="find"]{display:none!important}
 @media(max-width:1420px){html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt{font-size:18px!important;padding-left:5px!important;padding-right:5px!important}}
 @media(max-width:1300px){html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt{font-size:16px!important}html:not(#_):not(#__):not(#___) body .lx-hdr select{max-width:128px!important}html:not(#_):not(#__):not(#___) body .lx-hdr .lang span{display:none}}
 @media(max-width:1200px){html:not(#_):not(#__):not(#___) body .lx-hdr .lx-nav>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-more>button,html:not(#_):not(#__):not(#___) body .lx-hdr .lx-util>.lx-txt{font-size:15px!important;padding-left:4px!important;padding-right:4px!important}html:not(#_):not(#__):not(#___) body .lx-hdr select{max-width:112px!important;font-size:15px!important}html:not(#_):not(#__):not(#___) body .lx-hdr .lx-brand{zoom:1.05}}
 @media(max-width:1100px) and (min-width:1001px){html:not(#_):not(#__):not(#___) body .lx-hdr .lx-search{display:none!important}html:not(#_):not(#__):not(#___) body .lx-hdr .lx-brand .brand-en{display:none}}
 @media(max-width:1100px){.svx-grid{grid-template-columns:1fr}.svx-side{position:static;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}}`;
 document.head.appendChild(st);
 // also strip any tricolour strip drawn by the page itself
 const strip=()=>document.querySelectorAll('[style*="FF9933"],[style*="ff9933"],[style*="138808"]').forEach(el=>{
  if(/linear-gradient/i.test(el.getAttribute('style')||'')&&el.offsetHeight<=10)el.style.display='none'});
 new MutationObserver(()=>strip()).observe(document.body,{childList:true,subtree:true});strip();
 if(typeof render==='function')try{render()}catch(e){}
})();
