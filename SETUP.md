# TSCLedger — Setup Guide

## Two ways to run

### 1. Demo mode (zero setup — try it now)

TSCLedger runs without any credentials. When `NEXT_PUBLIC_SUPABASE_URL` is not set,
the app uses a built-in demo backend with a seeded society ("Green Meadows Society, Pune")
so every screen works out of the box:

```bash
npm install
npm run dev        # http://localhost:3000
```

Demo logins (any 6-digit OTP, e.g. `123456`):

| Phone | Role | What you can do |
| --- | --- | --- |
| `9822012345` | Treasurer | Dashboard, verify proofs, cycles, expenses, export |
| `9822012350` | Committee | Read-only view of everything |
| `9822012348` | Resident | See dues, upload payment proof, notices |
| any other number | — | Onboarding flow (create a fresh society) |

Demo data persists in the browser's localStorage. Use **"Reset demo"** by clearing
site data, or just log in as another user.

### 2. Real Supabase backend

1. Create a project at [supabase.com](https://supabase.com) (free tier is fine).
2. Open **SQL Editor** and run the migrations **in order**:
   - `supabase/migrations/0001_schema.sql` — tables, enums, indexes, buckets
   - `supabase/migrations/0002_rls.sql` — RLS policies, audit trigger, helpers
   - `supabase/migrations/0003_functions.sql` — RPCs (create_cycle, verify_payment, …)
   - (optional) `supabase/seed.sql` — demo society + accounts
3. Copy `.env.example` to `.env.local` and fill in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from Settings → API>
   ```
4. Run `npm run dev` — the app now uses real Postgres, Auth and Storage.

> If you prefer the Supabase CLI: `supabase db push` applies the same migrations.

## Phone OTP & email magic link

- **Residents** log in with phone OTP. The phone number must match the one the
  treasurer recorded on their resident profile (`residents.phone`).
- **Treasurers/committee** can use email magic link. The email must match
  `residents.email`.
- After the user's first login, the auth system links the session to their
  `residents` row via `user_id` — a treasurer can see which residents have
  logged in yet on the **Flats & residents** screen.

## RLS / multi-tenancy model (important)

Every table is scoped by `society_id` and protected by Row Level Security:

- **Residents** can only read their own flat's dues/payments, and only via their
  linked `residents` row. A resident from Society A literally cannot query
  Society B's data — the policy filters on `membership()`.
- **Committee** (treasurer + committee members) can read everything within their
  society; only **treasurers** can write (verify payments, edit amounts, create cycles).
- **Super admins** (platform owner) are managed in `super_admins` and can see all
  societies; nothing else in the app is resident-facing for them.
- All mutations happen through `security definer` RPCs which check
  `is_treasurer(...)`/`is_committee(...)` **inside the database** — the client
  never performs multi-step writes, and every mutation is written to
  `audit_log` automatically.

## Storage buckets

- `payment-proofs` — payment screenshots, private. Uploads go to
  `{user_id}/{timestamp}-{filename}` and are only readable by the uploader and
  their society's committee.
- `society-docs` — receipts / AGM documents, committee read/write.

## Export

Every report (full ledger, cycle summary, defaulters, expenses, AGM print/PDF)
is available on the **Export** screen as CSV — no data is ever locked in.
Treasurer handovers: export the full ledger before handing over, and the new
treasurer just logs in with their own phone.

## Project structure

```
src/
  app/                 Next.js App Router pages
    login/             phone OTP / email magic link login
    onboarding/        society creation + CSV flat import
    app/               authenticated screens (dashboard, pay, verify, cycles,
                       defaulters, people, expenses, notices, ledger, export)
  components/          shell (bottom nav), UI primitives
  lib/
    mock.ts            demo-mode backend (same semantics as the RPCs)
    supabaseApi.ts     real Supabase data layer
    supabase/          Supabase browser/server clients
    types.ts           domain types + formatting helpers
supabase/
  migrations/          0001 schema → 0002 RLS → 0003 functions
  seed.sql             optional demo data for a real project
```

## Phase 2 (explicitly out of MVP scope)

- WhatsApp Business API automated reminders (Interakt/Gupshup) — MVP sends
  pre-filled WhatsApp deep links the treasurer taps manually.
- Area-based / tiered maintenance formulas — schema field `amount_per_sqft`
  exists but the UI uses flat rate.
- In-app payment collection (deliberately avoided — would require
  RBI Payment Aggregator licensing; TSCLedger is a ledger, not a payment processor).
- Expense approval workflows, voting, multi-society management companies.
