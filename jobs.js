/* ============================================================================
   Jobs & Livelihood module  (service key: jobs — "AI-based Jobs").  Self-contained full-screen module, opened from the
   service tiles or the launch button on the service dashboard.

   Four parts:
   1. Find a job   — real notifications (with source + date) + jobs posted by
                     employers on this portal, filters made for rural users,
                     save, apply, track, reminders, WhatsApp share.
   2. Employers    — register, dashboard, post a requirement, applicant
                     pipeline, interview scheduling, CSV export.
   3. My resume    — step form, two templates, live preview, print / PDF / Word.
   4. Live sources — official job portals and newspaper (Employment News) links
                     and live news searches that always show the newest jobs.

   Storage: localStorage key "bh-jobs-v1" (this browser only). Real
   notifications are a dated snapshot; they close automatically after the
   last date. Always confirm with the official notification before applying.
   ========================================================================== */
(function () {
  "use strict";
  if (window.__bhJobs) return; window.__bhJobs = 1;

  /* ------------------------------ helpers -------------------------------- */
  var KEY = "bh-jobs-v1";
  var SNAP = "15 Dec 2026";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  var DB = load();
  DB.jobs = DB.jobs || []; DB.apps = DB.apps || []; DB.saved = DB.saved || [];
  DB.resume = DB.resume || null; DB.emp = DB.emp || null; DB.alert = DB.alert || null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid() { return "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function ymd(d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function daysLeft(iso) { if (!iso) return null; var d = new Date(iso + "T23:59:59"); return Math.ceil((d - today()) / 864e5) - 1; }
  function fmtDate(iso) { if (!iso) return "—"; var d = new Date(iso + "T00:00:00"); return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function rupee(n) { return n ? "₹" + Number(n).toLocaleString("en-IN") : ""; }
  function pay(j) { if (j.payText) return j.payText; if (j.payMin && j.payMax) return rupee(j.payMin) + " – " + rupee(j.payMax) + " / month"; if (j.payMin) return "From " + rupee(j.payMin) + " / month"; return "As per notification"; }

  /* ------------------------------- data ---------------------------------- */
  var CATS = [
    { k: "all", t: "All jobs", i: "🗂️" },
    { k: "doctor", t: "Doctors", i: "🩺" },
    { k: "nursing", t: "Nursing & ANM", i: "👩‍⚕️" },
    { k: "asha", t: "ASHA / community", i: "🏡" },
    { k: "lab", t: "Lab, X-ray & pharmacy", i: "🧪" },
    { k: "para", t: "Paramedic & therapy", i: "🚑" },
    { k: "admin", t: "Office, data & IT", i: "💻" },
    { k: "support", t: "Support staff", i: "🧹" },
    { k: "local", t: "Other local jobs", i: "🛠️" }
  ];
  var QUALS = ["Below 10th", "10th pass", "12th pass", "ITI / certificate", "Diploma (GNM, DMLT, D.Pharm…)", "Graduate (B.Sc Nursing, B.Pharm, BA…)", "MBBS / BDS / BAMS", "Post-graduate (MD/MS/MDS…)"];
  var STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];

  // Real notifications, collected from public job-notice pages on 15 Dec 2026.
  // Source = page where the notice was reported; always confirm on the official notice.
  var REAL = [
    { id: "r1", src: "real", title: "Nursing & laboratory posts (contract)", org: "Office of the District Health & Family Welfare Officer, Chikkaballapur", state: "Karnataka", district: "Chikkaballapur", cat: "nursing", vac: 28, sector: "Government", type: "Contract", area: "Rural & urban", mode: "Online (Google Form)", open: "2026-12-14", last: "2026-12-19", note: "Apply by 4:00 PM. Original document verification on 21 Dec 2026, 11:00 AM.", qual: "As per post (nursing / lab qualification)", source: "PlacementStore", url: "https://www.placementstore.com/chikkaballapur-health-department-recruitment-2026-online-form-for-28-nursing-lab-posts/" },
    { id: "r2", src: "real", title: "Staff Nurse, ANM (UHN), Pharmacist, Lab Technician, Health Inspector, DEO, Medical Officer, MPHW", org: "District Health Society, Chengalpattu (NHM)", state: "Tamil Nadu", district: "Chengalpattu", cat: "nursing", cats: ["nursing", "lab", "admin", "doctor", "support"], vac: 113, sector: "Government", type: "Contract", area: "Rural & urban", mode: "Offline (by post / in person)", open: "2026-12-10", last: "2026-12-19", note: "Application must reach the District Health Society by the last date.", qual: "As per post", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/chengalpattu-dhs-recruitment-2026-deo-lab-technician-3090085" },
    { id: "r3", src: "real", title: "DEO, Health Inspector Gr-II, ANM, Lab Technician, ECHO Technician, Radiographer, Therapeutic Assistant, MPHW, Security, Sanitary Worker", org: "District Health Society, Tiruvannamalai (NHM)", state: "Tamil Nadu", district: "Tiruvannamalai", cat: "lab", cats: ["lab", "nursing", "admin", "para", "support"], vac: 27, sector: "Government", type: "Temporary contract", area: "Rural & urban", mode: "Offline (by post / in person)", open: "2026-12-12", last: "2026-12-23", payText: "₹11,000 – ₹17,500 / month (by post)", note: "Deliver to the District Health Office, Tiruvannamalai by 5:00 PM on the last date.", qual: "As per post", source: "RojgarPulse", url: "https://www.rojgarpulse.in/jobs/dhs-tiruvannamalai-nhm-27-2026" },
    { id: "r4", src: "real", title: "Medical & Health Officer, Staff Nurse, ANM", org: "District Medical & Health Officer, West Jaintia Hills, Jowai", state: "Meghalaya", district: "West Jaintia Hills", cat: "nursing", cats: ["nursing", "doctor"], vac: 16, sector: "Government", type: "Contract", area: "Rural", mode: "Offline (by post / in person)", last: "2026-12-15", note: "Offline applications accepted till the last date.", qual: "As per post", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/dm-ho-recruitment-2026-staff-nurse-anm-3088675" },
    { id: "r5", src: "real", title: "Nurse, Nursing Assistant, Maternity Assistant, Radiographer, Lab Technician, Dialysis Technician, Emergency Care Technician, Physiotherapist", org: "NLC India Ltd, Neyveli (Advt. 09/2026)", state: "Tamil Nadu", district: "Cuddalore (Neyveli)", cat: "para", cats: ["para", "nursing", "lab"], vac: 56, sector: "Public sector (PSU)", type: "As per notification", area: "Urban", mode: "Online at nlcindia.in", open: "2026-12-05", last: "2027-01-04", note: "Online form closes at 5:00 PM on the last date.", qual: "As per post", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/nlc-nurse-and-paramedics-recruitment-2027-3087920" },
    { id: "r6", src: "real", title: "Staff Nurse, Pharmacist, Lab Assistant, Radiographer, Dresser", org: "Banaras Locomotive Works (Indian Railways), Varanasi", state: "Uttar Pradesh", district: "Varanasi", cat: "nursing", cats: ["nursing", "lab", "para"], vac: 16, sector: "Central Government", type: "As per notification", area: "Urban", mode: "Offline (by post)", last: "2027-01-04", note: "Filled form must reach BLW on or before the last date.", qual: "As per post", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/blw-recruitment-2026-staff-nurse-pharmacist-lab-assistant-3090399" },
    { id: "r7", src: "real", title: "Senior Resident (Non-DM/MCh), 30 departments", org: "AIIMS Rajkot (Advt. AIIMS/RJT/AS/SR/R-4/2026/4277)", state: "Gujarat", district: "Rajkot", cat: "doctor", vac: 98, sector: "Central Government", type: "Residency (tenure)", area: "Urban", mode: "Online", open: "2026-12-01", last: "2027-01-11", note: "Online form closes at 4:00 PM on the last date.", qual: "MD / MS / DNB in the department", source: "SahiSarkariJobs", url: "https://www.sahisarkarijobs.in/job/aiims-rajkot-senior-resident-recruitment-2026-3/" },
    { id: "r8", src: "real", title: "Senior Resident (Non-Academic)", org: "AIIMS Bhubaneswar", state: "Odisha", district: "Khordha (Bhubaneswar)", cat: "doctor", vac: 87, sector: "Central Government", type: "Residency (tenure)", area: "Urban", mode: "Online", open: "2026-12-21", last: "2027-01-04", note: "Applications open 21 Dec 2026. Upper age limit 45 years.", qual: "PG degree / diploma in the department", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/aiims-bhubaneswar-senior-resident-recruitment-2026-apply-online-for-87-posts-3089722" },
    { id: "r9", src: "real", title: "Senior Resident (Non-Academic)", org: "AIIMS Bibinagar, Hyderabad", state: "Telangana", district: "Yadadri Bhuvanagiri", cat: "doctor", vac: 10, sector: "Central Government", type: "Residency (tenure)", area: "Urban", mode: "Online (Google Form)", open: "2026-12-04", last: "2026-12-17", note: "Form open till 5:00 PM on the last date.", qual: "PG degree / diploma in the department", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/aiims-bibinagar-senior-resident-recruitment-2026-apply-online-for-10-posts-3087986" },
    { id: "r10", src: "real", title: "Senior Resident & Senior Demonstrator", org: "AIIMS Bibinagar (Advt. AIIMS/BBN/REG/SR(NA)/2026/2738)", state: "Telangana", district: "Yadadri Bhuvanagiri", cat: "doctor", vac: 63, sector: "Central Government", type: "Residency (tenure)", area: "Urban", mode: "Online", open: "2026-11-23", last: "2026-12-23", note: "Senior Demonstrator posts are for non-medical candidates (Anatomy, Biochemistry). Upper age 45.", qual: "PG (medical) / M.Sc + PhD (non-medical)", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/aiims-bibinagar-recruitment-2026-apply-online-for-63-senior-resident-and-senior-demonstrator-posts-3087977" },
    { id: "r11", src: "real", title: "Full-time / Part-time Specialist & Senior Resident (walk-in)", org: "ESIC Hospital, Kolhapur", state: "Maharashtra", district: "Kolhapur", cat: "doctor", vac: 22, sector: "Central Government", type: "Contract", area: "Urban", mode: "Walk-in interview", walkin: "2026-12-16", last: "2026-12-16", payText: "Basic ₹56,100 – ₹67,700 / month + allowances", note: "Bring original documents to the walk-in interview.", qual: "MBBS + PG degree / diploma and experience", source: "Sakshi Education", url: "https://education.sakshi.com/en/jobs/education-news/esic-hospital-kolhapur-recruitment-2026-notification-released-22-specialist-and-senior-resident-posts-203600" },
    { id: "r12", src: "real", title: "Professor, Associate / Assistant Professor, Senior Resident (walk-in)", org: "ESIC Medical College & Hospital, Indore", state: "Madhya Pradesh", district: "Indore", cat: "doctor", vac: 77, sector: "Central Government", type: "Contract", area: "Urban", mode: "Email application + walk-in", walkin: "2026-12-22", last: "2026-12-19", note: "Email the application by 19 Dec; walk-in on 22 Dec 2026, report by 9:00 AM at ESIC MCH, Nanda Nagar, Indore.", qual: "As per NMC norms", source: "MahaNMK", url: "https://mahanmk.com/recruitment/esic-indore-bharti.html" },
    { id: "r13", src: "real", title: "Senior Resident, various departments (walk-in)", org: "ESIC Medical College & Hospital, K.K. Nagar, Chennai", state: "Tamil Nadu", district: "Chennai", cat: "doctor", vac: 58, sector: "Central Government", type: "Residency (tenure)", area: "Urban", mode: "Walk-in interview", walkin: "2026-12-22", last: "2026-12-22", note: "Report at 9:00 AM with original documents.", qual: "PG degree / diploma in the department", source: "FreeJobAlert", url: "https://www.freejobalert.com/articles/esic-recruitment-2026-senior-resident-3086147" },
    { id: "r14", src: "real", title: "Public Health Department Group C & Group D posts (announced)", org: "Public Health Department, Government of Maharashtra", state: "Maharashtra", district: "All districts", cat: "support", cats: ["support", "admin", "lab", "nursing", "para"], vac: 7195, sector: "Government", type: "Regular", area: "Rural & urban", mode: "Online (dates not yet published)", last: "", note: "Reported: 5,307 Group C and 1,888 Group D posts in district and sub-district hospitals. Dates not announced yet; watch arogya.maharashtra.gov.in.", qual: "As per post", source: "MahaJobPortal", url: "https://www.mahajobportal.in/category/arogya-vibhag-bharti/Jobs/440/maharashtra-arogya-vibhag-bharti-2026-7195-posts" }
  ];

  // Demo jobs posted by sample employers (clearly marked "Demo").
  var DEMO_EMP = { id: "demo-emp", name: "Sai Rural Hospital & Nursing Home", kind: "Private hospital", person: "Dr. A. Patil", mobile: "90000 00000", email: "hr@example.in", state: "Maharashtra", district: "Pune", taluka: "Baramati", verified: true, demo: true };
  function demoJobs() {
    var t = today(), d = function (n) { var x = new Date(t); x.setDate(x.getDate() + n); return ymd(x); };
    return [
      { id: "d1", src: "portal", demo: true, emp: "demo-emp", org: DEMO_EMP.name, title: "Staff Nurse (GNM / B.Sc) — night shift", cat: "nursing", vac: 4, sector: "Private", type: "Full time", area: "Rural", state: "Maharashtra", district: "Pune", taluka: "Baramati", payMin: 16000, payMax: 22000, qualIdx: 4, exp: "0–2 years (freshers welcome)", mode: "Apply on portal", last: d(18), perks: ["Free hostel stay", "Night shift allowance", "PF + ESI"], desc: "Ward and labour-room duty in a 50-bed rural hospital. Training given on e-records (ABHA linking).", posted: d(-3) },
      { id: "d2", src: "portal", demo: true, emp: "demo-emp", org: DEMO_EMP.name, title: "Lab Technician (DMLT)", cat: "lab", vac: 1, sector: "Private", type: "Full time", area: "Rural", state: "Maharashtra", district: "Pune", taluka: "Baramati", payMin: 14000, payMax: 18000, qualIdx: 4, exp: "1 year", mode: "Apply on portal", last: d(12), perks: ["PF", "Uniform"], desc: "Routine haematology and biochemistry, sample collection from nearby villages twice a week.", posted: d(-1) },
      { id: "d3", src: "portal", demo: true, org: "Jan Aushadhi Kendra, Wardha", title: "Pharmacy assistant", cat: "lab", vac: 1, sector: "Private", type: "Full time", area: "Urban", state: "Maharashtra", district: "Wardha", payMin: 10000, payMax: 13000, qualIdx: 4, exp: "Fresher", mode: "Apply on portal", last: d(10), perks: ["Incentive on sales"], desc: "Dispense generic medicines against prescriptions, keep stock register.", posted: d(-2) },
      { id: "d4", src: "portal", demo: true, org: "Arogya Seva Trust, Nashik", title: "Home-care attendant for elderly patients", cat: "support", vac: 6, sector: "NGO", type: "Part time", area: "Rural & urban", state: "Maharashtra", district: "Nashik", payMin: 9000, payMax: 12000, qualIdx: 1, exp: "Caring experience preferred", mode: "Apply on portal", last: d(20), perks: ["Free 15-day training", "Travel allowance"], desc: "Daily visits to bed-ridden elderly patients near your village; help with hygiene, medicines and BP checks.", posted: d(-4) },
      { id: "d5", src: "portal", demo: true, org: "Gram Swasthya NGO, Gadchiroli", title: "Data entry operator (Marathi typing)", cat: "admin", vac: 2, sector: "NGO", type: "Contract", area: "Rural", state: "Maharashtra", district: "Gadchiroli", payMin: 11000, payMax: 14000, qualIdx: 2, exp: "Fresher", mode: "Apply on portal", last: d(9), perks: ["Laptop provided"], desc: "Enter screening data from ASHA registers into the PHC system. Must know MS-CIT or basic computer.", posted: d(-1) },
      { id: "d6", src: "portal", demo: true, org: "Medicine delivery service, Chhatrapati Sambhajinagar", title: "Delivery partner (own two-wheeler)", cat: "local", vac: 10, sector: "Private", type: "Flexible", area: "Urban", state: "Maharashtra", district: "Chhatrapati Sambhajinagar", payMin: 12000, payMax: 20000, qualIdx: 1, exp: "Driving licence", mode: "Apply on portal", last: d(25), perks: ["Daily payout", "Accident insurance"], desc: "Deliver medicines from pharmacies to homes. Choose your own hours.", posted: d(-5) }
    ];
  }
  var DEMO_APPLICANTS = [
    { name: "Pooja Jadhav", qual: "GNM", exp: "1 year, rural hospital", village: "Supe, Baramati", mobile: "9xxxxxxx01", job: "d1", status: "Shortlisted" },
    { name: "Snehal More", qual: "B.Sc Nursing", exp: "Fresher", village: "Indapur", mobile: "9xxxxxxx02", job: "d1", status: "Applied" },
    { name: "Rahul Shinde", qual: "GNM", exp: "2 years", village: "Daund", mobile: "9xxxxxxx03", job: "d1", status: "Interview" },
    { name: "Kiran Pawar", qual: "DMLT", exp: "1 year, private lab", village: "Morgaon", mobile: "9xxxxxxx04", job: "d2", status: "Applied" },
    { name: "Ayesha Shaikh", qual: "B.Sc MLT", exp: "Fresher", village: "Baramati", mobile: "9xxxxxxx05", job: "d2", status: "Viewed" }
  ];

  /* ---------------------- matching metadata per job ----------------------- */
  // roles = specific posts in the notice; qualIdx = lowest qualification among its posts (approximate, check the notice);
  // maxAge only where the notice states it.
  var ROLES = {
    doctor: ["Medical Officer (MBBS)", "Specialist / Senior Resident", "Dentist", "AYUSH doctor"],
    nursing: ["Staff Nurse (GNM / B.Sc)", "ANM / MPW", "Nursing assistant", "Midwife / maternity assistant"],
    asha: ["ASHA / community worker", "Anganwadi helper", "Health educator / counsellor"],
    lab: ["Lab technician", "Pharmacist", "Radiographer / X-ray", "ECG / Echo technician"],
    para: ["Physiotherapist", "Dialysis technician", "Emergency / ambulance technician", "OT technician"],
    admin: ["Data entry operator", "Clerk / accountant", "IT / MIS assistant", "Health inspector"],
    support: ["Ward attendant", "Home-care attendant", "Cleaning / sanitary worker", "Security guard", "Driver", "Cook"],
    local: ["Delivery partner", "Shop / sales helper", "Farm / dairy work", "Teacher / tutor"]
  };
  // Usual minimum qualification per post (index into QUALS); a notice can ask for more.
  var ROLE_Q = { "Medical Officer (MBBS)": 6, "Specialist / Senior Resident": 7, "Dentist": 6, "AYUSH doctor": 6, "Staff Nurse (GNM / B.Sc)": 4, "ANM / MPW": 4, "Nursing assistant": 3, "Midwife / maternity assistant": 3, "ASHA / community worker": 1, "Anganwadi helper": 1, "Health educator / counsellor": 5, "Lab technician": 4, "Pharmacist": 4, "Radiographer / X-ray": 4, "ECG / Echo technician": 3, "Physiotherapist": 5, "Dialysis technician": 3, "Emergency / ambulance technician": 3, "OT technician": 3, "Data entry operator": 2, "Clerk / accountant": 2, "IT / MIS assistant": 4, "Health inspector": 3, "Ward attendant": 1, "Home-care attendant": 1, "Cleaning / sanitary worker": 0, "Security guard": 1, "Driver": 1, "Cook": 0, "Delivery partner": 1, "Shop / sales helper": 1, "Farm / dairy work": 0, "Teacher / tutor": 5 };
  function roleCat(r) { for (var k in ROLES) if (ROLES[k].indexOf(r) >= 0) return k; return ""; }
  var META = {
    r1: { roles: ["Staff Nurse (GNM / B.Sc)", "Lab technician"], qualIdx: 4 },
    r2: { roles: ["Staff Nurse (GNM / B.Sc)", "ANM / MPW", "Pharmacist", "Lab technician", "Health inspector", "Data entry operator", "Medical Officer (MBBS)", "Ward attendant"], qualIdx: 1 },
    r3: { roles: ["Data entry operator", "Health inspector", "ANM / MPW", "Lab technician", "ECG / Echo technician", "Radiographer / X-ray", "Ward attendant", "Security guard", "Cleaning / sanitary worker"], qualIdx: 1, payMin: 11000, payMax: 17500 },
    r4: { roles: ["Medical Officer (MBBS)", "Staff Nurse (GNM / B.Sc)", "ANM / MPW"], qualIdx: 4 },
    r5: { roles: ["Staff Nurse (GNM / B.Sc)", "Nursing assistant", "Midwife / maternity assistant", "Radiographer / X-ray", "Lab technician", "Dialysis technician", "Emergency / ambulance technician", "Physiotherapist"], qualIdx: 3 },
    r6: { roles: ["Staff Nurse (GNM / B.Sc)", "Pharmacist", "Lab technician", "Radiographer / X-ray", "Ward attendant"], qualIdx: 1 },
    r7: { roles: ["Specialist / Senior Resident"], qualIdx: 7 },
    r8: { roles: ["Specialist / Senior Resident"], qualIdx: 7, maxAge: 45 },
    r9: { roles: ["Specialist / Senior Resident"], qualIdx: 7 },
    r10: { roles: ["Specialist / Senior Resident"], qualIdx: 7, maxAge: 45 },
    r11: { roles: ["Specialist / Senior Resident"], qualIdx: 7, payMin: 56100, payMax: 67700 },
    r12: { roles: ["Specialist / Senior Resident"], qualIdx: 7 },
    r13: { roles: ["Specialist / Senior Resident"], qualIdx: 7 },
    r14: { roles: [], qualIdx: 1 },
    d1: { roles: ["Staff Nurse (GNM / B.Sc)"], shift: "night" }, d2: { roles: ["Lab technician"] }, d3: { roles: ["Pharmacist"] },
    d4: { roles: ["Home-care attendant", "Ward attendant"] }, d5: { roles: ["Data entry operator"] }, d6: { roles: ["Delivery partner"] }
  };
  function enrich(j) { var m = META[j.id]; if (m) for (var k in m) if (j[k] == null) j[k] = m[k]; if (!j.roles) j.roles = []; return j; }
  var STAGES = ["Applied", "Viewed", "Shortlisted", "Interview", "Selected", "Not selected"];

  var SOURCES = [
    { g: "Official job portals", items: [
      ["National Career Service (NCS)", "https://www.ncs.gov.in/", "Government of India job portal: private and government jobs, job fairs, career counselling. Free."],
      ["Employment News (Rozgar Samachar)", "https://www.employmentnews.gov.in/", "The Government of India's weekly jobs newspaper: every central recruitment notice."],
      ["Mahaswayam (Maharashtra)", "https://rojgar.mahaswayam.gov.in/", "Maharashtra employment & skill portal: register once, get local job fairs and openings."],
      ["Public Health Dept, Maharashtra", "https://arogya.maharashtra.gov.in/", "State health department notices, including Arogya Vibhag recruitment."],
      ["ESIC recruitment", "https://www.esic.gov.in/recruitments", "Walk-in interviews and posts at ESIC hospitals and medical colleges across India."],
      ["National Health Mission", "https://nhm.gov.in/", "NHM programmes; links to every state NHM site where district health societies post vacancies."]
    ] },
    { g: "Skills & worker registration", items: [
      ["Skill India Digital Hub", "https://www.skillindiadigital.gov.in/", "Free courses and certificates (including healthcare sector skills) that improve your chance of selection."],
      ["e-Shram (unorganised workers)", "https://eshram.gov.in/", "Free registration and UAN card for daily-wage and informal workers; linked to welfare schemes."]
    ] }
  ];
  function liveSearches(st) {
    var s = st || "India";
    var q = function (t) { return "https://news.google.com/search?q=" + encodeURIComponent(t) + "&hl=en-IN&gl=IN&ceid=IN:en"; };
    var g = function (t) { return "https://www.google.com/search?q=" + encodeURIComponent(t) + "&ibp=htl;jobs"; };
    return [
      ["Newspaper headlines: health recruitment in " + s + " (last 7 days)", q("health department recruitment " + s + " when:7d")],
      ["Newspaper headlines: staff nurse vacancy " + s + " (last 7 days)", q("staff nurse vacancy " + s + " when:7d")],
      ["Newspaper headlines: walk-in interview hospital " + s, q("walk-in interview hospital " + s + " when:7d")],
      ["Google Jobs: nurse jobs near " + s, g("nurse jobs " + s)],
      ["Google Jobs: lab technician / pharmacist jobs " + s, g("lab technician pharmacist jobs " + s)],
      ["Google Jobs: hospital support staff jobs " + s, g("hospital ward boy attendant jobs " + s)]
    ];
  }

  /* ------------------------------- state --------------------------------- */
  var S = { tab: "find", f: { q: "", cat: "all", state: "", area: "", sector: "", type: "", qual: "", src: "", open: true }, job: null, step: 0, rtpl: "simple", empView: "dash", empJob: null, edit: null };
  function allJobs() {
    var demo = (myEmp() && myEmp().demo) ? demoJobs() : [];
    return DB.jobs.concat(demo, REAL).map(enrich);
  }
  function isOpen(j) { var dl = daysLeft(j.last); return dl === null || dl >= 0; }
  function matches(j) {
    var f = S.f;
    if (f.open && !isOpen(j)) return false;
    if (f.cat !== "all" && j.cat !== f.cat && !(j.cats && j.cats.indexOf(f.cat) >= 0)) return false;
    if (f.state && j.state !== f.state) return false;
    if (f.area && j.area.indexOf(f.area) < 0 && j.area !== "Rural & urban") return false;
    if (f.sector === "gov" && !/Gov|PSU|Public/.test(j.sector)) return false;
    if (f.sector === "pvt" && /Gov|PSU|Public/.test(j.sector)) return false;
    if (f.type === "walkin" && !/Walk-in/i.test(j.mode)) return false;
    if (f.type === "portal" && j.src !== "portal") return false;
    if (f.qual !== "" && j.qualIdx != null && j.qualIdx > +f.qual) return false;
    if (f.src && j.src !== f.src) return false;
    if (f.q) { var t = (j.title + " " + j.org + " " + j.state + " " + (j.district || "") + " " + (j.desc || "")).toLowerCase(); if (f.q.toLowerCase().split(/\s+/).some(function (w) { return w && t.indexOf(w) < 0; })) return false; }
    return true;
  }
  function sortJobs(a, b) {
    var da = daysLeft(a.last), db = daysLeft(b.last);
    if (da === null) return 1; if (db === null) return -1;
    return da - db;
  }

  /* ------------------------------ rendering ------------------------------ */
  function badgeDays(j) {
    var dl = daysLeft(j.last);
    if (dl === null) return '<span class="jb-pill gray">Dates awaited</span>';
    if (dl < 0) return '<span class="jb-pill gray">Closed</span>';
    if (dl === 0) return '<span class="jb-pill red">Last day today</span>';
    if (dl <= 3) return '<span class="jb-pill red">' + dl + " day" + (dl > 1 ? "s" : "") + " left</span>";
    return '<span class="jb-pill amber">' + dl + " days left</span>";
  }
  function srcBadge(j) {
    if (j.src === "real") return '<span class="jb-pill blue" title="Reported on ' + esc(j.source) + '">✓ Real notification</span>';
    if (j.demo) return '';
    return '<span class="jb-pill green">Posted on portal</span>';
  }
  function catIcon(k) { for (var i = 0; i < CATS.length; i++) if (CATS[i].k === k) return CATS[i].i; return "💼"; }
  function jobCard(j) {
    var sv = DB.saved.indexOf(j.id) >= 0;
    var applied = DB.apps.some(function (a) { return a.job === j.id && a.me; });
    return '<article class="jb-card" data-j="open" data-id="' + j.id + '">' +
      '<div class="jb-card-ic">' + catIcon(j.cat) + '</div>' +
      '<div class="jb-card-b"><div class="jb-card-t">' + esc(j.title) + '</div>' +
      '<div class="jb-card-o">' + esc(j.org) + '</div>' +
      '<div class="jb-card-m">📍 ' + esc((j.taluka ? j.taluka + ", " : "") + (j.district || "") + (j.district ? ", " : "") + j.state) + ' · 👥 ' + (j.vac ? Number(j.vac).toLocaleString("en-IN") + " post" + (j.vac > 1 ? "s" : "") : "—") + ' · 💰 ' + esc(pay(j)) + '</div>' +
      '<div class="jb-card-p">' + srcBadge(j) + badgeDays(j) + '<span class="jb-pill">' + esc(j.sector) + '</span><span class="jb-pill">' + esc(j.area) + '</span>' + (/Walk-in/i.test(j.mode) ? '<span class="jb-pill violet">Walk-in</span>' : "") + (applied ? '<span class="jb-pill green">Applied ✓</span>' : "") + '</div></div>' +
      '<button class="jb-star' + (sv ? " on" : "") + '" data-j="save" data-id="' + j.id + '" aria-label="Save job">' + (sv ? "★" : "☆") + '</button></article>';
  }

  function viewFind() {
    var list = allJobs().filter(matches).sort(sortJobs);
    var real = REAL.filter(isOpen).length, portal = allJobs().filter(function (j) { return j.src === "portal" && isOpen(j); }).length;
    var f = S.f;
    var opt = function (arr, v, all) { return '<option value="">' + all + "</option>" + arr.map(function (x) { var k = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(k) + '"' + (String(v) === String(k) ? " selected" : "") + ">" + esc(t) + "</option>"; }).join(""); };
    return '<section class="jb-hero"><div><div class="jb-eye">Jobs & livelihood</div><h2>Find work near your village or city</h2>' +
      '<p>' + real + ' real recruitment notices (checked ' + SNAP + ') and ' + portal + ' jobs posted by employers on this portal. Free for everyone. Never pay anyone to get a job.</p></div>' +
      '<div class="jb-hero-k"><div><b>' + real + '</b><span>real notices open</span></div><div><b>' + portal + '</b><span>portal jobs</span></div><div><b>' + DB.apps.filter(function (a) { return a.me; }).length + '</b><span>my applications</span></div></div></section>' +
      '<div class="jb-search"><span>🔍</span><input id="jb-q" placeholder="Search: nurse, ANM, lab, driver, Pune, Baramati…" value="' + esc(f.q) + '">' +
      '<button class="jb-mic" data-j="mic" title="Speak to search">🎤</button></div>' +
      '<div class="jb-chips">' + CATS.map(function (c) { return '<button class="jb-chip' + (f.cat === c.k ? " on" : "") + '" data-j="cat" data-v="' + c.k + '">' + c.i + " " + c.t + "</button>"; }).join("") + "</div>" +
      '<div class="jb-filters">' +
      '<select data-f="state">' + opt(STATES, f.state, "All states") + "</select>" +
      '<select data-f="area">' + opt([["Rural", "Rural"], ["Urban", "Urban"]], f.area, "Rural + urban") + "</select>" +
      '<select data-f="sector">' + opt([["gov", "Government / PSU"], ["pvt", "Private / NGO"]], f.sector, "Govt + private") + "</select>" +
      '<select data-f="qual">' + opt(QUALS.map(function (q, i) { return [i, "I have: " + q]; }), f.qual, "Any qualification") + "</select>" +
      '<select data-f="type">' + opt([["walkin", "Walk-in interviews"], ["portal", "One-tap apply (portal)"]], f.type, "All ways to apply") + "</select>" +
      '<select data-f="src">' + opt([["real", "Real notifications"], ["portal", "Posted on portal"]], f.src, "All sources") + "</select>" +
      '<label class="jb-chk"><input type="checkbox" data-f="open"' + (f.open ? " checked" : "") + "> Only open</label></div>" +
      '<div class="jb-row"><div class="jb-count">' + list.length + " job" + (list.length === 1 ? "" : "s") + ' found</div>' +
      '<div class="jb-row-a"><button class="jb-link" data-j="alert">🔔 ' + (DB.alert ? "Edit job alert" : "Create job alert") + '</button><button class="jb-link" data-j="tab" data-v="saved">★ Saved (' + DB.saved.length + ')</button></div></div>' +
      (DB.alert ? '<div class="jb-note">🔔 Alert: ' + esc(DB.alert.label) + " — " + allJobs().filter(function (j) { return isOpen(j) && alertMatch(j); }).length + " matching open jobs. Shown first on every visit.</div>" : "") +
      '<div class="jb-list">' + (list.length ? list.map(jobCard).join("") : '<div class="jb-empty">No jobs match these filters. Clear a filter, or open <b>Live sources</b> for today\'s newspapers and portals.</div>') + "</div>" +
      '<div class="jb-safe"><b>Stay safe from job fraud.</b> Government jobs are filled only through official notices. Nobody can "set" a job for money. Do not pay registration fees to agents, and check the notice on the official website before you send documents.</div>';
  }
  function alertMatch(j) { var a = DB.alert; if (!a) return false; if (a.cat !== "all" && j.cat !== a.cat && !(j.cats && j.cats.indexOf(a.cat) >= 0)) return false; if (a.state && j.state !== a.state) return false; return true; }

  function viewJob(j) {
    var dl = daysLeft(j.last), sv = DB.saved.indexOf(j.id) >= 0;
    var applied = DB.apps.filter(function (a) { return a.job === j.id && a.me; })[0];
    var docs = j.src === "real" ? ["Filled application form (as per notification)", "Educational certificates & mark sheets", "Council / board registration (nurses, pharmacists, doctors)", "Experience certificate (if any)", "Aadhaar / photo ID", "Caste / EWS certificate (if claiming reservation)", "Passport-size photographs"] : ["Your resume (built in 'My resume')", "Qualification certificate", "Aadhaar / photo ID"];
    var wa = "https://wa.me/?text=" + encodeURIComponent(j.title + " — " + j.org + " (" + (j.district || "") + ", " + j.state + "). Last date: " + fmtDate(j.last) + ". " + (j.url || "Apply on Bharat HIE Jobs"));
    var how = j.src === "real"
      ? '<a class="jb-btn" href="' + esc(j.url) + '" target="_blank" rel="noopener">Read full notice & apply ↗</a><div class="jb-mini">Reported on ' + esc(j.source) + '. Confirm every detail on the official notification before applying.</div>'
      : (applied ? '<div class="jb-done">✓ You applied on ' + fmtDate(applied.date) + ". Status: <b>" + esc(applied.status) + "</b></div>" : '<button class="jb-btn" data-j="apply" data-id="' + j.id + '">Apply now with my resume</button>' + (DB.resume ? "" : '<div class="jb-mini">You will be asked to make a quick resume first (2 minutes).</div>'));
    return '<button class="jb-back" data-j="back">← ' + (S.tab === "foryou" ? "Jobs for you" : "All jobs") + "</button>" +
      '<article class="jb-detail"><div class="jb-d-h"><div class="jb-card-ic big">' + catIcon(j.cat) + '</div><div><h2>' + esc(j.title) + '</h2><div class="jb-card-o">' + esc(j.org) + "</div><div class=\"jb-card-p\">" + srcBadge(j) + badgeDays(j) + "</div></div></div>" +
      fitBlock(j) + '<div class="jb-grid">' +
      kv("📍 Location", (j.taluka ? j.taluka + ", " : "") + (j.district || "") + ", " + j.state) + kv("👥 Posts", j.vac ? Number(j.vac).toLocaleString("en-IN") : "—") + kv("💰 Pay", pay(j)) + kv("🏢 Sector", j.sector) +
      kv("📄 Job type", j.type) + kv("🎓 Qualification", j.qualIdx != null ? QUALS[j.qualIdx] + " or above" : j.qual) + kv("🧭 Experience", j.exp || "As per notification") + kv("🗺️ Area", j.area) +
      kv("📮 How to apply", j.mode) + kv("📅 Opens", fmtDate(j.open || j.posted)) + kv("⏳ Last date", j.last ? fmtDate(j.last) : "Not announced") + (j.walkin ? kv("🤝 Walk-in", fmtDate(j.walkin)) : "") + "</div>" +
      (j.note ? '<div class="jb-note">ℹ️ ' + esc(j.note) + "</div>" : "") +
      (j.desc ? "<h3>About the job</h3><p>" + esc(j.desc) + "</p>" : "") +
      (j.perks && j.perks.length ? "<h3>Benefits</h3><div class=\"jb-card-p\">" + j.perks.map(function (p) { return '<span class="jb-pill green">' + esc(p) + "</span>"; }).join("") + "</div>" : "") +
      applySteps(j) + "<h3>Keep these ready</h3><ul class=\"jb-ul\">" + docs.map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") + "</ul>" +
      '<div class="jb-apply">' + how + "</div>" +
      '<div class="jb-acts"><button class="jb-ghost" data-j="save" data-id="' + j.id + '">' + (sv ? "★ Saved" : "☆ Save") + '</button>' +
      '<a class="jb-ghost" href="' + wa + '" target="_blank" rel="noopener">Share on WhatsApp</a>' +
      (j.last && dl !== null && dl >= 0 ? '<button class="jb-ghost" data-j="ics" data-id="' + j.id + '">📅 Remind me before last date</button>' : "") +
      '<button class="jb-ghost" data-j="print">🖨️ Print for offline</button></div>' +
      '<div class="jb-mini">No smartphone or internet at home? Your nearest Common Service Centre (CSC) or the PHC help desk can fill online forms for you.</div></article>';
  }
  function kv(k, v) { return '<div class="jb-kv"><span>' + k + "</span><b>" + esc(v || "—") + "</b></div>"; }

  function viewSaved() {
    var mine = DB.apps.filter(function (a) { return a.me; });
    var saved = allJobs().filter(function (j) { return DB.saved.indexOf(j.id) >= 0; });
    return "<h2 class=\"jb-h2\">My applications</h2>" +
      (mine.length ? '<div class="jb-tbl"><table><tr><th>Job</th><th>Applied</th><th>Status</th><th>Progress</th></tr>' + mine.map(function (a) {
        var j = allJobs().filter(function (x) { return x.id === a.job; })[0] || { title: a.jobTitle, org: "" };
        var si = STAGES.indexOf(a.status);
        return "<tr><td><b>" + esc(j.title) + "</b><br><small>" + esc(j.org) + "</small></td><td>" + fmtDate(a.date) + "</td><td><span class=\"jb-pill " + (a.status === "Selected" ? "green" : a.status === "Not selected" ? "gray" : "blue") + "\">" + esc(a.status) + "</span></td><td><div class=\"jb-steps\">" + STAGES.slice(0, 5).map(function (s, i) { return '<i class="' + (i <= si && a.status !== "Not selected" ? "on" : "") + '" title="' + s + '"></i>'; }).join("") + "</div></td></tr>";
      }).join("") + "</table></div>" : '<div class="jb-empty">You have not applied yet. Jobs marked "Posted on portal" can be applied to with one tap.</div>') +
      '<h2 class="jb-h2">Saved jobs</h2><div class="jb-list">' + (saved.length ? saved.map(jobCard).join("") : '<div class="jb-empty">Tap ☆ on any job to save it here.</div>') + "</div>";
  }

  /* ------------------------------- resume -------------------------------- */
  var RSTEPS = ["Personal", "Education", "Experience", "Skills", "Preview"];
  var SKILL_SUG = { nursing: ["Patient care", "IV cannulation", "Labour room", "Immunisation", "BP & vitals", "Wound dressing", "Infection control", "ABHA / e-records"], lab: ["Sample collection", "Haematology", "Biochemistry", "Microscopy", "Quality control", "Dispensing", "Stock register"], doctor: ["OPD management", "Emergency care", "e-Prescription", "Teleconsultation", "Minor procedures"], asha: ["Home visits", "Mother & child tracking", "Health awareness", "Survey & registers", "Local language"], admin: ["MS Office", "Marathi / Hindi typing", "Data entry", "Tally", "Email & WhatsApp"], support: ["Patient shifting", "Cleaning & hygiene", "Driving licence", "First aid", "Cooking"], local: ["Two-wheeler driving", "Customer handling", "Smartphone apps", "Cash handling"] };
  function blankResume() { return { name: "", mobile: "", email: "", village: "", district: "", state: "Maharashtra", dob: "", role: "nursing", objective: "", edu: [{ c: "", i: "", y: "", m: "" }], exp: [{ r: "", o: "", f: "", t: "", d: "" }], skills: [], langs: "Marathi, Hindi, English", reg: "", photo: "" }; }
  function R() { if (!DB.resume) DB.resume = blankResume(); return DB.resume; }
  function viewResume() {
    var r = R(), st = S.step;
    var nav = '<div class="jb-rsteps">' + RSTEPS.map(function (s, i) { return '<button class="' + (i === st ? "on" : i < st ? "done" : "") + '" data-j="rstep" data-v="' + i + '">' + (i < st ? "✓ " : (i + 1) + ". ") + s + "</button>"; }).join("") + "</div>";
    var body = "";
    var inp = function (k, lab, ph, type) { return '<label class="jb-fl"><span>' + lab + '</span><input data-r="' + k + '" type="' + (type || "text") + '" value="' + esc(r[k]) + '" placeholder="' + esc(ph || "") + '"></label>'; };
    if (st === 0) {
      body = '<div class="jb-form2">' + inp("name", "Full name *", "e.g. Pooja Ramesh Jadhav") + inp("mobile", "Mobile *", "10-digit number", "tel") + inp("email", "Email (optional)", "name@example.com", "email") + inp("dob", "Date of birth", "", "date") +
        inp("village", "Village / town", "e.g. Supe") + inp("district", "District", "e.g. Pune") +
        '<label class="jb-fl"><span>State</span><select data-r="state">' + STATES.map(function (s) { return "<option" + (r.state === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" +
        '<label class="jb-fl"><span>Job I want</span><select data-r="role">' + CATS.slice(1).map(function (c) { return '<option value="' + c.k + '"' + (r.role === c.k ? " selected" : "") + ">" + c.t + "</option>"; }).join("") + "</select></label></div>" +
        '<label class="jb-fl"><span>About me (2–3 lines)</span><textarea data-r="objective" rows="3" placeholder="What work you want and why you are good at it">' + esc(r.objective) + '</textarea></label>' +
        '<button class="jb-link" data-j="suggest">✨ Write it for me</button>' +
        '<label class="jb-fl"><span>Photo (optional)</span><input type="file" accept="image/*" data-j="photo"></label>';
    } else if (st === 1) {
      body = r.edu.map(function (e, i) { return '<div class="jb-rowbox"><div class="jb-form2">' + rin("edu", i, "c", "Course / exam", "e.g. GNM, 12th Science, DMLT", e.c) + rin("edu", i, "i", "School / college / board", "", e.i) + rin("edu", i, "y", "Year passed", "2024", e.y) + rin("edu", i, "m", "Marks / grade", "72%", e.m) + '</div><button class="jb-x" data-j="rdel" data-l="edu" data-i="' + i + '">Remove</button></div>'; }).join("") + '<button class="jb-ghost" data-j="radd" data-l="edu">+ Add education</button>' +
        '<label class="jb-fl"><span>Registration / licence (if any)</span><input data-r="reg" value="' + esc(r.reg) + '" placeholder="e.g. Maharashtra Nursing Council Reg. No. …"></label>';
    } else if (st === 2) {
      body = '<div class="jb-mini">Fresher? Leave this empty, or add training, internship or volunteer work (e.g. vaccination camps, ASHA support).</div>' + r.exp.map(function (e, i) { return '<div class="jb-rowbox"><div class="jb-form2">' + rin("exp", i, "r", "Role", "e.g. Staff Nurse", e.r) + rin("exp", i, "o", "Hospital / employer", "", e.o) + rin("exp", i, "f", "From", "Jan 2024", e.f) + rin("exp", i, "t", "To", "Present", e.t) + '</div><label class="jb-fl"><span>What you did</span><textarea data-rl="exp" data-i="' + i + '" data-k="d" rows="2">' + esc(e.d) + '</textarea></label><button class="jb-x" data-j="rdel" data-l="exp" data-i="' + i + '">Remove</button></div>'; }).join("") + '<button class="jb-ghost" data-j="radd" data-l="exp">+ Add experience</button>';
    } else if (st === 3) {
      var sug = SKILL_SUG[r.role] || [];
      body = '<div class="jb-card-p">' + r.skills.map(function (s, i) { return '<span class="jb-pill blue">' + esc(s) + ' <a data-j="sdel" data-i="' + i + '">✕</a></span>'; }).join("") + "</div>" +
        '<div class="jb-search sm"><input id="jb-skill" placeholder="Type a skill and press Enter"><button class="jb-ghost" data-j="sadd">Add</button></div>' +
        '<div class="jb-mini">Suggested for this job:</div><div class="jb-card-p">' + sug.filter(function (s) { return r.skills.indexOf(s) < 0; }).map(function (s) { return '<button class="jb-chip" data-j="ssug" data-v="' + esc(s) + '">+ ' + esc(s) + "</button>"; }).join("") + "</div>" +
        '<label class="jb-fl"><span>Languages</span><input data-r="langs" value="' + esc(r.langs) + '"></label>';
    } else {
      body = '<div class="jb-tpls"><button class="' + (S.rtpl === "simple" ? "on" : "") + '" data-j="tpl" data-v="simple">Simple (best for govt forms)</button><button class="' + (S.rtpl === "modern" ? "on" : "") + '" data-j="tpl" data-v="modern">Modern</button></div>' +
        '<div class="jb-acts"><button class="jb-btn sm" data-j="rprint">⬇️ Download PDF / Print</button><button class="jb-ghost" data-j="rdoc">⬇️ Download Word (.doc)</button><a class="jb-ghost" href="https://wa.me/?text=' + encodeURIComponent("My resume — " + (r.name || "")) + '" target="_blank" rel="noopener">Share on WhatsApp</a></div>' +
        '<div class="jb-mini">Tip: in the print window choose "Save as PDF".</div>';
    }
    var nb = '<div class="jb-rnav">' + (st > 0 ? '<button class="jb-ghost" data-j="rstep" data-v="' + (st - 1) + '">← Back</button>' : "<span></span>") + (st < 4 ? '<button class="jb-btn sm" data-j="rstep" data-v="' + (st + 1) + '">Next →</button>' : '<button class="jb-btn sm" data-j="tab" data-v="find">Find jobs with this resume →</button>') + "</div>";
    return '<h2 class="jb-h2">My resume</h2><div class="jb-mini">Make it once, apply to any portal job with one tap. Saved in this browser.</div>' + nav +
      '<div class="jb-rwrap"><div class="jb-rform">' + body + nb + '</div><div class="jb-rprev"><div class="jb-mini">Live preview</div><div id="jb-rp">' + resumeHTML(r, S.rtpl) + "</div></div></div>";
  }
  function rin(l, i, k, lab, ph, v) { return '<label class="jb-fl"><span>' + lab + '</span><input data-rl="' + l + '" data-i="' + i + '" data-k="' + k + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '"></label>'; }
  function resumeHTML(r, tpl) {
    var edu = r.edu.filter(function (e) { return e.c; }), exp = r.exp.filter(function (e) { return e.r || e.o; });
    var c = tpl === "modern" ? "#1A73E8" : "#111";
    var h = function (t) { return '<div style="font-weight:700;font-size:12.5px;letter-spacing:.06em;text-transform:uppercase;color:' + c + ";border-bottom:1.5px solid " + c + ';padding-bottom:3px;margin:14px 0 6px">' + t + "</div>"; };
    var top = tpl === "modern"
      ? '<div style="display:flex;gap:14px;align-items:center;background:#EEF4FE;margin:-22px -22px 6px;padding:18px 22px;border-radius:6px 6px 0 0">' + (r.photo ? '<img src="' + r.photo + '" style="width:64px;height:64px;border-radius:50%;object-fit:cover">' : "") + '<div><div style="font-size:22px;font-weight:800;color:#0B3D91">' + esc(r.name || "Your name") + '</div><div style="font-size:12.5px;color:#334">' + esc([r.mobile, r.email, [r.village, r.district, r.state].filter(Boolean).join(", ")].filter(Boolean).join("  ·  ")) + "</div></div></div>"
      : '<div style="display:flex;justify-content:space-between;gap:12px"><div><div style="font-size:21px;font-weight:800">' + esc(r.name || "Your name") + '</div><div style="font-size:12.5px">' + esc([r.mobile, r.email].filter(Boolean).join("  ·  ")) + '</div><div style="font-size:12.5px">' + esc([r.village, r.district, r.state].filter(Boolean).join(", ")) + (r.dob ? " · Born " + esc(fmtDate(r.dob)) : "") + "</div></div>" + (r.photo ? '<img src="' + r.photo + '" style="width:70px;height:84px;object-fit:cover;border:1px solid #999">' : "") + "</div>";
    return '<div class="jb-paper" style="font-family:Georgia,\'Times New Roman\',serif;color:#111;font-size:13px;line-height:1.45">' + top +
      (r.objective ? h("Profile") + "<div>" + esc(r.objective) + "</div>" : "") +
      (edu.length ? h("Education") + edu.map(function (e) { return '<div style="display:flex;justify-content:space-between"><b>' + esc(e.c) + "</b><span>" + esc(e.y) + "</span></div><div>" + esc(e.i) + (e.m ? " · " + esc(e.m) : "") + "</div>"; }).join("") : "") +
      (r.reg ? h("Registration") + "<div>" + esc(r.reg) + "</div>" : "") +
      (exp.length ? h("Experience") + exp.map(function (e) { return '<div style="display:flex;justify-content:space-between"><b>' + esc(e.r) + (e.o ? ", " + esc(e.o) : "") + "</b><span>" + esc([e.f, e.t].filter(Boolean).join(" – ")) + "</span></div>" + (e.d ? "<div>" + esc(e.d) + "</div>" : ""); }).join("") : "") +
      (r.skills.length ? h("Skills") + "<div>" + r.skills.map(esc).join(" · ") + "</div>" : "") +
      (r.langs ? h("Languages") + "<div>" + esc(r.langs) + "</div>" : "") +
      h("Declaration") + "<div>I hereby declare that the information given above is true to the best of my knowledge.</div><div style=\"display:flex;justify-content:space-between;margin-top:18px\"><span>Place: " + esc(r.district || "") + "</span><span>Signature: ____________</span></div></div>";
  }

  /* ------------------------------ employers ------------------------------ */
  function myEmp() { return DB.emp; }
  function empJobs() { var e = myEmp(); if (!e) return []; return allJobs().filter(function (j) { return j.emp === e.id; }); }
  function appsFor(jid) {
    var a = DB.apps.filter(function (x) { return x.job === jid; });
    if (myEmp() && myEmp().demo) a = a.concat(DEMO_APPLICANTS.filter(function (x) { return x.job === jid; }).map(function (x) { var o = {}; for (var k in x) o[k] = x[k]; var ov = (DB.demoStatus || {})[x.name]; if (ov) o.status = ov; o.demo = true; return o; }));
    return a;
  }
  function viewEmp() {
    var e = myEmp();
    if (!e) {
      return '<section class="jb-hero alt"><div><div class="jb-eye">For employers</div><h2>Hire local health workers in 10 minutes</h2><p>Hospitals, clinics, labs, pharmacies, NGOs and local businesses can post jobs free. Your job appears instantly to job seekers in your district, with one-tap applications and ready resumes.</p></div></section>' +
        '<div class="jb-steps3"><div><b>1</b>Register your organisation</div><div><b>2</b>Post your requirement</div><div><b>3</b>Shortlist, call & interview</div></div>' +
        '<h2 class="jb-h2">Register your organisation</h2><div class="jb-form2">' +
        ein("name", "Organisation name *", "e.g. Shree Clinic, Indapur") +
        '<label class="jb-fl"><span>Type *</span><select id="je-kind">' + ["Government hospital / PHC", "Private hospital / nursing home", "Clinic", "Lab / diagnostic centre", "Pharmacy", "NGO / trust", "Home-care agency", "Other business"].map(function (k) { return "<option>" + k + "</option>"; }).join("") + "</select></label>" +
        ein("hfr", "Health Facility Registry ID (optional)", "HFR ID, if registered") + ein("person", "Contact person *", "Name & designation") + ein("mobile", "Mobile *", "10-digit", "tel") + ein("email", "Email", "", "email") +
        '<label class="jb-fl"><span>State *</span><select id="je-state">' + STATES.map(function (s) { return "<option" + (s === "Maharashtra" ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" + ein("district", "District *", "e.g. Pune") + ein("taluka", "Taluka / town", "e.g. Baramati") +
        '</div><div class="jb-acts"><button class="jb-btn sm" data-j="ereg">Register & open dashboard</button><button class="jb-ghost" data-j="edemo">Try the employer dashboard</button></div>' +
        '<div class="jb-mini">Verification: the district health office or portal admin checks your registration (HFR / shop licence). Until then your jobs show "Verification pending".</div>';
    }
    if (S.empView === "post") return viewPost();
    if (S.empView === "apps") return viewApps();
    var jobs = empJobs(), apps = []; jobs.forEach(function (j) { apps = apps.concat(appsFor(j.id)); });
    var cnt = function (s) { return apps.filter(function (a) { return a.status === s; }).length; };
    return '<div class="jb-emp-h"><div><div class="jb-eye">Employer dashboard</div><h2>' + esc(e.name) + '</h2><div class="jb-mini">' + esc(e.kind) + " · " + esc([e.taluka, e.district, e.state].filter(Boolean).join(", ")) + " · " + (e.verified ? '<span class="jb-pill green">Verified</span>' : '<span class="jb-pill amber">Verification pending</span>') + '</div></div><div class="jb-acts"><button class="jb-btn sm" data-j="epost">+ Post a new job</button><button class="jb-ghost" data-j="eout">Sign out</button></div></div>' +
      '<div class="jb-kpis">' + kpi(jobs.filter(isOpen).length, "Active jobs") + kpi(apps.length, "Total applicants") + kpi(cnt("Applied"), "New, not seen") + kpi(cnt("Shortlisted"), "Shortlisted") + kpi(cnt("Interview"), "Interviews") + kpi(cnt("Selected"), "Hired") + "</div>" +
      '<h2 class="jb-h2">Your jobs</h2>' + (jobs.length ? '<div class="jb-tbl"><table><tr><th>Job</th><th>Posts</th><th>Last date</th><th>Applicants</th><th></th></tr>' + jobs.map(function (j) { var n = appsFor(j.id).length; return "<tr><td><b>" + esc(j.title) + "</b><br><small>" + esc(j.type) + " · " + esc(pay(j)) + "</small></td><td>" + j.vac + "</td><td>" + fmtDate(j.last) + "<br>" + badgeDays(j) + "</td><td><b>" + n + '</b></td><td class="jb-tda"><button class="jb-ghost sm" data-j="eapps" data-id="' + j.id + '">Applicants</button>' + (j.demo ? "" : '<button class="jb-ghost sm" data-j="eedit" data-id="' + j.id + '">Edit</button><button class="jb-ghost sm" data-j="eclose" data-id="' + j.id + '">' + (isOpen(j) ? "Close" : "Reopen") + "</button>") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="jb-empty">No jobs yet. Post your first requirement — it appears in the job list immediately.</div>') +
      '<div class="jb-tips"><b>Hiring tips for rural areas</b><ul class="jb-ul"><li>Write pay clearly; jobs with pay shown get more applicants.</li><li>Mention stay, food or travel allowance — these matter most to candidates from far villages.</li><li>Offer a walk-in day; many candidates cannot fill long online forms.</li><li>Ask ASHA / PHC staff to share the WhatsApp link of your job in village groups.</li></ul></div>';
  }
  function kpi(n, t) { return '<div class="jb-kpi"><b>' + n + "</b><span>" + t + "</span></div>"; }
  function ein(k, lab, ph, type) { return '<label class="jb-fl"><span>' + lab + '</span><input id="je-' + k + '" type="' + (type || "text") + '" placeholder="' + esc(ph || "") + '"></label>'; }
  function viewPost() {
    var j = S.edit ? allJobs().filter(function (x) { return x.id === S.edit; })[0] : null; j = j || {};
    var e = myEmp(), v = function (k, d) { return esc(j[k] != null ? j[k] : (d || "")); };
    var d30 = new Date(); d30.setDate(d30.getDate() + 21);
    return '<button class="jb-back" data-j="edash">← Dashboard</button><h2 class="jb-h2">' + (S.edit ? "Edit job" : "Post a job requirement") + '</h2><div class="jb-form2">' +
      '<label class="jb-fl"><span>Job title *</span><input id="jp-title" value="' + v("title") + '" placeholder="e.g. Staff Nurse, Ward attendant, Lab technician"></label>' +
      '<label class="jb-fl"><span>Category *</span><select id="jp-cat">' + CATS.slice(1).map(function (c) { return '<option value="' + c.k + '"' + (j.cat === c.k ? " selected" : "") + ">" + c.t + "</option>"; }).join("") + "</select></label>" +
      '<label class="jb-fl"><span>Post (role) — helps matching</span><input id="jp-role" list="jb-rl" value="' + esc((j.roles || [])[0] || "") + '" placeholder="e.g. Staff Nurse (GNM / B.Sc)"><datalist id="jb-rl">' + Object.keys(ROLES).map(function (k) { return ROLES[k].map(function (r) { return '<option value="' + esc(r) + '">'; }).join(""); }).join("") + "</datalist></label>" +
      '<label class="jb-fl"><span>Number of posts *</span><input id="jp-vac" type="number" min="1" value="' + v("vac", "1") + '"></label>' +
      '<label class="jb-fl"><span>Job type</span><select id="jp-type">' + ["Full time", "Part time", "Contract", "Daily wage", "Internship / training", "Flexible"].map(function (t) { return "<option" + (j.type === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label>" +
      '<label class="jb-fl"><span>Pay from (₹ / month)</span><input id="jp-pmin" type="number" value="' + v("payMin") + '" placeholder="12000"></label>' +
      '<label class="jb-fl"><span>Pay up to (₹ / month)</span><input id="jp-pmax" type="number" value="' + v("payMax") + '" placeholder="18000"></label>' +
      '<label class="jb-fl"><span>Minimum qualification</span><select id="jp-qual">' + QUALS.map(function (q, i) { return '<option value="' + i + '"' + (j.qualIdx === i ? " selected" : "") + ">" + q + "</option>"; }).join("") + "</select></label>" +
      '<label class="jb-fl"><span>Experience</span><input id="jp-exp" value="' + v("exp", "Freshers welcome") + '"></label>' +
      '<label class="jb-fl"><span>Work area</span><select id="jp-area">' + ["Rural", "Urban", "Rural & urban"].map(function (t) { return "<option" + (j.area === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label>" +
      '<label class="jb-fl"><span>Place of work (taluka / village)</span><input id="jp-taluka" value="' + v("taluka", e.taluka) + '"></label>' +
      '<label class="jb-fl"><span>District</span><input id="jp-district" value="' + v("district", e.district) + '"></label>' +
      '<label class="jb-fl"><span>Last date to apply *</span><input id="jp-last" type="date" value="' + v("last", ymd(d30)) + '"></label>' +
      '<label class="jb-fl"><span>How to apply</span><select id="jp-mode">' + ["Apply on portal", "Walk-in interview", "Apply on portal + walk-in"].map(function (t) { return "<option" + (j.mode === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label>" +
      '<label class="jb-fl"><span>Walk-in date (if any)</span><input id="jp-walkin" type="date" value="' + v("walkin") + '"></label></div>' +
      '<label class="jb-fl"><span>Job description</span><textarea id="jp-desc" rows="3" placeholder="Duties, shift timing, what you will teach">' + v("desc") + "</textarea></label>" +
      '<div class="jb-mini">Benefits (tick all that apply)</div><div class="jb-card-p">' + ["Free stay / hostel", "Food", "Travel allowance", "PF + ESI", "Night shift allowance", "Training given", "Uniform"].map(function (p) { return '<label class="jb-chk"><input type="checkbox" class="jp-perk" value="' + p + '"' + (j.perks && j.perks.indexOf(p) >= 0 ? " checked" : "") + "> " + p + "</label>"; }).join("") + "</div>" +
      '<div class="jb-acts"><button class="jb-btn sm" data-j="epublish">' + (S.edit ? "Save changes" : "Publish job") + '</button><button class="jb-ghost" data-j="edash">Cancel</button></div>';
  }
  function viewApps() {
    var j = allJobs().filter(function (x) { return x.id === S.empJob; })[0]; if (!j) { S.empView = "dash"; return viewEmp(); }
    var a = appsFor(j.id);
    return '<button class="jb-back" data-j="edash">← Dashboard</button><h2 class="jb-h2">Applicants — ' + esc(j.title) + '</h2><div class="jb-acts"><button class="jb-ghost sm" data-j="ecsv" data-id="' + j.id + '">⬇️ Export list (CSV)</button></div>' +
      '<div class="jb-kanban">' + STAGES.map(function (s) { var col = a.filter(function (x) { return x.status === s; }); return '<div class="jb-col"><div class="jb-col-h">' + s + " <span>" + col.length + "</span></div>" + col.map(function (x) { return '<div class="jb-app"><b>' + esc(x.name) + "</b><small>" + esc(x.qual) + " · " + esc(x.exp) + "</small><small>📍 " + esc(x.village) + "</small>" + '<div class="jb-app-a"><a href="tel:' + esc(String(x.mobile).replace(/\D/g, "")) + '">📞 Call</a>' + (x.resume ? '<a data-j="eview" data-n="' + esc(x.name) + '">📄 Resume</a>' : "") + '<select data-j="estage" data-n="' + esc(x.name) + '" data-id="' + j.id + '">' + STAGES.map(function (t) { return "<option" + (t === x.status ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></div></div>"; }).join("") + "</div>"; }).join("") + "</div>" +
      (a.length ? "" : '<div class="jb-empty">No applicants yet. Share the job on WhatsApp groups and with your local PHC / ASHA network.</div>');
  }

  function viewSources() {
    var st = S.f.state || (myEmp() && myEmp().state) || "Maharashtra";
    return '<section class="jb-hero alt"><div><div class="jb-eye">Live job sources</div><h2>Today\'s jobs from newspapers and official portals</h2><p>These links open live pages, so they always show the newest notices — including ones published after this list was made. The government\'s own jobs newspaper is Employment News (Rozgar Samachar).</p></div></section>' +
      '<label class="jb-fl" style="max-width:320px"><span>Show news for state</span><select data-f="state">' + STATES.map(function (s) { return "<option" + (s === st ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" +
      '<h2 class="jb-h2">Newspaper & job-search links (live)</h2><div class="jb-srcs">' + liveSearches(st).map(function (l) { return '<a class="jb-src" href="' + l[1] + '" target="_blank" rel="noopener"><b>' + esc(l[0]) + "</b><span>Opens live results ↗</span></a>"; }).join("") + "</div>" +
      SOURCES.map(function (g) { return '<h2 class="jb-h2">' + g.g + '</h2><div class="jb-srcs">' + g.items.map(function (s) { return '<a class="jb-src" href="' + s[1] + '" target="_blank" rel="noopener"><b>' + esc(s[0]) + "</b><span>" + esc(s[2]) + "</span></a>"; }).join("") + "</div>"; }).join("") +
      '<h2 class="jb-h2">Real notices in this module (' + REAL.length + ')</h2><div class="jb-mini">Collected on ' + SNAP + ' from public job-notice pages; each card links to its source. To keep this list fresh automatically, a server job would read the official RSS / notice pages every morning (see the design document, Jobs module).</div>' +
      '<div class="jb-tbl"><table><tr><th>Notice</th><th>State</th><th>Last date</th><th>Source</th></tr>' + REAL.slice().sort(sortJobs).map(function (j) { return "<tr><td><b>" + esc(j.org) + "</b><br><small>" + esc(j.title) + "</small></td><td>" + esc(j.state) + "</td><td>" + (j.last ? fmtDate(j.last) : "Awaited") + "<br>" + badgeDays(j) + '</td><td><a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.source) + " ↗</a></td></tr>"; }).join("") + "</table></div>";
  }


  /* ------------------------- profile & matching --------------------------- */
  var OB = ["About you", "Work you want", "Where", "Education & experience", "Work preferences", "Your matches"];
  var TRAVEL = [["local", "Only my village / taluka"], ["district", "Anywhere in my district"], ["state", "Anywhere in my state"], ["india", "Anywhere in India"]];
  var TYPES = ["Full time", "Part time", "Contract", "Daily wage", "Walk-in interviews"];
  function P() { if (!DB.prefDraft) DB.prefDraft = DB.pref ? JSON.parse(JSON.stringify(DB.pref)) : { name: "", mobile: "", cats: [], roles: [], state: "Maharashtra", district: "", village: "", travel: "district", relocate: false, qual: "", course: "", exp: "0", reg: "na", age: "", types: [], shift: "any", sector: "any", minPay: 0, langs: "Marathi, Hindi" }; return DB.prefDraft; }
  function low(x) { return String(x || "").toLowerCase(); }
  function sameDistrict(a, b) { a = low(a).replace(/\(.*?\)/g, "").trim(); b = low(b).replace(/\(.*?\)/g, "").trim(); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); }
  function score(j, p) {
    var R = [], gaps = [], sc = 0, ok = true;
    var jr = j.roles || [], hitRole = jr.filter(function (r) { return p.roles.indexOf(r) >= 0; });
    var jc = [j.cat].concat(j.cats || []), hitCat = p.cats.some(function (c) { return jc.indexOf(c) >= 0; });
    if (hitRole.length) { sc += 35; R.push([1, "Post you want: " + hitRole.slice(0, 2).join(", ")]); }
    else if (hitCat) { sc += 20; R.push([1, "Same type of work (" + (CATS.filter(function (c) { return jc.indexOf(c.k) >= 0 && p.cats.indexOf(c.k) >= 0; })[0] || {}).t + ")"]); }
    else R.push([0, "Different type of work"]);
    var sameSt = j.state === p.state, allD = j.district === "All districts", sameD = sameSt && (allD || sameDistrict(j.district, p.district)), sameT = sameD && p.village && (sameDistrict(j.taluka, p.village) || low(j.district + " " + (j.taluka || "")).indexOf(low(p.village)) >= 0);
    var loc = 0, lt = "";
    if (p.travel === "india") { loc = sameD ? 25 : sameSt ? 22 : 18; lt = sameD ? "In your district" : sameSt ? "In your state" : "Outside your state (you are open to all India)"; }
    else if (p.travel === "state") { loc = sameSt ? 25 : (p.relocate ? 10 : 0); lt = sameSt ? (sameD ? "In your district" : "In your state") : "Outside your state"; }
    else if (p.travel === "district") { loc = sameD ? 25 : sameSt ? (p.relocate ? 15 : 8) : (p.relocate ? 5 : 0); lt = sameD ? "In your district" : sameSt ? "Another district of your state" : "Outside your state"; }
    else { loc = sameT ? 25 : sameD ? 18 : sameSt ? (p.relocate ? 10 : 3) : (p.relocate ? 5 : 0); lt = sameT ? "In your taluka / town" : sameD ? "In your district" : sameSt ? "Another district" : "Outside your state"; }
    sc += loc; R.push([loc >= 18 ? 1 : loc > 0 ? 2 : 0, lt]); if (loc < 10) gaps.push(["loc", "Far from where you want to work. Widen your travel area if you can move."]);
    var q = p.qual === "" ? null : +p.qual;
    var need = (j.src === "real" && hitRole.length) ? Math.min.apply(null, hitRole.map(function (r) { return ROLE_Q[r] != null ? ROLE_Q[r] : (j.qualIdx || 0); })) : j.qualIdx;
    j = Object.assign({}, j, { qualIdx: need });
    if (j.qualIdx == null || q == null) { sc += 12; R.push([2, "Qualification: check the notice"]); }
    else if (q >= j.qualIdx) { sc += 20; R.push([1, "You have the qualification (" + QUALS[j.qualIdx].split(" (")[0] + " or above)"]); }
    else { ok = false; R.push([0, "Needs " + QUALS[j.qualIdx]]); gaps.push(["qual", "Needs " + QUALS[j.qualIdx] + ". A course or diploma can make you eligible."]); }
    if (j.maxAge && p.age) { if (+p.age > j.maxAge) { ok = false; R.push([0, "Age limit " + j.maxAge + " years"]); gaps.push(["age", "Age limit is " + j.maxAge + " years (relaxation may apply for reserved categories — check the notice)."]); } else R.push([1, "Within age limit (" + j.maxAge + ")"]); }
    var jp = j.payMax || j.payMin || 0;
    if (!p.minPay) sc += 10; else if (!jp) { sc += 5; R.push([2, "Pay as per notice"]); } else if (jp >= p.minPay) { sc += 10; R.push([1, "Pay up to " + rupee(jp) + " meets your " + rupee(p.minPay)]); } else { sc += 2; R.push([0, "Pay " + rupee(jp) + " is below your " + rupee(p.minPay)]); gaps.push(["pay", "Pay is below what you asked for."]); }
    var walk = /Walk-in/i.test(j.mode);
    if (!p.types.length || p.types.some(function (t) { return t === "Walk-in interviews" ? walk : low(j.type).indexOf(low(t).split(" ")[0]) >= 0; })) sc += 5; else sc += 2;
    var gov = /Gov|PSU|Public/.test(j.sector);
    if (p.sector === "any" || (p.sector === "gov") === gov) sc += 5; else R.push([2, gov ? "Government job" : "Private / NGO job"]);
    if (j.shift === "night" && p.shift === "day") { sc -= 5; R.push([0, "Night shift (you chose day only)"]); }
    if (/nurse|anm|midwife|pharmac/i.test(hitRole.join(" ")) && p.reg === "no") { R.push([2, "Council registration usually needed"]); gaps.push(["reg", "Most nursing and pharmacy posts need State Council registration."]); }
    sc = Math.max(0, Math.min(100, sc)); if (!ok) sc = Math.min(sc, 45);
    return { s: sc, R: R, gaps: gaps, ok: ok, roleHit: hitRole.length > 0 || hitCat };
  }
  function myMatches() {
    var p = DB.pref; if (!p) return [];
    return allJobs().filter(isOpen).map(function (j) { var m = score(j, p); m.j = j; return m; }).filter(function (m) { return m.roleHit; }).sort(function (a, b) { return b.s - a.s || sortJobs(a.j, b.j); });
  }
  function ring(n) { var c = n >= 70 ? "#137333" : n >= 45 ? "#B45309" : "#9CA3AF"; return '<div class="jb-ring" style="background:conic-gradient(' + c + " " + n * 3.6 + 'deg,#E5E7EB 0)"><span>' + n + "%</span></div>"; }
  function matchCard(m) {
    var j = m.j, isNew = (DB.seenIds || []).indexOf(j.id) < 0;
    return '<article class="jb-card jb-mcard" data-j="open" data-id="' + j.id + '">' + ring(m.s) + '<div class="jb-card-b"><div class="jb-card-t">' + esc(j.title) + (isNew ? ' <span class="jb-pill violet">New</span>' : "") + '</div><div class="jb-card-o">' + esc(j.org) + '</div><div class="jb-card-m">📍 ' + esc((j.district || "") + ", " + j.state) + " · 💰 " + esc(pay(j)) + "</div>" +
      '<ul class="jb-why">' + m.R.slice(0, 4).map(function (r) { return '<li class="' + (r[0] === 1 ? "y" : r[0] === 2 ? "m" : "n") + '">' + esc(r[1]) + "</li>"; }).join("") + "</ul>" +
      '<div class="jb-card-p">' + srcBadge(j) + badgeDays(j) + "</div></div></article>";
  }
  function completeness(p) { var f = [p.name, p.mobile, p.roles.length, p.district, p.qual !== "", p.age, p.minPay, DB.resume && DB.resume.name]; return Math.round(f.filter(Boolean).length / f.length * 100); }
  function viewForYou() {
    var p = DB.pref; if (!p) return viewOnboard();
    var ms = myMatches(), best = ms.filter(function (m) { return m.ok && m.s >= 70; }), good = ms.filter(function (m) { return m.ok && m.s >= 45 && m.s < 70; }), almost = ms.filter(function (m) { return !m.ok; });
    var nw = ms.filter(function (m) { return (DB.seenIds || []).indexOf(m.j.id) < 0; }).length, week = ms.filter(function (m) { var d = daysLeft(m.j.last); return d !== null && d <= 7; }).length;
    var pc = completeness(p);
    var sec = function (t, sub, arr) { return arr.length ? '<h2 class="jb-h2">' + t + ' <span class="jb-count">(' + arr.length + ")</span></h2>" + (sub ? '<div class="jb-mini">' + sub + "</div>" : "") + '<div class="jb-list">' + arr.map(matchCard).join("") + "</div>" : ""; };
    var gapsAll = {}; almost.forEach(function (m) { m.gaps.forEach(function (g) { gapsAll[g[0]] = (gapsAll[g[0]] || 0) + 1; }); });
    var tips = { qual: ["Courses that can make you eligible", "https://www.skillindiadigital.gov.in/"], reg: ["Register with your State Nursing / Pharmacy Council", ""], age: ["Look at posts without an upper age limit (private, NGO, contract)", ""], loc: ["Widen your travel area in preferences", ""], pay: ["Lower your minimum pay to see more jobs", ""] };
    return '<section class="jb-hero"><div><div class="jb-eye">Jobs for you</div><h2>Namaste' + (p.name ? ", " + esc(p.name.split(" ")[0]) : "") + "</h2><p>Matched to: " + esc(p.roles.slice(0, 3).join(", ") || p.cats.map(function (c) { return (CATS.filter(function (x) { return x.k === c; })[0] || {}).t; }).join(", ")) + " · " + esc((p.village ? p.village + ", " : "") + (p.district || "") + (p.district ? ", " : "") + p.state) + " · " + esc((TRAVEL.filter(function (t) { return t[0] === p.travel; })[0] || [])[1] || "") + '</p></div><div class="jb-hero-k"><div><b>' + best.length + '</b><span>best matches</span></div><div><b>' + nw + '</b><span>new for you</span></div><div><b>' + week + '</b><span>closing in 7 days</span></div></div></section>' +
      '<div class="jb-prof"><div><b>Profile ' + pc + '% complete</b><div class="jb-bar"><i style="width:' + pc + '%"></i></div><div class="jb-mini">' + (pc < 100 ? "Add " + [!p.age && "age", !p.minPay && "expected pay", !(DB.resume && DB.resume.name) && "a resume", !p.mobile && "mobile"].filter(Boolean).join(", ") + " for better matches and one-tap apply." : "Great — employers see a complete profile.") + '</div></div><div class="jb-acts"><button class="jb-ghost" data-j="obedit">✏️ Edit my preferences</button>' + (DB.resume && DB.resume.name ? "" : '<button class="jb-btn sm" data-j="tab" data-v="resume">Make my resume</button>') + "</div></div>" +
      (ms.length ? "" : '<div class="jb-empty">No open jobs match yet. Try "Anywhere in my state", add more posts, or open <b>Live sources</b> for today\'s newspapers.</div>') +
      sec("Best matches", "You meet the requirements and the job is where you want to work.", best) +
      sec("Good matches", "You are eligible; one or two things (place, pay or job type) differ from what you asked.", good) +
      sec("Almost — see what is missing", "The work you want, but something stops you applying today.", almost) +
      (Object.keys(gapsAll).length ? '<div class="jb-tips"><b>How to unlock more jobs</b><ul class="jb-ul">' + Object.keys(gapsAll).map(function (k) { var t = tips[k]; return "<li>" + (t[1] ? '<a href="' + t[1] + '" target="_blank" rel="noopener">' + t[0] + " ↗</a>" : t[0]) + " — " + gapsAll[k] + " job" + (gapsAll[k] > 1 ? "s" : "") + "</li>"; }).join("") + "</ul></div>" : "") +
      '<div class="jb-mini">Matching looks at the post, place, qualification, age limit, pay, job type and sector. For real notices it uses the lowest qualification among the posts listed, so always confirm on the official notice.</div>';
  }
  function viewOnboard() {
    var p = P(), st = S.ob || 0;
    var steps = '<div class="jb-obsteps">' + OB.map(function (t, i) { return '<span class="' + (i === st ? "on" : i < st ? "done" : "") + '">' + (i < st ? "✓" : i + 1) + "</span>"; }).join("<i></i>") + '</div><div class="jb-mini" style="text-align:center">Step ' + (st + 1) + " of " + OB.length + ": <b>" + OB[st] + "</b></div>";
    var body = "", chip = function (on, a, v, t) { return '<button class="jb-chip' + (on ? " on" : "") + '" data-j="' + a + '" data-v="' + esc(v) + '">' + t + "</button>"; };
    if (st === 0) body = '<h2 class="jb-h2">Let\'s find the right job for you</h2><div class="jb-mini">Answer 5 short questions (about 1 minute). We then show jobs that fit you, with a match score and what is missing.</div>' +
      '<div class="jb-who"><button class="jb-whoc on" data-j="obnext"><span>🙋</span><b>I am looking for a job</b><small>Health jobs and local work near you</small></button><button class="jb-whoc" data-j="tab" data-v="emp"><span>🏢</span><b>I want to hire</b><small>Register your hospital, clinic, shop or NGO</small></button></div>' +
      '<div class="jb-form2"><label class="jb-fl"><span>Your name</span><input data-p="name" value="' + esc(p.name) + '" placeholder="e.g. Pooja Jadhav"></label><label class="jb-fl"><span>Mobile (for job alerts)</span><input data-p="mobile" type="tel" value="' + esc(p.mobile) + '" placeholder="10-digit"></label></div>';
    if (st === 1) body = '<h2 class="jb-h2">What work do you want?</h2><div class="jb-mini">Choose up to 3 types of work, then the posts you want.</div><div class="jb-chips wrap">' + CATS.slice(1).map(function (c) { return chip(p.cats.indexOf(c.k) >= 0, "obcat", c.k, c.i + " " + c.t); }).join("") + "</div>" +
      p.cats.map(function (c) { var cc = CATS.filter(function (x) { return x.k === c; })[0]; return '<div class="jb-sub">' + cc.i + " " + cc.t + '</div><div class="jb-chips wrap">' + ROLES[c].map(function (r) { return chip(p.roles.indexOf(r) >= 0, "obrole", r, (p.roles.indexOf(r) >= 0 ? "✓ " : "+ ") + r); }).join("") + "</div>"; }).join("");
    if (st === 2) body = '<h2 class="jb-h2">Where do you want to work?</h2><div class="jb-form2"><label class="jb-fl"><span>State</span><select data-p="state">' + STATES.map(function (x) { return "<option" + (p.state === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label><label class="jb-fl"><span>District</span><input data-p="district" value="' + esc(p.district) + '" placeholder="e.g. Pune"></label><label class="jb-fl"><span>Village / town</span><input data-p="village" value="' + esc(p.village) + '" placeholder="e.g. Baramati"></label></div>' +
      '<div class="jb-sub">How far can you go for work?</div><div class="jb-opts">' + TRAVEL.map(function (t) { return '<label class="jb-opt' + (p.travel === t[0] ? " on" : "") + '"><input type="radio" name="jb-tr" data-p="travel" value="' + t[0] + '"' + (p.travel === t[0] ? " checked" : "") + "> " + t[1] + "</label>"; }).join("") + '</div><label class="jb-chk"><input type="checkbox" data-p="relocate"' + (p.relocate ? " checked" : "") + "> I can move to another place if stay / hostel is given</label>";
    if (st === 3) body = '<h2 class="jb-h2">Your education and experience</h2><div class="jb-form2"><label class="jb-fl"><span>Highest qualification</span><select data-p="qual"><option value="">Choose…</option>' + QUALS.map(function (q, i) { return '<option value="' + i + '"' + (String(p.qual) === String(i) ? " selected" : "") + ">" + q + "</option>"; }).join("") + '</select></label><label class="jb-fl"><span>Course name</span><input data-p="course" value="' + esc(p.course) + '" placeholder="e.g. GNM, DMLT, B.Pharm, 12th Science"></label>' +
      '<label class="jb-fl"><span>Work experience</span><select data-p="exp">' + [["0", "Fresher"], ["1", "Up to 1 year"], ["2", "1–3 years"], ["4", "3–5 years"], ["6", "More than 5 years"]].map(function (o) { return '<option value="' + o[0] + '"' + (p.exp === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></label><label class="jb-fl"><span>Council registration (nurse, pharmacist, doctor)</span><select data-p="reg">' + [["na", "Not needed for my work"], ["yes", "Yes, registered"], ["no", "Not yet"]].map(function (o) { return '<option value="' + o[0] + '"' + (p.reg === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></label><label class="jb-fl"><span>Age (years) — for government age limits</span><input data-p="age" type="number" min="16" max="70" value="' + esc(p.age) + '"></label></div>';
    if (st === 4) body = '<h2 class="jb-h2">How do you want to work?</h2><div class="jb-sub">Type of job (choose any)</div><div class="jb-chips wrap">' + TYPES.map(function (t) { return chip(p.types.indexOf(t) >= 0, "obtype", t, (p.types.indexOf(t) >= 0 ? "✓ " : "") + t); }).join("") + "</div>" +
      '<div class="jb-form2"><label class="jb-fl"><span>Shift</span><select data-p="shift"><option value="any"' + (p.shift === "any" ? " selected" : "") + '>Day or night</option><option value="day"' + (p.shift === "day" ? " selected" : "") + '>Day only</option></select></label><label class="jb-fl"><span>Government or private</span><select data-p="sector"><option value="any"' + (p.sector === "any" ? " selected" : "") + '>Both</option><option value="gov"' + (p.sector === "gov" ? " selected" : "") + '>Government / PSU only</option><option value="pvt"' + (p.sector === "pvt" ? " selected" : "") + '>Private / NGO only</option></select></label>' +
      '<label class="jb-fl"><span>Minimum pay you need (per month)</span><select data-p="minPay">' + [0, 8000, 10000, 12000, 15000, 20000, 30000, 50000].map(function (n) { return '<option value="' + n + '"' + (+p.minPay === n ? " selected" : "") + ">" + (n ? rupee(n) + " or more" : "Any pay") + "</option>"; }).join("") + '</select></label><label class="jb-fl"><span>Languages you speak</span><input data-p="langs" value="' + esc(p.langs) + '"></label></div>';
    if (st === 5) {
      DB.pref = JSON.parse(JSON.stringify(p)); var ms = myMatches(), ok = ms.filter(function (m) { return m.ok; });
      body = '<h2 class="jb-h2">We found ' + ok.length + " job" + (ok.length === 1 ? "" : "s") + " you can apply for</h2>" + '<div class="jb-mini">' + ms.length + " jobs match the work you want; " + (ms.length - ok.length) + " need something you do not have yet.</div>" +
        '<div class="jb-tbl"><table>' + [["Work", p.roles.join(", ") || "—"], ["Place", [p.village, p.district, p.state].filter(Boolean).join(", ") + " · " + ((TRAVEL.filter(function (t) { return t[0] === p.travel; })[0] || [])[1] || "") + (p.relocate ? " · can move" : "")], ["Education", (p.qual !== "" ? QUALS[+p.qual] : "—") + (p.course ? " · " + p.course : "")], ["Experience", { "0": "Fresher", "1": "Up to 1 year", "2": "1–3 years", "4": "3–5 years", "6": "5+ years" }[p.exp]], ["Preferences", (p.types.join(", ") || "Any type") + " · " + (p.shift === "day" ? "Day only" : "Day or night") + " · " + ({ any: "Govt + private", gov: "Government only", pvt: "Private only" })[p.sector] + " · " + (p.minPay ? rupee(p.minPay) + "+" : "Any pay")]].map(function (r) { return "<tr><th>" + r[0] + "</th><td>" + esc(r[1]) + "</td></tr>"; }).join("") + "</table></div>" +
        '<div class="jb-list" style="margin-top:12px">' + ms.slice(0, 3).map(matchCard).join("") + "</div>";
    }
    var nav = '<div class="jb-rnav">' + (st > 0 ? '<button class="jb-ghost" data-j="obback">← Back</button>' : "<span></span>") + (st < 5 ? '<button class="jb-btn sm" data-j="obnext">' + (st === 4 ? "Show my matches →" : "Next →") + "</button>" : '<button class="jb-btn sm" data-j="obdone">See all my matches →</button>') + "</div>";
    return '<div class="jb-ob">' + steps + '<div class="jb-obcard">' + body + nav + "</div>" + (DB.pref && st < 5 ? '<div class="jb-mini" style="text-align:center"><a data-j="obcancel" style="cursor:pointer">Cancel changes</a></div>' : "") + "</div>";
  }
  function fitBlock(j) {
    if (!DB.pref) return '<div class="jb-note">✨ <a data-j="obedit" style="cursor:pointer"><b>Tell us what job you want</b></a> to see how well this job fits you.</div>';
    var m = score(j, DB.pref);
    return '<div class="jb-fit">' + ring(m.s) + '<div><b>' + (m.ok ? (m.s >= 70 ? "Strong match for you" : "You can apply") : "Not eligible yet") + '</b><ul class="jb-why">' + m.R.map(function (r) { return '<li class="' + (r[0] === 1 ? "y" : r[0] === 2 ? "m" : "n") + '">' + esc(r[1]) + "</li>"; }).join("") + "</ul>" + (m.gaps.length ? '<div class="jb-mini">' + m.gaps.map(function (g) { return "• " + esc(g[1]); }).join("<br>") + "</div>" : "") + "</div></div>";
  }
  function applySteps(j) {
    var st = j.src === "real"
      ? [["Read the official notice", "Open the notice and check posts, eligibility and fee."], ["Check you are eligible", "Qualification, age limit, registration, domicile if asked."], ["Keep documents ready", "Certificates, ID, photos, caste / EWS certificate if claiming."], [/Walk-in/i.test(j.mode) ? "Go for the walk-in" : /Offline/i.test(j.mode) ? "Send the filled form" : "Apply online", j.mode + (j.last ? " — by " + fmtDate(j.last) : "")], ["Next round", j.note || "Document verification / interview as per notice."], ["Track the result", "Results and merit lists come on the official website."]]
      : [["Make your resume", "Once — reused for every portal job."], ["Tap Apply", "The employer gets your resume instantly."], ["Employer reviews", "Status changes to Viewed / Shortlisted."], ["Phone call", "Shortlisted candidates get a call."], ["Interview", (j.walkin ? "Walk-in on " + fmtDate(j.walkin) : "Date fixed by the employer")], ["Offer", "Selected / Not selected shows in My applications."]];
    var a = DB.apps.filter(function (x) { return x.job === j.id && x.me; })[0], done = a ? Math.max(1, STAGES.indexOf(a.status)) + 1 : (DB.resume && DB.resume.name && j.src !== "real" ? 1 : 0);
    return '<h3>Steps to get this job</h3><ol class="jb-tl">' + st.map(function (x, i) { return '<li class="' + (i < done ? "done" : i === done ? "now" : "") + '"><b>' + esc(x[0]) + "</b><span>" + esc(x[1]) + "</span></li>"; }).join("") + "</ol>";
  }
  function render() {
    var root = document.getElementById("jb-root"); if (!root) return;
    var tabs = [["foryou", "✨ For you"], ["find", "🔍 All jobs"], ["saved", "📋 My applications"], ["resume", "📄 My resume"], ["emp", "🏢 Employers"], ["src", "📰 Live sources"]];
    root.querySelector(".jb-tabs").innerHTML = tabs.map(function (t) { return '<button class="' + (S.tab === t[0] || (S.tab === "onboard" && t[0] === "foryou") ? "on" : "") + '" data-j="tab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    var html = S.tab === "onboard" ? viewOnboard() : S.tab === "foryou" ? (S.job ? viewJob(S.job) : viewForYou()) : S.tab === "find" ? (S.job ? viewJob(S.job) : viewFind()) : S.tab === "saved" ? viewSaved() : S.tab === "resume" ? viewResume() : S.tab === "emp" ? viewEmp() : viewSources();
    var sc = root.querySelector(".jb-body"); sc.innerHTML = '<div class="jb-in">' + html + "</div>";
  }
  function toast(t) { var d = document.createElement("div"); d.className = "jb-toast"; d.textContent = t; document.getElementById("jb-root").appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  function download(name, mime, text) {
    try { var b = new Blob([text], { type: mime }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); } catch (e) { toast("Download is not available here."); }
  }
  function printHTML(html) {
    var p = document.getElementById("jb-print"); if (!p) { p = document.createElement("div"); p.id = "jb-print"; document.body.appendChild(p); }
    p.innerHTML = html; document.documentElement.classList.add("jb-printing");
    setTimeout(function () { try { window.print(); } catch (e) {} document.documentElement.classList.remove("jb-printing"); }, 50);
  }

  /* ------------------------------- events -------------------------------- */
  function findJob(id) { return allJobs().filter(function (j) { return j.id === id; })[0]; }
  function onClick(e) {
    var t = e.target.closest("[data-j]"); if (!t || !document.getElementById("jb-root").contains(t)) return;
    var a = t.getAttribute("data-j"), id = t.getAttribute("data-id"), v = t.getAttribute("data-v");
    if (t.tagName === "SELECT" || (t.tagName === "INPUT" && t.type === "file")) return;
    if (a === "close") return close();
    if (a === "tab") { S.tab = v; S.job = null; S.empView = "dash"; render(); return scrollTop(); }
    if (a === "cat") { S.f.cat = v; return render(); }
    if (a === "open") { if (e.target.closest(".jb-star")) return; S.job = findJob(id); render(); return scrollTop(); }
    if (a === "back") { S.job = null; return render(); }
    if (a === "save") { e.stopPropagation(); var i = DB.saved.indexOf(id); if (i >= 0) DB.saved.splice(i, 1); else { DB.saved.push(id); toast("Saved. Find it under My applications."); } save(); if (S.job) S.job = findJob(id); return render(); }
    if (a === "apply") {
      if (!DB.resume || !DB.resume.name || !DB.resume.mobile) { S.pendingApply = id; S.tab = "resume"; S.step = 0; S.job = null; render(); scrollTop(); return toast("Make your resume first, then you can apply."); }
      var j = findJob(id); DB.apps.push({ job: id, jobTitle: j.title, me: true, date: ymd(new Date()), status: "Applied", name: DB.resume.name, qual: (DB.resume.edu[0] || {}).c || "", exp: (DB.resume.exp[0] || {}).r || "Fresher", village: [DB.resume.village, DB.resume.district].filter(Boolean).join(", "), mobile: DB.resume.mobile, resume: JSON.parse(JSON.stringify(DB.resume)) });
      save(); render(); return toast("Applied! The employer can now see your resume.");
    }
    if (a === "ics") { var jj = findJob(id), d = new Date(jj.last + "T00:00:00"); d.setDate(d.getDate() - 2); var ds = ymd(d).replace(/-/g, ""); return download("job-reminder.ics", "text/calendar", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Bharat HIE//Jobs//EN\r\nBEGIN:VEVENT\r\nUID:" + jj.id + "@bharathie\r\nDTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z\r\nDTSTART;VALUE=DATE:" + ds + "\r\nSUMMARY:Apply: " + jj.title.slice(0, 60) + " (last date " + fmtDate(jj.last) + ")\r\nDESCRIPTION:" + (jj.org + " " + (jj.url || "")).replace(/[,;]/g, " ") + "\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"); }
    if (a === "print") { var pj = S.job; return printHTML('<div style="font-family:Arial;padding:20px"><h2>' + esc(pj.title) + "</h2><p><b>" + esc(pj.org) + "</b></p><p>Location: " + esc((pj.district || "") + ", " + pj.state) + "<br>Posts: " + esc(pj.vac) + "<br>Pay: " + esc(pay(pj)) + "<br>How to apply: " + esc(pj.mode) + "<br>Last date: " + esc(fmtDate(pj.last)) + "</p><p>" + esc(pj.note || pj.desc || "") + "</p><p>Source: " + esc(pj.url || "Bharat HIE Jobs") + "</p></div>"); }
    if (a === "alert") { var lab = (S.f.cat === "all" ? "All jobs" : CATS.filter(function (c) { return c.k === S.f.cat; })[0].t) + (S.f.state ? " in " + S.f.state : " in India"); if (DB.alert && !confirmSwap()) { DB.alert = null; save(); render(); return toast("Job alert removed."); } DB.alert = { cat: S.f.cat, state: S.f.state, label: lab }; save(); render(); return toast("Alert saved: " + lab); }
    if (a === "mic") return voice();
    if (a === "obnext") { var pp = P(); if ((S.ob || 0) === 1 && !pp.cats.length) return toast("Choose at least one type of work."); if ((S.ob || 0) === 1 && !pp.roles.length) { pp.cats.forEach(function (c) { if (!pp.roles.some(function (r) { return roleCat(r) === c; })) pp.roles = pp.roles.concat(ROLES[c]); }); } S.ob = Math.min(5, (S.ob || 0) + 1); S.tab = "onboard"; save(); render(); return scrollTop(); }
    if (a === "obback") { S.ob = Math.max(0, (S.ob || 0) - 1); render(); return scrollTop(); }
    if (a === "obcat") { var p1 = P(), ix = p1.cats.indexOf(v); if (ix >= 0) { p1.cats.splice(ix, 1); p1.roles = p1.roles.filter(function (r) { return roleCat(r) !== v; }); } else { if (p1.cats.length >= 3) return toast("Choose up to 3 types of work."); p1.cats.push(v); } save(); return render(); }
    if (a === "obrole") { var p2 = P(), ir = p2.roles.indexOf(v); if (ir >= 0) p2.roles.splice(ir, 1); else p2.roles.push(v); save(); return render(); }
    if (a === "obtype") { var p3 = P(), it = p3.types.indexOf(v); if (it >= 0) p3.types.splice(it, 1); else p3.types.push(v); save(); return render(); }
    if (a === "obdone") { var p4 = P(); DB.pref = JSON.parse(JSON.stringify(p4)); DB.prefDraft = null; var rr = R(); if (!rr.name) { rr.name = p4.name; rr.mobile = p4.mobile; rr.district = p4.district; rr.village = p4.village; rr.state = p4.state; rr.role = p4.cats[0] || rr.role; if (p4.course) rr.edu[0].c = p4.course; rr.langs = p4.langs || rr.langs; } save(); S.tab = "foryou"; S.ob = 0; render(); scrollTop(); return toast("Your matches are ready."); }
    if (a === "obedit") { DB.prefDraft = DB.pref ? JSON.parse(JSON.stringify(DB.pref)) : null; S.tab = "onboard"; S.ob = DB.pref ? 1 : 0; S.job = null; render(); return scrollTop(); }
    if (a === "obcancel") { DB.prefDraft = null; save(); S.tab = "foryou"; return render(); }
    // resume
    if (a === "rstep") { S.step = +v; render(); return scrollTop(); }
    if (a === "radd") { var l = t.getAttribute("data-l"); R()[l].push(l === "edu" ? { c: "", i: "", y: "", m: "" } : { r: "", o: "", f: "", t: "", d: "" }); save(); return render(); }
    if (a === "rdel") { R()[t.getAttribute("data-l")].splice(+t.getAttribute("data-i"), 1); save(); return render(); }
    if (a === "sadd") { var inp = document.getElementById("jb-skill"); if (inp && inp.value.trim()) { R().skills.push(inp.value.trim()); save(); render(); } return; }
    if (a === "ssug") { R().skills.push(v); save(); return render(); }
    if (a === "sdel") { R().skills.splice(+t.getAttribute("data-i"), 1); save(); return render(); }
    if (a === "tpl") { S.rtpl = v; return render(); }
    if (a === "suggest") { var r = R(), role = { doctor: "doctor", nursing: "nurse", asha: "community health worker", lab: "lab / pharmacy professional", para: "paramedic", admin: "office and data assistant", support: "hospital support worker", local: "local service worker" }[r.role] || "health worker"; r.objective = "Dedicated " + role + " candidate from " + (r.district || "my district") + " seeking a job where I can serve patients and my community. I am hard-working, punctual and ready to learn, and I can speak " + (r.langs || "the local language") + " with patients and families."; save(); return render(); }
    if (a === "rprint") return printHTML(resumeHTML(R(), S.rtpl));
    if (a === "rdoc") return download(((R().name || "resume").replace(/[^\w ]/g, "").trim() || "resume") + ".doc", "application/msword", "<html><head><meta charset='utf-8'></head><body>" + resumeHTML(R(), S.rtpl) + "</body></html>");
    // employers
    if (a === "edemo") { DB.emp = DEMO_EMP; save(); S.empView = "dash"; render(); return toast("Employer dashboard loaded. Try posting a job!"); }
    if (a === "ereg") {
      var g = function (k) { var el = document.getElementById("je-" + k); return el ? el.value.trim() : ""; };
      if (!g("name") || !g("person") || !/\d{10}/.test(g("mobile").replace(/\D/g, "")) || !g("district")) return toast("Please fill name, contact person, a 10-digit mobile and district.");
      DB.emp = { id: uid(), name: g("name"), kind: g("kind"), hfr: g("hfr"), person: g("person"), mobile: g("mobile"), email: g("email"), state: g("state"), district: g("district"), taluka: g("taluka"), verified: false };
      save(); S.empView = "dash"; render(); return toast("Registered! Now post your first job.");
    }
    if (a === "eout") { DB.emp = null; save(); return render(); }
    if (a === "edash") { S.empView = "dash"; S.edit = null; render(); return scrollTop(); }
    if (a === "epost") { S.empView = "post"; S.edit = null; render(); return scrollTop(); }
    if (a === "eedit") { S.empView = "post"; S.edit = id; render(); return scrollTop(); }
    if (a === "eapps") { S.empView = "apps"; S.empJob = id; render(); return scrollTop(); }
    if (a === "eclose") { DB.jobs.forEach(function (j) { if (j.id === id) { if (isOpen(j)) { var y = new Date(); y.setDate(y.getDate() - 1); j.last = ymd(y); } else { var n = new Date(); n.setDate(n.getDate() + 14); j.last = ymd(n); } } }); save(); return render(); }
    if (a === "epublish") {
      var q = function (k) { var el = document.getElementById("jp-" + k); return el ? el.value.trim() : ""; }, E = myEmp();
      if (!q("title") || !q("last")) return toast("Job title and last date are needed.");
      var job = { src: "portal", emp: E.id, org: E.name + (E.verified ? "" : " (verification pending)"), title: q("title"), cat: q("cat"), vac: +q("vac") || 1, type: q("type"), payMin: +q("pmin") || 0, payMax: +q("pmax") || 0, qualIdx: +q("qual"), exp: q("exp"), area: q("area"), taluka: q("taluka"), district: q("district"), state: E.state, last: q("last"), mode: q("mode"), walkin: q("walkin"), roles: q("role") ? [q("role")] : [], desc: q("desc"), sector: /Government/.test(E.kind) ? "Government" : /NGO/.test(E.kind) ? "NGO" : "Private", perks: [].slice.call(document.querySelectorAll(".jp-perk:checked")).map(function (c) { return c.value; }), posted: ymd(new Date()) };
      if (S.edit) { DB.jobs.forEach(function (j, i) { if (j.id === S.edit) { job.id = j.id; job.posted = j.posted; DB.jobs[i] = job; } }); } else { job.id = uid(); DB.jobs.unshift(job); }
      if (E.demo) job.demo = false;
      save(); S.empView = "dash"; S.edit = null; render(); scrollTop(); return toast("Published! It now shows in Find a job.");
    }
    if (a === "ecsv") { var rows = [["Name", "Qualification", "Experience", "Village", "Mobile", "Status"]].concat(appsFor(id).map(function (x) { return [x.name, x.qual, x.exp, x.village, x.mobile, x.status]; })); return download("applicants.csv", "text/csv", rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(","); }).join("\n")); }
    if (a === "eview") { var ap = DB.apps.filter(function (x) { return x.name === t.getAttribute("data-n") && x.resume; })[0]; if (ap) printHTML(resumeHTML(ap.resume, "simple")); return; }
  }
  function confirmSwap() { return S.f.cat !== DB.alert.cat || S.f.state !== DB.alert.state; }
  function onChange(e) {
    var t = e.target, root = document.getElementById("jb-root"); if (!root || !root.contains(t)) return;
    if (t.hasAttribute("data-p")) { var pk = t.getAttribute("data-p"); P()[pk] = t.type === "checkbox" ? t.checked : t.value; save(); if (t.type === "radio") render(); return; }
    var f = t.getAttribute("data-f");
    if (f) { S.f[f] = t.type === "checkbox" ? t.checked : t.value; return render(); }
    if (t.getAttribute("data-j") === "estage") {
      var nm = t.getAttribute("data-n"), jid = t.getAttribute("data-id"), hit = false;
      DB.apps.forEach(function (x) { if (x.job === jid && x.name === nm) { x.status = t.value; hit = true; } });
      if (!hit) { DB.demoStatus = DB.demoStatus || {}; DB.demoStatus[nm] = t.value; }
      save(); render(); return toast(nm + " → " + t.value);
    }
    if (t.getAttribute("data-j") === "photo" && t.files && t.files[0]) {
      var rd = new FileReader(); rd.onload = function () { var img = new Image(); img.onload = function () { var c = document.createElement("canvas"), s = 160 / Math.max(img.width, img.height); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); R().photo = c.toDataURL("image/jpeg", .8); save(); render(); }; img.src = rd.result; }; rd.readAsDataURL(t.files[0]);
    }
    if (t.hasAttribute("data-r") && t.tagName === "SELECT") { R()[t.getAttribute("data-r")] = t.value; save(); render(); }
  }
  function onInput(e) {
    var t = e.target, root = document.getElementById("jb-root"); if (!root || !root.contains(t)) return;
    if (t.id === "jb-q") { S.f.q = t.value; clearTimeout(onInput.tm); onInput.tm = setTimeout(function () { var pos = t.selectionStart; render(); var n = document.getElementById("jb-q"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); return; }
    if (t.hasAttribute("data-p") && t.type !== "radio" && t.type !== "checkbox") { P()[t.getAttribute("data-p")] = t.value; save(); return; }
    if (t.hasAttribute("data-r")) { R()[t.getAttribute("data-r")] = t.value; save(); refreshPreview(); return; }
    if (t.hasAttribute("data-rl")) { R()[t.getAttribute("data-rl")][+t.getAttribute("data-i")][t.getAttribute("data-k")] = t.value; save(); refreshPreview(); }
  }
  function onKey(e) {
    if (e.key === "Escape" && document.getElementById("jb-root") && document.getElementById("jb-root").classList.contains("on")) close();
    if (e.key === "Enter" && e.target.id === "jb-skill") { e.preventDefault(); var v = e.target.value.trim(); if (v) { R().skills.push(v); save(); render(); var n = document.getElementById("jb-skill"); if (n) n.focus(); } }
  }
  function refreshPreview() { var p = document.getElementById("jb-rp"); if (p) p.innerHTML = resumeHTML(R(), S.rtpl); if (S.pendingApply && DB.resume.name && DB.resume.mobile && S.step === 4) { /* stays pending until user returns */ } }
  function scrollTop() { var b = document.querySelector("#jb-root .jb-body"); if (b) b.scrollTop = 0; }
  function voice() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast("Voice search is not supported in this browser. Please type instead.");
    try { var r = new SR(); r.lang = "en-IN"; r.onresult = function (ev) { S.f.q = ev.results[0][0].transcript; render(); }; r.onerror = function () { toast("Could not hear clearly. Please try again or type."); }; r.start(); toast("Listening… say the job or place"); } catch (e) { toast("Voice search is not available here."); }
  }

  /* ------------------------------ open/close ----------------------------- */
  function ensureRoot() {
    var r = document.getElementById("jb-root"); if (r) return r;
    r = document.createElement("div"); r.id = "jb-root";
    r.innerHTML = '<div class="jb-shell" role="dialog" aria-label="Jobs and livelihood"><header class="jb-top"><button class="jb-x0" data-j="close" aria-label="Close">←</button><div class="jb-top-t"><b>Jobs & Livelihood</b><span>Health jobs · local work · resume · employers</span></div><button class="jb-x0" data-j="close" aria-label="Close">✕</button></header><nav class="jb-tabs"></nav><div class="jb-body"></div></div>';
    document.body.appendChild(r);
    r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput);
    return r;
  }
  function open(tab) { var r = ensureRoot(); S.tab = tab || (DB.pref ? "foryou" : "onboard"); if (S.tab === "onboard") S.ob = 0; S.job = null; r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); scrollTop(); }
  function close() { if (DB.pref) { DB.seenIds = (DB.seenIds || []).concat(myMatches().map(function (m) { return m.j.id; })).filter(function (x, i, a) { return a.indexOf(x) === i; }); save(); } var r = document.getElementById("jb-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openJobs = open;
  document.addEventListener("keydown", onKey);

  /* -------------------------------- styles ------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    "#jb-root{position:fixed;inset:0;z-index:99998;display:none;background:rgba(15,23,42,.5);backdrop-filter:blur(3px)}#jb-root.on{display:flex;justify-content:center}",
    ".jb-shell{width:100%;max-width:1180px;margin:0 auto;background:#F5F8FC;display:flex;flex-direction:column;box-shadow:0 0 60px rgba(0,0,0,.3);font-family:'Source Sans 3',system-ui,sans-serif;color:#14213D}",
    ".jb-top{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#1A73E8;color:#fff}.jb-top-t{flex:1}.jb-top-t b{display:block;font-size:18px}.jb-top-t span{font-size:12.5px;opacity:.9}",
    ".jb-x0{width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:17px;cursor:pointer}",
    ".jb-tabs{display:flex;gap:4px;padding:8px 12px 0;background:#fff;border-bottom:1px solid #E3E9F2;overflow-x:auto}.jb-tabs button{flex:none;border:0;background:none;padding:10px 14px;font:600 14.5px inherit;font-family:inherit;color:#4A5A75;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap}.jb-tabs button.on{color:#1A73E8;border-color:#1A73E8}",
    ".jb-body{flex:1;overflow-y:auto;overflow-x:hidden;min-width:0;width:100%}.jb-in{padding:18px 20px 60px;max-width:1120px;margin:0 auto}",
    ".jb-hero{display:flex;gap:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;background:linear-gradient(135deg,#1A73E8,#0B57D0);color:#fff;border-radius:18px;padding:22px 24px;margin-bottom:14px}.jb-hero.alt{background:linear-gradient(135deg,#0F766E,#0E9F6E)}.jb-hero h2{margin:4px 0 6px;font-size:24px;line-height:1.2}.jb-hero p{margin:0;max-width:640px;opacity:.95;font-size:14.5px;line-height:1.5}",
    ".jb-eye{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.85}.jb-hero-k{display:flex;gap:10px}.jb-hero-k div{background:rgba(255,255,255,.16);border-radius:12px;padding:10px 14px;text-align:center;min-width:92px}.jb-hero-k b{display:block;font-size:22px}.jb-hero-k span{font-size:12px}",
    ".jb-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #D7E0EC;border-radius:12px;padding:6px 8px 6px 14px;margin-bottom:10px}.jb-search input{flex:1;border:0;outline:0;font:15px inherit;font-family:inherit;padding:6px 0;background:none}.jb-search.sm{margin:8px 0}",
    ".jb-mic{border:0;background:#EEF4FE;border-radius:10px;width:40px;height:36px;font-size:17px;cursor:pointer}",
    ".jb-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:6px}.jb-chip{flex:none;border:1px solid #D7E0EC;background:#fff;border-radius:999px;padding:7px 12px;font:600 13.5px inherit;font-family:inherit;color:#33425E;cursor:pointer;white-space:nowrap}.jb-chip.on{background:#1A73E8;border-color:#1A73E8;color:#fff}",
    ".jb-filters{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.jb-filters select{max-width:100%;min-width:0}.jb-filters select,.jb-fl select,.jb-fl input,.jb-fl textarea{border:1px solid #D7E0EC;border-radius:10px;padding:8px 10px;font:14px inherit;font-family:inherit;background:#fff;color:#14213D}",
    ".jb-chk{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;padding:4px 8px}",
    ".jb-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 10px}.jb-count{font-weight:700;color:#4A5A75}.jb-row-a{display:flex;gap:6px}",
    ".jb-link{border:0;background:none;color:#1A73E8;font:600 14px inherit;font-family:inherit;cursor:pointer;padding:6px}",
    ".jb-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:10px}",
    ".jb-card{position:relative;display:flex;gap:12px;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:14px 44px 14px 14px;cursor:pointer;transition:box-shadow .15s}.jb-card:hover{box-shadow:0 6px 18px rgba(20,33,61,.08)}",
    ".jb-card-ic{flex:none;width:44px;height:44px;border-radius:12px;background:#EEF4FE;display:grid;place-items:center;font-size:22px}.jb-card-ic.big{width:58px;height:58px;font-size:28px}",
    ".jb-card-t{font-weight:700;font-size:15.5px;line-height:1.3}.jb-card-o{font-size:13.5px;color:#4A5A75;margin-top:2px}.jb-card-m{font-size:13px;color:#5B6B86;margin-top:6px}.jb-card-p{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}",
    ".jb-pill{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px;background:#F0F3F8;color:#4A5A75}.jb-pill a{cursor:pointer}.jb-pill.blue{background:#E8F0FE;color:#1A56C4}.jb-pill.green{background:#E6F4EA;color:#137333}.jb-pill.amber{background:#FEF3C7;color:#92400E}.jb-pill.red{background:#FDE8E8;color:#B91C1C}.jb-pill.violet{background:#F1E8FD;color:#6B21A8}.jb-pill.gray{background:#EEF0F3;color:#6B7280}",
    ".jb-star{position:absolute;top:10px;right:10px;border:0;background:none;font-size:20px;color:#9AA6B8;cursor:pointer}.jb-star.on{color:#F59E0B}",
    ".jb-empty{background:#fff;border:1px dashed #C9D4E3;border-radius:14px;padding:22px;text-align:center;color:#5B6B86}",
    ".jb-safe,.jb-note,.jb-tips{background:#FFF8E6;border:1px solid #F5DFA6;border-radius:12px;padding:12px 14px;font-size:13.5px;margin:12px 0;line-height:1.5}.jb-note{background:#EEF4FE;border-color:#CFDDF8}.jb-tips{background:#ECFDF5;border-color:#B7EBD0}",
    ".jb-back{border:0;background:none;color:#1A73E8;font:600 14px inherit;font-family:inherit;cursor:pointer;padding:4px 0 10px}",
    ".jb-detail{background:#fff;border:1px solid #E3E9F2;border-radius:16px;padding:20px}.jb-d-h{display:flex;gap:14px}.jb-d-h h2{margin:0;font-size:21px}",
    ".jb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:16px 0}.jb-kv{background:#F7F9FC;border-radius:10px;padding:9px 12px}.jb-kv span{display:block;font-size:12px;color:#5B6B86}.jb-kv b{font-size:14px}",
    ".jb-detail h3{font-size:15px;margin:16px 0 6px}.jb-ul{margin:4px 0;padding-left:20px;font-size:14px;line-height:1.6}",
    ".jb-apply{margin:16px 0 8px}.jb-btn{display:inline-block;border:0;background:#1A73E8;color:#fff;border-radius:12px;padding:13px 20px;font:700 15px inherit;font-family:inherit;cursor:pointer;text-decoration:none}.jb-btn.sm{padding:10px 16px;font-size:14px}",
    ".jb-ghost{display:inline-block;border:1px solid #CBD6E6;background:#fff;color:#1A56C4;border-radius:10px;padding:9px 13px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;text-decoration:none}.jb-ghost.sm{padding:5px 9px;font-size:12.5px}",
    ".jb-acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.jb-mini{font-size:12.5px;color:#5B6B86;margin:6px 0;line-height:1.5}.jb-done{background:#E6F4EA;color:#137333;border-radius:10px;padding:12px;font-weight:600}",
    ".jb-h2{font-size:18px;margin:20px 0 10px}",
    ".jb-tbl{overflow-x:auto;background:#fff;border:1px solid #E3E9F2;border-radius:12px}.jb-tbl table{width:100%;border-collapse:collapse;font-size:13.5px}.jb-tbl th{text-align:left;background:#F7F9FC;padding:9px 10px;font-size:12px;color:#5B6B86;text-transform:uppercase;letter-spacing:.04em}.jb-tbl td{padding:10px;border-top:1px solid #EEF2F7;vertical-align:top}.jb-tbl small{color:#5B6B86}.jb-tda{white-space:nowrap}.jb-tda .jb-ghost{margin:2px}",
    ".jb-steps{display:flex;gap:3px}.jb-steps i{width:18px;height:6px;border-radius:3px;background:#E3E9F2}.jb-steps i.on{background:#1A73E8}",
    ".jb-rsteps{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.jb-rsteps button{border:1px solid #D7E0EC;background:#fff;border-radius:999px;padding:6px 12px;font:600 13px inherit;font-family:inherit;cursor:pointer;color:#4A5A75}.jb-rsteps button.on{background:#1A73E8;color:#fff;border-color:#1A73E8}.jb-rsteps button.done{color:#137333;border-color:#B7EBD0}",
    ".jb-rwrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:900px){.jb-rwrap{grid-template-columns:1fr}}",
    ".jb-rform{background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:16px}.jb-rprev{position:sticky;top:0;align-self:start}",
    ".jb-paper{background:#fff;border:1px solid #D7E0EC;border-radius:6px;padding:22px;box-shadow:0 4px 16px rgba(20,33,61,.08)}",
    ".jb-form2{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}.jb-fl{display:flex;flex-direction:column;gap:4px;margin:6px 0}.jb-fl span{font-size:12.5px;font-weight:600;color:#4A5A75}",
    ".jb-rowbox{border:1px solid #EEF2F7;border-radius:12px;padding:10px;margin-bottom:8px}.jb-x{border:0;background:none;color:#B91C1C;font-size:12.5px;cursor:pointer}",
    ".jb-rnav{display:flex;justify-content:space-between;margin-top:14px}.jb-tpls{display:flex;gap:6px}.jb-tpls button{flex:1;border:1px solid #D7E0EC;background:#fff;border-radius:10px;padding:10px;font:600 13.5px inherit;font-family:inherit;cursor:pointer}.jb-tpls button.on{border-color:#1A73E8;background:#EEF4FE;color:#1A56C4}",
    ".jb-steps3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:8px}.jb-steps3 div{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px;font-weight:600;font-size:14px}.jb-steps3 b{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#0F766E;color:#fff;margin-right:8px;font-size:13px}",
    ".jb-emp-h{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap}.jb-emp-h h2{margin:2px 0;font-size:22px}.jb-emp-h .jb-eye{color:#0F766E}",
    ".jb-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:14px 0}.jb-kpi{background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 14px}.jb-kpi b{display:block;font-size:24px;color:#0F766E}.jb-kpi span{font-size:12.5px;color:#5B6B86}",
    ".jb-kanban{display:grid;grid-template-columns:repeat(6,minmax(170px,1fr));gap:8px;overflow-x:auto;padding-bottom:6px}.jb-col{background:#EEF2F7;border-radius:12px;padding:8px;min-height:120px}.jb-col-h{font-weight:700;font-size:13px;margin:2px 4px 8px;display:flex;justify-content:space-between}.jb-col-h span{background:#fff;border-radius:999px;padding:0 8px}",
    ".jb-app{background:#fff;border-radius:10px;padding:9px;margin-bottom:6px;font-size:13px}.jb-app small{display:block;color:#5B6B86}.jb-app-a{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}.jb-app-a a{color:#1A56C4;font-weight:600;cursor:pointer;text-decoration:none}.jb-app-a select{font-size:12px;border:1px solid #D7E0EC;border-radius:8px;padding:3px}",
    ".jb-srcs{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px}.jb-src{display:block;background:#fff;border:1px solid #E3E9F2;border-radius:12px;padding:12px 14px;text-decoration:none;color:#14213D}.jb-src:hover{border-color:#1A73E8}.jb-src b{display:block;font-size:14.5px;color:#1A56C4}.jb-src span{font-size:13px;color:#5B6B86}",
    ".jb-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#14213D;color:#fff;padding:11px 18px;border-radius:12px;font-size:14px;z-index:100000;box-shadow:0 8px 24px rgba(0,0,0,.25)}",
    "@media(max-width:760px){.jb-in{padding:12px 12px 80px}.jb-hero h2{font-size:20px}.jb-list{grid-template-columns:1fr}.jb-hero-k{width:100%}.jb-hero-k div{flex:1;min-width:0}.jb-steps3{grid-template-columns:1fr}}",
    "#jb-print{display:none}@media print{html.jb-printing body>*:not(#jb-print){display:none!important}html.jb-printing #jb-print{display:block!important}html.jb-printing .jb-paper{border:0;box-shadow:none}}",
    "#jb-root h2,#jb-root h3{font-family:'Source Sans 3',system-ui,sans-serif!important;font-weight:700!important;letter-spacing:0!important;color:inherit!important}#jb-root .jb-h2,#jb-root .jb-detail h2,#jb-root .jb-emp-h h2{color:#14213D!important}#jb-root .jb-hero h2{color:#fff!important}",
    "#jb-root .jb-btn{background:#fff!important;color:#111827!important;border:1.5px solid #1F2937!important;box-shadow:0 2px 0 #1F2937!important}#jb-root .jb-btn:hover{background:#F3F4F6!important}",
    "#jb-root .jb-ghost{background:#fff!important;color:#1F2937!important;border:1px solid #D1D5DB!important}",
    "#jb-root .jb-chip.on,#jb-root .jb-rsteps button.on,#jb-root .jb-tpls button.on{background:#F3F4F6!important;color:#111827!important;border:2px solid #1F2937!important;font-weight:700!important}",
    "#jb-root .jb-tabs button.on{color:#111827!important;border-bottom:3px solid #1F2937!important;font-weight:700!important}",
    "#jb-root .jb-top{background:#1A73E8!important}#jb-root .jb-hero{background:linear-gradient(135deg,#1A73E8,#0B57D0)!important}#jb-root .jb-hero.alt{background:linear-gradient(135deg,#0F766E,#0E9F6E)!important}",
    ".jb-ring{flex:none;width:54px;height:54px;border-radius:50%;display:grid;place-items:center}.jb-ring span{width:42px;height:42px;border-radius:50%;background:#fff;display:grid;place-items:center;font-weight:800;font-size:13px;color:#14213D}",
    ".jb-mcard{padding-right:14px}.jb-why{list-style:none;margin:8px 0 0;padding:0;font-size:12.5px;line-height:1.5}.jb-why li:before{display:inline-block;width:16px;font-weight:700}.jb-why li.y:before{content:'✓';color:#137333}.jb-why li.m:before{content:'•';color:#B45309}.jb-why li.n:before{content:'✗';color:#B91C1C}",
    ".jb-prof{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:#fff;border:1px solid #E3E9F2;border-radius:14px;padding:12px 16px;margin-bottom:6px}.jb-prof>div:first-child{flex:1;min-width:220px}.jb-bar{height:8px;background:#E5E7EB;border-radius:6px;margin:6px 0;overflow:hidden}.jb-bar i{display:block;height:100%;background:#137333}",
    ".jb-ob{max-width:760px;margin:0 auto}.jb-obsteps{display:flex;align-items:center;justify-content:center;margin:6px 0}.jb-obsteps span{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#E5E7EB;color:#4A5A75;font-weight:700;font-size:13px}.jb-obsteps span.on{background:#1F2937;color:#fff}.jb-obsteps span.done{background:#DCFCE7;color:#137333}.jb-obsteps i{width:28px;height:2px;background:#E5E7EB}",
    ".jb-obcard{background:#fff;border:1px solid #E3E9F2;border-radius:16px;padding:18px 20px;margin:10px 0}.jb-chips.wrap{flex-wrap:wrap;overflow:visible}.jb-sub{font-weight:700;font-size:14px;margin:14px 0 6px}",
    ".jb-who{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}.jb-whoc{display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left;border:1px solid #D7E0EC;background:#fff;border-radius:14px;padding:14px;cursor:pointer;font-family:inherit}.jb-whoc span{font-size:26px}.jb-whoc b{font-size:15.5px}.jb-whoc small{color:#5B6B86}@media(max-width:600px){.jb-who{grid-template-columns:1fr}}",
    ".jb-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px}.jb-opt{display:flex;gap:8px;align-items:center;border:1px solid #D7E0EC;border-radius:10px;padding:10px 12px;font-size:14px;cursor:pointer;background:#fff}.jb-opt.on{border:2px solid #1F2937;background:#F3F4F6;font-weight:700}",
    ".jb-fit{display:flex;gap:14px;align-items:flex-start;background:#F7F9FC;border:1px solid #E3E9F2;border-radius:14px;padding:14px;margin:14px 0}",
    ".jb-tl{list-style:none;padding:0;margin:6px 0 10px;counter-reset:s}.jb-tl li{position:relative;padding:0 0 12px 34px;border-left:2px solid #E5E7EB;margin-left:12px;counter-increment:s}.jb-tl li:before{content:counter(s);position:absolute;left:-13px;top:0;width:24px;height:24px;border-radius:50%;background:#E5E7EB;display:grid;place-items:center;font-size:12px;font-weight:700}.jb-tl li.done:before{content:'✓';background:#DCFCE7;color:#137333}.jb-tl li.now:before{background:#1F2937;color:#fff}.jb-tl b{display:block;font-size:14px}.jb-tl span{font-size:13px;color:#5B6B86}",
    ".jb-launch{display:block;width:100%;max-width:380px;margin:14px 0 6px;padding:14px 20px;background:#1A73E8;color:#fff;border:0;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(26,115,232,.3)}"
  ].join("");
  document.head.appendChild(css);

  /* ---------------------- hook into the jobs services --------------------- */
  window.addEventListener("click", function (e) {
    var tile = e.target.closest && e.target.closest('[data-a="svc-pick"][data-s="jobs"]');
    if (tile) { e.preventDefault(); e.stopPropagation(); open(); }
  }, true);
  function injectLaunch() {
    var heads = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < heads.length; i++) {
      var tx = heads[i].textContent.trim();
      if (tx === "AI-based Jobs") {
        var host = heads[i].parentElement;
        if (host && !host.querySelector(".jb-launch") && !heads[i].closest("#jb-root")) {
          var b = document.createElement("button"); b.className = "jb-launch"; b.textContent = "💼  Open Jobs & Livelihood  →";
          b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); });
          (heads[i].nextElementSibling || heads[i]).insertAdjacentElement("afterend", b);
        }
      }
    }
  }
  var sch = false, mo = new MutationObserver(function () { if (sch) return; sch = true; requestAnimationFrame(function () { sch = false; injectLaunch(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  injectLaunch();
})();
