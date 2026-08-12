// Shared domain types — mirrors supabase/migrations/0001_schema.sql

export type UserRole = "resident" | "treasurer" | "committee";
export type FlatDueStatus = "unpaid" | "partial" | "paid" | "verified";
export type PaymentStatus = "pending_verification" | "verified" | "rejected";
export type PaymentMethod = "upi" | "cash" | "cheque" | "bank_transfer";
export type CycleStatus = "open" | "closed";
export type ExpenseCategory = "security" | "housekeeping" | "electricity" | "repairs" | "other";
export type LateFeeType = "none" | "flat" | "percent_per_day" | "percent_per_week";
export type FlatOwnership = "owner" | "tenant";

export interface Society {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  registration_number: string | null;
  created_at: string;
}

export interface Flat {
  id: string;
  society_id: string;
  flat_number: string;
  block: string | null;
  area_sqft: number | null;
  ownership: FlatOwnership;
  is_active: boolean;
  created_at: string;
}

export interface Resident {
  id: string;
  society_id: string;
  flat_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  role: UserRole;
  is_primary_contact: boolean;
  user_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface DueCycle {
  id: string;
  society_id: string;
  cycle_name: string;
  due_date: string; // YYYY-MM-DD
  amount_per_flat: number;
  amount_per_sqft: number | null;
  late_fee_type: LateFeeType;
  late_fee_amount: number;
  status: CycleStatus;
  notes: string | null;
  created_at: string;
}

export interface FlatDue {
  id: string;
  due_cycle_id: string;
  flat_id: string;
  amount_due: number;
  amount_paid: number;
  arrear_amount: number;
  late_fee_applied: number;
  status: FlatDueStatus;
  // joined
  flat_number?: string;
  block?: string | null;
}

export interface Payment {
  id: string;
  flat_due_id: string;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  reference: string | null;
  proof_file_url: string | null;
  submitted_by: string | null;
  verified_by: string | null;
  verified_at: string | null;
  status: PaymentStatus;
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  // joined
  flat_number?: string;
  block?: string | null;
  submitter_name?: string | null;
  cycle_name?: string | null;
}

export interface Expense {
  id: string;
  society_id: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  description: string;
  receipt_file_url: string | null;
  added_by: string | null;
  created_at: string;
}

export interface Notice {
  id: string;
  society_id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_by: string | null;
  created_at: string;
}

export interface AuditEntry {
  id: number;
  society_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  security: "Security",
  housekeeping: "Housekeeping",
  electricity: "Electricity",
  repairs: "Repairs & Maintenance",
  other: "Other",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank Transfer",
};

export const LATE_FEE_LABELS: Record<LateFeeType, string> = {
  none: "No late fee",
  flat: "Flat amount (once, when overdue)",
  percent_per_day: "% per day overdue",
  percent_per_week: "% per week overdue",
};

export const DUE_STATUS_LABELS: Record<FlatDueStatus, string> = {
  unpaid: "Unpaid",
  partial: "Partial",
  paid: "Paid (pending verification)",
  verified: "Paid & verified",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending_verification: "Pending verification",
  verified: "Verified",
  rejected: "Rejected",
};

export function fmtINR(n: number): string {
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return (
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
  );
}

export function daysOverdue(dueDate: string): number {
  const due = new Date(dueDate + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - due.getTime()) / 86400000);
}

export function flatLabel(flat?: { flat_number?: string; block?: string | null } | null): string {
  if (!flat) return "—";
  return flat.block ? `${flat.block}-${flat.flat_number ?? ""}` : (flat.flat_number ?? "—");
}

export function cls(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
