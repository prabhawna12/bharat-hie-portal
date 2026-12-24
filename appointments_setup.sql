-- Bharat HIE — appointments table + RLS
-- Patients can book/view/cancel their own; all staff (is_staff = any non-patient role) can manage.
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  facility_name text,
  doctor_name text,
  kind text not null default 'opd',          -- opd / follow_up / teleconsult
  reason text,
  scheduled_at timestamptz not null,
  status text not null default 'booked',      -- booked / confirmed / completed / cancelled
  booked_by uuid,
  created_at timestamptz not null default now()
);

alter table public.appointments enable row level security;

create index if not exists appointments_patient_idx on public.appointments(patient_id);
create index if not exists appointments_sched_idx on public.appointments(scheduled_at);

do $$ begin
  create policy "appt_all" on public.appointments for all
    using ( public.owns_patient(patient_id) or public.is_staff() )
    with check ( public.owns_patient(patient_id) or public.is_staff() );
exception when duplicate_object then null; end $$;

grant all on public.appointments to authenticated, service_role;
