/* Bharat HIE Portal — Grievances module
   Submit a grievance; track it through 4 phases, each with a Marathi voice
   announcement (plays when the State is Maharashtra). Self-contained, uses
   localStorage. No backend required. */
(function () {
  "use strict";
  if (window.__grvLoaded) return; window.__grvLoaded = true;

  var LS = "bhx-grievances";
  var STATES = ["India (National)","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Andaman & Nicobar Islands","Chandigarh","Dadra & Nagar Haveli and Daman & Diu","Delhi","Jammu & Kashmir","Ladakh","Lakshadweep","Puducherry"];

  var CATS = ["Hospital / Clinic","Doctor / Staff","Pharmacy / Medicines","Pathology Lab","Ambulance (108)","Health Scheme (Ayushman/Jan Aushadhi)","ABHA / Records","Other"];

  var PHASES = [
    { key:"ack",  title:"Grievance Acknowledgement",
      desc:"Your grievance has been received and registered. A reference number is assigned and the concerned department has been notified." },
    { key:"upd",  title:"Status Update",
      desc:"Your grievance is under review. The assigned officer is examining the details and gathering the required information." },
    { key:"esc",  title:"Escalation Notice",
      desc:"Your grievance needs higher-level attention and has been escalated to a senior authority for faster resolution." },
    { key:"res",  title:"Resolution Confirmation",
      desc:"Your grievance has been resolved. Please review the resolution and confirm your satisfaction. Thank you for your patience." }
  ];

  // Per-state voice packs (Marathi provided for Maharashtra). Add more states later.
  var VOICE = {
    "India (National)": [
      "audio/grievance/national/1-acknowledgement.mp3",
      "audio/grievance/national/2-status-update.mp3",
      "audio/grievance/national/3-escalation.mp3",
      "audio/grievance/national/4-resolution.mp3"
    ],
    "Maharashtra": [
      "audio/grievance/mr/1-acknowledgement.mp3",
      "audio/grievance/mr/2-status-update.mp3",
      "audio/grievance/mr/3-escalation.mp3",
      "audio/grievance/mr/4-resolution.mp3"
    ]
  };
  var VOICE_LANG = { "India (National)": "Hindi", "Maharashtra": "Marathi" };

  function load(){ try { return JSON.parse(localStorage.getItem(LS)) || []; } catch(e){ return []; } }
  function save(a){ try { localStorage.setItem(LS, JSON.stringify(a)); } catch(e){} }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); }
  function newId(){
    var d=new Date(), p=function(n){return (n<10?"0":"")+n;};
    var seq=(load().length+1);
    return "GRV-"+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+"-"+("000"+seq).slice(-4);
  }
  function fmt(ts){ try{ return new Date(ts).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}); }catch(e){ return ""; } }

  // ---- audio ----
  var audio = new Audio(); var curBtn=null;
  function stopAudio(){ try{ audio.pause(); audio.currentTime=0; }catch(e){} if(curBtn){ curBtn.classList.remove("playing"); curBtn=null; } }
  function playPhase(state, idx, btn){
    var pack = VOICE[state]; if(!pack || !pack[idx]) return;
    stopAudio();
    audio.src = pack[idx];
    if(btn){ btn.classList.add("playing"); curBtn=btn; }
    audio.onended = function(){ if(btn) btn.classList.remove("playing"); curBtn=null; };
    var pr = audio.play(); if(pr && pr.catch) pr.catch(function(){ if(btn) btn.classList.remove("playing"); });
  }

  // ---- DOM ----
  var ov, body, active=null; // active = current grievance being tracked

  function overlay(){
    if(ov) return ov;
    ov = document.createElement("div"); ov.className="grv-overlay";
    ov.innerHTML =
      '<div class="grv-card">'+
        '<div class="grv-head"><div><h3>Grievance Redressal</h3><div class="grv-sub">Raise an issue and track it through 4 stages</div></div>'+
        '<button class="grv-x" aria-label="Close">&times;</button></div>'+
        '<div class="grv-body"></div>'+
      '</div>';
    document.body.appendChild(ov);
    body = ov.querySelector(".grv-body");
    ov.addEventListener("click", function(e){ if(e.target===ov){ close(); } });
    ov.querySelector(".grv-x").addEventListener("click", close);
    return ov;
  }
  function open(){ overlay(); ov.classList.add("open"); active?renderTracker():renderForm(); }
  function close(){ stopAudio(); if(ov) ov.classList.remove("open"); }

  function renderForm(){
    active=null;
    var opts=function(arr,sel){ return arr.map(function(v){ return '<option'+(v===sel?' selected':'')+'>'+esc(v)+'</option>'; }).join(""); };
    var mine=load();
    body.innerHTML =
      '<div class="grv-field"><label>Category</label><select id="grv-cat">'+opts(CATS)+'</select></div>'+
      '<div class="grv-row">'+
        '<div class="grv-field"><label>State / UT</label><select id="grv-state">'+opts(STATES,"Maharashtra")+'</select></div>'+
        '<div class="grv-field"><label>District (optional)</label><input id="grv-dist" placeholder="e.g. Pune"></div>'+
      '</div>'+
      '<div class="grv-field"><label>Subject</label><input id="grv-subj" placeholder="Short title of your grievance" maxlength="90"></div>'+
      '<div class="grv-field"><label>Describe your grievance</label><textarea id="grv-desc" placeholder="What happened? Include dates and the facility/person if any."></textarea></div>'+
      '<div class="grv-row">'+
        '<div class="grv-field"><label>Your name (optional)</label><input id="grv-name" placeholder="Name"></div>'+
        '<div class="grv-field"><label>Mobile (optional)</label><input id="grv-phone" inputmode="numeric" maxlength="10" placeholder="10-digit"></div>'+
      '</div>'+
      '<button class="grv-btn" id="grv-submit">Submit grievance</button>'+
      (mine.length ? '<div class="grv-section-t">My grievances</div><ul class="grv-list" id="grv-list"></ul>' : '');
    body.querySelector("#grv-submit").addEventListener("click", submit);
    if(mine.length) renderList(body.querySelector("#grv-list"), mine);
  }

  function renderList(ul, arr){
    ul.innerHTML = arr.slice().reverse().map(function(g){
      var ph=PHASES[g.phase];
      var cls = g.phase>=3 ? "done" : "active";
      return '<li class="grv-li" data-id="'+esc(g.id)+'">'+
        '<div><b>'+esc(g.id)+'</b><div class="grv-li-meta">'+esc(g.subject||g.cat)+' · '+esc(g.state)+' · '+fmt(g.createdAt)+'</div></div>'+
        '<span class="grv-chip '+cls+'">'+esc(ph.title.split(" ")[0])+'</span></li>';
    }).join("");
    Array.prototype.forEach.call(ul.querySelectorAll(".grv-li"), function(li){
      li.addEventListener("click", function(){
        var all=load(); active = all.filter(function(x){return x.id===li.getAttribute("data-id");})[0]||null;
        if(active) renderTracker();
      });
    });
  }

  function submit(){
    var g = {
      id:newId(),
      cat: val("grv-cat"), state: val("grv-state"), district: val("grv-dist"),
      subject: val("grv-subj"), desc: val("grv-desc"),
      name: val("grv-name"), phone: val("grv-phone"),
      phase:0, createdAt:Date.now(), updatedAt:Date.now()
    };
    if(!g.subject){ var s=body.querySelector("#grv-subj"); if(s){ s.focus(); s.style.borderColor="var(--red,#C94343)"; } return; }
    var all=load(); all.push(g); save(all); active=g;
    renderTracker(true);
  }

  function renderTracker(justCreated){
    var g=active; if(!g){ renderForm(); return; }
    var lang = VOICE_LANG[g.state];
    var hasVoice = !!VOICE[g.state];
    var steps = PHASES.map(function(ph,i){
      var cls = i<g.phase ? "done" : (i===g.phase ? "active" : "");
      var chip = i<g.phase ? '<span class="grv-chip done">Done</span>'
               : i===g.phase ? '<span class="grv-chip active">Current</span>'
               : '<span class="grv-chip wait">Pending</span>';
      var dot = i<g.phase ? "&#10003;" : (i+1);
      var playBtn = (hasVoice && i<=g.phase)
        ? '<button class="grv-play" data-i="'+i+'"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg> Play voice ('+esc(lang)+')</button>'
        : "";
      return '<li class="grv-step '+cls+'"><span class="grv-dot">'+dot+'</span>'+
        '<div class="grv-st-title">'+esc(ph.title)+' '+chip+'</div>'+
        '<div class="grv-st-desc">'+esc(ph.desc)+'</div>'+ playBtn +'</li>';
    }).join("");

    var atEnd = g.phase>=PHASES.length-1;
    body.innerHTML =
      '<div class="grv-ticket"><b>'+esc(g.id)+'</b>'+
        '<div class="grv-meta">'+esc(g.subject||g.cat)+' &middot; '+esc(g.cat)+' &middot; '+esc(g.state)+(g.district?(" / "+esc(g.district)):"")+' &middot; '+fmt(g.createdAt)+'</div></div>'+
      (hasVoice
        ? '<div class="grv-voicehint">🔊 Voice guidance is available in <b>'+esc(lang)+'</b> for '+esc(g.state)+'. Each stage plays an audio update.</div>'
        : '<div class="grv-voicehint">Voice guidance is available for India (Hindi) and Maharashtra (Marathi). Shown as text for '+esc(g.state)+'.</div>')+
      '<ul class="grv-steps">'+steps+'</ul>'+
      '<div class="grv-btns">'+
        '<button class="grv-btn sec" id="grv-back">My grievances</button>'+
        (atEnd ? '<button class="grv-btn" id="grv-new">New grievance</button>'
               : '<button class="grv-btn" id="grv-next">Simulate next update</button>')+
      '</div>';

    Array.prototype.forEach.call(body.querySelectorAll(".grv-play"), function(b){
      b.addEventListener("click", function(){ playPhase(g.state, parseInt(b.getAttribute("data-i"),10), b); });
    });
    var back=body.querySelector("#grv-back"); if(back) back.addEventListener("click", renderForm);
    var nx=body.querySelector("#grv-next");
    if(nx) nx.addEventListener("click", function(){
      var all=load(); var rec=all.filter(function(x){return x.id===g.id;})[0];
      if(rec && rec.phase<PHASES.length-1){ rec.phase++; rec.updatedAt=Date.now(); save(all); active=rec; renderTracker(true); }
    });
    var nw=body.querySelector("#grv-new"); if(nw) nw.addEventListener("click", renderForm);

    // Auto-play the current phase's voice (we are inside a user click gesture)
    if(hasVoice){
      var btn=body.querySelector('.grv-play[data-i="'+g.phase+'"]');
      playPhase(g.state, g.phase, btn||null);
    }
  }

  function val(id){ var e=body&&body.querySelector("#"+id); return e?String(e.value||"").trim():""; }

  // ---- launcher button ----
  function fab(){
    if(document.querySelector(".grv-fab")) return;
    var b=document.createElement("button"); b.className="grv-fab";
    b.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 11a7 7 0 0 1 14 0v4l2 3H1l2-3z"/><path d="M9 20a3 3 0 0 0 6 0"/></svg> Grievance';
    b.addEventListener("click", open);
    document.body.appendChild(b);
  }
  // header grievance button — always visible (right side of the logo row),
  // plus a copy next to "More" in the desktop top-nav when that nav shows.
  function headBtn(){
    var main=document.querySelector(".lx-main");
    if(main && !main.querySelector(".grv-headbtn")){
      var b=document.createElement("button");
      b.className="grv-headbtn"; b.type="button";
      b.innerHTML='<span aria-hidden="true">📣</span> Grievances';
      b.addEventListener("click", function(e){ e.preventDefault(); e.stopPropagation(); open(); });
      main.appendChild(b);
    }
    var row=document.querySelector("nav.lx-nav");
    if(row && !row.querySelector(".grv-navbtn")){
      var n=document.createElement("button");
      n.className="grv-navbtn"; n.type="button"; n.textContent="Grievances";
      n.addEventListener("click", function(e){ e.preventDefault(); e.stopPropagation(); open(); });
      var more=row.querySelector(".lx-more");
      if(more) row.insertBefore(n, more); else row.appendChild(n);
    }
  }

  function mount(){ headBtn(); }  /* floating FAB removed — launched from the header button */
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  // persistent guard: re-add the header button whenever the SPA re-renders
  var _sched=null;
  function _ensure(){ if(_sched) return; _sched=setTimeout(function(){ _sched=null; headBtn(); }, 200); }
  if(document.body) new MutationObserver(_ensure).observe(document.body, { childList:true, subtree:true });

  // optional global hooks
  window.openGrievance = open;
})();
