"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, Modal, Spinner, useToast } from "@/components/ui";
import { downloadCsv } from "@/lib/download";
import { EXPENSE_CATEGORY_LABELS, fmtDate, fmtINR } from "@/lib/types";
import type { ExpenseCategory } from "@/lib/types";

export default function ExpensesPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: expenses, loading, refetch } = useData(() => api.listExpenses(sid ?? ""), [sid]);

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>("security");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const total = (expenses ?? []).reduce((s, e) => s + e.amount, 0);
  const byCategory = (expenses ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] ?? 0) + e.amount;
    return acc;
  }, {});

  async function handleAdd() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return show("Enter a valid amount", "error");
    if (!description.trim()) return show("Describe the expense", "error");
    setBusy(true);
    try {
      await api.createExpense(sid!, { category, amount: amt, expense_date: date, description: description.trim() });
      show("Expense added ✅");
      setOpen(false);
      setAmount(""); setDescription("");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not add expense", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this expense? This is recorded in the audit log.")) return;
    try {
      await api.deleteExpense(id);
      show("Expense deleted");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not delete", "error");
    }
  }

  function handleExport() {
    downloadCsv(
      "expenses.csv",
      ["Date", "Category", "Description", "Amount (₹)"],
      (expenses ?? []).map((e) => [e.expense_date, EXPENSE_CATEGORY_LABELS[e.category], e.description, e.amount])
    );
    show("expenses.csv downloaded");
  }

  if (loading) return <LoadingBlock label="Loading expenses…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500">Income vs expense builds trust with residents.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary btn-sm" onClick={handleExport}>CSV</button>
          <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add</button>
        </div>
      </div>

      {expenses && expenses.length > 0 && (
        <div className="card-pad">
          <p className="text-sm font-bold text-slate-700">Total recorded: <span className="text-lg text-slate-900">{fmtINR(total)}</span></p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(byCategory).map(([cat, amt]) => (
              <span key={cat} className="badge bg-slate-100 !text-sm !px-3 !py-1 text-slate-700">
                {EXPENSE_CATEGORY_LABELS[cat as ExpenseCategory]}: {fmtINR(amt)}
              </span>
            ))}
          </div>
        </div>
      )}

      {!expenses || expenses.length === 0 ? (
        <EmptyState
          title="No expenses recorded"
          body="Record what the society spends — residents can see the summary on the dashboard."
          action={<button className="btn-primary btn-lg" onClick={() => setOpen(true)}><Plus className="h-5 w-5" /> Add expense</button>}
        />
      ) : (
        <div className="card divide-y divide-slate-100">
          {expenses.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-slate-800">{e.description}</p>
                <p className="text-xs text-slate-500">
                  {fmtDate(e.expense_date)} · <span className="badge bg-slate-100 text-slate-600">{EXPENSE_CATEGORY_LABELS[e.category]}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <p className="font-black text-red-600">{fmtINR(e.amount)}</p>
                <button className="btn-ghost btn-sm !text-slate-400" onClick={() => handleDelete(e.id)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add an expense">
        <div className="space-y-3">
          <div>
            <label className="label">Category</label>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setCategory(v as ExpenseCategory)}
                  className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold ${
                    category === v ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Amount (₹) *</label>
              <input className="input" inputMode="decimal" placeholder="5000" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <div>
              <label className="label">Date</label>
              <input type="date" className="input" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">Description *</label>
            <textarea className="input min-h-20" placeholder="e.g. Security guard salaries for August" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <button className="btn-primary btn-lg w-full" onClick={handleAdd} disabled={busy}>
            {busy ? <Spinner className="h-5 w-5" /> : "Add expense"}
          </button>
        </div>
      </Modal>
      {node}
    </div>
  );
}
