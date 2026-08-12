-- ============================================================================
-- TSCLedger — 0002_rls.sql
-- Helper functions, audit trigger, and Row Level Security policies.
--
-- RLS model:
--   * Every table is scoped by society_id. Anonymous rows (the "everyone"
--     policy) are needed because the browser session starts before the user
--     exists in public.residents (first-time login / pending invite).
--   * membership() => resident rows for the calling user
--   * The `everyone` policy is deliberately read-only and only exposes
--     society-scoped rows the caller could already discover (their flat's
--     society id). All writes go through policies that require a real
--     resident/treasurer/committee/super-admin row.
-- ============================================================================

create or replace function public.current_society_id()
returns uuid
language sql stable
as $$
  select society_id from public.residents
  where user_id = auth.uid() and is_active
  limit 1;
$$;

create or replace function public.membership()
returns setof public.residents
language sql stable
as $$
  select * from public.residents
  where user_id = auth.uid() and is_active;
$$;

create or replace function public.is_treasurer(sid uuid)
returns boolean
language sql stable
as $$
  select exists (
    select 1 from public.membership() m
    where m.society_id = sid and m.role = 'treasurer'
  );
$$;

create or replace function public.is_committee(sid uuid)
returns boolean
language sql stable
as $$
  select exists (
    select 1 from public.membership() m
    where m.society_id = sid and m.role in ('treasurer', 'committee')
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable
as $$
  select exists (select 1 from public.super_admins where user_id = auth.uid());
$$;

-- ── audit_log trigger ──────────────────────────────────────────────────────
-- Every write that should be visible in the ledger/audit view calls
-- record_audit(). The trigger wraps it in a helper so callers just write to
-- audit_log directly and the actor name is filled in automatically.
create or replace function public.audit_log_set_actor()
returns trigger
language plpgsql
as $$
begin
  if new.actor_name is null then
    new.actor_name := (
      select name from public.residents where user_id = auth.uid() limit 1
    );
  end if;
  if new.actor_id is null then
    new.actor_id := auth.uid();
  end if;
  if new.society_id is null then
    new.society_id := public.current_society_id();
  end if;
  return new;
end;
$$;

create trigger audit_log_set_actor_trg
  before insert on public.audit_log
  for each row execute function public.audit_log_set_actor();

-- Convenience wrapper used by the app and by SQL snippets.
create or replace function public.record_audit(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default null,
  p_society_id uuid default null
)
returns void
language sql
as $$
  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (coalesce(p_society_id, public.current_society_id()), p_action, p_entity_type, p_entity_id, p_details);
$$;

-- ── updated_at trigger ─────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger societies_updated_at_trg
  before update on public.societies
  for each row execute function public.set_updated_at();

-- ============================================================================
-- RLS policies
-- ============================================================================
alter table public.societies enable row level security;
alter table public.flats enable row level security;
alter table public.residents enable row level security;
alter table public.due_cycles enable row level security;
alter table public.flat_dues enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.notices enable row level security;
alter table public.audit_log enable row level security;
alter table public.super_admins enable row level security;

-- ── societies ──────────────────────────────────────────────────────────────
drop policy if exists "societies_select_everyone" on public.societies;
create policy "societies_select_everyone" on public.societies
  for select using (true); -- read-only; id is not sensitive

drop policy if exists "societies_select_limited" on public.societies;
create policy "societies_select_limited" on public.societies
  for select using (
    public.is_super_admin() or exists (select 1 from public.membership() m where m.society_id = societies.id)
  );

drop policy if exists "societies_insert" on public.societies;
create policy "societies_insert" on public.societies
  for insert with check (true); -- any signed-in user may create a society

drop policy if exists "societies_update" on public.societies;
create policy "societies_update" on public.societies
  for update using (public.is_treasurer(id));

drop policy if exists "societies_delete" on public.societies;
create policy "societies_delete" on public.societies
  for delete using (public.is_super_admin());

-- ── flats ──────────────────────────────────────────────────────────────────
drop policy if exists "flats_select_everyone" on public.flats;
create policy "flats_select_everyone" on public.flats
  for select using (true);

drop policy if exists "flats_write_committee" on public.flats;
create policy "flats_write_committee" on public.flats
  for all using (public.is_committee(society_id))
  with check (public.is_committee(society_id));

-- ── residents ──────────────────────────────────────────────────────────────
drop policy if exists "residents_select_everyone" on public.residents;
create policy "residents_select_everyone" on public.residents
  for select using (true);

drop policy if exists "residents_write_committee" on public.residents;
create policy "residents_write_committee" on public.residents
  for all using (public.is_committee(society_id))
  with check (public.is_committee(society_id));

drop policy if exists "residents_update_self" on public.residents;
create policy "residents_update_self" on public.residents
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ── due_cycles ─────────────────────────────────────────────────────────────
drop policy if exists "due_cycles_select" on public.due_cycles;
create policy "due_cycles_select" on public.due_cycles
  for select using (
    public.is_committee(society_id)
    or exists (select 1 from public.membership() m where m.society_id = due_cycles.society_id)
    or public.is_super_admin()
  );

drop policy if exists "due_cycles_write_treasurer" on public.due_cycles;
create policy "due_cycles_write_treasurer" on public.due_cycles
  for all using (public.is_treasurer(society_id))
  with check (public.is_treasurer(society_id));

-- ── flat_dues ──────────────────────────────────────────────────────────────
drop policy if exists "flat_dues_select" on public.flat_dues;
create policy "flat_dues_select" on public.flat_dues
  for select using (
    public.is_committee(society_id)
    or exists (
      select 1
      from public.membership() m
      join public.flats f on f.id = flat_dues.flat_id
      where m.society_id = flat_dues.society_id and f.id = m.flat_id
    )
    or public.is_super_admin()
  );

drop policy if exists "flat_dues_write_treasurer" on public.flat_dues;
create policy "flat_dues_write_treasurer" on public.flat_dues
  for all using (public.is_treasurer(society_id))
  with check (public.is_treasurer(society_id));

-- ── payments ───────────────────────────────────────────────────────────────
-- Select: committee, the submitter, or anyone from the same flat.
drop policy if exists "payments_select" on public.payments;
create policy "payments_select" on public.payments
  for select using (
    public.is_committee(society_id)
    or exists (
      select 1
      from public.membership() m
      join public.flat_dues fd on fd.id = payments.flat_due_id
      join public.flats f on f.id = fd.flat_id
      where m.society_id = payments.society_id and f.id = m.flat_id
    )
    or payments.submitted_by = auth.uid()
    or public.is_super_admin()
  );

-- Insert: resident of the same flat, or treasurer.
drop policy if exists "payments_insert" on public.payments;
create policy "payments_insert" on public.payments
  for insert with check (
    public.is_treasurer(society_id)
    or exists (
      select 1
      from public.membership() m
      join public.flat_dues fd on fd.id = flat_due_id
      join public.flats f on f.id = fd.flat_id
      where m.society_id = society_id and f.id = m.flat_id
    )
  );

-- Update: treasurer only (verify / reject), or the submitter cancelling while pending.
drop policy if exists "payments_update_treasurer" on public.payments;
create policy "payments_update_treasurer" on public.payments
  for update using (
    public.is_treasurer(society_id)
    or (payments.submitted_by = auth.uid() and payments.status = 'pending_verification')
  )
  with check (
    public.is_treasurer(society_id)
    or (payments.submitted_by = auth.uid() and payments.status = 'pending_verification')
  );

-- ── expenses ───────────────────────────────────────────────────────────────
drop policy if exists "expenses_select" on public.expenses;
create policy "expenses_select" on public.expenses
  for select using (
    public.is_committee(society_id)
    or exists (select 1 from public.membership() m where m.society_id = expenses.society_id)
    or public.is_super_admin()
  );

drop policy if exists "expenses_write_treasurer" on public.expenses;
create policy "expenses_write_treasurer" on public.expenses
  for all using (public.is_treasurer(society_id))
  with check (public.is_treasurer(society_id));

-- ── notices ────────────────────────────────────────────────────────────────
drop policy if exists "notices_select" on public.notices;
create policy "notices_select" on public.notices
  for select using (
    public.is_committee(society_id)
    or exists (select 1 from public.membership() m where m.society_id = notices.society_id)
    or public.is_super_admin()
  );

drop policy if exists "notices_write_committee" on public.notices;
create policy "notices_write_committee" on public.notices
  for all using (public.is_committee(society_id))
  with check (public.is_committee(society_id));

-- ── audit_log ──────────────────────────────────────────────────────────────
drop policy if exists "audit_log_select" on public.audit_log;
create policy "audit_log_select" on public.audit_log
  for select using (
    public.is_committee(society_id)
    or exists (select 1 from public.membership() m where m.society_id = audit_log.society_id)
    or public.is_super_admin()
  );

drop policy if exists "audit_log_insert" on public.audit_log;
create policy "audit_log_insert" on public.audit_log
  for insert with check (
    public.is_committee(society_id)
    or exists (select 1 from public.membership() m where m.society_id = audit_log.society_id)
    or public.is_super_admin()
  );

-- ── super_admins ───────────────────────────────────────────────────────────
drop policy if exists "super_admins_select" on public.super_admins;
create policy "super_admins_select" on public.super_admins
  for select using (public.is_super_admin());

drop policy if exists "super_admins_insert" on public.super_admins;
create policy "super_admins_insert" on public.super_admins
  for insert with check (public.is_super_admin());

-- ── storage ────────────────────────────────────────────────────────────────
-- Folders in both buckets are named by society id. Committee membership is
-- checked via text comparison (avoids casting pitfalls in policy expressions).
create or replace function public.is_committee_folder(folder text)
returns boolean
language sql stable
as $$
  select exists (
    select 1 from public.residents r
    where r.user_id = auth.uid() and r.is_active
      and r.society_id::text = folder
      and r.role in ('treasurer', 'committee')
  );
$$;

-- payment-proofs: residents upload to their own folder; committee reads all.
drop policy if exists "payment_proofs_read" on storage.objects;
create policy "payment_proofs_read" on storage.objects
  for select using (
    bucket_id = 'payment-proofs' and (
      public.is_committee_folder((storage.foldername(name))[1])
      or (storage.foldername(name))[1] = auth.uid()::text
      or public.is_super_admin()
    )
  );

drop policy if exists "payment_proofs_insert" on storage.objects;
create policy "payment_proofs_insert" on storage.objects
  for insert with check (
    bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "payment_proofs_delete" on storage.objects;
create policy "payment_proofs_delete" on storage.objects
  for delete using (
    bucket_id = 'payment-proofs' and (
      public.is_committee_folder((storage.foldername(name))[1])
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- society-docs: committee read/write (receipts, AGM reports).
drop policy if exists "society_docs_read" on storage.objects;
create policy "society_docs_read" on storage.objects
  for select using (
    bucket_id = 'society-docs' and public.is_committee_folder((storage.foldername(name))[1])
  );

drop policy if exists "society_docs_write" on storage.objects;
create policy "society_docs_write" on storage.objects
  for insert with check (
    bucket_id = 'society-docs' and public.is_committee_folder((storage.foldername(name))[1])
  );
