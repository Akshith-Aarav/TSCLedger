"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, Modal, Spinner, StatusPill, useToast } from "@/components/ui";
import { LATE_FEE_LABELS, cls, fmtDate, fmtINR } from "@/lib/types";
import type { LateFeeType } from "@/lib/types";

function CreateCycleForm({ societyId, onDone }: { societyId: string; onDone: () => void }) {
  const { show } = useToast();
  const [name, setName] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 5).toISOString().slice(0, 10);
  });
  const [amount, setAmount] = useState("");
  const [lateFeeType, setLateFeeType] = useState<LateFeeType>("percent_per_week");
  const [lateFeeAmount, setLateFeeAmount] = useState("2");
  const [carryForward, setCarryForward] = useState(true);
  const [busy, setBusy] = useState(false);

  async function handleCreate() {
    if (!name.trim()) return show("Give the cycle a name, e.g. September 2026", "error");
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return show("Enter a valid amount per flat", "error");
    setBusy(true);
    try {
      await api.createCycle(societyId, {
        cycle_name: name.trim(),
        due_date: dueDate,
        amount_per_flat: amt,
        late_fee_type: lateFeeType,
        late_fee_amount: lateFeeType === "none" ? 0 : parseFloat(lateFeeAmount) || 0,
        carry_forward: carryForward,
      });
      show(`Cycle "${name.trim()}" created — dues generated for every flat ✅`);
      onDone();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not create cycle", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="label">Cycle name *</label>
        <input className="input" placeholder="e.g. September 2026" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Due date *</label>
          <input type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <div>
          <label className="label">Amount per flat (₹) *</label>
          <input className="input" inputMode="decimal" placeholder="2500" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
      </div>

      <div>
        <label className="label">Late fee rule</label>
        <select className="input" value={lateFeeType} onChange={(e) => setLateFeeType(e.target.value as LateFeeType)}>
          {Object.entries(LATE_FEE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        {lateFeeType !== "none" && (
          <div className="mt-2">
            <label className="label">{lateFeeType === "flat" ? "Fee amount (₹)" : "Rate (%)"}</label>
            <input className="input" inputMode="decimal" value={lateFeeAmount} onChange={(e) => setLateFeeAmount(e.target.value.replace(/[^\d.]/g, ""))} />
            <p className="mt-1 text-xs text-slate-500">
              {lateFeeType === "flat" && "Applied once when a flat is overdue."}
              {lateFeeType === "percent_per_day" && "Applied per day overdue, capped at the due amount."}
              {lateFeeType === "percent_per_week" && "Applied per week overdue, capped at the due amount."}
            </p>
          </div>
        )}
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-emerald-600" checked={carryForward} onChange={(e) => setCarryForward(e.target.checked)} />
        <span className="text-sm">
          <b className="text-slate-800">Carry forward unpaid dues</b>
          <span className="block text-slate-500">Unpaid balance (incl. late fees) from the previous cycle is added as an &quot;arrears&quot; line to each flat&apos;s new due.</span>
        </span>
      </label>

      <button className="btn-primary btn-lg w-full" onClick={handleCreate} disabled={busy}>
        {busy ? <Spinner className="h-5 w-5" /> : "Create cycle & generate dues"}
      </button>
    </div>
  );
}

export default function CyclesPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: cycles, loading, refetch } = useData(() => api.listCycles(sid ?? ""), [sid]);
  const { data: flatDues, refetch: refetchDues } = useData(() => api.listFlatDues(sid ?? ""), [sid]);
  const { data: flats } = useData(() => api.listFlats(sid ?? ""), [sid]);
  const [createOpen, setCreateOpen] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);

  async function handleApplyLateFee(cycleId: string) {
    setApplying(cycleId);
    try {
      const n = await api.applyLateFee(cycleId);
      show(n > 0 ? `Late fees applied to ${n} flat${n > 1 ? "s" : ""}` : "No overdue flats to update", "success");
      refetchDues();
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not apply late fees", "error");
    } finally {
      setApplying(null);
    }
  }

  async function handleClose(cycleId: string) {
    if (!confirm("Close this cycle? It will no longer accept new dues.")) return;
    try {
      await api.closeCycle(cycleId);
      show("Cycle closed");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not close cycle", "error");
    }
  }

  if (loading) return <LoadingBlock label="Loading cycles…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Due cycles</h1>
          <p className="text-sm text-slate-500">Each cycle generates a due for every active flat.</p>
        </div>
        <button className="btn-primary btn-lg" onClick={() => setCreateOpen(true)}>
          <Plus className="h-5 w-5" /> New cycle
        </button>
      </div>

      {!cycles || cycles.length === 0 ? (
        <EmptyState
          title="No due cycles yet"
          body="Create your first cycle — every active flat gets a due automatically."
          action={<button className="btn-primary btn-lg" onClick={() => setCreateOpen(true)}><Plus className="h-5 w-5" /> Create cycle</button>}
        />
      ) : (
        <div className="space-y-3">
          {cycles.map((c) => {
            const dues = (flatDues ?? []).filter((fd) => fd.due_cycle_id === c.id);
            const total = dues.reduce((s, d) => s + d.amount_due, 0);
            const paid = dues.reduce((s, d) => s + d.amount_paid, 0);
            const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
            const isOverdue = c.status === "open" && c.due_date < new Date().toISOString().slice(0, 10);
            return (
              <Link key={c.id} href={`/app/cycles/${c.id}`} className="card block p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900">
                      {c.cycle_name} {c.status === "closed" && <span className="badge ml-1 bg-slate-200 text-slate-600">Closed</span>}
                      {isOverdue && <span className="badge ml-1 bg-red-100 text-red-700">Overdue</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      Due {fmtDate(c.due_date)} · {fmtINR(c.amount_per_flat)}/flat · {LATE_FEE_LABELS[c.late_fee_type]}
                      {c.late_fee_type !== "none" && ` (${c.late_fee_amount}${c.late_fee_type === "flat" ? "₹" : "%"})`}
                    </p>
                  </div>
                  <StatusPill status={c.status} />
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs font-semibold text-slate-500">
                    <span>{fmtINR(paid)} of {fmtINR(total)} collected</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div className={cls("h-full rounded-full", pct >= 80 ? "bg-emerald-500" : pct > 0 ? "bg-amber-500" : "bg-red-400")} style={{ width: `${pct}%` }} />
                  </div>
                </div>
                {c.status === "open" && (
                  <div className="mt-3 flex gap-2" onClick={(e) => e.preventDefault()}>
                    <button
                      className="btn-secondary btn-sm flex-1"
                      onClick={() => handleApplyLateFee(c.id)}
                      disabled={applying === c.id}
                    >
                      <RefreshCw className={cls("h-4 w-4", applying === c.id && "animate-spin")} /> Apply late fees
                    </button>
                    <button className="btn-ghost btn-sm text-slate-500" onClick={() => handleClose(c.id)}>Close cycle</button>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a due cycle">
        {sid && (
          <CreateCycleForm
            societyId={sid}
            onDone={() => {
              setCreateOpen(false);
              refetch();
              refetchDues();
            }}
          />
        )}
      </Modal>
      {node}
    </div>
  );
}
