"use client";

import { useMemo, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, StatusPill, useToast } from "@/components/ui";
import { APP_URL } from "@/lib/config";
import { cls, flatLabel, fmtINR } from "@/lib/types";

export default function DefaultersPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: cycles } = useData(() => api.listCycles(sid ?? ""), [sid]);
  const { data: flatDues, loading } = useData(() => api.listFlatDues(sid ?? ""), [sid]);
  const { data: residents } = useData(() => api.listResidents(sid ?? ""), [sid]);
  const { data: flats } = useData(() => api.listFlats(sid ?? ""), [sid]);

  const [cycleId, setCycleId] = useState<string | "latest">("latest");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unpaid" | "partial">("all");

  const cycle = useMemo(() => {
    if (cycleId === "latest") return (cycles ?? [])[0] ?? null;
    return (cycles ?? []).find((c) => c.id === cycleId) ?? null;
  }, [cycles, cycleId]);

  const defaulters = useMemo(() => {
    if (!flatDues || !cycle) return [];
    return flatDues
      .filter((fd) => fd.due_cycle_id === cycle.id && fd.status !== "verified")
      .filter((fd) => statusFilter === "all" || fd.status === statusFilter)
      .filter((fd) => {
        if (!q.trim()) return true;
        const flat = flats?.find((f) => f.id === fd.flat_id);
        const res = residents?.find((r) => r.flat_id === fd.flat_id && r.is_primary_contact);
        const hay = `${flatLabel(flat)} ${res?.name ?? ""} ${res?.phone ?? ""}`.toLowerCase();
        return hay.includes(q.toLowerCase());
      })
      .sort((a, b) => (b.amount_due - b.amount_paid) - (a.amount_due - a.amount_paid));
  }, [flatDues, cycle, q, statusFilter, flats, residents]);

  if (loading) return <LoadingBlock label="Loading defaulters…" />;
  if (!cycle)
    return <EmptyState title="No cycles yet" body="Create a due cycle first — defaulters appear here automatically." />;

  const totalOutstanding = defaulters.reduce((s, d) => s + Math.max(0, d.amount_due - d.amount_paid), 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Defaulters</h1>
        <p className="text-sm text-slate-500">
          {cycle.cycle_name} · {defaulters.length} flat{defaulters.length !== 1 ? "s" : ""} owing {fmtINR(totalOutstanding)}
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {(cycles ?? []).slice(0, 4).map((c) => (
          <button
            key={c.id}
            onClick={() => setCycleId(cycleId === c.id ? "latest" : c.id)}
            className={cls(
              "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold",
              cycleId === c.id ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
            )}
          >
            {c.cycle_name}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input className="input !py-2.5" placeholder="Search flat / name / phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input !w-32 !py-2.5" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
          <option value="all">All</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
        </select>
      </div>

      {defaulters.length === 0 ? (
        <EmptyState title="No defaulters 🎉" body="Every flat is settled for this cycle." />
      ) : (
        <div className="card divide-y divide-slate-100">
          {defaulters.map((d) => {
            const flat = flats?.find((f) => f.id === d.flat_id);
            const primary = residents?.find((r) => r.flat_id === d.flat_id && r.is_primary_contact);
            const phone = primary?.phone;
            const waLink = phone
              ? `https://wa.me/91${phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Namaste ${primary?.name?.split(" ")[0] ?? "ji"}, this is a friendly reminder from ${user?.name ?? "the society"} (TSCLedger).\n\nYour maintenance of ${fmtINR(d.amount_due - d.amount_paid)} for ${cycle.cycle_name} (due ${cycle.due_date}) is pending. Please pay via UPI and upload the proof here: ${APP_URL}/app/pay\n\nThank you!`
                )}`
              : null;
            return (
              <div key={d.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="font-bold text-slate-800">{flatLabel(flat)}</p>
                  <p className="truncate text-xs text-slate-500">
                    {primary?.name}{primary?.phone ? ` · ${primary.phone}` : ""}
                    {d.late_fee_applied > 0 && <span className="font-semibold text-red-500"> · late fee {fmtINR(d.late_fee_applied)}</span>}
                  </p>
                  <span className="mt-1 inline-block"><StatusPill status={d.status} /></span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="text-base font-black text-red-600">{fmtINR(Math.max(0, d.amount_due - d.amount_paid))}</p>
                  {waLink && (
                    <a href={waLink} target="_blank" rel="noreferrer" className="btn-sm bg-green-500 !px-3 !py-2.5 !text-white hover:bg-green-600">
                      <MessageCircle className="h-4 w-4" /> Remind
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-500">
        💡 <b>Reminder</b>: the WhatsApp button opens a pre-written message for that flat — you send it
        from your own WhatsApp. Automated reminders (WhatsApp Business API) are planned for Phase 2.
      </p>
      {node}
    </div>
  );
}
