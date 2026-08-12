// Unified data layer: DEMO MODE (mockApi) or real Supabase (supabaseApi).
// Every function here exists in both backends with identical semantics, so
// screens never care which backend is active.
import { MOCK_MODE } from "./config";
import { mockApi, type MockUser } from "./mock";
import * as sb from "./supabaseApi";

export type { MockUser };

const useMock = () => MOCK_MODE;

export const api = {
  // auth
  async sendOtp(identifier: string, kind: "phone" | "email"): Promise<{ code?: string }> {
    if (useMock()) {
      const res = mockApi.sendOtp(identifier, kind);
      return { code: res.code };
    }
    await sb.sendOtp(identifier, kind);
    return {};
  },
  async verifyOtp(identifier: string, code: string, kind: "phone" | "email"): Promise<MockUser> {
    if (useMock()) return mockApi.verifyOtp(identifier, code, kind);
    return sb.verifyOtp(identifier, code, kind);
  },
  async signOut() {
    if (useMock()) return mockApi.signOut();
    return sb.signOut();
  },
  getCurrentUser(): MockUser | null {
    if (useMock()) return mockApi.getCurrentUser();
    return sb.getCurrentUser();
  },

  // societies
  async listSocieties() {
    if (useMock()) return mockApi.listSocieties();
    return sb.listSocieties();
  },
  async createSociety(input: { name: string; address?: string; city?: string; registration_number?: string }) {
    if (useMock()) return mockApi.createSociety(input);
    return sb.createSociety(input);
  },
  async getSociety(id: string) {
    if (useMock()) return mockApi.getSociety(id);
    return sb.getSociety(id);
  },

  // flats
  async listFlats(societyId: string) {
    if (useMock()) return mockApi.listFlats(societyId);
    return sb.listFlats(societyId);
  },
  async upsertFlat(societyId: string, input: { flat_number: string; block?: string; area_sqft?: number | null; ownership?: "owner" | "tenant" }): Promise<string> {
    if (useMock()) return mockApi.upsertFlat(societyId, input);
    return sb.upsertFlat(societyId, input);
  },
  async setFlatActive(flatId: string, active: boolean) {
    if (useMock()) return mockApi.setFlatActive(flatId, active);
    return sb.setFlatActive(flatId, active);
  },

  // residents
  async listResidents(societyId: string) {
    if (useMock()) return mockApi.listResidents(societyId);
    return sb.listResidents(societyId);
  },
  async upsertResident(societyId: string, input: { flat_id: string; name: string; phone?: string; email?: string; role?: "resident" | "treasurer" | "committee"; primary?: boolean }): Promise<string> {
    if (useMock()) return mockApi.upsertResident(societyId, input);
    return sb.upsertResident(societyId, input);
  },
  async setResidentRole(residentId: string, role: "resident" | "treasurer" | "committee") {
    if (useMock()) return mockApi.setResidentRole(residentId, role);
    return sb.setResidentRole(residentId, role);
  },

  // cycles
  async listCycles(societyId: string) {
    if (useMock()) return mockApi.listCycles(societyId);
    return sb.listCycles(societyId);
  },
  async createCycle(societyId: string, input: {
    cycle_name: string; due_date: string; amount_per_flat: number; amount_per_sqft?: number | null;
    late_fee_type: "none" | "flat" | "percent_per_day" | "percent_per_week"; late_fee_amount: number;
    notes?: string; carry_forward?: boolean;
  }) {
    if (useMock()) return mockApi.createCycle(societyId, input);
    return sb.createCycle(societyId, input);
  },
  async applyLateFee(cycleId: string): Promise<number> {
    if (useMock()) return mockApi.applyLateFee(cycleId);
    return sb.applyLateFee(cycleId);
  },
  async closeCycle(cycleId: string) {
    if (useMock()) return mockApi.closeCycle(cycleId);
    return sb.closeCycle(cycleId);
  },

  // flat dues
  async listFlatDues(societyId: string, cycleId?: string) {
    if (useMock()) return mockApi.listFlatDues(societyId, cycleId);
    return sb.listFlatDues(societyId, cycleId);
  },

  // payments
  async listPayments(societyId: string) {
    if (useMock()) return mockApi.listPayments(societyId);
    return sb.listPayments(societyId);
  },
  async submitPayment(input: {
    flat_due_id: string; amount: number; payment_date: string; payment_method: "upi" | "cash" | "cheque" | "bank_transfer";
    reference?: string; proof_file_url?: string | null; notes?: string;
  }) {
    if (useMock()) return mockApi.submitPayment(input);
    return sb.submitPayment(input);
  },
  async verifyPayment(paymentId: string, approve: boolean, reason?: string) {
    if (useMock()) return mockApi.verifyPayment(paymentId, approve, reason);
    return sb.verifyPayment(paymentId, approve, reason);
  },

  // expenses
  async listExpenses(societyId: string) {
    if (useMock()) return mockApi.listExpenses(societyId);
    return sb.listExpenses(societyId);
  },
  async createExpense(societyId: string, input: { category: "security" | "housekeeping" | "electricity" | "repairs" | "other"; amount: number; expense_date: string; description: string; receipt_file_url?: string | null }) {
    if (useMock()) return mockApi.createExpense(societyId, input);
    return sb.createExpense(societyId, input);
  },
  async deleteExpense(expenseId: string) {
    if (useMock()) return mockApi.deleteExpense(expenseId);
    return sb.deleteExpense(expenseId);
  },

  // notices
  async listNotices(societyId: string) {
    if (useMock()) return mockApi.listNotices(societyId);
    return sb.listNotices(societyId);
  },
  async createNotice(societyId: string, input: { title: string; body: string; pinned?: boolean }) {
    if (useMock()) return mockApi.createNotice(societyId, input);
    return sb.createNotice(societyId, input);
  },
  async deleteNotice(noticeId: string) {
    if (useMock()) return mockApi.deleteNotice(noticeId);
    return sb.deleteNotice(noticeId);
  },

  // audit
  async listAudit(societyId: string) {
    if (useMock()) return mockApi.listAudit(societyId);
    return sb.listAudit(societyId);
  },

  // storage
  async uploadProof(file: File): Promise<{ url: string }> {
    if (useMock()) return mockApi.uploadProof(file);
    return sb.uploadProof(file);
  },
};
