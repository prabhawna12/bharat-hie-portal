-- Bharat HIE — enable Supabase Realtime for the interoperable dashboards.
-- Run ONCE in the Supabase SQL editor (Project → SQL editor → New query → Run).
-- Safe to re-run: each table is added only if it isn't already published.
-- Realtime still respects Row Level Security, so every role receives only the
-- live changes its policies already allow it to see.

do $$
declare
  t text;
  tbls text[] := array[
    'screenings','consultations','prescriptions','pharmacy_orders','lab_orders',
    'referrals','appointments','teleconsults','vitals','documents','patients'
  ];
begin
  foreach t in array tbls loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Verify what is now live:
select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public'
order by tablename;
