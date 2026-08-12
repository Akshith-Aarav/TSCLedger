-- ============================================================================
-- TSCLedger — 0003_functions.sql
-- RPC functions called by the app. App code never does multi-step writes
-- client-side; it calls these so that invariants (paid totals, statuses,
-- audit rows, carry-forward) hold atomically inside the database.
-- ============================================================================

-- ── create_cycle ────────────────────────────────────────────────────────────
-- Creates a due cycle and one flat_dues row per ACTIVE flat in the society,
-- optionally carrying forward unpaid balance (incl. verified late fees) from
-- the previous cycle as arrears.
create or replace function public.create_cycle(
  p_society_id uuid,
  p_cycle_name text,
  p_due_date date,
  p_amount_per_flat numeric,
  p_amount_per_sqft numeric default null,
  p_late_fee_type public.late_fee_type default 'none',
  p_late_fee_amount numeric default 0,
  p_notes text default null,
  p_carry_forward boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cycle_id uuid;
  v_prev_cycle_id uuid;
  v_cycle_created uuid;
  v_count int;
begin
  -- only treasurers of this society
  if not public.is_treasurer(p_society_id) then
    raise exception 'not authorized';
  end if;

  if p_amount_per_flat is null or p_amount_per_flat < 0 then
    raise exception 'amount must be >= 0';
  end if;

  insert into public.due_cycles
    (society_id, cycle_name, due_date, amount_per_flat, amount_per_sqft,
     late_fee_type, late_fee_amount, notes, created_by)
  values
    (p_society_id, p_cycle_name, p_due_date, p_amount_per_flat, p_amount_per_sqft,
     p_late_fee_type, p_late_fee_amount, p_notes, auth.uid())
  returning id into v_cycle_id;

  -- find the previous cycle (for carry-forward)
  if p_carry_forward then
    select id into v_prev_cycle_id
    from public.due_cycles
    where society_id = p_society_id and id <> v_cycle_id
    order by created_at desc
    limit 1;
  end if;

  insert into public.flat_dues (due_cycle_id, flat_id, amount_due, arrear_amount)
  select
    v_cycle_id,
    f.id,
    case
      when v_prev_cycle_id is not null and p_carry_forward then
        p_amount_per_flat + coalesce((
          -- amount_due already includes any applied late fee, so outstanding
          -- is simply due - paid
          select greatest(0, fd.amount_due - fd.amount_paid)
          from public.flat_dues fd where fd.due_cycle_id = v_prev_cycle_id and fd.flat_id = f.id
        ), 0)
      else p_amount_per_flat
    end,
    case
      when v_prev_cycle_id is not null and p_carry_forward then
        coalesce((
          select greatest(0, fd.amount_due - fd.amount_paid)
          from public.flat_dues fd where fd.due_cycle_id = v_prev_cycle_id and fd.flat_id = f.id
        ), 0)
      else 0
    end
  from public.flats f
  where f.society_id = p_society_id and f.is_active;

  get diagnostics v_count = row_count;

  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (p_society_id, 'cycle.created', 'due_cycles', v_cycle_id::text,
          jsonb_build_object('cycle_name', p_cycle_name, 'due_date', p_due_date,
                             'amount_per_flat', p_amount_per_flat, 'flats_generated', v_count,
                             'carry_forward', p_carry_forward));

  return v_cycle_id;
end;
$$;

-- ── apply_late_fee ──────────────────────────────────────────────────────────
-- Recalculates the late fee for a cycle per its rule:
--   flat            -> flat amount once a flat is overdue
--   percent_per_day -> % of amount_due per day overdue (capped at amount_due)
--   percent_per_week-> % of amount_due per week overdue (capped at amount_due)
-- Returns the number of flats whose late fee changed.
create or replace function public.apply_late_fee(p_cycle_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
  v_rule public.late_fee_type;
  v_amount numeric;
  v_changed int := 0;
  r record;
begin
  select society_id, late_fee_type, late_fee_amount into v_society, v_rule, v_amount
  from public.due_cycles where id = p_cycle_id;

  if v_society is null then
    raise exception 'cycle not found';
  end if;
  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;
  if v_rule = 'none' or v_amount is null or v_amount = 0 then
    return 0;
  end if;

  for r in
    select fd.id, fd.amount_due, fd.amount_paid, fd.late_fee_applied
    from public.flat_dues fd
    join public.due_cycles dc on dc.id = fd.due_cycle_id
    where fd.due_cycle_id = p_cycle_id
      and fd.status <> 'verified'
      and dc.due_date < current_date
  loop
    declare
      v_days int := greatest(0, (current_date - (select due_date from public.due_cycles where id = p_cycle_id)));
      v_fee numeric;
      v_new_total numeric;
    begin
      if v_rule = 'flat' then
        v_fee := v_amount;
      elsif v_rule = 'percent_per_day' then
        v_fee := least(r.amount_due, round((r.amount_due * v_amount / 100.0) * v_days, 2));
      elsif v_rule = 'percent_per_week' then
        v_fee := least(r.amount_due, round((r.amount_due * v_amount / 100.0) * (v_days / 7.0), 2));
      else
        v_fee := 0;
      end if;

      v_new_total := r.amount_due - r.late_fee_applied + v_fee;
      if v_fee <> r.late_fee_applied then
        update public.flat_dues
        set late_fee_applied = v_fee,
            amount_due = v_new_total,
            status = case
              when r.amount_paid >= v_new_total then 'verified'
              when r.amount_paid > 0 then 'partial'
              else 'unpaid'
            end
        where id = r.id;
        v_changed := v_changed + 1;
      end if;
    end;
  end loop;

  if v_changed > 0 then
    insert into public.audit_log (society_id, action, entity_type, entity_id, details)
    values (v_society, 'late_fee.applied', 'due_cycles', p_cycle_id::text,
            jsonb_build_object('rule', v_rule, 'flats_updated', v_changed));
  end if;

  return v_changed;
end;
$$;

-- ── verify_payment ──────────────────────────────────────────────────────────
-- Treasurer approves or rejects a payment proof. On approval the flat_due's
-- amount_paid and status are updated atomically; a late fee is auto-applied
-- for the same cycle when the cycle has an overdue late-fee rule.
create or replace function public.verify_payment(
  p_payment_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_society uuid;
  v_cycle_id uuid;
  v_flat_due public.flat_dues%rowtype;
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null then
    raise exception 'payment not found';
  end if;

  select fd.society_id, fd.due_cycle_id into v_society, v_cycle_id
  from public.flat_dues fd where fd.id = v_payment.flat_due_id;

  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;

  if v_payment.status <> 'pending_verification' then
    raise exception 'payment already resolved';
  end if;

  if p_approve then
    update public.payments
    set status = 'verified', verified_by = auth.uid(), verified_at = now(),
        rejection_reason = null, notes = coalesce(notes, '')
    where id = p_payment_id;

    select * into v_flat_due from public.flat_dues where id = v_payment.flat_due_id;
    update public.flat_dues
    set amount_paid = amount_paid + v_payment.amount,
        status = case
          when amount_paid + v_payment.amount >= amount_due then 'verified'
          when amount_paid + v_payment.amount > 0 then 'partial'
          else 'unpaid'
        end
    where id = v_payment.flat_due_id;

    -- auto late fee for same cycle if rule applies and flat still owes
    perform public.apply_late_fee_for_flat(v_cycle_id, v_payment.flat_due_id);

    insert into public.audit_log (society_id, action, entity_type, entity_id, details)
    values (v_society, 'payment.verified', 'payments', p_payment_id::text,
            jsonb_build_object('amount', v_payment.amount, 'flat_due_id', v_payment.flat_due_id));
  else
    update public.payments
    set status = 'rejected', verified_by = auth.uid(), verified_at = now(),
        rejection_reason = p_reason
    where id = p_payment_id;

    insert into public.audit_log (society_id, action, entity_type, entity_id, details)
    values (v_society, 'payment.rejected', 'payments', p_payment_id::text,
            jsonb_build_object('amount', v_payment.amount, 'reason', p_reason));
  end if;
end;
$$;

-- ── apply_late_fee_for_flat (helper for verify_payment) ─────────────────────
create or replace function public.apply_late_fee_for_flat(p_cycle_id uuid, p_flat_due_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rule public.late_fee_type;
  v_amount numeric;
  v_due_date date;
  v_flat_due public.flat_dues%rowtype;
  v_days int;
  v_fee numeric;
  v_new_total numeric;
begin
  select late_fee_type, late_fee_amount, due_date into v_rule, v_amount, v_due_date
  from public.due_cycles where id = p_cycle_id;

  if v_rule = 'none' or v_amount is null or v_amount = 0 then
    return;
  end if;

  select * into v_flat_due from public.flat_dues where id = p_flat_due_id;
  if v_flat_due.id is null or v_flat_due.status = 'verified' then
    return;
  end if;
  if v_due_date >= current_date then
    return;
  end if;

  v_days := (current_date - v_due_date);
  if v_rule = 'flat' then
    v_fee := v_amount;
  elsif v_rule = 'percent_per_day' then
    v_fee := least(v_flat_due.amount_due, round((v_flat_due.amount_due * v_amount / 100.0) * v_days, 2));
  elsif v_rule = 'percent_per_week' then
    v_fee := least(v_flat_due.amount_due, round((v_flat_due.amount_due * v_amount / 100.0) * (v_days / 7.0), 2));
  else
    v_fee := 0;
  end if;

  v_new_total := v_flat_due.amount_due - v_flat_due.late_fee_applied + v_fee;
  if v_fee <> v_flat_due.late_fee_applied then
    update public.flat_dues
    set late_fee_applied = v_fee,
        amount_due = v_new_total,
        status = case
          when v_flat_due.amount_paid >= v_new_total then 'verified'
          when v_flat_due.amount_paid > 0 then 'partial'
          else 'unpaid'
        end
    where id = p_flat_due_id;
  end if;
end;
$$;

-- ── close_cycle ─────────────────────────────────────────────────────────────
create or replace function public.close_cycle(p_cycle_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
begin
  select society_id into v_society from public.due_cycles where id = p_cycle_id;
  if v_society is null then
    raise exception 'cycle not found';
  end if;
  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;

  update public.due_cycles set status = 'closed' where id = p_cycle_id;
  insert into public.audit_log (society_id, action, entity_type, entity_id)
  values (v_society, 'cycle.closed', 'due_cycles', p_cycle_id::text);
end;
$$;

-- ── create_expense ──────────────────────────────────────────────────────────
create or replace function public.create_expense(
  p_society_id uuid,
  p_category public.expense_category,
  p_amount numeric,
  p_date date,
  p_description text,
  p_receipt_file_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expense_id uuid;
begin
  if not public.is_treasurer(p_society_id) then
    raise exception 'not authorized';
  end if;
  insert into public.expenses
    (society_id, category, amount, expense_date, description, receipt_file_url, added_by)
  values
    (p_society_id, p_category, p_amount, p_date, p_description, p_receipt_file_url, auth.uid())
  returning id into v_expense_id;

  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (p_society_id, 'expense.created', 'expenses', v_expense_id::text,
          jsonb_build_object('category', p_category, 'amount', p_amount, 'description', p_description));
  return v_expense_id;
end;
$$;

-- ── delete_expense ──────────────────────────────────────────────────────────
create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
begin
  select society_id into v_society from public.expenses where id = p_expense_id;
  if v_society is null then
    raise exception 'expense not found';
  end if;
  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;
  delete from public.expenses where id = p_expense_id;
  insert into public.audit_log (society_id, action, entity_type, entity_id)
  values (v_society, 'expense.deleted', 'expenses', p_expense_id::text);
end;
$$;

-- ── create_notice ───────────────────────────────────────────────────────────
create or replace function public.create_notice(
  p_society_id uuid,
  p_title text,
  p_body text,
  p_pinned boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notice_id uuid;
begin
  if not public.is_committee(p_society_id) then
    raise exception 'not authorized';
  end if;
  insert into public.notices (society_id, title, body, pinned, created_by)
  values (p_society_id, p_title, p_body, p_pinned, auth.uid())
  returning id into v_notice_id;

  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (p_society_id, 'notice.created', 'notices', v_notice_id::text,
          jsonb_build_object('title', p_title));
  return v_notice_id;
end;
$$;

-- ── delete_notice ───────────────────────────────────────────────────────────
create or replace function public.delete_notice(p_notice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
begin
  select society_id into v_society from public.notices where id = p_notice_id;
  if v_society is null then
    raise exception 'notice not found';
  end if;
  if not public.is_committee(v_society) then
    raise exception 'not authorized';
  end if;
  delete from public.notices where id = p_notice_id;
  insert into public.audit_log (society_id, action, entity_type, entity_id)
  values (v_society, 'notice.deleted', 'notices', p_notice_id::text);
end;
$$;

-- ── manage residents / flats / roles ────────────────────────────────────────
create or replace function public.upsert_flat(
  p_society_id uuid,
  p_flat_number text,
  p_block text default null,
  p_area_sqft numeric default null,
  p_ownership public.flat_ownership default 'owner'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_flat_id uuid;
begin
  if not public.is_treasurer(p_society_id) then
    raise exception 'not authorized';
  end if;
  insert into public.flats (society_id, flat_number, block, area_sqft, ownership)
  values (p_society_id, p_flat_number, nullif(p_block, ''), p_area_sqft, p_ownership)
  on conflict (society_id, coalesce(block, ''), flat_number)
  do update set block = excluded.block, area_sqft = excluded.area_sqft,
                ownership = excluded.ownership
  returning id into v_flat_id;
  return v_flat_id;
end;
$$;

create or replace function public.upsert_resident(
  p_society_id uuid,
  p_flat_id uuid,
  p_name text,
  p_phone text default null,
  p_email text default null,
  p_role public.user_role default 'resident',
  p_primary boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resident_id uuid;
begin
  if not public.is_treasurer(p_society_id) then
    raise exception 'not authorized';
  end if;
  insert into public.residents (society_id, flat_id, name, phone, email, role, is_primary_contact)
  values (p_society_id, p_flat_id, p_name, nullif(p_phone, ''), nullif(p_email, ''), p_role, p_primary)
  on conflict do nothing
  returning id into v_resident_id;
  return v_resident_id;
end;
$$;

create or replace function public.set_resident_role(
  p_resident_id uuid,
  p_role public.user_role
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
begin
  select society_id into v_society from public.residents where id = p_resident_id;
  if v_society is null then
    raise exception 'resident not found';
  end if;
  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;
  update public.residents set role = p_role where id = p_resident_id;
  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (v_society, 'resident.role_changed', 'residents', p_resident_id::text,
          jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.set_flat_active(p_flat_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_society uuid;
begin
  select society_id into v_society from public.flats where id = p_flat_id;
  if v_society is null then
    raise exception 'flat not found';
  end if;
  if not public.is_treasurer(v_society) then
    raise exception 'not authorized';
  end if;
  update public.flats set is_active = p_active where id = p_flat_id;
  insert into public.audit_log (society_id, action, entity_type, entity_id, details)
  values (v_society, 'flat.active_changed', 'flats', p_flat_id::text, jsonb_build_object('active', p_active));
end;
$$;

-- ── demo seed helper (used by scripts/seed.sql) ─────────────────────────────
create or replace function public.demo_seed()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- no-op in production; the app seeds demo data in mock mode instead.
  -- See supabase/seed.sql if you want a sample dataset in a real project.
end;
$$;
