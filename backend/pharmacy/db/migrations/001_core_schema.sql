-- Bharat HIE Pharmacy Module : core schema
-- Migration 001. Applied by scripts/migrate.js inside a single transaction.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
CREATE TABLE districts (
  id          SERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  state       TEXT NOT NULL,
  lgd_code    TEXT,                          -- Local Government Directory code, if known
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Identity & access
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile                 TEXT NOT NULL UNIQUE CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  full_name              TEXT NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
  email                  TEXT,
  role                   TEXT NOT NULL CHECK (role IN ('citizen','doctor','pharmacist','officer')),
  password_hash          TEXT,
  district_id            INTEGER REFERENCES districts(id),
  status                 TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LOCKED','DISABLED')),
  failed_login_attempts  INTEGER NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  preferred_language     TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','hi','mr')),
  last_login_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Staff roles must have a password (OTP + password); citizens log in with OTP only.
  CONSTRAINT staff_password_required CHECK (role = 'citizen' OR password_hash IS NOT NULL),
  CONSTRAINT officer_district_required CHECK (role <> 'officer' OR district_id IS NOT NULL)
);
CREATE INDEX users_role_idx ON users(role);
CREATE INDEX users_district_idx ON users(district_id);

CREATE TABLE sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

CREATE TABLE otp_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile       TEXT NOT NULL,
  purpose      TEXT NOT NULL CHECK (purpose IN ('CITIZEN_LOGIN','STAFF_LOGIN')),
  code_hash    TEXT NOT NULL,                -- HMAC-SHA256, never the plain OTP
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at   TIMESTAMPTZ NOT NULL,
  consumed_at  TIMESTAMPTZ,
  ip           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX otp_mobile_created_idx ON otp_codes(mobile, created_at DESC);
CREATE INDEX otp_ip_created_idx ON otp_codes(ip, created_at DESC);

-- ---------------------------------------------------------------------------
-- Facilities & professionals
-- ---------------------------------------------------------------------------
CREATE TABLE pharmacies (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL,
  hfr_id               TEXT UNIQUE,                       -- ABDM Health Facility Registry ID
  hfr_verified         BOOLEAN NOT NULL DEFAULT false,
  drug_license_number  TEXT NOT NULL,
  gstin                TEXT CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$'),
  state_code           TEXT NOT NULL DEFAULT '27',        -- GST state code (27 = Maharashtra)
  district_id          INTEGER NOT NULL REFERENCES districts(id),
  address              TEXT NOT NULL,
  pincode              TEXT CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  phone                TEXT,
  ownership            TEXT NOT NULL DEFAULT 'PRIVATE' CHECK (ownership IN ('PRIVATE','GOVERNMENT','JAN_AUSHADHI_KENDRA')),
  accepts_pmjay        BOOLEAN NOT NULL DEFAULT false,
  is_active            BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pharmacies_district_idx ON pharmacies(district_id);

CREATE TABLE patients (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID UNIQUE REFERENCES users(id),
  full_name          TEXT NOT NULL,
  mobile             TEXT NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  abha_number_enc    TEXT,                 -- AES-256-GCM encrypted ABHA number
  abha_number_hash   TEXT UNIQUE,          -- HMAC for lookup without decrypting
  abha_number_masked TEXT,                 -- e.g. XX-XXXX-XXXX-1234 for display
  abha_address       TEXT UNIQUE,
  abha_verified      BOOLEAN NOT NULL DEFAULT false,
  abha_verified_at   TIMESTAMPTZ,
  gender             TEXT CHECK (gender IN ('M','F','O','U')),
  date_of_birth      DATE,
  address            TEXT,
  district_id        INTEGER REFERENCES districts(id),
  pmjay_beneficiary_id TEXT,
  allergies          TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX patients_mobile_idx ON patients(mobile);
CREATE INDEX patients_district_idx ON patients(district_id);

CREATE TABLE doctors (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL UNIQUE REFERENCES users(id),
  hpr_id               TEXT UNIQUE,                       -- ABDM Healthcare Professional Registry ID
  registration_number  TEXT NOT NULL,
  medical_council      TEXT NOT NULL,
  specialization       TEXT,
  facility_name        TEXT,
  hpr_verified         BOOLEAN NOT NULL DEFAULT false,
  verified_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE pharmacists (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID NOT NULL UNIQUE REFERENCES users(id),
  pharmacy_id               UUID NOT NULL REFERENCES pharmacies(id),
  hpr_id                    TEXT UNIQUE,
  registration_number       TEXT NOT NULL,                 -- State Pharmacy Council registration
  pharmacy_council          TEXT NOT NULL,
  registration_valid_until  DATE NOT NULL,
  registration_verified     BOOLEAN NOT NULL DEFAULT false,
  verified_at               TIMESTAMPTZ,
  verification_source       TEXT,                          -- HPR_MOCK, HPR, MANUAL_OFFICER
  -- Authorised to dispense restricted (Schedule H1 / X) medicines.
  can_dispense_restricted   BOOLEAN NOT NULL DEFAULT false,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pharmacists_pharmacy_idx ON pharmacists(pharmacy_id);

CREATE TABLE district_officers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL UNIQUE REFERENCES users(id),
  district_id  INTEGER NOT NULL REFERENCES districts(id),
  designation  TEXT NOT NULL,
  employee_id  TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Encrypted file storage metadata (bytes live encrypted on disk / object store)
-- ---------------------------------------------------------------------------
CREATE TABLE files (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           TEXT NOT NULL CHECK (kind IN ('PRESCRIPTION','INVOICE','REPORT')),
  patient_id     UUID REFERENCES patients(id),
  pharmacy_id    UUID REFERENCES pharmacies(id),
  original_name  TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_key    TEXT NOT NULL UNIQUE,
  iv             TEXT NOT NULL,
  auth_tag       TEXT NOT NULL,
  key_version    INTEGER NOT NULL DEFAULT 1,
  sha256         TEXT NOT NULL,
  uploaded_by    UUID REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Medicines & inventory
-- ---------------------------------------------------------------------------
CREATE TABLE medicine_categories (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE,
  description  TEXT
);

CREATE TABLE medicines (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  generic_name      TEXT NOT NULL,
  category_id       INTEGER REFERENCES medicine_categories(id),
  dosage_form       TEXT NOT NULL,                      -- Tablet, Syrup, Injection...
  strength          TEXT,
  pack_size         TEXT,
  manufacturer      TEXT,
  hsn_code          TEXT NOT NULL DEFAULT '3004',
  gst_rate          NUMERIC(5,2) NOT NULL DEFAULT 12 CHECK (gst_rate IN (0,5,12,18,28)),
  -- Drugs & Cosmetics Rules schedule classification. OTC = no prescription needed.
  schedule          TEXT NOT NULL DEFAULT 'OTC' CHECK (schedule IN ('OTC','G','H','H1','X')),
  mrp               NUMERIC(12,2) NOT NULL CHECK (mrp >= 0),   -- per unit, GST inclusive
  ceiling_price     NUMERIC(12,2),                      -- NPPA ceiling price per unit (if notified)
  ceiling_source    TEXT,                               -- e.g. NPPA_IMPORT_2026-01, SAMPLE
  is_jan_aushadhi   BOOLEAN NOT NULL DEFAULT false,
  pmbjp_drug_code   TEXT,
  is_essential      BOOLEAN NOT NULL DEFAULT false,     -- NLEM
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name, strength, dosage_form)
);
CREATE INDEX medicines_generic_idx ON medicines(lower(generic_name));
CREATE INDEX medicines_name_idx ON medicines(lower(name));

CREATE TABLE stock_levels (
  pharmacy_id       UUID NOT NULL REFERENCES pharmacies(id),
  medicine_id       UUID NOT NULL REFERENCES medicines(id),
  min_stock_level   INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_level >= 0),
  reorder_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
  PRIMARY KEY (pharmacy_id, medicine_id)
);

CREATE TABLE purchase_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number       TEXT NOT NULL UNIQUE,
  pharmacy_id     UUID NOT NULL REFERENCES pharmacies(id),
  supplier_name   TEXT NOT NULL,
  supplier_gstin  TEXT,
  status          TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','PARTIALLY_RECEIVED','RECEIVED','CANCELLED')),
  expected_date   DATE,
  notes           TEXT,
  total_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by      UUID NOT NULL REFERENCES users(id),
  client_ref      UUID UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX po_pharmacy_idx ON purchase_orders(pharmacy_id, status);

CREATE TABLE purchase_order_items (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id  UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  medicine_id        UUID NOT NULL REFERENCES medicines(id),
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost          NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  received_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0)
);

CREATE TABLE stock_batches (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id         UUID NOT NULL REFERENCES pharmacies(id),
  medicine_id         UUID NOT NULL REFERENCES medicines(id),
  batch_number        TEXT NOT NULL,
  mfg_date            DATE NOT NULL,
  expiry_date         DATE NOT NULL,
  quantity_received   INTEGER NOT NULL CHECK (quantity_received > 0),
  quantity_available  INTEGER NOT NULL CHECK (quantity_available >= 0),
  purchase_price      NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  mrp                 NUMERIC(12,2) NOT NULL CHECK (mrp >= 0),
  supplier_name       TEXT,
  purchase_order_id   UUID REFERENCES purchase_orders(id),
  received_by         UUID REFERENCES users(id),
  received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  written_off_at      TIMESTAMPTZ,
  UNIQUE (pharmacy_id, medicine_id, batch_number),
  CHECK (expiry_date > mfg_date),
  CHECK (quantity_available <= quantity_received)
);
-- FEFO lookup index
CREATE INDEX stock_fefo_idx ON stock_batches(pharmacy_id, medicine_id, expiry_date) WHERE quantity_available > 0;
CREATE INDEX stock_expiry_idx ON stock_batches(expiry_date);

-- ---------------------------------------------------------------------------
-- Prescriptions & orders
-- ---------------------------------------------------------------------------
CREATE TABLE prescriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rx_number             TEXT NOT NULL UNIQUE,
  patient_id            UUID NOT NULL REFERENCES patients(id),
  doctor_id             UUID REFERENCES doctors(id),          -- NULL for citizen uploads
  source                TEXT NOT NULL CHECK (source IN ('E_PRESCRIPTION','UPLOAD','E_CONSULTATION')),
  external_ref          TEXT,                                 -- e-Consultation module reference
  diagnosis             TEXT,
  notes                 TEXT,
  file_id               UUID REFERENCES files(id),
  status                TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FULFILLED','CANCELLED','EXPIRED')),
  verification_status   TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','VERIFIED','REJECTED')),
  verified_by           UUID REFERENCES users(id),
  verified_at           TIMESTAMPTZ,
  verification_note     TEXT,
  issued_on             DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until           DATE NOT NULL,
  district_id           INTEGER REFERENCES districts(id),
  created_by            UUID NOT NULL REFERENCES users(id),
  client_ref            UUID UNIQUE,                          -- offline idempotency
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source, external_ref),
  CHECK (valid_until >= issued_on),
  CHECK (source <> 'E_PRESCRIPTION' OR doctor_id IS NOT NULL),
  CHECK (source <> 'UPLOAD' OR file_id IS NOT NULL)
);
CREATE INDEX rx_patient_idx ON prescriptions(patient_id, created_at DESC);
CREATE INDEX rx_doctor_idx ON prescriptions(doctor_id, created_at DESC);

CREATE TABLE prescription_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id  UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_id      UUID REFERENCES medicines(id),
  medicine_name    TEXT NOT NULL,
  dosage           TEXT NOT NULL,                -- e.g. "1 tablet", "5 ml"
  frequency        TEXT NOT NULL,                -- e.g. "1-0-1", "TDS"
  duration_days    INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 365),
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  route            TEXT DEFAULT 'Oral',
  instructions     TEXT,
  refills_allowed  INTEGER NOT NULL DEFAULT 0 CHECK (refills_allowed BETWEEN 0 AND 12)
);
CREATE INDEX rx_items_rx_idx ON prescription_items(prescription_id);

CREATE TABLE orders (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number         TEXT NOT NULL UNIQUE,
  prescription_id      UUID NOT NULL REFERENCES prescriptions(id),
  patient_id           UUID NOT NULL REFERENCES patients(id),
  pharmacy_id          UUID NOT NULL REFERENCES pharmacies(id),
  district_id          INTEGER NOT NULL REFERENCES districts(id),
  status               TEXT NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT','ACCEPTED','READY','DELIVERED','REJECTED','CANCELLED')),
  delivery_mode        TEXT NOT NULL DEFAULT 'PICKUP' CHECK (delivery_mode IN ('PICKUP','HOME_DELIVERY')),
  rejection_reason     TEXT,
  cancellation_reason  TEXT,
  created_by           UUID NOT NULL REFERENCES users(id),
  accepted_by          UUID REFERENCES users(id),
  dispensed_by         UUID REFERENCES users(id),
  accepted_at          TIMESTAMPTZ,
  ready_at             TIMESTAMPTZ,
  delivered_at         TIMESTAMPTZ,
  closed_at            TIMESTAMPTZ,
  version              INTEGER NOT NULL DEFAULT 1,
  client_ref           UUID UNIQUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'REJECTED' OR rejection_reason IS NOT NULL),
  CHECK (status <> 'CANCELLED' OR cancellation_reason IS NOT NULL)
);
CREATE INDEX orders_pharmacy_status_idx ON orders(pharmacy_id, status);
CREATE INDEX orders_district_idx ON orders(district_id, created_at DESC);
CREATE INDEX orders_patient_idx ON orders(patient_id, created_at DESC);
-- Only one open order per prescription at a time (prevents duplicate routing).
CREATE UNIQUE INDEX orders_one_open_per_rx ON orders(prescription_id) WHERE status IN ('SENT','ACCEPTED','READY');

CREATE TABLE order_status_history (
  id           BIGSERIAL PRIMARY KEY,
  order_id     UUID NOT NULL REFERENCES orders(id),
  from_status  TEXT,
  to_status    TEXT NOT NULL,
  changed_by   UUID REFERENCES users(id),
  actor_role   TEXT,
  reason       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX osh_order_idx ON order_status_history(order_id, created_at);

CREATE TABLE dispensed_items (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id              UUID NOT NULL REFERENCES orders(id),
  prescription_item_id  UUID REFERENCES prescription_items(id),
  medicine_id           UUID NOT NULL REFERENCES medicines(id),
  batch_id              UUID NOT NULL REFERENCES stock_batches(id),
  quantity              INTEGER NOT NULL CHECK (quantity > 0),
  unit_mrp              NUMERIC(12,2) NOT NULL,
  dispensed_by          UUID NOT NULL REFERENCES users(id),
  returned              BOOLEAN NOT NULL DEFAULT false,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX dispensed_order_idx ON dispensed_items(order_id);

CREATE TABLE inventory_transactions (
  id                BIGSERIAL PRIMARY KEY,
  pharmacy_id       UUID NOT NULL REFERENCES pharmacies(id),
  medicine_id       UUID NOT NULL REFERENCES medicines(id),
  batch_id          UUID NOT NULL REFERENCES stock_batches(id),
  txn_type          TEXT NOT NULL CHECK (txn_type IN ('STOCK_IN','DISPENSE','RETURN','ADJUSTMENT','EXPIRED_WRITE_OFF')),
  quantity          INTEGER NOT NULL CHECK (quantity <> 0),   -- positive = in, negative = out
  balance_after     INTEGER NOT NULL CHECK (balance_after >= 0),
  reference_type    TEXT,
  reference_id      TEXT,
  reason            TEXT,
  performed_by      UUID REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX inv_txn_pharmacy_idx ON inventory_transactions(pharmacy_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Billing
-- ---------------------------------------------------------------------------
CREATE TABLE bills (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number        TEXT NOT NULL UNIQUE,
  order_id              UUID NOT NULL UNIQUE REFERENCES orders(id),
  pharmacy_id           UUID NOT NULL REFERENCES pharmacies(id),
  patient_id            UUID NOT NULL REFERENCES patients(id),
  district_id           INTEGER NOT NULL REFERENCES districts(id),
  scheme                TEXT NOT NULL CHECK (scheme IN ('RETAIL','PMJAY','FREE_SCHEME')),
  scheme_name           TEXT,
  pmjay_beneficiary_id  TEXT,
  gross_amount          NUMERIC(14,2) NOT NULL,    -- MRP total (GST inclusive)
  discount_amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
  taxable_value         NUMERIC(14,2) NOT NULL,
  cgst_amount           NUMERIC(14,2) NOT NULL DEFAULT 0,
  sgst_amount           NUMERIC(14,2) NOT NULL DEFAULT 0,
  igst_amount           NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount          NUMERIC(14,2) NOT NULL,
  amount_payable        NUMERIC(14,2) NOT NULL,    -- payable by patient (0 for scheme bills)
  amount_paid           NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_status        TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','PARTIAL','PAID','NOT_APPLICABLE')),
  claim_status          TEXT NOT NULL DEFAULT 'NOT_APPLICABLE' CHECK (claim_status IN ('NOT_APPLICABLE','PREPARED','SUBMITTED','APPROVED','REJECTED','PENDING_INTEGRATION')),
  claim_reference       TEXT,
  claim_payload         JSONB,
  file_id               UUID REFERENCES files(id),
  created_by            UUID NOT NULL REFERENCES users(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (scheme <> 'PMJAY' OR pmjay_beneficiary_id IS NOT NULL),
  CHECK (amount_paid <= amount_payable)
);
CREATE INDEX bills_pharmacy_date_idx ON bills(pharmacy_id, created_at DESC);
CREATE INDEX bills_district_idx ON bills(district_id, created_at DESC);

CREATE TABLE bill_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id        UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  medicine_id    UUID NOT NULL REFERENCES medicines(id),
  batch_id       UUID REFERENCES stock_batches(id),
  description    TEXT NOT NULL,
  hsn_code       TEXT NOT NULL,
  batch_number   TEXT,
  expiry_date    DATE,
  quantity       INTEGER NOT NULL CHECK (quantity > 0),
  unit_mrp       NUMERIC(12,2) NOT NULL,
  gst_rate       NUMERIC(5,2) NOT NULL,
  taxable_value  NUMERIC(14,2) NOT NULL,
  cgst_amount    NUMERIC(14,2) NOT NULL,
  sgst_amount    NUMERIC(14,2) NOT NULL,
  igst_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total     NUMERIC(14,2) NOT NULL
);

CREATE TABLE payments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id      UUID NOT NULL REFERENCES bills(id),
  amount       NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  method       TEXT NOT NULL CHECK (method IN ('CASH','UPI','CARD','NETBANKING')),
  reference    TEXT,
  received_by  UUID NOT NULL REFERENCES users(id),
  client_ref   UUID UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payments_bill_idx ON payments(bill_id);

-- ---------------------------------------------------------------------------
-- Consent
-- ---------------------------------------------------------------------------
CREATE TABLE patient_consents (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id              UUID NOT NULL REFERENCES patients(id),
  grantee_type            TEXT NOT NULL CHECK (grantee_type IN ('DOCTOR','PHARMACY','SHR')),
  grantee_id              UUID,                              -- doctor.id or pharmacy.id; NULL for SHR
  purpose                 TEXT NOT NULL CHECK (purpose IN ('CAREMGT','PRESCRIPTION_FULFILMENT','HISTORY_VIEW','SHR_SHARE')),
  hi_types                TEXT[] NOT NULL DEFAULT ARRAY['Prescription'],
  status                  TEXT NOT NULL CHECK (status IN ('REQUESTED','GRANTED','DENIED','REVOKED','EXPIRED')),
  source                  TEXT NOT NULL DEFAULT 'LOCAL' CHECK (source IN ('LOCAL','CLINICIAN_ATTESTED','ABDM_CM')),
  abdm_consent_artefact_id TEXT,
  requested_by            UUID REFERENCES users(id),
  request_note            TEXT,
  granted_at              TIMESTAMPTZ,
  expires_at              TIMESTAMPTZ,
  revoked_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX consents_lookup_idx ON patient_consents(patient_id, grantee_type, grantee_id, purpose, status);

-- ---------------------------------------------------------------------------
-- Notifications & reminders
-- ---------------------------------------------------------------------------
CREATE TABLE notifications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID REFERENCES users(id),
  mobile               TEXT,
  channel              TEXT NOT NULL CHECK (channel IN ('SMS','WHATSAPP','IN_APP')),
  template_key         TEXT NOT NULL,
  dlt_template_id      TEXT,
  payload              JSONB NOT NULL DEFAULT '{}',
  body                 TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','SENT','FAILED','SKIPPED')),
  attempts             INTEGER NOT NULL DEFAULT 0,
  last_error           TEXT,
  provider             TEXT,
  provider_message_id  TEXT,
  dedupe_key           TEXT UNIQUE,
  scheduled_for        TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at              TIMESTAMPTZ,
  read_at              TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications(user_id, created_at DESC);
CREATE INDEX notifications_queue_idx ON notifications(status, scheduled_for) WHERE status = 'QUEUED';

CREATE TABLE refill_reminders (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id            UUID NOT NULL REFERENCES patients(id),
  prescription_item_id  UUID NOT NULL REFERENCES prescription_items(id),
  order_id              UUID NOT NULL REFERENCES orders(id),
  remind_on             DATE NOT NULL,
  refills_remaining     INTEGER NOT NULL DEFAULT 0,
  status                TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','SENT','DISMISSED')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (prescription_item_id, order_id)
);
CREATE INDEX refill_due_idx ON refill_reminders(status, remind_on);

-- ---------------------------------------------------------------------------
-- Interoperability outbox (SHR / HMIS) and idempotency for offline sync
-- ---------------------------------------------------------------------------
CREATE TABLE interop_outbox (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target        TEXT NOT NULL CHECK (target IN ('SHR','HMIS','NHA_TMS')),
  event_type    TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  payload       JSONB NOT NULL,
  status        TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DELIVERED','FAILED','BLOCKED_NO_CONSENT','PENDING_INTEGRATION')),
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  delivered_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (target, event_type, entity_id)
);

CREATE TABLE idempotency_keys (
  key              TEXT NOT NULL,
  user_id          UUID NOT NULL REFERENCES users(id),
  method           TEXT NOT NULL,
  path             TEXT NOT NULL,
  request_hash     TEXT NOT NULL,
  response_status  INTEGER,
  response_body    JSONB,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- ---------------------------------------------------------------------------
-- Append-only, hash-chained audit log
-- ---------------------------------------------------------------------------
CREATE TABLE audit_logs (
  id             BIGSERIAL PRIMARY KEY,
  actor_user_id  UUID,
  actor_role     TEXT NOT NULL,
  action         TEXT NOT NULL,
  entity_type    TEXT,
  entity_id      TEXT,
  district_id    INTEGER,
  ip             TEXT,
  user_agent     TEXT,
  details        JSONB NOT NULL DEFAULT '{}',
  prev_hash      TEXT,
  hash           TEXT,
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_entity_idx ON audit_logs(entity_type, entity_id);
CREATE INDEX audit_district_idx ON audit_logs(district_id, occurred_at DESC);
CREATE INDEX audit_actor_idx ON audit_logs(actor_user_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION audit_chain_hash() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE last_hash TEXT;
BEGIN
  -- Serialise writers so the hash chain stays linear.
  PERFORM pg_advisory_xact_lock(884422);
  SELECT hash INTO last_hash FROM audit_logs ORDER BY id DESC LIMIT 1;
  NEW.prev_hash := COALESCE(last_hash, 'GENESIS');
  NEW.hash := encode(digest(
      NEW.prev_hash || '|' || COALESCE(NEW.actor_user_id::text,'') || '|' || NEW.actor_role || '|' ||
      NEW.action || '|' || COALESCE(NEW.entity_type,'') || '|' || COALESCE(NEW.entity_id,'') || '|' ||
      NEW.details::text || '|' || NEW.occurred_at::text, 'sha256'), 'hex');
  RETURN NEW;
END; $$;
CREATE TRIGGER audit_hash_before_insert BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_chain_hash();

CREATE OR REPLACE FUNCTION prevent_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_mutation();
CREATE TRIGGER inventory_txn_append_only BEFORE UPDATE OR DELETE ON inventory_transactions FOR EACH ROW EXECUTE FUNCTION prevent_mutation();
CREATE TRIGGER order_history_append_only BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- Keep users.updated_at fresh
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER orders_touch BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER po_touch BEFORE UPDATE ON purchase_orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER consents_touch BEFORE UPDATE ON patient_consents FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Number sequences for human-readable identifiers
CREATE SEQUENCE rx_number_seq START 1001;
CREATE SEQUENCE order_number_seq START 5001;
CREATE SEQUENCE invoice_number_seq START 1;
CREATE SEQUENCE po_number_seq START 101;
