-- ============================================================================
-- Japan Trip 2026-2027 · Dual-Traveler Realtime Editable Schema
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

create table if not exists public.trip_records (
  id text primary key,
  kind text not null check (kind in (
    'leg',
    'meal',
    'restaurant',
    'conflict',
    'checklist',
    'expense',
    'stay',
    'flight',
    'transport',
    'shopping',
    'meta'
  )),
  day_num integer,
  sort_order integer not null default 0,
  payload jsonb not null default '{}'::jsonb,
  deleted_at timestamptz,
  updated_by text not null default '东东',
  updated_at timestamptz not null default now()
);

create index if not exists idx_trip_records_kind on public.trip_records (kind);
create index if not exists idx_trip_records_day on public.trip_records (day_num);

-- Strict Row-Level Security:
-- Anonymous visitors have ZERO read/write access.
-- Only sessions authenticated via the shared passcode account can read/write.
alter table public.trip_records enable row level security;

drop policy if exists "Authenticated travelers full access" on public.trip_records;
create policy "Authenticated travelers full access"
  on public.trip_records
  for all
  to authenticated
  using (true)
  with check (true);

-- Enable Supabase Realtime Postgres Changes safely
do $$
begin
  alter publication supabase_realtime add table public.trip_records;
exception
  when duplicate_object then null;
end $$;

-- Explicit Postgres privileges required alongside RLS
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.trip_records to authenticated, service_role;
alter table public.trip_records replica identity full;
