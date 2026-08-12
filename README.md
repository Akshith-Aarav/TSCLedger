# TSCLedger

**Maintenance due tracking & collection system for housing societies / RWAs.**

Replaces the WhatsApp-group + Excel-sheet status quo with a mobile-first app:
residents upload their UPI payment proof, the treasurer verifies with one tap,
and everyone sees a single source of truth for who has paid, who owes what,
and the full history.

> ⚠️ TSCLedger is a **ledger, not a payment processor**. Residents pay their
> society directly via their own UPI app; the platform only records what
> residents self-report and what treasurers verify. No payment-gateway or
> RBI PA/PG licensing applies.

## Tech stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS — mobile-first, large tap targets
- **Backend/DB:** Supabase (Postgres + Auth + Storage)
- **Auth:** Phone OTP for residents, email magic link for treasurers
- **No payment gateway** in MVP

## Quick start (demo mode — no credentials needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and log in with any of these (OTP: any 6 digits, e.g. `123456`):

| Phone | Role |
| --- | --- |
| `9822012345` | Treasurer (verify proofs, cycles, expenses, export) |
| `9822012350` | Committee (read-only) |
| `9822012348` | Resident (view dues, upload proof) |

Full setup for a real Supabase project: see [SETUP.md](SETUP.md).

## Features (MVP)

- **Society onboarding** — create society, bulk-add flats via CSV, add residents
- **Due cycles** — flat-rate amount, due date, late-fee rule, carry-forward of arrears
- **Resident "I've paid" flow** — amount + method + proof upload → pending verification
- **Treasurer verification queue** — one-tap approve/reject with rejection notes
- **Dashboard** — collection %, defaulter count, income vs expenses
- **Defaulter list** — searchable, with one-tap WhatsApp reminder link
- **Ledger & audit log** — every payment and change timestamped, filterable
- **Notices feed** — pinned society announcements
- **Export** — full ledger / cycle summary / defaulters / expenses as CSV,
  AGM report as print-to-PDF
- **RLS multi-tenancy** — societies fully isolated at the database level

## Screenshots / live demo

The app runs in demo mode by default with a seeded society so every screen is
explorable immediately.

## Database & RLS

Schema, RLS policies and RPCs live in [`supabase/migrations`](supabase/migrations):

1. `0001_schema.sql` — societies, flats, residents, due_cycles, flat_dues, payments, expenses, notices, audit_log, super_admins + storage buckets
2. `0002_rls.sql` — row-level security, audit trigger, membership helpers
3. `0003_functions.sql` — `create_cycle`, `verify_payment`, `apply_late_fee`, `close_cycle`, `create_expense`, etc.

All mutations go through `security definer` RPCs that re-check roles **inside the
database** and write every change to `audit_log` — the artifact that resolves
"I paid, you didn't record it" disputes.

## Out of scope for MVP (Phase 2)

- WhatsApp Business API automated reminders (MVP: manually-triggered WhatsApp deep links)
- Area-based/tiered maintenance formulas (schema field exists, UI is flat-rate)
- In-app payment collection (deliberately avoided — regulatory)
- Expense approvals / voting / management-company multi-society features

## License

MIT — use it, fork it, run it for your own society.
