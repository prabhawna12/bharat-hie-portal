(function(root){
"use strict";
var C=root.NRCPCore;
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function pill(s){var t=/missed/i.test(s)?"bad":/completed/i.test(s)?"good":/course|vaccine/i.test(s)?"warn":"neutral";return '<span class="pill '+t+'">'+esc(s)+'</span>';}
function text(name,label,type,required,value,placeholder){return '<label class="field"><span>'+label+(required?' *':"")+'</span><input name="'+name+'" type="'+(type||"text")+'" '+(required?"required ":"")+(value!=null?'value="'+esc(value)+'" ':'')+(placeholder?'placeholder="'+esc(placeholder)+'"':'')+'></label>';}
function select(name,label,values,required,selected){return '<label class="field"><span>'+label+(required?' *':"")+'</span><select name="'+name+'" '+(required?"required ":"")+"><option value=''>Choose</option>"+values.map(function(v){var a=Array.isArray(v)?v:[v,v];return '<option value="'+esc(a[0])+'"'+(String(a[0])===String(selected||"")?" selected":"")+">"+esc(a[1])+"</option>";}).join("")+"</select></label>";}
function form(op,body,submit,hidden){return '<form data-op="'+esc(op)+'">'+(hidden||"")+'<div class="form-grid">'+body+'</div><div class="form-actions"><button class="primary" type="submit">'+esc(submit)+'</button><span class="form-error" role="alert"></span></div></form>';}
function mount(rootEl,api,user,view){
 var tab="overview",state=view,busy=false,message="",search="";
 function orgTabs(){var tabs=[["overview","Overview"],["register","Bite register"],["assess","Citizen assessment"],["due","Due & missed"],["reports","Reports & forms"]];if(user.role==="DISTRICT"||user.role==="SYSTEM")tabs.push(["district","District report"]);return tabs;}
 function shell(){
  rootEl.innerHTML='<header class="topbar"><div class="brand"><span class="mark" aria-hidden="true">+</span><div><b>Rabies Control</b><small>National Rabies Control Programme <span class="brand-dot">·</span> NRCP</small></div></div><div class="header-right"><span class="secure-label"><i></i> Secure workspace</span><div class="who"><span class="avatar">'+esc((user.name||"U").slice(0,1).toUpperCase())+'</span><span class="who-copy"><b>'+esc(user.name)+'</b><small>'+esc(C.ROLES[user.role])+(user.facility?" · "+esc(user.facility):"")+'</small></span><button id="logout" type="button">'+(user.role==="CITIZEN"?"Staff sign in":"Sign out")+"</button></div></div></header><div class=\"workspace\"><nav aria-label=\"NRCP sections\">"+orgTabs().map(function(t){return '<button type="button" role="tab" aria-selected="'+(tab===t[0])+'" data-tab="'+t[0]+'" class="'+(tab===t[0]?"active":"")+'"><span>'+t[1]+"</span></button>";}).join("")+'</nav><main><div class="toast" role="status">'+esc(message)+"</div>"+content()+'</main><footer><span class="footer-mark">+</span><span><b>First aid matters.</b> Wash the wound with soap and running water for 15 minutes. Do not apply chilli, oil or mud.</span><span class="footer-note">Use current NRCP guidance for all clinical decisions.</span></footer></div>';
  rootEl.querySelectorAll("[data-tab], [data-jump]").forEach(function(b){b.onclick=function(){tab=b.getAttribute("data-tab")||b.getAttribute("data-jump");message="";render();rootEl.querySelector("main").scrollIntoView({behavior:"smooth",block:"start"});};});
  var searchInput=rootEl.querySelector("[data-search]");
  if(searchInput){searchInput.value=search;searchInput.addEventListener("input",function(){search=searchInput.value;var pos=searchInput.selectionStart;render();var next=rootEl.querySelector("[data-search]");if(next){next.focus();next.setSelectionRange(pos,pos);}});}
  rootEl.querySelector("#logout").onclick=async function(){
   if(user.role==="CITIZEN"){NRCPUI.showLogin(rootEl,api,"");return;}
   await api.post("/api/logout",{}).catch(function(){ });location.reload();
  };
  rootEl.querySelectorAll("form[data-op]").forEach(function(f){f.onsubmit=submit;});
  rootEl.querySelectorAll("[data-download]").forEach(function(b){b.onclick=download;});
  rootEl.querySelectorAll("[data-card]").forEach(function(b){b.onclick=card;});
 }
 function card(){
  var id=this.getAttribute("data-card"),c=state.cases.find(function(x){return x.id===id});if(!c)return;
  var lines=C.treatmentCard(c),csv=lines.join("\\r\\n"),blob=new Blob([csv],{type:"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=c.id+"-treatment-card.txt";a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},100);
 }
 function download(){
  api.get("/api/report/csv").then(function(r){var blob=new Blob([r.csv],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="nrcp-bite-register-"+new Date().toISOString().slice(0,10)+".csv";a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},100);}).catch(function(e){message=e.message;render();});
 }
 async function submit(ev){
  ev.preventDefault();if(busy)return;busy=true;var f=ev.currentTarget,body={},fd=new FormData(f);fd.forEach(function(v,k){body[k]=v;});
  var error=f.querySelector(".form-error");error.textContent="";
  try{
   var op=f.getAttribute("data-op"),r=await api.post("/api/ops/"+encodeURIComponent(op),body);
   if(r.view)state=r.view;
   if(op==="assess"&&r.result)message=(r.result.category==="I"?"Category I: no vaccine needed. ":"Category "+r.result.category+": "+(r.result.rigRequired?"RIG and vaccine course required. ":"Vaccine course required. "))+(r.result.repeatWashOnly?"Wash thoroughly; no additional vaccine. ":r.result.doseOffsets.length?"Due doses: "+r.result.doseOffsets.map(function(d){return "day "+d;}).join(", ")+". ":"");
   else message="Saved successfully.";
   render();
  }catch(e){error.textContent=e.message;}finally{busy=false;}
 }
 function caseRows(cases){
  if(!cases.length)return '<p class="empty">No records are visible.</p>';
  return '<div class="list">'+cases.map(function(c){
   var next=c.plan&&c.plan.find(function(p){return !p.given;});
   var complete=c.plan&&c.plan.length?c.plan.filter(function(p){return p.given;}).length:0,total=c.plan?c.plan.length:0,pct=total?Math.round(complete/total*100):100;
   return '<article class="record"><div class="head"><div><span class="case-id">'+esc(c.id)+'</span><h3>'+esc(c.name)+'</h3><p>'+esc(c.village)+", "+esc(c.district)+" <span class=\"meta-dot\">·</span> Category "+esc(c.exposure)+" <span class=\"meta-dot\">·</span> "+esc(c.route)+"</p></div>"+pill(c.status)+"</div>"+(total?'<div class="course-progress"><div class="progress-label"><span>Vaccine course</span><b>'+complete+" of "+total+" doses</b></div><div class=\"progress-track\"><span style=\"width:"+pct+'%"></span></div></div>':"")+'<div class="case-meta"><span class="meta-chip"><b>Next dose</b> '+(next?esc(next.label)+" · "+esc(next.dueDate):"No dose due")+'</span><span class="meta-chip"><b>RIG</b> '+esc(c.rigStatus)+'</span>'+(c.refer?'<span class="meta-chip referral-chip">↗ '+esc(c.refer)+"</span>":"")+'</div>'+(!c.washed?'<div class="inline-alert">Wound washing not recorded — wash with soap and running water for 15 minutes.</div>':"")+caseActions(c)+'<button type="button" class="secondary" data-card="'+esc(c.id)+'">Download treatment card <span aria-hidden="true">↓</span></button></article>';
  }).join("")+"</div>";
 }
 function caseActions(c){
  if(!["ASHA","FACILITY","SYSTEM"].includes(user.role)&&user.role!=="CITIZEN")return "";
  var hidden='<input type="hidden" name="caseId" value="'+esc(c.id)+'">';
  var out="";
   var next=c.plan.find(function(p){return !p.given;});
   if(next&&(c.status==="On vaccine course"||c.status==="Missed a dose"||c.status==="Bitten"))out+=form("recordDose",hidden+ '<input type="hidden" name="label" value="'+esc(next.label)+'">'+text("givenOn","Dose date","date",true,next.givenOn||new Date().toISOString().slice(0,10)),"Record "+next.label);
  if(c.rigRequired&&c.rigStatus==="Pending"&&(user.role==="FACILITY"||user.role==="SYSTEM"))out+=form("recordRIG",hidden+select("status","RIG status",[["Given","Given"],["Not available — referred","Not available — referred"]],true,c.rigStatus),"Save RIG status");
  if(c.status!=="Course completed"&&(user.role==="FACILITY"||user.role==="SYSTEM"))out+=form("closeCase",hidden,"Mark course complete");
  return out;
 }
 function overview(){
  var k=state.kpis||{total:0,completed:0,missed:0,completionRate:0,dueThisWeek:0};
  var q=search.toLowerCase(),cases=state.cases||[],visible=cases.filter(function(c){return !q||(c.id+" "+c.name+" "+c.village+" "+c.district+" "+c.status).toLowerCase().indexOf(q)>=0;});
  var hero='<section class="welcome-hero"><div class="hero-copy"><span class="eyebrow">NATIONAL RABIES CONTROL PROGRAMME</span><h1>Every dose counts.</h1><p>Track bite cases, protect follow-up and help prevent rabies in your community.</p><div class="hero-actions"><button type="button" class="primary" data-jump="register">＋ Register a bite</button><button type="button" class="hero-link" data-jump="assess">Assess an exposure <span aria-hidden="true">→</span></button></div></div><div class="hero-illustration" aria-hidden="true"><div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div><div class="hero-cross">+</div><span class="hero-spark spark-one">✦</span><span class="hero-spark spark-two">✦</span></div></section><div class="section-title"><div><span class="eyebrow">AT A GLANCE</span><h2>Community protection</h2></div><span class="refresh-note"><i></i> Live register</span></div><div class="kpis">'+[ [k.total,"Bite cases","blue","▤"],[k.completed,"Course completed","good","✓"],[k.missed,"Missed a dose","bad","!"],[k.completionRate+"%","Completion rate","amber","↗"],[k.dueThisWeek,"Due this week","blue","◷"] ].map(function(x){return '<div class="kpi '+x[2]+'"><span class="kpi-icon">'+x[3]+'</span><b>'+x[0]+'</b><span>'+x[1]+'</span></div>';}).join("")+'</div>';
  return hero+'<section class="card queue-card"><div class="card-heading"><div><span class="eyebrow">FOLLOW-UP QUEUE</span><h2>Recent bite cases</h2></div><button type="button" class="text-action" data-jump="due">View due & missed <span aria-hidden="true">→</span></button></div><label class="search-box"><span aria-hidden="true">⌕</span><input type="search" data-search placeholder="Search name, case ID, village or status" aria-label="Search bite cases"></label>'+caseRows(visible.slice(0,5))+'</section>';
 }
 function assessPage(){
  return '<div class="page-heading"><span class="eyebrow">CITIZEN · EXPOSURE CHECK</span><h1>Let’s understand what happened.</h1><p>This quick check helps identify the right next step. It does not replace a clinician.</p></div><section class="first-aid-banner"><span class="first-aid-icon" aria-hidden="true">✚</span><div><b>First, wash the wound for 15 minutes</b><p>Use soap and running water now. Do not apply chilli, oil or mud.</p></div></section><section class="card assessment-card"><div class="card-heading"><div><span class="eyebrow">STEP 1 · TELL US ABOUT THE EXPOSURE</span><h2>Exposure assessment</h2></div><span class="step-badge">1 / 1</span></div>'+form("assess",
   select("exposure","What happened?",["Touched/licked unbroken skin","Nibble/small scratch no bleeding","Bite/scratch bled or broken skin/mucosa/bat"],true)+
   select("wild","Wild animal (bat, monkey, fox or unknown wild animal)?",[["yes","Yes"],["no","No"]],true)+
   select("previous","Completed a full rabies vaccine course before?",[["yes","Yes"],["no","No / don't know"]],true)+
   select("immunocompromised","Patient immunocompromised?",[["yes","Yes"],["no","No"]],true)+
   select("repeatWithin3","Repeat exposure within 3 months of a finished course?",[["yes","Yes"],["no","No"]],true)+
   select("route","Chosen vaccination route",[["Intradermal","Intradermal"],["Intramuscular","Intramuscular"]],true,"Intradermal"),"Calculate treatment")+ '<div id="assessment-result"></div>';
 }
 function registerPage(){
  if(!["ASHA","FACILITY","SYSTEM"].includes(user.role))return '<section class="card"><h2>Use the Citizen assessment tab</h2><p>Citizens can assess exposure. A registered facility or ASHA account must create the bite-register record.</p></section>';
  var exposure=select("exposure","Exposure category",["Nibble/small scratch no bleeding","Bite/scratch bled or broken skin/mucosa/bat","Touched/licked unbroken skin"],true)+
  select("wild","Wild animal?",[["yes","Yes"],["no","No"]],true)+select("previous","Previously fully vaccinated?",[["yes","Yes"],["no","No"]],true)+
  select("immunocompromised","Immunocompromised?",[["yes","Yes"],["no","No"]],true)+select("repeatWithin3","Repeat bite within 3 months of completed course?",[["yes","Yes"],["no","No"]],true)+
  select("route","Vaccination route",[["Intradermal","Intradermal"],["Intramuscular","Intramuscular"]],true,"Intradermal")+select("washed","Wound washed 15 minutes?",[["Yes","Yes"],["No","No"]],true);
  return '<div class="page-heading"><span class="eyebrow">CASE MANAGEMENT</span><h1>Bite register</h1><p>Register the exposure, record wound washing and build the follow-up plan.</p></div><section class="card register-card"><div class="card-heading"><div><span class="eyebrow">NEW CASE</span><h2>Register an animal-bite case</h2></div><span class="required-note">* Required fields</span></div>'+form("registerCase",text("name","Patient name","text",true)+select("sex","Sex",[["F","Female"],["M","Male"],["Other","Other"],["Unknown","Unknown"]],true)+text("age","Age","number",true)+text("phone","Phone","tel",false)+text("district","District","text",true)+text("village","Village","text",true)+text("facility","Facility","text",true,user.facility||"")+text("animal","Animal","text",true)+exposure,"Register case")+'</section>';
 }
 function duePage(){
  var now=new Date().toISOString().slice(0,10),due=[],missed=[];
 state.cases.forEach(function(c){var n=c.plan&&c.plan.find(function(p){return !p.given;});if(n){if(n.dueDate>=now&&n.dueDate<=C.addDays(now,7))due.push(c);if(n.dueDate<now)missed.push(c);}});
 return '<div class="page-heading"><span class="eyebrow">FOLLOW-UP MANAGEMENT</span><h1>Due & missed doses</h1><p>Stay ahead of upcoming visits and act quickly when a dose is overdue.</p></div><section class="card"><div class="card-heading"><div><span class="eyebrow">NEXT 7 DAYS</span><h2>Due this week <span class="count-badge">'+due.length+'</span></h2></div></div>'+caseRows(due)+'</section><section class="card missed-section"><div class="card-heading"><div><span class="eyebrow">ACTION REQUIRED</span><h2>Missed doses <span class="count-badge danger-count">'+missed.length+'</span></h2></div></div>'+caseRows(missed)+'</section>';
 }
 function reportsPage(){
  var current=new Date().toISOString().slice(0,7);
  return '<div class="page-heading"><span class="eyebrow">DATA & ACCOUNTABILITY</span><h1>Reports & forms</h1><p>Export the bite register and review this month’s reporting summary.</p></div><section class="card report-card"><div class="card-heading"><div><span class="eyebrow">BITE REGISTER</span><h2>Download your records</h2><p class="hint">CSV includes the cases visible to your account.</p></div><button type="button" class="primary" data-download>↓ Download CSV</button></div></section><section class="card ihip"><div class="card-heading"><div><span class="eyebrow">MONTHLY SURVEILLANCE</span><h2>IHIP S-form summary</h2></div><span class="month-badge">'+esc(current)+'</span></div><p>Use this summary to complete the monthly S-form. Submit even if there were <b>nil cases</b>, by the 3rd of the following month.</p><table><tbody><tr><th>Total bites</th><td>'+state.kpis.total+'</td></tr><tr><th>Completed courses</th><td>'+state.kpis.completed+'</td></tr><tr><th>Missed doses</th><td>'+state.kpis.missed+'</td></tr><tr><th>Due this week</th><td>'+state.kpis.dueThisWeek+'</td></tr></tbody></table></section>';
 }
 function districtPage(){return '<section class="card"><h2>District performance</h2>'+ '<div class="kpis">'+[ [state.kpis.total,"Total cases"],[state.kpis.completionRate+"%","Completion"],[state.kpis.missed,"Missed"],[state.kpis.dueThisWeek,"Due"] ].map(function(k){return '<div class="kpi blue"><b>'+k[0]+'</b><span>'+k[1]+'</span></div>';}).join("")+'</div>'+caseRows(state.cases)+'</section>'; }
 function content(){return ({overview:overview,assess:assessPage,register:registerPage,due:duePage,reports:reportsPage,district:districtPage}[tab]||overview)();}
 function render(){shell();}
 return {render:render};
}
function showLogin(rootEl,api,message){
 rootEl.innerHTML='<div class="login"><section><div class="brand"><span class="mark">R</span><div><b>Rabies Control</b><small>Bharat HIE · NRCP</small></div></div><h1>Sign in</h1><p>'+esc(message||"Access bite register and anti-rabies follow-up.")+'</p><form id="login-form"><label class="field"><span>Username</span><input name="username" autocomplete="username" required></label><label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label><button class="primary" type="submit">Sign in</button></form></section></div>';
 rootEl.querySelector("#login-form").onsubmit=async function(ev){ev.preventDefault();var fd=new FormData(ev.currentTarget),body={};fd.forEach(function(v,k){body[k]=v;});try{var r=await api.post("/api/login",body);api.csrf=r.csrf;var s=await api.get("/api/state");mount(rootEl,api,r.user,s.view);}catch(e){showLogin(rootEl,api,e.message);}};
}
root.NRCPSec=mount;root.NRCPUI={mount:mount,showLogin:showLogin};
})(typeof self!="undefined"?self:this);
