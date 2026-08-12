"use client";

import { useMemo, useState } from "react";
import { Download, ScrollText } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, StatusPill, useToast } from "@/components/ui";
import { downloadCsv } from "@/lib/download";
import { flatLabel, fmtDate, fmtDateTime, fmtINR } from "@/lib/types";

const ACTION_LABELS: Record<string, string> = {
  "cycle.created": "Due cycle created",
  "cycle.closed": "Due cycle closed",
  "late_fee.applied": "Late fees applied",
  "payment.verified": "Payment verified",
  "payment.rejected": "Payment rejected",
  "payment.submitted": "Payment submitted",
  "expense.created": "Expense added",
  "expense.deleted": "Expense deleted",
  "notice.created": "Notice posted",
  "notice.deleted": "Notice deleted",
  "resident.role_changed": "Role changed",
  "flat.created": "Flat added",
  "flat.active_changed": "Flat status changed",
  "society.created": "Society created",
};

export default function LedgerPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: payments, loading: payLoading } = useData(() => api.listPayments(sid ?? ""), [sid]);
  const { data: audit, loading: auditLoading } = useData(() => api.listAudit(sid ?? ""), [sid]);

  const [tab, setTab] = useState<"payments" | "audit">("payments");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filtered = useMemo(() => {
    const rows = tab === "payments" ? (payments ?? []) : (audit ?? []);
    return rows.filter((r: any) => {
      if (statusFilter !== "all" && r.status && r.status !== statusFilter) return false;
      const dateStr = r.payment_date ?? r.created_at?.slice(0, 10) ?? "";
      if (fromDate && dateStr < fromDate) return false;
      if (toDate && dateStr > toDate) return false;
      if (q.trim()) {
        const hay = `${r.flat_number ?? ""} ${r.block ?? ""} ${r.cycle_name ?? ""} ${r.actor_name ?? ""} ${r.action ?? ""} ${r.reference ?? ""} ${r.rejection_reason ?? ""}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [tab, payments, audit, q, statusFilter, fromDate, toDate]);

  function handleExportCsv() {
    if (tab === "payments") {
      downloadCsv(
        "payments-ledger.csv",
        ["Date", "Flat", "Cycle", "Amount (₹)", "Method", "Reference", "Status", "Submitted by", "Verified at", "Rejection reason"],
        (payments ?? []).map((p) => [
          p.payment_date, flatLabel(p), p.cycle_name ?? "", p.amount, p.payment_method.toUpperCase(),
          p.reference ?? "", p.status, p.submitter_name ?? "—", p.verified_at ? fmtDateTime(p.verified_at) : "—", p.rejection_reason ?? "",
        ])
      );
    } else {
      downloadCsv(
        "audit-log.csv",
        ["Timestamp", "Actor", "Action", "Entity", "Entity ID", "Details"],
        (audit ?? []).map((a) => [
          new Date(a.created_at).toISOString(), a.actor_name ?? "—", ACTION_LABELS[a.action] ?? a.action,
          a.entity_type, a.entity_id ?? "", a.details ? JSON.stringify(a.details) : "",
        ])
      );
    }
    show("CSV downloaded");
  }

  if (payLoading || auditLoading) return <LoadingBlock label="Loading ledger…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Ledger & audit</h1>
          <p className="text-sm text-slate-500">Every payment and change, timestamped. This resolves &quot;I paid, you didn&apos;t record it&quot; disputes.</p>
        </div>
        <button className="btn-secondary btn-sm" onClick={handleExportCsv}><Download className="h-4 w-4" /> CSV</button>
      </div>

      <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
        <button
          onClick={() => setTab("payments")}
          className={`flex-1 rounded-lg py-2 text-sm font-semibold ${tab === "payments" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}
        >
          Payments ({payments?.length ?? 0})
        </button>
        <button
          onClick={() => setTab("audit")}
          className={`flex-1 rounded-lg py-2 text-sm font-semibold ${tab === "audit" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}
        >
          Audit log ({audit?.length ?? 0})
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input className="input !w-full !py-2.5 sm:!w-48" placeholder="Search flat / name…" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === "payments" && (
          <select className="input !w-auto !py-2.5" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending_verification">Pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        )}
        <input type="date" className="input !w-auto !py-2.5" value={fromDate} onChange={(e) => setFromDate(e.target.value)} title="From date" />
        <input type="date" className="input !w-auto !py-2.5" value={toDate} onChange={(e) => setToDate(e.target.value)} title="To date" />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Nothing matches" body="Try changing the filters." />
      ) : tab === "payments" ? (
        <div className="card divide-y divide-slate-100">
          {filtered.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-bold text-slate-800">
                  {fmtINR(p.amount)} <span className="text-xs font-normal text-slate-400">· {flatLabel(p)}</span>
                </p>
                <p className="truncate text-xs text-slate-500">
                  {fmtDate(p.payment_date)} · {p.cycle_name} · {p.payment_method.toUpperCase()}
                  {p.reference && ` · ${p.reference}`} · by {p.submitter_name ?? "—"}
                </p>
                {p.status === "rejected" && p.rejection_reason && (
                  <p className="mt-1 text-xs text-red-600">Rejected: {p.rejection_reason}</p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <StatusPill status={p.status} />
                {p.verified_at && <p className="mt-1 text-[10px] text-slate-400">verified {fmtDateTime(p.verified_at)}</p>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card divide-y divide-slate-100">
          {filtered.map((a: any) => (
            <div key={a.id} className="flex items-start gap-3 px-4 py-3">
              <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">
                  {ACTION_LABELS[a.action] ?? a.action}
                  {a.details?.amount && <span className="ml-1 text-slate-500">· {fmtINR(a.details.amount)}</span>}
                  {a.details?.cycle_name && <span className="ml-1 text-slate-500">· {a.details.cycle_name}</span>}
                </p>
                <p className="text-xs text-slate-500">
                  {a.actor_name ?? "System"} · {fmtDateTime(a.created_at)}
                  {a.entity_type !== "audit_log" && ` · ${a.entity_type}`}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
      {node}
    </div>
  );
}
