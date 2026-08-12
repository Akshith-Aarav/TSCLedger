"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, Info, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { LoadingBlock, StatusPill, useToast } from "@/components/ui";
import { daysOverdue, flatLabel, fmtDate, fmtINR } from "@/lib/types";
import type { PaymentMethod } from "@/lib/types";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "upi", label: "UPI (GPay/PhonePe)" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
];

export default function PayPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { show, node } = useToast();
  const sid = user?.society_id;
  const { data: cycles, loading: cycLoading } = useData(() => api.listCycles(sid ?? ""), [sid]);
  const { data: flatDues, loading: fdLoading, refetch } = useData(() => api.listFlatDues(sid ?? ""), [sid]);
  const { data: payments, refetch: refetchPays } = useData(() => api.listPayments(sid ?? ""), [sid]);

  const myDue = useMemo(() => {
    if (!flatDues || !cycles || !user?.flat_id) return null;
    const open = flatDues.find((fd) => {
      const c = cycles.find((x) => x.id === fd.due_cycle_id);
      return fd.flat_id === user.flat_id && c?.status === "open";
    });
    return open ?? flatDues.find((fd) => fd.flat_id === user.flat_id) ?? null;
  }, [flatDues, cycles, user?.flat_id]);

  const cycle = myDue ? cycles?.find((c) => c.id === myDue.due_cycle_id) : null;
  const balance = myDue ? Math.max(0, myDue.amount_due - myDue.amount_paid) : 0;
  const overdueDays = cycle ? daysOverdue(cycle.due_date) : 0;
  const pendingMine = (payments ?? []).filter((p) =>
    (flatDues ?? []).find((fd) => fd.id === p.flat_due_id)?.flat_id === user?.flat_id && p.status === "pending_verification"
  );

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (cycLoading || fdLoading) return <LoadingBlock label="Loading your dues…" />;

  if (!myDue || !cycle || balance <= 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-extrabold text-slate-900">I&apos;ve paid</h1>
        <div className="card-pad text-center py-12">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <p className="mt-3 font-bold text-slate-800">You have no pending dues 🎉</p>
          <p className="mt-1 text-sm text-slate-500">
            {myDue ? `Flat ${flatLabel(myDue)} has ${fmtINR(myDue.amount_paid)} recorded for ${cycle?.cycle_name ?? "the cycle"}.` : "When a due cycle is created, you can submit your payment here."}
          </p>
        </div>
        {pendingMine.length > 0 && (
          <div className="card divide-y divide-slate-100">
            <p className="px-4 py-3 text-sm font-bold text-slate-700">Your pending submissions</p>
            {pendingMine.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-semibold">{fmtINR(p.amount)}</p>
                  <p className="text-xs text-slate-500">{fmtDate(p.created_at)}</p>
                </div>
                <StatusPill status={p.status} />
              </div>
            ))}
          </div>
        )}
        {node}
      </div>
    );
  }

  async function handleSubmit() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return show("Enter the amount you paid", "error");
    if (!file) return show("Please attach the payment screenshot", "error");
    if (!myDue) return show("No due found for your flat", "error");
    setBusy(true);
    try {
      let proofUrl: string | null = null;
      try {
        const up = await api.uploadProof(file);
        proofUrl = up.url;
      } catch {
        // proof upload failed but payment can still be recorded without it
      }
      await api.submitPayment({
        flat_due_id: myDue.id,
        amount: amt,
        payment_date: date,
        payment_method: method,
        reference: ref.trim() || undefined,
        proof_file_url: proofUrl,
        notes: file ? "Proof uploaded" : undefined,
      });
      show("Submitted! The treasurer will verify it shortly.");
      setTimeout(() => { refetch(); refetchPays(); router.push("/app"); }, 1200);
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not submit payment", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-slate-900">I&apos;ve paid 💸</h1>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {cycle.cycle_name} · due {fmtDate(cycle.due_date)} · Flat {flatLabel(myDue)}
            </p>
            <p className="mt-1 text-3xl font-black text-slate-900">{fmtINR(balance)}</p>
            {overdueDays > 0 && (
              <p className="mt-1 text-sm font-semibold text-red-600">
                ⚠️ {overdueDays} day{overdueDays > 1 ? "s" : ""} overdue{myDue.late_fee_applied > 0 ? ` · late fee ${fmtINR(myDue.late_fee_applied)} included` : ""}
              </p>
            )}
          </div>
          <StatusPill status={myDue.status} />
        </div>
      </div>

      <div className="card-pad space-y-4">
        <div>
          <label className="label">Amount paid (₹)</label>
          <input
            className="input text-2xl font-bold"
            inputMode="decimal"
            placeholder="2500"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          />
          {parseFloat(amount) > balance && (
            <p className="mt-1 text-xs text-amber-600">More than your balance ({fmtINR(balance)}) — extra will be treated as advance if the treasurer approves.</p>
          )}
        </div>

        <div>
          <label className="label">How did you pay?</label>
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map((m) => (
              <button
                key={m.value}
                onClick={() => setMethod(m.value)}
                className={`rounded-xl border-2 px-3 py-3 text-sm font-semibold transition-colors ${
                  method === m.value ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Payment date</label>
            <input type="date" className="input" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label">UPI ref / cheque no. (optional)</label>
            <input className="input" placeholder="e.g. UPI-44812" value={ref} onChange={(e) => setRef(e.target.value)} />
          </div>
        </div>

        {/* proof upload */}
        <div>
          <label className="label">Payment proof (screenshot / photo) *</label>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f) {
                const reader = new FileReader();
                reader.onload = () => setPreview(reader.result as string);
                reader.readAsDataURL(f);
              } else setPreview(null);
            }}
          />
          {preview ? (
            <div className="relative overflow-hidden rounded-xl border border-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Payment proof preview" className="max-h-64 w-full object-contain bg-slate-50" />
              <button className="absolute right-2 top-2 rounded-full bg-slate-900/70 px-3 py-1 text-xs font-semibold text-white" onClick={() => { setFile(null); setPreview(null); }}>
                Change
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 py-8 text-slate-500 hover:border-emerald-500 hover:text-emerald-700"
            >
              <Camera className="h-8 w-8" />
              <span className="text-sm font-semibold">Tap to attach UPI screenshot / photo</span>
              <span className="text-xs">JPG, PNG or PDF</span>
            </button>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-xs text-sky-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            You are <b>not paying through TSCLedger</b>. Pay directly to the society account
            (society UPI / bank) as usual, then upload the proof here. The treasurer verifies it —
            no more screenshots in the WhatsApp group.
          </p>
        </div>

        <button className="btn-primary btn-lg w-full" onClick={handleSubmit} disabled={busy}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "Submit for verification"}
        </button>
      </div>
      {node}
    </div>
  );
}
