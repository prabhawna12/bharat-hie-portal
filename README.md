# Bharat HIE Portal: web source

A single-page web portal (no build step). Open `index.html` in a browser, or serve the folder:

    npx serve .        # or: python3 -m http.server 8080

## Files
- `index.html`: the whole portal (all screens, demo data, 190+ countries, translations, leader photos embedded)
- `bh.css`, `bh.js`: home page used for every country, health card section, footer
- `typo.css`: site-wide typography (Source Serif 4 + Source Sans 3 from Google Fonts)
- `mob.css`, `mob.js`: phone layout (fixed app bar, bottom tab bar, menu sheet) at 760px and below
- `img/`: photos used on the India home page and the health card

## Turning it into a mobile app (prompt for Claude Code)
> Wrap this static web portal into an Android and iOS app with Capacitor. Keep `index.html` as the entry point,
> copy all files into the web directory, set the app id `in.bharathie.portal` and the name "Bharat HIE".
> Add a splash screen and app icon, respect safe-area insets, and make the Android back button go back
> inside the app instead of closing it.

## Features that only work inside claude.ai
The page calls `window.claude.use(...)` for these. Outside claude.ai they return nothing and the portal keeps working without them:
- Health assistant (AI chat): `sample`
- Excel / file downloads: `downloads`
- Saving a signed-in user's data: `db` and `user`

In the app, replace them with your own API, or hide the buttons.

## Data
All citizen, staff and activity data is demonstration data. Do not enter real patient data until the app runs on an approved government server.

## Updates (latest)
- Header: blinking "Help" button between Contact and More (SOS menu inside).
- Each service: "Find a real … near you" block with live Google Maps search links (maps.js).
- Each service: FAQ box with up to 100 AI-generated questions, a search filter, and an Ask box with a mic for speech-to-text (faq.js).
  Note: AI answers (`sample`) and the mic (`dictation`) only work when the page is opened as a claude.ai artifact. Outside claude.ai (e.g. a Capacitor app) the FAQ box falls back gracefully, so wire in your own AI API and speech recognition (Web Speech API / native plugin) there.
- Maharashtra health directory (dir.js + data/mh_dir.js): about 24,100 registered facilities in all 36 districts
  (2,422 PHCs, 9,569 sub-centres, 1,062 Ayushman Arogya Mandirs, 594 CHCs/rural hospitals, 3,782 hospitals,
  3,794 clinics, 660 labs, pharmacies, AYUSH), 303 NABL labs with phone numbers, and the 463 NLEM 2022 essential medicines.
  Sources: NHA health facility registry (open-data compilation), NABL directory, NLEM 2022. Works offline too.
- Care loop (loop.js): every service can open a patient by Bharat HIE ID or mobile, see the 9-step care pathway
  (identity, first contact, screening, consultation, diagnostics, medicines, referral, follow-up, loop closed),
  record its own step, and hand over to the next service. Doctors see the same loop and shared timeline.
  Services are ordered by the care flow; lifestyle and community services come last.
- Country pack (i18n.js): full translation of the interface, service names and descriptions into Hindi, Arabic,
  Bengali, Nepali, Sinhala and Swahili; local names for key services in 12 countries (IN, MY, ID, AE, SA, GB, US,
  BD, NP, LK, KE, NG); official centre counts with their source. Services with no published official count show
  "Data not available" instead of an estimate. Changing the country switches the language and the local details.

## Source files
- source/i18n/: English master list, the six translation files, country names/counts (country.json) and logic.js.
  Edit them and run `python3 source/i18n/build_i18n.py` to rebuild i18n.js.
- source/directory/build_mh_dir.py: script that built data/mh_dir.js from the public registries (needs the source CSVs).
- Fresh blue theme (theme.js): moves every blue on the site (CSS, inline styles, SVG fills) to one fresh blue
  family around #1A73E8. Near-black text and grey neutrals are unchanged. Change HUE at the top to adjust.
- Layout (layout.js): Chief Minister Live and Doctor-on-duty banners beside the services list; floating
  health-assistant button hidden; tricolour, orange and green lines removed. Buttons use dark grey, not blue (theme.js).

## country2.js
- Honorifics before every head of state/government (Shri, H.H., HRH, His Majesty, The Rt Hon, H.E. ...), Shri/Smt. before Chief Ministers.
- Governor box removed on request (India does not show Governors).
- Health Card and app keep the original images in every country; only the leader photo on the card changes with the country.
- Outside India the staff photo becomes a neutral placeholder; "Add photo" stores your own photo per country in this browser.
- Header logo/name 20% bigger, WHO News belt bigger in fresh blue, plain white background, "Doctors on duty" removed.

## india111.js
- All-India official figure, source and date for 24 of the 111 services; the rest say "No official national figure" (no estimates).
- "Open the 111-service data page" button above the services (India only) and an All-India box inside every service panel.

## svcdash.js + data/osm/
- Clicking a service opens its own dashboard: state and India counts, Near me (browser location or district/PIN), directory with phone, doctors by category, FAQ, citizen tools.
- Maharashtra = government facility registry (data/mh_dir.js) + OpenStreetMap places that are not in the registry; phones from OSM are matched onto registry places within 400 m with a shared name word.
- Other states = OpenStreetMap only (data/osm/<state>.js). © OpenStreetMap contributors, ODbL; Geofabrik extracts of 7 Dec 2026.
- Southern states (AP, Karnataka, Kerala, TN, Telangana, Puducherry, Lakshadweep, A&N) need the southern-zone .pbf.
- Rebuild: source/osm/pbf.c (gcc -O2 pbf.c -lz), run modes R, W, N per zone file, then build.py and out.py.

## mh.js (SETU Mental Health module)
- Shown at the top of the Mental health services and NMHP dashboards.
- Profiles with date of birth (family members, consent), 9 age groups with their concerns; each concern shows check, self-help programme, professional and UK/AU/FI benchmark.
- Public-domain validated tools with official scoring: PHQ-9, GAD-7, WHO-5, K10, PSS-10, EPDS, AUDIT-C, GDS-15, SCOFF, UCLA-3, PSC-17. Licensed tools (ASQ-3, M-CHAT-R/F, SDQ, Vanderbilt, SCARED, CRAFFT, DASS-21, PCL-5, ISI, C-SSRS, Mini-Cog, MoCA, AD8, Zarit, CBI) listed with how to access, not reproduced.
- Safety items (PHQ-9 q9, EPDS q10) and risk words override everything with country crisis numbers.
- Mood check-in and journal, 21 programmes (7–90 days), AI companion (adults, `sample` capability), professional guide, printable reports. Data in localStorage key setu-mh-v1.

## jobs.js (Jobs & Livelihood module)
- Opens from the "AI-based Jobs" tile and from a launch button on its dashboard; `window.openJobs()` opens it directly. The separate "Health jobs & recruitment" service was removed, so the portal lists 111 services.
- First open: a 6-step form (about you, work wanted, where and how far, education / experience / registration / age, work preferences and minimum pay) builds a profile. "For you" then shows every open job with a match % and reasons (post, place, qualification per post, age limit, pay, job type, sector), grouped into Best matches, Good matches and "Almost — see what is missing", with tips to unlock more jobs. Job detail adds "How well this fits you" and a "Steps to get this job" timeline.
- All jobs: search with voice, 9 categories, filters for state, rural/urban, govt/private, qualification, walk-in, source; save, job alerts, WhatsApp share, calendar reminder (.ics), print for offline.
- Real notices: 14 recruitment notices collected on 15 Dec 2026 from public job-notice pages, each with its source link; they close automatically after the last date. Update the `REAL` list (or add a backend feed) to keep them fresh.
- Employers: register, dashboard (active jobs, applicants, shortlisted, interviews, hired), post / edit / close jobs, six-stage applicant pipeline, CSV export. "Try the demo employer" loads sample data marked Demo.
- My resume: 5-step builder, two templates, live preview, PDF (print) and Word download; one-tap apply to portal jobs.
- Live sources: live newspaper (Google News, last 7 days) and Google Jobs searches per state, plus NCS, Employment News, Mahaswayam, Maharashtra Public Health Dept, ESIC, NHM, Skill India Digital Hub, e-Shram.
- Data stays in this browser (localStorage key `bh-jobs-v1`) until a backend is added.

## compact.css
- Smaller header boxes on desktop and tablet (country, state, language, search, Log in / Admin / Register): 34 px high instead of 38–50 px. Phone layout unchanged.

## carenet.js (PHC / Ayushman Arogya Mandir + ASHA / ANM)
- Opens from a button on the existing "PHC" and "ASHA / ANM" service pages (their counts, Near me and directory stay); `window.openAAM()` and `window.openASHA()` open them directly.
- Arogya Mandir, family plan (opens first): a 3-step form (family details; each member with age / date of birth, relation and health conditions — pregnant with LMP and check-ups done, recently delivered, BP, diabetes, TB, tobacco, bed-ridden, vaccines given so far) creates a dated plan for every member: pregnancy check-ups, PMSMA on the 9th, Td doses, IFA / calcium, ultrasound, JSSK delivery plan, post-delivery visits, child vaccines (UIP) and vitamin A, growth checks, National Deworming Day, weekly IFA, NCD screening 30+, monthly BP / sugar refills, TB, quit tobacco, elderly checks, home visits. Items are grouped Overdue / Due in 14 days / Ongoing / Coming up / Done, with Done, Get token (pre-filled), Ask ASHA, calendar reminder and a printable family health card.
- Arogya Mandir, citizen: choose my centre from the facility registry (Maharashtra) or OpenStreetMap (other states), 12 service packages, free medicines and tests (172 / 63 at PHC-AAM, 106 / 14 at SHC-AAM; MoHFW figures), weekly schedule, OPD token with queue position, feedback.
- Arogya Mandir, centre dashboard: register centre, KPIs, OPD queue with urgent ASHA referrals first, outcomes, referrals, 7-day footfall, medicine stock with indent CSV, weekly schedule editor.
- ASHA / ANM: due list from the household register (pregnancy, newborn days 3/7/14/21/28/42, UIP vaccines, BP / sugar, TB, NCD screening 30+, post-referral follow-ups, citizen requests), visit form with danger signs and automatic urgent / normal / no referral advice, referral straight into the PHC queue, outcome back to the ASHA, monthly activity CSV, citizen "request a visit".
- Data stays in this browser (localStorage key `bh-care-v1`); demo centre and demo village are marked Demo.
- ASHA additions: overdue pregnancy, vaccine and home-visit items from a citizen's family plan appear in the ASHA due list ("Overdue in family plan"), and the ASHA can mark them done; the household form is now a short survey (drinking water, toilet, cooking fuel, ration card, PM-JAY card, house type) with risk flags on each household.

## rxnet.js (e-Consultation + Pharmacies + Pathology labs)
- Opens from buttons on the existing e-Consultation, Pharmacies and Pathology labs service pages; `window.openConsult()`, `window.openPharmacy()`, `window.openLab()`.
- e-Consultation, citizen: 5 steps — patient (pick from the family plan or type), problem (16 symptom choices, duration, severity, temperature, notes) with a danger-sign check that stops booking and shows Call 108 / Tele-MANAS 14416, doctor type (suggested from the symptoms), video / phone / chat, at home or at the Arogya Mandir, language, time slot, consent. "My consultations" shows queue position, then the e-prescription with Send to pharmacy / Book tests / Print / WhatsApp.
- e-Consultation, doctor: register with HPR ID (or demo), queue with triage summary, consult screen (complaints, findings, BP, SpO2, diagnosis), medicines picked from the National List of Essential Medicines 2022 (463 items, from data/mh_dir.js) with dose, frequency, days and note, 13 tests, advice, follow-up, referral; issue e-prescription; reports received with critical-result alerts.
- Pharmacies: choose a pharmacy (registry + OpenStreetMap), send the e-prescription for pick-up or home delivery, live tracker (Sent, Accepted, Ready, Out for delivery / Picked up, Delivered). Pharmacist dashboard: register (drug licence), inbox, per-medicine stock / substitute / price, status buttons, dispensing log CSV.
- Labs: choose a lab (registry, NABL-accredited labs with certificate number, OpenStreetMap), book lab visit or home collection with slot, fasting note. Lab dashboard: work list, sample collected, result entry with adult reference ranges, release; out-of-range values flagged, critical values alert the doctor. Patient report view with ranges and flags.
- Data in localStorage "bh-rx-v1". Real teleconsultations run on eSanjeevani (linked). Prescriptions here are demo and marked so.

## hospnet.js (Ambulance 108 + Government hospitals + Blood banks)
- Opens from buttons on the existing Ambulance (108), Government hospitals and Blood banks service pages; `window.openAmbulance()`, `window.openHospital()`, `window.openBlood()`.
- Ambulance: big Call 108 button (and 102 / 112 note); 10 emergency types, each with "do this now" first aid; awake / breathing / bleeding questions; GPS or village + district; nearest suitable government hospitals (cath-lab hospitals for heart attacks, delivery points for labour) by distance from the registry. Request tracking (assigned, on the way with ETA, reached, going to hospital, handed over). Control room (demo fleet of 6): calls by priority, assign vehicle, step status, choose hospital and pre-alert its ER, response-time KPI.
- Government hospitals: government hospitals, medical colleges and CHCs from the registry (ownership = government), free-care box (JSSK, PM-JAY, free drugs and tests), department-wise OPD token with queue, "My admission" by mobile number with printable discharge summary. Hospital dashboard: ambulances on the way (one click fills the admission form), PHC referrals from carenet.js, bed board by ward with + / −, admit with ward and scheme, inpatients, discharge summary, blood request to a blood bank, OPD counts.
- Blood banks: link to e-RaktKosh for live national stock; demo stock by group and component across 3 blood centres; request with requisition check; donor eligibility check (18–65 years, at least 45 kg, Hb 12.5 g/dL, 90 / 120 days between donations); donor registration and card; camps. Blood bank dashboard: requests (from hospitals and families) through cross-match to issue (stock reduces), donors to call for the needed group, editable stock grid, add camps.
- Data in localStorage "bh-hosp-v1".

## progtpl.js (programme template: NCD, TB, Immunization)
- One config-driven template for government programmes; NP-NCD, NTEP and UIP are configured. Opens from buttons on the "Non-Communicable Diseases (NP-NCD)", "TB Elimination (NTEP)" and "Immunization records" service pages; `window.openProgramme("npncd" | "ntep" | "immun")`. A switch in the tab bar moves between programmes.
- For me: free entitlements; NCD risk self-check using the national CBAC scoring (score above 4 = higher risk) plus warning signs; TB symptom check (cough / fever 2+ weeks, weight loss, night sweats, blood in sputum) with Ni-kshay Poshan ₹1,000/month; child vaccine schedule from date of birth with due / overdue. Buttons to book an Arogya Mandir token or ask the ASHA.
- ASHA / ANM: village register (demo cluster of 5 villages), due this week, add person, visit / screening form with automatic status, flags, referral and next due date; history.
- Facility: people needing a doctor's action (confirm and start treatment, monthly review, outcomes). For vaccines: session-day planner with due list by dose and one-tap "Given".
- Officer: KPIs, care cascade, table by village, action list of drop-outs / overdue, monthly CSV, reset demo.
- To add another programme (e.g. NVBDCP, NPCBVI), add one config object to PROGS. Data in localStorage "bh-prog-v1".

## progmore.js — 8 more national programmes (on the progtpl.js template)
Loaded before `progtpl.js`; each config is merged into `PROGS`. The programme switcher is now a dropdown.
- **nvbdcp** Malaria & dengue: fever check, rapid-test result → treatment / dengue watch / severe referral, breeding sites.
- **npcbvi** Eye care: vision per eye, near vision, cataract → surgery due / glasses / referral.
- **nrcp** Rabies: WHO exposure category check, ID schedule days 0-3-7-28 with auto next date, immunoglobulin for cat. III, missed-dose tracking.
- **snake** Snakebite: first aid do/don't, 20WBCT, neurotoxic signs → ICU, bite-to-hospital delay KPI.
- **ntcp** Tobacco: heaviness-of-use score, quitline 1800-112-356, quit-days tracking, relapse.
- **nlep** Leprosy: early-sign check, cardinal signs, monthly MDT, disability grade.
- **nipi** Anaemia (Anemia Mukt Bharat): Hb grading by group (WHO cut-offs), IFA adherence, deworming.
- **nphce** Elderly: ADL, falls, memory, vision/hearing, home-bound visits, Elderline 14567.
Test: `scripts/pg2test.py`.
- Batch 2 in `progmore.js` (9 more): **polio** (round coverage, missed / refused houses), **pmndp** (kidney check, haemo / PD sessions, missed sessions), **nohp** (caries, gums, suspicious lesions), **nppcd** (hearing test, ear discharge, hearing aids), **nacp** (confidential — register shows PID codes only; test → ART → viral suppression cascade, helpline 1097), **nvhcp** (HBsAg / anti-HCV, HCV cure at SVR-12), **nppcf** (water fluoride vs 1.0 / 1.5 mg/L, dental / skeletal), **niddcp** (household salt test, 15 ppm), **amr** (prescription, full course, red-line rule).

## provnet.js — provider network template (9 modules)
`window.openProvider(key, tab)`, storage `bh-prov-v1`. Keys: clinic, doctors, pvthosp, radio, dental, ayush, physio, homecare, specialty.
Each config lists needs `[id, label, emoji, what happens, indicative private cost, free/low-cost option, modes, carry, warning, name-regex, programme]`, booking fields and completion fields.
- **Find & book:** need form (need, district, area/PIN, GPS, ownership, when, for whom) → what to expect (cost range, free option, what to carry, danger warning, link to the free programme / video consult / Arogya Mandir token) → ranked centres from MH_DIR + OSM (area match, specialty name match, distance) → booking with consent.
- **My bookings:** Requested → Confirmed → Done timeline, cancel / move, results and session progress (physio, home care), rating.
- **Provider desk:** choose my centre (demo requests seeded), accept with slot / decline with reason, today's list, record visit or session, prices / timings / PM-JAY shown back to citizens on the centre card.
- **Insights:** registry centres by district and ownership, districts with none, demand by need, waiting and declined, CSV.
Radiology enforces prescription and flags possible pregnancy before X-ray / CT; pregnancy scans carry the PC-PNDT note.
Test: `scripts/pvtest.py`.

## citnet.js — citizen services (5 modules)
`window.openCitizen(key, tab)`, storage `bh-cit-v1`.
- **meddir** Medicine Directory: search all 463 NLEM 2022 medicines (name, plain-language group, level P/S/T); detail page (forms, where it should be available, free under the Free Drugs Service Initiative, Jan Aushadhi generics); my medicine cabinet (timing as prescribed, expiry and refill alerts, .ics reminders, print list); demo PHC essential-medicine stock board with stock-out / low flags and indent; insights. No doses are suggested.
- **meddel** Medicine Delivery: 4-step order (e-Prescription import from `bh-rx-v1`, typed items, generic choice, monthly refill, address & slot) → pharmacy desk (verify with bill and generic substitute / query → pack, cold pack for insulin → out for delivery → delivered only with the customer's OTP) → tracking → insights (generic share, savings).
- **doorcheck** Health check at home: 7 packages with tests, preparation and free alternative → slot → consent → collector assignment → barcode collection → result entry with reference flags and critical alerts → citizen report with next step (book a doctor).
- **dignurse** Digital Nurse: 20-symptom triage to red (108 / Tele-MANAS 14416), amber (doctor today, call-back) or green (home care); readings log for BP, sugar, SpO₂, temperature and weight with flags, sparklines and CSV; urgent readings and call-backs go to the nurse console.
- **nutri** Nutrition: BMI with Asian cut-offs, ICMR-NIN "My Plate for the Day" scaled to ICMR energy requirement (capped at the standard plate for overweight / diabetes), condition notes, region / food-habit sample day, 7-food-group tracker, Anganwadi register. No calorie-deficit targets; children are referred to the Anganwadi / RBSK.
Test: `scripts/cttest.py`.

## lifenet.js — life & community services (5 modules)
`window.openLife(key, tab)`, storage `bh-life-v1`.
- **organ** Organ donation: facts / law / myths, intent card with organs and family message, link to the official NOTTO pledge (helpline 1800-11-4770) and saving the registration number; recipient journey with stage tracker, twice-daily anti-rejection medicine ticks, lab log, danger signs and clinic-visit calendar; transplant-coordinator desk (brain-stem death → certification → counselling → consent → SOTTO / NOTTO allocation → retrieval, or family declined); insights.
- **device** Remote monitoring: pair BP monitor, glucometer, oximeter, scale, thermometer (simulated), readings saved into the Digital Nurse record (`bh-cit-v1.vit`) with personal targets; red readings raise a nurse call; PHC device library (borrow / return / overdue); care-team monitor sorted by urgency and missing readings.
- **sexed** Sex education: three audiences (parents of 3–9-year-olds: body safety; adolescents: puberty, periods, consent, online safety, AFHC; adults: free contraception, STIs, law); myth-or-fact quiz; anonymous questions answered at the AFHC counsellor desk with a safeguarding note; helplines 1098, 112, 181, 14416, 1097, 1930.
- **pet** My Pet: pet profiles with due dates for rabies vaccine, deworming and combined vaccine (as the vet sets), mark given, .ics reminders; bite first aid → rabies programme; lost & found board; vet desk.
- **agri** Agriculture: farm profile and crop calendar (Maharashtra), mandi price log with e-NAM / IMD links; schemes with eligibility hints (PM-KISAN, PMFBY with premium calculator 2% / 1.5% / 5%, Soil Health Card, KCC, PMKSY); crop-problem guide and ask-an-expert → KVK desk; pesticide safety and farmer health.
Test: `scripts/lftest.py`.

## growthnet.js — growth & wellbeing services (5 modules)
`window.openGrowth(key, tab)`, storage `bh-grow-v1`.
- **ewealth** Financial literacy: money check-up (income, expenses, EMIs, emergency savings, cover) → score out of 100 and an ordered action plan; 50:30:20 budget split, savings-goal and EMI calculators; Jan Dhan, PMJJBY (₹436, 18–50), PMSBY (₹20, 18–70), APY (₹1,000–5,000 from 60, join 18–40), PM-JAY, Sukanya, PPF with "good fit" flags; fraud safety (1930, Sachet, RBI Ombudsman) and quiz; Financial Literacy Centre desk with cases and camps.
- **lms** Learning: six courses (first aid, hands-only CPR, diabetes, mother & newborn, ABHA, money basics) — 4 lessons + 3-question quiz, 70% to pass, printable certificate; my learning; trainer dashboard for an ASHA batch with assignment and pass rates.
- **videos** Expert talks: topic library with key points, watched / watch-later, links to search official videos, live sessions with .ics reminders, ask-an-expert, expert studio (answer questions, submit talks for panel review).
- **matri** Matrimony: profile with legal-age block (18 F / 21 M), OTP verification (demo), dowry declaration, search filters, interests (contact only after both accept), report → moderator desk, pre-marriage health and law (thalassaemia / sickle-cell carrier test, Dowry Prohibition Act, registration). Demo profiles are fictional.
- **yogactr** Yoga: sessions (Arogya Mandir + registry yoga / naturopathy centres + demo), join a batch, 24-step Common Yoga Protocol with condition-based "skip" marks, Y-Break, practice log with streak and 28-day calendar, instructor attendance desk.
Test: `scripts/grtest.py`.

## animalnet.js — animal husbandry & dairying (18 modules)
`window.openAnimal(key, tab)`, storage `bh-anim-v1`. Delegated attribute is `data-an` (the portal's own document handler uses `data-a`, so module buttons must not use it).
- **Disease template** (lsd, fmd, brucella, ppr, poultry, csf, zoonotic, ascad, animsurv): farmer view (facts and first steps, sign checker → report to vet, my animals with vaccine due dates, Pashu Aadhaar 12-digit tag), vaccinator view (village households, eligible animals, coverage, record vaccination; syndromic report form for surveillance), veterinary officer outbreak register (Reported → Visited → Samples → Confirmed / Negative → Closed, control-measure note), district coverage by village + CSV. NADCP facts: FMD twice a year; Brucella once in female calves aged 4–8 months.
- **mvu** 1962: request a visit (problem, urgency), my requests with steps and treatment notes, control-room desk (assign vehicle, on the way, treated with follow-up), insights.
- **Scheme template** (npdd, sdcfpo, gokul, nlm, ahidf): facts, eligibility check, application / AI request with stages, benefit estimate (NLM 50% capital subsidy within ceilings: poultry ₹25 lakh, sheep & goat ₹50 lakh, piggery ₹30 lakh, fodder ₹50 lakh; AHIDF 3% interest subvention, 25% credit guarantee for MSMEs / dairy co-ops), officer desk, pipeline insights.
- **pashu** Pashu Aushadhi: generic / ethno-veterinary medicine list (no doses), reserve at a Kendra, Kendra stock desk, scheme facts (PM-KSK & cooperatives, 20% margin, ₹1.5 lakh one-time incentive in aspirational areas).
- **lcss** census practice: household species counts, village summary + CSV, sample-survey yield entries.
- **slaughter**: licensed houses with hygiene score, ante- / post-mortem inspection log, 10-point hygiene audit, complaint form.
Test: `scripts/antest.py`.

## recordnet.js — records & operations (6 modules)
`window.openRecords(key, tab)`, storage `bh-rec-v1`.
- **abha** ABHA demo: 3-step creation (details → demo OTP 123456 → ABHA address @abdm), card marked "DEMO · NOT A REAL ABHA" with a decorative QR, link to abha.abdm.gov.in; no Aadhaar is asked. Scan & Share token at a registry hospital; consent requests (approve / deny / revoke) with access log; OPD counter desk (counter QR, issue OPD slip, HIU consent request).
- **phr** Reads every module's storage (`bh-rx-v1`, `bh-cit-v1`, `bh-hosp-v1`, `bh-life-v1`, `bh-grow-v1`) into one filterable timeline; manual record upload; family profiles; emergency card (print); BP / sugar / weight trend charts; time-limited share code.
- **crvs** Birth / death / still-birth report with 21-day rule and delayed-registration note; registrar verify → register → issue; specimen certificate marked "NOT A LEGAL DOCUMENT"; insights (within 21 days, institutional births, girls : boys) + CSV.
- **supply** Warehouse batches with near-expiry (FEFO) alerts and receiving; PHC indents Submitted → Approved → Dispatched (earliest-expiry batches deducted) → Received (adds to facility stock); facility × medicine stock-out heat map; ILR cold-chain log with 2–8 °C excursion alert.
- **bpo** 104 agent console with red-flag gate (must transfer to 108 / 14416), knowledge base, grievance tickets with 3-day SLA; citizen call-back / grievance tracker; supervisor KPIs + call log CSV.
- **billing** Admission with payer, PM-JAY / state-scheme flow (pre-auth → approved → discharge → claim submitted → paid, patient pays ₹0), cash itemised bills, my bills, insights. Package rates are demo figures.
Test: `scripts/rctest.py`.

## opsnet.js — system & public-health operations (6 modules)
`window.openOps(key, tab)`, storage `bh-ops-v1`.
- **surv** IDSP / IHIP: weekly S form (9 syndromes; AFP, fever with rash, unusual death raise immediate alerts), P form (15 diseases), L form (tests, positives); automatic signals (immediate syndromes, ≥2× the 4-week mean with ≥5 cases, single cholera / measles / diphtheria / JE, lab clusters); outbreak investigation stages with RRT actions and line-list updates; weekly trend chart by village, reporting completeness, CSV.
- **dash** HMIS: district league table and composite score (demo figures, clearly labelled), indicator bar chart vs state average, live counts from every module's storage, data-quality checks.
- **gis** Canvas map of 23,519 geo-tagged registry facilities with layers, pan / zoom / click; access-gap analysis on ~11 km grid cells (distance from each populated cell to nearest chosen care type); nearest facility of every type from a point or GPS.
- **env** AQI advice by CPCB category, heat alert levels and heat-stroke guidance, village drinking-water tests (H₂S vial, residual chlorine 0.2 mg/L, fluoride 1.0 / 1.5 mg/L), heat-illness daily reporting (NPCCHH).
- **cc** Operations wall: alerts read live from ambulance / blood requests, IDSP signals & outbreaks, animal outbreaks, stock-outs, cold-chain excursions, 104 grievances, Digital Nurse red alerts and critical lab / imaging; acknowledge & assign; incident log.
- **hfr** Registry search with filters, facility profile with nearby facilities, update / new-facility requests, verifier desk, registry quality (geo-tag / phone / PIN completeness). Note: the bundled Maharashtra registry has no phone numbers (column empty).
Test: `scripts/optest.py`.

## hienet.js — health information exchange (5 modules)
`window.openHIE(key, tab)`, storage `bh-hie-v1`, click attribute `data-h`.
- **hpr** Professional self-registration (7 categories, council, reg. no., duplicate check), verification steps, citizen "check your doctor" search, demo ID card, council verifier desk, workforce view (60 synthetic professionals).
- **mpi** Register / find a patient: form first, then expected matches with per-field evidence; weighted score (name spelling distance, DOB, sex, mobile, village) — 85+ auto-link, 60–84 clerk review, below 60 different; review queue; golden records with source MR numbers; reversible linking.
- **term** Code finder (starter SNOMED CT / ICD-10 / LOINC subset — verify against official releases), auto-code a clinical note with negation handling, value sets + CSV, NLEM 2022 medicines.
- **shr** Consent request with demo OTP 123456, break-glass emergency access, patient summary (allergies, coded problems, medicine names only, immunisations, results, timeline), care gaps, FHIR Bundle export, access log. "Me" reads this device's own module data.
- **engine** Connected systems, message monitor with retry, HL7 v2 ADT → FHIR transaction Bundle, FHIR rule checker, ABDM-style consent flow simulator.
Test: `scripts/hxtest.py`.

## worknet.js — analytics, workforce & knowledge (5 modules)
`window.openWork(key, tab)`, storage `bh-work-v1`, click attribute `data-w`.
- **analytics** Personal risk check: Indian Diabetes Risk Score (age, waist, activity, family history; ≥60 high, 30–59 moderate) with per-factor explanation, BP bands, BMI on Asian cut-offs, tobacco quitline. Population risk list (48 synthetic people, 6 rule flags, priority order) → send to KPO. Model card with demo confusion matrix, sensitivity / specificity / PPV and a fairness table.
- **kpo** Not a separate portal service (it is a pipeline stage in the original Admin view); opened from Analytics or the service switcher. Review queue with urgent targets (4 h / 48 h), evidence, 5-item checklist (min 3), five decisions, blind second-review audit (1 in 5 + all false flags), turnaround and false-flag feedback.
- **hr** Employee self-service (attendance, leave with cover, transfer), vacancies vs simplified IPHS-style sanctioned posts, roster, MO leave / transfer desk, link to Jobs.
- **training** Role → required courses with next batch, batches & enrolment, post-tests (BLS, IPC), SPECIMEN certificate, CME hours, medical colleges from the registry.
- **research** Data request (ethics number required for approval, undertaking), k-anonymity preview with generalisation controls, data access committee, aggregate safe output with small-cell (<5) suppression.
Test: `scripts/wktest.py`.

## marketnet.js — market & money (5 modules)
`window.openMarket(key, tab)`, storage `bh-mkt-v1`, click attribute `data-m`. All products, offers, suppliers, campaigns and lenders are demo; no payment, donation or loan is processed.
- **ecom** Need form (item, category, PIN, budget, sort) → matching products (46-item demo catalogue), cart with free delivery above ₹499, COD / UPI-on-delivery checkout with validation, 5-step order tracking, seller registration (GSTIN format check) and dashboard; medicines are blocked from listing.
- **fmcg** Monthly grocery list from family size, diet and budget (approximate per-adult amounts, salt / sugar limits), demo store offers, healthy swaps, PDS entitlement check (5 kg per member for PHH, 35 kg per AAY family).
- **nutra** Need form → food-first guidance, free government supplies, safety warnings (medicines / chronic disease / children), no doses; FSSAI-licensed supplier directory, label-claim checker, supplier registration (14-digit licence), institutional quotes.
- **crowd** Fundraiser with patient consent and scheme-first check, NGO verification steps, pledges (demo), hospital-direct disbursement and updates.
- **hcoin** Coins computed from actions in other modules (ABHA, check-ups, vitals, risk check, consults, organ pledge, training, programmes, daily walk), vouchers, health-loan check (scheme first, EMI, EMI-to-income warning above 40%, demo lenders), application tracking.
Test: `scripts/mktest.py`.

## trustnet.js — trust, safety & life sciences (5 modules)
`window.openTrust(key, tab)`, storage `bh-trust-v1`, click attribute `data-z`. Synthetic demo data throughout.
- **secure** Citizen privacy centre (access log incl. Shared Health Record audit, active consents, DPDP rights requests), SHA-256 hash-chained audit log with verify and a tamper demo (built-in synchronous SHA-256, checked against test vectors), 14-control compliance checklist (DPDP Act 2023, ABDM policy, CERT-In 2022 directions), breach reporting with 6-hour CERT-In and 72-hour Board deadlines.
- **schoolbus** Parent registration (mobile, privacy consent) → stop ETA and 5-minute alert; simulated live route with demo clock and over-speed (>40 km/h) alert; 10-point bus safety checklist per bus; alerts & SOS.
- **census** Household family-folder survey (amenities + members) → services due per member (UIP schedule, Anganwadi, adolescent Td/IFA, ANC, family planning, NCD 30+, elderly, UDID); village work list; population pyramid, sex ratio, child sex ratio, dependency ratio.
- **stemcell** Cord-blood decision guide (public donation, directed family banking, private banking caveats), CDSCO-licensed bank list (demo), stem-cell offer red-flag checker with CTRI number format check, lab intake chain-of-custody steps.
- **genetic** Family-history form → evidence-based tests or referrals; couple carrier risk with Punnett square (thalassaemia / sickle); test evidence table (proven / not validated / traditional, PC-PNDT note); counsellor booking with SPECIMEN report.
Test: `scripts/tztest.py`.

## finalnet.js — community & monitoring (5 modules, completes all 111 services)
`window.openFinal(key, tab)`, storage `bh-final-v1`, click attribute `data-y`. Centres, temples, NGOs and titles are invented demo data.
- **program** Scorecard read live from every programme register on the device (overdue follow-ups, drop-outs, good outcomes, score), overdue list by village, 15-point supervisor visit checklist → score and auto-created actions with owners and due dates, action tracker. Opens programmes via `openProgramme`.
- **ngo** NGO registration (Darpan ID format), PHC verification, camp planner (6 camp types → services, kit, volunteers, MO approval, results), home-visit log with referrals, impact dashboard and CSV.
- **spiritual** Need form → multi-faith / secular demo centres; Tele-MANAS 14416 crisis note when the person reports feeling very low; de-addiction helpline note; 4-minute guided breathing; bookings; centre registration with safety pledge.
- **aarti** Live / next aarti from timetables, demo player, follow & reminders, priority darshan slots (65+, disability, pregnancy, patients), visit-safety advice linked to heat advice.
- **ott** Profile form → recommendations from an original demo catalogue, kids mode (U-rated only), continue watching, daily screen-time limit, 7-day chart, creator submission with health-claim flags for medical review.
Test: `scripts/fytest.py`.

## final.js — final layout & behaviour (loaded last)
- Clicking any service opens its module dashboard directly; the "Open …" buttons are hidden. Closing the module returns to the home page at the same scroll position. Mental Health / NMHP keep their built-in page.
- Home page order: hero banner (PM photo) → modules (all 111 services) → FAQ → news, CM banner, feature sections, user journey. Key-figure numbers and the footer phone / contact strip are removed; the "Contact" menu item is hidden.
- "Demo" labels were removed from all module files; final.js also strips any leftover "Demo" label from visible text. Kept on purpose: SPECIMEN marks on certificates / reports, "SAMPLE · NOT A VALID ABHA" on the sample ABHA card, and "not valid for dispensing outside this portal" on e-prescriptions. Sample fundraisers, fake ratings and placeholder licence numbers were removed rather than relabelled. OTP screens accept any 6-digit code.

## lifeflow.js + lifeui.js — life-flow guide in every module
- `lifeflow.js` (`window.LIFEFLOW`): for each of the 111 services — why it matters, a 5-step flow, what it means for a rural family, an urban family, a health worker / provider and the government, nearby facility types, and module highlights.
- `lifeui.js`: shows a guide card (why it matters, 5-step flow, module highlights, nearby facilities) at the top of every module dashboard; the rural / urban / provider / government lines in lifeflow.js are kept as data but no longer shown (inside the scroll area, re-added after every tab change). Phone-style modules (Schemes, Matrujyoti) get a "✨ Guide" button that opens the same guide as a bottom drawer; Mental Health / NMHP pages get it under the page heading.
- New features: 📍 Near you (GPS or district → nearest 6 facilities of the right type from the registry, with directions), 🔊 Listen (read aloud), 🔗 Share (share sheet / WhatsApp), ☆ Save → "My services" and "Recently used" rows above the services on the home page, Hide / Show guide (remembered).
- Refreshed module look: soft gradient background, sticky pill tabs with accent underline, card shadows and hover lift, accent-topped KPI tiles, accent-outlined primary buttons (kept white because theme.js keeps all buttons plain).

## ctrysearch.js — country picker with search
Clicking the country box in the header opens a panel with a search field and a Search button (name, code or region), India suggested first, regions with flags, ↑ ↓ / Enter / Esc keys. Choosing a country sets the original `#ctry` select and fires its change event, so the rest of the portal is unchanged.

## Login for every service: User or Service provider (rolegate.js, provdash.js, provpharm.js)
Clicking any of the 111 service tiles first asks **"Aap kaun hain? Who are you?"**

- **User / Citizen** – mobile number + 6-digit OTP (one login for the whole portal; new numbers register on first login). After login the service's citizen dashboard opens as before.
- **Service provider** – choose one of three roles for that service, then registration ID + password + OTP. First-time providers register (ID, name, facility, district, mobile, password). 5 wrong passwords lock the account for 15 minutes; OTP is valid 5 minutes with 3 attempts.
  - `op` – the person doing the work (doctor, lab technician, ASHA, dispatcher …)
  - `admin` – facility / organisation manager (adds staff, payments, resources)
  - `officer` – district / state monitoring officer (read-only view of all facilities in their district, CSV downloads)

Every service maps to an archetype in `provdash.js` (clinical, diagnostics, store, fleet, blood, field visits, programme, scheme, registry, education, shop, community, inspection, call centre) that defines its request workflow, resource register (slots, test catalogue, inventory, fleet, blood stock …) and sample data.

**Pharmacy** (`provpharm.js`) follows the uploaded Pharmacy Management Module: Pharmacist (order queue, stock check, FEFO dispensing, H1 authorisation, uploaded-Rx verification, inventory and write-off, medicine master, purchase orders, GST invoices, PM-JAY claim prep, sales and H1 register), Doctor (e-prescription straight to a pharmacy's queue, with patient consent) and District officer (fill rate, availability, shortages, H1 register).

**Not connected yet:** there is no server behind the static portal, so accounts, sessions, OTPs and records are stored in the browser's localStorage and the OTP is shown on screen. To go live, replace the "backend" functions in `rolegate.js` with calls to the auth API (`backend/pharmacy/src/routes/auth.js` is the reference contract) and set `window.BH_LIVE = { pharmacy: "https://…" }` to show a link to the live pharmacy server on the pharmacy login screen.

`backend/pharmacy/` is the full Node.js + PostgreSQL pharmacy module (see its README to run it).

Automated tests set `localStorage['bh-gate-auto'] = 'user'` to skip the picker; do not set this in production.

## Modern premium design (premium.src.css → premium.css, premium.js)
A design layer loaded after every other stylesheet. The home-page hero (`.bx-photo`) is left exactly as it was.
- Glass header with a tricolour hairline, pill navigation, rounded selects and a gradient Register button; compact brand-only header on mobile.
- Plus Jakarta Sans (SIL Open Font License, files in `fonts/`) embedded in premium.css so it works offline.
- Indigo → violet gradient accents; service tiles as rounded cards with a gradient ring on hover; gradient "one record" band; FAQ accordions; dark ticker band; gradient footer CTA and readable footer links.
- Module dashboards, the "Who are you?" gate and provider dashboards use the same accents.
- Edit `premium.src.css`, then run `python3 build_premium.py` to rebuild `premium.css`.
- `theme.js` skips premium.css and leaves buttons inside the premium areas alone (see `PM_KEEP`).
