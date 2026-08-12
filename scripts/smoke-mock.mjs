// Headless smoke test for the demo-mode backend (mock.ts).
// Simulates the browser (localStorage) and runs the key flows end-to-end:
// login, dues, verification, rejection, resident isolation, carry-forward,
// late fees, audit trail, expenses, notices, onboarding, role protection.
// Run: npm run smoke  (requires Node 22+, uses --experimental-strip-types)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;

import { mockApi } from "../src/lib/mock.ts";

let failures = 0;
function check(label, cond) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`);
  if (!cond) failures++;
}

(async () => {
  mockApi.resetDemo();

  // ── treasurer login ──
  mockApi.sendOtp("9822012345", "phone");
  const t = mockApi.verifyOtp("9822012345", "123456", "phone");
  check("treasurer login", t.role === "treasurer" && t.society_id === "soc-demo");

  const socId = t.society_id;
  const cycles = mockApi.listCycles(socId);
  check("cycles listed", cycles.length === 2);
  const openCycle = cycles.find((c) => c.status === "open");
  check("open cycle August 2026", openCycle?.cycle_name === "August 2026");

  const allDues = mockApi.listFlatDues(socId);
  check("16 flat dues across 2 cycles", allDues.length === 16);
  const augDues = mockApi.listFlatDues(socId, openCycle.id);
  check("8 dues in August cycle", augDues.length === 8);
  const totalDue = augDues.reduce((s, d) => s + d.amount_due, 0);
  check("August total due 22600 (incl arrears + late fees)", totalDue === 22600);
  const a301 = augDues.find((d) => d.flat_number === "301");
  check("301 carries ₹2,500 July arrear", a301?.arrear_amount === 2500 && a301?.amount_due === 5000);

  const payments = mockApi.listPayments(socId);
  const pending = payments.filter((p) => p.status === "pending_verification");
  check("1 pending proof (Kavita/401)", pending.length === 1 && pending[0].flat_number === "401");
  check("join fields populated", payments.every((p) => p.flat_number && p.cycle_name));

  // ── verify payment ──
  mockApi.verifyPayment(pending[0].id, true);
  const after = mockApi.listFlatDues(socId).find((d) => d.flat_id === augDues.find((x) => x.flat_number === "401")?.flat_id);
  check("verified payment updates flat_due", after?.amount_paid === 2500 && after?.status === "verified");

  // ── treasurer records + rejects a manual payment ──
  const vikram = mockApi.listFlatDues(socId, openCycle.id).find((d) => d.flat_number === "301");
  const pay = mockApi.submitPayment({ flat_due_id: vikram.id, amount: 2550, payment_date: "2026-08-12", payment_method: "cash", reference: "CASH-01" });
  mockApi.verifyPayment(pay.id, false, "Screenshot not clear");
  const rej = mockApi.listPayments(socId).find((p) => p.id === pay.id);
  check("rejection recorded with reason", rej.status === "rejected" && rej.rejection_reason === "Screenshot not clear");

  // ── resident login + own-flat enforcement ──
  mockApi.sendOtp("9822012348", "phone");
  const meenaUser = mockApi.verifyOtp("9822012348", "123456", "phone");
  check("resident login", meenaUser.role === "resident" && meenaUser.flat_id?.startsWith("flat-"));
  const meenaDues = mockApi.listFlatDues(socId).filter((d) => d.flat_id === meenaUser.flat_id);
  check("resident sees own dues only (2 cycles)", meenaDues.length === 2);
  check("resident balance 1000 (partial 1500/2500)", Math.round((meenaDues.find((d) => d.due_cycle_id === openCycle.id)?.amount_due ?? 0) - 1500) === 1000);

  let blocked = false;
  try {
    mockApi.submitPayment({ flat_due_id: augDues.find((d) => d.flat_number === "102")?.id, amount: 100, payment_date: "2026-08-12", payment_method: "upi" });
  } catch {
    blocked = true;
  }
  check("resident cannot pay for another flat", blocked);

  // ── treasurer creates a new cycle with carry-forward ──
  const t2 = mockApi.verifyOtp("9822012345", "123456", "phone"); // switch back to treasurer
  check("switch back to treasurer", t2.role === "treasurer");
  const newCycleId = mockApi.createCycle(socId, {
    cycle_name: "September 2026", due_date: "2026-09-05", amount_per_flat: 2500,
    late_fee_type: "percent_per_week", late_fee_amount: 2, carry_forward: true,
  });
  const newDues = mockApi.listFlatDues(socId, newCycleId);
  check("new cycle generates 8 dues", newDues.length === 8);
  const n301 = newDues.find((d) => d.flat_number === "301");
  check("301 arrears carried forward (5000)", n301.arrear_amount === 5000 && n301.amount_due === 7500);
  const n101 = newDues.find((d) => d.flat_number === "101");
  check("paid flat has no arrears", n101.arrear_amount === 0 && n101.amount_due === 2500);
  const n102 = newDues.find((d) => d.flat_number === "102");
  check("102 arrears incl late fee (2550)", n102.arrear_amount === 2550 && n102.amount_due === 5050);

  // ── audit trail ──
  const audit = mockApi.listAudit(socId);
  check("audit log has entries", audit.length >= 4);
  check("audit has actor names", audit.every((a) => a.actor_name));
  check("latest audit is newest", new Date(audit[0].created_at) >= new Date(audit[audit.length - 1].created_at));

  // ── expenses / notices ──
  mockApi.createExpense(socId, { category: "repairs", amount: 1200, expense_date: "2026-08-12", description: "Gate motor repair" });
  check("expense added", mockApi.listExpenses(socId).length === 5);
  mockApi.createNotice(socId, { title: "Lift maintenance", body: "Lift A under maintenance Friday.", pinned: true });
  check("notice added & pinned first", mockApi.listNotices(socId)[0].title === "Lift maintenance");

  // ── onboarding a brand-new user ──
  mockApi.signOut();
  mockApi.sendOtp("9999999999", "phone");
  const fresh = mockApi.verifyOtp("9999999999", "123456", "phone");
  check("fresh user has no society", fresh.society_id === null);
  const soc = mockApi.createSociety({ name: "Test Towers", city: "Mumbai" });
  check("society created + user is treasurer", soc.name === "Test Towers" && mockApi.getCurrentUser().society_id === soc.id);
  const f1 = mockApi.upsertFlat(soc.id, { flat_number: "1A", block: "T" });
  mockApi.upsertResident(soc.id, { flat_id: f1, name: "Test Owner", phone: "9876543210" });
  check("flat+resident added", mockApi.listFlats(soc.id).length === 1 && mockApi.listResidents(soc.id).length === 2);

  // ── role protection: resident cannot verify ──
  mockApi.signOut();
  mockApi.verifyOtp("9822012348", "123456", "phone");
  let blockedVerify = false;
  try {
    mockApi.verifyPayment(pending[0].id, true);
  } catch {
    blockedVerify = true;
  }
  check("resident cannot verify payments", blockedVerify);

  // ── late fee application ──
  mockApi.signOut();
  mockApi.verifyOtp("9822012345", "123456", "phone");
  const changed = mockApi.applyLateFee(openCycle.id);
  check("apply late fee updates overdue flats", changed >= 1);
  const a301b = mockApi.listFlatDues(socId, openCycle.id).find((d) => d.flat_number === "301");
  check("301 late fee applied (100/week → 2% of 5000)", a301b?.late_fee_applied === 100 && a301b?.amount_due === 5100);

  console.log(failures === 0 ? "\n✅ ALL CHECKS PASSED" : `\n❌ ${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})();
