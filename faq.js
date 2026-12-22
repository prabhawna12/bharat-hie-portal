// Questions people ask: up to 100 FAQs per service (written by Claude on demand, saved on this device),
// plus an ask box with speech-to-text. Uses the page's `sample` and `dictation` capabilities.
(function(){
 const F={svc:null,items:{},busy:false,err:'',ask:'',ans:'',asking:false,filter:'',open:-1,listening:false};
 let SM=null,DI=null;
 const use=n=>{try{return window.claude&&window.claude.use?window.claude.use(n):Promise.resolve(null)}catch(e){return Promise.resolve(null)}};
 use('sample').then(x=>{SM=x;paint()});
 use('dictation').then(d=>{DI=d;if(!d)return paint();
  d.onPartial(({text})=>{const i=document.getElementById('fq-q');if(i)i.value=(F.base?F.base+' ':'')+text});
  d.onFinal(({text})=>{F.base=((F.base?F.base+' ':'')+text).trim();F.ask=F.base;const i=document.getElementById('fq-q');if(i)i.value=F.ask});
  d.onState(({state})=>{F.listening=state==='listening';if(!F.listening&&F.ask.trim()&&F.autoAsk){F.autoAsk=false;askNow()}paint()});
  paint()});
 const langName=()=>{try{return curLang().en}catch(e){return'English'}};
 const key=k=>`fq:${k}:${typeof LANG!=='undefined'?LANG:'en'}`;
 const load=k=>{try{return JSON.parse(localStorage.getItem(key(k))||'[]')}catch(e){return[]}};
 const save=(k,v)=>{try{localStorage.setItem(key(k),JSON.stringify(v))}catch(e){}};
 const sname=s=>String(svName(s)).replace(/<[^>]*>/g,'');
 const ctx=s=>`Service: "${sname(s)}" (${s.desc}) on a public health information exchange portal in ${P.co.n}${P.st?', '+P.st:''}.`;
 const RULES=`Write for ordinary citizens in ${langName()}, simple and warm. General information only: never diagnose, never give medicine doses, and say when to see a doctor. If something sounds like an emergency, tell them to call the local emergency number now. If someone talks about wanting to hurt themselves, answer kindly and give a local helpline. Do not name real people, brands or prices.`;
 function block(s){
  if(F.svc!==s.k){F.svc=s.k;F.items[s.k]=F.items[s.k]||load(s.k);F.ask='';F.base='';F.ans='';F.err='';F.filter='';F.open=-1}
  return`<div class="fq" id="fq-box">${inner(s)}</div>`;
 }
 function inner(s){
  const list=F.items[s.k]||[],f=F.filter.trim().toLowerCase();
  const shown=list.map((x,i)=>[x,i]).filter(([x])=>!f||(x.q+' '+x.a).toLowerCase().includes(f));
  const mic=DI?`<button type="button" class="fq-mic ${F.listening?'on':''}" data-fq="mic" aria-label="${F.listening?'Stop listening':'Speak your question'}" aria-pressed="${F.listening}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>`:'';
  return`<div class="fq-h"><b>Ask about ${esc(sname(s))}</b><span class="small muted">Type or ${DI?'speak':'type'} your question in any language</span></div>
  ${SM?`<div class="fq-ask">${mic}<input class="inp" id="fq-q" value="${esc(F.ask)}" placeholder="${F.listening?'Listening…':'e.g. '+esc(example(s))}" aria-label="Your question" autocomplete="off"><button type="button" class="btn pri" data-fq="ask" ${F.asking?'disabled':''}>${F.asking?'Thinking…':'Ask'}</button></div>
  ${F.ans?`<div class="fq-ans" aria-live="polite">${fmt(F.ans)}</div>`:''}`:`<p class="small muted">Answers need the claude.ai page. Browse the questions below if they were already loaded on this device.</p>`}
  <div class="fq-lh"><b>Frequently asked questions</b><span class="small muted">${list.length} of 100</span></div>
  ${list.length?`<input class="inp fq-f" id="fq-f" value="${esc(F.filter)}" placeholder="Search these questions" aria-label="Search the questions">`:''}
  <div class="fq-list">${shown.map(([x,i])=>`<div class="fq-it ${F.open===i?'op':''}"><button type="button" data-fq="tog" data-i="${i}" aria-expanded="${F.open===i}"><span>${esc(x.q)}</span><i aria-hidden="true">${F.open===i?'−':'+'}</i></button>${F.open===i?`<div class="fq-a">${fmt(x.a)}</div>`:''}</div>`).join('')}</div>
  ${F.err?`<p class="small" style="color:#B3261E">${esc(F.err)}</p>`:''}
  ${SM&&list.length<100?`<button type="button" class="btn" data-fq="more" ${F.busy?'disabled':''}>${F.busy?'Writing questions…':list.length?`Show 20 more questions (${list.length}/100)`:'Show the questions people ask'}</button>`:''}`;
 }
 const example=s=>({spiritual:'Why do I not feel like going to the temple?',lab:'Do I need to fast before a blood test?',pharmacy:'Can I get generic medicines here?',phc:'What tests are free at the health centre?',doctors:'How do I choose the right specialist?',blood:'Who can donate blood?',mental:'I feel low all the time, what can I do?',yogactr:'Which yoga is good for back pain?'})[s.k]||'What does this service do for me?';
 const fmt=t=>esc(String(t)).replace(/\n+/g,'<br>');
 function paint(){const b=document.getElementById('fq-box');if(!b||typeof SV==='undefined')return;const s=SV.find(x=>x.k===F.svc);if(!s)return;
  const a=document.activeElement&&document.activeElement.id,pos=a&&document.activeElement.selectionStart;b.innerHTML=inner(s);
  if(a){const e=document.getElementById(a);if(e){e.focus();try{e.setSelectionRange(pos,pos)}catch(x){}}}}
 async function more(){
  const s=SV.find(x=>x.k===F.svc);if(!s||!SM||F.busy)return;const have=F.items[s.k]||[];if(have.length>=100)return;
  F.busy=true;F.err='';paint();
  try{
   const out=await SM.json(`${ctx(s)}\nList the next 20 questions real users most often ask about this service, with a short helpful answer (2–4 sentences) for each. Cover practical, emotional, cost, access, safety and everyday doubts. Do not repeat these existing questions: ${JSON.stringify(have.map(x=>x.q))}\n${RULES}\nReturn only a JSON array of 20 objects: [{"q":"question","a":"answer"}].`,{modelTier:'quick'});
   const arr=(Array.isArray(out)?out:(out&&out.items)||[]).filter(x=>x&&typeof x.q==='string'&&typeof x.a==='string').slice(0,20);
   if(!arr.length)throw new Error('empty');
   F.items[s.k]=have.concat(arr).slice(0,100);save(s.k,F.items[s.k]);
  }catch(e){F.err=e&&e.code==='not_granted'?'Answers are turned off for this page.':e&&e.code==='rate_limited'?'Too many requests right now. Try again in a minute.':'Could not load questions. Try again.'}
  F.busy=false;paint();
 }
 async function askNow(){
  const s=SV.find(x=>x.k===F.svc);const q=(F.ask||'').trim();if(!s||!SM||!q||F.asking)return;
  F.asking=true;F.ans='';paint();
  try{
   const r=await SM(`${ctx(s)}\nA user asks: """${q}"""\nAnswer in the same language as the question, in 3–6 short sentences, then one line on where on this portal or which nearby facility can help. ${RULES}`,{modelTier:'quick',cache:false,onText:({text})=>{F.ans=text;const b=document.querySelector('.fq-ans');if(b)b.innerHTML=fmt(text);else paint()}});
   F.ans=r.text;
  }catch(e){F.ans=e&&e.code==='rate_limited'?'Too many questions right now. Please try again in a minute.':'Sorry, no answer right now. Please try again.'}
  F.asking=false;paint();
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-fq]');if(!b)return;e.preventDefault();e.stopPropagation();
  const a=b.dataset.fq;
  if(a==='tog'){const i=+b.dataset.i;F.open=F.open===i?-1:i;paint()}
  else if(a==='more')more();
  else if(a==='ask'){const i=document.getElementById('fq-q');F.ask=i?i.value:F.ask;askNow()}
  else if(a==='mic'&&DI){if(F.listening){DI.stop().catch(()=>{})}else{F.base='';F.ask='';F.autoAsk=true;DI.start().catch(err=>{F.autoAsk=false;if(err&&err.code==='not_granted'){DI=null}paint()})}}
 },true);
 document.addEventListener('input',e=>{if(e.target.id==='fq-q'){F.ask=e.target.value;F.base=e.target.value}if(e.target.id==='fq-f'){F.filter=e.target.value;paint()}});
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='fq-q'){e.preventDefault();F.ask=e.target.value;askNow()}});
 const prev=window.svcPanel;
 if(typeof prev==='function')window.svcPanel=function(s){const h=prev(s);const mark='<ul class="ss-feat">';const i=h.indexOf(mark);return i<0?h+block(s):h.slice(0,i)+block(s)+h.slice(i)};
 const st=document.createElement('style');
 st.textContent=`.fq{border:1px solid #E1E8F2;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;margin:4px 0 14px;background:#fff}
 .fq-h{display:flex;flex-direction:column;gap:2px}.fq-h b{font-size:18px;color:#012D61}
 .fq-ask{display:flex;gap:8px;align-items:center}.fq-ask .inp{flex:1;min-width:0;height:48px;font-size:16px}.fq-ask .btn{min-height:48px}
 .fq-mic{flex:none;width:48px;height:48px;border-radius:50%;border:1px solid #C9D4E2;background:#fff;display:grid;place-items:center;cursor:pointer}
 .fq-mic svg{width:22px;height:22px;fill:none;stroke:#0057B8;stroke-width:2;stroke-linecap:round}
 .fq-mic.on{background:#D93025;border-color:#D93025;animation:fqp 1.2s infinite}.fq-mic.on svg{stroke:#fff}
 @keyframes fqp{0%{box-shadow:0 0 0 0 rgba(217,48,37,.45)}100%{box-shadow:0 0 0 12px rgba(217,48,37,0)}}
 @media(prefers-reduced-motion:reduce){.fq-mic.on{animation:none}}
 .fq-ans{background:#F3F8FE;border:1px solid #CFE0F5;border-radius:12px;padding:12px 14px;font-size:15.5px;line-height:1.55}
 .fq-lh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;border-top:1px solid #EEF2F7;padding-top:12px}.fq-lh b{font-size:16px}
 .fq-f{height:44px}
 .fq-list{display:flex;flex-direction:column;max-height:420px;overflow:auto}
 .fq-it{border-bottom:1px solid #EEF2F7}.fq-it>button{width:100%;display:flex;justify-content:space-between;gap:12px;align-items:flex-start;text-align:left;background:none;border:0;padding:12px 2px;font:inherit;font-size:15.5px;font-weight:600;color:#0D0D33;cursor:pointer;min-height:44px}
 .fq-it>button i{font-style:normal;color:#0057B8;font-size:20px;line-height:1}
 .fq-a{padding:0 2px 12px;color:#3D4B5F;font-size:15px;line-height:1.55}`;
 document.head.appendChild(st);
})();
