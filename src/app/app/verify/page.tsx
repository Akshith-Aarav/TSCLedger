"use client";

import { useMemo, useState } from "react";
import { Check, Eye, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, Modal, StatusPill, useToast } from "@/components/ui";
import { flatLabel, fmtDate, fmtDateTime, fmtINR } from "@/lib/types";
import type { Payment } from "@/lib/types";

export default function VerifyPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: payments, loading, refetch } = useData(() => api.listPayments(sid ?? ""), [sid]);

  const [filter, setFilter] = useState<"all" | "pending_verification" | "verified" | "rejected">("pending_verification");
  const [viewing, setViewing] = useState<Payment | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => (payments ?? []).filter((p) => filter === "all" || p.status === filter), [payments, filter]);
  const pendingCount = (payments ?? []).filter((p) => p.status === "pending_verification").length;

  async function handleVerify(id: string, approve: boolean) {
    setBusy(true);
    try {
      await api.verifyPayment(id, approve, approve ? undefined : rejectReason.trim() || "Proof not acceptable");
      show(approve ? "Payment verified ✅" : "Payment rejected", approve ? "success" : "error");
      setViewing(null);
      setRejecting(null);
      setRejectReason("");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Action failed", "error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingBlock label="Loading payment queue…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Verify payments</h1>
          <p className="text-sm text-slate-500">
            {pendingCount > 0 ? `${pendingCount} proof${pendingCount > 1 ? "s" : ""} waiting for you` : "All caught up 🎉"}
          </p>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {([
          ["pending_verification", `Pending (${pendingCount})`],
          ["verified", "Verified"],
          ["rejected", "Rejected"],
          ["all", "All"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`whitespace-nowrap flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
              filter === key ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="Nothing here" body={filter === "pending_verification" ? "No pending proofs. New submissions from residents will appear here." : "No payments in this view."} />
      ) : (
        <div className="space-y-3">
          {rows.map((p) => (
            <div key={p.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-base font-bold text-slate-900">{fmtINR(p.amount)}</p>
                    <StatusPill status={p.status} />
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">
                    <span className="font-semibold">{flatLabel(p)}</span> · {p.cycle_name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {fmtDate(p.payment_date)} · {p.payment_method.toUpperCase()}
                    {p.reference && ` · ${p.reference}`} · by {p.submitter_name ?? "Treasurer (manual entry)"}
                  </p>
                  {p.status === "rejected" && p.rejection_reason && (
                    <p className="mt-1 rounded-lg bg-red-50 px-2 py-1 text-xs font-medium text-red-700">Rejected: {p.rejection_reason}</p>
                  )}
                </div>
                {p.status === "pending_verification" && (
                  <div className="flex shrink-0 gap-2">
                    <button className="btn-primary btn-sm !px-3 !py-2.5" onClick={() => handleVerify(p.id, true)} disabled={busy}>
                      <Check className="h-4 w-4" /> Verify
                    </button>
                    <button className="btn-sm border border-red-200 bg-white !px-3 !py-2.5 text-red-600 hover:bg-red-50" onClick={() => setRejecting(p.id)} disabled={busy}>
                      <X className="h-4 w-4" />
                    </button>
                    {p.proof_file_url && (
                      <button className="btn-secondary btn-sm !px-3 !py-2.5" onClick={() => setViewing(p)}>
                        <Eye className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
                {p.status !== "pending_verification" && (
                  <p className="shrink-0 text-xs text-slate-400">{fmtDateTime(p.verified_at)}</p>
                )}
              </div>
              {p.notes && <p className="mt-2 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-500">Note: {p.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {/* proof viewer modal */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={`Proof — ${viewing ? flatLabel(viewing) : ""}`}>
        {viewing?.proof_file_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={viewing.proof_file_url} alt="Payment proof" className="w-full rounded-xl border border-slate-200" />
        )}
        <div className="mt-4 flex gap-2">
          {viewing?.status === "pending_verification" && (
            <>
              <button className="btn-primary btn-lg flex-1" onClick={() => viewing && handleVerify(viewing.id, true)} disabled={busy}>
                <Check className="h-5 w-5" /> Verify
              </button>
              <button className="btn-lg flex-1 border border-red-200 bg-white !text-red-600 hover:bg-red-50" onClick={() => setRejecting(viewing.id)}>
                <X className="h-5 w-5" /> Reject
              </button>
            </>
          )}
        </div>
      </Modal>

      {/* reject modal */}
      <Modal open={!!rejecting} onClose={() => { setRejecting(null); setRejectReason(""); }} title="Reject this payment?">
        <p className="text-sm text-slate-600">
          The resident will see the reason. Be specific — e.g. <i>&quot;screenshot not clear&quot;</i> or <i>&quot;amount mismatch&quot;</i>.
        </p>
        <textarea
          className="input mt-3 min-h-24"
          placeholder="Reason for rejection (shown to the resident)"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
        <div className="mt-4 flex gap-2">
          <button className="btn-secondary btn-lg flex-1" onClick={() => { setRejecting(null); setRejectReason(""); }}>Cancel</button>
          <button className="btn-danger btn-lg flex-1" onClick={() => rejecting && handleVerify(rejecting, false)} disabled={busy}>
            Reject payment
          </button>
        </div>
      </Modal>
      {node}
    </div>
  );
}
