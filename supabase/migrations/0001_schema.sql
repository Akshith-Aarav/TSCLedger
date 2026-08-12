-- ============================================================================
-- TSCLedger — 0001_schema.sql
-- Core tables + enums + indexes. Run these migrations in order in the Supabase
-- SQL editor (or `supabase db push`). See SETUP.md.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ── Enums ───────────────────────────────────────────────────────────────────
create type public.user_role as enum ('resident', 'treasurer', 'committee');
create type public.flat_due_status as enum ('unpaid', 'partial', 'paid', 'verified');
create type public.payment_status as enum ('pending_verification', 'verified', 'rejected');
create type public.payment_method as enum ('upi', 'cash', 'cheque', 'bank_transfer');
create type public.cycle_status as enum ('open', 'closed');
create type public.expense_category as enum ('security', 'housekeeping', 'electricity', 'repairs', 'other');
create type public.late_fee_type as enum ('none', 'flat', 'percent_per_day', 'percent_per_week');
create type public.flat_ownership as enum ('owner', 'tenant');

-- ── societies ───────────────────────────────────────────────────────────────
create table public.societies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  city text,
  registration_number text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── flats ───────────────────────────────────────────────────────────────────
create table public.flats (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  flat_number text not null,
  block text,
  area_sqft numeric(10, 2),
  ownership public.flat_ownership not null default 'owner',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- one flat_number per block per society (NULL block treated as '')
create unique index flats_society_block_number_key
  on public.flats (society_id, coalesce(block, ''), flat_number);

create index flats_society_idx on public.flats (society_id);

-- ── residents ───────────────────────────────────────────────────────────────
create table public.residents (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  flat_id uuid references public.flats (id) on delete set null,
  name text not null,
  phone text,
  email text,
  role public.user_role not null default 'resident',
  is_primary_contact boolean not null default false,
  user_id uuid unique references auth.users (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index residents_society_idx on public.residents (society_id);
create index residents_flat_idx on public.residents (flat_id);
create index residents_phone_idx on public.residents (phone);

-- ── due_cycles ──────────────────────────────────────────────────────────────
create table public.due_cycles (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  cycle_name text not null,
  due_date date not null,
  amount_per_flat numeric(12, 2) not null default 0,
  -- phase 2: area-based maintenance (₹/sqft). Stored now so the schema doesn't
  -- need a migration later; MVP uses amount_per_flat only.
  amount_per_sqft numeric(12, 4),
  late_fee_type public.late_fee_type not null default 'none',
  late_fee_amount numeric(12, 2) not null default 0,
  status public.cycle_status not null default 'open',
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index due_cycles_society_idx on public.due_cycles (society_id);

-- ── flat_dues (one row per flat per cycle) ──────────────────────────────────
create table public.flat_dues (
  id uuid primary key default gen_random_uuid(),
  due_cycle_id uuid not null references public.due_cycles (id) on delete cascade,
  flat_id uuid not null references public.flats (id) on delete cascade,
  amount_due numeric(12, 2) not null default 0,     -- base + arrears + late fee
  amount_paid numeric(12, 2) not null default 0,    -- sum of VERIFIED payments
  arrear_amount numeric(12, 2) not null default 0,  -- carried forward from previous cycle
  late_fee_applied numeric(12, 2) not null default 0,
  status public.flat_due_status not null default 'unpaid',
  unique (due_cycle_id, flat_id)
);

create index flat_dues_cycle_idx on public.flat_dues (due_cycle_id);
create index flat_dues_flat_idx on public.flat_dues (flat_id);
create index flat_dues_status_idx on public.flat_dues (status);

-- ── payments ────────────────────────────────────────────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  flat_due_id uuid not null references public.flat_dues (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_method public.payment_method not null default 'upi',
  reference text,
  proof_file_url text,
  submitted_by uuid references auth.users (id) on delete set null,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  status public.payment_status not null default 'pending_verification',
  rejection_reason text,
  notes text,
  created_at timestamptz not null default now()
);

create index payments_flat_due_idx on public.payments (flat_due_id);
create index payments_status_idx on public.payments (status);
create index payments_created_idx on public.payments (created_at desc);

-- ── expenses ────────────────────────────────────────────────────────────────
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  category public.expense_category not null default 'other',
  amount numeric(12, 2) not null check (amount >= 0),
  expense_date date not null default current_date,
  description text not null,
  receipt_file_url text,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index expenses_society_idx on public.expenses (society_id);

-- ── notices ─────────────────────────────────────────────────────────────────
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  title text not null,
  body text not null default '',
  pinned boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index notices_society_idx on public.notices (society_id);

-- ── audit_log — the trust artifact. Every verification, amount edit and
--    cycle change is written here (via record_audit(), see 0002). ───────────
create table public.audit_log (
  id bigint generated always as identity primary key,
  society_id uuid not null references public.societies (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  actor_name text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_society_idx on public.audit_log (society_id, created_at desc);

-- ── super_admins (platform owner; not resident-facing) ─────────────────────
create table public.super_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  email text unique not null,
  created_at timestamptz not null default now()
);

-- ── storage buckets (payment proofs + society documents) ───────────────────
insert into storage.buckets (id, name, public)
values
  ('payment-proofs', 'payment-proofs', false),
  ('society-docs', 'society-docs', false)
on conflict (id) do nothing;
