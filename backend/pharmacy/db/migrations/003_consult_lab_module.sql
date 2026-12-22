-- 003_consult_lab_module.sql
-- rxnet module: e-Consultation (teleconsultation) + Pathology labs.
-- Reuses the existing prescriptions/prescription_items tables for e-prescriptions
-- (source = 'E_CONSULTATION', external_ref = consultation id).
-- The migration runner already wraps this file in a transaction.

-- ---- Add the 'lab' role (lab technician / pathology staff) ------------------
DO $$
DECLARE cname text;
BEGIN
  -- Match only the role-enum constraint. 'pharmacist' appears in no other users
  -- check constraint (not in staff_password_required / officer_district_required),
  -- so this uniquely identifies it.
  SELECT conname INTO cname
    FROM pg_constraint
   WHERE conrelid = 'users'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) LIKE '%pharmacist%';
  IF cname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', cname);
  END IF;
  ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('citizen','doctor','pharmacist','officer','asha','anm','aam','lab'));
END $$;

-- ---- Consultations (teleconsultation / e-consultation) ----------------------
CREATE SEQUENCE IF NOT EXISTS consult_number_seq START 3001;

CREATE TABLE consultations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consult_number    TEXT NOT NULL UNIQUE,
  patient_id        UUID NOT NULL REFERENCES patients(id),
  doctor_id         UUID REFERENCES doctors(id),            -- assigned when a doctor claims it
  centre_id         UUID REFERENCES aam_centres(id),        -- optional: booked at an Arogya Mandir
  mode              TEXT NOT NULL DEFAULT 'VIDEO' CHECK (mode IN ('VIDEO','PHONE','CHAT')),
  location          TEXT NOT NULL DEFAULT 'HOME' CHECK (location IN ('HOME','CENTRE')),
  doctor_type       TEXT,                                   -- requested specialty
  symptoms          JSONB NOT NULL DEFAULT '{}'::jsonb,     -- choices, duration, notes
  severity          TEXT CHECK (severity IS NULL OR severity IN ('MILD','MODERATE','SEVERE')),
  language          TEXT,
  slot_time         TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'REQUESTED'
                      CHECK (status IN ('REQUESTED','QUEUED','IN_PROGRESS','COMPLETED','CANCELLED')),
  triage            TEXT,                                   -- danger-sign summary from the app
  complaints        TEXT,
  findings          JSONB NOT NULL DEFAULT '{}'::jsonb,     -- vitals: bp, spo2, temp, pulse...
  diagnosis         TEXT,
  advice            TEXT,
  follow_up_date    DATE,
  referral          TEXT,
  prescription_id   UUID REFERENCES prescriptions(id),      -- e-prescription issued at the visit
  cancel_reason     TEXT,
  district_id       INTEGER REFERENCES districts(id),
  created_by        UUID NOT NULL REFERENCES users(id),
  completed_at      TIMESTAMPTZ,
  client_ref        UUID UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX consultations_patient_idx ON consultations(patient_id, created_at DESC);
CREATE INDEX consultations_doctor_idx  ON consultations(doctor_id, status);
CREATE INDEX consultations_queue_idx   ON consultations(status, district_id, created_at)
  WHERE status IN ('REQUESTED','QUEUED');
CREATE TRIGGER consultations_touch BEFORE UPDATE ON consultations
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---- Pathology labs ---------------------------------------------------------
CREATE TABLE labs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  nabl_accredited   BOOLEAN NOT NULL DEFAULT false,
  nabl_certificate  TEXT,
  district_id       INTEGER REFERENCES districts(id),
  address           TEXT,
  pincode           TEXT,
  phone             TEXT,
  home_collection   BOOLEAN NOT NULL DEFAULT false,
  registered_by     UUID REFERENCES users(id),
  is_active         BOOLEAN NOT NULL DEFAULT true,
  is_demo           BOOLEAN NOT NULL DEFAULT false,
  client_ref        UUID UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX labs_district_idx ON labs(district_id) WHERE is_active;

-- Test catalog (reference ranges; numeric low/high when applicable, else ref_text).
CREATE TABLE lab_tests (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  specimen          TEXT,                                   -- Blood, Urine, Serum...
  unit              TEXT,
  ref_low           NUMERIC,
  ref_high          NUMERIC,
  ref_text          TEXT,
  category          TEXT,
  fasting_required  BOOLEAN NOT NULL DEFAULT false,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS lab_order_number_seq START 4001;

CREATE TABLE lab_orders (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number      TEXT NOT NULL UNIQUE,
  patient_id        UUID NOT NULL REFERENCES patients(id),
  lab_id            UUID NOT NULL REFERENCES labs(id),
  consultation_id   UUID REFERENCES consultations(id),
  doctor_id         UUID REFERENCES doctors(id),
  collection_mode   TEXT NOT NULL DEFAULT 'VISIT' CHECK (collection_mode IN ('VISIT','HOME_COLLECTION')),
  slot_time         TIMESTAMPTZ,
  fasting           BOOLEAN NOT NULL DEFAULT false,
  status            TEXT NOT NULL DEFAULT 'BOOKED'
                      CHECK (status IN ('BOOKED','SAMPLE_COLLECTED','RESULT_READY','RELEASED','CANCELLED')),
  has_critical      BOOLEAN NOT NULL DEFAULT false,
  report_file_id    UUID REFERENCES files(id),
  notes             TEXT,
  district_id       INTEGER REFERENCES districts(id),
  created_by        UUID NOT NULL REFERENCES users(id),
  collected_at      TIMESTAMPTZ,
  released_at       TIMESTAMPTZ,
  cancel_reason     TEXT,
  client_ref        UUID UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX lab_orders_patient_idx ON lab_orders(patient_id, created_at DESC);
CREATE INDEX lab_orders_lab_idx     ON lab_orders(lab_id, status);
CREATE TRIGGER lab_orders_touch BEFORE UPDATE ON lab_orders
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- One row per requested test; the result is filled in on entry.
CREATE TABLE lab_order_tests (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_order_id      UUID NOT NULL REFERENCES lab_orders(id) ON DELETE CASCADE,
  lab_test_id       UUID REFERENCES lab_tests(id),
  test_name         TEXT NOT NULL,
  specimen          TEXT,
  unit              TEXT,
  ref_low           NUMERIC,
  ref_high          NUMERIC,
  ref_text          TEXT,
  result_value      TEXT,
  result_numeric    NUMERIC,
  flag              TEXT CHECK (flag IS NULL OR flag IN ('NORMAL','LOW','HIGH','CRITICAL','ABNORMAL')),
  resulted_at       TIMESTAMPTZ,
  resulted_by       UUID REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX lab_order_tests_order_idx ON lab_order_tests(lab_order_id);

-- ---- Seed a small catalog of common tests (idempotent) ----------------------
INSERT INTO lab_tests (code, name, specimen, unit, ref_low, ref_high, ref_text, category, fasting_required) VALUES
  ('CBC-HB',  'Haemoglobin',              'Blood',  'g/dL',   12,    16,    NULL,               'Haematology', false),
  ('CBC-TLC', 'Total Leucocyte Count',    'Blood',  'cells/uL', 4000, 11000, NULL,             'Haematology', false),
  ('CBC-PLT', 'Platelet Count',           'Blood',  'cells/uL', 150000, 450000, NULL,          'Haematology', false),
  ('FBS',     'Fasting Blood Sugar',      'Blood',  'mg/dL',  70,    100,   NULL,               'Biochemistry', true),
  ('PPBS',    'Post Prandial Blood Sugar','Blood',  'mg/dL',  NULL,  140,   NULL,               'Biochemistry', false),
  ('HBA1C',   'HbA1c',                    'Blood',  '%',      NULL,  5.7,   NULL,               'Biochemistry', false),
  ('CREAT',   'Serum Creatinine',         'Serum',  'mg/dL',  0.6,   1.3,   NULL,               'Biochemistry', false),
  ('TSH',     'Thyroid Stimulating Hormone','Serum','uIU/mL', 0.4,   4.0,   NULL,               'Endocrinology', false),
  ('URINE-R', 'Urine Routine',            'Urine',  NULL,     NULL,  NULL,  'Normal / Abnormal','Pathology', false),
  ('MALARIA', 'Malaria Antigen',          'Blood',  NULL,     NULL,  NULL,  'Negative / Positive','Microbiology', false),
  ('WIDAL',   'Widal (Typhoid)',          'Serum',  NULL,     NULL,  NULL,  'Negative / Positive','Microbiology', false),
  ('DENGUE',  'Dengue NS1/IgM',           'Serum',  NULL,     NULL,  NULL,  'Negative / Positive','Microbiology', false)
ON CONFLICT (code) DO NOTHING;
