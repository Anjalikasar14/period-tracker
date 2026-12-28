-- HerSpace initial PostgreSQL schema for Supabase
-- Run this script once in your Supabase project's SQL Editor (or via Supabase CLI).
-- Security model:
--   1. Every user-owned table has Row-Level Security (RLS) ENABLED.
--   2. Every policy strictly enforces `auth.uid() = user_id`.
--   3. Deleting a user from `auth.users` cascades and deletes all personal rows.
--   4. All Ask AI context permissions default to FALSE (opt-in only).

create extension if not exists "pgcrypto";

-- Helper trigger function to maintain updated_at timestamps.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. User profile & preferences (height/weight are never used in cycle calculations)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 80),
  display_name text check (display_name is null or char_length(display_name) <= 40),
  height_unit text check (height_unit is null or height_unit in ('cm', 'ft-in')),
  height_cm numeric(5, 1) check (height_cm is null or (height_cm >= 50 and height_cm <= 300)),
  height_feet smallint check (height_feet is null or (height_feet >= 2 and height_feet <= 9)),
  height_inches numeric(4, 1) check (height_inches is null or (height_inches >= 0 and height_inches < 12)),
  weight_unit text check (weight_unit is null or weight_unit in ('kg', 'lb')),
  weight_value numeric(5, 1) check (weight_value is null or (weight_value >= 1 and weight_value <= 500)),
  usual_period_duration_days smallint check (
    usual_period_duration_days is null
    or (usual_period_duration_days >= 1 and usual_period_duration_days <= 60)
  ),
  usual_cycle_length_days smallint check (
    usual_cycle_length_days is null
    or (usual_cycle_length_days >= 1 and usual_cycle_length_days <= 365)
  ),
  regularity text check (
    regularity is null
    or regularity in ('regular', 'somewhat_irregular', 'often_irregular', 'unsure')
  ),
  onboarding_completed boolean not null default false,
  profile_prompt_dismissed boolean not null default false,
  show_ovulation_estimates boolean not null default true,
  tour_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Period records (one row per period; unique per user + start_date prevents duplicates on retry)
create table if not exists public.period_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  legacy_overall_flow text check (
    legacy_overall_flow is null
    or legacy_overall_flow in ('spotting', 'light', 'medium', 'heavy')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_period_records_user_start unique (user_id, start_date)
);

create index if not exists idx_period_records_user_start
  on public.period_records (user_id, start_date desc);

drop trigger if exists trg_period_records_updated_at on public.period_records;
create trigger trg_period_records_updated_at
  before update on public.period_records
  for each row execute function public.set_updated_at();

-- 3. Daily check-ins (explicit flow distinguishes 'none' from SQL NULL "not logged")
create table if not exists public.daily_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  flow text check (flow is null or flow in ('none', 'spotting', 'light', 'medium', 'heavy')),
  mood text check (mood is null or mood in ('calm', 'happy', 'tired', 'sensitive', 'focused')),
  symptoms text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, log_date)
);

create index if not exists idx_daily_logs_user_date
  on public.daily_logs (user_id, log_date desc);

drop trigger if exists trg_daily_logs_updated_at on public.daily_logs;
create trigger trg_daily_logs_updated_at
  before update on public.daily_logs
  for each row execute function public.set_updated_at();

-- 4. Ask AI granular context permissions (ALL default FALSE — explicit opt-in only)
create table if not exists public.ai_permissions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  allow_period_history boolean not null default false,
  allow_daily_logs boolean not null default false,
  allow_profile boolean not null default false,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_ai_permissions_updated_at on public.ai_permissions;
create trigger trg_ai_permissions_updated_at
  before update on public.ai_permissions
  for each row execute function public.set_updated_at();

-- Auto-initialize empty profile + opt-out AI permissions for new auth users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80), ''),
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 40), '')
  )
  on conflict (user_id) do nothing;

  insert into public.ai_permissions (user_id, allow_period_history, allow_daily_logs, allow_profile)
  values (new.id, false, false, false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Row-Level Security (RLS) — strict per-user isolation enforced by PostgreSQL
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.period_records enable row level security;
alter table public.daily_logs enable row level security;
alter table public.ai_permissions enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = user_id);

-- period_records
drop policy if exists "period_records_select_own" on public.period_records;
create policy "period_records_select_own" on public.period_records
  for select using (auth.uid() = user_id);

drop policy if exists "period_records_insert_own" on public.period_records;
create policy "period_records_insert_own" on public.period_records
  for insert with check (auth.uid() = user_id);

drop policy if exists "period_records_update_own" on public.period_records;
create policy "period_records_update_own" on public.period_records
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "period_records_delete_own" on public.period_records;
create policy "period_records_delete_own" on public.period_records
  for delete using (auth.uid() = user_id);

-- daily_logs
drop policy if exists "daily_logs_select_own" on public.daily_logs;
create policy "daily_logs_select_own" on public.daily_logs
  for select using (auth.uid() = user_id);

drop policy if exists "daily_logs_insert_own" on public.daily_logs;
create policy "daily_logs_insert_own" on public.daily_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "daily_logs_update_own" on public.daily_logs;
create policy "daily_logs_update_own" on public.daily_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_logs_delete_own" on public.daily_logs;
create policy "daily_logs_delete_own" on public.daily_logs
  for delete using (auth.uid() = user_id);

-- ai_permissions
drop policy if exists "ai_permissions_select_own" on public.ai_permissions;
create policy "ai_permissions_select_own" on public.ai_permissions
  for select using (auth.uid() = user_id);

drop policy if exists "ai_permissions_insert_own" on public.ai_permissions;
create policy "ai_permissions_insert_own" on public.ai_permissions
  for insert with check (auth.uid() = user_id);

drop policy if exists "ai_permissions_update_own" on public.ai_permissions;
create policy "ai_permissions_update_own" on public.ai_permissions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "ai_permissions_delete_own" on public.ai_permissions;
create policy "ai_permissions_delete_own" on public.ai_permissions
  for delete using (auth.uid() = user_id);
