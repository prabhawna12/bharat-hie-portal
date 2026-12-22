// Country pack: full UI translation for the 12 main countries' languages, local service names,
// and official centre counts with sources. Runs after every other script.
(function(){
 const D=window.I18N_DATA;
 if(!D||typeof SV==='undefined'||typeof TR==='undefined')return;
 const C=D.country,cc=P.cc,CTX=C.ctx[cc];
 /* ---------- 1. Dictionaries ---------- */
 const DICT={},PATS={};
 const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 Object.keys(D.packs).forEach(lg=>{
  const p=D.packs[lg],m={};
  D.core.forEach((e,i)=>{if(p.core[i])m[e]=p.core[i]});
  D.desc.forEach((e,i)=>{if(p.desc[i])m[e]=p.desc[i]});
  if(p.names)D.names.forEach((e,i)=>{if(p.names[i])m[e]=p.names[i]});
  Object.assign(m,(C.mini||{})[lg]||{});
  DICT[lg]=m;
  TR[lg]=TR[lg]||{};for(const k in m)if(!TR[lg][k]||/\{\w+\}/.test(k))TR[lg][k]=m[k];
  if(p.names&&typeof SVN!=='undefined'){SVN[lg]=SVN[lg]||{};D.keys.forEach((k,i)=>{if(!SVN[lg][k]&&p.names[i])SVN[lg][k]=p.names[i]})}
  PATS[lg]=Object.keys(m).filter(k=>/\{\d\}/.test(k)).map(k=>{
   const order=[];const src='^'+reEsc(k).replace(/\\\{(\d)\\\}/g,(x,n)=>{order.push(+n);return'(.+?)'})+'$';
   return{re:new RegExp(src),order,out:m[k]}});
 });
 if(typeof FULL!=='undefined'&&Array.isArray(FULL))Object.keys(D.packs).forEach(l=>{if(!FULL.includes(l))FULL.push(l)});
 /* ---------- 2. Local service names for this country ---------- */
 const LOC=C.names[cc];
 if(LOC){
  const useLocal=CTX&&LANG===CTX.lg&&LANG!=='en';
  SV.forEach(s=>{const n=LOC[s.k];if(!n)return;s.name=n[0];
   if(typeof SVN!=='undefined'){if(useLocal&&n[1]){SVN[LANG]=SVN[LANG]||{};SVN[LANG][s.k]=n[1]}else if(SVN[LANG]&&LANG==='en')delete SVN[LANG][s.k]}});
 }
 /* ---------- 3. Official counts (no estimates) ---------- */
 const CNT=C.counts[cc]||{};
 if(!P.def){
  SV.forEach(s=>{const c=CNT[s.k];
   if(c){s.count=typeof c[0]==='number'?c[0].toLocaleString(P.india?'en-IN':'en-US'):c[0];s.unit=c[1];s.src=c[2]+(P.india&&P.st?' (all-India figure)':'')}
   else{s.count='—';s.unit='Data not available';s.src=''}});
 }
 /* ---------- 4. Local words inside the home page sentences ---------- */
 const octx=window.bhCtx;
 if(typeof octx==='function'&&CTX){
  window.bhCtx=function(){const o=octx.apply(this,arguments);const i=(LANG===CTX.lg&&CTX.c[1])?1:0;o.c=CTX.c[i]||CTX.c[0];o.d=CTX.d[i]||CTX.d[0];o.w=CTX.w[i]||CTX.w[0];return o};
 }
 /* ---------- 5. Source line under the count in every service panel ---------- */
 const osv=window.svcPanel;
 if(typeof osv==='function'){
  window.svcPanel=function(s){let h=osv.apply(this,arguments);if(P.def)return h;
   const a=h.indexOf('<div class="ss-stats">');if(a<0)return h;const b=h.indexOf('</span></div></div>',a);if(b<0)return h;
   const note=s.src?`<p class="small muted i18n-src">Source: ${esc(s.src)}</p>`:`<p class="small muted i18n-src">${esc(`Official count not yet available for ${String(svName(s)).replace(/<[^>]*>/g,'')}. Use the directions button to find it near you.`)}</p>`;
   return h.slice(0,b+19)+note+h.slice(b+19)};
 }
 /* ---------- 6. Translate whatever is still in English on screen ---------- */
 const d=DICT[LANG],pats=PATS[LANG];
 if(d){
  const NAMES={};D.names.forEach((n,i)=>NAMES[n]=D.keys[i]);if(LOC)Object.keys(LOC).forEach(k=>NAMES[LOC[k][0]]=k);
  const part=x=>{x=x.trim();if(d[x])return d[x];const k=NAMES[x];if(k){const s=SV.find(v=>v.k===k);if(s)return String(svName(s)).replace(/<[^>]*>/g,'')}return x};
  const tr=s=>{if(d[s])return d[s];
   for(const p of pats){const m=p.re.exec(s);if(m){let o=p.out;p.order.forEach((n,j)=>{o=o.split('{'+n+'}').join(part(m[j+1]))});return o}}
   const k=NAMES[s];if(k&&typeof SVN!=='undefined'&&SVN[LANG]&&SVN[LANG][k])return SVN[LANG][k];
   return null};
  const SKIP='script,style,textarea,code,.dx-l,.lp-tl,[data-noi18n]';
  const doNode=n=>{const v=n.nodeValue;if(!v||!/[A-Za-z]{2}/.test(v))return;const p=n.parentElement;if(!p||p.closest(SKIP))return;
   const t=v.replace(/\s+/g,' ').trim();if(!t||t.length>600)return;const r=tr(t);if(r&&r!==t)n.nodeValue=v.replace(v.trim(),r)};
  const doAttr=el=>{['placeholder','title','aria-label'].forEach(a=>{const v=el.getAttribute&&el.getAttribute(a);if(v&&/[A-Za-z]{2}/.test(v)){const r=tr(v.trim());if(r&&r!==v)el.setAttribute(a,r)}})};
  const walk=root=>{if(!root)return;if(root.nodeType===3){doNode(root);return}if(root.nodeType!==1)return;
   if(root.closest&&root.closest(SKIP))return;doAttr(root);
   const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())doNode(n);
   root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(doAttr)};
  let q=new Set(),sch=false;
  const flush=()=>{sch=false;const items=[...q];q.clear();items.forEach(walk)};
  new MutationObserver(ms=>{ms.forEach(m=>{if(m.type==='characterData')q.add(m.target);else m.addedNodes.forEach(x=>q.add(x))});if(!sch){sch=true;requestAnimationFrame(flush)}})
   .observe(document.body,{childList:true,subtree:true,characterData:true});
  document.documentElement.lang=LANG;
  walk(document.body);
 }
 if(typeof render==='function')try{render()}catch(e){}
})();
