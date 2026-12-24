-- Bharat HIE — teleconsults (MFine video consultations) table + RLS.
-- We DO NOT store MFine access/refresh tokens here (they are short-lived
-- session credentials). We store only the case reference + chat room URL;
-- fresh tokens are fetched via the `mfine` proxy (op:"login") at join time.
create table if not exists public.teleconsults (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  case_id text,
  chat_room_url text,
  mfine_user_id text,
  specialization text,
  doctor_name text,
  status text not null default 'created',   -- created / scheduled / completed / cancelled
  scheduled_at timestamptz,
  prescription_url text,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.teleconsults enable row level security;

create index if not exists teleconsults_patient_idx on public.teleconsults(patient_id);
create index if not exists teleconsults_case_idx on public.teleconsults(case_id);

do $$ begin
  create policy "tele_all" on public.teleconsults for all
    using ( public.owns_patient(patient_id) or public.is_staff() )
    with check ( public.owns_patient(patient_id) or public.is_staff() );
exception when duplicate_object then null; end $$;

grant all on public.teleconsults to authenticated, service_role;
