# Bharat HIE – Pharmacy Management Module

A responsive, installable PWA with an Express REST API and PostgreSQL database for prescriptions, medicine orders, inventory (FEFO), GST billing, scheme billing and district monitoring. It has four role dashboards: **Citizen**, **Doctor**, **Pharmacist** and **District Officer**. The UI is available in English, Hindi and Marathi.

> **Status:** This is a working development build with an automated test suite. External government integrations (ABDM, NHA TMS/PM-JAY, DLT SMS) run on **mock adapters** until official credentials and approvals exist (see *Integration status*). It has not been assessed for legal or regulatory compliance (DPDP Act 2023, Drugs & Cosmetics Rules, GST). Get that assessment before production use.

## Stack
| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, plain ES-module JavaScript (no build step), service worker, IndexedDB offline queue, Web Speech read-aloud |
| Backend | Node.js 18+, Express 5, Zod validation, JWT sessions (HttpOnly cookie or Bearer), bcrypt, Helmet CSP |
| Database | PostgreSQL 14+ (migrations in `db/migrations`) |
| Cache / jobs | Redis + BullMQ when `REDIS_URL` is set; otherwise an in-process cache and scheduler for local development |
| Files | AES-256-GCM encrypted prescription and invoice storage (`storage/`) |

## Quick start (VS Code, Windows / macOS / Linux)
1. Install **Node.js 18 or later** (`node -v`).
2. Open this folder in VS Code and open a terminal (**Ctrl+`**).
3. Install dependencies:
   ```bash
   npm install
   ```
4. Create your environment file:
   ```bash
   cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
   ```
5. Start PostgreSQL. Choose one option:
   - **Option A: no install needed.** Run `npm run db:embedded` in a second terminal and leave it running. It starts a real PostgreSQL server on port 54329, which is already the URL in `.env.example`.
     *Windows note:* keep the project in a short path such as `C:\dev\bharat-hie-pharmacy`. The embedded binaries fail when paths exceed Windows' 260-character limit.
   - **Option B:** use an installed PostgreSQL. Create a database called `pharmacy_db` and set `DATABASE_URL` in `.env`.
   - **Option C:** use `docker compose up` (see *Docker*).
6. Create the tables and load sample data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
7. Run the app:
   ```bash
   npm run dev
   ```
8. Open **http://localhost:4000**.

## Demo logins (sample data, all fictitious)
Staff password: **`Demo@12345`**. In demo mode the OTP is shown on screen and the login page lists every demo account, so you can click a mobile number to fill it in.

| Role | Mobile | Notes |
|---|---|---|
| Citizen | 9876500001 | Asha Patil. ABHA linked, PM-JAY beneficiary, has a sample order |
| Citizen | 9876500002 | Ravi Kulkarni |
| Doctor | 9876500011 | Dr. Meera Joshi. HPR verified |
| Doctor | 9876500012 | Dr. Arjun Rao. **HPR not verified**: Schedule H drugs from this doctor are blocked |
| Pharmacist | 9876500021 | Sunil Pawar, City Care (Pune). **Authorised for H1/X** |
| Pharmacist | 9876500022 | Neha Shinde, City Care. Not authorised for H1/X |
| Pharmacist | 9876500023 | Kiran More, Jan Aushadhi Kendra (Pune) |
| Pharmacist | 9876500024 | Prakash Deshmukh, Nashik. **Registration unverified**: cannot dispense |
| Officer | 9876500031 | Pune District Health Officer |
| Officer | 9876500032 | Nashik District Health Officer |

New citizen mobile numbers self-register on first OTP login.

## What each role can do
- **Citizen:** OTP login, ABHA profile and linking, upload prescriptions (works offline), choose a pharmacy and send a prescription, track orders (Sent → Accepted → Ready → Delivered), cancel an order, view bills and invoice PDFs, refill reminders, grant, revoke and approve consents (including Shared Health Record sharing).
- **Doctor:** password + OTP login, find patients by mobile or ABHA, register walk-in patients, view patient history (only with patient consent; otherwise send a consent request), create e-prescriptions with dosage, frequency, duration and quantity (works offline), send to a pharmacy with patient consent, track fulfilment.
- **Pharmacist:** order queue with search and filters; accept (checks stock), reject with a reason, **dispense with FEFO** (Schedule H/H1/X validation), deliver, and cancel after Ready (returns stock); verify uploaded prescriptions; inventory (batches, expiry, low stock, reorder suggestions, stock-in, expired write-off, transactions); medicine master; purchase orders (create from suggestions, submit, receive into stock); GST invoices (retail, PM-JAY, free scheme), payments, PDF, mock PM-JAY claim; daily and monthly sales reports, Schedule H1 register, CSV export.
- **District Officer:** sees **only their district**: overview, pharmacy performance and fill rates, medicine availability, shortages, fulfilment trend, scheme-wise distribution, CSV downloads and district audit events.

## Key business rules
- **FEFO:** dispensing locks batches (`FOR UPDATE`) and consumes the earliest expiry first. Batches with `expiry_date <= today` or that have been written off are **never** selected. Expired units do not count as available stock.
- **Order workflow:** `SENT → ACCEPTED → READY → DELIVERED`. `REJECTED` (pharmacist, reason required, from Sent or Accepted). `CANCELLED` (citizen or issuing doctor before Ready; pharmacist after Ready, which returns unexpired stock). Every change is written to `order_status_history` and the audit log. Optimistic locking (`version`) and a one-open-order-per-prescription index prevent duplicates and races.
- **Prescription and Schedule controls** (configurable; review with a regulatory expert):
  - The pharmacist's registration must be verified and unexpired before dispensing.
  - Prescriptions must be ACTIVE and within validity.
  - Uploaded prescriptions must be verified by a pharmacist, who maps them to the medicine master.
  - Schedule H, H1, X and G drugs from e-prescriptions need an HPR-verified doctor.
  - **H1 and X need a pharmacist with `can_dispense_restricted`.**
  - Schedule X cannot be dispensed against an uploaded prescription.
  - An H1/X register report is provided.
- **Consent:** sending a prescription to a pharmacy grants that pharmacy PRESCRIPTION_FULFILMENT consent (doctors must confirm the patient agreed). Revoking it immediately blocks the pharmacy's access. A doctor's history view needs HISTORY_VIEW consent. Shared Health Record sharing needs SHR_SHARE consent; otherwise the outbox entry is `BLOCKED_NO_CONSENT`.
- **GST:** MRP is GST-inclusive. Taxable value = MRP ÷ (1 + rate). Intra-state supply splits tax into CGST and SGST; inter-state supply uses IGST.

## Security implemented
RBAC on every route. Citizens log in with OTP; staff log in with password + OTP. bcrypt password hashing and account lockout. OTPs are stored as HMACs, expire, allow limited attempts, and are rate-limited per mobile and per IP. Sessions are revocable server-side. Cookies are HttpOnly and SameSite=Strict, with a CSRF header check. Helmet adds CSP and HSTS in production. Zod validates every input. All SQL is parameterised. Officer queries are filtered by district. AES-256-GCM encrypts files and ABHA numbers, with HMAC lookups. Uploads are checked by file signature. Audit logs are **append-only and hash-chained** (database trigger), and inventory and order-history tables are append-only too. Idempotency keys protect offline sync. Production refuses to start with demo mode or missing secrets.

## Integration status
| Integration | Status |
|---|---|
| ABDM ABHA / HPR / HFR / Consent Manager | **Mock adapter** (`src/integrations/index.js`). The mock checks format only. **Pending:** ABDM sandbox registration and credentials, then implementation against the current official specification (sandbox.abdm.gov.in). |
| NHA TMS (PM-JAY claims) | **Mock adapter.** Claims are prepared and stored; "submit" returns `MOCK-CLM-…` and is **not** sent to NHA. **Pending:** official NHA/SHA access. |
| SMS (OTP and transactional) | **Mock** by default. A generic HTTP adapter is available for your contracted provider. DLT templates are in `src/integrations/sms/dlt-templates.json` with template IDs **pending DLT registration** (the HTTP adapter refuses unregistered templates). |
| WhatsApp | Integration-ready configuration; disabled by default. |
| Shared Health Record | FHIR R4-style MedicationDispense bundle built and pushed by a job through a **mock** adapter, with consent gating. |
| PMBJP / NPPA price data | Fields exist (`ceiling_price`, `is_jan_aushadhi`, `pmbjp_drug_code`), and stock-in warns when MRP exceeds the ceiling price. Seeded prices are **samples, not official**. An importer for the official lists is **pending**. |

## Tests
```bash
npm test
```
**Warning:** the tests **reset the database** in `DATABASE_URL`. There are 15 end-to-end tests covering:
- auth, OTP expiry, reuse and rate limits
- RBAC
- the full order workflow
- FEFO, including expired stock being skipped
- insufficient-stock rejection
- Schedule H1 authorisation and unverified-doctor blocking
- upload, encryption and verification
- consent revoke
- doctor history consent
- **district isolation**
- unverified pharmacist blocked
- PM-JAY mock claim
- idempotent offline replay
- append-only hash-chained audit
- scheduled jobs
- e-Consultation and HMIS interop

## Docker
```bash
cp .env.example .env    # then fill secrets: npm run keys:generate ; set DEMO_MODE=false for production
docker compose up --build
docker compose exec app node scripts/migrate.js
```
For sample data in a non-production stack, run `npm run db:seed` against it.

## Deployment notes (MeitY-empanelled cloud, India region)
- Use managed PostgreSQL (encrypted at rest, automated backups and PITR) and managed Redis, both in an **India region**.
- Run the container behind a load balancer or nginx that terminates **TLS 1.2+**. Set `TRUST_PROXY` and `APP_BASE_URL=https://…`. Alternatively, run Node with `TLS_CERT_FILE`/`TLS_KEY_FILE`.
- Set `NODE_ENV=production` and `DEMO_MODE=false`, and inject secrets from a secrets manager (`npm run keys:generate`). Keep `FILE_ENCRYPTION_KEY` backed up: files cannot be decrypted without it.
- Mount `STORAGE_DIR` on encrypted persistent storage (or swap `storageService` for an S3-compatible object store in an India region).
- Back up PostgreSQL with `pg_dump` daily plus WAL/PITR, and test restores regularly. Back up the storage volume on the same schedule.
- Monitoring: `/health` (returns 503 if the DB is down) and structured access logs (morgan `combined`). Ship logs to your SIEM.
- CI/CD: run `npm ci && npm test` against a disposable PostgreSQL service, then build and push the Docker image.

## Project layout
```
src/            Express API (app.js, server.js, config, db, middleware, routes, services, integrations, jobs)
public/         PWA frontend (index.html, css, js/app.js, js/api.js offline queue, js/i18n.js, sw.js)
db/migrations/  PostgreSQL schema (tables, FKs, indexes, constraints, triggers)
scripts/        migrate, seed (sample data), embedded PostgreSQL, key generator
tests/          end-to-end API tests
docs/API.md     API reference and interop contracts
```
