# API Reference: Bharat HIE Pharmacy Module

Base URL: `http://localhost:4000/api`. All bodies are JSON.

**Authentication.** After login, the server sets an HttpOnly cookie `bhie_session` and also returns `token`. API clients send `Authorization: Bearer <token>`. Browser requests that use the cookie must send `X-Requested-With: fetch` on POST, PUT, PATCH and DELETE.

**Errors.** Errors use the shape `{"error":{"code":"VALIDATION_ERROR|UNAUTHORIZED|FORBIDDEN|NOT_FOUND|CONFLICT|CONSENT_REQUIRED|RATE_LIMITED|PENDING_INTEGRATION|INTERNAL","message":"…","details":…}}`.

**Offline sync.** Any authenticated POST may carry `Idempotency-Key: <uuid>`. If the same key and body are sent again, the server replays the stored response and sets the `Idempotent-Replay: true` header. If the same key arrives with a different body, the server returns `409 IDEMPOTENCY_MISMATCH`. Several create endpoints also accept a `clientRef` UUID for de-duplication.

Roles: **C** citizen, **D** doctor, **P** pharmacist, **O** district officer, **K** interop API key.

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/health` (no /api prefix) | Returns `200 {status:"ok",db:true}` or `503` |

## Auth (`/api/auth`)
| Method | Path | Role | Body / response |
|---|---|---|---|
| POST | `/citizen/request-otp` | public | `{mobile}` → `{sent, expiresInSeconds, newUser, devOtp?}` (`devOtp` only in demo mode). Rate-limited: 3 per 15 minutes per mobile. |
| POST | `/citizen/verify-otp` | public | `{mobile, otp, fullName?}` (`fullName` is required for a first login) → `{user, token}` |
| POST | `/staff/login` | public | `{mobile, password}` → `{otpRequired, ticket, devOtp?}`. 5 failed attempts lock the account for 15 minutes. |
| POST | `/staff/verify-otp` | public | `{ticket, otp}` → `{user, token}` |
| GET | `/me` | any | `{user}` |
| POST | `/logout` | any | Revokes the session server-side |
| POST | `/change-password` | staff | `{currentPassword, newPassword}`. The new password needs at least 10 characters, with upper case, lower case, a digit and a symbol. Revokes the user's other sessions. |

## Reference data (`/api/meta`)
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/demo-accounts` | public | Lists accounts only when `DEMO_MODE=true` |
| GET | `/districts` | any | |
| GET | `/pharmacies?district=&q=` | any | `q` searches name or PIN code |
| GET | `/medicines?q=` | any | Medicine master with schedule, MRP, ceiling price and GST |
| GET | `/categories` | any | |
| GET | `/integrations` | any | Mode and status of each external integration |

## Patients and consent
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/patients/me` | C | ABHA profile |
| PATCH | `/patients/me` | C | `{fullName?, gender?, dateOfBirth?, address?, districtId?, allergies?, pmjayBeneficiaryId?}` |
| POST | `/patients/me/abha` | C | `{abhaNumber, abhaAddress?}`. Verified through the ABDM adapter (mock); the number is stored encrypted. |
| GET | `/patients/search?mobile=` or `?abha=` | D, P | Returns minimal identity with the mobile number masked; the search is audited |
| POST | `/patients` | D | `{fullName, mobile, gender?, dateOfBirth?, abhaNumber?, districtId?}` |
| GET | `/patients/:id/history` | D | Needs **HISTORY_VIEW** consent, otherwise `403 CONSENT_REQUIRED` |
| GET | `/consents` | C, D | A citizen sees their own consents; a doctor sees consents granted to them |
| POST | `/consents` | C | `{granteeType: DOCTOR\|PHARMACY\|SHR, granteeId?, purpose: CAREMGT\|PRESCRIPTION_FULFILMENT\|HISTORY_VIEW\|SHR_SHARE, days?}` |
| POST | `/consents/:id/revoke` \| `/approve` \| `/deny` | C | |
| POST | `/consents/request` | D | `{patientId, note?}`. Creates a REQUESTED consent and notifies the patient. |

## Prescriptions
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/prescriptions` | D | `{patientId, diagnosis?, notes?, validDays?, clientRef?, items:[{medicineId?, medicineName, dosage, frequency, durationDays, quantity, route?, instructions?, refillsAllowed?}]}` → `201 {id, rx_number}` |
| POST | `/prescriptions/upload` | C | `{fileName, mimeType: application/pdf\|image/jpeg\|image/png, dataBase64, doctorName?, issuedOn?, clientRef?}`. Maximum 5 MB; the file signature is checked and the file is stored encrypted. |
| GET | `/prescriptions` | C, D, P, O | Scoped by role (O sees their own district only) |
| GET | `/prescriptions/:id` | scoped | Includes the items. A pharmacist needs the order routed to their pharmacy **and** active consent. |
| GET | `/prescriptions/:id/file` | scoped | Decrypted file stream; audited |
| POST | `/prescriptions/:id/verify` | P | `{decision: VERIFIED\|REJECTED, note?, items?}`. Items map the upload to the medicine master. |
| POST | `/prescriptions/:id/cancel` | D | `{reason}` |

## Orders
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/orders` | C, D | `{prescriptionId, pharmacyId, deliveryMode?: PICKUP\|HOME_DELIVERY, clientRef?, patientConsent?}`. A doctor must send `patientConsent:true` if consent doesn't already exist. Returns `409` if the prescription already has an open order. |
| GET | `/orders?status=&q=` | all | C: own orders. D: orders on their prescriptions. P: their pharmacy. O: their district. |
| GET | `/orders/:id` | scoped | Includes `history`, `items`, `dispensed`, and for P also `availability` and `consentActive` |
| POST | `/orders/:id/status` | C, D, P | `{status, reason?, version?}` (see the transitions below) |

**Transitions.**

| Transition | Who | Rules |
|---|---|---|
| SENT → ACCEPTED | P | Checks consent and unexpired stock. Returns `409` with `details.shortages` if stock is short. |
| ACCEPTED → READY | P | Checks registration, prescription validity, upload verification, Schedule H/H1/X rules and doctor HPR verification, then deducts stock **FEFO**. The response includes `dispensed[]`. |
| READY → DELIVERED | P | Fulfils the prescription, schedules refill reminders and queues the Shared Health Record entry. |
| SENT/ACCEPTED → REJECTED | P | `reason` required |
| SENT/ACCEPTED → CANCELLED | C (own order), D (own prescription) | `reason` required |
| READY → CANCELLED | P | Unexpired stock is returned (RETURN transaction) |

## Inventory and purchasing (P only, scoped to the pharmacist's own pharmacy)
| Method | Path | Notes |
|---|---|---|
| GET | `/inventory/summary` | Per medicine: available (unexpired), minimum level, low-stock flag, 30-day use, `suggested_reorder` |
| GET | `/inventory/batches?q=&filter=all\|instock\|expiring\|expired` | |
| GET | `/inventory/alerts` | `{expiring, expired, lowStock}` |
| POST | `/inventory/stock-in` | `{medicineId, batchNumber, mfgDate, expiryDate, quantity, mrp, purchasePrice?, supplierName?}`. Expired stock is rejected. `warnings[]` is returned if MRP is above the ceiling price. |
| POST | `/inventory/batches/:id/write-off` | `{reason}` |
| PUT | `/inventory/levels/:medicineId` | `{minStockLevel, reorderQuantity}` |
| GET | `/inventory/transactions` | Append-only ledger |
| POST | `/medicines` | Adds to the medicine master: `{name, genericName, dosageForm, schedule, gstRate, mrp, …}` |
| GET / POST | `/purchase-orders` | POST body: `{supplierName, items:[{medicineId, quantity, unitCost}], expectedDate?, clientRef?}` |
| POST | `/purchase-orders/:id/status` | `{status: SUBMITTED\|CANCELLED}` |
| POST | `/purchase-orders/:id/receive` | `{items:[{itemId, quantity, batchNumber, mfgDate, expiryDate, mrp}]}`. Creates the stock batches. |

## Billing
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/bills` | P, C, O | Scoped |
| POST | `/bills` | P | `{orderId, scheme: RETAIL\|PMJAY\|FREE_SCHEME, schemeName?, pmjayBeneficiaryId?, discount?, patientStateCode?}`. The order must be READY or DELIVERED; one bill per order. Computes the GST split and generates an encrypted PDF. |
| GET | `/bills/:id` | scoped | Includes items and payments |
| GET | `/bills/:id/pdf` | scoped | Invoice PDF |
| POST | `/bills/:id/payments` | P | `{amount, method: CASH\|UPI\|CARD\|NETBANKING, reference?, clientRef?}` |
| POST | `/bills/:id/claim` | P | PM-JAY claim through the NHA TMS adapter. In mock mode it returns `{mock:true, claimReference:"MOCK-CLM-…"}`; in live mode without an implementation it sets `PENDING_INTEGRATION`. |

## Dashboards and reports
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/dashboard` | all | Statistics for the caller's role |
| GET | `/reports/sales/daily?date=YYYY-MM-DD[&format=csv]` | P | |
| GET | `/reports/sales/monthly?month=YYYY-MM[&format=csv]` | P | |
| GET | `/reports/schedule-h1-register[?format=csv]` | P | |
| GET | `/district/overview` | O | Fill rate, orders by status, schemes, shortage count. Cached for 60 seconds. |
| GET | `/district/pharmacies` | O | Performance, fill rate, average hours to delivery |
| GET | `/district/availability` | O | |
| GET | `/district/shortages` | O | |
| GET | `/district/fulfilment` | O | Last 30 days |
| GET | `/district/schemes` | O | Scheme-wise medicine distribution |
| GET | `/district/reports/:type` | O | CSV download where `type` is `pharmacies`, `shortages`, `schemes` or `orders`; audited |
| GET | `/district/audit` | O | Audit events for the district |
| GET | `/notifications`, POST `/notifications/read-all` | all | In-app notifications |
| GET | `/reminders`, POST `/reminders/:id/dismiss` | C | Refill reminders |
| POST | `/dev/jobs/:name` | any, demo mode only | Runs a job now: `dispatchNotifications`, `expiryAlerts`, `lowStockAlerts`, `refillReminders`, `expirePrescriptions` or `shrSync` |

## Interoperability contracts (header `X-Api-Key`)
### 1. e-Consultation → Pharmacy: `POST /api/interop/econsultation/prescriptions`
```json
{
  "externalRef": "ECONS-2026-000123",
  "patient": { "abhaNumber": "91-0000-0000-0001", "mobile": "9876500001", "name": "Asha Patil" },
  "doctor":  { "hprId": "71-0000-0000-0011" },
  "diagnosis": "Hypertension follow-up",
  "validDays": 30,
  "items": [ { "medicineName": "Amlodipine", "dosage": "1 tablet", "frequency": "1-0-0", "durationDays": 30, "quantity": 30 } ]
}
```
→ `201 {prescriptionId, rxNumber, duplicate:false}`. The call is idempotent on `externalRef` (a repeat returns `200 {…, duplicate:true}`). The doctor must exist with that HPR ID. Medicines are matched to the master by name where possible.

### 2. Pharmacy → Shared Health Record
When an order is DELIVERED, an `interop_outbox` row is created. If the patient has **SHR_SHARE** consent its status is `PENDING`; otherwise it is `BLOCKED_NO_CONSENT`. The `shrSync` job builds a FHIR R4-style `Bundle` of `MedicationDispense` resources (medication, subject ABHA address, performer HFR ID, quantity, batch and expiry) and pushes it through the SHR adapter (mock until configured). You can monitor the outbox with `GET /api/interop/shr/outbox`.

### 3. Pharmacy → District Dashboard / HMIS: `GET /api/interop/hmis/districts/:code/summary`
```json
{ "district": {"code":"MH-PUNE","name":"Pune"}, "generatedAt": "…", "fillRatePercent": 92.3,
  "orders": {"total": 120, "delivered": 96, "rejected": 8, "open": 16},
  "schemes": [{"scheme":"PMJAY","invoices":10,"amount":2450}],
  "shortages": [{"pharmacy":"City Care Pharmacy","medicine":"ORS Sachet","min_stock_level":25,"available":15}] }
```
