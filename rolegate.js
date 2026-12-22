/* ============================================================================
   Role gate: every service tile asks "User or Service provider?" first.
   - User / Citizen  -> mobile + OTP login (one login for the whole portal)
                        -> the service's citizen dashboard (existing module)
   - Service provider -> pick a provider role (e.g. Pharmacist / Doctor /
                        District officer), registration ID + password + OTP
                        -> that role's own dashboard (provdash.js)
   Loaded as a normal (non-deferred) script in <head> so its window-capture
   click listener runs before every other service-click handler.

   No server is connected yet: accounts, sessions and OTPs live only in this
   browser (localStorage). When the API is connected, replace the functions
   in the "backend" block below with fetch() calls to the auth endpoints
   (see backend/pharmacy/src/routes/auth.js for the reference contract).
   ========================================================================== */
(function () {
  "use strict";
  var K_CACC = "bh-cit-acc", K_CSESS = "bh-cit-sess", K_PACC = "bh-pv-acc", K_PSESS = "bh-pv-sess";
  var OTP_TTL = 5 * 60 * 1000, SESSION_TTL = 8 * 3600 * 1000, MAX_FAIL = 5, LOCK_MS = 15 * 60 * 1000;
  window.BH_LIVE = window.BH_LIVE || { pharmacy: "" };   // live server URLs per service, when deployed

  /* ---------- small helpers ---------- */
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function now() { return Date.now(); }
  function rnd6() { var a = new Uint32Array(1); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : (a[0] = Math.floor(Math.random() * 4294967295)); return String(100000 + (a[0] % 900000)); }
  function salt() { var a = new Uint8Array(12); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (var i = 0; i < 12; i++) a[i] = Math.random() * 256; return [].map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function hash(s) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (b) { return [].map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); });
    }
    var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Promise.resolve("f" + (h >>> 0).toString(16));
  }
  var mobileOk = function (m) { return /^[6-9]\d{9}$/.test(m); };
  var mask = function (m) { return "XXXXXX" + String(m).slice(-4); };

  /* ---------- sessions (exported for provdash.js and other modules) ---------- */
  function citizen() { var s = get(K_CSESS, null); if (s && s.exp > now()) return s; return null; }
  function provider(svc) { var all = get(K_PSESS, {}), s = all[svc]; if (s && s.exp > now()) return s; return null; }
  function setProvider(svc, s) { var all = get(K_PSESS, {}); if (s) all[svc] = s; else delete all[svc]; put(K_PSESS, all); }
  window.BHAUTH = {
    citizen: citizen, provider: provider,
    logoutCitizen: function () { localStorage.removeItem(K_CSESS); },
    logoutProvider: function (svc) { setProvider(svc, null); },
    account: function (svc, role, id) { return get(K_PACC, {})[svc + "|" + role + "|" + String(id).toUpperCase()] || null; },
    saveAccount: function (svc, role, id, patch) { var a = get(K_PACC, {}), key = svc + "|" + role + "|" + String(id).toUpperCase(); if (!a[key]) return; for (var p in patch) a[key][p] = patch[p]; put(K_PACC, a); },
    pick: function (svc, el) { openGate(svc, el || null); }
  };

  /* ---------- provider role list for a service (provdash.js supplies it) ---------- */
  function roles(svc) {
    if (window.BHPROV && window.BHPROV.roles) return window.BHPROV.roles(svc);
    return [{ k: "op", label: "Service provider", id: "Registration ID", ic: "🏥" }, { k: "admin", label: "Facility admin", id: "Facility ID (HFR)", ic: "🗂️" }, { k: "officer", label: "District officer", id: "Employee ID", ic: "🏛️" }];
  }

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent = [
    "#gt-root{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;background:rgba(17,24,39,.55);padding:16px;font-family:inherit}",
    "#gt-root.is-on{display:flex}",
    "#gt-root .gt-card{background:#fff;border-radius:18px;width:100%;max-width:600px;max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.25);color:#1F2937}",
    "#gt-root .gt-head{display:flex;align-items:center;gap:14px;padding:18px 20px;border-bottom:1px solid #E5E7EB;position:sticky;top:0;background:#fff;z-index:1}",
    "#gt-root .gt-ic{width:52px;height:52px;flex:0 0 52px;border-radius:14px;background:#F0FDFA;display:flex;align-items:center;justify-content:center;overflow:hidden}",
    "#gt-root .gt-ic img,#gt-root .gt-ic svg{width:38px;height:38px}",
    "#gt-root .gt-head h2{font-size:20px!important;margin:0;line-height:1.2!important;font-family:inherit!important;color:#111827!important;font-weight:700!important;letter-spacing:0!important}#gt-root .gt-head small{display:block;color:#6B7280;font-size:13px;margin-top:2px}",
    "#gt-root .gt-x{margin-left:auto;border:1px solid #D1D5DB;background:#fff;border-radius:10px;width:38px;height:38px;font-size:20px;cursor:pointer;flex:0 0 38px}",
    "#gt-root .gt-body{padding:20px}",
    "#gt-root .gt-q{font-size:18px;font-weight:700;margin:0 0 14px}",
    "#gt-root .gt-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}",
    "@media(max-width:560px){#gt-root .gt-two{grid-template-columns:1fr}#gt-root{padding:0;align-items:stretch}#gt-root .gt-card{max-width:none;max-height:none;border-radius:0}}",
    "#gt-root .gt-opt{display:flex;flex-direction:column;gap:6px;text-align:left;border:2px solid #E5E7EB!important;border-radius:16px;padding:18px;cursor:pointer;background:#fff;font:inherit;color:#1F2937;min-height:150px}",
    "#gt-root .gt-opt:hover,#gt-root .gt-opt:focus-visible{border-color:#0F766E!important;outline:none;box-shadow:0 6px 18px rgba(15,118,110,.15)!important}",
    "#gt-root .gt-opt .e{font-size:34px;line-height:1}#gt-root .gt-opt b{font-size:18px}#gt-root .gt-opt span{font-size:14px;color:#4B5563;line-height:1.45}",
    "#gt-root .gt-opt i{font-style:normal;font-size:13px;color:#0F766E;font-weight:600;margin-top:auto}",
    "#gt-root .gt-who{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#F0FDFA;border:1px solid #99F6E4;border-radius:12px;padding:10px 12px;margin:14px 0 0;font-size:14px}",
    "#gt-root .gt-who button{margin-left:auto}",
    "#gt-root label{display:block;font-size:14px;font-weight:600;margin:12px 0 5px}",
    "#gt-root input,#gt-root select{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:11px 12px;border:1px solid #D1D5DB;border-radius:10px;background:#fff;color:#111827}",
    "#gt-root input:focus,#gt-root select:focus{outline:2px solid #0F766E;outline-offset:1px;border-color:#0F766E}",
    "#gt-root .gt-btn{font:inherit;font-size:15px;font-weight:600;padding:11px 18px;border-radius:10px;border:1px solid #D1D5DB;background:#fff;color:#1F2937;cursor:pointer}",
    "#gt-root .gt-btn.p{border:2px solid #0F766E!important;color:#0F766E!important;width:100%;margin-top:16px;font-size:16px}",
    "#gt-root .gt-btn.s{padding:7px 12px;font-size:13px}",
    "#gt-root .gt-link{background:none;border:0;color:#0F766E;font:inherit;font-size:14px;font-weight:600;cursor:pointer;padding:6px 0;text-decoration:underline}",
    "#gt-root .gt-back{background:none;border:0;color:#4B5563;font:inherit;font-size:14px;cursor:pointer;padding:0 0 10px}",
    "#gt-root .gt-roles{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 6px}",
    "#gt-root .gt-role{flex:1 1 150px;font:inherit;font-size:14px;font-weight:600;padding:10px 12px;border-radius:12px;border:1px solid #D1D5DB;background:#fff;color:#1F2937;cursor:pointer;text-align:left}",
    "#gt-root .gt-role[aria-pressed=true]{border:2px solid #0F766E!important;color:#0F766E!important}",
    "#gt-root .gt-note{font-size:13px;color:#4B5563;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:10px 12px;margin-top:12px;line-height:1.5}",
    "#gt-root .gt-otp{font-size:14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px 12px;margin-top:10px}",
    "#gt-root .gt-otp b{font-size:18px;letter-spacing:3px}",
    "#gt-root .gt-err{color:#B91C1C;font-size:14px;margin-top:10px;min-height:1px}",
    "#gt-root .gt-chk{display:flex;gap:8px;align-items:flex-start;font-weight:400;font-size:14px}#gt-root .gt-chk input{width:auto;margin-top:3px}",
    "#gt-root .gt-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}",
    "#gt-root .gt-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){#gt-root .gt-grid{grid-template-columns:1fr}}"
  ].join("");
  document.head.appendChild(css);

  /* ---------- gate state ---------- */
  var root = null, cur = null; // cur = {svc, el, name, icon}
  var pass = false;
  function ensureRoot() {
    if (root) return root;
    root = document.createElement("div"); root.id = "gt-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "gt-title");
    document.body.appendChild(root);
    root.addEventListener("click", function (e) { if (e.target === root) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("is-on")) close(); });
    return root;
  }
  function close() { if (root) { root.classList.remove("is-on"); root.innerHTML = ""; } document.documentElement.style.overflow = ""; }
  function svcName(svc, el) {
    var b = el && el.querySelector && el.querySelector("b"); if (b && b.textContent.trim()) return b.textContent.trim();
    if (el && el.textContent && el.textContent.trim().length < 70) return el.textContent.trim();
    try { var s = SV.filter(function (x) { return x.k === svc; })[0]; if (s) return s.name; } catch (e) { }
    return svc;
  }
  function svcIcon(svc, el) {
    var ic = el && el.querySelector && el.querySelector(".ic"); if (ic) return ic.innerHTML;
    var t = document.querySelector('.ss-tile[data-s="' + svc + '"] .ic'); return t ? t.innerHTML : "🏥";
  }
  function frame(sub, body) {
    ensureRoot();
    root.innerHTML = '<div class="gt-card"><div class="gt-head"><div class="gt-ic" aria-hidden="true">' + cur.icon + '</div><div><h2 id="gt-title">' + esc(cur.name) + "</h2><small>" + esc(sub) + '</small></div><button type="button" class="gt-x" data-g="close" aria-label="Close">×</button></div><div class="gt-body">' + body + "</div></div>";
    root.classList.add("is-on"); document.documentElement.style.overflow = "hidden";
    var f = root.querySelector("input,select,.gt-opt"); if (f) setTimeout(function () { var a = document.activeElement; if (a && a !== root && root.contains(a) && a.matches("input,select,textarea")) return; try { f.focus(); } catch (e) { } }, 30);
  }

  /* ---------- step 1: who are you? ---------- */
  function openGate(svc, el) {
    cur = { svc: svc, el: el, name: svcName(svc, el), icon: svcIcon(svc, el) };
    var c = citizen(), p = provider(svc), rl = roles(svc);
    var provNames = rl.map(function (r) { return r.label; }).join(" · ");
    var who = "";
    if (c || p) {
      who = '<div class="gt-who">' + (c ? "👤 Logged in as <b>" + esc(c.name) + "</b> (User)" : "") + (c && p ? "&nbsp;·&nbsp;" : "") + (p ? "🏥 <b>" + esc(p.name) + "</b> (" + esc(p.roleLabel) + ")" : "") + '<button type="button" class="gt-btn s" data-g="logout-all">Log out</button></div>';
    }
    frame("Choose how you want to continue", '<p class="gt-q">Aap kaun hain? Who are you?</p><div class="gt-two">' +
      '<button type="button" class="gt-opt" data-g="user"><span class="e" aria-hidden="true">👤</span><b>User / Citizen</b><span>Use this service for yourself or your family: book, track, see records and reminders.</span><i>' + (c ? "Continue as " + esc(c.name) + " →" : "Login with mobile OTP →") + "</i></button>" +
      '<button type="button" class="gt-opt" data-g="prov"><span class="e" aria-hidden="true">🏥</span><b>Service provider</b><span>' + esc(provNames) + "</span><i>" + (p ? "Continue as " + esc(p.name) + " →" : "Provider login →") + "</i></button>" +
      "</div>" + who);
  }

  /* ---------- citizen login ---------- */
  var otpState = null; // {mobile, code, exp, tries, kind, ...}
  function userLogin(msg) {
    frame("User login", '<button type="button" class="gt-back" data-g="back">← Back</button><p class="gt-q">Login with your mobile number</p>' +
      '<form data-g="u1" novalidate><label for="gt-mob">Mobile number</label><input id="gt-mob" inputmode="numeric" maxlength="10" autocomplete="tel" placeholder="10-digit mobile number">' +
      '<div class="gt-err" role="alert">' + esc(msg || "") + '</div><button class="gt-btn p">Get OTP</button></form>' +
      '<div class="gt-note">One login works for every service on the portal. New mobile numbers are registered automatically on first login.</div>');
  }
  function sendOtp(kind, data) {
    otpState = { kind: kind, code: rnd6(), exp: now() + OTP_TTL, tries: 0, sentAt: now() };
    for (var k in data) otpState[k] = data[k];
    var acc = get(K_CACC, {});
    var isNew = kind === "user" && !acc[data.mobile];
    frame(kind === "user" ? "User login" : "Provider login · " + data.roleLabel, '<button type="button" class="gt-back" data-g="' + (kind === "user" ? "user" : "prov") + '">← Back</button><p class="gt-q">Enter the OTP</p>' +
      '<div class="gt-note">OTP sent to ' + mask(data.mobile) + ". It is valid for 5 minutes.</div>" +
      '<div class="gt-otp">SMS gateway is not connected yet, so the OTP is shown here: <b>' + otpState.code + "</b></div>" +
      '<form data-g="otp" novalidate><label for="gt-otp">6-digit OTP</label><input id="gt-otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code">' +
      (isNew ? '<label for="gt-nm">Your full name</label><input id="gt-nm" autocomplete="name" maxlength="60">' : "") +
      '<div class="gt-err" role="alert"></div><button class="gt-btn p">Verify and continue</button></form>' +
      '<div class="gt-row"><button type="button" class="gt-link" data-g="resend">Resend OTP</button></div>');
  }
  function verifyOtp(form) {
    var err = form.querySelector(".gt-err"), code = $("#gt-otp").value.trim();
    if (!otpState) return;
    if (now() > otpState.exp) { err.textContent = "This OTP has expired. Tap Resend OTP."; return; }
    if (otpState.tries >= 3) { err.textContent = "Too many wrong attempts. Tap Resend OTP for a new code."; return; }
    if (code !== otpState.code) { otpState.tries++; err.textContent = "Wrong OTP. " + (3 - otpState.tries) + " attempt(s) left."; return; }
    var o = otpState; otpState = null;
    if (o.kind === "user") {
      var acc = get(K_CACC, {}), nm = $("#gt-nm") ? $("#gt-nm").value.trim() : "";
      if (!acc[o.mobile]) { if (nm.length < 2) { otpState = o; err.textContent = "Please enter your full name."; return; } acc[o.mobile] = { name: nm, created: now() }; put(K_CACC, acc); }
      put(K_CSESS, { mobile: o.mobile, name: acc[o.mobile].name, at: now(), exp: now() + SESSION_TTL });
      goUser();
    } else {
      var s = { svc: o.svc, role: o.role, roleLabel: o.roleLabel, id: o.id, name: o.acc.name, org: o.acc.org, district: o.acc.district, mobile: o.acc.mobile, verified: !!o.acc.verified, at: now(), exp: now() + SESSION_TTL };
      setProvider(o.svc, s);
      goProvider(s);
    }
  }
  function goUser() {
    var el = cur && cur.el, svc = cur && cur.svc; close();
    if (el && document.body.contains(el)) { pass = true; try { el.click(); } finally { pass = false; } return; }
    var t = document.querySelector('[data-a="svc-pick"][data-s="' + svc + '"]'); if (t) { pass = true; try { t.click(); } finally { pass = false; } }
  }
  function goProvider(s) {
    close();
    if (window.BHPROV && window.BHPROV.open) window.BHPROV.open(s.svc, s);
  }

  /* ---------- provider login / register ---------- */
  var provRole = null, provSvc = null;
  function provLogin(msg) {
    if (provSvc !== cur.svc) { provSvc = cur.svc; provRole = null; }
    var rl = roles(cur.svc); if (!provRole || !rl.some(function (r) { return r.k === provRole; })) provRole = rl[0].k;
    var r = rl.filter(function (x) { return x.k === provRole; })[0];
    var live = window.BH_LIVE && window.BH_LIVE[cur.svc];
    frame("Service provider login", '<button type="button" class="gt-back" data-g="back">← Back</button><p class="gt-q">Select your role</p>' +
      '<div class="gt-roles" role="group" aria-label="Provider role">' + rl.map(function (x) { return '<button type="button" class="gt-role" data-g="role" data-r="' + x.k + '" aria-pressed="' + (x.k === provRole) + '">' + x.ic + " " + esc(x.label) + "</button>"; }).join("") + "</div>" +
      '<form data-g="p1" novalidate><label for="gt-id">' + esc(r.id) + '</label><input id="gt-id" maxlength="24" autocomplete="username" placeholder="' + esc(r.ph || "e.g. MH-PN-104233") + '">' +
      '<label for="gt-pw">Password</label><input id="gt-pw" type="password" autocomplete="current-password">' +
      '<div class="gt-err" role="alert">' + esc(msg || "") + '</div><button class="gt-btn p">Login</button></form>' +
      '<div class="gt-row"><span style="font-size:14px">New ' + esc(r.label.toLowerCase()) + '?</span><button type="button" class="gt-link" data-g="reg">Register as ' + esc(r.label) + "</button></div>" +
      (live ? '<div class="gt-row"><a class="gt-link" href="' + esc(live) + '" target="_blank" rel="noopener">Open the live ' + esc(cur.name) + " server ↗</a></div>" : "") +
      '<div class="gt-note">Password + OTP login. After 5 wrong passwords the account is locked for 15 minutes. Until the central server is connected, provider accounts are kept only on this device.</div>');
  }
  function provRegister(msg) {
    var r = roles(cur.svc).filter(function (x) { return x.k === provRole; })[0];
    frame("Register · " + r.label, '<button type="button" class="gt-back" data-g="prov">← Back to login</button><p class="gt-q">Register as ' + esc(r.label) + "</p>" +
      '<form data-g="reg" novalidate><div class="gt-grid">' +
      '<div><label for="gr-id">' + esc(r.id) + '</label><input id="gr-id" maxlength="24" placeholder="' + esc(r.ph || "e.g. MH-PN-104233") + '"></div>' +
      '<div><label for="gr-nm">Full name</label><input id="gr-nm" maxlength="60" autocomplete="name"></div>' +
      '<div><label for="gr-org">' + esc(r.org || "Organisation / facility name") + '</label><input id="gr-org" maxlength="80"></div>' +
      '<div><label for="gr-dist">District</label><input id="gr-dist" maxlength="40" placeholder="e.g. Pune"></div>' +
      '<div><label for="gr-mob">Mobile number</label><input id="gr-mob" inputmode="numeric" maxlength="10" autocomplete="tel"></div>' +
      '<div><label for="gr-pw">Password</label><input id="gr-pw" type="password" autocomplete="new-password" placeholder="8+ characters, letters and numbers"></div>' +
      '<div><label for="gr-pw2">Confirm password</label><input id="gr-pw2" type="password" autocomplete="new-password"></div></div>' +
      '<label class="gt-chk"><input type="checkbox" id="gr-ok"> I confirm these details are correct and I am authorised to work for this facility. My registration will be verified with the government registry.</label>' +
      '<div class="gt-err" role="alert">' + esc(msg || "") + '</div><button class="gt-btn p">Register and get OTP</button></form>');
  }
  function doRegister(form) {
    var err = form.querySelector(".gt-err"), v = function (id) { return ($("#" + id).value || "").trim(); };
    var id = v("gr-id").toUpperCase(), nm = v("gr-nm"), org = v("gr-org"), dist = v("gr-dist"), mob = v("gr-mob"), pw = $("#gr-pw").value, pw2 = $("#gr-pw2").value;
    if (!/^[A-Z0-9][A-Z0-9\-\/]{3,23}$/.test(id)) return (err.textContent = "Enter a valid ID (4–24 letters, numbers, - or /).");
    if (nm.length < 2) return (err.textContent = "Enter your full name.");
    if (org.length < 2) return (err.textContent = "Enter the organisation or facility name.");
    if (dist.length < 2) return (err.textContent = "Enter the district.");
    if (!mobileOk(mob)) return (err.textContent = "Enter a valid 10-digit mobile number.");
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return (err.textContent = "Password needs at least 8 characters with letters and numbers.");
    if (pw !== pw2) return (err.textContent = "The two passwords do not match.");
    if (!$("#gr-ok").checked) return (err.textContent = "Please tick the confirmation box.");
    var all = get(K_PACC, {}), key = cur.svc + "|" + provRole + "|" + id;
    if (all[key]) return (err.textContent = "This ID is already registered. Go back and log in.");
    var sl = salt();
    hash(sl + pw).then(function (h) {
      var r = roles(cur.svc).filter(function (x) { return x.k === provRole; })[0];
      all = get(K_PACC, {});
      all[key] = { name: nm, org: org, district: dist, mobile: mob, salt: sl, hash: h, fails: 0, lockUntil: 0, verified: false, created: now() };
      put(K_PACC, all);
      sendOtp("prov", { svc: cur.svc, role: provRole, roleLabel: r.label, id: id, mobile: mob, acc: all[key] });
    });
  }
  function doProvLogin(form) {
    var err = form.querySelector(".gt-err"), id = ($("#gt-id").value || "").trim().toUpperCase(), pw = $("#gt-pw").value;
    if (!id || !pw) return (err.textContent = "Enter your ID and password.");
    var all = get(K_PACC, {}), key = cur.svc + "|" + provRole + "|" + id, a = all[key];
    var r = roles(cur.svc).filter(function (x) { return x.k === provRole; })[0];
    if (!a) return (err.textContent = "No " + r.label.toLowerCase() + " account with this ID on this service. Check the role, or register.");
    if (a.lockUntil > now()) return (err.textContent = "Account locked after too many wrong passwords. Try again in " + Math.ceil((a.lockUntil - now()) / 60000) + " minute(s).");
    hash(a.salt + pw).then(function (h) {
      all = get(K_PACC, {}); a = all[key];
      if (h !== a.hash) {
        a.fails = (a.fails || 0) + 1;
        if (a.fails >= MAX_FAIL) { a.lockUntil = now() + LOCK_MS; a.fails = 0; err.textContent = "Account locked for 15 minutes after 5 wrong passwords."; }
        else err.textContent = "Wrong password. " + (MAX_FAIL - a.fails) + " attempt(s) left before the account is locked.";
        put(K_PACC, all); return;
      }
      a.fails = 0; put(K_PACC, all);
      sendOtp("prov", { svc: cur.svc, role: provRole, roleLabel: r.label, id: id, mobile: a.mobile, acc: a });
    });
  }

  /* ---------- events inside the gate ---------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#gt-root [data-g]"); if (!b || b.tagName === "FORM") return;
    var g = b.dataset.g;
    if (g === "close") close();
    else if (g === "back") openGate(cur.svc, cur.el);
    else if (g === "user") { if (citizen()) goUser(); else userLogin(); }
    else if (g === "prov") { var p = provider(cur.svc); if (p && b.classList.contains("gt-opt")) goProvider(p); else provLogin(); }
    else if (g === "role") { provRole = b.dataset.r; provLogin(); }
    else if (g === "reg") provRegister();
    else if (g === "resend" && otpState) {
      if (now() - otpState.sentAt < 30000) { var er = root.querySelector(".gt-err"); if (er) er.textContent = "Please wait " + Math.ceil((30000 - (now() - otpState.sentAt)) / 1000) + " seconds before asking for a new OTP."; return; }
      var o = otpState; var data = {}; for (var k in o) if (["code", "exp", "tries", "sentAt", "kind"].indexOf(k) < 0) data[k] = o[k]; sendOtp(o.kind, data);
    }
    else if (g === "logout-all") { localStorage.removeItem(K_CSESS); setProvider(cur.svc, null); openGate(cur.svc, cur.el); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.closest || !f.closest("#gt-root")) return;
    e.preventDefault();
    var g = f.dataset.g;
    if (g === "u1") { var m = $("#gt-mob").value.trim(); if (!mobileOk(m)) { f.querySelector(".gt-err").textContent = "Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9."; return; } sendOtp("user", { mobile: m }); }
    else if (g === "otp") verifyOtp(f);
    else if (g === "p1") doProvLogin(f);
    else if (g === "reg") doRegister(f);
  });

  /* ---------- intercept every service click ---------- */
  window.addEventListener("click", function (e) {
    if (pass) return;
    var t = e.target.closest && e.target.closest('[data-a="svc-pick"]'); if (!t || !t.dataset.s) return;
    if (get("bh-gate-auto", null) === "user" || localStorage.getItem("bh-gate-auto") === "user") return; // automated tests only
    e.stopImmediatePropagation(); e.preventDefault();
    openGate(t.dataset.s, t);
  }, true);
})();
