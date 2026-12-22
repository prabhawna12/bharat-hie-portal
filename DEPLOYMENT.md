# Bharat HIE Portal — GitHub + Azure Deployment Plan

Yeh document batata hai ki is project ko GitHub par rakh kar Azure par **live (full stack)**
kaise karna hai. Scope: **portal (static frontend) + pharmacy backend + PostgreSQL + Redis**.

---

## 1. Project ke do hisse

| Hissa | Kya hai | Azure par kahan jayega |
|------|---------|------------------------|
| **Frontend** | `index.html` + saari `.js`/`.css` + `img/` (koi build step nahi, pure static) | **Azure Static Web Apps** (Free tier chalega) |
| **Backend** | `backend/pharmacy/` — Node.js (Express 5), Docker ready | **Azure Container Apps** |
| **Database** | Backend ko PostgreSQL chahiye (zaroori) | **Azure Database for PostgreSQL — Flexible Server** |
| **Cache/Queue** | Redis (optional; multi-instance ke liye zaroori) | **Azure Cache for Redis** (abhi skip kar sakte hain) |
| **File storage** | Backend uploads encrypt karke disk par rakhta hai (`/app/storage`) | **Azure Files** volume (Container App se mount) |

**Region: Central India** — health/government data hai, isliye data India mein hi rehna chahiye.

---

## 2. Approximate monthly cost (full stack)

> Ye mote-mote andaaze hain (Central India, low traffic). Actual bill usage par depend karta hai.
> **Naye account par 30 din ka ~$200 free credit** milta hai — usme sab test ho jayega.

| Service | Choti size | Approx / month |
|---------|-----------|----------------|
| Static Web Apps | Free tier | **₹0** |
| Container Apps (backend, 1 replica, 0.5 vCPU/1 GiB) | consumption | ~₹1,200–2,500 |
| PostgreSQL Flexible (Burstable B1ms, 2 GiB) | sabse chhota | ~₹1,000–1,500 |
| Azure Files (storage) | kuch GB | ~₹100–400 |
| Redis (Basic C0) — **optional** | agar chahiye | ~₹1,300 |
| **Total (Redis ke bina)** | | **~₹2,300–4,400 / month** |

Pehle Redis ke bina shuru karein (single instance mein optional hai); baad mein add kar sakte hain.

---

## 3. Phases (is order mein chalenge)

### Phase 1 — GitHub par code (aap: GitHub connect karein)
1. Aap Claude settings/`​/mcp` se apna **GitHub account connect** karein.
2. Main ek **private repo** bana kar (default: `bharat-hie-portal`, private — health data hai) ye initial commit push kar dunga.
3. Baad ke har change par auto-deploy ke liye GitHub Actions workflows add karunga.

### Phase 2 — Azure account (aap: account banayein)
> Main aapke liye Azure account **nahi bana sakta** aur aapke card/login details **enter nahi kar sakta** (safety rule).
> Aap signup karein, main har screen guide kar dunga.
1. https://azure.microsoft.com/free par jaa kar sign up (Microsoft account + phone + card verification; free credit milta hai).
2. Subscription ban-ne ke baad **Azure CLI (`az`)** install karein ya **Cloud Shell** (browser se) use karein.
3. `az login` aap khud karein (OTP/password aap daalenge, main nahi).

### Phase 3 — Provision + deploy (main karunga, aap confirm karenge)
1. Resource group + Postgres Flexible Server + Container Apps environment + Static Web App + Azure Files provision (main `az` commands / Bicep file de dunga).
2. Backend ke **production secrets** generate karunga (`npm run keys:generate`) aur Azure config mein daalunga — git mein kabhi nahi.
3. Backend container build + push + deploy; DB migrate + seed.
4. Frontend Static Web App par deploy; backend ka URL CORS/`APP_BASE_URL` mein set.
5. Live URLs test.

---

## 4. Production hardening checklist (deploy se pehle)

- [ ] `DEMO_MODE=false` (demo accounts/OTP echo band — production mein zaroori)
- [ ] `NODE_ENV=production`
- [ ] `DATABASE_SSL=true` (Azure Postgres TLS)
- [ ] Secrets generate: `JWT_SECRET`, `OTP_HMAC_SECRET`, `FILE_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY`, `LOOKUP_HMAC_KEY` (sab Azure secrets mein, git mein nahi)
- [ ] `CORS_ORIGINS` = frontend ka live URL
- [ ] `/app/storage` ke liye persistent Azure Files volume (warna uploads restart par gum ho jayenge)
- [ ] Real patient data tabhi daalein jab approved government server par ho (README ka note)

---

## 5. Abhi aapko 2 cheezein karni hain

1. **GitHub connect karein** (Claude settings / `/mcp`) — phir bolein "ho gaya".
2. **Azure account banana shuru karein** — https://azure.microsoft.com/free

Jaise hi GitHub connect ho jaye, main repo bana kar push kar dunga aur Azure ke commands/files tayyar kar dunga.
