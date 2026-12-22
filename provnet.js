/* ============================================================================
   Provider network template + nine provider modules built on it:
     clinic     Clinics & GPs                 doctors   Doctors & specialists
     pvthosp    Private hospitals & homes     radio     Radiology & imaging
     dental     Dental clinics                ayush     AYUSH
     physio     Physiotherapy & rehab         homecare  Home, palliative & elderly care
     specialty  Specialty centres (cancer, dialysis, heart, TB)

   Every module has the same four views, driven by a config object:
     1. Find & book (citizen)  need form first -> what to expect (cost, free
                               option, what to carry, warnings) -> matching
                               centres from the facility registry -> booking
     2. My bookings            status timeline, reschedule / cancel, results,
                               session progress, rating
     3. Provider desk          pick my centre, incoming requests (accept with a
                               slot / decline with reason), today's list, mark
                               done with notes / report, price list, timings
     4. Insights               registry coverage by district, demand by need,
                               pending and declined requests, CSV
   window.openProvider(key, tab).  Storage: localStorage "bh-prov-v1".
   Centres come from the facility registry (MH_DIR / OSM_DIR); bookings,
   prices and demo requests are demo data and say so.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhProv) return; window.__bhProv = 1;

  var KEY = "bh-prov-v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  var DB = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function ymd(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function T() { return ymd(today()); }
  function addDays(n) { var d = today(); d.setDate(d.getDate() + n); return ymd(d); }
  function days(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
  function fmt(s) { if (!s) return "—"; return new Date(s + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); }
  function short(id) { return String(id).slice(-5).toUpperCase(); }
  function km(a, b, c, d) { var R = 6371, x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function loadScript(src) { return new Promise(function (ok) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ok; document.head.appendChild(s); }); }
  function ensureMH() { return window.MH_DIR ? Promise.resolve() : loadScript("data/mh_dir.js"); }
  function mapLink(p) { return p.lat != null && p.lat !== "" ? "https://www.google.com/maps/dir/?api=1&destination=" + p.lat + "," + p.lon : "https://www.google.com/maps/search/" + encodeURIComponent(p.name + " " + (p.d || "") + " " + (p.pin || "")); }
  var TK = ["phc", "sc", "hwc", "chc", "hosp", "mc", "clinic", "dental", "lab", "img", "dial", "pharm", "ayush", "physio", "blood", "cath"];
  var OWN = ["Government", "Private", "Trust / other"];
  var SLOTS = ["09:00–10:00", "10:00–11:00", "11:00–12:00", "12:00–13:00", "15:00–16:00", "16:00–17:00", "17:00–18:00", "18:00–19:00"];
  var PMJAY = "Ayushman Bharat PM-JAY: eligible families get cashless treatment up to ₹5 lakh a year at empanelled hospitals (all people aged 70+ are eligible). Ask the Arogya Mitra at the hospital desk.";

  /* ============================== CONFIGS ============================== */
  // need: [id, label, emoji, hint, indicative private cost, free / low-cost option, modes, carry, warn]
  var C = {};
  C.clinic = { title: "Clinics & GPs", sub: "A nearby doctor for everyday illness — visit or video", color: "#0F766E", icon: "🩺",
    types: ["clinic"], own: [0, 1, 2], extraT: ["hwc", "phc"],
    needs: [["fever", "Fever, cough or cold", "🤒", "Most fevers settle in 2–3 days; a test is needed if fever lasts longer or is very high.", "₹150–500 consultation", "Free at your Ayushman Arogya Mandir / PHC", ["Visit", "Video"], ["Old prescriptions", "List of medicines you take", "Temperature readings"], "Breathlessness, confusion, fits, stiff neck or fever in a baby under 3 months: go to hospital / call 108."],
      ["bpdm", "BP / sugar review", "💓", "Bring your record so the doctor can adjust medicines.", "₹150–500 consultation", "Free BP and sugar check and medicines at the Arogya Mandir (NP-NCD)", ["Visit", "Video"], ["BP / sugar diary", "Medicine strips"], ""],
      ["wound", "Wound, dressing or injection", "🩹", "Clean the wound with water; do not apply powders or oils.", "₹100–400", "Free dressing at PHC / sub-centre", ["Visit"], ["Tetanus vaccination card"], "Deep bite or heavy bleeding: go to the hospital now."],
      ["child", "Sick child", "🧒", "Keep feeding; give ORS for loose motions.", "₹200–600 (child specialist more)", "Free at PHC / Arogya Mandir; ask your ASHA", ["Visit", "Video"], ["Mother & child (MCP) card", "Child's weight"], "Not feeding, very sleepy, fast breathing or fits: hospital now."],
      ["women", "Women's health", "🌸", "Irregular or painful periods, white discharge, family planning.", "₹200–700", "Free at PHC / Arogya Mandir", ["Visit", "Video"], ["Last period date"], "Pregnancy with bleeding or severe pain: hospital now."],
      ["skin", "Skin problem", "🧴", "Itching, rash, fungal infection.", "₹200–600", "Free at PHC", ["Visit", "Video"], ["Photos of the rash if it comes and goes"], ""],
      ["check", "General health check", "📋", "Weight, BP, sugar, and advice — once a year after 30.", "₹300–1,500 with basic tests", "Free screening for BP, diabetes and common cancers (30+) at the Arogya Mandir", ["Visit"], ["Earlier reports"], ""]],
    bookF: [["sym", "Main problem in your words", "text"], ["since", "Since how many days", "num"]],
    doneF: [["dx", "Diagnosis / impression", "text"], ["rx", "Medicines / advice", "text"], ["fu", "Follow-up in (days)", "num"]],
    facts: [["Free first", "Ayushman Arogya Mandirs and PHCs give free consultation and medicines"], ["Video consult", "e-Sanjeevani lets you see a government doctor by video for free"], ["Ask for generics", "Generic medicines from Jan Aushadhi stores cost much less"]],
    demo: [["Sai Family Clinic", "Pune", "Baramati"], ["Arogya Clinic", "Pune", "Supe"]] };

  C.doctors = { title: "Doctors & specialists", sub: "Find the right specialist, book, and keep the prescription digital", color: "#1D4ED8", icon: "👩‍⚕️",
    types: ["hosp", "mc", "clinic"], own: [0, 1, 2],
    needs: [["gen", "General physician", "🩺", "Start here if you are not sure which specialist you need.", "₹200–600", "Free OPD at government hospitals", ["Visit", "Video"], ["Old reports"], "", null],
      ["peds", "Child specialist", "🧒", "Growth, fever, vaccines, development.", "₹300–800", "Free paediatrics OPD at district hospital", ["Visit", "Video"], ["MCP card"], "", /child|children|paediatric|pediatric|bal/i],
      ["gyn", "Women's doctor (gynaecologist)", "🤰", "Pregnancy, periods, infertility, menopause.", "₹400–1,000", "Free ANC at PHC; PMSMA check on the 9th of every month", ["Visit", "Video"], ["MCP card", "Scan reports"], "", /maternity|women|mother|nursing home|gyn|prasuti/i],
      ["ortho", "Bone & joint (orthopaedics)", "🦴", "Back pain, fractures, arthritis.", "₹400–1,000", "Free ortho OPD at district hospital", ["Visit"], ["X-ray films"], "", /ortho|bone|joint|accident|trauma/i],
      ["heart", "Heart (cardiologist)", "❤️", "Chest pain on effort, palpitations, heart failure.", "₹600–1,500", "Free NCD clinic at district hospital", ["Visit", "Video"], ["ECG", "Echo report"], "Chest pain now: call 108 — do not book an appointment.", /heart|cardi/i],
      ["eye", "Eye specialist", "👁️", "Blurred vision, cataract, red eye.", "₹300–800", "Free eye OPD at district hospital (NPCBVI)", ["Visit"], ["Current glasses"], "Sudden loss of vision: go today.", /eye|netra|vision/i],
      ["ent", "Ear, nose & throat", "👂", "Ear discharge, sinus, tonsils, hearing.", "₹300–800", "Free ENT OPD at district hospital", ["Visit"], [], "", /ent|ear|nose/i],
      ["skin", "Skin specialist", "🧴", "Long-standing rash, acne, hair loss.", "₹400–1,000", "Free skin OPD at district hospital", ["Visit", "Video"], [], "", /skin|derma/i],
      ["psy", "Mind (psychiatrist)", "🧠", "Low mood, anxiety, sleep, addiction.", "₹500–1,500", "Free: Tele-MANAS 14416 and district mental health programme", ["Visit", "Video"], [], "Thoughts of ending life: call 14416 or 112 now.", /mind|psych|mental/i]],
    bookF: [["sym", "What do you want help with?", "text"], ["ref", "Referred by", ["Self", "ASHA / CHO", "Another doctor"]]],
    doneF: [["dx", "Diagnosis", "text"], ["rx", "Prescription / tests advised", "text"], ["fu", "Review in (days)", "num"]],
    facts: [["Check registration", "Every doctor should be on the Health Professional Registry (HPR) with a registration number"], ["Second opinion", "For major surgery it is your right to ask for a second opinion and a written estimate"], ["Digital records", "Ask for an e-prescription linked to your ABHA so every doctor sees your history"]],
    demo: [["Dr. A. Patil Child Clinic", "Pune", "Baramati"], ["Shree Maternity & Nursing Home", "Pune", "Baramati"]] };

  C.pvthosp = { title: "Private hospitals & nursing homes", sub: "Estimates, PM-JAY cashless care and admission requests", color: "#7C3AED", icon: "🏨",
    types: ["hosp", "mc"], own: [1, 2],
    needs: [["surg", "Planned surgery", "🔪", "Ask for a written package estimate that includes stay, medicines and implants.", "₹30,000–2,00,000+ depending on surgery", "Free at government hospitals; cashless under PM-JAY at empanelled hospitals", ["Visit"], ["All reports", "ID + ABHA", "PM-JAY / insurance card"], "", null],
      ["deliv", "Delivery / maternity", "🤰", "Book early; ask about normal-delivery rates and NICU.", "₹20,000–80,000", "Free delivery, medicines, food and transport at government hospitals (JSSK) + JSY cash help", ["Visit"], ["MCP card", "Scan reports", "Blood group"], "Bleeding, fits, severe headache or baby not moving: go now / 108.", /maternity|women|mother|nursing/i],
      ["admit", "Admission for illness", "🛏️", "Your doctor's note on why admission is needed helps.", "₹3,000–15,000 per day", "Free at district hospital; cashless under PM-JAY", ["Visit"], ["Doctor's note", "Reports", "Insurance card"], "Emergency: go straight to the casualty — no appointment needed.", null],
      ["day", "Day-care procedure", "🕑", "Cataract, dialysis, chemotherapy, minor surgery — home the same day.", "₹5,000–40,000", "Free at government hospitals", ["Visit"], ["Reports"], "", null],
      ["pkg", "Health check package", "📋", "Choose a package that fits your age and risks — more tests is not always better.", "₹1,500–6,000", "Free NCD screening (30+) at Arogya Mandir", ["Visit"], ["Earlier reports"], "", null]],
    bookF: [["sym", "Procedure / reason", "text"], ["pmjay", "PM-JAY or insurance", ["None", "PM-JAY card", "Private insurance", "Government employee scheme"]], ["est", "Need a written estimate first", ["Yes", "No"]]],
    doneF: [["dx", "Outcome / procedure done", "text"], ["bill", "Final bill (₹)", "num"], ["fu", "Follow-up in (days)", "num"]],
    facts: [["PM-JAY", PMJAY], ["Written estimate", "Ask for a written package estimate before admission; it should list what is excluded"], ["Your records", "You have a right to copies of your case papers and discharge summary"]],
    demo: [["Krishna Multispeciality Hospital", "Pune", "Baramati"]] };

  C.radio = { title: "Radiology & imaging", sub: "X-ray, ultrasound, CT and MRI — with preparation and digital reports", color: "#0369A1", icon: "🩻",
    types: ["img"], own: [0, 1, 2], extraT: ["hosp", "mc"], extraRx: /scan|imaging|diagnost|x-ray|xray|sonography|mri|ct /i,
    needs: [["xray", "X-ray", "🦴", "Quick, no preparation. Remove metal (chains, belts).", "₹200–600", "Free / low cost at district hospital", ["Visit"], ["Doctor's prescription"], "Pregnant? Tell the technician before any X-ray or CT."],
      ["usg", "Ultrasound (abdomen)", "🔊", "Usually 6 hours fasting; some scans need a full bladder — the centre will tell you.", "₹600–1,500", "Free / low cost at district hospital", ["Visit"], ["Doctor's prescription"], ""],
      ["obs", "Pregnancy scan", "🤰", "Part of free antenatal care. Finding or telling the baby's sex is a crime under the PC-PNDT Act.", "₹800–2,000", "Free under PMSMA / JSSK at government centres", ["Visit"], ["MCP card", "Prescription", "ID — Form F is filled for every pregnancy scan"], "Bleeding or pain in pregnancy: go to hospital, not a scan centre."],
      ["ct", "CT scan", "🌀", "Contrast CT needs a kidney test (creatinine) and fasting for 4 hours.", "₹2,000–6,000", "Low cost at district hospitals / medical colleges", ["Visit"], ["Prescription", "Creatinine report (contrast)", "Earlier films"], "Head injury with vomiting or drowsiness: go to the emergency room."],
      ["mri", "MRI", "🧲", "Takes 20–45 minutes; remove all metal. Tell the centre about pacemakers, implants or fear of closed spaces.", "₹3,500–9,000", "Low cost at medical colleges", ["Visit"], ["Prescription", "Implant card if any"], ""],
      ["mammo", "Mammography", "🎗️", "Best a week after the period; no powder or deodorant that day.", "₹1,000–2,500", "Free breast check at Arogya Mandir (30+)", ["Visit"], ["Prescription"], ""],
      ["echo", "ECG / Echo", "💓", "No preparation.", "₹200–2,000", "Free ECG at CHC / district hospital", ["Visit"], ["Prescription"], ""]],
    bookF: [["rx", "Doctor's prescription", ["I have it", "No — I need a doctor first"]], ["preg", "Could you be pregnant?", ["No", "Yes / not sure", "Not applicable"]], ["metal", "Pacemaker / metal implant", ["No", "Yes"]]],
    doneF: [["rep", "Findings", "text"], ["imp", "Impression", "text"], ["crit", "Critical finding — inform doctor now", ["No", "Yes"]]],
    facts: [["Prescription", "Scans are done on a doctor's prescription; the report goes back to that doctor"], ["PC-PNDT", "Sex determination of the foetus is a crime; every pregnancy scan is recorded on Form F"], ["Radiation", "Avoid repeat X-rays and CTs — carry earlier films so they are not repeated"]],
    demo: [["Baramati Imaging Centre", "Pune", "Baramati"]] };

  C.dental = { title: "Dental clinics", sub: "Toothache to braces — book, know the cost, keep records", color: "#0E7490", icon: "🦷",
    types: ["dental"], own: [0, 1, 2],
    needs: [["pain", "Toothache", "😖", "Rinse with warm salt water; do not keep tobacco or clove oil-soaked cotton for long.", "₹200–500 check-up", "Free dental OPD at CHC / district hospital", ["Visit"], [], "Swelling of face or difficulty swallowing: same day."],
      ["clean", "Cleaning (scaling)", "✨", "For bleeding gums and tartar; once a year.", "₹500–1,500", "Low cost at government dental OPD", ["Visit"], [], ""],
      ["fill", "Filling", "🦷", "Small cavities need only a filling — don't wait for pain.", "₹500–2,000 per tooth", "Low cost at government dental OPD", ["Visit"], [], ""],
      ["rct", "Root canal (RCT)", "🪥", "Usually 2–3 visits, then a cap.", "₹3,000–8,000 + cap", "Low cost at dental colleges / district hospital", ["Visit"], ["X-ray if taken"], ""],
      ["ext", "Tooth removal", "🦷", "Tell the dentist about blood thinners, diabetes or heart problems.", "₹500–3,000", "Free / low cost at government dental OPD", ["Visit"], ["List of medicines"], ""],
      ["kids", "Child's teeth / braces", "🧒", "First check by age 1; braces are usually planned at 11–14 years.", "₹300 check-up; braces ₹25,000+", "Free school dental screening", ["Visit"], [], ""],
      ["dent", "Dentures (elderly)", "👴", "Takes 3–5 visits.", "₹8,000–25,000", "Free dentures for elderly under some state schemes — ask the district hospital", ["Visit"], [], ""]],
    bookF: [["sym", "Which tooth / problem", "text"], ["med", "Blood thinners / diabetes / heart disease", ["No", "Yes"]]],
    doneF: [["dx", "Treatment done", "text"], ["next", "Next step", "text"], ["fu", "Next visit in (days)", "num"]],
    facts: [["Oral cancer check", "Any white/red patch or ulcer not healing in 2 weeks needs a check"], ["Sterile tools", "Instruments must be sterilised for every patient — it is fine to ask"], ["Programme", "National Oral Health Programme gives free screening at Arogya Mandirs"]],
    demo: [["Smile Dental Care", "Pune", "Baramati"]] };

  C.ayush = { title: "AYUSH", sub: "Ayurveda, Yoga, Unani, Siddha and Homoeopathy — registered practitioners", color: "#4D7C0F", icon: "🌿",
    types: ["ayush"], own: [0, 1, 2],
    needs: [["ayur", "Ayurveda", "🌿", "Chronic joint, digestive and lifestyle problems.", "₹200–600", "Free at government AYUSH dispensaries / AYUSH wings", ["Visit", "Video"], ["List of all medicines you take"], ""],
      ["pk", "Panchakarma", "💆", "A course of 7–21 days under supervision.", "₹1,500–4,000 per day", "Low cost at government Ayurveda hospitals", ["Visit"], ["Recent reports"], ""],
      ["yoga", "Yoga therapy", "🧘", "Back pain, stress, BP — learn from a trained instructor.", "₹500–2,000 per month", "Free yoga sessions at Arogya Mandirs", ["Visit", "Video"], [], ""],
      ["homeo", "Homoeopathy", "💧", "", "₹200–500", "Free at government homoeopathy dispensaries", ["Visit", "Video"], ["List of medicines"], ""],
      ["unani", "Unani", "🌱", "", "₹200–500", "Free at government Unani dispensaries", ["Visit"], ["List of medicines"], ""],
      ["siddha", "Siddha", "🍃", "", "₹200–500", "Free at government Siddha dispensaries", ["Visit"], ["List of medicines"], ""]],
    bookF: [["sym", "Main problem", "text"], ["allo", "Taking other (allopathic) medicines?", ["No", "Yes — I will continue them"]]],
    doneF: [["dx", "Assessment", "text"], ["rx", "Medicines / diet / yoga advised", "text"], ["fu", "Review in (days)", "num"]],
    facts: [["Do not stop", "Never stop insulin, BP, TB or HIV medicines without your doctor's advice"], ["Registered only", "Consult practitioners registered with the State AYUSH board; buy licensed medicines"], ["Tell both doctors", "Tell every doctor about all medicines and herbs you take"]],
    demo: [["Dhanvantari Ayurveda Clinic", "Pune", "Baramati"]] };

  C.physio = { title: "Physiotherapy & rehabilitation", sub: "Recover movement after stroke, injury or surgery — at a centre or at home", color: "#B45309", icon: "🦿",
    types: ["physio"], own: [0, 1, 2], extraT: ["hosp"], extraRx: /physio|rehab/i,
    needs: [["back", "Back or neck pain", "🧍", "Keep gently active; avoid long bed rest.", "₹300–700 per session", "Free / low cost at district hospital physiotherapy", ["Centre", "Home"], ["X-ray / MRI if done"], "Weakness of legs or loss of bladder control: see a doctor today."],
      ["stroke", "After stroke", "🧠", "Rehab works best when started early and done daily.", "₹400–900 per session", "District hospital rehab; NPHCE for elders", ["Centre", "Home"], ["Discharge summary"], ""],
      ["frac", "After fracture / surgery", "🦴", "Follow the surgeon's weight-bearing advice.", "₹400–900 per session", "District hospital physiotherapy", ["Centre", "Home"], ["Operation notes", "X-rays"], ""],
      ["knee", "Knee / joint pain", "🦵", "Strengthening exercises help most knee pain.", "₹300–700 per session", "District hospital physiotherapy", ["Centre", "Home"], [], ""],
      ["kid", "Child development (delayed walking)", "🧒", "Early therapy helps; also ask about the DEIC (District Early Intervention Centre).", "₹400–800 per session", "Free at DEIC under RBSK", ["Centre"], ["MCP card"], ""]],
    bookF: [["sym", "Problem", "text"], ["n", "Sessions advised", "num"], ["pain", "Pain now (0–10)", "num"]],
    doneF: [["sess", "Session number", "num"], ["pain", "Pain after (0–10)", "num"], ["ex", "Home exercises given", "text"]],
    sessions: true,
    facts: [["Home programme", "Doing the exercises at home every day matters as much as the sessions"], ["Assistive devices", "Walkers, wheelchairs and braces are given free to eligible people under ADIP / state schemes"], ["Qualified", "Look for a registered physiotherapist (BPT / MPT)"]],
    demo: [["Mobility Physiotherapy Centre", "Pune", "Baramati"], ["Rehab at Home Services", "Pune", "Baramati"]] };

  C.homecare = { title: "Home, palliative & elderly care", sub: "Nursing, attendants and comfort care at home", color: "#9F1239", icon: "🏠",
    types: [], own: [0, 1, 2], extraT: ["hosp"], extraRx: /home care|homecare|palliative|hospice/i,
    needs: [["nurse", "Nurse visit (injection, drip, dressing)", "💉", "Keep the prescription and medicines ready.", "₹300–800 per visit", "ANM / ASHA can help with dressings and follow-up; free at sub-centre", ["Home"], ["Prescription"], ""],
      ["attend", "Attendant / elder care", "🧓", "Daily help with bathing, feeding and moving.", "₹600–1,200 per 12-hour shift", "NPHCE home visits by ASHA / ANM for bed-ridden elders", ["Home"], [], ""],
      ["pall", "Palliative (comfort) care", "🕊️", "Pain and symptom control for serious illness; morphine is available on prescription.", "₹500–1,500 per visit", "Free home-based palliative care in many districts — ask the district hospital", ["Home"], ["Discharge summary", "Medicines list"], ""],
      ["sore", "Bedsore / catheter / tube care", "🛏️", "Turn the person every 2 hours; keep skin clean and dry.", "₹400–900 per visit", "ANM visit; district hospital palliative team", ["Home"], [], "Fever with a bedsore or blocked catheter: same day."],
      ["post", "After hospital discharge", "🏥", "Follow the discharge summary; book the review visit.", "₹400–900 per visit", "ASHA home visit", ["Home"], ["Discharge summary"], ""]],
    bookF: [["sym", "Who needs care and what", "text"], ["bed", "Bed-ridden?", ["No", "Yes"]], ["hrs", "Visits / hours needed", ["One visit", "Daily visit", "12-hour attendant", "24-hour attendant"]]],
    doneF: [["vit", "BP / pulse / temperature", "text"], ["care", "Care given", "text"], ["fu", "Next visit in (days)", "num"]],
    sessions: true,
    facts: [["Helplines", "Elderline 14567 for senior citizens"], ["Verified staff", "Ask for ID and nursing registration; never pay full advance"], ["Free help", "ASHAs and ANMs visit bed-ridden people; ask at the Arogya Mandir"]],
    demo: [["CareNest Home Nursing", "Pune", "Baramati"], ["Sahara Palliative Care Team", "Pune", "Baramati"]] };

  C.specialty = { title: "Specialty centres", sub: "Cancer, dialysis, heart (cath lab) and TB centres — and the free programme for each", color: "#BE123C", icon: "🏛️",
    types: ["dial", "cath"], own: [0, 1, 2], extraT: ["hosp", "mc"], extraRx: /cancer|onco|tata|kidney|nephro|heart|cardiac|chest|tb |tuberc/i,
    needs: [["cancer", "Cancer care", "🎗️", "Bring all biopsy and scan reports; ask about the tumour board.", "Varies widely — ask for a treatment plan with costs", "Free / subsidised at government cancer centres; PM-JAY covers cancer packages", ["Visit"], ["Biopsy report", "Scans"], "", /cancer|onco|tata/i, "npncd"],
      ["dial", "Dialysis", "🩸", "Register for regular slots; do not miss sessions.", "₹1,500–3,000 per session", "Free for BPL under PM National Dialysis Programme", ["Visit"], ["Nephrologist's advice", "Viral markers (HBsAg, HCV, HIV)"], "Breathless or very little urine: emergency.", /dialysis|kidney|nephro/i, "pmndp"],
      ["heart", "Heart (cath lab, angiography)", "❤️", "Angiography and stenting need a cardiologist's advice.", "₹15,000–2,50,000", "PM-JAY covers angioplasty packages; free at some government cath labs", ["Visit"], ["ECG", "Echo", "Troponin if done"], "Chest pain now: call 108 and go to a cath-lab hospital.", /heart|cardiac|cardio/i, null],
      ["tb", "TB / chest centre", "🫁", "Free TB tests and medicines; Ni-kshay Poshan support.", "—", "Free under NTEP", ["Visit"], ["Sputum report", "X-ray"], "", /tb |tuberc|chest/i, "ntep"]],
    bookF: [["sym", "Diagnosis / reason", "text"], ["pmjay", "PM-JAY or insurance", ["None", "PM-JAY card", "Private insurance"]]],
    doneF: [["dx", "Plan agreed", "text"], ["fu", "Next date in (days)", "num"]],
    facts: [["PM-JAY", PMJAY], ["Programmes", "Dialysis (PMNDP), TB (NTEP) and cancer screening (NP-NCD) are free government programmes"], ["Ask for a plan", "Get a written treatment plan and cost estimate before starting"]],
    demo: [["Baramati Kidney & Dialysis Centre", "Pune", "Baramati"]] };

  /* ============================== DATA ============================== */
  var CACHE = {};
  function providers(k) {
    if (CACHE[k]) return CACHE[k];
    var c = C[k], out = [], j = window.MH_DIR;
    function push(f, t, src, ph, i, dn) { out.push({ id: src + i, name: f[0], t: t, own: f[8], d: dn[f[2]] || "", area: f[3] || "", addr: f[4] || "", pin: f[5] || "", lat: f[6], lon: f[7], ph: ph || "", src: src === "m" ? "Registry" : "OpenStreetMap" }); }
    function take(t, name) { if (c.types.indexOf(t) >= 0) return true; if (c.extraT && c.extraT.indexOf(t) >= 0) return c.extraRx ? c.extraRx.test(name) : true; return false; }
    if (j) j.fac.forEach(function (f, i) { var t = j.tkeys[f[1]]; if (take(t, f[0]) && c.own.indexOf(f[8]) >= 0) push(f, t, "m", f[11], i, j.districts); });
    var st = (window.P && P.st && P.st !== "all") ? P.st : null, o = st ? (window.OSM_DIR || {})[st] : null;
    if (o) o.fac.forEach(function (f, i) { var t = TK[f[1]]; if (take(t, f[0]) && c.own.indexOf(f[8]) >= 0) push(f, t, "o", f[10], i, o.districts); });
    (c.demo || []).forEach(function (d, i) { out.unshift({ id: "demo-" + k + i, name: d[0], t: c.types[0] || "clinic", own: 1, d: d[1], area: d[2], addr: d[2], pin: "", lat: 18.15 + i * .01, lon: 74.58, ph: "", src: "Demo", demo: 1 }); });
    return (CACHE[k] = out);
  }
  function districts() { var j = window.MH_DIR; return j ? j.districts.slice() : []; }
  function bookings(k) { DB.bk = DB.bk || []; return DB.bk.filter(function (b) { return b.k === k; }); }
  function need(k, id) { return C[k].needs.filter(function (n) { return n[0] === id; })[0] || C[k].needs[0]; }
  function myCentre(k) { DB.me = DB.me || {}; return DB.me[k] || null; }
  function TL(b, by, txt) { b.ev = b.ev || []; b.ev.push({ d: T(), by: by, txt: txt }); }
  var SAMPLE_P = [["Sunita Jadhav", 34, "F"], ["Ramesh Pawar", 58, "M"], ["Kavita More", 27, "F"], ["Ganpat Shinde", 66, "M"], ["Rekha Kale", 45, "F"], ["Rahul Gaikwad", 19, "M"]];
  function seedDesk(k, prov) {
    var c = C[k], L = bookings(k); if (L.some(function (b) { return b.prov.id === prov.id && b.demo; })) return;
    SAMPLE_P.forEach(function (p, i) { var n = c.needs[i % c.needs.length], st = ["Requested", "Requested", "Confirmed", "Confirmed", "Done", "Requested"][i]; var b = { id: uid("b"), k: k, need: n[0], prov: { id: prov.id, name: prov.name, d: prov.d, ph: prov.ph }, date: st === "Done" ? addDays(-2) : addDays(i % 3), slot: SLOTS[i % SLOTS.length], mode: n[6][0], pt: p[0], age: p[1], sex: p[2], mob: "98xxxxx" + (310 + i), extra: { sym: n[1] }, status: st, ev: [], demo: 1, n: c.sessions ? 6 : 0, done: [] }; TL(b, "Citizen", "Requested: " + n[1]); if (st !== "Requested") TL(b, prov.name, "Confirmed for " + fmt(b.date) + " " + b.slot); if (st === "Done") { TL(b, prov.name, "Completed"); b.rating = 4; } DB.bk.push(b); });
    save();
  }
  function stc(s) { return s === "Done" ? "green" : s === "Confirmed" || s === "In progress" ? "blue" : s === "Requested" ? "amber" : "red"; }

  /* ============================== UI SHELL ============================== */
  var S = { k: "clinic", tab: "find", step: 0, f: {}, n: 20, sel: null, gps: null, dq: "", edit: null };
  function root() { var r = document.getElementById("pv-root"); if (!r) { r = document.createElement("div"); r.id = "pv-root"; r.innerHTML = '<div class="cn-shell" role="dialog"><header class="cn-top pv-top"><button class="cn-x0" data-v="close">←</button><div class="cn-top-t"><b></b><span></span></div><button class="cn-x0" data-v="close">✕</button></header><nav class="cn-tabs"></nav><div class="cn-body"></div></div>'; document.body.appendChild(r); r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput); } return r; }
  function card(h, c) { return '<div class="cn-card ' + (c || "") + '">' + h + "</div>"; }
  function kpi(n, t, c) { return '<div class="cn-kpi ' + (c || "") + '"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function pill(t, c) { return '<span class="cn-pill ' + (c || "") + '">' + esc(t) + "</span>"; }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value).trim()) : ""; }
  function toast(t) { [].forEach.call(document.querySelectorAll("#pv-root .cn-toast"), function (x) { x.remove(); }); var d = document.createElement("div"); d.className = "cn-toast"; d.textContent = t; root().appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function top() { var b = document.querySelector("#pv-root .cn-body"); if (b) b.scrollTop = 0; }
  function field(pre, f, v) { var id = pre + f[0]; if (Array.isArray(f[2])) return "<label>" + esc(f[1]) + '<select id="' + id + '">' + f[2].map(function (o) { return "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select></label>"; return "<label>" + esc(f[1]) + '<input id="' + id + '"' + (f[2] === "num" ? ' type="number" min="0"' : "") + ' value="' + esc(v || "") + '"></label>'; }

  function render() {
    var r = root(), c = C[S.k];
    r.querySelector(".pv-top").style.setProperty("background", c.color, "important");
    r.querySelector(".cn-top-t b").textContent = c.title; r.querySelector(".cn-top-t span").textContent = c.sub;
    var mine = bookings(S.k).filter(function (b) { return !b.demo; }).length;
    r.querySelector(".cn-tabs").innerHTML = [["find", "🔎 Find & book"], ["mine", "📋 My bookings" + (mine ? ' <span class="cn-dot">' + mine + "</span>" : "")], ["desk", "🏪 Provider desk"], ["ins", "📊 Insights"]].map(function (t) { return '<button class="' + (S.tab === t[0] ? "on" : "") + '" data-v="tab" data-t="' + t[0] + '">' + t[1] + "</button>"; }).join("") + '<span class="pg-sw"><label>Service <select data-v="ksel">' + Object.keys(C).map(function (k) { return '<option value="' + k + '"' + (S.k === k ? " selected" : "") + ">" + esc(C[k].title) + "</option>"; }).join("") + "</select></label></span>";
    if (!window.MH_DIR && !S._mh) { S._mh = 1; ensureMH().then(function () { CACHE = {}; render(); }); }
    var h = S.tab === "find" ? vFind(c) : S.tab === "mine" ? vMine(c) : S.tab === "desk" ? vDesk(c) : vIns(c);
    r.querySelector(".cn-body").innerHTML = '<div class="cn-in">' + h + "</div>";
  }

  /* ------------------------------ FIND & BOOK ------------------------------ */
  function vFind(c) {
    var f = S.f, steps = ["What you need", "What to expect & centres", "Book"];
    var head = '<div class="cn-obsteps">' + steps.map(function (s, i) { return '<span class="' + (i === S.step ? "on" : i < S.step ? "done" : "") + '">' + (i < S.step ? "✓" : i + 1) + "</span><small>" + s + "</small>"; }).join("") + "</div>";
    if (S.step === 0) {
      var ds = districts();
      return '<div class="cn-hero" style="background:linear-gradient(135deg,' + c.color + ',#1F2937)"><div class="cn-eye">' + c.icon + " " + esc(c.title) + '</div><h2>Tell us what you need — we\'ll show what to expect and the right centres</h2><p>Takes 30 seconds. Nothing is shared until you book.</p></div>' + head +
        '<div class="cn-ob">' + card('<div class="cn-sub">1. What do you need?</div><div class="pv-needs">' + c.needs.map(function (n) { return '<button class="pv-need' + (f.need === n[0] ? " on" : "") + '" data-v="need" data-id="' + n[0] + '"><i>' + n[2] + "</i>" + esc(n[1]) + "</button>"; }).join("") + "</div>" +
        '<div class="cn-sub">2. Where?</div><div class="cn-row2"><label>District<select id="pf-d"><option value="">Any district</option>' + ds.map(function (d) { return "<option" + (f.d === d ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") + '</select></label><label>Town / area / PIN (optional)<input id="pf-a" value="' + esc(f.a || "") + '" placeholder="e.g. Baramati or 413102"></label></div><div class="cn-acts"><button class="cn-ghost sm" data-v="gps">📍 Use my location ' + (S.gps ? "✓" : "") + "</button></div>" +
        '<div class="cn-sub">3. Preferences</div><div class="cn-row2"><label>Type of centre<select id="pf-o"><option value="">Any</option>' + c.own.map(function (o) { return '<option value="' + o + '"' + (String(f.o) === String(o) ? " selected" : "") + ">" + OWN[o] + "</option>"; }).join("") + '</select></label><label>When<select id="pf-w">' + ["Today", "This week", "Flexible"].map(function (w) { return "<option" + (f.w === w ? " selected" : "") + ">" + w + "</option>"; }).join("") + '</select></label><label>For<select id="pf-who">' + ["Myself", "Child", "Parent / elder", "Someone else"].map(function (w) { return "<option" + (f.who === w ? " selected" : "") + ">" + w + "</option>"; }).join("") + "</select></label></div>" +
        '<div class="cn-acts"><button class="cn-btn" data-v="go">Show what to expect & matching centres →</button></div>') + "</div>";
    }
    var n = need(S.k, f.need);
    if (S.step === 1) {
      var L = ranked(c, n);
      var exp = '<div class="pv-exp"><div><b>What happens</b><span>' + esc(n[3] || "The centre confirms a time; you get a booking ID.") + "</span></div><div><b>Indicative cost (private)</b><span>" + esc(n[4]) + ' <small>— varies; confirm with the centre</small></span></div><div class="free"><b>Free / low-cost option</b><span>' + esc(n[5]) + "</span></div><div><b>Carry</b><span>" + esc(["ID / ABHA card"].concat(n[7] || []).join(", ")) + "</span></div></div>";
      var prog = n[10] && typeof window.openProgramme === "function" ? '<button class="cn-ghost sm" data-v="prog" data-id="' + n[10] + '">Open the free government programme →</button>' : "";
      return head + '<div class="cn-row"><h2 class="cn-h2 m0">' + n[2] + " " + esc(n[1]) + '</h2><button class="cn-ghost sm" data-v="restart">✏️ Change</button></div>' + (n[8] ? '<div class="cn-alert red"><b>Warning:</b> ' + esc(n[8]) + "</div>" : "") + exp +
        '<div class="cn-acts">' + prog + (typeof window.openConsult === "function" && n[6].indexOf("Video") >= 0 ? '<button class="cn-ghost sm" data-v="video">🎥 Consult by video instead</button>' : "") + (typeof window.openAAM === "function" ? '<button class="cn-ghost sm" data-v="aam">🏥 Free token at my Arogya Mandir</button>' : "") + "</div>" +
        '<h2 class="cn-h2">Matching centres (' + L.length + ")</h2>" + (window.MH_DIR ? "" : '<div class="cn-mini">Loading the facility registry…</div>') +
        (L.length ? '<div class="cn-list">' + L.slice(0, S.n).map(function (p) { return provCard(p, true); }).join("") + "</div>" + (L.length > S.n ? '<div class="cn-acts"><button class="cn-ghost" data-v="more">Show more</button></div>' : "") : '<div class="cn-empty">No centre of this type in the registry for this area. Try "Any district", or use the free option above.</div>') +
        '<div class="cn-mini">Centres: facility registry and OpenStreetMap (names, addresses, phones as listed there). </div>';
    }
    var p = S.sel;
    var dt = []; for (var i = 0; i < 7; i++) dt.push(addDays(i));
    return head + card('<div class="cn-row"><div><div class="cn-eye dark">Booking</div><b class="cn-big">' + esc(p.name) + '</b><div class="cn-mini">' + esc([p.area, p.d].filter(Boolean).join(", ")) + " · " + n[2] + " " + esc(n[1]) + '</div></div><button class="cn-ghost sm" data-v="back1">← Back to centres</button></div>' +
      '<div class="cn-row2"><label>Date<select id="pb-dt">' + dt.map(function (d) { return '<option value="' + d + '">' + fmt(d) + (d === T() ? " (today)" : "") + "</option>"; }).join("") + '</select></label><label>Time<select id="pb-sl">' + SLOTS.map(function (s) { return "<option>" + s + "</option>"; }).join("") + '</select></label><label>Mode<select id="pb-m">' + n[6].map(function (m) { return "<option>" + m + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="cn-row2"><label>Patient name<input id="pb-pt" value="' + esc(DB.lastPt || "") + '"></label><label>Age<input id="pb-ag" type="number" min="0" value="' + esc(DB.lastAge || "") + '"></label><label>Sex<select id="pb-sx"><option>F</option><option>M</option><option>Other</option></select></label><label>Mobile<input id="pb-mb" type="tel" value="' + esc(DB.lastMob || "") + '"></label>' + c.bookF.map(function (x) { return field("pb-", x); }).join("") + "</div>" +
      '<label class="cn-chk"><input type="checkbox" id="pb-ok"> I agree to share these details with this centre for this booking</label><div class="cn-acts"><button class="cn-btn" data-v="book">Send booking request</button></div><div class="cn-mini">The centre confirms the time. Payment is made at the centre — never pay an agent in advance.</div>');
  }
  function ranked(c, n) {
    var f = S.f, a = (f.a || "").toLowerCase(), rx = n[9];
    return providers(S.k).filter(function (p) { return (!f.d || p.d === f.d || p.demo) && (f.o === "" || f.o == null || String(p.own) === String(f.o)); }).map(function (p) {
      var s = 0; if (p.demo) s += 50; if (a && ((p.area + " " + p.addr + " " + p.pin + " " + p.name).toLowerCase().indexOf(a) >= 0)) s += 40; if (rx && rx.test(p.name)) s += 30; if (p.ph) s += 5; if (p.own === 0) s += 3;
      if (S.gps && p.lat) { p.km = km(S.gps[0], S.gps[1], +p.lat, +p.lon); s += Math.max(0, 40 - p.km); } else p.km = null;
      return [s, p]; }).sort(function (x, y) { return y[0] - x[0]; }).map(function (x) { return x[1]; });
  }
  function pubInfo(p) { var m = (DB.me || {})[S.k]; if (!m || m.id !== p.id || !m.prices) return ""; var n = S.f.need ? need(S.k, S.f.need) : null, pr = n ? m.prices.filter(function (x) { return x[0] === n[1]; })[0] : null; return " " + (m.pmjay === "Yes" ? pill("PM-JAY cashless", "green") + " " : "") + '<div class="cn-mini">🕘 ' + esc(m.days || "") + ", " + esc(m.hours || "") + (pr && pr[1] ? " · Centre's price: <b>" + esc(pr[1]) + "</b>" : "") + "</div>"; }
  function provCard(p, book) { return '<div class="cn-fac"><div class="cn-fac-ic">' + C[S.k].icon + '</div><div class="cn-fac-b"><b>' + esc(p.name) + "</b><div class=\"cn-mini\">" + esc([p.area, p.d, p.pin].filter(Boolean).join(", ")) + (p.km != null ? " · " + p.km.toFixed(1) + " km" : "") + "</div>" + pill(OWN[p.own] || "—", p.own === 0 ? "green" : "") + " " + pill(p.src, p.demo ? "amber" : "") + pubInfo(p) + (p.ph ? ' <a class="cn-mini" href="tel:' + esc(p.ph) + '">📞 ' + esc(p.ph) + "</a>" : "") + '<div class="cn-acts">' + (book ? '<button class="cn-btn sm" data-v="pick" data-id="' + esc(p.id) + '">Book</button>' : '<button class="cn-btn sm" data-v="setme" data-id="' + esc(p.id) + '">This is my centre</button>') + '<a class="cn-ghost sm" target="_blank" rel="noopener" href="' + mapLink(p) + '">Directions</a></div></div></div>'; }

  /* ------------------------------ MY BOOKINGS ------------------------------ */
  function vMine(c) {
    var L = bookings(S.k).filter(function (b) { return !b.demo; }).slice().reverse();
    if (!L.length) return '<div class="cn-empty">No bookings yet.<div class="cn-acts" style="justify-content:center"><button class="cn-btn sm" data-v="tab" data-t="find">Find & book</button></div></div>';
    return '<h2 class="cn-h2 m0">My bookings</h2>' + L.map(function (b) {
      var n = need(S.k, b.need), steps = ["Requested", "Confirmed", "Done"], cur = b.status === "In progress" ? 1 : steps.indexOf(b.status);
      var res = b.result ? '<div class="pv-res"><b>From ' + esc(b.prov.name) + ":</b> " + C[S.k].doneF.map(function (f) { return b.result[f[0]] ? "<div><small>" + esc(f[1]) + ":</small> " + esc(b.result[f[0]]) + "</div>" : ""; }).join("") + (b.result.crit === "Yes" ? '<div class="cn-alert red">Critical finding — the centre has informed your doctor. Contact your doctor today.</div>' : "") + "</div>" : "";
      var sess = b.n ? '<div class="cn-mini">Sessions: ' + (b.done || []).length + " of " + b.n + '</div><div class="pv-bar"><i style="width:' + Math.round((b.done || []).length / b.n * 100) + '%"></i></div>' : "";
      return card('<div class="cn-row"><div><b>' + n[2] + " " + esc(n[1]) + "</b> · " + esc(b.pt) + '<div class="cn-mini">' + esc(b.prov.name) + " · " + fmt(b.date) + " " + esc(b.slot) + " · " + esc(b.mode) + " · ID " + short(b.id) + "</div></div>" + pill(b.status, stc(b.status)) + "</div>" +
        (cur >= 0 ? '<div class="pv-steps">' + steps.map(function (s, i) { return '<span class="' + (i <= cur ? "on" : "") + '">' + s + "</span>"; }).join("") + "</div>" : "") + (b.why ? '<div class="cn-alert amber">' + esc(b.why) + "</div>" : "") + sess + res +
        '<div class="cn-acts">' + (/Requested|Confirmed/.test(b.status) ? '<button class="cn-ghost sm" data-v="cancel" data-id="' + b.id + '">Cancel</button><button class="cn-ghost sm" data-v="resch" data-id="' + b.id + '">Move to tomorrow</button>' : "") + (b.status === "Done" && !b.rating ? [1, 2, 3, 4, 5].map(function (s) { return '<button class="cn-ghost sm" data-v="rate" data-id="' + b.id + '" data-s="' + s + '">' + s + "★</button>"; }).join("") : b.rating ? pill("You rated " + b.rating + "★", "blue") : "") + '<button class="cn-ghost sm" data-v="asprov" data-id="' + b.id + '">See it as the centre →</button></div>' +
        '<details class="cn-mini"><summary>Timeline</summary>' + (b.ev || []).map(function (e) { return "<div>" + fmt(e.d) + " · " + esc(e.by) + ": " + esc(e.txt) + "</div>"; }).join("") + "</details>");
    }).join("");
  }

  /* ------------------------------ PROVIDER DESK ------------------------------ */
  function vDesk(c) {
    var me = myCentre(S.k);
    if (!me) {
      var q = S.dq.toLowerCase(), L = providers(S.k).filter(function (p) { return !q || (p.name + " " + p.d + " " + p.area).toLowerCase().indexOf(q) >= 0; });
      return '<div class="cn-hero alt"><div class="cn-eye">Provider desk</div><h2>Run your ' + esc(c.title.toLowerCase()) + " bookings here</h2><p>Accept requests with a time, see today's list, record what was done, and keep your prices and timings visible to citizens.</p></div>" +
        '<div class="cn-filters"><input class="cn-in-q" data-v="dq" placeholder="Search your centre by name, district or area" value="' + esc(S.dq) + '"></div><div class="cn-list">' + L.slice(0, 12).map(function (p) { return provCard(p, false); }).join("") + "</div>";
    }
    var L = bookings(S.k).filter(function (b) { return b.prov.id === me.id; });
    var req = L.filter(function (b) { return b.status === "Requested"; }), tod = L.filter(function (b) { return (b.status === "Confirmed" || b.status === "In progress") && b.date <= T(); }), up = L.filter(function (b) { return b.status === "Confirmed" && b.date > T(); }), done = L.filter(function (b) { return b.status === "Done"; });
    var rt = done.filter(function (b) { return b.rating; }), avg = rt.length ? (rt.reduce(function (s, b) { return s + b.rating; }, 0) / rt.length).toFixed(1) : "—";
    var pr = me.prices || c.needs.map(function (n) { return [n[1], n[4].replace(/ .*$/, "")]; });
    function row(b, acts) { var n = need(S.k, b.need); return '<div class="cn-due p' + (b.status === "Requested" ? 1 : 0) + '"><div class="cn-fac-b"><b>' + esc(b.pt) + "</b> · " + esc(b.age) + " " + esc(b.sex) + " · " + n[2] + " " + esc(n[1]) + (b.demo ? "" : "") + '<div class="cn-mini">' + fmt(b.date) + " " + esc(b.slot) + " · " + esc(b.mode) + " · " + esc(b.mob) + (b.extra && b.extra.sym ? " · “" + esc(b.extra.sym) + "”" : "") + Object.keys(b.extra || {}).filter(function (x) { return x !== "sym" && b.extra[x]; }).map(function (x) { return " · " + esc(b.extra[x]); }).join("") + (b.n ? " · sessions " + (b.done || []).length + "/" + b.n : "") + "</div></div>" + acts + "</div>"; }
    var ed = S.edit ? (function () { var b = L.filter(function (x) { return x.id === S.edit; })[0]; if (!b) return ""; return card('<b>Record visit — ' + esc(b.pt) + '</b><div class="cn-row2">' + c.doneF.map(function (f) { return field("pd-", f); }).join("") + '</div><div class="cn-acts"><button class="cn-btn sm" data-v="savedone" data-id="' + b.id + '">' + (b.n ? "Save session" : "Save & mark done") + '</button><button class="cn-ghost sm" data-v="canedit">Cancel</button></div>', "pv-edit"); })() : "";
    return '<div class="cn-row"><div><div class="cn-eye dark">Provider desk</div><h2 class="cn-h2 m0">' + esc(me.name) + '</h2><div class="cn-mini">' + esc([me.area, me.d].filter(Boolean).join(", ")) + '</div></div><button class="cn-ghost sm" data-v="unsetme">Change centre</button></div>' +
      '<div class="cn-kpis">' + kpi(req.length, "New requests", req.length ? "warn" : "") + kpi(tod.length, "Today / due") + kpi(up.length, "Upcoming") + kpi(done.length, "Completed") + kpi(avg, "Average rating") + "</div>" + ed +
      '<h2 class="cn-h2">New requests</h2>' + (req.length ? req.map(function (b) { return row(b, '<div class="cn-acts"><select id="sl-' + b.id + '">' + SLOTS.map(function (s) { return "<option" + (s === b.slot ? " selected" : "") + ">" + s + "</option>"; }).join("") + '</select><button class="cn-btn sm" data-v="accept" data-id="' + b.id + '">Accept</button><select id="dr-' + b.id + '"><option>Fully booked that day</option><option>Service not available here</option><option>Needs a doctor\'s prescription first</option><option>Please go to the emergency room</option></select><button class="cn-ghost sm" data-v="decline" data-id="' + b.id + '">Decline</button></div>'); }).join("") : '<div class="cn-empty">No new requests.</div>') +
      '<h2 class="cn-h2">Today\'s list</h2>' + (tod.length ? tod.map(function (b) { return row(b, '<div class="cn-acts"><button class="cn-btn sm" data-v="done" data-id="' + b.id + '">' + (b.n ? "Record session" : "Record & complete") + '</button><button class="cn-ghost sm" data-v="noshow" data-id="' + b.id + '">No-show</button></div>'); }).join("") : '<div class="cn-empty">Nobody due today.</div>') +
      (up.length ? '<h2 class="cn-h2">Upcoming</h2>' + up.map(function (b) { return row(b, ""); }).join("") : "") +
      '<h2 class="cn-h2">Prices & timings shown to citizens</h2>' + card('<div class="cn-tbl"><table><tr><th>Service</th><th>Your charge (₹)</th></tr>' + pr.map(function (x, i) { return "<tr><td>" + esc(x[0]) + '</td><td><input id="pp-' + i + '" value="' + esc(x[1]) + '"></td></tr>'; }).join("") + '</table></div><div class="cn-row2"><label>Open days<input id="pt-d" value="' + esc(me.days || "Mon–Sat") + '"></label><label>Hours<input id="pt-h" value="' + esc(me.hours || "9 am – 7 pm") + '"></label><label>PM-JAY empanelled<select id="pt-j"><option' + (me.pmjay === "No" ? " selected" : "") + ">No</option><option" + (me.pmjay === "Yes" ? " selected" : "") + '>Yes</option></select></label></div><div class="cn-acts"><button class="cn-btn sm" data-v="saveprice">Save</button></div><div class="cn-mini">Clear prices build trust. Keep them the same as what you charge at the counter.</div>');
  }

  /* ------------------------------ INSIGHTS ------------------------------ */
  function vIns(c) {
    var P = providers(S.k).filter(function (p) { return !p.demo; }), by = {};
    P.forEach(function (p) { var d = p.d || "Unknown"; by[d] = by[d] || [0, 0, 0]; by[d][p.own === 0 ? 0 : 1]++; if (p.ph) by[d][2]++; });
    var rows = Object.keys(by).sort(function (a, b) { return (by[b][0] + by[b][1]) - (by[a][0] + by[a][1]); });
    var B = bookings(S.k), dem = c.needs.map(function (n) { return [n, B.filter(function (b) { return b.need === n[0]; }).length]; }), mx = Math.max.apply(null, dem.map(function (d) { return d[1]; }).concat([1]));
    var pend = B.filter(function (b) { return b.status === "Requested" && days(b.ev && b.ev[0] ? b.ev[0].d : T(), T()) >= 2; }).length, dec = B.filter(function (b) { return b.status === "Declined"; }).length;
    var low = districts().filter(function (d) { return !by[d]; });
    return '<div class="cn-eye dark">District / state view</div><h2 class="cn-h2 m0">' + esc(c.title) + " — access and demand</h2>" +
      '<div class="cn-kpis">' + kpi(P.length, "Centres in registry") + kpi(P.filter(function (p) { return p.own === 0; }).length, "Government") + kpi(rows.length, "Districts covered") + kpi(low.length, "Districts with none", low.length ? "bad" : "") + kpi(B.length, "Bookings") + kpi(pend, "Waiting 2+ days", pend ? "warn" : "") + kpi(dec, "Declined", dec ? "warn" : "") + "</div>" +
      '<h2 class="cn-h2">Demand by need</h2><div class="pg-casc">' + dem.map(function (d) { return "<div><span>" + d[0][2] + " " + esc(d[0][1]) + '</span><i style="width:' + Math.max(2, Math.round(d[1] / mx * 100)) + '%"></i><b>' + d[1] + "</b></div>"; }).join("") + "</div>" +
      (low.length ? '<div class="cn-alert amber"><b>No centre listed in:</b> ' + esc(low.join(", ")) + ". Plan outreach camps or tele-services here, or check whether the registry is incomplete.</div>" : "") +
      '<h2 class="cn-h2">Centres by district</h2><div class="cn-tbl"><table><tr><th>District</th><th>Government</th><th>Private / trust</th><th>With phone listed</th></tr>' + rows.map(function (d) { return "<tr><td><b>" + esc(d) + "</b></td><td>" + by[d][0] + "</td><td>" + by[d][1] + "</td><td>" + by[d][2] + "</td></tr>"; }).join("") + "</table></div>" +
      '<div class="cn-acts"><button class="cn-ghost" data-v="csv">⬇️ Download (CSV)</button></div><div class="cn-mini">Centres from the facility registry' + (window.MH_DIR ? " (" + esc(window.MH_DIR.src || "Maharashtra") + ")" : "") + " and OpenStreetMap. Bookings are saved in this browser.</div>";
  }

  /* ------------------------------ EVENTS ------------------------------ */
  function find(id) { return (DB.bk || []).filter(function (b) { return b.id === id; })[0]; }
  function readForm() { S.f.d = val("pf-d"); S.f.a = val("pf-a"); S.f.o = val("pf-o"); S.f.w = val("pf-w"); S.f.who = val("pf-who"); }
  function onClick(e) {
    var t = e.target.closest("[data-v]"); if (!t) return;
    if ((t.tagName === "SELECT" || t.tagName === "INPUT")) return;
    var a = t.getAttribute("data-v"), id = t.getAttribute("data-id"), c = C[S.k];
    if (a === "close") return close();
    if (a === "tab") { S.tab = t.getAttribute("data-t"); S.edit = null; render(); return top(); }
    if (a === "need") { readForm(); S.f.need = id; return render(); }
    if (a === "gps") { readForm(); if (!navigator.geolocation) return toast("Location not available on this device."); navigator.geolocation.getCurrentPosition(function (p) { S.gps = [p.coords.latitude, p.coords.longitude]; render(); toast("Location set — nearest centres first."); }, function () { toast("Could not get location; choose a district instead."); }); return; }
    if (a === "go") { readForm(); if (!S.f.need) return toast("Choose what you need."); DB.pref = DB.pref || {}; DB.pref[S.k] = S.f; save(); S.step = 1; S.n = 20; render(); return top(); }
    if (a === "restart") { S.step = 0; render(); return top(); }
    if (a === "more") { S.n += 20; return render(); }
    if (a === "prog") { close(); window.openProgramme(id, "me"); return; }
    if (a === "video") { close(); window.openConsult("new"); return; }
    if (a === "aam") { close(); window.openAAM("token"); return; }
    if (a === "pick") { S.sel = providers(S.k).filter(function (p) { return p.id === id; })[0]; S.step = 2; render(); return top(); }
    if (a === "back1") { S.step = 1; render(); return top(); }
    if (a === "book") {
      if (!val("pb-pt")) return toast("Write the patient's name."); if (!/^\d{10}$/.test(val("pb-mb").replace(/\D/g, ""))) return toast("Give a 10-digit mobile number."); if (!val("pb-ok")) return toast("Please tick the consent box.");
      if (S.k === "radio" && val("pb-rx") === "No — I need a doctor first") return toast("Scans need a doctor's prescription — book a doctor or video consult first.");
      var n = need(S.k, S.f.need), p = S.sel, ex = {}; c.bookF.forEach(function (f) { ex[f[0]] = val("pb-" + f[0]); });
      var b = { id: uid("b"), k: S.k, need: n[0], prov: { id: p.id, name: p.name, d: p.d, ph: p.ph }, date: val("pb-dt"), slot: val("pb-sl"), mode: val("pb-m"), pt: val("pb-pt"), age: val("pb-ag"), sex: val("pb-sx"), mob: val("pb-mb"), extra: ex, status: "Requested", ev: [], n: c.sessions ? (+ex.n || (S.k === "homecare" ? 7 : 6)) : 0, done: [] };
      TL(b, "You", "Requested " + n[1] + " for " + fmt(b.date) + " " + b.slot); if (S.k === "radio" && /xray|ct/.test(n[0]) && ex.preg === "Yes / not sure") TL(b, "System", "Possible pregnancy flagged — the centre will check before any X-ray / CT"); DB.bk = DB.bk || []; DB.bk.push(b); DB.lastPt = b.pt; DB.lastAge = b.age; DB.lastMob = b.mob; save();
      S.step = 0; S.tab = "mine"; render(); top(); return toast("Request sent to " + p.name + ". Booking ID " + short(b.id) + ".");
    }
    var b = id ? find(id) : null;
    if (a === "cancel") { b.status = "Cancelled"; TL(b, "You", "Cancelled"); save(); render(); return toast("Booking cancelled."); }
    if (a === "resch") { b.date = addDays(1); b.status = "Requested"; TL(b, "You", "Asked to move to " + fmt(b.date)); save(); render(); return toast("Asked the centre to move it to tomorrow."); }
    if (a === "rate") { b.rating = +t.getAttribute("data-s"); TL(b, "You", "Rated " + b.rating + "★"); save(); render(); return toast("Thank you for rating."); }
    if (a === "asprov") { var pv = providers(S.k).filter(function (p) { return p.id === b.prov.id; })[0] || { id: b.prov.id, name: b.prov.name, d: b.prov.d }; DB.me = DB.me || {}; DB.me[S.k] = { id: pv.id, name: pv.name, d: pv.d, area: pv.area }; seedDesk(S.k, pv); save(); S.tab = "desk"; render(); return top(); }
    if (a === "setme") { var pp = providers(S.k).filter(function (p) { return p.id === id; })[0]; DB.me = DB.me || {}; DB.me[S.k] = { id: pp.id, name: pp.name, d: pp.d, area: pp.area }; seedDesk(S.k, pp); save(); render(); return top(); }
    if (a === "unsetme") { delete DB.me[S.k]; save(); return render(); }
    if (a === "accept") { b.slot = val("sl-" + id); b.status = "Confirmed"; TL(b, b.prov.name, "Confirmed for " + fmt(b.date) + " " + b.slot); save(); render(); return toast("Confirmed — the citizen gets an SMS with the time."); }
    if (a === "decline") { b.status = "Declined"; b.why = "The centre could not take this booking: " + val("dr-" + id) + ". Please choose another centre."; TL(b, b.prov.name, "Declined: " + val("dr-" + id)); save(); render(); return toast("Declined with reason; citizen informed."); }
    if (a === "noshow") { b.status = "No-show"; TL(b, b.prov.name, "Marked no-show"); save(); return render(); }
    if (a === "done") { S.edit = id; render(); var ed = document.querySelector("#pv-root .pv-edit"); if (ed) ed.scrollIntoView({ block: "center" }); return; }
    if (a === "canedit") { S.edit = null; return render(); }
    if (a === "savedone") {
      var r = {}; c.doneF.forEach(function (f) { r[f[0]] = val("pd-" + f[0]); }); b.result = r;
      if (b.n) { b.done = (b.done || []).concat(T()); b.status = b.done.length >= b.n ? "Done" : "In progress"; TL(b, b.prov.name, "Session " + b.done.length + " of " + b.n + (r.pain ? " · pain " + r.pain + "/10" : "")); if (b.status === "In progress") b.date = addDays(1); }
      else { b.status = "Done"; TL(b, b.prov.name, "Completed" + (r.dx ? ": " + r.dx : r.imp ? ": " + r.imp : "")); }
      if (r.crit === "Yes") TL(b, b.prov.name, "Critical finding — referring doctor informed");
      if (+r.fu > 0) TL(b, b.prov.name, "Follow-up advised in " + r.fu + " days");
      S.edit = null; save(); render(); return toast(b.status === "Done" ? "Completed — result shared with the citizen." : "Session saved (" + b.done.length + "/" + b.n + ").");
    }
    if (a === "saveprice") { var me = myCentre(S.k), pr = c.needs.map(function (n, i) { return [n[1], val("pp-" + i)]; }); me.prices = pr; me.days = val("pt-d"); me.hours = val("pt-h"); me.pmjay = val("pt-j"); save(); render(); return toast("Prices and timings saved."); }
    if (a === "csv") { var rows = [["District", "Centre", "Type", "Ownership", "Area", "PIN", "Phone", "Source"]].concat(providers(S.k).filter(function (p) { return !p.demo; }).map(function (p) { return [p.d, p.name, p.t, OWN[p.own], p.area, p.pin, p.ph, p.src]; })); try { var bl = new Blob([rows.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"'; }).join(","); }).join("\n")], { type: "text/csv" }), u = URL.createObjectURL(bl), l = document.createElement("a"); l.href = u; l.download = S.k + "-centres.csv"; document.body.appendChild(l); l.click(); l.remove(); } catch (x) {} return toast("CSV downloaded."); }
  }
  function onChange(e) { var t = e.target; if (t.getAttribute("data-v") === "ksel") { S.k = t.value; S.step = 0; S.f = (DB.pref || {})[S.k] ? JSON.parse(JSON.stringify(DB.pref[S.k])) : {}; S.edit = null; S.dq = ""; render(); return top(); } }
  function onInput(e) { var t = e.target; if (t.getAttribute("data-v") === "dq") { S.dq = t.value; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var p = t.selectionStart; render(); var n = document.querySelector('#pv-root [data-v="dq"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} } }, 300); } }

  function open(k, tab) { DB = load(); S.k = C[k] ? k : "clinic"; S.tab = tab || "find"; S.step = 0; S.f = (DB.pref || {})[S.k] ? JSON.parse(JSON.stringify(DB.pref[S.k])) : {}; S.edit = null; S.dq = ""; var r = root(); [].forEach.call(r.querySelectorAll(".cn-toast"), function (x) { x.remove(); }); r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); top(); }
  function close() { var r = document.getElementById("pv-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openProvider = open;
  document.addEventListener("keydown", function (e) { var r = document.getElementById("pv-root"); if (e.key === "Escape" && r && r.classList.contains("on")) close(); });

  var css = document.createElement("style");
  css.textContent = [
    "#pv-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#pv-root.on{display:flex;justify-content:center}",
    "#pv-root h2{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important}#pv-root .cn-hero h2{color:#fff!important;margin:4px 0 6px;font-size:24px}#pv-root .cn-h2{color:#14213D!important;font-size:18px;margin:20px 0 10px}#pv-root .cn-h2.m0{margin:2px 0}",
    "#pv-root input,#pv-root select,#pv-root textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D;max-width:100%}",
    "#pv-root .cn-btn{display:inline-block;background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important;border-radius:12px;padding:11px 18px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#pv-root .cn-btn.sm{padding:8px 13px;font-size:13.5px}",
    "#pv-root .cn-ghost{display:inline-block;background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important;border-radius:10px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}#pv-root .cn-ghost.sm{padding:5px 9px;font-size:12.5px}",
    "#pv-root .cn-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}",
    "#pv-root .pg-sw{margin-left:auto;display:flex;gap:4px;align-items:center;padding-bottom:4px;font-size:13px;color:#4A5A75}#pv-root .pg-sw select{margin-left:6px;font-weight:700}",
    ".pv-needs{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}#pv-root .pv-need{display:flex;align-items:center;gap:8px;text-align:left;background:#fff!important;color:#14213D!important;border:1px solid #D7E0EC!important;border-radius:12px;padding:10px 12px;font:600 14px inherit;font-family:inherit;cursor:pointer}#pv-root .pv-need i{font-style:normal;font-size:20px}#pv-root .pv-need.on{border:2px solid #1F2937!important;background:#F3F4F6!important}",
    ".pv-exp{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:10px 0}.pv-exp div{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px}.pv-exp div.free{background:#ECFDF5;border-color:#A7F3D0}.pv-exp b{display:block;margin-bottom:3px}.pv-exp span{font-size:13.5px;color:#334155}.pv-exp small{color:#64748B}",
    ".pv-steps{display:flex;gap:4px;margin:8px 0}.pv-steps span{flex:1;text-align:center;font-size:12px;padding:5px;border-radius:8px;background:#F1F5F9;color:#64748B}.pv-steps span.on{background:#DCFCE7;color:#166534;font-weight:700}",
    ".pv-bar{height:8px;background:#E5E7EB;border-radius:6px;overflow:hidden;margin:4px 0}.pv-bar i{display:block;height:100%;background:#0F766E}.pv-res{background:#F8FAFC;border:1px solid #E3E9F2;border-radius:10px;padding:10px;margin:8px 0;font-size:13.5px}.pv-res small{color:#64748B}",
    ".pg-casc{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 14px}.pg-casc div{display:grid;grid-template-columns:200px 1fr 50px;gap:10px;align-items:center;margin:5px 0;font-size:13.5px}.pg-casc i{display:block;height:16px;border-radius:5px;background:#0E7490}.pg-casc b{text-align:right}",
    "@media(max-width:700px){#pv-root .pg-sw{margin-left:0}.pg-casc div{grid-template-columns:120px 1fr 40px}}"
  ].join("");
  document.head.appendChild(css);

  var HOOK = [[/^Clinics & GPs$/i, "clinic", "🩺  Open Clinics: tell us your need, see costs, book & track  →"], [/^Doctors & specialists$/i, "doctors", "👩‍⚕️  Open Doctors: find the right specialist & book  →"], [/^Private hospitals/i, "pvthosp", "🏨  Open Private hospitals: estimates, PM-JAY & admission  →"], [/^Radiology/i, "radio", "🩻  Open Imaging: X-ray, scans, preparation & reports  →"], [/^Dental clinics$/i, "dental", "🦷  Open Dental: costs, booking & treatment record  →"], [/^AYUSH hospitals/i, "ayush", "🌿  Open AYUSH: registered practitioners & booking  →"], [/^Physiotherapy/i, "physio", "🦿  Open Physiotherapy: centre / home sessions & progress  →"], [/^Home, palliative/i, "homecare", "🏠  Open Home care: nurse, attendant & palliative visits  →"], [/^Specialty centres$/i, "specialty", "🏛️  Open Specialty centres: cancer, dialysis, heart & TB  →"]];
  function inject() { var hs = document.querySelectorAll("h1,h2,h3"); for (var i = 0; i < hs.length; i++) { var tx = hs[i].textContent.trim(), h = null; HOOK.forEach(function (x) { if (x[0].test(tx)) h = x; }); if (h && !hs[i].closest("#pv-root") && hs[i].parentElement && !hs[i].parentElement.querySelector(".pv-launch")) { var b = document.createElement("button"); b.className = "cn-launch pv-launch"; b.textContent = h[2]; b.setAttribute("data-k", h[1]); b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(this.getAttribute("data-k")); }); (hs[i].nextElementSibling || hs[i]).insertAdjacentElement("afterend", b); } } }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; inject(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  inject();
})();
