// Real Supabase implementation of the unified data layer.
// Mutations go through security-definer RPCs (see supabase/migrations/0003)
// so invariants hold atomically and every change lands in audit_log.
import { createClient as createBrowserClient } from "./supabase/client";
import type {
  AuditEntry, DueCycle, Expense, Flat, FlatDue, Notice, Payment, Resident, Society,
} from "./types";
import type { MockUser } from "./mock";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;
function client() {
  if (!browserClient) browserClient = createBrowserClient();
  return browserClient;
}

function toUser(user: { id: string; phone?: string | null; email?: string | null } | null, resident?: Resident | null): MockUser {
  return {
    id: user?.id ?? "",
    phone: user?.phone ?? null,
    email: user?.email ?? null,
    name: resident?.name ?? user?.email?.split("@")[0] ?? "Resident",
    role: resident?.role ?? "resident",
    society_id: resident?.society_id ?? null,
    flat_id: resident?.flat_id ?? null,
    isSuperAdmin: false,
  };
}

async function fetchResident(userId: string): Promise<Resident | null> {
  const { data } = await client().from("residents").select("*").eq("user_id", userId).maybeSingle();
  return (data as Resident | null) ?? null;
}

export async function sendOtp(identifier: string, kind: "phone" | "email") {
  if (kind === "phone") {
    await client().auth.signInWithOtp({ phone: identifier });
  } else {
    await client().auth.signInWithOtp({
      email: identifier,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
  }
}

export async function verifyOtp(identifier: string, code: string, kind: "phone" | "email"): Promise<MockUser> {
  if (kind === "phone") {
    const { data, error } = await client().auth.verifyOtp({ phone: identifier, token: code, type: "sms" });
    if (error) throw error;
    const resident = data.user ? await fetchResident(data.user.id) : null;
    return toUser(data.user, resident);
  }
  // Email magic link: the callback page completes the session; here we just
  // return a pending marker by throwing a special error.
  throw new Error("CHECK_EMAIL");
}

export async function signOut() {
  await client().auth.signOut();
}

export function getCurrentUser(): MockUser | null {
  return null; // session is read via onAuthStateChange in AuthContext
}

export async function listSocieties(): Promise<Society[]> {
  const { data } = await client().from("societies").select("*").order("created_at", { ascending: false });
  return (data ?? []) as Society[];
}

export async function createSociety(input: { name: string; address?: string; city?: string; registration_number?: string }): Promise<Society> {
  const { data, error } = await client().from("societies").insert(input).select().single();
  if (error) throw error;
  return data as Society;
}

export async function getSociety(id: string): Promise<Society | null> {
  const { data } = await client().from("societies").select("*").eq("id", id).maybeSingle();
  return (data as Society | null) ?? null;
}

export async function listFlats(societyId: string): Promise<Flat[]> {
  const { data } = await client().from("flats").select("*").eq("society_id", societyId).order("flat_number");
  return (data ?? []) as Flat[];
}

export async function upsertFlat(societyId: string, input: { flat_number: string; block?: string; area_sqft?: number | null; ownership?: "owner" | "tenant" }) {
  const { data, error } = await client().rpc("upsert_flat", { p_society_id: societyId, p_flat_number: input.flat_number, p_block: input.block ?? null, p_area_sqft: input.area_sqft ?? null, p_ownership: input.ownership ?? "owner" });
  if (error) throw error;
  return data as string;
}

export async function setFlatActive(flatId: string, active: boolean) {
  const { error } = await client().rpc("set_flat_active", { p_flat_id: flatId, p_active: active });
  if (error) throw error;
}

export async function listResidents(societyId: string): Promise<Resident[]> {
  const { data } = await client().from("residents").select("*").eq("society_id", societyId).order("name");
  return (data ?? []) as Resident[];
}

export async function upsertResident(societyId: string, input: { flat_id: string; name: string; phone?: string; email?: string; role?: "resident" | "treasurer" | "committee"; primary?: boolean }) {
  const { data, error } = await client().rpc("upsert_resident", {
    p_society_id: societyId, p_flat_id: input.flat_id, p_name: input.name,
    p_phone: input.phone ?? null, p_email: input.email ?? null,
    p_role: input.role ?? "resident", p_primary: input.primary ?? true,
  });
  if (error) throw error;
  return data as string;
}

export async function setResidentRole(residentId: string, role: "resident" | "treasurer" | "committee") {
  const { error } = await client().rpc("set_resident_role", { p_resident_id: residentId, p_role: role });
  if (error) throw error;
}

export async function listCycles(societyId: string): Promise<DueCycle[]> {
  const { data } = await client().from("due_cycles").select("*").eq("society_id", societyId).order("created_at", { ascending: false });
  return (data ?? []) as DueCycle[];
}

export async function createCycle(societyId: string, input: {
  cycle_name: string; due_date: string; amount_per_flat: number; amount_per_sqft?: number | null;
  late_fee_type: "none" | "flat" | "percent_per_day" | "percent_per_week"; late_fee_amount: number;
  notes?: string; carry_forward?: boolean;
}) {
  const { data, error } = await client().rpc("create_cycle", {
    p_society_id: societyId, p_cycle_name: input.cycle_name, p_due_date: input.due_date,
    p_amount_per_flat: input.amount_per_flat, p_amount_per_sqft: input.amount_per_sqft ?? null,
    p_late_fee_type: input.late_fee_type, p_late_fee_amount: input.late_fee_amount,
    p_notes: input.notes ?? null, p_carry_forward: input.carry_forward ?? false,
  });
  if (error) throw error;
  return data as string;
}

export async function applyLateFee(cycleId: string): Promise<number> {
  const { data, error } = await client().rpc("apply_late_fee", { p_cycle_id: cycleId });
  if (error) throw error;
  return (data as number) ?? 0;
}

export async function closeCycle(cycleId: string) {
  const { error } = await client().rpc("close_cycle", { p_cycle_id: cycleId });
  if (error) throw error;
}

export async function listFlatDues(societyId: string, cycleId?: string): Promise<FlatDue[]> {
  const cycleIds = await client().from("due_cycles").select("id").eq("society_id", societyId);
  const ids = (cycleIds.data ?? []).map((c) => c.id as string);
  let q = client().from("flat_dues").select("*, flats(flat_number, block)").in("due_cycle_id", ids);
  if (cycleId) q = q.eq("due_cycle_id", cycleId);
  const { data } = await q;
  return ((data ?? []) as any[]).map((r) => ({
    ...r,
    flat_number: r.flats?.flat_number,
    block: r.flats?.block ?? null,
  }));
}

export async function listPayments(societyId: string): Promise<Payment[]> {
  const { data } = await client().from("payments")
    .select("*, flat_dues!inner(due_cycles!inner(society_id, cycle_name), flats(flat_number, block))")
    .eq("flat_dues.due_cycles.society_id", societyId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as any[]).map((r) => ({
    ...r,
    flat_number: r.flat_dues?.flats?.flat_number,
    block: r.flat_dues?.flats?.block ?? null,
    cycle_name: r.flat_dues?.due_cycles?.cycle_name,
  }));
}

export async function submitPayment(input: {
  flat_due_id: string; amount: number; payment_date: string; payment_method: "upi" | "cash" | "cheque" | "bank_transfer";
  reference?: string; proof_file_url?: string | null; notes?: string;
}) {
  const { data, error } = await client().from("payments").insert({
    flat_due_id: input.flat_due_id, amount: input.amount, payment_date: input.payment_date,
    payment_method: input.payment_method, reference: input.reference ?? null,
    proof_file_url: input.proof_file_url ?? null, notes: input.notes ?? null,
    submitted_by: (await client().auth.getUser()).data.user?.id ?? null,
  }).select().single();
  if (error) throw error;
  return data as Payment;
}

export async function verifyPayment(paymentId: string, approve: boolean, reason?: string) {
  const { error } = await client().rpc("verify_payment", { p_payment_id: paymentId, p_approve: approve, p_reason: reason ?? null });
  if (error) throw error;
}

export async function listExpenses(societyId: string): Promise<Expense[]> {
  const { data } = await client().from("expenses").select("*").eq("society_id", societyId).order("expense_date", { ascending: false });
  return (data ?? []) as Expense[];
}

export async function createExpense(societyId: string, input: { category: "security" | "housekeeping" | "electricity" | "repairs" | "other"; amount: number; expense_date: string; description: string; receipt_file_url?: string | null }) {
  const { data, error } = await client().rpc("create_expense", {
    p_society_id: societyId, p_category: input.category, p_amount: input.amount,
    p_date: input.expense_date, p_description: input.description,
    p_receipt_file_url: input.receipt_file_url ?? null,
  });
  if (error) throw error;
  return data as string;
}

export async function deleteExpense(expenseId: string) {
  const { error } = await client().rpc("delete_expense", { p_expense_id: expenseId });
  if (error) throw error;
}

export async function listNotices(societyId: string): Promise<Notice[]> {
  const { data } = await client().from("notices").select("*").eq("society_id", societyId)
    .order("pinned", { ascending: false }).order("created_at", { ascending: false });
  return (data ?? []) as Notice[];
}

export async function createNotice(societyId: string, input: { title: string; body: string; pinned?: boolean }) {
  const { data, error } = await client().rpc("create_notice", {
    p_society_id: societyId, p_title: input.title, p_body: input.body, p_pinned: input.pinned ?? false,
  });
  if (error) throw error;
  return data as string;
}

export async function deleteNotice(noticeId: string) {
  const { error } = await client().rpc("delete_notice", { p_notice_id: noticeId });
  if (error) throw error;
}

export async function listAudit(societyId: string): Promise<AuditEntry[]> {
  const { data } = await client().from("audit_log").select("*").eq("society_id", societyId).order("created_at", { ascending: false });
  return (data ?? []) as AuditEntry[];
}

export async function uploadProof(file: File): Promise<{ url: string }> {
  const user = (await client().auth.getUser()).data.user;
  if (!user) throw new Error("Not signed in");
  const path = `${user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await client().storage.from("payment-proofs").upload(path, file, { upsert: false });
  if (error) throw error;
  const { data } = await client().storage.from("payment-proofs").createSignedUrl(path, 60 * 60 * 24 * 7);
  return { url: data?.signedUrl ?? path };
}
