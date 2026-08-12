// ─────────────────────────────────────────────────────────────────────────────
// DEMO MODE backend.
// When NEXT_PUBLIC_SUPABASE_URL / ANON_KEY are not set, the app runs against
// this in-browser mock so every screen is fully explorable without a Supabase
// project. Data persists to localStorage (mirrored to .data/db.json during
// `npm run seed:demo` for offline server-side rendering checks).
// The mock implements the exact same operations as the Supabase RPC layer —
// swap in real credentials and nothing else changes.
// ─────────────────────────────────────────────────────────────────────────────
import type {
  AuditEntry, DueCycle, Expense, Flat, FlatDue, Notice, Payment, Resident, Society,
} from "./types";

const DB_KEY = "tscledger_db_v1";
const SESSION_KEY = "tscledger_session_v1";
const OTP_KEY = "tscledger_otps_v1";

interface MockDb {
  societies: Society[];
  flats: Flat[];
  residents: Resident[];
  cycles: DueCycle[];
  flatDues: FlatDue[];
  payments: Payment[];
  expenses: Expense[];
  notices: Notice[];
  audit: AuditEntry[];
}

export interface MockUser {
  id: string;
  phone: string | null;
  email: string | null;
  name: string;
  role: "resident" | "treasurer" | "committee";
  society_id: string | null;
  flat_id: string | null;
  isSuperAdmin: boolean;
}

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const dayStr = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.toISOString().slice(0, 10);
};

function seed(): MockDb {
  const societies: Society[] = [
    {
      id: "soc-demo",
      name: "Green Meadows Society",
      address: "Plot 12, Sector 21, Hinjewadi",
      city: "Pune",
      registration_number: "RWA-PN-2021-0045",
      created_at: daysAgo(400),
    },
  ];

  const flatDefs: [string, string, number][] = [
    ["101", "A", 950], ["102", "A", 950], ["201", "A", 1100], ["202", "A", 1100],
    ["301", "B", 1250], ["302", "B", 1250], ["401", "B", 1400], ["402", "B", 1400],
  ];
  const flats: Flat[] = flatDefs.map(([flat_number, block, area_sqft], i) => ({
    id: `flat-${i + 1}`,
    society_id: "soc-demo",
    flat_number,
    block,
    area_sqft,
    ownership: i % 3 === 2 ? "tenant" : "owner",
    is_active: true,
    created_at: daysAgo(380),
  }));
  const flatById = (n: string) => flats.find((f) => f.flat_number === n)!;

  const residents: Resident[] = [
    { id: "res-1", society_id: "soc-demo", flat_id: flatById("101").id, name: "Rajesh Sharma", phone: "9822012345", email: "treasurer@greenmeadows.in", role: "treasurer", is_primary_contact: true, user_id: "user-treasurer", is_active: true, created_at: daysAgo(380) },
    { id: "res-2", society_id: "soc-demo", flat_id: flatById("101").id, name: "Sunita Sharma", phone: "9822012346", email: null, role: "resident", is_primary_contact: false, user_id: null, is_active: true, created_at: daysAgo(380) },
    { id: "res-3", society_id: "soc-demo", flat_id: flatById("102").id, name: "Arun Verma", phone: "9822012347", email: null, role: "resident", is_primary_contact: true, user_id: null, is_active: true, created_at: daysAgo(380) },
    { id: "res-4", society_id: "soc-demo", flat_id: flatById("201").id, name: "Meena Iyer", phone: "9822012348", email: null, role: "resident", is_primary_contact: true, user_id: "user-meena", is_active: true, created_at: daysAgo(380) },
    { id: "res-5", society_id: "soc-demo", flat_id: flatById("301").id, name: "Vikram Rao", phone: "9822012349", email: null, role: "resident", is_primary_contact: true, user_id: null, is_active: true, created_at: daysAgo(380) },
    { id: "res-6", society_id: "soc-demo", flat_id: flatById("401").id, name: "Kavita Nair", phone: "9822012350", email: null, role: "committee", is_primary_contact: true, user_id: "user-kavita", is_active: true, created_at: daysAgo(380) },
    { id: "res-7", society_id: "soc-demo", flat_id: flatById("402").id, name: "Ramesh Gupta", phone: "9822012351", email: null, role: "resident", is_primary_contact: true, user_id: null, is_active: true, created_at: daysAgo(380) },
    { id: "res-8", society_id: "soc-demo", flat_id: flatById("202").id, name: "Anita Desai", phone: "9822012352", email: null, role: "resident", is_primary_contact: true, user_id: null, is_active: true, created_at: daysAgo(380) },
  ];

  const cycles: DueCycle[] = [
    {
      id: "cyc-1", society_id: "soc-demo", cycle_name: "July 2026", due_date: "2026-07-05",
      amount_per_flat: 2500, amount_per_sqft: null, late_fee_type: "percent_per_week",
      late_fee_amount: 2, status: "closed", notes: "First cycle on TSCLedger", created_at: daysAgo(45),
    },
    {
      id: "cyc-2", society_id: "soc-demo", cycle_name: "August 2026", due_date: "2026-08-05",
      amount_per_flat: 2500, amount_per_sqft: null, late_fee_type: "percent_per_week",
      late_fee_amount: 2, status: "open", notes: null, created_at: daysAgo(12),
    },
  ];

  const fd = (
    id: string, cycleId: string, flatNo: string, amount: number, paid: number,
    status: FlatDue["status"], lateFee = 0, arrear = 0
  ): FlatDue => ({
    id, due_cycle_id: cycleId, flat_id: flatById(flatNo).id, amount_due: amount,
    amount_paid: paid, arrear_amount: arrear, late_fee_applied: lateFee, status,
  });

  // July cycle (closed): everyone paid except 301 — that becomes the August arrear.
  const flatDues: FlatDue[] = [
    fd("jul-1", "cyc-1", "101", 2500, 2500, "verified"),
    fd("jul-2", "cyc-1", "102", 2500, 2500, "verified"),
    fd("jul-3", "cyc-1", "201", 2500, 2500, "verified"),
    fd("jul-4", "cyc-1", "202", 2500, 2500, "verified"),
    fd("jul-5", "cyc-1", "301", 2500, 0, "unpaid"),
    fd("jul-6", "cyc-1", "302", 2500, 2500, "verified"),
    fd("jul-7", "cyc-1", "401", 2500, 2500, "verified"),
    fd("jul-8", "cyc-1", "402", 2500, 2500, "verified"),
    // August cycle (open): 101 verified, 201 partial, 102 & 402 unpaid with
    // late fee applied (due 5 Aug, today 12 Aug → 1 week), 401 pending proof,
    // 301 carries July's ₹2,500 as arrears.
    fd("fd-1", "cyc-2", "101", 2500, 2500, "verified"),
    fd("fd-2", "cyc-2", "102", 2550, 0, "unpaid", 50),
    fd("fd-3", "cyc-2", "201", 2500, 1500, "partial"),
    fd("fd-4", "cyc-2", "202", 2500, 2500, "verified"),
    fd("fd-5", "cyc-2", "301", 5000, 0, "unpaid", 0, 2500),
    fd("fd-6", "cyc-2", "302", 2500, 2500, "verified"),
    fd("fd-7", "cyc-2", "401", 2500, 0, "unpaid"),
    fd("fd-8", "cyc-2", "402", 2550, 0, "unpaid", 50),
  ];

  const payments: Payment[] = [
    { id: "pay-1", flat_due_id: "fd-1", amount: 2500, payment_date: "2026-08-02", payment_method: "upi", reference: "UPI-8841", proof_file_url: null, submitted_by: "user-treasurer", verified_by: "user-treasurer", verified_at: daysAgo(9), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(10) },
    { id: "pay-2", flat_due_id: "fd-3", amount: 1500, payment_date: "2026-08-08", payment_method: "upi", reference: "UPI-1190", proof_file_url: null, submitted_by: "user-meena", verified_by: "user-treasurer", verified_at: daysAgo(3), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(4) },
    { id: "pay-3", flat_due_id: "fd-4", amount: 2500, payment_date: "2026-08-06", payment_method: "bank_transfer", reference: "NEFT-55231", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(5), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(6) },
    { id: "pay-4", flat_due_id: "fd-6", amount: 2500, payment_date: "2026-08-04", payment_method: "upi", reference: "UPI-0092", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(7), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(8) },
    { id: "pay-5", flat_due_id: "fd-7", amount: 2500, payment_date: "2026-08-10", payment_method: "upi", reference: "UPI-7712", proof_file_url: null, submitted_by: "user-kavita", verified_by: null, verified_at: null, status: "pending_verification", rejection_reason: null, notes: "Paid via GPay", created_at: daysAgo(2) },
    { id: "pay-6", flat_due_id: "fd-5", amount: 2500, payment_date: "2026-08-11", payment_method: "cash", reference: null, proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(1), status: "rejected", rejection_reason: "Proof screenshot not visible — please upload a clear screenshot of the UPI transaction.", notes: null, created_at: daysAgo(1) },
    { id: "pay-7", flat_due_id: "fd-8", amount: 2500, payment_date: "2026-08-09", payment_method: "cheque", reference: "CHQ-004512", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(2), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(2) },
    // July payments (closed cycle history)
    { id: "pay-j1", flat_due_id: "jul-1", amount: 2500, payment_date: "2026-07-02", payment_method: "upi", reference: "UPI-2210", proof_file_url: null, submitted_by: "user-treasurer", verified_by: "user-treasurer", verified_at: daysAgo(41), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(41) },
    { id: "pay-j2", flat_due_id: "jul-2", amount: 2500, payment_date: "2026-07-03", payment_method: "upi", reference: "UPI-5512", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(40), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(40) },
    { id: "pay-j3", flat_due_id: "jul-3", amount: 2500, payment_date: "2026-07-05", payment_method: "bank_transfer", reference: "NEFT-11022", proof_file_url: null, submitted_by: "user-meena", verified_by: "user-treasurer", verified_at: daysAgo(38), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(38) },
    { id: "pay-j4", flat_due_id: "jul-4", amount: 2500, payment_date: "2026-07-06", payment_method: "upi", reference: "UPI-9901", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(37), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(37) },
    { id: "pay-j5", flat_due_id: "jul-6", amount: 2500, payment_date: "2026-07-08", payment_method: "cash", reference: null, proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(35), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(35) },
    { id: "pay-j6", flat_due_id: "jul-7", amount: 2500, payment_date: "2026-07-09", payment_method: "upi", reference: "UPI-3318", proof_file_url: null, submitted_by: "user-kavita", verified_by: "user-treasurer", verified_at: daysAgo(34), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(34) },
    { id: "pay-j7", flat_due_id: "jul-8", amount: 2500, payment_date: "2026-07-10", payment_method: "upi", reference: "UPI-7744", proof_file_url: null, submitted_by: null, verified_by: "user-treasurer", verified_at: daysAgo(33), status: "verified", rejection_reason: null, notes: null, created_at: daysAgo(33) },
  ];

  const expenses: Expense[] = [
    { id: "exp-1", society_id: "soc-demo", category: "security", amount: 18000, expense_date: "2026-08-01", description: "Security guards — August salary", receipt_file_url: null, added_by: "user-treasurer", created_at: daysAgo(11) },
    { id: "exp-2", society_id: "soc-demo", category: "housekeeping", amount: 9000, expense_date: "2026-08-01", description: "Housekeeping staff — August salary", receipt_file_url: null, added_by: "user-treasurer", created_at: daysAgo(11) },
    { id: "exp-3", society_id: "soc-demo", category: "electricity", amount: 5600, expense_date: "2026-08-10", description: "Common area electricity bill (July)", receipt_file_url: null, added_by: "user-treasurer", created_at: daysAgo(2) },
    { id: "exp-4", society_id: "soc-demo", category: "repairs", amount: 3500, expense_date: "2026-08-07", description: "CCTV camera repair — Block A lobby", receipt_file_url: null, added_by: "user-treasurer", created_at: daysAgo(5) },
  ];

  const notices: Notice[] = [
    { id: "not-1", society_id: "soc-demo", title: "Water tank cleaning this Sunday", body: "Water supply will be interrupted from 10 AM to 1 PM on Sunday for the scheduled tank cleaning. Please store water in advance.", pinned: true, created_by: "user-treasurer", created_at: daysAgo(3) },
    { id: "not-2", society_id: "soc-demo", title: "Annual General Meeting — 30 August", body: "AGM at 11 AM in the community hall. Agenda: maintenance budget for 2026-27, security contract renewal, and CCTV upgrade proposal.", pinned: false, created_by: "user-treasurer", created_at: daysAgo(6) },
  ];

  const audit: AuditEntry[] = [
    { id: 1, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "cycle.created", entity_type: "due_cycles", entity_id: "cyc-2", details: { cycle_name: "August 2026", amount_per_flat: 2500, flats_generated: 8 }, created_at: daysAgo(12) },
    { id: 2, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.verified", entity_type: "payments", entity_id: "pay-1", details: { amount: 2500, flat_due_id: "fd-1" }, created_at: daysAgo(9) },
    { id: 3, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "late_fee.applied", entity_type: "due_cycles", entity_id: "cyc-2", details: { rule: "percent_per_week", flats_updated: 2 }, created_at: daysAgo(7) },
    { id: 4, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.verified", entity_type: "payments", entity_id: "pay-4", details: { amount: 2500, flat_due_id: "fd-6" }, created_at: daysAgo(7) },
    { id: 5, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.verified", entity_type: "payments", entity_id: "pay-3", details: { amount: 2500, flat_due_id: "fd-4" }, created_at: daysAgo(5) },
    { id: 6, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "expense.created", entity_type: "expenses", entity_id: "exp-4", details: { category: "repairs", amount: 3500 }, created_at: daysAgo(5) },
    { id: 7, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "notice.created", entity_type: "notices", entity_id: "not-1", details: { title: "Water tank cleaning this Sunday" }, created_at: daysAgo(3) },
    { id: 8, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.verified", entity_type: "payments", entity_id: "pay-2", details: { amount: 1500, flat_due_id: "fd-3" }, created_at: daysAgo(3) },
    { id: 9, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.verified", entity_type: "payments", entity_id: "pay-7", details: { amount: 2500, flat_due_id: "fd-8" }, created_at: daysAgo(2) },
    { id: 10, society_id: "soc-demo", actor_id: "user-treasurer", actor_name: "Rajesh Sharma", action: "payment.rejected", entity_type: "payments", entity_id: "pay-6", details: { amount: 2500, reason: "Proof screenshot not visible" }, created_at: daysAgo(1) },
  ];

  return { societies, flats, residents, cycles, flatDues, payments, expenses, notices, audit };
}

// ── persistence ──────────────────────────────────────────────────────────────
function load(): MockDb {
  if (typeof window === "undefined") return seed();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as MockDb;
  } catch { /* ignore */ }
  const db = seed();
  save(db);
  return db;
}

function save(db: MockDb) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch { /* storage full — keep in memory */ }
}

let db: MockDb = load();

// ── session ──────────────────────────────────────────────────────────────────
export function getSession(): MockUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as MockUser; } catch { return null; }
}

function setSession(user: MockUser | null) {
  if (typeof window === "undefined") return;
  if (user) window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  else window.localStorage.removeItem(SESSION_KEY);
}

const otpStore: Record<string, { user_id: string | null; phone?: string | null; email?: string | null }> = {};
export function sendOtp(identifier: string, kind: "phone" | "email"): { code: string; user: MockUser | null } {
  const clean = identifier.replace(/[^0-9]/g, "");
  const res = db.residents.find((r) =>
    kind === "phone" ? r.phone === clean : r.email?.toLowerCase() === identifier.trim().toLowerCase()
  );
  let user: MockUser | null = null;
  if (res && res.user_id) {
    user = userFromResident(res);
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpStore[clean || identifier] = { user_id: res?.user_id ?? null, phone: clean || null, email: identifier };
  return { code, user };
}

function userFromResident(res: Resident): MockUser {
  return {
    id: res.user_id ?? `anon-${res.id}`,
    phone: res.phone,
    email: res.email,
    name: res.name,
    role: res.role,
    society_id: res.society_id,
    flat_id: res.flat_id,
    isSuperAdmin: false,
  };
}

export function verifyOtp(identifier: string, code: string, kind: "phone" | "email"): MockUser {
  const clean = identifier.replace(/[^0-9]/g, "");
  const entry = otpStore[clean || identifier];
  // Demo convenience: 123456 works for any demo account
  const isDemo = db.residents.some((r) =>
    (kind === "phone" ? r.phone === clean : r.email?.toLowerCase() === identifier.trim().toLowerCase())
  );
  if (code !== "123456" && (!entry || !isDemo)) throw new Error("Invalid OTP");
  const res = db.residents.find((r) =>
    kind === "phone" ? r.phone === clean : r.email?.toLowerCase() === identifier.trim().toLowerCase()
  );
  let user: MockUser;
  if (res) {
    if (!res.user_id) {
      res.user_id = `user-${res.id}`;
      save(db);
    }
    user = userFromResident(res);
  } else {
    user = { id: uid(), phone: kind === "phone" ? clean : null, email: kind === "email" ? identifier : null, name: "New Resident", role: "resident", society_id: null, flat_id: null, isSuperAdmin: false };
  }
  setSession(user);
  return user;
}

export function signOut() {
  setSession(null);
}

// ── helpers ──────────────────────────────────────────────────────────────────
function requireUser(): MockUser {
  const u = getSession();
  if (!u) throw new Error("Not signed in");
  return u;
}

function requireTreasurer(societyId: string): MockUser {
  const u = requireUser();
  if (u.role !== "treasurer" || u.society_id !== societyId) throw new Error("Treasurer access required");
  return u;
}

function logAudit(societyId: string, action: string, entityType: string, entityId: string | null, details?: Record<string, unknown>) {
  const u = getSession();
  const res = u ? db.residents.find((r) => r.user_id === u.id) : null;
  db.audit.unshift({
    id: (db.audit[0]?.id ?? 0) + 1,
    society_id: societyId,
    actor_id: u?.id ?? null,
    actor_name: res?.name ?? u?.name ?? null,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details: details ?? null,
    created_at: now(),
  });
  save(db);
}

const withJoin = <T extends { flat_id: string; due_cycle_id?: string }>(rows: T[]) => {
  return rows.map((r) => {
    const flat = db.flats.find((f) => f.id === r.flat_id);
    const cycle = r.due_cycle_id ? db.cycles.find((c) => c.id === r.due_cycle_id) : undefined;
    return {
      ...r,
      flat_number: flat?.flat_number,
      block: flat?.block,
      cycle_name: cycle?.cycle_name,
    };
  });
};

// ── public API ───────────────────────────────────────────────────────────────
export const mockApi = {
  resetDemo() {
    db = seed();
    save(db);
  },

  getCurrentUser: (): MockUser | null => getSession(),

  sendOtp: (identifier: string, kind: "phone" | "email") => sendOtp(identifier, kind),
  verifyOtp: (identifier: string, code: string, kind: "phone" | "email") => verifyOtp(identifier, code, kind),
  signOut: () => signOut(),

  // societies
  listSocieties(): Society[] {
    return db.societies;
  },
  createSociety(input: { name: string; address?: string; city?: string; registration_number?: string }): Society {
    const u = requireUser();
    const soc: Society = {
      id: uid(), name: input.name, address: input.address ?? null, city: input.city ?? null,
      registration_number: input.registration_number ?? null, created_at: now(),
    };
    db.societies.push(soc);
    const res: Resident = {
      id: uid(), society_id: soc.id, flat_id: null, name: u.name, phone: u.phone, email: u.email,
      role: "treasurer", is_primary_contact: true, user_id: u.id, is_active: true, created_at: now(),
    };
    db.residents.push(res);
    u.society_id = soc.id;
    u.role = "treasurer";
    setSession(u);
    save(db);
    logAudit(soc.id, "society.created", "societies", soc.id, { name: soc.name });
    return soc;
  },

  // flats
  listFlats(societyId: string): Flat[] {
    return db.flats.filter((f) => f.society_id === societyId).sort((a, b) =>
      (a.block ?? "").localeCompare(b.block ?? "") || a.flat_number.localeCompare(b.flat_number, undefined, { numeric: true })
    );
  },
  upsertFlat(societyId: string, input: { flat_number: string; block?: string; area_sqft?: number | null; ownership?: Flat["ownership"] }): string {
    requireTreasurer(societyId);
    let flat = db.flats.find((f) => f.society_id === societyId && f.flat_number === input.flat_number && (f.block ?? "") === (input.block ?? ""));
    if (flat) {
      flat.area_sqft = input.area_sqft ?? null;
      flat.ownership = input.ownership ?? "owner";
    } else {
      flat = {
        id: uid(), society_id: societyId, flat_number: input.flat_number, block: input.block ?? null,
        area_sqft: input.area_sqft ?? null, ownership: input.ownership ?? "owner", is_active: true, created_at: now(),
      };
      db.flats.push(flat);
    }
    save(db);
    logAudit(societyId, "flat.created", "flats", flat.id, { flat_number: input.flat_number, block: input.block });
    return flat.id;
  },
  setFlatActive(flatId: string, active: boolean) {
    const flat = db.flats.find((f) => f.id === flatId);
    if (!flat) throw new Error("Flat not found");
    requireTreasurer(flat.society_id);
    flat.is_active = active;
    save(db);
    logAudit(flat.society_id, "flat.active_changed", "flats", flat.id, { active });
  },

  // residents
  listResidents(societyId: string): Resident[] {
    return db.residents.filter((r) => r.society_id === societyId);
  },
  upsertResident(societyId: string, input: { flat_id: string; name: string; phone?: string; email?: string; role?: Resident["role"]; primary?: boolean }): string {
    requireTreasurer(societyId);
    const res: Resident = {
      id: uid(), society_id: societyId, flat_id: input.flat_id, name: input.name,
      phone: input.phone ?? null, email: input.email ?? null, role: input.role ?? "resident",
      is_primary_contact: input.primary ?? true, user_id: null, is_active: true, created_at: now(),
    };
    db.residents.push(res);
    save(db);
    logAudit(societyId, "resident.created", "residents", res.id, { name: input.name, flat_id: input.flat_id });
    return res.id;
  },
  setResidentRole(residentId: string, role: Resident["role"]) {
    const res = db.residents.find((r) => r.id === residentId);
    if (!res) throw new Error("Resident not found");
    requireTreasurer(res.society_id);
    res.role = role;
    save(db);
    logAudit(res.society_id, "resident.role_changed", "residents", res.id, { role });
  },

  // cycles
  listCycles(societyId: string): DueCycle[] {
    return db.cycles.filter((c) => c.society_id === societyId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  createCycle(societyId: string, input: {
    cycle_name: string; due_date: string; amount_per_flat: number; amount_per_sqft?: number | null;
    late_fee_type: DueCycle["late_fee_type"]; late_fee_amount: number; notes?: string; carry_forward?: boolean;
  }): string {
    requireTreasurer(societyId);
    const cycle: DueCycle = {
      id: uid(), society_id: societyId, cycle_name: input.cycle_name, due_date: input.due_date,
      amount_per_flat: input.amount_per_flat, amount_per_sqft: input.amount_per_sqft ?? null,
      late_fee_type: input.late_fee_type, late_fee_amount: input.late_fee_amount,
      status: "open", notes: input.notes ?? null, created_at: now(),
    };
    db.cycles.push(cycle);
    const activeFlats = db.flats.filter((f) => f.society_id === societyId && f.is_active);
    for (const f of activeFlats) {
      let arrear = 0;
      if (input.carry_forward) {
        const prev = db.cycles.filter((c) => c.society_id === societyId && c.id !== cycle.id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
        if (prev) {
          const prevDue = db.flatDues.find((fd) => fd.due_cycle_id === prev.id && fd.flat_id === f.id);
          // amount_due already includes any late fee — outstanding is due − paid
          if (prevDue) arrear = Math.max(0, prevDue.amount_due - prevDue.amount_paid);
        }
      }
      db.flatDues.push({
        id: uid(), due_cycle_id: cycle.id, flat_id: f.id,
        amount_due: input.amount_per_flat + arrear, amount_paid: 0,
        arrear_amount: arrear, late_fee_applied: 0, status: "unpaid",
      });
    }
    save(db);
    logAudit(societyId, "cycle.created", "due_cycles", cycle.id, {
      cycle_name: input.cycle_name, amount_per_flat: input.amount_per_flat, flats_generated: activeFlats.length, carry_forward: input.carry_forward,
    });
    return cycle.id;
  },
  applyLateFee(cycleId: string): number {
    const cycle = db.cycles.find((c) => c.id === cycleId);
    if (!cycle) throw new Error("Cycle not found");
    requireTreasurer(cycle.society_id);
    if (cycle.late_fee_type === "none" || !cycle.late_fee_amount) return 0;
    let changed = 0;
    const days = Math.max(0, Math.floor((Date.now() - new Date(cycle.due_date + "T00:00:00").getTime()) / 86400000));
    for (const fd of db.flatDues.filter((x) => x.due_cycle_id === cycleId && x.status !== "verified")) {
      if (cycle.due_date >= dayStr(0)) continue;
      let fee = 0;
      if (cycle.late_fee_type === "flat") fee = cycle.late_fee_amount;
      else if (cycle.late_fee_type === "percent_per_day") fee = Math.min(fd.amount_due, (fd.amount_due * cycle.late_fee_amount / 100) * days);
      else if (cycle.late_fee_type === "percent_per_week") fee = Math.min(fd.amount_due, (fd.amount_due * cycle.late_fee_amount / 100) * (days / 7));
      fee = Math.round(fee * 100) / 100;
      const newTotal = fd.amount_due - fd.late_fee_applied + fee;
      if (Math.abs(fee - fd.late_fee_applied) > 0.001) {
        fd.late_fee_applied = fee;
        fd.amount_due = Math.round(newTotal * 100) / 100;
        fd.status = fd.amount_paid >= fd.amount_due ? "verified" : fd.amount_paid > 0 ? "partial" : "unpaid";
        changed++;
      }
    }
    if (changed > 0) {
      save(db);
      logAudit(cycle.society_id, "late_fee.applied", "due_cycles", cycleId, { rule: cycle.late_fee_type, flats_updated: changed });
    }
    return changed;
  },
  closeCycle(cycleId: string) {
    const cycle = db.cycles.find((c) => c.id === cycleId);
    if (!cycle) throw new Error("Cycle not found");
    requireTreasurer(cycle.society_id);
    cycle.status = "closed";
    save(db);
    logAudit(cycle.society_id, "cycle.closed", "due_cycles", cycleId);
  },

  // flat dues
  listFlatDues(societyId: string, cycleId?: string): (FlatDue & { flat_number?: string; block?: string | null })[] {
    const cycleIds = db.cycles.filter((c) => c.society_id === societyId).map((c) => c.id);
    let rows = db.flatDues.filter((fd) => cycleIds.includes(fd.due_cycle_id) && (!cycleId || fd.due_cycle_id === cycleId));
    return withJoin(rows);
  },

  // payments
  listPayments(societyId: string): (Payment & { flat_number?: string; block?: string | null; cycle_name?: string | null })[] {
    const cycleIds = db.cycles.filter((c) => c.society_id === societyId).map((c) => c.id);
    const fds = db.flatDues.filter((fd) => cycleIds.includes(fd.due_cycle_id));
    const rows = db.payments.filter((p) => fds.some((fd) => fd.id === p.flat_due_id));
    return rows
      .map((p) => {
        const fd = fds.find((x) => x.id === p.flat_due_id);
        const flat = fd ? db.flats.find((f) => f.id === fd.flat_id) : null;
        const cycle = fd ? db.cycles.find((c) => c.id === fd.due_cycle_id) : null;
        return {
          ...p,
          flat_number: flat?.flat_number,
          block: flat?.block ?? null,
          cycle_name: cycle?.cycle_name ?? null,
          submitter_name: p.submitted_by ? db.residents.find((r) => r.user_id === p.submitted_by)?.name ?? null : null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  submitPayment(input: {
    flat_due_id: string; amount: number; payment_date: string; payment_method: Payment["payment_method"];
    reference?: string; proof_file_url?: string | null; notes?: string;
  }): Payment {
    const u = requireUser();
    const fd = db.flatDues.find((x) => x.id === input.flat_due_id);
    if (!fd) throw new Error("Flat due not found");
    const flat = db.flats.find((f) => f.id === fd.flat_id);
    const resident = db.residents.find((r) => r.user_id === u.id);
    const isTreasurer = resident?.role === "treasurer" && resident.society_id === flat?.society_id;
    if (!resident || (resident.flat_id !== fd.flat_id && !isTreasurer)) throw new Error("You can only pay for your own flat");
    const pay: Payment = {
      id: uid(), flat_due_id: input.flat_due_id, amount: input.amount, payment_date: input.payment_date,
      payment_method: input.payment_method, reference: input.reference ?? null,
      proof_file_url: input.proof_file_url ?? null, submitted_by: u.id, verified_by: null, verified_at: null,
      status: "pending_verification", rejection_reason: null, notes: input.notes ?? null, created_at: now(),
    };
    db.payments.push(pay);
    save(db);
    logAudit(flat!.society_id, "payment.submitted", "payments", pay.id, { amount: input.amount, flat_due_id: fd.id });
    return pay;
  },
  verifyPayment(paymentId: string, approve: boolean, reason?: string) {
    const pay = db.payments.find((p) => p.id === paymentId);
    if (!pay) throw new Error("Payment not found");
    const fd = db.flatDues.find((x) => x.id === pay.flat_due_id)!;
    const cycle = db.cycles.find((c) => c.id === fd.due_cycle_id)!;
    requireTreasurer(cycle.society_id);
    if (pay.status !== "pending_verification") throw new Error("Payment already resolved");
    if (approve) {
      pay.status = "verified";
      pay.verified_by = getSession()!.id;
      pay.verified_at = now();
      pay.rejection_reason = null;
      fd.amount_paid = Math.round((fd.amount_paid + pay.amount) * 100) / 100;
      fd.status = fd.amount_paid >= fd.amount_due ? "verified" : fd.amount_paid > 0 ? "partial" : "unpaid";
      // apply late fee for this flat if cycle overdue
      if (cycle.status === "open" && cycle.due_date < dayStr(0) && fd.status !== "verified" && cycle.late_fee_type !== "none" && cycle.late_fee_amount) {
        const days = Math.max(0, Math.floor((Date.now() - new Date(cycle.due_date + "T00:00:00").getTime()) / 86400000));
        let fee = 0;
        if (cycle.late_fee_type === "flat") fee = cycle.late_fee_amount;
        else if (cycle.late_fee_type === "percent_per_day") fee = Math.min(fd.amount_due, (fd.amount_due * cycle.late_fee_amount / 100) * days);
        else if (cycle.late_fee_type === "percent_per_week") fee = Math.min(fd.amount_due, (fd.amount_due * cycle.late_fee_amount / 100) * (days / 7));
        fee = Math.round(fee * 100) / 100;
        fd.late_fee_applied = fee;
        fd.amount_due = Math.round((fd.amount_due + fee) * 100) / 100;
        fd.status = fd.amount_paid >= fd.amount_due ? "verified" : "partial";
      }
      logAudit(cycle.society_id, "payment.verified", "payments", pay.id, { amount: pay.amount, flat_due_id: fd.id });
    } else {
      pay.status = "rejected";
      pay.verified_by = getSession()!.id;
      pay.verified_at = now();
      pay.rejection_reason = reason ?? null;
      logAudit(cycle.society_id, "payment.rejected", "payments", pay.id, { amount: pay.amount, reason });
    }
    save(db);
  },

  // expenses
  listExpenses(societyId: string): Expense[] {
    return db.expenses.filter((e) => e.society_id === societyId).sort((a, b) => b.expense_date.localeCompare(a.expense_date));
  },
  createExpense(societyId: string, input: { category: Expense["category"]; amount: number; expense_date: string; description: string; receipt_file_url?: string | null }): Expense {
    requireTreasurer(societyId);
    const exp: Expense = {
      id: uid(), society_id: societyId, category: input.category, amount: input.amount,
      expense_date: input.expense_date, description: input.description,
      receipt_file_url: input.receipt_file_url ?? null, added_by: getSession()!.id, created_at: now(),
    };
    db.expenses.push(exp);
    save(db);
    logAudit(societyId, "expense.created", "expenses", exp.id, { category: input.category, amount: input.amount, description: input.description });
    return exp;
  },
  deleteExpense(expenseId: string) {
    const exp = db.expenses.find((e) => e.id === expenseId);
    if (!exp) throw new Error("Expense not found");
    requireTreasurer(exp.society_id);
    db.expenses = db.expenses.filter((e) => e.id !== expenseId);
    save(db);
    logAudit(exp.society_id, "expense.deleted", "expenses", expenseId);
  },

  // notices
  listNotices(societyId: string): Notice[] {
    return db.notices.filter((n) => n.society_id === societyId)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at));
  },
  createNotice(societyId: string, input: { title: string; body: string; pinned?: boolean }): Notice {
    const u = requireUser();
    if (u.society_id !== societyId || (u.role !== "treasurer" && u.role !== "committee")) throw new Error("Committee access required");
    const notice: Notice = {
      id: uid(), society_id: societyId, title: input.title, body: input.body,
      pinned: input.pinned ?? false, created_by: u.id, created_at: now(),
    };
    db.notices.push(notice);
    save(db);
    logAudit(societyId, "notice.created", "notices", notice.id, { title: input.title });
    return notice;
  },
  deleteNotice(noticeId: string) {
    const notice = db.notices.find((n) => n.id === noticeId);
    if (!notice) throw new Error("Notice not found");
    const u = requireUser();
    if (u.role !== "treasurer" && u.role !== "committee") throw new Error("Committee access required");
    db.notices = db.notices.filter((n) => n.id !== noticeId);
    save(db);
    logAudit(notice.society_id, "notice.deleted", "notices", noticeId);
  },

  // audit
  listAudit(societyId: string): AuditEntry[] {
    return db.audit.filter((a) => a.society_id === societyId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  // proof upload (mock: store as data URL)
  async uploadProof(file: File): Promise<{ url: string }> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Could not read file"));
      reader.readAsDataURL(file);
    });
    return { url: dataUrl };
  },

  getSociety(id: string): Society | undefined {
    return db.societies.find((s) => s.id === id);
  },

  // demo helpers
  listOtpCodes(): { identifier: string; code: string }[] {
    return Object.entries(otpStore).map(([identifier, v]) => ({ identifier, code: v.user_id ? "123456" : "123456" }));
  },
};
