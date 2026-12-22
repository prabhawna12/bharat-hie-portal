/* ============================================================================
   Government Schemes module  —  web port of the SETU app "GovernmentSchemes"
   Browse hub -> scheme detail -> "Find schemes for you" eligibility wizard.
   Self-contained: injects a launch button into the portal's "Insurance & govt
   schemes" (key: scheme) service dashboard. Demo data, health-focused.
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------- data ---------------------------------- */
  // categories
  var CATS = [
    { k: "all",        label: "All",              icon: "📋" },
    { k: "health",     label: "Health & Wellness", icon: "🏥" },
    { k: "women",      label: "Women & Child",     icon: "🤰" },
    { k: "senior",     label: "Senior Citizens",   icon: "🧓" },
    { k: "disability", label: "Differently-abled", icon: "♿" },
    { k: "insurance",  label: "Insurance",         icon: "🛡️" },
    { k: "farmer",     label: "Farmers",           icon: "🌾" }
  ];

  // Each scheme carries display content + eligibility metadata (elig) used by
  // the wizard.  elig: gender any|female, minAge/maxAge, maxIncome (null=any),
  // cats ['any']|[general,obc,sc,st], residence any|rural|urban, flags required.
  var SCHEMES = [
    {
      id: "pmjay", cat: "health", icon: "🏥",
      name: "Ayushman Bharat PM-JAY",
      dept: "National Health Authority, Govt. of India",
      launchedBy: "Launched 23 Sep 2018",
      objective: "Cashless health cover of ₹5 lakh per family per year for secondary and tertiary hospitalisation, for poor and vulnerable families.",
      features: [
        { icon: "💳", title: "₹5 lakh cover", desc: "Per family, per year" },
        { icon: "🏥", title: "Cashless", desc: "At 29,000+ empanelled hospitals" },
        { icon: "👪", title: "No family cap", desc: "All members covered" },
        { icon: "🩺", title: "1,900+ procedures", desc: "Medical & surgical packages" }
      ],
      impact: [
        { indicator: "Beneficiary families", figure: "Over 12 crore" },
        { indicator: "Ayushman cards issued", figure: "Over 35 crore" },
        { indicator: "Hospital admissions", figure: "Over 7.5 crore" }
      ],
      eligibility: [
        "Families identified by SECC 2011 deprivation criteria",
        "Rural & urban poor as per occupational categories",
        "No restriction on family size, age or gender"
      ],
      benefits: [
        "₹5,00,000 cover per family per year",
        "Covers pre-hospitalisation (3 days) and post-hospitalisation (15 days)",
        "Cashless and paperless at any empanelled hospital in India"
      ],
      documents: ["Aadhaar card", "Ration card / SECC details", "Mobile number"],
      link: "https://pmjay.gov.in/",
      elig: { gender: "any", minAge: null, maxAge: null, maxIncome: 300000, cats: ["any"], residence: "any", flags: ["bpl"] }
    },
    {
      id: "mjpjay", cat: "health", icon: "🏥",
      name: "Mahatma Jyotiba Phule Jan Arogya Yojana (MJPJAY)",
      dept: "State Health Assurance Society, Maharashtra",
      launchedBy: "Maharashtra state health scheme",
      objective: "Cashless quality medical care for identified diseases through a network of empanelled hospitals for the people of Maharashtra.",
      features: [
        { icon: "💳", title: "₹5 lakh cover", desc: "Per family, per year" },
        { icon: "🏥", title: "1,350+ hospitals", desc: "Empanelled across the state" },
        { icon: "🩺", title: "1,350+ procedures", desc: "Including organ transplants" },
        { icon: "📄", title: "Yellow/Orange card", desc: "Ration-card based" }
      ],
      impact: [
        { indicator: "Covered families", figure: "Over 2.2 crore" },
        { indicator: "Empanelled hospitals", figure: "1,350+" }
      ],
      eligibility: [
        "Families holding Yellow / Orange / Antyodaya / Annapurna ration cards",
        "Residents of Maharashtra",
        "Farmers of 14 distressed districts"
      ],
      benefits: [
        "₹5,00,000 per family per year (merged with PM-JAY)",
        "Cashless treatment for 1,350+ procedures",
        "Follow-up package for selected surgeries"
      ],
      documents: ["Ration card (Yellow/Orange)", "Aadhaar / photo ID", "Valid referral"],
      link: "https://www.jeevandayee.gov.in/",
      elig: { gender: "any", minAge: null, maxAge: null, maxIncome: 300000, cats: ["any"], residence: "any", flags: ["bpl"] }
    },
    {
      id: "jsy", cat: "women", icon: "🤰",
      name: "Janani Suraksha Yojana (JSY)",
      dept: "Ministry of Health & Family Welfare",
      launchedBy: "Launched under the National Health Mission",
      objective: "Reduce maternal and newborn mortality by promoting institutional delivery among poor pregnant women through cash assistance.",
      features: [
        { icon: "💵", title: "Cash assistance", desc: "₹700 urban / ₹1,400 rural" },
        { icon: "🏥", title: "Institutional delivery", desc: "At govt / accredited centres" },
        { icon: "👩‍⚕️", title: "ASHA support", desc: "Escort and counselling" }
      ],
      impact: [
        { indicator: "Beneficiaries per year", figure: "Over 1 crore women" },
        { indicator: "Institutional births", figure: "Rose to 89%+" }
      ],
      eligibility: [
        "Pregnant women from BPL / SC / ST households",
        "Low-performing states: all pregnant women",
        "Up to 2 live births for cash assistance"
      ],
      benefits: [
        "₹1,400 cash (rural) / ₹700 (urban) on institutional delivery",
        "Free delivery and C-section at public facilities",
        "ASHA incentive for facilitating the delivery"
      ],
      documents: ["JSY / MCP card", "Aadhaar", "Bank account", "BPL / caste certificate"],
      link: "https://nhm.gov.in/",
      elig: { gender: "female", minAge: 19, maxAge: 49, maxIncome: null, cats: ["any"], residence: "any", flags: ["pregnant"] }
    },
    {
      id: "pmmvy", cat: "women", icon: "🤱",
      name: "Pradhan Mantri Matru Vandana Yojana (PMMVY)",
      dept: "Ministry of Women & Child Development",
      launchedBy: "Launched 1 Jan 2017",
      objective: "Maternity benefit to partially compensate wage loss and ensure nutrition for pregnant women and lactating mothers for the first child.",
      features: [
        { icon: "💵", title: "₹5,000 benefit", desc: "In instalments, first child" },
        { icon: "🍼", title: "₹6,000 2nd child", desc: "If the child is a girl" },
        { icon: "🏦", title: "Direct transfer", desc: "To the mother's account" }
      ],
      impact: [
        { indicator: "Beneficiaries", figure: "Over 3 crore women" },
        { indicator: "Amount disbursed", figure: "Over ₹17,000 crore" }
      ],
      eligibility: [
        "Pregnant & lactating women for the first living child",
        "₹6,000 for the second child if it is a girl",
        "Excludes regular govt / PSU employees"
      ],
      benefits: [
        "₹5,000 in instalments for the first child",
        "Additional support under JSY on institutional delivery",
        "Promotes early registration and ANC check-ups"
      ],
      documents: ["MCP card", "Aadhaar of mother & husband", "Bank passbook"],
      link: "https://wcd.nic.in/schemes/pradhan-mantri-matru-vandana-yojana",
      elig: { gender: "female", minAge: 19, maxAge: 49, maxIncome: null, cats: ["any"], residence: "any", flags: ["pregnant"] }
    },
    {
      id: "rbsk", cat: "women", icon: "🧒",
      name: "Rashtriya Bal Swasthya Karyakram (RBSK)",
      dept: "Ministry of Health & Family Welfare",
      launchedBy: "Launched Feb 2013",
      objective: "Early identification and free care for the '4 Ds' in children 0–18 years: Defects at birth, Diseases, Deficiencies and Development delays.",
      features: [
        { icon: "🔍", title: "Free screening", desc: "At schools & Anganwadis" },
        { icon: "🩺", title: "30+ conditions", desc: "Covered at no cost" },
        { icon: "🏥", title: "Free treatment", desc: "Including surgeries" }
      ],
      impact: [
        { indicator: "Children screened/year", figure: "Over 25 crore" },
        { indicator: "Mobile health teams", figure: "12,000+" }
      ],
      eligibility: [
        "All children 0–6 years at Anganwadi centres",
        "All children 6–18 years in govt & aided schools",
        "Free follow-up at District Early Intervention Centres"
      ],
      benefits: [
        "Free health screening and diagnosis",
        "Free tertiary care and surgeries (e.g. congenital heart defects)",
        "Referral support and transport"
      ],
      documents: ["Child's Aadhaar (if any)", "School / Anganwadi enrolment"],
      link: "https://nhm.gov.in/",
      elig: { gender: "any", minAge: 0, maxAge: 18, maxIncome: null, cats: ["any"], residence: "any", flags: [] }
    },
    {
      id: "dialysis", cat: "health", icon: "🩸",
      name: "PM National Dialysis Programme",
      dept: "Ministry of Health & Family Welfare",
      launchedBy: "Launched 2016 under NHM",
      objective: "Free dialysis services to poor patients with end-stage kidney disease at District Hospitals, in PPP mode.",
      features: [
        { icon: "🩸", title: "Free dialysis", desc: "For BPL patients" },
        { icon: "🏥", title: "District hospitals", desc: "Close-to-home access" },
        { icon: "♾️", title: "Lifelong support", desc: "As medically needed" }
      ],
      impact: [
        { indicator: "Dialysis sessions", figure: "Over 1.7 crore" },
        { indicator: "Districts covered", figure: "600+" }
      ],
      eligibility: [
        "Patients with chronic kidney disease requiring dialysis",
        "Priority to BPL and economically weaker patients"
      ],
      benefits: [
        "Free haemodialysis sessions",
        "Free consumables for eligible patients",
        "Available at the district level"
      ],
      documents: ["Nephrologist prescription", "BPL / income proof", "Aadhaar"],
      link: "https://nhm.gov.in/",
      elig: { gender: "any", minAge: null, maxAge: null, maxIncome: 300000, cats: ["any"], residence: "any", flags: ["bpl"] }
    },
    {
      id: "janaushadhi", cat: "health", icon: "💊",
      name: "Pradhan Mantri Bhartiya Janaushadhi Pariyojana",
      dept: "Dept. of Pharmaceuticals, Govt. of India",
      launchedBy: "Relaunched 2015",
      objective: "Provide quality generic medicines at affordable prices to all through dedicated Janaushadhi Kendras.",
      features: [
        { icon: "💊", title: "50–90% cheaper", desc: "Than branded medicines" },
        { icon: "🏪", title: "14,000+ Kendras", desc: "Across the country" },
        { icon: "✅", title: "Quality assured", desc: "WHO-GMP certified" }
      ],
      impact: [
        { indicator: "Kendras open", figure: "14,000+" },
        { indicator: "Citizen savings", figure: "Over ₹30,000 crore" }
      ],
      eligibility: ["Open to all citizens — no eligibility conditions"],
      benefits: [
        "Generic medicines at a fraction of branded prices",
        "1,900+ medicines and 300+ surgical items",
        "Available to everyone over the counter"
      ],
      documents: ["None — walk in with a prescription"],
      link: "https://janaushadhi.gov.in/",
      elig: { gender: "any", minAge: null, maxAge: null, maxIncome: null, cats: ["any"], residence: "any", flags: [] }
    },
    {
      id: "nphce", cat: "senior", icon: "🧓",
      name: "National Programme for Health Care of the Elderly",
      dept: "Ministry of Health & Family Welfare",
      launchedBy: "Launched 2010–11",
      objective: "Dedicated, accessible and affordable health care to elderly people (60+) through the public health system.",
      features: [
        { icon: "🏥", title: "Geriatric OPDs", desc: "At district hospitals" },
        { icon: "🧑‍⚕️", title: "Trained staff", desc: "In elderly care" },
        { icon: "🏠", title: "Home-based care", desc: "Guidance for families" }
      ],
      impact: [
        { indicator: "Geriatric units", figure: "At 700+ districts" }
      ],
      eligibility: [
        "Citizens aged 60 years and above",
        "Free services at public health facilities"
      ],
      benefits: [
        "Free geriatric OPD and ward services",
        "Rehabilitation and physiotherapy",
        "Aids and appliances for the elderly"
      ],
      documents: ["Age proof / Aadhaar"],
      link: "https://nhm.gov.in/",
      elig: { gender: "any", minAge: 60, maxAge: null, maxIncome: null, cats: ["any"], residence: "any", flags: ["senior"] }
    },
    {
      id: "igoaps", cat: "senior", icon: "👴",
      name: "Indira Gandhi National Old Age Pension (IGNOAPS)",
      dept: "Ministry of Rural Development",
      launchedBy: "Part of the National Social Assistance Programme",
      objective: "Monthly pension to help older persons from below-poverty-line households meet basic needs.",
      features: [
        { icon: "💵", title: "₹200–₹500/mo", desc: "Central share; states add more" },
        { icon: "👴", title: "60+ BPL", desc: "Age-based slabs" },
        { icon: "🏦", title: "Direct transfer", desc: "To bank / post office" }
      ],
      impact: [
        { indicator: "Beneficiaries", figure: "Over 2.2 crore" }
      ],
      eligibility: [
        "Aged 60 years or above",
        "Belonging to a BPL household",
        "₹500/month for beneficiaries aged 80+"
      ],
      benefits: [
        "₹200/month (60–79) and ₹500/month (80+) central share",
        "Topped up by most state governments",
        "Paid directly into the beneficiary's account"
      ],
      documents: ["Age proof", "BPL card", "Aadhaar", "Bank account"],
      link: "https://nsap.nic.in/",
      elig: { gender: "any", minAge: 60, maxAge: null, maxIncome: 100000, cats: ["any"], residence: "any", flags: ["bpl", "senior"] }
    },
    {
      id: "pmsby", cat: "insurance", icon: "🛡️",
      name: "Pradhan Mantri Suraksha Bima Yojana (PMSBY)",
      dept: "Ministry of Finance",
      launchedBy: "Launched 2015",
      objective: "Accidental death and disability insurance cover at a very low premium for bank account holders.",
      features: [
        { icon: "💳", title: "₹20/year", desc: "Premium only" },
        { icon: "🛡️", title: "₹2 lakh cover", desc: "Accidental death" },
        { icon: "🔄", title: "Auto-renew", desc: "From bank account" }
      ],
      impact: [
        { indicator: "Enrolments", figure: "Over 48 crore" },
        { indicator: "Claims paid", figure: "Over ₹2,900 crore" }
      ],
      eligibility: [
        "Age 18–70 years",
        "Holding a savings bank / post office account",
        "Auto-debit consent for the premium"
      ],
      benefits: [
        "₹2,00,000 for accidental death / full disability",
        "₹1,00,000 for partial disability",
        "Premium of just ₹20 per year"
      ],
      documents: ["Bank account", "Aadhaar", "Nominee details"],
      link: "https://www.jansuraksha.gov.in/",
      elig: { gender: "any", minAge: 18, maxAge: 70, maxIncome: null, cats: ["any"], residence: "any", flags: [] }
    },
    {
      id: "pmjjby", cat: "insurance", icon: "🧬",
      name: "Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY)",
      dept: "Ministry of Finance",
      launchedBy: "Launched 2015",
      objective: "Life insurance cover (any cause of death) at an affordable premium for bank account holders.",
      features: [
        { icon: "💳", title: "₹436/year", desc: "Premium only" },
        { icon: "🧬", title: "₹2 lakh cover", desc: "Death, any cause" },
        { icon: "🔄", title: "Auto-renew", desc: "From bank account" }
      ],
      impact: [
        { indicator: "Enrolments", figure: "Over 20 crore" },
        { indicator: "Claims paid", figure: "Over ₹16,000 crore" }
      ],
      eligibility: [
        "Age 18–50 years (cover continues to 55)",
        "Holding a savings bank account",
        "Auto-debit consent for the premium"
      ],
      benefits: [
        "₹2,00,000 life cover for any cause of death",
        "Premium of ₹436 per year",
        "Easy enrolment through your bank"
      ],
      documents: ["Bank account", "Aadhaar", "Nominee details"],
      link: "https://www.jansuraksha.gov.in/",
      elig: { gender: "any", minAge: 18, maxAge: 50, maxIncome: null, cats: ["any"], residence: "any", flags: [] }
    },
    {
      id: "niramaya", cat: "disability", icon: "♿",
      name: "Niramaya Health Insurance Scheme",
      dept: "National Trust, Ministry of Social Justice",
      launchedBy: "For persons with disabilities",
      objective: "Affordable health insurance for persons with autism, cerebral palsy, intellectual disability and multiple disabilities.",
      features: [
        { icon: "🛡️", title: "₹1 lakh cover", desc: "Per year" },
        { icon: "♿", title: "4 disabilities", desc: "Under the National Trust Act" },
        { icon: "🏥", title: "OPD + therapy", desc: "Covered" }
      ],
      impact: [
        { indicator: "Beneficiaries", figure: "Over 1 lakh" }
      ],
      eligibility: [
        "Persons with disabilities under the National Trust Act, 1999",
        "Valid disability certificate required",
        "Low premium; free for BPL families"
      ],
      benefits: [
        "₹1,00,000 health cover per year",
        "Covers OPD, therapies, corrective surgery",
        "Pre-existing conditions covered"
      ],
      documents: ["Disability certificate", "Aadhaar", "Income / BPL proof"],
      link: "https://thenationaltrust.gov.in/",
      elig: { gender: "any", minAge: null, maxAge: null, maxIncome: null, cats: ["any"], residence: "any", flags: ["disabled"] }
    },
    {
      id: "pmkisan", cat: "farmer", icon: "🌾",
      name: "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
      dept: "Ministry of Agriculture & Farmers Welfare",
      launchedBy: "Launched 24 Feb 2019",
      objective: "Income support of ₹6,000 per year to all landholding farmer families, in three equal instalments.",
      features: [
        { icon: "💵", title: "₹6,000/year", desc: "In 3 instalments" },
        { icon: "🌱", title: "All farmers", desc: "Landholding families" },
        { icon: "🏦", title: "Direct transfer", desc: "To bank accounts" }
      ],
      impact: [
        { indicator: "Beneficiary farmers", figure: "Over 11 crore" },
        { indicator: "Amount transferred", figure: "Over ₹3.4 lakh crore" }
      ],
      eligibility: [
        "Landholding farmer families",
        "Excludes income-tax payers and institutional landholders"
      ],
      benefits: [
        "₹2,000 every four months",
        "Credited straight to the bank account",
        "Online self-registration available"
      ],
      documents: ["Aadhaar", "Landholding papers", "Bank account"],
      link: "https://pmkisan.gov.in/",
      elig: { gender: "any", minAge: 18, maxAge: null, maxIncome: null, cats: ["any"], residence: "rural", flags: ["farmer"] }
    }
  ];

  var SITUATIONS = [
    { k: "bpl",      label: "BPL / Antyodaya household" },
    { k: "pregnant", label: "Pregnant / new mother" },
    { k: "senior",   label: "Senior citizen (60+)" },
    { k: "disabled", label: "Person with disability" },
    { k: "student",  label: "Student" },
    { k: "farmer",   label: "Farmer" }
  ];

  /* ------------------------------- state --------------------------------- */
  var SAVE_KEY = "gs-saved-v1";
  var state = { screen: "home", cat: "all", q: "", scheme: null, step: 0, profile: {}, results: [] };

  function saved() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"); } catch (e) { return []; } }
  function setSaved(a) { localStorage.setItem(SAVE_KEY, JSON.stringify(a)); }
  function isSaved(id) { return saved().indexOf(id) >= 0; }
  function toggleSave(id) { var a = saved(); var i = a.indexOf(id); if (i < 0) a.push(id); else a.splice(i, 1); setSaved(a); }
  function byId(id) { for (var i = 0; i < SCHEMES.length; i++) if (SCHEMES[i].id === id) return SCHEMES[i]; return null; }

  /* ------------------------------ helpers -------------------------------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function matches(s, p) {
    var e = s.elig;
    if (e.gender === "female" && p.gender !== "female") return false;
    if (e.minAge != null && p.age != null && p.age < e.minAge) return false;
    if (e.maxAge != null && p.age != null && p.age > e.maxAge) return false;
    if (e.maxIncome != null && p.income != null && p.income > e.maxIncome) return false;
    if (e.cats && e.cats[0] !== "any" && p.cat && e.cats.indexOf(p.cat) < 0) return false;
    if (e.residence && e.residence !== "any" && p.residence && p.residence !== e.residence) return false;
    if (e.flags && e.flags.length) { for (var i = 0; i < e.flags.length; i++) if ((p.flags || []).indexOf(e.flags[i]) < 0) return false; }
    return true;
  }

  /* -------------------------------- views -------------------------------- */
  function topBar(title, backScreen) {
    return '<div class="gs-top">' +
      '<button class="gs-ico-btn" data-gs="' + (backScreen ? "go:" + backScreen : "close") + '">' + (backScreen ? "←" : "✕") + '</button>' +
      '<div class="gs-top-t">' + esc(title) + '</div>' +
      '<button class="gs-ico-btn" data-gs="close">✕</button></div>';
  }

  function schemeCard(s) {
    var cat = CATS.filter(function (c) { return c.k === s.cat; })[0] || CATS[0];
    return '<button class="gs-card" data-gs="scheme:' + s.id + '">' +
      '<div class="gs-card-ic">' + s.icon + '</div>' +
      '<div class="gs-card-b">' +
      '<div class="gs-card-n">' + esc(s.name) + '</div>' +
      '<div class="gs-card-d">' + esc(s.dept) + '</div>' +
      '<div class="gs-chip">' + cat.icon + " " + esc(cat.label) + '</div>' +
      '</div>' +
      '<span class="gs-bm' + (isSaved(s.id) ? " on" : "") + '" data-gs="save:' + s.id + '">' + (isSaved(s.id) ? "★" : "☆") + '</span>' +
      '</button>';
  }

  function screenHome() {
    var list = SCHEMES.filter(function (s) {
      if (state.cat !== "all" && s.cat !== state.cat) return false;
      if (state.q) { var q = state.q.toLowerCase(); if ((s.name + " " + s.dept + " " + s.objective).toLowerCase().indexOf(q) < 0) return false; }
      return true;
    });
    var chips = CATS.map(function (c) {
      return '<button class="gs-catchip' + (state.cat === c.k ? " on" : "") + '" data-gs="cat:' + c.k + '">' + c.icon + " " + esc(c.label) + '</button>';
    }).join("");
    var sv = saved().length;
    return topBar("Government Schemes", null) +
      '<div class="gs-wrap">' +
      '<div class="gs-hero">' +
      '<div class="gs-hero-t">Find schemes you qualify for</div>' +
      '<div class="gs-hero-s">Answer a few quick questions and we\'ll match you to government schemes.</div>' +
      '<button class="gs-btn" data-gs="wizard">🔍  Find schemes for me</button>' +
      '</div>' +
      '<div class="gs-search"><span>🔎</span><input id="gs-q" placeholder="Search schemes" value="' + esc(state.q) + '"></div>' +
      (sv ? '<button class="gs-saved-link" data-gs="savedlist">★ My saved schemes (' + sv + ')</button>' : "") +
      '<div class="gs-chips">' + chips + '</div>' +
      '<div class="gs-sec-h">' + list.length + ' scheme' + (list.length === 1 ? "" : "s") + '</div>' +
      '<div class="gs-list">' + (list.length ? list.map(schemeCard).join("") : '<div class="gs-empty">No schemes match your search.</div>') + '</div>' +
      '</div>';
  }

  function screenSavedList() {
    var list = saved().map(byId).filter(Boolean);
    return topBar("My saved schemes", "home") +
      '<div class="gs-wrap">' +
      '<div class="gs-list">' + (list.length ? list.map(schemeCard).join("") : '<div class="gs-empty">You haven\'t saved any schemes yet.</div>') + '</div>' +
      '</div>';
  }

  function section(title, inner) { return '<div class="gs-sec"><div class="gs-sec-t">' + esc(title) + '</div>' + inner + '</div>'; }

  function screenScheme() {
    var s = state.scheme; if (!s) return screenHome();
    var cat = CATS.filter(function (c) { return c.k === s.cat; })[0] || CATS[0];
    var feats = s.features.map(function (f) {
      return '<div class="gs-feat"><div class="gs-feat-ic">' + f.icon + '</div><div><div class="gs-feat-t">' + esc(f.title) + '</div><div class="gs-feat-d">' + esc(f.desc) + '</div></div></div>';
    }).join("");
    var impact = s.impact.map(function (i) {
      return '<div class="gs-impact"><div class="gs-impact-f">' + esc(i.figure) + '</div><div class="gs-impact-i">' + esc(i.indicator) + '</div></div>';
    }).join("");
    var elig = s.eligibility.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("");
    var bens = s.benefits.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("");
    var docs = s.documents.map(function (x) { return '<span class="gs-doc">📄 ' + esc(x) + '</span>'; }).join("");
    return topBar("Scheme details", "home") +
      '<div class="gs-wrap">' +
      '<div class="gs-dhero">' +
      '<div class="gs-dhero-ic">' + s.icon + '</div>' +
      '<div class="gs-dhero-n">' + esc(s.name) + '</div>' +
      '<div class="gs-chip light">' + cat.icon + " " + esc(cat.label) + '</div>' +
      '<div class="gs-dhero-l">' + esc(s.launchedBy) + ' · ' + esc(s.dept) + '</div>' +
      '<button class="gs-bm-wide' + (isSaved(s.id) ? " on" : "") + '" data-gs="save:' + s.id + '">' + (isSaved(s.id) ? "★ Saved" : "☆ Save scheme") + '</button>' +
      '</div>' +
      section("Objective", '<p class="gs-p">' + esc(s.objective) + '</p>') +
      section("Key features", '<div class="gs-feats">' + feats + '</div>') +
      section("Impact", '<div class="gs-impacts">' + impact + '</div>') +
      section("Who is eligible", '<ul class="gs-ul">' + elig + '</ul>') +
      section("Benefits", '<ul class="gs-ul">' + bens + '</ul>') +
      section("Documents required", '<div class="gs-docs">' + docs + '</div>') +
      section("How to apply", '<ol class="gs-ol"><li>Check your eligibility and keep the documents ready.</li><li>Visit the official portal or your nearest common service centre / facility.</li><li>Fill the application and submit the required documents.</li><li>Track your application status online.</li></ol>' +
        '<a class="gs-btn" href="' + esc(s.link) + '" target="_blank" rel="noopener">Open the official website ↗</a>') +
      '</div>';
  }

  /* ------------------------------- wizard -------------------------------- */
  var STEPS = [
    { key: "gender", q: "What is your gender?", type: "single",
      opts: [{ v: "male", l: "Male" }, { v: "female", l: "Female" }, { v: "other", l: "Other" }] },
    { key: "age", q: "What is your age?", type: "number", ph: "Age in years" },
    { key: "residence", q: "Where do you live?", type: "single",
      opts: [{ v: "rural", l: "🏡 Rural" }, { v: "urban", l: "🏙️ Urban" }] },
    { key: "cat", q: "Your social category", type: "single",
      opts: [{ v: "general", l: "General" }, { v: "obc", l: "OBC" }, { v: "sc", l: "SC" }, { v: "st", l: "ST" }] },
    { key: "flags", q: "Do any of these apply to you?", sub: "Select all that apply", type: "multi", opts: SITUATIONS.map(function (s) { return { v: s.k, l: s.label }; }) },
    { key: "income", q: "Annual household income", type: "number", ph: "e.g. 180000 (₹ per year)" }
  ];

  function screenWizard() {
    var step = STEPS[state.step];
    var pct = Math.round((state.step) / STEPS.length * 100);
    var cur = state.profile[step.key];
    var body;
    if (step.type === "number") {
      body = '<input class="gs-input" id="gs-wz" type="number" inputmode="numeric" placeholder="' + esc(step.ph) + '" value="' + (cur != null ? esc(cur) : "") + '">';
    } else if (step.type === "multi") {
      var sel = cur || [];
      body = '<div class="gs-opts">' + step.opts.map(function (o) {
        var on = sel.indexOf(o.v) >= 0;
        return '<button class="gs-opt' + (on ? " on" : "") + '" data-gs="multi:' + o.v + '"><span class="gs-opt-box">' + (on ? "✓" : "") + '</span>' + esc(o.l) + '</button>';
      }).join("") + '</div>';
    } else {
      body = '<div class="gs-opts">' + step.opts.map(function (o) {
        return '<button class="gs-opt' + (cur === o.v ? " on" : "") + '" data-gs="pick:' + o.v + '">' + esc(o.l) + '</button>';
      }).join("") + '</div>';
    }
    var lastStep = state.step === STEPS.length - 1;
    return '<div class="gs-top"><button class="gs-ico-btn" data-gs="wzback">←</button>' +
      '<div class="gs-top-t">Find schemes for me</div>' +
      '<button class="gs-ico-btn" data-gs="close">✕</button></div>' +
      '<div class="gs-wrap">' +
      '<div class="gs-prog"><div class="gs-prog-bar" style="width:' + pct + '%"></div></div>' +
      '<div class="gs-step-n">Step ' + (state.step + 1) + ' of ' + STEPS.length + '</div>' +
      '<div class="gs-q">' + esc(step.q) + '</div>' +
      (step.sub ? '<div class="gs-q-sub">' + esc(step.sub) + '</div>' : "") +
      body +
      '<div class="gs-wz-nav">' +
      (state.step > 0 ? '<button class="gs-btn ghost" data-gs="wzback">← Back</button>' : '') +
      '<button class="gs-btn" data-gs="wznext">' + (lastStep ? "See eligible schemes" : "Next →") + '</button>' +
      '</div>' +
      '<button class="gs-skip" data-gs="wznext">Skip this question</button>' +
      '</div>';
  }

  function screenResults() {
    var list = state.results;
    var p = state.profile;
    var chips = [];
    if (p.gender) chips.push(p.gender);
    if (p.age != null) chips.push(p.age + " yrs");
    if (p.residence) chips.push(p.residence);
    if (p.cat) chips.push(p.cat.toUpperCase());
    if (p.income != null) chips.push("₹" + Number(p.income).toLocaleString("en-IN") + "/yr");
    return topBar("Eligible schemes", "home") +
      '<div class="gs-wrap">' +
      '<div class="gs-res-head">' +
      '<div class="gs-res-n">' + list.length + ' scheme' + (list.length === 1 ? "" : "s") + ' matched</div>' +
      '<div class="gs-res-p">Based on: ' + chips.map(function (c) { return '<span class="gs-chip light">' + esc(c) + '</span>'; }).join(" ") + '</div>' +
      '<div class="gs-res-note">This is an indicative match. Confirm final eligibility on the official portal.</div>' +
      '</div>' +
      '<div class="gs-list">' + (list.length ? list.map(schemeCard).join("") : '<div class="gs-empty">No schemes matched. Try the browse list instead.</div>') + '</div>' +
      '<button class="gs-btn ghost" data-gs="wizard">↺ Start over</button>' +
      '</div>';
  }

  /* ------------------------------- render -------------------------------- */
  function render() {
    var root = document.getElementById("gs-root");
    if (!root) return;
    var html;
    switch (state.screen) {
      case "scheme": html = screenScheme(); break;
      case "wizard": html = screenWizard(); break;
      case "results": html = screenResults(); break;
      case "savedlist": html = screenSavedList(); break;
      default: html = screenHome();
    }
    root.querySelector(".gs-scroll").innerHTML = html;
    root.querySelector(".gs-scroll").scrollTop = 0;
    var q = document.getElementById("gs-q");
    if (q) q.addEventListener("input", function () { state.q = this.value; var l = SCHEMES.filter(function (s) { if (state.cat !== "all" && s.cat !== state.cat) return false; var qq = state.q.toLowerCase(); return (s.name + " " + s.dept + " " + s.objective).toLowerCase().indexOf(qq) >= 0; }); var box = root.querySelector(".gs-list"); var sh = root.querySelector(".gs-sec-h"); if (box) box.innerHTML = l.length ? l.map(schemeCard).join("") : '<div class="gs-empty">No schemes match your search.</div>'; if (sh) sh.textContent = l.length + " scheme" + (l.length === 1 ? "" : "s"); });
  }

  function go(screen) { state.screen = screen; render(); }

  /* ------------------------------- actions ------------------------------- */
  function onClick(e) {
    var t = e.target.closest("[data-gs]");
    if (!t) return;
    var a = t.getAttribute("data-gs");
    e.preventDefault();
    if (a === "close") { close(); return; }
    if (a.indexOf("go:") === 0) { go(a.slice(3)); return; }
    if (a === "savedlist") { go("savedlist"); return; }
    if (a === "wizard") { state.step = 0; state.profile = {}; go("wizard"); return; }
    if (a.indexOf("cat:") === 0) { state.cat = a.slice(4); render(); return; }
    if (a.indexOf("scheme:") === 0) { state.scheme = byId(a.slice(7)); go("scheme"); return; }
    if (a.indexOf("save:") === 0) { toggleSave(a.slice(5)); render(); return; }
    if (a.indexOf("pick:") === 0) { state.profile[STEPS[state.step].key] = a.slice(5); render(); return; }
    if (a.indexOf("multi:") === 0) {
      var v = a.slice(6); var key = STEPS[state.step].key; var arr = state.profile[key] || [];
      var i = arr.indexOf(v); if (i < 0) arr.push(v); else arr.splice(i, 1); state.profile[key] = arr; render(); return;
    }
    if (a === "wzback") { if (state.step > 0) { state.step--; render(); } else go("home"); return; }
    if (a === "wznext") {
      var step = STEPS[state.step];
      if (step.type === "number") { var el = document.getElementById("gs-wz"); if (el && el.value !== "") state.profile[step.key] = Number(el.value); }
      if (state.step < STEPS.length - 1) { state.step++; render(); }
      else { state.results = SCHEMES.filter(function (s) { return matches(s, state.profile); }); go("results"); }
      return;
    }
  }

  /* ------------------------------- open/close ---------------------------- */
  function ensureRoot() {
    var root = document.getElementById("gs-root");
    if (root) return root;
    root = document.createElement("div");
    root.id = "gs-root";
    root.innerHTML = '<div class="gs-phone"><div class="gs-scroll"></div></div>';
    root.addEventListener("click", onClick);
    document.body.appendChild(root);
    return root;
  }
  function open() { var r = ensureRoot(); state.screen = "home"; state.cat = "all"; state.q = ""; r.classList.add("on"); document.documentElement.style.overflow = "hidden"; render(); }
  function close() { var r = document.getElementById("gs-root"); if (r) r.classList.remove("on"); document.documentElement.style.overflow = ""; }
  window.openGovSchemes = open;

  /* ------------------------------- styles -------------------------------- */
  var css = document.createElement("style");
  css.textContent = [
    '#gs-root{position:fixed;inset:0;z-index:99999;display:none;background:rgba(15,23,42,.55);backdrop-filter:blur(3px);justify-content:center;align-items:stretch}',
    '#gs-root.on{display:flex}',
    '.gs-phone{width:100%;max-width:460px;margin:0 auto;background:#F4F7FB;display:flex;flex-direction:column;box-shadow:0 0 60px rgba(0,0,0,.3)}',
    '.gs-scroll{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;font-family:"DM Sans",system-ui,sans-serif;color:#0F2744}',
    '.gs-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:8px;padding:12px 10px;background:#0B5FA5;color:#fff}',
    '.gs-top-t{flex:1;text-align:center;font-weight:700;font-size:16px}',
    '.gs-ico-btn{width:34px;height:34px;border:none;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:17px;cursor:pointer}',
    '.gs-wrap{padding:16px 16px 40px}',
    '.gs-hero{background:linear-gradient(135deg,#0B5FA5,#1686C8);color:#fff;border-radius:18px;padding:20px;margin-bottom:16px}',
    '.gs-hero-t{font-size:20px;font-weight:700;margin-bottom:6px}',
    '.gs-hero-s{font-size:13.5px;opacity:.92;line-height:1.5;margin-bottom:16px}',
    '.gs-btn{display:block;width:100%;background:#FF8F3F;color:#fff;border:none;border-radius:13px;padding:14px;font-size:15px;font-weight:700;cursor:pointer;text-align:center;text-decoration:none;box-shadow:0 4px 12px rgba(255,143,63,.3)}',
    '.gs-btn.ghost{background:#fff;color:#0B5FA5;border:1.5px solid #CFE0F0;box-shadow:none;margin-top:14px}',
    '.gs-hero .gs-btn{background:#fff;color:#0B5FA5;box-shadow:none}',
    '.gs-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #E1E8F0;border-radius:12px;padding:11px 14px;margin-bottom:12px}',
    '.gs-search input{flex:1;border:none;outline:none;font-size:14.5px;background:transparent;font-family:inherit}',
    '.gs-saved-link{display:block;width:100%;text-align:left;background:#FFF4EA;color:#C2601A;border:none;border-radius:10px;padding:10px 14px;font-weight:600;font-size:13.5px;cursor:pointer;margin-bottom:12px}',
    '.gs-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:10px}',
    '.gs-catchip{flex:0 0 auto;background:#fff;border:1px solid #E1E8F0;border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;color:#3C5574;cursor:pointer;white-space:nowrap}',
    '.gs-catchip.on{background:#0B5FA5;color:#fff;border-color:#0B5FA5}',
    '.gs-sec-h{font-size:13px;font-weight:700;color:#5A7291;margin:4px 2px 10px;text-transform:uppercase;letter-spacing:.3px}',
    '.gs-list{display:flex;flex-direction:column;gap:12px}',
    '.gs-card{display:flex;align-items:flex-start;gap:12px;width:100%;text-align:left;background:#fff;border:1px solid #E7EDF4;border-radius:15px;padding:14px;cursor:pointer;position:relative}',
    '.gs-card:hover{border-color:#9FC4E6;box-shadow:0 3px 12px rgba(11,95,165,.08)}',
    '.gs-card-ic{width:44px;height:44px;flex:0 0 44px;border-radius:12px;background:#EAF3FB;display:flex;align-items:center;justify-content:center;font-size:22px}',
    '.gs-card-b{flex:1;min-width:0}',
    '.gs-card-n{font-weight:700;font-size:14.5px;line-height:1.3;margin-bottom:3px}',
    '.gs-card-d{font-size:12px;color:#7389A4;margin-bottom:7px}',
    '.gs-chip{display:inline-block;background:#EAF3FB;color:#0B5FA5;font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:999px}',
    '.gs-chip.light{background:rgba(255,255,255,.22);color:#fff}',
    '.gs-bm{position:absolute;top:12px;right:12px;font-size:18px;color:#C7D4E2}',
    '.gs-bm.on{color:#FF8F3F}',
    '.gs-empty{text-align:center;color:#7389A4;padding:30px 10px;font-size:14px}',
    '.gs-dhero{background:linear-gradient(135deg,#0B5FA5,#1686C8);color:#fff;border-radius:18px;padding:22px 18px;margin-bottom:16px;text-align:center}',
    '.gs-dhero-ic{font-size:40px;margin-bottom:8px}',
    '.gs-dhero-n{font-size:19px;font-weight:700;line-height:1.3;margin-bottom:10px}',
    '.gs-dhero-l{font-size:12px;opacity:.9;margin-top:10px}',
    '.gs-bm-wide{margin-top:14px;background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:10px;padding:9px 18px;font-weight:600;font-size:13.5px;cursor:pointer}',
    '.gs-bm-wide.on{background:#FF8F3F;border-color:#FF8F3F}',
    '.gs-sec{background:#fff;border:1px solid #E7EDF4;border-radius:15px;padding:16px;margin-bottom:13px}',
    '.gs-sec-t{font-size:15px;font-weight:700;margin-bottom:12px;color:#0F2744}',
    '.gs-p{font-size:14px;line-height:1.6;color:#2B4761;margin:0}',
    '.gs-feats{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.gs-feat{display:flex;gap:9px;align-items:flex-start;background:#F6F9FC;border-radius:11px;padding:11px}',
    '.gs-feat-ic{font-size:20px}',
    '.gs-feat-t{font-size:13px;font-weight:700;color:#0F2744}',
    '.gs-feat-d{font-size:11.5px;color:#6E86A2;line-height:1.35}',
    '.gs-impacts{display:flex;flex-direction:column;gap:8px}',
    '.gs-impact{display:flex;justify-content:space-between;align-items:center;background:#F6F9FC;border-radius:10px;padding:11px 13px}',
    '.gs-impact-f{font-size:16px;font-weight:800;color:#0B5FA5}',
    '.gs-impact-i{font-size:12.5px;color:#5A7291;text-align:right;max-width:60%}',
    '.gs-ul,.gs-ol{margin:0;padding-left:20px}',
    '.gs-ul li,.gs-ol li{font-size:13.5px;line-height:1.55;color:#2B4761;margin-bottom:7px}',
    '.gs-docs{display:flex;flex-wrap:wrap;gap:8px}',
    '.gs-doc{background:#F6F9FC;border:1px solid #E7EDF4;border-radius:9px;padding:7px 11px;font-size:12.5px;color:#3C5574}',
    '.gs-ol+.gs-btn{margin-top:14px}',
    '.gs-prog{height:7px;background:#E1E8F0;border-radius:99px;overflow:hidden;margin-bottom:14px}',
    '.gs-prog-bar{height:100%;background:#0B5FA5;border-radius:99px;transition:width .25s}',
    '.gs-step-n{font-size:12px;font-weight:700;color:#5A7291;letter-spacing:.3px;margin-bottom:8px}',
    '.gs-q{font-size:20px;font-weight:700;line-height:1.3;margin-bottom:6px}',
    '.gs-q-sub{font-size:13px;color:#6E86A2;margin-bottom:16px}',
    '.gs-q+.gs-opts,.gs-q+.gs-input{margin-top:16px}',
    '.gs-opts{display:flex;flex-direction:column;gap:10px}',
    '.gs-opt{display:flex;align-items:center;gap:11px;background:#fff;border:1.5px solid #E1E8F0;border-radius:13px;padding:15px 16px;font-size:15px;font-weight:600;color:#1E3A5C;cursor:pointer;text-align:left}',
    '.gs-opt.on{border-color:#0B5FA5;background:#EAF3FB;color:#0B5FA5}',
    '.gs-opt-box{width:22px;height:22px;flex:0 0 22px;border:2px solid #C7D4E2;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:14px;color:#0B5FA5}',
    '.gs-opt.on .gs-opt-box{border-color:#0B5FA5;background:#0B5FA5;color:#fff}',
    '.gs-input{width:100%;box-sizing:border-box;border:1.5px solid #E1E8F0;border-radius:13px;padding:15px 16px;font-size:16px;font-family:inherit;outline:none}',
    '.gs-input:focus{border-color:#0B5FA5}',
    '.gs-wz-nav{display:flex;gap:10px;margin-top:22px}',
    '.gs-wz-nav .gs-btn{flex:1;margin:0}',
    '.gs-wz-nav .gs-btn.ghost{flex:0 0 42%}',
    '.gs-skip{display:block;margin:14px auto 0;background:none;border:none;color:#7389A4;font-size:13px;cursor:pointer;text-decoration:underline}',
    '.gs-res-head{background:#fff;border:1px solid #E7EDF4;border-radius:15px;padding:16px;margin-bottom:14px}',
    '.gs-res-n{font-size:18px;font-weight:700;color:#0B5FA5;margin-bottom:8px}',
    '.gs-res-p{display:flex;flex-wrap:wrap;gap:6px}',
    '.gs-res-p .gs-chip.light{background:#EAF3FB;color:#0B5FA5}',
    '.gs-res-note{font-size:12px;color:#8094AC;margin-top:10px;line-height:1.5}',
    '.ss-tile[data-s="scheme"] .ic{background:#EAF3FB!important}.ss-tile[data-s="scheme"] .ic svg{stroke:#0B5FA5!important}'
  ].join("");
  document.head.appendChild(css);

  /* -------------------- hook into the schemes service -------------------- */
  // 1) Direct tile click (capture phase).
  document.addEventListener("click", function (e) {
    var tile = e.target.closest('[data-a="svc-pick"][data-s="scheme"]');
    if (tile) { e.preventDefault(); e.stopPropagation(); open(); }
  }, true);

  // 2) Fallback: inject a launch button into the service dashboard.
  function injectLaunch() {
    var heads = document.querySelectorAll("h1,h2,h3");
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].textContent.trim() === "Insurance & govt schemes") {
        var host = heads[i].parentElement;
        if (host && !host.querySelector(".gs-launch")) {
          var b = document.createElement("button");
          b.className = "gs-launch";
          b.textContent = "🏛️  Open Government Schemes  →";
          b.style.cssText = "display:block;width:100%;max-width:360px;margin:16px 0 4px;padding:15px 20px;background:#0B5FA5;color:#fff;border:none;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(11,95,165,.3)";
          b.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); });
          var desc = heads[i].nextElementSibling;
          (desc || heads[i]).insertAdjacentElement("afterend", b);
        }
      }
    }
  }
  var scheduled = false;
  var mo = new MutationObserver(function () { if (scheduled) return; scheduled = true; requestAnimationFrame(function () { scheduled = false; injectLaunch(); }); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  injectLaunch();
})();
