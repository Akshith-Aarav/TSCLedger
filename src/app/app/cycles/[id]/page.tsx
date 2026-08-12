"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, ErrorBlock, LoadingBlock, StatusPill } from "@/components/ui";
import { LATE_FEE_LABELS, cls, flatLabel, fmtDate, fmtINR } from "@/lib/types";

export default function CycleDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const sid = user?.society_id;
  const { data: cycles, loading: cycLoading } = useData(() => api.listCycles(sid ?? ""), [sid]);
  const { data: flatDues, loading: fdLoading } = useData(() => api.listFlatDues(sid ?? ""), [sid]);
  const { data: residents } = useData(() => api.listResidents(sid ?? ""), [sid]);

  const cycle = (cycles ?? []).find((c) => c.id === params.id);
  const dues = (flatDues ?? []).filter((fd) => fd.due_cycle_id === params.id);

  if (cycLoading || fdLoading) return <LoadingBlock label="Loading cycle…" />;
  if (!cycle) return <ErrorBlock message="Cycle not found" onRetry={() => {}} />;

  const total = dues.reduce((s, d) => s + d.amount_due, 0);
  const paid = dues.reduce((s, d) => s + d.amount_paid, 0);
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
  const defaulters = dues.filter((d) => d.status !== "verified");

  return (
    <div className="space-y-5">
      <Link href="/app/cycles" className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
        <ArrowLeft className="h-4 w-4" /> All cycles
      </Link>

      <div className="card-pad">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold text-slate-900">{cycle.cycle_name}</h1>
          <StatusPill status={cycle.status} />
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Due {fmtDate(cycle.due_date)} · {fmtINR(cycle.amount_per_flat)} per flat · {LATE_FEE_LABELS[cycle.late_fee_type]}
          {cycle.late_fee_type !== "none" && ` (${cycle.late_fee_amount}${cycle.late_fee_type === "flat" ? "₹" : "%"})`}
          {cycle.notes && <span className="block italic">“{cycle.notes}”</span>}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-500">Total due</p>
            <p className="text-lg font-black text-slate-900">{fmtINR(total)}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="text-xs font-semibold text-emerald-700">Collected</p>
            <p className="text-lg font-black text-emerald-800">{fmtINR(paid)}</p>
          </div>
          <div className={cls("rounded-xl p-3", defaulters.length > 0 ? "bg-red-50" : "bg-slate-50")}>
            <p className="text-xs font-semibold text-slate-500">Defaulters</p>
            <p className="text-lg font-black text-slate-900">{defaulters.length}</p>
          </div>
        </div>
        <div className="mt-3 h-2.5 rounded-full bg-slate-100">
          <div className={cls("h-full rounded-full", pct >= 80 ? "bg-emerald-500" : "bg-amber-500")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-right text-xs font-semibold text-slate-500">{pct}% collected</p>
      </div>

      {dues.length === 0 ? (
        <EmptyState title="No dues in this cycle" body="Active flats are listed here when the cycle is created." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="table-th">Flat</th>
                <th className="table-th">Owner</th>
                <th className="table-th text-right">Due</th>
                <th className="table-th text-right">Paid</th>
                <th className="table-th text-right">Balance</th>
                <th className="table-th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dues.map((d) => {
                const primary = residents?.find((r) => r.flat_id === d.flat_id && r.is_primary_contact);
                const bal = Math.max(0, d.amount_due - d.amount_paid);
                return (
                  <tr key={d.id} className={cls(d.status !== "verified" && "bg-red-50/40")}>
                    <td className="table-td font-bold">{flatLabel(d)}</td>
                    <td className="table-td text-slate-600">{primary?.name ?? "—"}</td>
                    <td className="table-td text-right">
                      {fmtINR(d.amount_due)}
                      {d.arrear_amount > 0 && <span className="block text-[10px] text-amber-600">incl. arrears {fmtINR(d.arrear_amount)}</span>}
                      {d.late_fee_applied > 0 && <span className="block text-[10px] text-red-500">late fee {fmtINR(d.late_fee_applied)}</span>}
                    </td>
                    <td className="table-td text-right text-emerald-700">{d.amount_paid > 0 ? fmtINR(d.amount_paid) : "—"}</td>
                    <td className={cls("table-td text-right font-bold", bal > 0 ? "text-red-600" : "text-slate-400")}>{bal > 0 ? fmtINR(bal) : "—"}</td>
                    <td className="table-td"><StatusPill status={d.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
