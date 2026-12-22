/* ============================================================
   Matrujyoti — Pregnancy & Child module for Bharat HIE portal
   Faithful web port of the SETU app's Matrujyoti module (Phase 1).
   Flow: Welcome -> Create mother profile -> Main hub (bottom tabs:
   Home / PHR / Diet / Exercise / Child) with Pregnancy tracker,
   Water tracker and Step counter. Standalone, offline, localStorage.
   ============================================================ */
(function () {
  "use strict";

  var LS_USER = "matru-user-v1";
  var LS_WATER = "matru-water-v1";
  var LS_STEPS = "matru-steps-v1";

  /* ---------- styles (pink maternal theme, matching the app) ---------- */
  var CSS = `
  #mj-root{position:fixed;inset:0;z-index:4000;display:none;font-family:"Source Sans 3",system-ui,sans-serif;background:#FBF8FD;color:#2A2433}
  #mj-root.on{display:flex;flex-direction:column}
  #mj-root *{box-sizing:border-box}
  .mj-scroll{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch}
  .mj-wrap{max-width:720px;margin:0 auto;width:100%;padding:16px 16px 28px}
  .mj-top{display:flex;align-items:center;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #EFE6F3;position:sticky;top:0;z-index:5}
  .mj-top .mj-back{border:none;background:#F4ECF8;width:38px;height:38px;border-radius:50%;font-size:18px;cursor:pointer;color:#6B2E6B;flex:none}
  .mj-top h2{margin:0;font-size:18px;font-weight:700;color:#3A2140;flex:1}
  .mj-x{border:none;background:#F4ECF8;width:38px;height:38px;border-radius:50%;font-size:18px;cursor:pointer;color:#6B2E6B;flex:none}
  .mj-card{background:#fff;border:1px solid #EFE6F3;border-radius:18px;padding:18px;margin-bottom:14px;box-shadow:0 1px 3px rgba(120,60,120,.05)}
  .mj-sec-h{font-size:16px;font-weight:700;color:#3A2140;margin:18px 2px 10px}
  .mj-btn{background:#FF69B4;color:#fff;border:none;border-radius:14px;padding:14px 18px;font-size:16px;font-weight:700;cursor:pointer;width:100%;box-shadow:0 6px 16px rgba(255,105,180,.3)}
  .mj-btn:active{transform:translateY(1px)}
  .mj-btn.sec{background:#F4ECF8;color:#8A3C8A;box-shadow:none}
  .mj-row{display:flex;gap:12px;flex-wrap:wrap}
  .mj-field{margin-bottom:14px}
  .mj-field label{display:block;font-size:13px;font-weight:600;color:#6B5B7F;margin-bottom:6px}
  .mj-field input,.mj-field select{width:100%;border:1.5px solid #E6D9EE;border-radius:12px;padding:12px 14px;font-size:15px;background:#FCFAFE;font-family:inherit}
  .mj-field input:focus,.mj-field select:focus{outline:none;border-color:#FF69B4}
  .mj-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  /* welcome */
  .mj-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 26px;background:linear-gradient(170deg,#FFE8F3,#F3EAFB 60%,#FBF8FD)}
  .mj-welcome .emoji{font-size:76px;margin-bottom:8px}
  .mj-welcome h1{font-size:34px;margin:4px 0 8px;color:#C2185B;font-weight:800;letter-spacing:-.5px}
  .mj-welcome p{font-size:17px;color:#6B5B7F;max-width:320px;line-height:1.5;margin:0 0 30px}
  /* hero pregnancy tracker */
  .mj-hero{background:linear-gradient(135deg,#FF8FC7,#C2185B);color:#fff;border-radius:22px;padding:20px;margin-bottom:16px;box-shadow:0 10px 24px -8px rgba(194,24,91,.5)}
  .mj-hero .wk{font-size:14px;opacity:.9;font-weight:600}
  .mj-hero .big{font-size:30px;font-weight:800;margin:2px 0 2px}
  .mj-hero .tri{display:inline-block;background:rgba(255,255,255,.22);padding:3px 12px;border-radius:20px;font-size:12px;font-weight:700;margin-bottom:12px}
  .mj-prog{height:9px;background:rgba(255,255,255,.3);border-radius:6px;overflow:hidden;margin:10px 0 6px}
  .mj-prog > i{display:block;height:100%;background:#fff;border-radius:6px}
  .mj-hero .meta{display:flex;justify-content:space-between;font-size:12.5px;opacity:.95;margin-top:6px}
  .mj-size{display:flex;align-items:center;gap:12px;background:rgba(255,255,255,.16);border-radius:14px;padding:10px 12px;margin-top:12px}
  .mj-size .fe{font-size:30px}
  .mj-size b{display:block;font-size:14px}.mj-size span{font-size:12px;opacity:.9}
  /* feature cards */
  .mj-fcard{display:flex;align-items:center;gap:14px;cursor:pointer}
  .mj-fcard .ic{width:50px;height:50px;border-radius:14px;display:grid;place-items:center;font-size:24px;flex:none}
  .mj-fcard .tx{flex:1;min-width:0}
  .mj-fcard .tx b{display:block;font-size:15px;color:#3A2140}
  .mj-fcard .tx span{font-size:13px;color:#8778909}
  .mj-fcard .tx span{font-size:13px;color:#877890}
  .mj-fcard .go{color:#C2185B;font-size:20px;font-weight:700}
  .mj-quick{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:4px}
  .mj-quick .q{background:#fff;border:1px solid #EFE6F3;border-radius:16px;padding:14px;text-align:center;cursor:pointer}
  .mj-quick .q .n{font-size:22px;font-weight:800;color:#C2185B}
  .mj-quick .q .l{font-size:12px;color:#6B5B7F;margin-top:2px}
  /* bottom nav */
  .mj-nav{display:flex;background:#fff;border-top:1px solid #EFE6F3;padding:6px 0 max(6px,env(safe-area-inset-bottom))}
  .mj-nav button{flex:1;border:none;background:none;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0;cursor:pointer;color:#6B5B7F;font-size:11px;font-weight:600}
  .mj-nav button .ni{font-size:21px}
  .mj-nav button.on{color:#FF69B4}
  /* water/steps trackers */
  .mj-ring{width:180px;height:180px;margin:10px auto;position:relative}
  .mj-ring svg{transform:rotate(-90deg)}
  .mj-ring .ctr{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
  .mj-ring .ctr .v{font-size:34px;font-weight:800;color:#3A2140}
  .mj-ring .ctr .u{font-size:13px;color:#6B5B7F}
  .mj-glasses{display:flex;justify-content:center;gap:10px;align-items:center;margin:14px 0}
  .mj-glasses button{width:52px;height:52px;border-radius:50%;border:none;font-size:22px;font-weight:800;cursor:pointer}
  .mj-glasses .minus{background:#F4ECF8;color:#8A3C8A}.mj-glasses .plus{background:#FF69B4;color:#fff}
  .mj-list .li{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #F1E9F5}
  .mj-list .li:last-child{border-bottom:none}
  .mj-list .li .ei{font-size:24px}
  .mj-list .li b{font-size:14.5px;color:#3A2140;display:block}
  .mj-list .li span{font-size:12.5px;color:#877890}
  .mj-pill{display:inline-block;background:#FDE7F1;color:#C2185B;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px}
  .mj-note{font-size:12.5px;color:#9A8AA3;text-align:center;margin:14px 0 4px}
  @media(max-width:560px){.mj-welcome h1{font-size:30px}}
  `;

  /* ---------- week -> baby size (fruit) map ---------- */
  var SIZES = {
    4: ["🫐", "Poppy seed"], 6: ["🫛", "Sweet pea"], 8: ["🫘", "Kidney bean"],
    10: ["🍓", "Strawberry"], 12: ["🍋", "Lime"], 14: ["🍋", "Lemon"],
    16: ["🥑", "Avocado"], 18: ["🫑", "Bell pepper"], 20: ["🍌", "Banana"],
    22: ["🥕", "Carrot"], 24: ["🌽", "Corn cob"], 26: ["🥬", "Lettuce"],
    28: ["🍆", "Eggplant"], 30: ["🥥", "Coconut"], 32: ["🥦", "Squash"],
    34: ["🍈", "Cantaloupe"], 36: ["🥬", "Romaine"], 38: ["🎃", "Small pumpkin"],
    40: ["🍉", "Watermelon"]
  };
  function sizeForWeek(w) {
    var keys = Object.keys(SIZES).map(Number).sort(function (a, b) { return a - b; });
    var best = keys[0];
    for (var i = 0; i < keys.length; i++) { if (keys[i] <= w) best = keys[i]; }
    return SIZES[best];
  }

  /* ---------- state helpers ---------- */
  function getUser() { try { return JSON.parse(localStorage.getItem(LS_USER) || "null"); } catch (e) { return null; } }
  function setUser(u) { localStorage.setItem(LS_USER, JSON.stringify(u)); }
  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function getWater() { try { var o = JSON.parse(localStorage.getItem(LS_WATER) || "{}"); return o[todayKey()] || 0; } catch (e) { return 0; } }
  function setWater(n) { var o = {}; try { o = JSON.parse(localStorage.getItem(LS_WATER) || "{}"); } catch (e) {} o[todayKey()] = n; localStorage.setItem(LS_WATER, JSON.stringify(o)); }
  function getSteps() { try { var o = JSON.parse(localStorage.getItem(LS_STEPS) || "{}"); return o[todayKey()] || 0; } catch (e) { return 0; } }
  function setSteps(n) { var o = {}; try { o = JSON.parse(localStorage.getItem(LS_STEPS) || "{}"); } catch (e) {} o[todayKey()] = n; localStorage.setItem(LS_STEPS, JSON.stringify(o)); }

  function pregWeek(u) {
    if (!u) return 1;
    var now = new Date();
    if (u.lmp) { var d = (now - new Date(u.lmp)) / 86400000; return Math.min(42, Math.max(1, Math.floor(d / 7) + 1)); }
    if (u.edd) { var left = (new Date(u.edd) - now) / 86400000; return Math.min(42, Math.max(1, 40 - Math.floor(left / 7))); }
    if (u.week) return Number(u.week);
    return 1;
  }
  function eddFrom(u) {
    if (u.edd) return new Date(u.edd);
    if (u.lmp) return new Date(new Date(u.lmp).getTime() + 280 * 86400000);
    return new Date(Date.now() + (40 - (u.week || 1)) * 7 * 86400000);
  }
  function fmtDate(d) { return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- router ---------- */
  var root, scroll, nav, state = { tab: "Home", screen: null };

  function go(screen) { state.screen = screen; render(); }
  function setTab(tab) { state.tab = tab; state.screen = null; render(); }

  function open() {
    if (!root) build();
    root.classList.add("on");
    document.body.style.overflow = "hidden";
    var u = getUser();
    state.tab = "Home"; state.screen = u ? null : "welcome";
    render();
  }
  function close() { root.classList.remove("on"); document.body.style.overflow = ""; }

  function build() {
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "mj-root";
    root.innerHTML = '<div class="mj-scroll" id="mj-scroll"></div><div class="mj-nav" id="mj-nav"></div>';
    document.body.appendChild(root);
    scroll = root.querySelector("#mj-scroll");
    nav = root.querySelector("#mj-nav");
    root.addEventListener("click", onClick);
  }

  /* ---------- screens ---------- */
  function topBar(title, back) {
    return '<div class="mj-top">' +
      (back ? '<button class="mj-back" data-mj="back">←</button>' : '<span style="width:38px"></span>') +
      '<h2>' + esc(title) + '</h2>' +
      '<button class="mj-x" data-mj="close">✕</button></div>';
  }

  function screenWelcome() {
    return '<div class="mj-welcome">' +
      '<div class="emoji">🤰</div>' +
      '<h1>Matrujyoti</h1>' +
      '<p>Track your pregnancy journey with love and care.</p>' +
      '<div style="width:100%;max-width:300px"><button class="mj-btn" data-mj="start">Get Started</button></div>' +
      '<p style="font-size:12px;margin-top:18px;color:#9A8AA3">A SETU · Bharat HIE wellness module</p>' +
      '</div>';
  }

  function screenCreate() {
    var u = getUser() || {};
    return topBar("Create your profile", false) +
      '<div class="mj-wrap">' +
      '<div class="mj-card">' +
      '<p style="margin:0 0 14px;color:#6B5B7F;font-size:14px">Tell us a little about you so we can personalise your pregnancy journey.</p>' +
      field("mj-name", "Full name", "text", "Enter your full name", u.name) +
      '<div class="mj-grid2">' +
      field("mj-age", "Age", "number", "Age", u.age) +
      field("mj-height", "Height (cm)", "number", "Height", u.height) +
      '</div>' +
      '<div class="mj-grid2">' +
      field("mj-cw", "Current weight (kg)", "number", "Weight", u.cw) +
      field("mj-pw", "Pre-pregnancy weight (kg)", "number", "Weight", u.pw) +
      '</div>' +
      field("mj-lmp", "Last menstrual period (LMP)", "date", "", u.lmp) +
      field("mj-edd", "Expected due date (EDD) — optional", "date", "", u.edd) +
      field("mj-week", "Pregnancy week — optional", "number", "e.g. 24", u.week) +
      '<button class="mj-btn" data-mj="save" style="margin-top:6px">Continue</button>' +
      '</div></div>';
  }
  function field(id, label, type, ph, val) {
    return '<div class="mj-field"><label>' + esc(label) + '</label>' +
      '<input id="' + id + '" type="' + type + '" placeholder="' + esc(ph) + '" value="' + esc(val == null ? "" : val) + '"></div>';
  }

  function homeHero(u) {
    var w = pregWeek(u), tri = w <= 13 ? "First trimester" : w <= 27 ? "Second trimester" : "Third trimester";
    var sz = sizeForWeek(w), edd = eddFrom(u), daysLeft = Math.max(0, Math.round((edd - new Date()) / 86400000));
    var pct = Math.min(100, Math.round(w / 40 * 100));
    return '<div class="mj-hero">' +
      '<div class="wk">Week of 40</div>' +
      '<div class="big">Week ' + w + '</div>' +
      '<div class="tri">' + tri + '</div>' +
      '<div class="mj-prog"><i style="width:' + pct + '%"></i></div>' +
      '<div class="meta"><span>' + pct + '% complete</span><span>' + daysLeft + ' days to go</span></div>' +
      '<div class="mj-size"><div class="fe">' + sz[0] + '</div><div><b>Baby is about the size of a ' + sz[1].toLowerCase() + '</b><span>Estimated Delivery Date: ' + fmtDate(edd) + '</span></div></div>' +
      '</div>';
  }

  function fcard(ic, bg, title, sub, mj) {
    return '<div class="mj-card mj-fcard" data-mj="' + mj + '">' +
      '<div class="ic" style="background:' + bg + '">' + ic + '</div>' +
      '<div class="tx"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>' +
      '<div class="go">›</div></div>';
  }

  function screenHome(u) {
    return '<div class="mj-wrap">' +
      '<div style="display:flex;align-items:center;gap:12px;margin:4px 0 14px">' +
      '<div style="width:46px;height:46px;border-radius:50%;background:#FF69B4;color:#fff;display:grid;place-items:center;font-weight:800;font-size:18px">' + esc((u.name || "M")[0].toUpperCase()) + '</div>' +
      '<div><div style="font-size:13px;color:#877890">Hi,</div><div style="font-weight:800;color:#3A2140;font-size:18px">' + esc(u.name || "Mother") + '</div></div>' +
      '</div>' +
      '<div data-mj="tracker" style="cursor:pointer">' + homeHero(u) + '</div>' +
      '<div class="mj-quick">' +
      '<div class="q" data-mj="water"><div class="n">' + getWater() + '/8</div><div class="l">💧 Glasses of water</div></div>' +
      '<div class="q" data-mj="steps"><div class="n">' + getSteps().toLocaleString() + '</div><div class="l">👣 Steps today</div></div>' +
      '</div>' +
      '<div class="mj-sec-h">Expert Corner</div>' +
      fcard("💊", "#EDE7FB", "Dietary Supplements", "Learn about essential supplements during pregnancy.", "supplements") +
      '<div class="mj-sec-h">Stories &amp; Books</div>' +
      fcard("📖", "#FFF0E0", "Garbh Sanskar Audio Books", "Soothing stories and music for your baby.", "sanskar") +
      fcard("📚", "#E7F6EF", "Relaxing Short Stories", "Short calming reads for mothers-to-be.", "stories") +
      '<div class="mj-sec-h">Need Doctor Consultation?</div>' +
      fcard("🩺", "#E6F0FD", "Find Doctors", "Consult with experienced doctors for pregnancy care.", "doctors") +
      '<div class="mj-sec-h">Daily Wellness</div>' +
      fcard("💧", "#E4F3FB", "Water Tracker", "Track daily intake and reach your goal.", "water") +
      fcard("👣", "#F3EAFB", "Step Counter", "Track your daily steps and stay active.", "steps") +
      fcard("🛍️", "#FDE9F2", "Maternity Products", "Shop essentials for mother and baby.", "shop") +
      '</div>';
  }

  function screenTracker(u) {
    var w = pregWeek(u);
    var dev = weekInfo(w);
    return topBarPlain("Pregnancy Tracker") +
      '<div class="mj-wrap">' + homeHero(u) +
      '<div class="mj-card"><div class="mj-sec-h" style="margin-top:0">This week — Week ' + w + '</div>' +
      '<p style="color:#5A4A62;line-height:1.6;font-size:14.5px;margin:0 0 10px"><b>Baby:</b> ' + esc(dev.baby) + '</p>' +
      '<p style="color:#5A4A62;line-height:1.6;font-size:14.5px;margin:0"><b>You:</b> ' + esc(dev.mom) + '</p>' +
      '</div>' +
      '<div class="mj-card"><div class="mj-sec-h" style="margin-top:0">Tips for this week</div><div class="mj-list">' +
      dev.tips.map(function (t) { return '<div class="li"><div class="ei">🌸</div><div><b>' + esc(t) + '</b></div></div>'; }).join("") +
      '</div></div>' +
      '</div>';
  }
  function weekInfo(w) {
    if (w <= 13) return { baby: "Major organs and the neural tube are forming. By the end of the first trimester, tiny fingers and toes appear.", mom: "You may feel tired or nauseous. Hormones are changing rapidly.", tips: ["Take folic acid daily", "Stay hydrated", "Eat small frequent meals"] };
    if (w <= 27) return { baby: "Baby is growing fast, can hear sounds and move. You may feel the first kicks.", mom: "Energy often returns this trimester. Your bump becomes visible.", tips: ["Start gentle prenatal yoga", "Register your anomaly scan", "Keep up iron & calcium"] };
    return { baby: "Baby is gaining weight and getting into position for birth.", mom: "You may feel more tired and have back ache. Watch for labour signs.", tips: ["Prepare your hospital bag", "Count baby's kicks daily", "Discuss your birth plan with your doctor"] };
  }

  function screenWater() {
    var g = getWater(), goal = 8, pct = Math.min(100, Math.round(g / goal * 100));
    return topBarPlain("Water Tracker") +
      '<div class="mj-wrap"><div class="mj-card" style="text-align:center">' +
      ring(pct, g + " / " + goal, "glasses") +
      '<div class="mj-glasses"><button class="minus" data-mj="water-minus">−</button><span style="font-size:30px">💧</span><button class="plus" data-mj="water-plus">+</button></div>' +
      '<p style="color:#6B5B7F;font-size:14px;margin:4px 0 0">Goal: 8 glasses (about 2 litres) a day. Staying hydrated supports your baby and reduces swelling.</p>' +
      '</div>' +
      '<div class="mj-card"><b style="color:#3A2140">Why it matters</b><p style="color:#6B5B7F;font-size:13.5px;margin:6px 0 0">Good hydration helps form amniotic fluid, carry nutrients to your baby and prevent constipation and UTIs.</p></div>' +
      '</div>';
  }
  function screenSteps() {
    var s = getSteps(), goal = 8000, pct = Math.min(100, Math.round(s / goal * 100));
    return topBarPlain("Step Counter") +
      '<div class="mj-wrap"><div class="mj-card" style="text-align:center">' +
      ring(pct, s.toLocaleString(), "of " + goal.toLocaleString() + " steps") +
      '<div class="mj-glasses"><button class="minus" data-mj="steps-minus">−</button><span style="font-size:30px">👣</span><button class="plus" data-mj="steps-plus">+</button></div>' +
      '<p style="color:#6B5B7F;font-size:14px;margin:4px 0 0">A gentle daily walk keeps you active and helps with sleep and mood. (Tap + to log 500 steps.)</p>' +
      '</div></div>';
  }
  function ring(pct, val, unit) {
    var r = 78, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return '<div class="mj-ring"><svg width="180" height="180" viewBox="0 0 180 180">' +
      '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="#F1E3F3" stroke-width="14"/>' +
      '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="#FF69B4" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '"/>' +
      '</svg><div class="ctr"><div class="v">' + val + '</div><div class="u">' + esc(unit) + '</div></div></div>';
  }
  function topBarPlain(t) {
    return '<div class="mj-top"><button class="mj-back" data-mj="back">←</button><h2>' + esc(t) + '</h2><button class="mj-x" data-mj="close">✕</button></div>';
  }

  /* ---- tab home screens (Phase 1: primary content, expand later) ---- */
  function screenPHR(u) {
    var w = pregWeek(u);
    return '<div class="mj-wrap"><div class="mj-sec-h" style="margin-top:4px">My Pregnancy Report</div>' +
      '<div class="mj-card"><div class="mj-sec-h" style="margin-top:0">Latest vitals</div><div class="mj-list">' +
      vital("🩸", "Blood pressure", "118 / 76 mmHg", "Normal") +
      vital("⚖️", "Weight", (u.cw || "—") + " kg", "+" + Math.max(0, w - 4) + " since start") +
      vital("🍬", "Blood sugar (fasting)", "88 mg/dL", "Normal") +
      vital("🩺", "Haemoglobin", "11.4 g/dL", "Keep up iron") +
      '</div><button class="mj-btn sec" data-mj="vital-form" style="margin-top:12px">+ Add a vital reading</button></div>' +
      '<div class="mj-card"><div class="mj-sec-h" style="margin-top:0">Health records</div><div class="mj-list">' +
      rec("🖼️", "Ultrasound Scan", "Anomaly scan · Week 20") +
      rec("🧪", "Blood Sugar", "GTT report · Week 24") +
      rec("💊", "Supplements", "Iron + folic acid + calcium") +
      '</div><button class="mj-btn sec" data-mj="upload" style="margin-top:12px">⬆ Upload a document</button></div>' +
      '</div>';
  }
  function vital(ic, name, val, tag) { return '<div class="li"><div class="ei">' + ic + '</div><div style="flex:1"><b>' + name + '</b><span>' + val + '</span></div><span class="mj-pill">' + tag + '</span></div>'; }
  function rec(ic, name, sub) { return '<div class="li"><div class="ei">' + ic + '</div><div style="flex:1"><b>' + name + '</b><span>' + sub + '</span></div><div class="go" style="color:#C2185B;font-size:18px">›</div></div>'; }

  function screenDiet() {
    return '<div class="mj-wrap"><div class="mj-sec-h" style="margin-top:4px">Today\'s Diet Plan</div>' +
      '<div class="mj-card"><div class="mj-list">' +
      meal("🌅", "Breakfast", "Vegetable poha + milk + soaked almonds", "~420 kcal") +
      meal("🥗", "Mid-morning", "Fresh fruit bowl + coconut water", "~180 kcal") +
      meal("🍛", "Lunch", "Roti + dal + palak sabzi + curd + salad", "~560 kcal") +
      meal("🫖", "Evening", "Sprouts chaat + herbal tea", "~200 kcal") +
      meal("🍲", "Dinner", "Khichdi + mixed veg + a glass of milk", "~480 kcal") +
      '</div></div>' +
      '<div class="mj-row"><button class="mj-btn" data-mj="favfoods" style="flex:1">★ Favorite foods</button><button class="mj-btn sec" data-mj="supplements" style="flex:1">💊 Supplements</button></div>' +
      '<p class="mj-note">Trimester-wise diet plans and a food library come in the next update.</p>' +
      '</div>';
  }
  function meal(ic, slot, food, kc) { return '<div class="li"><div class="ei">' + ic + '</div><div style="flex:1"><b>' + slot + '</b><span>' + food + '</span></div><span class="mj-pill">' + kc + '</span></div>'; }

  function screenExercise() {
    return '<div class="mj-wrap"><div class="mj-sec-h" style="margin-top:4px">Prenatal Exercise</div>' +
      '<div class="mj-card"><div class="mj-sec-h" style="margin-top:0">Today\'s routine</div><div class="mj-list">' +
      ex("🧘‍♀️", "Prenatal yoga — gentle flow", "12 min") +
      ex("🚶‍♀️", "Walking", "20 min") +
      ex("🪑", "Pelvic tilts & kegels", "8 min") +
      ex("🌬️", "Breathing & relaxation", "6 min") +
      '</div></div>' +
      '<div class="mj-card mj-fcard" data-mj="stories"><div class="ic" style="background:#E7F6EF">📚</div><div class="tx"><b>Relaxing stories</b><span>Wind down after your routine</span></div><div class="go">›</div></div>' +
      '<p class="mj-note">Exercise calendar and guided video player come in the next update.</p>' +
      '</div>';
  }
  function ex(ic, name, dur) { return '<div class="li"><div class="ei">' + ic + '</div><div style="flex:1"><b>' + name + '</b></div><span class="mj-pill">' + dur + '</span></div>'; }

  function screenChild() {
    return '<div class="mj-wrap"><div class="mj-sec-h" style="margin-top:4px">Child Care</div>' +
      '<div class="mj-hero" style="background:linear-gradient(135deg,#8E7CFF,#5B4BCF)"><div class="wk">After your baby arrives</div><div class="big">Grow with Jyoti 👶</div><div style="font-size:13px;opacity:.95;margin-top:4px">Vaccinations, growth, nutrition and precious memories — all in one place.</div></div>' +
      '<div class="mj-quick" style="grid-template-columns:1fr 1fr">' +
      childq("💉", "Vaccinations", "Track the schedule") +
      childq("📈", "Growth", "Height, weight & charts") +
      childq("🍲", "Nutrition", "Age-wise feeding") +
      childq("📸", "Memories", "Photos & milestones") +
      '</div>' +
      '<button class="mj-btn" data-mj="add-child" style="margin-top:12px">+ Add your child</button>' +
      '<p class="mj-note">The full Child section (profiles, vaccination history, growth charts, memories) comes in the next update.</p>' +
      '</div>';
  }
  function childq(ic, t, s) { return '<div class="q" data-mj="add-child"><div style="font-size:26px">' + ic + '</div><div class="l" style="font-weight:700;color:#3A2140;margin-top:4px">' + t + '</div><div class="l">' + s + '</div></div>'; }

  function soon(title, msg) {
    return topBarPlain(title) + '<div class="mj-wrap"><div class="mj-card" style="text-align:center;padding:36px 20px">' +
      '<div style="font-size:50px">🌼</div><h3 style="color:#3A2140;margin:10px 0 6px">' + esc(title) + '</h3>' +
      '<p style="color:#6B5B7F;font-size:14.5px;margin:0">' + esc(msg) + '</p></div></div>';
  }

  /* ---------- render ---------- */
  var NAVDEF = [
    { k: "Home", i: "🏠", l: "Home" }, { k: "PHR", i: "💗", l: "PHR" },
    { k: "Diet", i: "🥗", l: "Diet" }, { k: "Exercise", i: "🏋️", l: "Exercise" },
    { k: "Child", i: "👶", l: "Child" }
  ];
  function render() {
    var u = getUser();
    // full-screen (no nav) screens
    if (state.screen === "create") { scroll.innerHTML = screenCreate(); nav.style.display = "none"; scroll.scrollTop = 0; return; }
    if (!u || state.screen === "welcome") { scroll.innerHTML = screenWelcome(); nav.style.display = "none"; scroll.scrollTop = 0; return; }

    var sub = {
      tracker: function () { return screenTracker(u); }, water: screenWater, steps: screenSteps,
      supplements: function () { return soon("Dietary Supplements", "Essential pregnancy supplements — iron, folic acid, calcium, DHA — with guidance. Coming in the next update."); },
      sanskar: function () { return soon("Garbh Sanskar Audio", "Soothing audio stories, mantras and music for your baby. Coming in the next update."); },
      stories: function () { return soon("Relaxing Short Stories", "Calming short reads for mothers-to-be. Coming in the next update."); },
      doctors: function () { return soon("Find Doctors", "Consult experienced obstetricians and gynaecologists for pregnancy care. Coming in the next update."); },
      shop: function () { return soon("Maternity Products", "Shop essentials for mother and baby. Coming in the next update."); },
      "vital-form": function () { return soon("Add vital reading", "Log BP, weight, blood sugar and more. Coming in the next update."); },
      upload: function () { return soon("Upload document", "Attach scans, lab reports and prescriptions to your record. Coming in the next update."); },
      favfoods: function () { return soon("Favorite Foods", "Save foods you love for quick diet planning. Coming in the next update."); },
      "add-child": function () { return soon("Add your child", "Create a child profile to unlock vaccinations, growth and memories. Coming in the next update."); }
    };
    if (state.screen && sub[state.screen]) { scroll.innerHTML = sub[state.screen](); nav.style.display = "none"; scroll.scrollTop = 0; return; }

    // tab screens (with bottom nav)
    var body = state.tab === "Home" ? screenHome(u) :
      state.tab === "PHR" ? screenPHR(u) :
        state.tab === "Diet" ? screenDiet() :
          state.tab === "Exercise" ? screenExercise() : screenChild();
    scroll.innerHTML = body; scroll.scrollTop = 0;
    nav.style.display = "flex";
    nav.innerHTML = NAVDEF.map(function (n) {
      return '<button data-mjtab="' + n.k + '" class="' + (state.tab === n.k ? "on" : "") + '"><span class="ni">' + n.i + '</span>' + n.l + '</button>';
    }).join("");
  }

  /* ---------- events ---------- */
  function onClick(e) {
    var tabBtn = e.target.closest("[data-mjtab]");
    if (tabBtn) { setTab(tabBtn.getAttribute("data-mjtab")); return; }
    var el = e.target.closest("[data-mj]");
    if (!el) return;
    var a = el.getAttribute("data-mj");
    if (a === "close") { close(); return; }
    if (a === "back") { if (state.screen) { state.screen = null; render(); } else { close(); } return; }
    if (a === "start") { go("create"); return; }
    if (a === "save") { saveProfile(); return; }
    if (a === "water-plus") { setWater(getWater() + 1); render(); return; }
    if (a === "water-minus") { setWater(Math.max(0, getWater() - 1)); render(); return; }
    if (a === "steps-plus") { setSteps(getSteps() + 500); render(); return; }
    if (a === "steps-minus") { setSteps(Math.max(0, getSteps() - 500)); render(); return; }
    go(a);
  }

  function saveProfile() {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; };
    var name = val("mj-name");
    if (!name) { var n = document.getElementById("mj-name"); if (n) { n.focus(); n.style.borderColor = "#E0533D"; } return; }
    if (!val("mj-lmp") && !val("mj-edd") && !val("mj-week")) {
      alert("Please enter your LMP date, due date, or current pregnancy week.");
      return;
    }
    setUser({ name: name, age: val("mj-age"), height: val("mj-height"), cw: val("mj-cw"), pw: val("mj-pw"), lmp: val("mj-lmp"), edd: val("mj-edd"), week: val("mj-week") });
    state.tab = "Home"; state.screen = null; render();
  }

  /* ---------- hook into the portal's Matrujyoti service ---------- */
  window.openMatrujyoti = open;

  // 1) Intercept a direct click on the Matrujyoti service tile (capture phase).
  document.addEventListener("click", function (e) {
    var tile = e.target.closest('[data-a="svc-pick"][data-s="matru"]');
    if (tile) { e.preventDefault(); e.stopPropagation(); open(); }
  }, true);

  // 2) Fallback: inject a prominent "Open the Matrujyoti app" button into the
  //    matru service dashboard whenever it renders (robust against re-renders).
  function injectLaunch() {
    var heads = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].textContent.trim() === "Matrujyoti: Mother & Child Tracking") {
        var host = heads[i].parentElement;
        if (host && !host.querySelector(".mj-launch")) {
          var b = document.createElement("button");
          b.className = "mj-launch";
          b.textContent = "🤰  Open the Matrujyoti app  →";
          b.style.cssText = "display:block;width:100%;max-width:340px;margin:16px 0 4px;padding:15px 20px;background:#FF69B4;color:#fff;border:none;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(255,105,180,.3)";
          b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); });
          var desc = heads[i].nextElementSibling;
          (desc || heads[i]).insertAdjacentElement("afterend", b);
        }
      }
    }
  }
  var scheduled = false;
  var mo = new MutationObserver(function () {
    if (scheduled) return; scheduled = true;
    requestAnimationFrame(function () { scheduled = false; injectLaunch(); });
  });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  injectLaunch();

  // make the Matrujyoti tile pink
  var pinkCss = document.createElement("style");
  pinkCss.textContent = '.ss-tile[data-s="matru"] .ic{background:#FDE7F1!important}.ss-tile[data-s="matru"] .ic svg{stroke:#C2185B!important}';
  document.head.appendChild(pinkCss);
})();
