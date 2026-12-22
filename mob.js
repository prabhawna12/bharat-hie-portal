// Phone tab bar for the portal (shown by mob.css at 760px and below)
(function(){
 const I={home:'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',svc:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',find:'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',me:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',menu:'M4 7h16M4 12h16M4 17h16'};
 const ic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
 const tr=s=>{try{return typeof T==='function'?T(s):typeof t==='function'?t(s):s}catch(e){return s}};
 let bar=null,last='';
 function draw(){
  if(typeof S==='undefined')return;
  const menu=document.documentElement.classList.contains('mob-menu');
  const u=S.user,v=S.view||'home';
  const cur=menu?'menu':v==='find'?'find':(u&&v!=='home')?'me':S.mtab==='svc'&&v==='home'?'svc':v==='home'?'home':'';
  const meAct=u?(v==='home'?'dash':''):'open-login';
  const key=[cur,meAct,typeof LANG!=='undefined'?LANG:''].join('|');
  if(key===last&&bar&&bar.isConnected)return;last=key;
  if(!bar||!bar.isConnected){bar=document.createElement('nav');bar.className='mtab';bar.setAttribute('aria-label','App');document.body.appendChild(bar)}
  const b=(id,a,extra,label,k,cls)=>`<button type="button" data-mt="${id}" ${a?`data-a="${a}"`:''} ${extra||''} class="${cls||''}" ${cur===id?'aria-current="page"':''}>${cls==='find'?`<i>${ic(k)}</i>`:ic(k)}${label}</button>`;
  bar.innerHTML=b('home','home','',tr('Home'),'home')+b('svc','jump','data-j="services"',tr('Services'),'svc')+b('find','find','',tr('Find care'),'find','find')+b('me',meAct,'',u?tr('My record'):tr('Log in'),'me')+b('menu','','',tr('Menu'),'menu');
 }
 document.addEventListener('click',e=>{
  const m=e.target.closest&&e.target.closest('.mtab [data-mt]');
  const h=document.documentElement;
  if(m){
   const id=m.dataset.mt;
   if(id==='menu'){h.classList.toggle('mob-menu');last='';draw();e.preventDefault();e.stopPropagation();return}
   h.classList.remove('mob-menu');
   if(typeof S!=='undefined')S.mtab=id;
   if(id==='me'&&!m.dataset.a){window.scrollTo({top:0,behavior:'smooth'});last='';setTimeout(draw,50);return}
   last='';setTimeout(draw,60);return;
  }
  if(h.classList.contains('mob-menu')&&e.target.closest&&e.target.closest('.lx-hdr button:not(.lang):not([data-a="more"])')){setTimeout(()=>{h.classList.remove('mob-menu');last='';draw()},0)}
 },true);
 new MutationObserver(()=>draw()).observe(document.documentElement,{childList:true,subtree:true});
 if(document.readyState!=='loading')draw();else document.addEventListener('DOMContentLoaded',draw);
})();
