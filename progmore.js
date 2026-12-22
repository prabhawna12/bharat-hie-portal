/* ============================================================================
   More government programmes on the progtpl.js template (load BEFORE progtpl.js).
   Each entry is a function(H) returning a programme config; H gives date and
   demo helpers. Facts are from national programme guidelines; where a rule
   differs by state or doctor, the text says so.
     nvbdcp  Malaria & dengue           npcbvi  Eye care / cataract
     nrcp    Rabies (animal bites)      snake   Snakebite
     ntcp    Tobacco cessation          nlep    Leprosy
     nipi    Anaemia (Anemia Mukt Bharat Abhiyaan)
     nphce   Elderly care
   ========================================================================== */
(function () {
  "use strict";
  var M = window.BH_PROGS_MORE = window.BH_PROGS_MORE || {};
  function gseed(H, n, sts, a, b, extra) { var out = []; for (var i = 0; i < n; i++) { var F = Math.random() < .5, st = H.pick(sts); var p = { id: H.uid("p"), name: (F ? H.pick(H.NF) : H.pick(H.NM)) + " " + H.pick(H.SUR), sex: F ? "F" : "M", age: H.rnd(a, b), village: H.pick(H.VILLAGES), status: st, next: /completed|Normal|Cured|Recovered|Operated|Healthy|Not leprosy|Negative|6\+|given|Adequate|No fluorosis|cured|suppressed/.test(st) ? "" : H.addDays(H.rnd(-12, 10)), ev: [], demo: 1 }; if (extra) extra(p, st); out.push(p); } return out; }

  /* ------------------------------- Malaria & dengue ------------------------------- */
  M.nvbdcp = function (H) { return {
    title: "Malaria & dengue (NVBDCP)", sub: "Free fever test and treatment, bed nets and mosquito control", color: "#166534", hero: "linear-gradient(135deg,#14532D,#16A34A)", who: "Anyone with fever, and every household in mosquito-prone villages",
    facts: [["Free fever test", "ASHAs and Arogya Mandirs test fever for malaria with a rapid kit; results in 15 minutes"], ["Free treatment", "Full malaria treatment is free — finish every tablet, including the 14-day course for P. vivax when the doctor gives it"], ["Dengue", "There is no special medicine: rest, plenty of fluids, paracetamol only (no aspirin or ibuprofen); watch for danger signs"], ["Stop mosquitoes", "Empty coolers, pots, tyres and tanks once a week; sleep under a bed net"]],
    check: { intro: "Answer 3 questions about your home, then tick any symptoms.",
      q: [["area", "Malaria or dengue cases in your village recently?", [["No / don't know", 0], ["Yes", 1]]], ["net", "Does everyone sleep under a bed net?", [["Yes", 0], ["No", 1]]], ["water", "Stagnant water near the house (coolers, pots, tyres, drains)?", [["No", 0], ["Yes", 1]]]],
      signs: ["Fever now", "Fever with chills and shivering", "Severe headache or body ache", "Pain behind the eyes", "Skin rash", "Bleeding gums or nose, or black stools", "Severe stomach pain or repeated vomiting", "Very drowsy or confused"],
      result: function (sc, sg) {
        if (sg.some(function (s) { return /Bleeding|stomach|drowsy/.test(s); })) return [["red", "Danger signs — go to hospital now", "These can mean severe dengue or severe malaria. Call 108 or go to the nearest hospital without delay."]];
        if (sg.some(function (s) { return /Fever/.test(s); })) return [["amber", "Get a free malaria test today", "Ask your ASHA or go to the Arogya Mandir for a rapid test. Until dengue is ruled out, take only paracetamol for fever — no aspirin or ibuprofen — and drink plenty of fluids."]];
        return [[sc >= 2 ? "amber" : "green", sc >= 2 ? "Your home is at higher risk of mosquito bites" : "Low risk now", "Empty and scrub water containers every week, use bed nets, and get any fever tested the same day."]];
      },
      tips: ["One 'dry day' a week: empty and scrub coolers, pots and tanks", "Sleep under a bed net every night", "Full sleeves in the evening", "Fever = test the same day"] },
    statuses: ["Fever — test due", "Malaria — on treatment", "Dengue — watching", "Test negative", "Cured / recovered", "Referred — severe"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["temp", "Temperature (°F)", "num"], ["test", "Rapid test result", ["Not done", "Negative", "Malaria — P. vivax", "Malaria — P. falciparum", "Dengue NS1 positive"]], ["warn", "Danger signs (bleeding, vomiting, drowsy, severe pain)", ["None", "Present"]], ["sites", "Breeding sites found at home", "num"]],
    assess: function (p, v) { var f = [], st = p.status, nx = H.addDays(3), ref = "";
      if (v.warn === "Present") { st = "Referred — severe"; f.push("Danger signs — send to hospital now (108)"); ref = "CHC / district hospital"; nx = H.addDays(1); }
      else if (/vivax/.test(v.test)) { st = "Malaria — on treatment"; f.push("P. vivax — 3-day treatment plus 14-day primaquine as the doctor prescribes; check G6PD where advised"); }
      else if (/falciparum/.test(v.test)) { st = "Malaria — on treatment"; f.push("P. falciparum — start ACT today; watch for danger signs"); }
      else if (/Dengue/.test(v.test)) { st = "Dengue — watching"; f.push("Fluids, paracetamol only, platelet check; review daily"); nx = H.addDays(1); }
      else if (v.test === "Negative") { st = "Test negative"; nx = ""; if (+v.temp >= 100) f.push("Fever without malaria — see the MO if it lasts 3+ days"); }
      if (+v.sites > 0) f.push(v.sites + " breeding site(s) — empty / treat today");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Fever — test due", [["Tested: negative", "Test negative", 0, ""], ["Malaria positive — treat", "Malaria — on treatment", 3, ""]]], ["Malaria — on treatment", [["Treatment completed", "Cured / recovered", 0, ""]]], ["Dengue — watching", [["Recovered", "Cured / recovered", 0, ""], ["Warning signs — refer", "Referred — severe", 1, ""]]], ["Referred — severe", [["Discharged, recovered", "Cured / recovered", 0, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[L.length, "Fever cases registered"], [H.pct(L.length - s("Fever — test due"), L.length), "Tested"], [s("Malaria — on treatment"), "Malaria on treatment"], [s("Dengue — watching"), "Dengue watching", "warn"], [s("Referred — severe"), "Referred severe", "bad"], [s("Fever — test due"), "Tests pending", "warn"]]; },
    cascade: [["Fever cases", function () { return true; }], ["Tested", function (p) { return p.status !== "Fever — test due"; }], ["Positive (malaria / dengue)", function (p) { return /Malaria|Dengue|Referred|Cured/.test(p.status); }], ["Recovered", function (p) { return /Cured/.test(p.status); }]],
    seed: function () { return gseed(H, 24, ["Fever — test due", "Fever — test due", "Test negative", "Test negative", "Malaria — on treatment", "Dengue — watching", "Cured / recovered", "Referred — severe"], 2, 70); },
    links: [["NCVBDC (national)", "https://ncvbdc.mohfw.gov.in/"]] }; };

  /* ---------------------------------- Eye care ---------------------------------- */
  M.npcbvi = function (H) { return {
    title: "Eye care & blindness (NPCBVI)", sub: "Free eye checks, free cataract surgery and spectacles", color: "#0369A1", hero: "linear-gradient(135deg,#075985,#0EA5E9)", who: "Everyone, especially people over 50, school children and people with diabetes",
    facts: [["Free cataract surgery", "At district hospitals, medical colleges and approved camps, with free stay and medicines"], ["Free spectacles", "For school children with weak eyesight and near-vision glasses for older people, through school and community screening"], ["Diabetes", "People with diabetes need a yearly eye check — damage starts without symptoms"], ["Eye donation", "Pledge your eyes; a donated cornea can restore someone's sight"]],
    check: { intro: "Quick eye-health check.",
      q: [["age", "Age", [["Below 40", 0], ["40–49", 1], ["50 or more", 2]]], ["dm", "Do you have diabetes?", [["No", 0], ["Yes", 1]]], ["glass", "Do you already wear glasses?", [["No", 0], ["Yes, but they no longer help", 1], ["Yes, they work well", 0]]]],
      signs: ["Blurred or dim vision for distance", "Difficulty reading or seeing near work", "White or grey spot in the black of the eye", "Painful red eye", "Seeing coloured rings (halos) around lights", "Sudden loss of vision", "Child holds books very close or squints"],
      result: function (sc, sg) { var r = [];
        if (sg.some(function (s) { return /Painful|halos|Sudden/.test(s); })) r.push(["red", "See an eye doctor within 24 hours", "Pain, halos or sudden loss of vision can mean glaucoma or another emergency. Go to the district hospital eye department."]);
        if (sg.some(function (s) { return /White|Blurred/.test(s); }) && sc >= 2) r.push(["amber", "Possible cataract — free check and surgery", "Get your eyes checked at the Arogya Mandir or the next eye camp. Cataract surgery is free in government hospitals."]);
        if (sg.some(function (s) { return /near|Child/.test(s); })) r.push(["amber", "You may need glasses", "Free eye screening is done in schools and at Arogya Mandirs; spectacles are given free under the programme."]);
        if (!r.length) r.push(["green", "No warning signs", sc >= 2 ? "Get your eyes checked once a year after 50" + (sc >= 3 ? " and every year because of diabetes." : ".") : "Have an eye check if reading or distance vision changes."]);
        return r; },
      tips: ["Eye check every year after 50 and for anyone with diabetes", "Wash hands before touching eyes; no home remedies in the eye", "Use protective glasses for welding, grinding and spraying", "Green leafy vegetables and yellow fruits for vitamin A"] },
    statuses: ["Screening due", "Normal", "Needs glasses", "Cataract — surgery due", "Operated", "Referred — other eye disease"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["vr", "Vision — right eye", ["6/6", "6/9", "6/12", "6/18", "6/36", "6/60", "Worse than 6/60"]], ["vl", "Vision — left eye", ["6/6", "6/9", "6/12", "6/18", "6/36", "6/60", "Worse than 6/60"]], ["near", "Near vision", ["Normal", "Needs reading glasses"]], ["cat", "Cataract (white / grey pupil)", ["No", "Yes"]], ["other", "Other finding", ["None", "Red / painful eye", "Diabetic — retina check due", "Glaucoma suspect"]]],
    assess: function (p, v) { var bad = function (x) { return ["6/18", "6/36", "6/60", "Worse than 6/60"].indexOf(x) >= 0; }, mid = function (x) { return x === "6/12" || bad(x); }, f = [], st = "Normal", nx = H.addDays(365), ref = "";
      if (v.other !== "None") { st = "Referred — other eye disease"; f.push(v.other); ref = "District hospital eye department"; nx = H.addDays(7); }
      else if (v.cat === "Yes" && (bad(v.vr) || bad(v.vl))) { st = "Cataract — surgery due"; f.push("Cataract with poor vision — book free surgery"); ref = "Eye camp / district hospital"; nx = H.addDays(30); }
      else if (mid(v.vr) || mid(v.vl) || v.near === "Needs reading glasses") { st = "Needs glasses"; f.push("Refraction and free spectacles"); nx = H.addDays(30); }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Cataract — surgery due", [["Surgery done", "Operated", 30, "Follow-up in 1 month"]]], ["Needs glasses", [["Spectacles given", "Normal", 365, ""]]], ["Referred — other eye disease", [["Seen by eye specialist", "Normal", 180, ""]]], ["Operated", [["Follow-up done — vision good", "Normal", 365, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[L.length, "People registered"], [H.pct(L.length - s("Screening due"), L.length), "Screened"], [s("Cataract — surgery due"), "Waiting for cataract surgery", "warn"], [s("Operated"), "Operated"], [s("Needs glasses"), "Waiting for glasses", "warn"], [s("Referred — other eye disease"), "Other eye disease referred"]]; },
    cascade: [["Registered", function () { return true; }], ["Screened", function (p) { return p.status !== "Screening due"; }], ["Problem found", function (p) { return /Cataract|glasses|Operated|Referred/.test(p.status); }], ["Treated (operated / glasses)", function (p) { return /Operated/.test(p.status) || ((p.ev || []).some(function (e) { return /Spectacles/.test(e.txt); })); }]],
    seed: function () { return gseed(H, 30, ["Screening due", "Screening due", "Normal", "Normal", "Needs glasses", "Cataract — surgery due", "Cataract — surgery due", "Operated", "Referred — other eye disease"], 45, 82); },
    links: [["NPCBVI (national)", "https://npcbvi.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Rabies ----------------------------------- */
  var ID = [["Day 0", 0], ["Day 3", 3], ["Day 7", 7], ["Day 28", 28]];
  M.nrcp = function (H) { return {
    title: "Rabies & animal bites (NRCP)", sub: "Wash the wound, get free anti-rabies vaccine — rabies is 100% preventable", color: "#9A3412", hero: "linear-gradient(135deg,#7C2D12,#EA580C)", who: "Anyone bitten, scratched or licked on broken skin by a dog, cat, monkey or other animal",
    facts: [["First aid", "Wash the wound at once with soap and running water for 15 minutes; do not apply chilli, oil or mud, and do not bandage tightly"], ["Free vaccine", "Anti-rabies vaccine is free at government anti-rabies clinics. National schedule: intradermal on days 0, 3, 7 and 28, or intramuscular on days 0, 3, 7, 14 and 28"], ["Deep bites (category III)", "Need rabies immunoglobulin into the wound as well as the vaccine — the same day"], ["Never wait", "Once rabies symptoms start it cannot be cured, so complete every dose even if the dog stays healthy"]],
    check: { intro: "Tell us what happened to find out what treatment is needed.",
      q: [["type", "What happened?", [["Touched or fed the animal, or lick on unbroken skin", 0], ["Nibble on bare skin, or small scratch without bleeding", 1], ["Bite or scratch that bled, lick on broken skin / mouth / eyes, or any bat contact", 2]]], ["prev", "Have you had a full course of rabies vaccine before?", [["No / don't know", 0], ["Yes", 0]]]],
      signs: [],
      result: function (sc, sg, a) { var t = a.type, prev = a.prev === 1, wash = "Wash with soap and running water for 15 minutes now.";
        if (t === 0) return [["green", "Category I — no vaccine needed", wash + " If the skin was broken anywhere, see the doctor."]];
        if (prev) return [["amber", "Previously vaccinated — 2 doses needed", wash + " Go to the anti-rabies clinic today for doses on day 0 and day 3; immunoglobulin is not needed."]];
        if (t === 1) return [["amber", "Category II — vaccine needed today", wash + " Start the free anti-rabies vaccine today and complete all doses (days 0, 3, 7, 28 intradermal)."]];
        return [["red", "Category III — vaccine and immunoglobulin today", wash + " Go to the anti-rabies clinic or district hospital today for rabies immunoglobulin into the wound plus the vaccine course."]]; },
      tips: ["Vaccinate pet dogs every year", "Keep children away from stray dogs and teach them not to disturb eating or sleeping dogs", "Report biting dogs to the Gram Panchayat", "Keep the vaccine card and go on every due date"] },
    statuses: ["Bitten — start vaccine", "On vaccine course", "Course completed", "Missed a dose"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["cat", "Exposure category", ["II — minor, no bleeding", "III — bleeding bite / scratch / broken skin"]], ["dose", "Dose given today", ["None", "Day 0", "Day 3", "Day 7", "Day 28"]], ["rig", "Rabies immunoglobulin", ["Not needed", "Given", "Not available — referred"]], ["washed", "Wound washed 15 min", ["Yes", "No"]]],
    assess: function (p, v) { var f = [], st = p.status, nx = p.next, ref = "";
      if (v.washed === "No") f.push("Wash the wound now with soap and water for 15 minutes");
      if (/^III/.test(v.cat) && v.rig !== "Given") { f.push("Category III needs immunoglobulin today"); if (v.rig === "Not available — referred") ref = "District hospital anti-rabies clinic"; }
      if (v.dose !== "None") { if (v.dose === "Day 0") p.day0 = H.T(); p.doses = (p.doses || []).concat(v.dose); var nextD = ID.filter(function (d) { return (p.doses || []).indexOf(d[0]) < 0; })[0]; if (nextD) { st = "On vaccine course"; nx = H.addDays(nextD[1], p.day0 || H.T()); f.push("Next: " + nextD[0] + " on " + H.fmt(nx)); } else { st = "Course completed"; nx = ""; } }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Bitten — start vaccine", [["Day 0 given", "On vaccine course", 3, "Day 0 dose"]]], ["Missed a dose", [["Came back — dose given", "On vaccine course", 4, ""]]], ["On vaccine course", [["Course completed", "Course completed", 0, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[L.length, "Animal-bite cases"], [s("On vaccine course"), "On vaccine course"], [H.pct(s("Course completed"), L.length - s("Bitten — start vaccine")), "Completed all doses"], [s("Missed a dose"), "Missed a dose", "bad"], [s("Bitten — start vaccine"), "Not yet started", "warn"]]; },
    cascade: [["Bites registered", function () { return true; }], ["Vaccine started", function (p) { return p.status !== "Bitten — start vaccine"; }], ["Course completed", function (p) { return p.status === "Course completed"; }]],
    seed: function () { return gseed(H, 20, ["Bitten — start vaccine", "On vaccine course", "On vaccine course", "Course completed", "Course completed", "Missed a dose"], 4, 70); },
    links: [["Rabies-free India (national)", "https://rabiesfreeindia.mohfw.gov.in/"]] }; };

  /* ---------------------------------- Snakebite ---------------------------------- */
  M.snake = function (H) { return {
    title: "Snakebite", sub: "Reach hospital fast — anti-snake venom is free in government hospitals", color: "#365314", hero: "linear-gradient(135deg,#365314,#65A30D)", who: "Farmers, farm workers, children and families who sleep on the floor",
    facts: [["Free treatment", "Anti-snake venom (ASV) and care are free at government hospitals; call 108"], ["Right first aid", "Keep calm and still, keep the bitten limb still and below heart level, remove rings and tight things"], ["Never", "Do not cut, suck, burn, apply ice, tie a tight band or use herbs or a faith healer — they waste the time that saves lives"], ["Krait bites at night", "Kraits bite people sleeping on the floor and the bite may not hurt; sleep on a raised bed under a tucked-in net"]],
    check: { intro: "If someone has just been bitten: call 108, then tick what you see.",
      q: [["when", "When was the bite?", [["Less than 1 hour ago", 0], ["1–6 hours ago", 0], ["More than 6 hours ago", 0]]]],
      signs: ["Drooping eyelids or double vision", "Difficulty swallowing, speaking or breathing", "Bleeding from gums, nose or the bite", "Fast swelling of the limb", "Vomiting or stomach pain", "Very little or dark urine", "Bitten while sleeping on the floor at night"],
      result: function (sc, sg) { if (sg.some(function (s) { return /eyelids|swallowing|Bleeding|urine/.test(s); })) return [["red", "Signs of venom poisoning — needs ASV now", "Go to the nearest government hospital with ASV immediately (call 108). Breathing support may be needed for drooping eyelids or difficulty breathing."]]; return [["amber", "Every snakebite needs hospital observation", "Signs can start hours later, especially after a krait bite at night. Go to the hospital now and stay for at least 24 hours of observation; a simple 20-minute blood clotting test guides treatment."]]; },
      tips: ["Wear shoes and carry a torch at night", "Use a stick to check grass and stacked wood", "Sleep on a raised bed under a tucked-in net", "Keep houses and cattle sheds free of rats"] },
    statuses: ["Bitten — reaching hospital", "Under observation", "ASV given", "Recovered", "Referred — ventilator / ICU"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["hrs", "Hours from bite to hospital", "num"], ["wbct", "20-minute whole blood clotting test", ["Not done", "Clotted", "Not clotted"]], ["neuro", "Drooping eyelids / breathing difficulty", ["No", "Yes"]], ["asv", "ASV vials given", "num"], ["outc", "Outcome", ["Still admitted", "Recovered — discharged"]]],
    assess: function (p, v) { var f = [], st = "Under observation", nx = H.addDays(1), ref = "";
      if (+v.hrs > 6) f.push("Reached after " + v.hrs + " hours — work with the village on faster transport");
      if (v.neuro === "Yes") { st = "Referred — ventilator / ICU"; ref = "District hospital ICU"; f.push("Neurotoxic signs — breathing support may be needed"); }
      else if (v.wbct === "Not clotted" || +v.asv > 0) { st = "ASV given"; f.push("Haemotoxic — repeat clotting test as per protocol"); }
      if (v.outc === "Recovered — discharged") { st = "Recovered"; nx = ""; }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Bitten — reaching hospital", [["Reached — observe 24 h", "Under observation", 1, ""]]], ["Under observation", [["No envenomation — discharged", "Recovered", 0, ""], ["Envenomation — ASV given", "ASV given", 1, ""]]], ["ASV given", [["Recovered — discharged", "Recovered", 0, ""], ["Refer to ICU", "Referred — ventilator / ICU", 1, ""]]], ["Referred — ventilator / ICU", [["Recovered", "Recovered", 0, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; var late = L.filter(function (p) { return (p.ev || []).some(function (e) { return /Reached after/.test(e.res); }); }).length; return [[L.length, "Snakebite cases"], [s("ASV given") + s("Referred — ventilator / ICU"), "Needed ASV / ICU"], [s("Recovered"), "Recovered"], [late, "Reached after 6 hours", late ? "bad" : ""]]; },
    cascade: [["Bites", function () { return true; }], ["Reached hospital", function (p) { return p.status !== "Bitten — reaching hospital"; }], ["Recovered", function (p) { return p.status === "Recovered"; }]],
    seed: function () { return gseed(H, 12, ["Under observation", "ASV given", "Recovered", "Recovered", "Recovered", "Referred — ventilator / ICU"], 8, 65); },
    links: [["National Centre for Disease Control", "https://ncdc.mohfw.gov.in/"]] }; };

  /* ----------------------------------- Tobacco ----------------------------------- */
  M.ntcp = function (H) { return {
    title: "Quit tobacco (NTCP)", sub: "Free counselling: quitline 1800-112-356, cessation centres and support", color: "#57534E", hero: "linear-gradient(135deg,#44403C,#78716C)", who: "Anyone who smokes or chews tobacco, and their families",
    facts: [["National quitline", "Call 1800-112-356 (toll free) for counselling in many languages, or give a missed call to 011-22901701 for SMS support"], ["Tobacco Cessation Centres", "At district hospitals and medical colleges: counselling and medicines where needed"], ["At the Arogya Mandir", "The CHO screens the mouth for early cancer and supports quitting"], ["Law", "Smoking in public places is banned; sale to minors and near schools is not allowed"]],
    check: { intro: "How dependent are you on tobacco? (heaviness index)",
      q: [["first", "How soon after waking do you use tobacco?", [["After 60 minutes", 0], ["31–60 minutes", 1], ["6–30 minutes", 2], ["Within 5 minutes", 3]]], ["daily", "How many times a day?", [["10 or less", 0], ["11–20", 1], ["21–30", 2], ["More than 30", 3]]], ["ready", "Do you want to quit in the next month?", [["Yes", 0], ["Not sure", 0], ["No", 0]]]],
      signs: ["White or red patch in the mouth", "Mouth ulcer not healing in 2 weeks", "Difficulty opening the mouth", "Cough for 2 weeks or more", "Breathlessness on walking"],
      result: function (sc, sg, a) { var r = [];
        if (sg.length) r.push(["red", "Get your mouth / lungs checked this week", "Free oral cancer screening and TB check at the Arogya Mandir. Early changes are curable."]);
        var lvl = sc >= 5 ? ["red", "High dependence"] : sc >= 2 ? ["amber", "Moderate dependence"] : ["green", "Low dependence"];
        r.push([lvl[0], lvl[1] + " (score " + sc + " of 6)", (a.ready === 0 ? "Great that you want to quit. " : "") + "Call the free quitline 1800-112-356 or visit a Tobacco Cessation Centre; " + (sc >= 5 ? "medicines can help with strong cravings." : "counselling doubles your chance of quitting.")]);
        return r; },
      tips: ["Pick a quit date in the next 2 weeks and tell your family", "Remove tobacco, lighters and spittoons from home", "Cravings pass in 5–10 minutes: drink water, chew saunf, walk", "Avoid places and friends linked with tobacco for the first weeks"] },
    statuses: ["Wants to quit", "Quit date set", "Quit — first month", "Quit 1–6 months", "Quit 6+ months", "Relapsed"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["used", "Used tobacco in the last 7 days?", ["No", "Yes"]], ["free", "Days without tobacco", "num"], ["crave", "Cravings", ["Low", "Medium", "High"]], ["mouth", "Mouth check", ["Normal", "Suspicious patch / ulcer"]]],
    assess: function (p, v) { var f = [], st, d = +v.free || 0, nx = H.addDays(7), ref = "";
      if (v.used === "Yes") { st = d ? "Relapsed" : "Quit date set"; f.push("Counsel again; set a new quit date; quitline 1800-112-356"); }
      else st = d >= 180 ? "Quit 6+ months" : d >= 30 ? "Quit 1–6 months" : "Quit — first month";
      if (st === "Quit 1–6 months") nx = H.addDays(30); if (st === "Quit 6+ months") nx = "";
      if (v.crave === "High") f.push("Strong cravings — refer to Tobacco Cessation Centre for medicines");
      if (/Suspicious/.test(v.mouth)) { ref = "CHC / district hospital (oral cancer check)"; f.push("Mouth lesion"); }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Wants to quit", [["Counselled — quit date set", "Quit date set", 7, ""]]], ["Relapsed", [["Re-counselled", "Quit date set", 7, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[L.length, "Tobacco users enrolled"], [s("Quit — first month") + s("Quit 1–6 months") + s("Quit 6+ months"), "Not using now"], [H.pct(s("Quit 6+ months"), L.length), "Quit for 6+ months"], [s("Relapsed"), "Relapsed", "warn"]]; },
    cascade: [["Enrolled", function () { return true; }], ["Quit date set or quit", function (p) { return p.status !== "Wants to quit"; }], ["Quit now", function (p) { return /^Quit —|Quit 1|Quit 6/.test(p.status); }], ["Quit 6+ months", function (p) { return p.status === "Quit 6+ months"; }]],
    seed: function () { return gseed(H, 22, ["Wants to quit", "Quit date set", "Quit — first month", "Quit 1–6 months", "Quit 6+ months", "Relapsed", "Relapsed"], 18, 70); },
    links: [["National Tobacco Control Programme", "https://ntcp.mohfw.gov.in/"]] }; };

  /* ----------------------------------- Leprosy ----------------------------------- */
  M.nlep = function (H) { return {
    title: "Leprosy (NLEP)", sub: "Fully curable with free medicines — early treatment prevents disability", color: "#7E22CE", hero: "linear-gradient(135deg,#6B21A8,#A855F7)", who: "Anyone with a skin patch that has lost feeling, and family members of patients",
    facts: [["Curable", "Free multi-drug therapy (MDT) cures leprosy; the doctor decides the duration"], ["Early signs", "A pale or reddish skin patch with no feeling — no itch, no pain"], ["No isolation", "Patients live and work normally with their families; treatment stops the spread"], ["Disability care", "Free self-care training, protective footwear and reconstructive surgery where needed"]],
    check: { intro: "Check for early signs of leprosy.",
      q: [["contact", "Does anyone at home have or had leprosy?", [["No", 0], ["Yes", 1]]]],
      signs: ["Pale or reddish skin patch with no feeling", "Numbness or tingling in hands or feet", "Painless wounds or burns on hands or feet", "Weakness of hands or feet, or foot drop", "Thick, shiny skin or lumps on the face or ears", "Eyes do not close fully"],
      result: function (sc, sg) { if (sg.some(function (s) { return /Weakness|Eyes/.test(s); })) return [["red", "Go for a check this week", "Weakness or eye problems mean nerves are affected. Free treatment started now can stop disability getting worse."]]; if (sg.length) return [["amber", "Could be leprosy — free check", "Show the patch to the CHO or MO at the Arogya Mandir. If it is leprosy, free medicines cure it."]]; return [["green", "No signs now", sc ? "Family members of patients should be checked once a year." : "Check your skin for any patch that has lost feeling."]]; },
      tips: ["Leprosy is not hereditary and not caused by sin — it is a curable infection", "Check hands and feet every day for wounds if there is numbness", "Soak, oil and protect dry hands and feet", "Wear the special footwear given at the clinic"] },
    statuses: ["Suspect — to examine", "On MDT treatment", "Treatment completed", "Disability care", "Not leprosy"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["patches", "Number of patches", "num"], ["loss", "Loss of feeling in patch", ["No", "Yes"]], ["nerve", "Thickened / tender nerve", ["No", "Yes"]], ["dis", "Disability grade", ["0 — none", "1 — loss of feeling in hands / feet", "2 — visible deformity / eye damage"]], ["mdt", "MDT this month", ["Not started", "Taken", "Missed"]]],
    assess: function (p, v) { var f = [], st = p.status, nx = H.addDays(28), ref = "";
      if (p.status === "Suspect — to examine" && (v.loss === "Yes" || v.nerve === "Yes")) { f.push("Cardinal sign present — MO to confirm and start MDT"); ref = "Medical Officer, PHC"; nx = H.addDays(3); }
      if (v.mdt === "Taken") st = "On MDT treatment"; if (v.mdt === "Missed") f.push("Missed this month's MDT — visit and counsel");
      if (/^2|^1/.test(v.dis)) { f.push("Disability grade " + v.dis.charAt(0) + " — self-care, footwear, refer for assessment"); if (/^2/.test(v.dis)) st = "Disability care"; }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Suspect — to examine", [["Confirmed — start MDT", "On MDT treatment", 28, "MDT started"], ["Not leprosy", "Not leprosy", 0, ""]]], ["On MDT treatment", [["Monthly dose given", "On MDT treatment", 28, ""], ["Treatment completed", "Treatment completed", 0, ""]]], ["Disability care", [["Footwear / care given", "Disability care", 90, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[s("Suspect — to examine"), "Suspects to examine", "warn"], [s("On MDT treatment"), "On treatment"], [s("Treatment completed"), "Completed"], [s("Disability care"), "Grade 2 disability", "bad"], [L.length, "In register"]]; },
    cascade: [["Suspects found", function () { return true; }], ["Examined", function (p) { return p.status !== "Suspect — to examine"; }], ["Confirmed — treated", function (p) { return /MDT|completed|Disability/.test(p.status); }], ["Completed", function (p) { return p.status === "Treatment completed"; }]],
    seed: function () { return gseed(H, 14, ["Suspect — to examine", "Suspect — to examine", "On MDT treatment", "On MDT treatment", "Treatment completed", "Disability care", "Not leprosy"], 10, 70); },
    links: [["NLEP (national)", "https://nlep.mohfw.gov.in/"]] }; };

  /* ----------------------------------- Anaemia ----------------------------------- */
  // Hb cut-offs (g/dL): [mild-from, moderate-from, severe-below] per group.
  var HB = { c659: ["Child 6–59 months", 11, 10, 7], c511: ["Child 5–11 years", 11.5, 11, 8], ado: ["Adolescent 12–19 years / woman (not pregnant)", 12, 11, 8], preg: ["Pregnant woman", 11, 10, 7], man: ["Man (15+)", 13, 11, 8] };
  function hbGrade(g, hb) { var c = HB[g]; if (!c || !hb) return ""; hb = +hb; if (hb >= c[1]) return "Normal"; if (hb < c[3]) return "Severe anaemia — referred"; if (hb >= c[2]) return "Mild anaemia"; return "Moderate anaemia"; }
  M.nipi = function (H) { return {
    title: "Anaemia (Anemia Mukt Bharat)", sub: "Test, treat, talk and track — free Hb test, iron tablets and deworming", color: "#BE123C", hero: "linear-gradient(135deg,#9F1239,#F43F5E)", who: "Children, adolescents, women and pregnant women — and men with symptoms",
    facts: [["Free Hb test", "Digital haemoglobin test at the Arogya Mandir, school and Anganwadi"], ["Free iron (IFA)", "Weekly pink tablet (5–10 years), weekly blue tablet (10–19 years), syrup for small children, daily tablets in pregnancy — and treatment doses for anaemia"], ["Deworming", "Albendazole on National Deworming Day (10 February and 10 August)"], ["2026 Abhiyaan", "Anemia Mukt Bharat Abhiyaan follows Test, Treat, Talk and Track, with follow-up until Hb is normal"]],
    check: { intro: "Choose who is being checked and the Hb result (if known).",
      q: [["grp", "Who?", Object.keys(HB).map(function (k) { return [HB[k][0], 0]; })], ["hb", "Haemoglobin (g/dL)", [["Not tested", 0], ["13 or more", 0], ["12–12.9", 0], ["11–11.9", 0], ["10–10.9", 0], ["8–9.9", 0], ["7–7.9", 0], ["Below 7", 0]]]],
      signs: ["Tired or breathless doing usual work", "Pale palms, eyelids or nails", "Dizziness or headache", "Fast heartbeat", "Craving to eat mud, chalk or ice"],
      result: function (sc, sg, a) { var g = Object.keys(HB)[a.grp], mid = [null, 13.5, 12.5, 11.5, 10.5, 9, 7.5, 6.5][a.hb], gr = mid ? hbGrade(g, mid) : "";
        if (/Severe/.test(gr)) return [["red", "Severe anaemia — see the doctor today", "Go to the PHC / district hospital today. Severe anaemia can need injection iron or a blood transfusion, especially in pregnancy."]];
        if (/Moderate|Mild/.test(gr)) return [["amber", gr + " for " + HB[g][0].toLowerCase(), "Free treatment-dose iron from the Arogya Mandir, deworming, and an Hb test again after the course. Eat green leafy vegetables, pulses, jaggery and lemon with meals; avoid tea with food."]];
        if (!mid) return [[sg.length ? "amber" : "green", sg.length ? "Get a free Hb test" : "Get tested once", "A digital Hb test at the Arogya Mandir or by the ANM takes a minute and is free."]];
        return [["green", "Hb is normal", "Keep taking the preventive iron tablet for your age group and deworm twice a year."]]; },
      tips: ["Iron-rich food: green leafy vegetables, pulses, millets, jaggery, eggs, meat", "Lemon, amla or guava with meals helps iron absorption", "No tea or coffee within an hour of meals", "Wear footwear and wash hands — worms cause anaemia"] },
    statuses: ["Not tested", "Normal", "Mild anaemia", "Moderate anaemia", "Severe anaemia — referred", "Improved"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["grp", "Group", Object.keys(HB).map(function (k) { return HB[k][0]; })], ["hb", "Haemoglobin (g/dL)", "num"], ["ifa", "Iron tablets taken last month", ["Regularly", "Sometimes", "Not at all"]], ["dw", "Dewormed in last 6 months", ["Yes", "No"]]],
    assess: function (p, v) { var g = Object.keys(HB).filter(function (k) { return HB[k][0] === v.grp; })[0], gr = hbGrade(g, v.hb), f = [], nx = H.addDays(30), ref = "";
      if (!v.hb) return { status: p.status, next: p.next, flags: ["Enter Hb"], refer: "" };
      if (/Severe/.test(gr)) { ref = "PHC Medical Officer / district hospital"; f.push("Severe — refer today"); nx = H.addDays(3); }
      else if (gr === "Normal" && /anaemia/.test(p.status)) gr = "Improved";
      if (gr === "Normal" || gr === "Improved") nx = H.addDays(180);
      if (v.ifa !== "Regularly") f.push("Counsel on taking iron regularly; ask about side effects");
      if (v.dw === "No") f.push("Give albendazole / next deworming day");
      return { status: gr, next: nx, flags: f, refer: ref }; },
    fac: [["Severe anaemia — referred", [["Treated (injection iron / transfusion)", "Moderate anaemia", 30, ""]]], ["Moderate anaemia", [["Treatment dose started", "Moderate anaemia", 30, "Treatment-dose IFA"]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }, t = L.length - s("Not tested"), an = s("Mild anaemia") + s("Moderate anaemia") + s("Severe anaemia — referred"); return [[L.length, "People registered"], [H.pct(t, L.length), "Hb tested"], [H.pct(an, t), "Anaemic (of tested)"], [s("Severe anaemia — referred"), "Severe — referred", "bad"], [s("Improved"), "Improved after treatment"]]; },
    cascade: [["Registered", function () { return true; }], ["Hb tested", function (p) { return p.status !== "Not tested"; }], ["Anaemic", function (p) { return /anaemia|Improved/.test(p.status); }], ["Improved", function (p) { return p.status === "Improved"; }]],
    seed: function () { return gseed(H, 30, ["Not tested", "Not tested", "Normal", "Normal", "Mild anaemia", "Mild anaemia", "Moderate anaemia", "Moderate anaemia", "Severe anaemia — referred", "Improved"], 1, 49); },
    links: [["Anemia Mukt Bharat", "https://anemiamuktbharat.info/"]] }; };

  /* ------------------------------------ Elderly ----------------------------------- */
  M.nphce = function (H) { return {
    title: "Elderly care (NPHCE)", sub: "Free check-ups, home visits and support for people aged 60+", color: "#92400E", hero: "linear-gradient(135deg,#78350F,#D97706)", who: "Everyone aged 60 and above, and their caregivers",
    facts: [["Free care", "Geriatric clinics at district hospitals; elderly care at Arogya Mandirs and CHCs"], ["Home visits", "ASHAs and ANMs visit home-bound and bed-ridden elders"], ["Helplines", "Elderline 14567 for senior citizens; Tele-MANAS 14416 for loneliness, low mood or memory worries"], ["Devices", "Hearing aids, walkers, spectacles and other aids through government schemes for eligible elders"]],
    check: { intro: "A short check of health and daily life after 60.",
      q: [["age", "Age", [["60–69", 0], ["70–79", 1], ["80 or more", 2]]], ["alone", "Living alone?", [["No", 0], ["Yes", 1]]], ["falls", "Falls in the last year", [["None", 0], ["One", 1], ["Two or more", 2]]], ["meds", "Taking 4 or more medicines every day?", [["No", 0], ["Yes", 1]]]],
      signs: ["Often forgets recent events or gets lost", "Difficulty walking or needs support", "Poor hearing", "Poor eyesight", "Not eating well or losing weight", "Feeling sad, lonely or worried most days", "Leaking urine", "Bed-ridden"],
      result: function (sc, sg) { var r = [];
        if (sg.indexOf("Bed-ridden") >= 0) r.push(["red", "Ask for home-based care", "Your ASHA / ANM can visit at home; palliative care and pressure-sore care are available through the Arogya Mandir."]);
        if (sc >= 3 || sg.length >= 3) r.push(["amber", "Ask for a full elderly check", "A free geriatric check at the Arogya Mandir or district hospital looks at memory, falls, eyes, ears, medicines and nutrition."]);
        if (sg.some(function (s) { return /sad/.test(s); })) r.push(["amber", "Talk to someone", "Call Tele-MANAS 14416 (free) or Elderline 14567."]);
        if (!r.length) r.push(["green", "Doing well", "Keep active, keep in touch with people, and have a yearly check of BP, sugar, eyes and hearing."]);
        return r; },
      tips: ["Walk and stretch every day; do balance exercises", "Good lighting and no loose rugs to prevent falls", "Keep a list of all medicines and show it to every doctor", "Stay in touch with family, friends and community groups"] },
    statuses: ["Assessment due", "Healthy & active", "Needs some support", "Home-bound — home visits", "Referred to geriatric clinic"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["adl", "Daily activities (bathing, dressing, eating)", ["Independent", "Needs some help", "Fully dependent"]], ["falls", "Falls in last year", ["None", "One", "Two or more"]], ["mem", "Memory", ["Normal", "Forgetful", "Confused / disoriented"]], ["sense", "Vision / hearing", ["No problem", "Vision problem", "Hearing problem", "Both"]], ["sys", "BP upper", "num"]],
    assess: function (p, v) { var f = [], st = "Healthy & active", nx = H.addDays(365), ref = "";
      if (v.adl === "Fully dependent") { st = "Home-bound — home visits"; nx = H.addDays(30); f.push("Monthly home visit; check pressure sores and caregiver"); }
      else if (v.mem !== "Normal" || v.falls === "Two or more" || v.sense !== "No problem") { st = "Referred to geriatric clinic"; ref = "Geriatric clinic, district hospital"; nx = H.addDays(30); }
      else if (v.adl === "Needs some help" || v.falls === "One") { st = "Needs some support"; nx = H.addDays(90); }
      if (v.mem === "Confused / disoriented") f.push("Memory check; family counselling");
      if (v.falls !== "None") f.push("Fall-prevention advice: lighting, rails, footwear");
      if (/Vision|Both/.test(v.sense)) f.push("Eye check (cataract)"); if (/Hearing|Both/.test(v.sense)) f.push("Hearing check / aid");
      if (+v.sys >= 140) f.push("BP " + v.sys + " — NCD follow-up");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Referred to geriatric clinic", [["Assessed at clinic", "Needs some support", 90, ""]]], ["Home-bound — home visits", [["Home visit done", "Home-bound — home visits", 30, ""]]]],
    kpi: function (L) { var s = function (x) { return L.filter(function (p) { return p.status === x; }).length; }; return [[L.length, "Elders registered"], [H.pct(L.length - s("Assessment due"), L.length), "Assessed"], [s("Home-bound — home visits"), "Home-bound"], [s("Referred to geriatric clinic"), "Referred", "warn"], [s("Healthy & active"), "Healthy & active"]]; },
    cascade: [["Registered (60+)", function () { return true; }], ["Assessed", function (p) { return p.status !== "Assessment due"; }], ["Need support / care", function (p) { return /support|Home|Referred/.test(p.status); }]],
    seed: function () { return gseed(H, 26, ["Assessment due", "Assessment due", "Healthy & active", "Healthy & active", "Needs some support", "Home-bound — home visits", "Referred to geriatric clinic"], 60, 92); },
    links: [["NPHCE (national)", "https://mohfw.gov.in/"]] }; };

  function S_(L) { return function (x) { return L.filter(function (p) { return p.status === x; }).length; }; }

  /* ------------------------------------ Pulse Polio ------------------------------------ */
  M.polio = function (H) { return {
    title: "Pulse Polio", sub: "Two drops every round for every child under 5 — at the booth or at home", color: "#B45309", hero: "linear-gradient(135deg,#92400E,#F59E0B)", who: "Every child from birth to 5 years, on every round — even if already vaccinated",
    facts: [["Every round, every child", "Polio drops (OPV) are given to all children 0–5 years on Polio Sunday at booths, then house to house for those missed"], ["Even if vaccinated", "Extra doses are safe and keep India polio-free; routine OPV/IPV doses are still needed"], ["Sick child", "A child with fever or diarrhoea can still get the drops"], ["Travel", "Transit teams give drops at bus stands, stations and markets"]],
    check: { intro: "Check your child for this round.",
      q: [["age", "Child's age", [["Below 5 years", 0], ["5 years or older", 0]]], ["got", "Drops in this round?", [["Not yet", 0], ["Yes — finger marked", 0]]]],
      signs: [],
      result: function (sc, sg, a) { if (a.age === 1) return [["green", "Not needed in Pulse Polio", "Pulse Polio drops are for children below 5 years."]]; if (a.got === 1) return [["green", "Done for this round", "Keep the routine vaccine card up to date as well."]]; return [["amber", "Your child needs drops this round", "Go to the nearest polio booth on Sunday, or the team will visit your house in the following days. The drops are free."]]; },
      tips: ["Bring every child under 5, including newborns", "Ask for the finger mark after the drops", "Tell the team about any child at relatives' homes or newly arrived", "Keep routine vaccines (OPV, IPV) on schedule too"] },
    statuses: ["Due this round", "Drops given — booth", "Drops given — house visit", "Missed — house locked", "Refused — revisit"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age (years)", "num"]],
    visit: [["where", "Drops given", ["Not given", "At booth", "At house", "Transit point"]], ["why", "If not given", ["—", "House locked", "Child away", "Parent refused", "Child sick (parent worried)"]]],
    assess: function (p, v) { if (v.where === "At booth") return { status: "Drops given — booth", next: "", flags: [], refer: "" }; if (v.where !== "Not given") return { status: "Drops given — house visit", next: "", flags: [], refer: "" }; var r = v.why === "Parent refused" || /sick/.test(v.why); return { status: r ? "Refused — revisit" : "Missed — house locked", next: H.addDays(1), flags: [r ? "Refusal — revisit with ANM / influencer; sick children can safely get drops" : "Mark house 'X' and revisit tomorrow"], refer: "" }; },
    fac: [["Missed — house locked", [["Revisited — drops given", "Drops given — house visit", 0, ""]]], ["Refused — revisit", [["Convinced — drops given", "Drops given — house visit", 0, ""]]], ["Due this round", [["Given at booth", "Drops given — booth", 0, ""]]]],
    kpi: function (L) { var s = S_(L), g = s("Drops given — booth") + s("Drops given — house visit"); return [[L.length, "Children under 5"], [H.pct(g, L.length), "Covered this round"], [H.pct(s("Drops given — booth"), L.length), "Covered at booth"], [s("Missed — house locked"), "Missed houses", "warn"], [s("Refused — revisit"), "Refusals", "bad"]]; },
    cascade: [["Children listed", function () { return true; }], ["Reached", function (p) { return /given|Refused/.test(p.status); }], ["Drops given", function (p) { return /given/.test(p.status); }]],
    seed: function () { return gseed(H, 40, ["Due this round", "Drops given — booth", "Drops given — booth", "Drops given — booth", "Drops given — house visit", "Missed — house locked", "Refused — revisit"], 0, 4); },
    links: [["Universal Immunization Programme", "https://nhm.gov.in/"]] }; };

  /* ------------------------------------ Dialysis ------------------------------------ */
  M.pmndp = function (H) { return {
    title: "Dialysis (PMNDP)", sub: "Free dialysis for BPL patients at district hospitals; any centre in India", color: "#0F766E", hero: "linear-gradient(135deg,#115E59,#14B8A6)", who: "People with kidney failure, and people with diabetes or high BP at risk of kidney disease",
    facts: [["Free for BPL", "Pradhan Mantri National Dialysis Programme gives free haemodialysis to BPL patients at district hospitals; others pay the same low rate the government pays"], ["Home option", "Peritoneal dialysis (PD) at home is also covered — fewer trips to the hospital"], ["One Nation One Dialysis", "Registered patients can take free slots at any programme centre in the country"], ["Protect kidneys", "Control BP and sugar, avoid frequent painkillers, and test creatinine and urine yearly if diabetic or hypertensive"]],
    check: { intro: "Kidney risk check.",
      q: [["dm", "Diabetes?", [["No", 0], ["Yes", 2]]], ["bp", "High BP?", [["No", 0], ["Yes", 2]]], ["pk", "Painkillers most days?", [["No", 0], ["Yes", 1]]], ["fam", "Kidney failure in family?", [["No", 0], ["Yes", 1]]]],
      signs: ["Swelling of feet or face", "Passing much less urine", "Frothy urine", "Breathless lying flat", "Constant tiredness and nausea", "Itching all over"],
      result: function (sc, sg) { if (sg.some(function (s) { return /less urine|Breathless/.test(s); })) return [["red", "See a doctor today", "Less urine or breathlessness can mean the kidneys are failing. Go to the district hospital."]]; if (sg.length || sc >= 2) return [["amber", "Get a kidney test", "A free serum creatinine and urine test at the PHC / district hospital shows how well your kidneys work."]]; return [["green", "Low risk now", "Drink enough water, avoid unnecessary painkillers, keep BP and sugar checked."]]; },
      tips: ["Keep BP below 140/90 and sugar controlled", "Avoid regular painkillers and unknown herbal mixtures", "On dialysis: limit salt and fluid as advised", "Never skip a dialysis session"] },
    statuses: ["Kidney test due", "CKD — under care", "On haemodialysis", "On peritoneal dialysis", "Missed session", "Referred — emergency"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["mode", "Dialysis", ["Not on dialysis", "Haemodialysis", "Peritoneal (home)"]], ["sess", "Sessions this week (haemodialysis)", "num"], ["sys", "BP upper (before session)", "num"], ["hb", "Haemoglobin (g/dL)", "num"], ["prob", "Problem", ["None", "Access (fistula / catheter) problem", "Fever / PD fluid cloudy", "Breathless / swelling"]]],
    assess: function (p, v) { var f = [], st = v.mode === "Haemodialysis" ? "On haemodialysis" : v.mode === "Peritoneal (home)" ? "On peritoneal dialysis" : "CKD — under care", nx = H.addDays(7), ref = "";
      if (v.mode === "Haemodialysis" && v.sess !== "" && +v.sess < 2) { st = "Missed session"; f.push("Fewer sessions than prescribed — book the next slot today"); nx = H.addDays(1); }
      if (/Breathless|Fever/.test(v.prob)) { st = "Referred — emergency"; ref = "District hospital dialysis unit"; f.push(v.prob + " — urgent"); nx = H.addDays(1); } else if (/Access/.test(v.prob)) f.push("Access problem — show the dialysis unit");
      if (+v.sys >= 160) f.push("BP " + v.sys + " — review fluid and BP medicines"); if (v.hb && +v.hb < 9) f.push("Hb " + v.hb + " — anaemia treatment (iron / EPO) as the nephrologist advises");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Kidney test due", [["Tested — CKD", "CKD — under care", 90, ""]]], ["Missed session", [["Session done", "On haemodialysis", 3, ""]]], ["Referred — emergency", [["Stabilised", "On haemodialysis", 3, ""]]]],
    kpi: function (L) { var s = S_(L); return [[s("On haemodialysis") + s("Missed session"), "On haemodialysis"], [s("On peritoneal dialysis"), "On home PD"], [s("Missed session"), "Missed sessions", "bad"], [s("CKD — under care"), "CKD under care"], [s("Referred — emergency"), "Emergencies", "warn"]]; },
    cascade: [["Registered", function () { return true; }], ["Diagnosed (CKD / dialysis)", function (p) { return p.status !== "Kidney test due"; }], ["On regular dialysis", function (p) { return /^On /.test(p.status); }]],
    seed: function () { return gseed(H, 18, ["Kidney test due", "CKD — under care", "On haemodialysis", "On haemodialysis", "On haemodialysis", "On peritoneal dialysis", "Missed session", "Referred — emergency"], 30, 75); },
    links: [["PMNDP portal", "https://pmndp.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Oral health ------------------------------------ */
  M.nohp = function (H) { return {
    title: "Oral health (NOHP)", sub: "Free dental check, mouth-cancer screening and treatment at government dental clinics", color: "#0E7490", hero: "linear-gradient(135deg,#155E75,#06B6D4)", who: "Everyone — children for cavities, adults 30+ for mouth-cancer screening",
    facts: [["Free check", "Dental check at Arogya Mandirs and dental clinics at CHCs and district hospitals"], ["Mouth cancer", "Everyone 30+ is screened for white/red patches and ulcers; tobacco users most at risk"], ["Children", "Brushing twice with fluoride toothpaste and fewer sweets prevent most cavities"], ["Pain is late", "A cavity treated early is a small filling; late means extraction"]],
    check: { intro: "Quick mouth check.",
      q: [["brush", "Brushing", [["Twice a day", 0], ["Once a day", 1], ["Not daily", 2]]], ["tob", "Tobacco / gutkha / paan?", [["No", 0], ["Yes", 2]]], ["sweet", "Sweets or sweet drinks between meals?", [["Rarely", 0], ["Daily", 1]]]],
      signs: ["Toothache or sensitivity", "Bleeding gums", "Loose teeth", "White or red patch in the mouth", "Ulcer not healing in 2 weeks", "Difficulty opening the mouth", "Black spots / holes in teeth"],
      result: function (sc, sg) { if (sg.some(function (s) { return /patch|Ulcer|opening/.test(s); })) return [["red", "Get checked within a week", "Patches, non-healing ulcers or difficulty opening the mouth need a mouth-cancer check. It is free at the Arogya Mandir or dental OPD."]]; if (sg.length) return [["amber", "Visit the dental clinic", "Early treatment of cavities and gum disease is simple and free in government dental clinics."]]; return [[sc >= 2 ? "amber" : "green", sc >= 2 ? "Habits put your teeth at risk" : "Healthy habits", "Brush twice with fluoride toothpaste, clean the tongue, and get a dental check once a year."]]; },
      tips: ["Brush twice a day for 2 minutes with fluoride toothpaste", "Rinse after meals; fewer sticky sweets", "Quit tobacco — quitline 1800-112-356", "Check your mouth in the mirror once a month"] },
    statuses: ["Screening due", "Healthy", "Cavities — treatment due", "Gum disease — treatment due", "Suspicious lesion — referred", "Treated"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["car", "Decayed teeth", "num"], ["gum", "Gums", ["Healthy", "Bleeding / swollen", "Loose teeth"]], ["les", "Patch / ulcer / restricted opening", ["None", "Present"]], ["tob", "Tobacco use", ["No", "Yes"]]],
    assess: function (p, v) { var f = [], st = "Healthy", nx = H.addDays(365), ref = "";
      if (v.les === "Present") { st = "Suspicious lesion — referred"; ref = "District hospital dental / ENT"; nx = H.addDays(7); f.push("Possible pre-cancer — biopsy referral"); }
      else if (+v.car > 0) { st = "Cavities — treatment due"; nx = H.addDays(14); f.push(v.car + " decayed teeth — filling / treatment"); }
      else if (v.gum !== "Healthy") { st = "Gum disease — treatment due"; nx = H.addDays(14); f.push("Cleaning (scaling) and brushing advice"); }
      if (v.tob === "Yes") f.push("Tobacco — counsel; quitline 1800-112-356");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Cavities — treatment due", [["Filled / treated", "Treated", 180, ""]]], ["Gum disease — treatment due", [["Scaling done", "Treated", 180, ""]]], ["Suspicious lesion — referred", [["Seen — benign", "Treated", 180, ""]]]],
    kpi: function (L) { var s = S_(L); return [[L.length, "Registered"], [H.pct(L.length - s("Screening due"), L.length), "Screened"], [s("Cavities — treatment due") + s("Gum disease — treatment due"), "Treatment pending", "warn"], [s("Suspicious lesion — referred"), "Suspicious lesions", "bad"], [s("Treated"), "Treated"]]; },
    cascade: [["Registered", function () { return true; }], ["Screened", function (p) { return p.status !== "Screening due"; }], ["Problem found", function (p) { return /due|lesion|Treated/.test(p.status); }], ["Treated", function (p) { return p.status === "Treated"; }]],
    seed: function () { return gseed(H, 28, ["Screening due", "Healthy", "Healthy", "Cavities — treatment due", "Cavities — treatment due", "Gum disease — treatment due", "Suspicious lesion — referred", "Treated"], 6, 70); },
    links: [["National Oral Health Programme", "https://dghs.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Deafness ------------------------------------ */
  M.nppcd = function (H) { return {
    title: "Hearing care (NPPCD)", sub: "Hearing screening from birth, ear care, hearing aids and support", color: "#4338CA", hero: "linear-gradient(135deg,#3730A3,#6366F1)", who: "Newborns, school children, elders and anyone with ear discharge or hearing difficulty",
    facts: [["Newborn screening", "Babies can be screened for hearing; early aids or implants help the child learn to speak"], ["Ear discharge", "A discharging ear needs treatment — never put oil, sticks or hairpins in the ear"], ["Hearing aids", "Free or subsidised hearing aids, and cochlear implants for eligible young children, through government schemes"], ["Noise", "Long exposure to loud noise causes permanent hearing loss — use ear protection"]],
    check: { intro: "Hearing check.",
      q: [["who", "Checking for", [["A child under 5", 0], ["School child", 0], ["Adult", 0], ["Person 60+", 1]]], ["noise", "Works in loud noise (machines, crackers, DJ)?", [["No", 0], ["Yes", 1]]]],
      signs: ["Baby does not startle at loud sounds", "Child not speaking words by 18 months", "Asks people to repeat", "TV volume very high", "Ear discharge or pus", "Ear pain", "Ringing in the ears", "Sudden hearing loss"],
      result: function (sc, sg) { if (sg.some(function (s) { return /Sudden/.test(s); })) return [["red", "See an ENT doctor within 24 hours", "Sudden hearing loss is an emergency — treatment works best when started quickly."]]; if (sg.some(function (s) { return /Baby|18 months/.test(s); })) return [["red", "Get the child's hearing tested now", "Early hearing aids or an implant make a big difference to speech. Ask at the district hospital ENT department."]]; if (sg.length) return [["amber", "Get your ears checked", "Ear discharge, pain or difficulty hearing can be treated — visit the ENT OPD or Arogya Mandir."]]; return [["green", "No warning signs", sc ? "Use ear protection in noise and have a yearly hearing check." : "Keep ears dry and clean from the outside only."]]; },
      tips: ["Nothing smaller than your elbow in the ear", "Keep a discharging ear dry while bathing", "Ear plugs or muffs for noisy work", "Keep phone and headphone volume low"] },
    statuses: ["Screening due", "Normal hearing", "Ear infection — treatment", "Hearing loss — aid needed", "Hearing aid fitted", "Referred to ENT"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["hear", "Hearing test", ["Normal", "Mild difficulty", "Cannot hear normal speech"]], ["ear", "Ear examination", ["Normal", "Wax", "Discharge / perforation"]], ["aid", "Hearing aid", ["Not needed", "Needed", "Fitted"]]],
    assess: function (p, v) { var f = [], st = "Normal hearing", nx = H.addDays(365), ref = "";
      if (v.ear === "Discharge / perforation") { st = "Ear infection — treatment"; nx = H.addDays(14); f.push("Ear discharge — treat; keep ear dry"); }
      if (v.hear === "Cannot hear normal speech") { st = "Referred to ENT"; ref = "District hospital ENT / audiology"; nx = H.addDays(14); f.push("Audiometry and hearing aid assessment"); }
      else if (v.hear === "Mild difficulty" && st === "Normal hearing") { st = "Hearing loss — aid needed"; nx = H.addDays(30); }
      if (v.aid === "Needed") st = "Hearing loss — aid needed"; if (v.aid === "Fitted") { st = "Hearing aid fitted"; nx = H.addDays(90); }
      if (v.ear === "Wax") f.push("Wax — drops / removal by health worker");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Referred to ENT", [["Assessed — aid needed", "Hearing loss — aid needed", 30, ""]]], ["Hearing loss — aid needed", [["Hearing aid fitted", "Hearing aid fitted", 90, ""]]], ["Ear infection — treatment", [["Cured", "Normal hearing", 365, ""]]]],
    kpi: function (L) { var s = S_(L); return [[L.length, "Registered"], [H.pct(L.length - s("Screening due"), L.length), "Screened"], [s("Hearing loss — aid needed"), "Waiting for hearing aid", "warn"], [s("Hearing aid fitted"), "Aids fitted"], [s("Referred to ENT"), "Referred"]]; },
    cascade: [["Registered", function () { return true; }], ["Screened", function (p) { return p.status !== "Screening due"; }], ["Hearing problem", function (p) { return /loss|aid|Referred|infection/.test(p.status); }], ["Aid fitted", function (p) { return p.status === "Hearing aid fitted"; }]],
    seed: function () { return gseed(H, 24, ["Screening due", "Screening due", "Normal hearing", "Normal hearing", "Ear infection — treatment", "Hearing loss — aid needed", "Hearing aid fitted", "Referred to ENT"], 0, 85); },
    links: [["DGHS — NPPCD", "https://dghs.mohfw.gov.in/"]] }; };

  /* ------------------------------------ HIV ------------------------------------ */
  M.nacp = function (H) { return {
    title: "HIV / AIDS (NACP)", sub: "Free, confidential testing and free lifelong treatment — helpline 1097", color: "#B91C1C", hero: "linear-gradient(135deg,#991B1B,#EF4444)", who: "Anyone who wants a test, every pregnant woman, and people living with HIV",
    facts: [["Free confidential test", "At the ICTC in government hospitals and many PHCs; results are private"], ["Free treatment (ART)", "Lifelong ART is free at ART centres; taken daily, it keeps people healthy and stops spread"], ["Pregnancy", "Every pregnant woman is tested; with treatment, the baby can be born free of HIV"], ["Helpline 1097", "Free, 24x7 and anonymous — for questions, counselling and the nearest centre"]],
    check: { intro: "Should you get tested? Your answers stay on this device only.",
      q: [["preg", "Pregnant now?", [["No / not applicable", 0], ["Yes", 2]]], ["risk", "Unprotected sex with a new or multiple partners, or a partner with HIV?", [["No", 0], ["Yes", 2]]], ["inj", "Shared needles or unsafe injections / tattoos?", [["No", 0], ["Yes", 2]]], ["sti", "Had a sexually transmitted infection or TB?", [["No", 0], ["Yes", 1]]]],
      signs: [],
      result: function (sc, sg, a) { var r = []; if (a.preg === 1) r.push(["amber", "Test in this pregnancy", "HIV and syphilis tests are part of free antenatal care and protect your baby."]); if (sc >= 2) r.push(["amber", "A free confidential test is recommended", "Go to the ICTC at the nearest government hospital, or call 1097 to find one. If the exposure was in the last 72 hours, ask about PEP medicine today."]); if (!r.length) r.push(["green", "Low risk", "You can still get a free test anytime. Use condoms and never share needles."]); return r; },
      tips: ["Condoms prevent HIV and other infections", "Never share needles, razors or tattoo equipment", "HIV does not spread by touching, eating together or mosquitoes", "Discrimination against people with HIV is against the law"] },
    statuses: ["Test due", "Negative", "Positive — link to ART", "On ART", "Missed ART pickup", "Viral load suppressed"],
    regFields: [["sex", "Sex", ["F", "M", "TG"]], ["age", "Age", "num"]],
    visit: [["test", "Test result", ["Not tested", "Non-reactive", "Reactive — confirmed"]], ["art", "ART pickup this month", ["Not on ART", "Picked up", "Missed"]], ["vl", "Viral load", ["Not done", "Suppressed (<1000)", "Not suppressed"]], ["tb", "TB symptoms", ["No", "Yes"]]],
    assess: function (p, v) { var f = [], st = p.status, nx = H.addDays(30), ref = "";
      if (v.test === "Non-reactive") { st = "Negative"; nx = ""; }
      if (v.test === "Reactive — confirmed") { st = "Positive — link to ART"; ref = "ART centre"; nx = H.addDays(7); f.push("Start ART the same week; counsel and test partner / children"); }
      if (v.art === "Picked up") st = "On ART"; if (v.art === "Missed") { st = "Missed ART pickup"; nx = H.addDays(3); f.push("Missed pickup — call confidentially; do not disclose to others"); }
      if (/^Suppressed/.test(v.vl)) st = "Viral load suppressed"; if (v.vl === "Not suppressed") f.push("Not suppressed — adherence counselling, repeat test");
      if (v.tb === "Yes") f.push("TB symptoms — sputum test today");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Positive — link to ART", [["ART started", "On ART", 30, ""]]], ["Missed ART pickup", [["Back on ART", "On ART", 30, ""]]], ["Test due", [["Tested — non-reactive", "Negative", 0, ""]]]],
    kpi: function (L) { var s = S_(L), pos = L.length - s("Test due") - s("Negative"); return [[L.length - s("Test due"), "Tested"], [pos, "Living with HIV"], [H.pct(s("On ART") + s("Viral load suppressed") + s("Missed ART pickup"), pos), "On ART"], [H.pct(s("Viral load suppressed"), pos), "Virally suppressed"], [s("Missed ART pickup"), "Missed pickup", "bad"]]; },
    cascade: [["Living with HIV", function (p) { return !/Test due|Negative/.test(p.status); }], ["On ART", function (p) { return /On ART|suppressed|Missed/.test(p.status); }], ["Virally suppressed", function (p) { return p.status === "Viral load suppressed"; }]],
    seed: function () { return gseed(H, 22, ["Test due", "Negative", "Negative", "Negative", "Positive — link to ART", "On ART", "On ART", "Viral load suppressed", "Viral load suppressed", "Missed ART pickup"], 18, 60, function (p) { p.name = "PID-" + String(H.rnd(10000, 99999)); }); },
    links: [["NACO", "https://naco.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Hepatitis ------------------------------------ */
  M.nvhcp = function (H) { return {
    title: "Viral hepatitis (NVHCP)", sub: "Free hepatitis B & C tests and medicines; hepatitis C is curable", color: "#A16207", hero: "linear-gradient(135deg,#854D0E,#EAB308)", who: "Pregnant women, people who had blood transfusions, injections or dialysis, health workers and families of patients",
    facts: [["Free tests and medicines", "Hepatitis B and C tests and treatment are free under the National Viral Hepatitis Control Programme"], ["Hepatitis C is curable", "Tablets for 12–24 weeks cure nearly everyone"], ["Hepatitis B", "Prevented by vaccine — the newborn dose within 24 hours of birth, then 3 doses; long-term infection is controlled with medicines for those who need them"], ["A and E", "Spread by unsafe water and food; clean water and hand washing prevent them"]],
    check: { intro: "Should you get a hepatitis B / C test?",
      q: [["preg", "Pregnant?", [["No", 0], ["Yes", 2]]], ["blood", "Blood transfusion, dialysis, surgery or many injections in the past?", [["No", 0], ["Yes", 2]]], ["share", "Shared razors, needles, or tattoo by street artist?", [["No", 0], ["Yes", 2]]], ["fam", "Someone at home has hepatitis B?", [["No", 0], ["Yes", 2]]]],
      signs: ["Yellow eyes or urine", "Loss of appetite and vomiting", "Swollen belly", "Vomiting blood or black stools", "Very drowsy or confused"],
      result: function (sc, sg) { if (sg.some(function (s) { return /blood|drowsy|belly/.test(s); })) return [["red", "Go to hospital today", "These can be signs of serious liver disease."]]; var r = []; if (sg.length) r.push(["amber", "Possible jaundice — see the doctor", "Get a liver test; drink safe water and rest."]); if (sc >= 2) r.push(["amber", "Free hepatitis B & C test recommended", "Ask at the Arogya Mandir / district hospital. Hepatitis C can be cured; hepatitis B can be controlled."]); if (!r.length) r.push(["green", "Low risk", "Make sure you have had the hepatitis B vaccine."]); return r; },
      tips: ["Hepatitis B vaccine for newborns within 24 hours", "Never share razors, toothbrushes or needles", "New needle for every injection", "Boiled or filtered water; wash hands before eating"] },
    statuses: ["Test due", "Negative", "Hepatitis B — evaluation", "Hepatitis B — on treatment", "Hepatitis C — on treatment", "Hepatitis C — cured", "Referred — liver disease"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["hbs", "HBsAg", ["Not done", "Negative", "Positive"]], ["hcv", "Anti-HCV", ["Not done", "Negative", "Positive"]], ["wk", "Weeks on hepatitis C tablets", "num"], ["svr", "HCV RNA 12 weeks after treatment", ["Not due", "Not detected (cured)", "Detected"]], ["cirr", "Signs of cirrhosis", ["No", "Yes"]]],
    assess: function (p, v) { var f = [], st = p.status, nx = H.addDays(28), ref = "";
      if (v.hbs === "Negative" && v.hcv === "Negative") { st = "Negative"; nx = ""; f.push("Give hepatitis B vaccine if not vaccinated"); }
      if (v.hbs === "Positive") { st = "Hepatitis B — evaluation"; f.push("Viral load and liver tests; vaccinate family"); }
      if (v.hcv === "Positive") { st = "Hepatitis C — on treatment"; f.push("Confirm with HCV RNA; start free tablets"); }
      if (+v.wk >= 12) f.push("Course complete — test 12 weeks later"); if (/cured/.test(v.svr)) { st = "Hepatitis C — cured"; nx = ""; }
      if (v.cirr === "Yes") { st = "Referred — liver disease"; ref = "Model treatment centre"; }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Hepatitis B — evaluation", [["Needs treatment — started", "Hepatitis B — on treatment", 90, ""], ["No treatment needed — monitor", "Hepatitis B — evaluation", 180, ""]]], ["Hepatitis C — on treatment", [["Cured (SVR-12)", "Hepatitis C — cured", 0, ""]]], ["Test due", [["Tested negative", "Negative", 0, ""]]]],
    kpi: function (L) { var s = S_(L), c = s("Hepatitis C — on treatment") + s("Hepatitis C — cured"); return [[L.length - s("Test due"), "Tested"], [s("Hepatitis B — evaluation") + s("Hepatitis B — on treatment"), "Hepatitis B"], [c, "Hepatitis C"], [H.pct(s("Hepatitis C — cured"), c), "Hepatitis C cured"], [s("Referred — liver disease"), "Liver disease", "bad"]]; },
    cascade: [["Registered", function () { return true; }], ["Tested", function (p) { return p.status !== "Test due"; }], ["Positive", function (p) { return /Hepatitis|Referred/.test(p.status); }], ["Treated / cured", function (p) { return /on treatment|cured/.test(p.status); }]],
    seed: function () { return gseed(H, 24, ["Test due", "Test due", "Negative", "Negative", "Negative", "Hepatitis B — evaluation", "Hepatitis B — on treatment", "Hepatitis C — on treatment", "Hepatitis C — cured", "Referred — liver disease"], 18, 70); },
    links: [["NVHCP", "https://nvhcp.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Fluorosis ------------------------------------ */
  M.nppcf = function (H) { return {
    title: "Fluorosis (NPPCF)", sub: "Test your drinking water, protect teeth and bones", color: "#475569", hero: "linear-gradient(135deg,#334155,#64748B)", who: "Families drinking hand-pump, tube-well or bore-well water in fluoride-affected districts",
    facts: [["Safe limit", "Drinking water should have less than 1.0 mg/L fluoride; 1.5 mg/L is the upper permissible limit (BIS)"], ["Signs", "Chalky white or brown stained teeth in children; joint pain and stiff back in adults"], ["Prevention", "Use safe water (piped / defluoridated / tested source) for drinking and cooking"], ["Diet", "Milk, curd, green leafy vegetables and vitamin C foods help; avoid black salt, rock salt and too much black tea in affected areas"]],
    check: { intro: "Fluorosis risk check.",
      q: [["src", "Drinking water source", [["Piped / tested safe", 0], ["Hand pump / tube well / bore well", 2], ["Open well / pond", 1]]], ["test", "Was your water tested for fluoride?", [["Yes, safe", 0], ["Never tested", 1], ["Yes, high", 3]]]],
      signs: ["White chalky patches or brown stains on children's teeth", "Joint pain or stiffness", "Cannot bend or touch toes", "Knock-knees or bowed legs in children", "Stomach upsets often"],
      result: function (sc, sg) { if (sg.some(function (s) { return /bend|Knock/.test(s); })) return [["red", "Possible skeletal fluorosis", "See the doctor at the district hospital; switch to safe water now."]]; if (sg.length || sc >= 3) return [["amber", "Test your water and get checked", "Ask the ASHA / PHC for a free water fluoride test and a fluorosis check. Use safe water for drinking and cooking."]]; return [["green", "Low risk", "Get the water tested if you use a hand pump or bore well."]]; },
      tips: ["Use only tested safe water for drinking and cooking", "Calcium (milk, curd, ragi) and vitamin C foods", "Avoid black salt and rock salt", "Do not use fluoride toothpaste for small children in affected areas without advice"] },
    statuses: ["Screening due", "No fluorosis", "Dental fluorosis", "Skeletal fluorosis — referred", "Safe water arranged"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["fl", "Water fluoride (mg/L)", "num"], ["dent", "Teeth", ["Normal", "Mottled / stained"]], ["skel", "Joint stiffness / bending test", ["Normal", "Stiffness / cannot bend"]], ["safe", "Safe water source now", ["No", "Yes"]]],
    assess: function (p, v) { var f = [], st = "No fluorosis", nx = H.addDays(180), ref = "", fl = +v.fl;
      if (v.fl !== "" && fl > 1.5) f.push("Water " + fl + " mg/L — above the 1.5 limit: stop drinking this source"); else if (v.fl !== "" && fl > 1.0) f.push("Water " + fl + " mg/L — above desirable 1.0");
      if (v.dent !== "Normal") st = "Dental fluorosis";
      if (v.skel !== "Normal") { st = "Skeletal fluorosis — referred"; ref = "District hospital (fluorosis clinic)"; nx = H.addDays(30); }
      if (v.safe === "Yes" && st !== "Skeletal fluorosis — referred") { st = st === "No fluorosis" ? "Safe water arranged" : st; f.push("Using safe water"); }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Skeletal fluorosis — referred", [["Assessed — physiotherapy / calcium", "Dental fluorosis", 90, ""]]], ["Screening due", [["Screened — normal", "No fluorosis", 180, ""]]]],
    kpi: function (L) { var s = S_(L); return [[L.length, "People screened / listed"], [s("Dental fluorosis"), "Dental fluorosis"], [s("Skeletal fluorosis — referred"), "Skeletal fluorosis", "bad"], [s("Safe water arranged"), "On safe water"], [s("Screening due"), "Not yet screened", "warn"]]; },
    cascade: [["Listed", function () { return true; }], ["Screened", function (p) { return p.status !== "Screening due"; }], ["Fluorosis found", function (p) { return /fluorosis/.test(p.status) && p.status !== "No fluorosis"; }]],
    seed: function () { return gseed(H, 26, ["Screening due", "No fluorosis", "No fluorosis", "Dental fluorosis", "Dental fluorosis", "Skeletal fluorosis — referred", "Safe water arranged"], 5, 70); },
    links: [["NCDC — fluorosis", "https://ncdc.mohfw.gov.in/"]] }; };

  /* ------------------------------------ Iodine ------------------------------------ */
  M.niddcp = function (H) { return {
    title: "Iodine (NIDDCP)", sub: "Iodised salt for every home — test your salt, prevent goitre and protect babies' brains", color: "#0369A1", hero: "linear-gradient(135deg,#0C4A6E,#0284C7)", who: "Every household — especially pregnant women and small children",
    facts: [["Goal", "Every household should use adequately iodised salt — at least 15 ppm iodine"], ["Why", "Iodine is needed for thyroid hormones and the baby's brain; deficiency causes goitre and learning problems"], ["Salt test kit", "ASHAs can test salt at home in seconds with a free test kit"], ["Store well", "Keep salt in a closed container away from heat and damp; add it after cooking"]],
    check: { intro: "Check your salt.",
      q: [["salt", "Which salt do you use?", [["Packet iodised salt", 0], ["Loose / crystal / rock salt", 2], ["Not sure", 1]]], ["store", "How is it stored?", [["Closed container", 0], ["Open / near stove", 1]]], ["preg", "Pregnant woman or child under 5 at home?", [["No", 0], ["Yes", 1]]]],
      signs: ["Swelling in the front of the neck", "Child slow in learning", "Constant tiredness, weight gain, feeling cold"],
      result: function (sc, sg) { var r = []; if (sg.some(function (s) { return /neck/.test(s); })) r.push(["amber", "Get the neck swelling checked", "A doctor at the PHC can check for goitre / thyroid problems."]); r.push([sc >= 2 ? "amber" : "green", sc >= 2 ? "Switch to iodised salt" : "Your salt habits are good", "Ask your ASHA to test your salt with the free kit — it should show at least 15 ppm."]); return r; },
      tips: ["Buy packets with the iodised salt mark", "Closed container, away from the stove", "Add salt after cooking", "Pregnant women: iodised salt every day"] },
    statuses: ["Salt test due", "Adequate (15+ ppm)", "Low iodine salt", "Goitre — referred"],
    regFields: [["sex", "Head of household (sex)", ["F", "M"]], ["age", "Household members", "num"]],
    visit: [["ppm", "Salt test kit result", ["0 ppm", "Below 15 ppm", "15 ppm or more"]], ["goitre", "Visible neck swelling in family", ["No", "Yes"]]],
    assess: function (p, v) { var f = [], st = v.ppm === "15 ppm or more" ? "Adequate (15+ ppm)" : "Low iodine salt", nx = H.addDays(180), ref = "";
      if (st === "Low iodine salt") { f.push("Advise switch to packet iodised salt; retest in 1 month"); nx = H.addDays(30); }
      if (v.goitre === "Yes") { st = "Goitre — referred"; ref = "PHC Medical Officer"; f.push("Thyroid check"); nx = H.addDays(14); }
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Low iodine salt", [["Retested — adequate", "Adequate (15+ ppm)", 180, ""]]], ["Goitre — referred", [["Examined — treated", "Adequate (15+ ppm)", 180, ""]]]],
    kpi: function (L) { var s = S_(L), t = L.length - s("Salt test due"); return [[L.length, "Households"], [H.pct(t, L.length), "Salt tested"], [H.pct(s("Adequate (15+ ppm)"), t), "Adequately iodised (of tested)"], [s("Low iodine salt"), "Low iodine homes", "warn"], [s("Goitre — referred"), "Goitre referred", "bad"]]; },
    cascade: [["Households", function () { return true; }], ["Salt tested", function (p) { return p.status !== "Salt test due"; }], ["Adequate iodine", function (p) { return /Adequate/.test(p.status); }]],
    seed: function () { return gseed(H, 30, ["Salt test due", "Adequate (15+ ppm)", "Adequate (15+ ppm)", "Adequate (15+ ppm)", "Low iodine salt", "Low iodine salt", "Goitre — referred"], 2, 9, function (p) { p.name = p.name.split(" ")[1] + " household"; }); },
    links: [["DGHS — NIDDCP", "https://dghs.mohfw.gov.in/niddcp.php"]] }; };

  /* ------------------------------------ AMR ------------------------------------ */
  M.amr = function (H) { return {
    title: "Antibiotic safety (AMR)", sub: "Antibiotics only on a doctor's prescription — and the full course", color: "#991B1B", hero: "linear-gradient(135deg,#7F1D1D,#DC2626)", who: "Everyone who takes medicines, pharmacists, doctors and farmers",
    facts: [["Germs fight back", "Misused antibiotics let germs become resistant, so common infections become hard to treat"], ["Red line", "Medicines with a red vertical line on the pack must not be taken without a doctor's prescription"], ["Colds and most diarrhoea", "Are usually caused by viruses — antibiotics do not help"], ["Never share", "Do not use leftover antibiotics or give them to others"]],
    check: { intro: "How safely do you use antibiotics?",
      q: [["self", "Bought antibiotics without a prescription in the last year?", [["No", 0], ["Yes", 2]]], ["stop", "Stopped the course when you felt better?", [["No", 0], ["Sometimes", 1], ["Usually", 2]]], ["cold", "Take antibiotics for cold / cough / fever on your own?", [["No", 0], ["Yes", 2]]], ["left", "Keep or share leftover antibiotics?", [["No", 0], ["Yes", 1]]]],
      signs: [],
      result: function (sc) { if (sc >= 4) return [["red", "Risky antibiotic use", "Take antibiotics only when a doctor prescribes them, for exactly the days written. Ask the doctor or pharmacist if unsure."]]; if (sc >= 1) return [["amber", "Some habits need changing", "Finish the full prescribed course; never self-medicate for colds or fever."]]; return [["green", "Safe antibiotic use", "Thank you — you are helping keep antibiotics working."]]; },
      tips: ["Ask the doctor: do I really need an antibiotic?", "Take the full course at the right times", "Wash hands and keep vaccines up to date — fewer infections, fewer antibiotics", "Return unused medicines to the pharmacy instead of keeping them"] },
    statuses: ["Course ongoing", "Course completed", "Stopped early — counselled", "Without prescription — counselled"],
    regFields: [["sex", "Sex", ["F", "M"]], ["age", "Age", "num"]],
    visit: [["rx", "Prescribed by a doctor?", ["Yes", "No — self / chemist"]], ["days", "Days prescribed", "num"], ["taken", "Days taken", "num"], ["cult", "Culture test done (if hospital case)", ["Not needed", "Done", "Not done"]]],
    assess: function (p, v) { var f = [], st = "Course ongoing", nx = H.addDays(3), ref = "", d = +v.days || 0, t = +v.taken || 0;
      if (v.rx !== "Yes") { st = "Without prescription — counselled"; f.push("Explain the red-line rule; see a doctor before more antibiotics"); }
      else if (d && t >= d) { st = "Course completed"; nx = ""; } else if (d && t < d && p.status === "Course ongoing" && v.taken !== "") { f.push((d - t) + " days left — finish the course"); }
      if (v.cult === "Not done") f.push("Send culture before changing antibiotics");
      return { status: st, next: nx, flags: f, refer: ref }; },
    fac: [["Course ongoing", [["Completed", "Course completed", 0, ""], ["Stopped early", "Stopped early — counselled", 0, ""]]]],
    kpi: function (L) { var s = S_(L); return [[L.length, "Antibiotic courses followed"], [H.pct(s("Course completed"), s("Course completed") + s("Stopped early — counselled")), "Completed (of finished)"], [s("Stopped early — counselled"), "Stopped early", "warn"], [s("Without prescription — counselled"), "Without prescription", "bad"]]; },
    cascade: [["Courses", function () { return true; }], ["With prescription", function (p) { return p.status !== "Without prescription — counselled"; }], ["Completed", function (p) { return p.status === "Course completed"; }]],
    seed: function () { return gseed(H, 24, ["Course ongoing", "Course ongoing", "Course completed", "Course completed", "Course completed", "Stopped early — counselled", "Without prescription — counselled"], 3, 75); },
    links: [["NCDC — AMR", "https://ncdc.mohfw.gov.in/"]] }; };

  M.__hooks = [[/^Vector Borne/i, "nvbdcp", "🦟  Open Malaria & dengue: fever check, register & coverage  →"], [/^Blindness/i, "npcbvi", "👁️  Open Eye care: vision check, cataract & spectacles  →"], [/^Rabies Control/i, "nrcp", "🐕  Open Rabies: bite check, vaccine schedule & coverage  →"], [/^Snakebite/i, "snake", "🐍  Open Snakebite: first aid, hospital & coverage  →"], [/^Tobacco Control/i, "ntcp", "🚭  Open Quit tobacco: dependence check, quit plan & coverage  →"], [/^Leprosy/i, "nlep", "✋  Open Leprosy: early signs, treatment & coverage  →"], [/^Anaemia/i, "nipi", "🩸  Open Anaemia: Hb check, iron & coverage  →"], [/^Health Care of the Elderly/i, "nphce", "🧓  Open Elderly care: check, home visits & coverage  →"], [/^Pulse Polio/i, "polio", "💧  Open Pulse Polio: child check, round coverage & missed houses  →"], [/^National Dialysis/i, "pmndp", "🩸  Open Dialysis: kidney check, session tracking & coverage  →"], [/^Oral Health/i, "nohp", "🦷  Open Oral health: mouth check, treatment & coverage  →"], [/^Deafness/i, "nppcd", "👂  Open Hearing care: hearing check, aids & coverage  →"], [/^HIV \/ AIDS/i, "nacp", "🎗️  Open HIV: confidential test check, ART & coverage  →"], [/^Viral Hepatitis/i, "nvhcp", "🟡  Open Hepatitis: test check, treatment & cure  →"], [/^Fluorosis/i, "nppcf", "🚰  Open Fluorosis: water check, screening & coverage  →"], [/^Iodine Deficiency/i, "niddcp", "🧂  Open Iodine: salt test & household coverage  →"], [/^AMR Containment/i, "amr", "💊  Open Antibiotic safety: check & course tracking  →"]];
  M.__short = { nvbdcp: "Malaria/dengue", npcbvi: "Eyes", nrcp: "Rabies", snake: "Snakebite", ntcp: "Tobacco", nlep: "Leprosy", nipi: "Anaemia", nphce: "Elderly", polio: "Pulse Polio", pmndp: "Dialysis", nohp: "Oral health", nppcd: "Hearing", nacp: "HIV", nvhcp: "Hepatitis", nppcf: "Fluorosis", niddcp: "Iodine", amr: "Antibiotics" };
})();
