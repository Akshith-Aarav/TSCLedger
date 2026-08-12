"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { LoadingBlock, StatusPill, useToast } from "@/components/ui";
import { downloadCsv, printPage } from "@/lib/download";
import { EXPENSE_CATEGORY_LABELS, flatLabel, fmtDate, fmtDateTime, fmtINR } from "@/lib/types";

export default function ExportPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: society } = useData(() => api.getSociety(sid ?? ""), [sid]);
  const { data: cycles, loading: cycLoading } = useData(() => api.listCycles(sid ?? ""), [sid]);
  const { data: flatDues, loading: fdLoading } = useData(() => api.listFlatDues(sid ?? ""), [sid]);
  const { data: payments, loading: payLoading } = useData(() => api.listPayments(sid ?? ""), [sid]);
  const { data: expenses } = useData(() => api.listExpenses(sid ?? ""), [sid]);
  const { data: residents } = useData(() => api.listResidents(sid ?? ""), [sid]);

  const [cycleId, setCycleId] = useState<string>("latest");
  const cycle = cycleId === "latest" ? (cycles ?? [])[0] : (cycles ?? []).find((c) => c.id === cycleId);

  if (cycLoading || fdLoading || payLoading) return <LoadingBlock label="Preparing reports…" />;
  if (!cycle) return <p className="card-pad text-sm text-slate-500">Create a due cycle first to see reports.</p>;

  const dues = (flatDues ?? []).filter((fd) => fd.due_cycle_id === cycle.id);
  const totalDue = dues.reduce((s, d) => s + d.amount_due, 0);
  const totalPaid = dues.reduce((s, d) => s + d.amount_paid, 0);
  const pct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;
  const defaulters = dues.filter((d) => d.status !== "verified");
  const cyclePayments = (payments ?? []).filter((p) => p.cycle_name === cycle.cycle_name && p.status === "verified");
  const cycleExpenses = (expenses ?? []).filter((e) => e.expense_date.startsWith(cycle.due_date.slice(0, 7)));
  const totalExpense = cycleExpenses.reduce((s, e) => s + e.amount, 0);

  const exports = [
    {
      title: "Full ledger (all payments)",
      desc: "Every payment ever recorded — CSV, opens in Excel.",
      run: () => downloadCsv(
        "tscledger-ledger.csv",
        ["Date", "Flat", "Cycle", "Amount (₹)", "Method", "Reference", "Status", "Submitted by", "Verified at"],
        (payments ?? []).map((p) => [
          p.payment_date, flatLabel(p), p.cycle_name ?? "", p.amount, p.payment_method.toUpperCase(),
          p.reference ?? "", p.status, p.submitter_name ?? "—", p.verified_at ? fmtDateTime(p.verified_at) : "—",
        ])
      ),
    },
    {
      title: "Collection summary (all cycles)",
      desc: "Per-cycle due / collected / outstanding — CSV.",
      run: () => downloadCsv(
        "tscledger-cycle-summary.csv",
        ["Cycle", "Due date", "Status", "Total due (₹)", "Collected (₹)", "Outstanding (₹)", "Defaulters"],
        (cycles ?? []).map((c) => {
          const cs = (flatDues ?? []).filter((fd) => fd.due_cycle_id === c.id);
          const due = cs.reduce((s, d) => s + d.amount_due, 0);
          const paid = cs.reduce((s, d) => s + d.amount_paid, 0);
          return [c.cycle_name, c.due_date, c.status, due, paid, due - paid, cs.filter((d) => d.status !== "verified").length];
        })
      ),
    },
    {
      title: "Defaulters list",
      desc: "Who owes what for the selected cycle — CSV.",
      run: () => downloadCsv(
        `defaulters-${cycle.cycle_name.replace(/\s+/g, "-")}.csv`,
        ["Flat", "Owner", "Phone", "Due (₹)", "Paid (₹)", "Balance (₹)", "Late fee (₹)"],
        defaulters.map((d) => {
          const primary = (residents ?? []).find((r) => r.flat_id === d.flat_id && r.is_primary_contact);
          return [flatLabel(d), primary?.name ?? "", primary?.phone ?? "", d.amount_due, d.amount_paid, d.amount_due - d.amount_paid, d.late_fee_applied];
        })
      ),
    },
    {
      title: "Expenses",
      desc: "All society expenses — CSV.",
      run: () => downloadCsv(
        "tscledger-expenses.csv",
        ["Date", "Category", "Description", "Amount (₹)"],
        (expenses ?? []).map((e) => [e.expense_date, EXPENSE_CATEGORY_LABELS[e.category], e.description, e.amount])
      ),
    },
    {
      title: "AGM report (print / PDF)",
      desc: "Summary + defaulter table, formatted for printing — use your browser's Save as PDF.",
      run: printPage,
    },
  ];

  return (
    <div className="space-y-5 print-area">
      <div className="no-print">
        <h1 className="text-xl font-extrabold text-slate-900">Export & reports</h1>
        <p className="text-sm text-slate-500">
          Data is never locked in — download the full ledger, defaulters list or AGM report any time.
        </p>

        <div className="mt-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {(cycles ?? []).slice(0, 5).map((c) => (
            <button
              key={c.id}
              onClick={() => setCycleId(c.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${cycleId === c.id ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}
            >
              {c.cycle_name}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3">
          {exports.map((e) => (
            <button key={e.title} onClick={e.run} className="card flex items-center justify-between p-4 text-left hover:border-emerald-300">
              <div>
                <p className="font-bold text-slate-800">{e.title}</p>
                <p className="text-sm text-slate-500">{e.desc}</p>
              </div>
              {e.title.includes("AGM") ? <Printer className="h-5 w-5 text-emerald-600" /> : <Download className="h-5 w-5 text-emerald-600" />}
            </button>
          ))}
        </div>
      </div>

      {/* ── printable AGM report ── */}
      <div id="agm-report" className="hidden print:block">
        <div className="border-b-2 border-slate-900 pb-3">
          <h1 className="text-2xl font-black">{society?.name ?? "Society Report"}</h1>
          <p className="text-sm">
            {society?.address}{society?.city ? `, ${society.city}` : ""} · Reg. {society?.registration_number ?? "—"}
          </p>
          <p className="text-sm">Generated on {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} via TSCLedger</p>
        </div>

        <h2 className="mt-4 text-lg font-bold">Collection summary — {cycle.cycle_name}</h2>
        <table className="mt-2 w-full border-collapse text-sm">
          <tbody>
            <tr><td className="border border-slate-400 px-2 py-1">Due date</td><td className="border border-slate-400 px-2 py-1">{fmtDate(cycle.due_date)}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Amount per flat</td><td className="border border-slate-400 px-2 py-1">{fmtINR(cycle.amount_per_flat)}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Total due</td><td className="border border-slate-400 px-2 py-1">{fmtINR(totalDue)}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Collected (verified)</td><td className="border border-slate-400 px-2 py-1">{fmtINR(totalPaid)} ({pct}%)</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Outstanding</td><td className="border border-slate-400 px-2 py-1">{fmtINR(totalDue - totalPaid)}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Defaulters</td><td className="border border-slate-400 px-2 py-1">{defaulters.length} flats</td></tr>
          </tbody>
        </table>

        <h2 className="mt-4 text-lg font-bold">Income vs expenses ({cycle.due_date.slice(0, 7)})</h2>
        <table className="mt-2 w-full border-collapse text-sm">
          <tbody>
            <tr><td className="border border-slate-400 px-2 py-1">Verified collections</td><td className="border border-slate-400 px-2 py-1">{fmtINR(cyclePayments.reduce((s, p) => s + p.amount, 0))}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1">Expenses</td><td className="border border-slate-400 px-2 py-1">{fmtINR(totalExpense)}</td></tr>
            <tr><td className="border border-slate-400 px-2 py-1 font-bold">Net surplus</td><td className="border border-slate-400 px-2 py-1 font-bold">{fmtINR(cyclePayments.reduce((s, p) => s + p.amount, 0) - totalExpense)}</td></tr>
          </tbody>
        </table>

        <h2 className="mt-4 text-lg font-bold">Defaulters — {cycle.cycle_name}</h2>
        <table className="mt-2 w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="border border-slate-400 px-2 py-1 text-left">Flat</th>
              <th className="border border-slate-400 px-2 py-1 text-left">Owner</th>
              <th className="border border-slate-400 px-2 py-1 text-left">Phone</th>
              <th className="border border-slate-400 px-2 py-1 text-right">Due</th>
              <th className="border border-slate-400 px-2 py-1 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {defaulters.map((d) => {
              const primary = (residents ?? []).find((r) => r.flat_id === d.flat_id && r.is_primary_contact);
              return (
                <tr key={d.id}>
                  <td className="border border-slate-400 px-2 py-1">{flatLabel(d)}</td>
                  <td className="border border-slate-400 px-2 py-1">{primary?.name ?? "—"}</td>
                  <td className="border border-slate-400 px-2 py-1">{primary?.phone ?? "—"}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right">{fmtINR(d.amount_due)}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right">{fmtINR(Math.max(0, d.amount_due - d.amount_paid))}</td>
                </tr>
              );
            })}
            {defaulters.length === 0 && (
              <tr><td colSpan={5} className="border border-slate-400 px-2 py-1 text-center">No defaulters 🎉</td></tr>
            )}
          </tbody>
        </table>

        <p className="mt-6 text-xs">
          Treasurer: {user?.name} · This report is generated from TSCLedger records. Payments marked &quot;verified&quot; only.
        </p>
      </div>

      <div className="no-print rounded-xl bg-slate-100 p-3 text-xs text-slate-500">
        💡 For the AGM report: tap &quot;AGM report&quot; above, then choose <b>Save as PDF</b> in the print dialog.
      </div>
      {node}
    </div>
  );
}
