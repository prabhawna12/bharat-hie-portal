// Fresh blue theme: every blue used on the site (CSS files, inline styles, SVG fills) is moved
// to one fresh, brighter blue family. Near-black text and grey-blue neutrals are left alone.
(function(){
 const HUE=214; // fresh blue, close to #1A73E8
 const memo=new Map();
 const toHsl=(r,g,b)=>{r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60}return[h,s,l]};
 const toRgb=(h,s,l)=>{h/=360;const f=(p,q,t)=>{if(t<0)t+=1;if(t>1)t-=1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p};
  const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;return[f(p,q,h+1/3),f(p,q,h),f(p,q,h-1/3)].map(v=>Math.round(v*255))};
 const OUT=new Set();
 function fresh(r,g,b){
  if(OUT.has(r+','+g+','+b))return null;
  const[h,s,l]=toHsl(r,g,b);
  if(h<195||h>245||s<.45||l<=.16)return null; // not a real blue, or near-black text
  let S,L;
  if(l<.3){S=.88;L=.27}                       // deep navy  -> fresh deep blue
  else if(l<.6){S=.86;L=.50+(l-.42)*.35}      // main blues -> fresh primary (#1A73E8 family)
  else if(l<.86){S=.92;L=l}                   // light blues
  else{S=Math.max(s,.85);L=Math.max(l,.94)}   // tints and backgrounds
  const o=toRgb(HUE,S,Math.min(.97,Math.max(.2,L)));OUT.add(o.join(','));return o;
 }
 function neutral(r,g,b){const[h,s,l]=toHsl(r,g,b);if(h<195||h>245||s<.3||l<=.12)return null;
  return l<.3?[17,24,39]:l<.6?[31,41,55]:l<.86?[107,114,128]:[243,244,246]}
 const hex=n=>n.toString(16).padStart(2,'0');
 function conv(str,btn){
  if(!str||(str.indexOf('#')<0&&str.indexOf('rgb')<0))return str;
  const key=(btn?'B|':'')+str;if(memo.has(key))return memo.get(key);
  const map=btn?(r,g,b)=>neutral(r,g,b)||fresh(r,g,b):fresh;
  let out=str.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g,(m,h)=>{if(h.length===3)h=h.split('').map(c=>c+c).join('');
    const r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);const f=map(r,g,b);return f?'#'+f.map(hex).join(''):m});
  out=out.replace(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)\s*([,\/]\s*[\d.%]+\s*)?\)/g,(m,r,g,b,a)=>{const f=map(+r,+g,+b);if(!f)return m;
    return a?`rgba(${f[0]},${f[1]},${f[2]},${a.replace(/^[,\/]\s*/,'')})`:`rgb(${f[0]},${f[1]},${f[2]})`});
  memo.set(key,out);return out;
 }
 const done=new WeakSet();
 const BTN=/(^|[\s,.#>+~])(\.?btn\b|button|\.bx-go|\.dx-tab|\.lp-pl|\.mq-go|\.chip|\.cta|\.ss-tile|\.lx-cta|\.reg)/i;
 function fixRules(rules){
  for(const r of rules){
   if(r.cssRules&&!r.style)fixRules(r.cssRules);
   if(r.style){const st=r.style,btn=BTN.test(r.selectorText||'')&&!/fab-chat|sos|live/i.test(r.selectorText||'');for(let i=0;i<st.length;i++){const p=st[i],v=st.getPropertyValue(p);const n=conv(v,btn&&!/^--/.test(p));if(n!==v)st.setProperty(p,n,st.getPropertyPriority(p))}
    if(r.cssRules)fixRules(r.cssRules)}
  }
 }
 function fixSheets(){for(const sh of document.styleSheets){if(done.has(sh))continue;try{const on=sh.ownerNode;if((sh.href&&/premium\.css/.test(sh.href))||(on&&on.textContent&&on.textContent.slice(0,40).indexOf('/*pm-keep*/')>=0)){done.add(sh);continue}fixRules(sh.cssRules);done.add(sh)}catch(e){/* cross-origin font sheets */}}}
 function fixEl(el){
  if(el.nodeType!==1)return;
  const list=[el,...el.querySelectorAll('[style],[fill],[stroke],[stop-color]')];
  for(const x of list){
   const s=x.getAttribute('style');if(s){const n=conv(s,!!(x.closest&&x.closest('button,.btn')));if(n!==s)x.setAttribute('style',n)}
   for(const a of['fill','stroke','stop-color']){const v=x.getAttribute(a);if(v){const n=conv(v);if(n!==v)x.setAttribute(a,n)}}
  }
 }

 // Buttons: no blue at all, whatever rule or variable paints them
 const parse=c=>{const m=/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c||'');return m?[+m[1],+m[2],+m[3],m[4]==null?1:+m[4]]:null};
 const isBlue=c=>{if(!c||c[3]<.05)return false;const[h,s,l]=toHsl(c[0],c[1],c[2]);return h>=195&&h<=245&&s>=.3&&l>.12};
 const isRed=c=>{if(!c||c[3]<.05)return false;const[h,s,l]=toHsl(c[0],c[1],c[2]);return(h<15||h>340)&&s>=.4&&l>.2&&l<.8};
 const isDark=c=>{if(!c||c[3]<.05)return false;const[h,s,l]=toHsl(c[0],c[1],c[2]);return l<.3};
 const isWhite=c=>c&&c[3]>.05&&toHsl(c[0],c[1],c[2])[2]>.95;
 // Every button is plain: white, dark text, thin grey border. No blue, red or black fills.
 // Exception: areas styled by the premium design layer (premium.css).
 const PM_KEEP='.fab-chat,.pm-keep,#gt-root,#pc-root,#pc-modal,.lx-hdr,footer.bf,#services .chip,#services .i1-bar,.hfaq,.bj .chip,.bj-tabs,.lx-panel,.sec .btn.pri';
 function neutralButtons(root){
  const els=root.querySelectorAll?root.querySelectorAll('button,.btn,a.btn,[role="button"],.chip,.dx-tab,.bx-go,.mtab a,.mtab span,.mtab i,.sos-btn'):[];
  for(const el of els){
   if(el.closest(PM_KEEP))continue;
   const cs=getComputedStyle(el),bg=parse(cs.backgroundColor),fg=parse(cs.color),bd=parse(cs.borderTopColor);
   const fill=isBlue(bg)||isRed(bg)||isDark(bg);
   if(fill){
    el.style.setProperty('background-color','#fff','important');el.style.setProperty('background-image','none','important');
    el.style.setProperty('color','#1F2937','important');el.style.setProperty('box-shadow','none','important');
    if(parseFloat(cs.borderTopWidth)<1||isBlue(bd)||isRed(bd)||isDark(bd)||isWhite(bd))el.style.setProperty('border','1px solid #D1D5DB','important');
    el.style.setProperty('animation','none','important');
    el.querySelectorAll('svg,svg *').forEach(sv=>{const c2=getComputedStyle(sv);const st=parse(c2.stroke),fl=parse(c2.fill);if(isWhite(st))sv.style.setProperty('stroke','#1F2937','important');if(isWhite(fl))sv.style.setProperty('fill','#1F2937','important');if(sv.tagName==='svg')sv.style.setProperty('color','#1F2937','important')});
   }else{
    if(isBlue(fg)||isRed(fg))el.style.setProperty('color','#1F2937','important');
    if(isBlue(bd)||isRed(bd))el.style.setProperty('border-color','#D1D5DB','important');
   }
  }
 }
 const plainCss=document.createElement('style');
 plainCss.textContent='.sos-btn,.sos-btn::after{animation:none!important}.sos-btn::after{display:none!important}.lx-sos-slot .sos-btn,.bx-sos-slot .sos-btn{box-shadow:none!important}';
 document.head.appendChild(plainCss);
 let q=new Set(),sch=false,sheets=false;
 const flush=()=>{sch=false;if(sheets){sheets=false;fixSheets()}q.forEach(fixEl);q.clear();neutralButtons(document.body)};
 new MutationObserver(ms=>{ms.forEach(m=>{m.addedNodes.forEach(n=>{if(n.nodeType!==1)return;if(n.tagName==='STYLE'||n.tagName==='LINK')sheets=true;else q.add(n)});
   if(m.type==='attributes'&&m.target.nodeType===1)q.add(m.target)});if(!sch){sch=true;requestAnimationFrame(flush)}})
  .observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
 fixSheets();fixEl(document.body);neutralButtons(document.body);
 window.addEventListener('load',()=>{fixSheets();fixEl(document.body);neutralButtons(document.body)});
 // the browser's own theme colour too
 const tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.content=conv(tc.content);
})();
