-- Bharat HIE : Care-loop module (Arogya Mandir family plans, ASHA/ANM, PHC/AAM centres)
-- Migration 002. Applied by scripts/migrate.js inside a single transaction.
-- Backend equivalent of the portal's carenet.js (localStorage key "bh-care-v1").

-- ---------------------------------------------------------------------------
-- New actor roles: ASHA / ANM (community health workers) and AAM centre staff.
-- The role list constraint on users is dropped (by whatever name it has) and
-- re-created with the extra roles. 'pharmacist' only appears in that one
-- constraint, so matching on it finds the right constraint reliably.
-- ---------------------------------------------------------------------------
DO $$
DECLARE c text;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'users'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%pharmacist%'
  LOOP EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', c); END LOOP;
END $$;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('citizen','doctor','pharmacist','officer','asha','anm','aam'));

-- ---------------------------------------------------------------------------
-- A family / household. Owned by a citizen (their own family plan) and/or
-- assigned to an ASHA/ANM (the household register). Either side may be null.
-- ---------------------------------------------------------------------------
CREATE TABLE care_families (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  head_name     TEXT NOT NULL CHECK (length(head_name) BETWEEN 1 AND 120),
  mobile        TEXT NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  village       TEXT,
  district_id   INTEGER REFERENCES districts(id),
  state         TEXT,
  owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL,   -- the citizen who owns this plan
  asha_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,   -- ASHA/ANM assigned to the household
  -- Household survey: drinking water, toilet, cooking fuel, ration card, PM-JAY card, house type
  survey        JSONB NOT NULL DEFAULT '{}',
  risk_flags    TEXT[] NOT NULL DEFAULT '{}',
  is_demo       BOOLEAN NOT NULL DEFAULT false,
  client_ref    UUID UNIQUE,                                    -- offline idempotency
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX care_families_mobile_idx   ON care_families(mobile);
CREATE INDEX care_families_district_idx ON care_families(district_id);
CREATE INDEX care_families_asha_idx     ON care_families(asha_user_id);
CREATE INDEX care_families_owner_idx    ON care_families(owner_user_id);

-- A member of a family.
CREATE TABLE care_members (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     UUID NOT NULL REFERENCES care_families(id) ON DELETE CASCADE,
  patient_id    UUID REFERENCES patients(id),                  -- optional link to a registered patient
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  sex           TEXT CHECK (sex IN ('M','F','O','U')),
  date_of_birth DATE,
  relation      TEXT,                                          -- head, spouse, child, parent ...
  -- Conditions from the family survey: pregnant (+LMP), delivered, BP, diabetes,
  -- TB, tobacco, bed-ridden, vaccines-given-so-far, etc. Flexible per member.
  conditions    JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX care_members_family_idx ON care_members(family_id);

-- A dated care task for a member (ANC check-ups, Td doses, IFA, UIP vaccines,
-- NCD screening, elderly checks ...). The portal computes these from the member's
-- conditions and pushes them here so an ASHA can see them across households.
CREATE TABLE care_plan_items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id     UUID NOT NULL REFERENCES care_members(id) ON DELETE CASCADE,
  family_id     UUID NOT NULL REFERENCES care_families(id) ON DELETE CASCADE,
  code          TEXT NOT NULL,                                 -- ANC_1, TD_1, UIP_BCG, IFA_WEEKLY, NCD_SCREEN ...
  title         TEXT NOT NULL,
  category      TEXT,                                          -- pregnancy, child, ncd, elderly, general
  due_date      DATE,
  status        TEXT NOT NULL DEFAULT 'due'
                CHECK (status IN ('overdue','due','ongoing','later','done')),
  done_at       TIMESTAMPTZ,
  done_by       UUID REFERENCES users(id),
  done_note     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, code)
);
CREATE INDEX care_plan_member_idx ON care_plan_items(member_id, status);
CREATE INDEX care_plan_family_idx ON care_plan_items(family_id);
CREATE INDEX care_plan_due_idx    ON care_plan_items(due_date) WHERE status <> 'done';

-- Arogya Mandir / PHC / SHC / CHC centre.
CREATE TABLE aam_centres (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  centre_type   TEXT NOT NULL DEFAULT 'AAM' CHECK (centre_type IN ('AAM','PHC','SHC','CHC')),
  district_id   INTEGER REFERENCES districts(id),
  village       TEXT,
  address       TEXT,
  phone         TEXT,
  registered_by UUID REFERENCES users(id),
  schedule      JSONB NOT NULL DEFAULT '{}',                   -- weekly schedule
  is_demo       BOOLEAN NOT NULL DEFAULT false,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  client_ref    UUID UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX aam_centres_district_idx ON aam_centres(district_id);

-- OPD token in a centre's daily queue. Urgent ASHA referrals are served first.
CREATE TABLE aam_opd_tokens (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  centre_id     UUID NOT NULL REFERENCES aam_centres(id) ON DELETE CASCADE,
  token_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  token_no      INTEGER NOT NULL,
  family_id     UUID REFERENCES care_families(id),
  member_id     UUID REFERENCES care_members(id),
  patient_name  TEXT,
  mobile        TEXT,
  reason        TEXT,
  is_urgent     BOOLEAN NOT NULL DEFAULT false,
  status        TEXT NOT NULL DEFAULT 'WAITING'
                CHECK (status IN ('WAITING','CALLED','DONE','CANCELLED')),
  referral_id   UUID,                                          -- FK added after care_referrals exists
  created_by    UUID REFERENCES users(id),
  client_ref    UUID UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (centre_id, token_date, token_no)
);
CREATE INDEX aam_tokens_queue_idx ON aam_opd_tokens(centre_id, token_date, status);

-- ASHA / ANM home-visit record with danger-sign check and referral advice.
CREATE TABLE asha_visits (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asha_user_id    UUID NOT NULL REFERENCES users(id),
  family_id       UUID REFERENCES care_families(id),
  member_id       UUID REFERENCES care_members(id),
  visit_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  purpose         TEXT,                                        -- pregnancy, newborn, vaccine, ncd, tb, follow-up
  danger_signs    TEXT[] NOT NULL DEFAULT '{}',
  findings        JSONB NOT NULL DEFAULT '{}',                 -- bp, weight, temp, notes ...
  referral_advice TEXT NOT NULL DEFAULT 'NONE'
                  CHECK (referral_advice IN ('URGENT','NORMAL','NONE')),
  notes           TEXT,
  client_ref      UUID UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX asha_visits_asha_idx   ON asha_visits(asha_user_id, visit_date DESC);
CREATE INDEX asha_visits_family_idx ON asha_visits(family_id);

-- Referral from an ASHA/citizen into a centre's queue; the centre closes it with an outcome.
CREATE TABLE care_referrals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_number    TEXT NOT NULL UNIQUE,
  family_id     UUID REFERENCES care_families(id),
  member_id     UUID REFERENCES care_members(id),
  centre_id     UUID REFERENCES aam_centres(id),
  from_user_id  UUID REFERENCES users(id),
  from_role     TEXT,
  visit_id      UUID REFERENCES asha_visits(id),
  reason        TEXT,
  urgency       TEXT NOT NULL DEFAULT 'NORMAL' CHECK (urgency IN ('URGENT','NORMAL')),
  status        TEXT NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING','ACCEPTED','CLOSED','CANCELLED')),
  outcome       TEXT,
  closed_by     UUID REFERENCES users(id),
  closed_at     TIMESTAMPTZ,
  client_ref    UUID UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX care_referrals_centre_idx ON care_referrals(centre_id, status);
CREATE INDEX care_referrals_from_idx   ON care_referrals(from_user_id, created_at DESC);

-- A citizen's request for an ASHA home visit.
CREATE TABLE care_visit_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     UUID NOT NULL REFERENCES care_families(id) ON DELETE CASCADE,
  asha_user_id  UUID REFERENCES users(id),
  requested_by  UUID REFERENCES users(id),
  reason        TEXT,
  status        TEXT NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN','SCHEDULED','DONE','CANCELLED')),
  client_ref    UUID UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX care_visit_requests_asha_idx   ON care_visit_requests(asha_user_id, status);
CREATE INDEX care_visit_requests_family_idx ON care_visit_requests(family_id);

-- OPD token may point at the referral that created it.
ALTER TABLE aam_opd_tokens
  ADD CONSTRAINT aam_tokens_referral_fk FOREIGN KEY (referral_id) REFERENCES care_referrals(id);

-- updated_at triggers (touch_updated_at() is defined in migration 001).
CREATE TRIGGER care_families_touch       BEFORE UPDATE ON care_families       FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER care_members_touch        BEFORE UPDATE ON care_members        FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER care_plan_items_touch     BEFORE UPDATE ON care_plan_items     FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER aam_centres_touch         BEFORE UPDATE ON aam_centres         FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER aam_opd_tokens_touch      BEFORE UPDATE ON aam_opd_tokens      FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER care_referrals_touch      BEFORE UPDATE ON care_referrals      FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER care_visit_requests_touch BEFORE UPDATE ON care_visit_requests FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Human-readable referral numbers: REF-7001, REF-7002, ...
CREATE SEQUENCE care_ref_number_seq START 7001;
