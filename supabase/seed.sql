-- ============================================================================
-- TSCLedger — seed.sql (OPTIONAL, for real Supabase projects)
-- Run this manually in the Supabase SQL editor to create a demo society with
-- sample data and login accounts (email OTP), so you can explore the app.
-- Uses deterministic UUIDs so it is safe to re-run.
-- ============================================================================

-- Demo society
insert into public.societies (id, name, address, city, registration_number)
values
  ('10000000-0000-0000-0000-000000000001', 'Green Meadows Society', 'Plot 12, Sector 21', 'Pune', 'RWA-PN-2021-0045')
on conflict (id) do nothing;

-- Flats
insert into public.flats (id, society_id, flat_number, block, area_sqft, ownership) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '101', 'A', 950, 'owner'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '102', 'A', 950, 'tenant'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '201', 'A', 1100, 'owner'),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '202', 'A', 1100, 'owner'),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '301', 'B', 1250, 'owner'),
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', '302', 'B', 1250, 'tenant'),
  ('20000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000001', '401', 'B', 1400, 'owner'),
  ('20000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000001', '402', 'B', 1400, 'owner')
on conflict (id) do nothing;

-- Residents (auth.users rows are created via Supabase dashboard/API with
-- these exact user ids, then emails are matched on login).
insert into public.residents (id, society_id, flat_id, name, phone, email, role, is_primary_contact, user_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Rajesh Sharma', '9822012345', 'treasurer@example.com',  'treasurer', true,  'a0000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Sunita Sharma', '9822012346', 'sunita@example.com',      'resident',  false, 'a0000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Arun Verma',   '9822012347', 'arun@example.com',        'resident',  true,  'a0000000-0000-0000-0000-000000000003'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'Meena Iyer',   '9822012348', 'meena@example.com',       'resident',  true,  'a0000000-0000-0000-0000-000000000004'),
  ('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 'Vikram Rao',   '9822012349', 'vikram@example.com',      'resident',  true,  'a0000000-0000-0000-0000-000000000005'),
  ('30000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000007', 'Kavita Nair',  '9822012350', 'kavita@example.com',      'committee', true,  'a0000000-0000-0000-0000-000000000006')
on conflict (id) do nothing;

-- Due cycle (past month) + flat dues
insert into public.due_cycles (id, society_id, cycle_name, due_date, amount_per_flat, late_fee_type, late_fee_amount, status, notes) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'July 2026', '2026-07-05', 2500, 'percent_per_week', 2, 'closed', 'First cycle on TSCLedger')
on conflict (id) do nothing;

insert into public.flat_dues (id, due_cycle_id, flat_id, amount_due, amount_paid, status) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 2500, 2500, 'verified'),
  ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 2500, 2500, 'verified'),
  ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 2500, 2500, 'verified'),
  ('50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', 2500, 1500, 'partial'),
  ('50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 2500, 0,    'unpaid'),
  ('50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000006', 2500, 2500, 'verified'),
  ('50000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000007', 2500, 2500, 'verified'),
  ('50000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000008', 2500, 0,    'unpaid')
on conflict (id) do nothing;

insert into public.payments (flat_due_id, amount, payment_date, payment_method, reference, status, verified_by, verified_at, submitted_by) values
  ('50000000-0000-0000-0000-000000000001', 2500, '2026-07-03', 'upi', 'UPI-8841', 'verified', 'a0000000-0000-0000-0000-000000000001', now(), 'a0000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-000000000002', 2500, '2026-07-04', 'upi', 'UPI-1190', 'verified', 'a0000000-0000-0000-0000-000000000001', now(), 'a0000000-0000-0000-0000-000000000003'),
  ('50000000-0000-0000-0000-000000000004', 1500, '2026-07-20', 'cash', null,           'verified', 'a0000000-0000-0000-0000-000000000001', now(), 'a0000000-0000-0000-0000-000000000001')
on conflict do nothing;

-- Notices
insert into public.notices (society_id, title, body, pinned, created_by) values
  ('10000000-0000-0000-0000-000000000001', 'Water tank cleaning on Sunday', 'Water supply will be interrupted from 10 AM to 1 PM on Sunday for the scheduled tank cleaning.', true, 'a0000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', 'Annual General Meeting — August 30', 'AGM at 11 AM in the community hall. Agenda: maintenance budget for 2026-27 and security contract renewal.', false, 'a0000000-0000-0000-0000-000000000001')
on conflict do nothing;

-- Expenses
insert into public.expenses (society_id, category, amount, expense_date, description, added_by) values
  ('10000000-0000-0000-0000-000000000001', 'security',    18000, '2026-07-01', 'Security guards — July salary', 'a0000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', 'housekeeping', 9000, '2026-07-01', 'Housekeeping staff — July salary', 'a0000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', 'electricity',  5400, '2026-07-15', 'Common area electricity bill', 'a0000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', 'repairs',      3500, '2026-07-22', 'CCTV camera repair — Block A lobby', 'a0000000-0000-0000-0000-000000000001')
on conflict do nothing;
