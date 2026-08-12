"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, BadgeCheck, Bell, CircleDollarSign, Clock,
  FileSpreadsheet, ShieldCheck, TrendingUp, Users, Wallet,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, ErrorBlock, LoadingBlock, StatusPill, useToast } from "@/components/ui";
import { StatCard } from "@/components/stat-card";
import {
  DUE_STATUS_LABELS, PAYMENT_STATUS_LABELS, cls, daysOverdue, flatLabel, fmtDate, fmtINR,
} from "@/lib/types";
import type { FlatDue, Payment, Resident } from "@/lib/types";

function SectionTitle({ children, href, linkLabel }: { children: React.ReactNode; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-base font-bold text-slate-900">{children}</h2>
      {href && (
        <Link href={href} className="flex items-center gap-0.5 text-sm font-semibold text-emerald-700">
          {linkLabel ?? "View all"} <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RESIDENT DASHBOARD
// ─────────────────────────────────────────────────────────────────────────────
function ResidentDashboard({ societyId, resident }: { societyId: string; resident: Resident }) {
  const { data: cycles, loading: cycLoading } = useData(() => api.listCycles(societyId), [societyId]);
  const { data: flatDues, loading: fdLoading, refetch: refetchDues } = useData(() => api.listFlatDues(societyId), [societyId]);
  const { data: payments, loading: payLoading, refetch: refetchPays } = useData(() => api.listPayments(societyId), [societyId]);
  const { data: notices } = useData(() => api.listNotices(societyId), [societyId]);

  const myDues = useMemo(
    () => (flatDues ?? []).filter((fd) => fd.flat_id === resident.flat_id),
    [flatDues, resident.flat_id]
  );
  const currentDue = useMemo(() => {
    const open = myDues.find((fd) => {
      const cycle = (cycles ?? []).find((c) => c.id === fd.due_cycle_id);
      return cycle?.status === "open";
    });
    return open ?? myDues[0] ?? null;
  }, [myDues, cycles]);

  const currentCycle = currentDue ? (cycles ?? []).find((c) => c.id === currentDue.due_cycle_id) : null;
  const myPayments = useMemo(
    () => (payments ?? []).filter((p) => (flatDues ?? []).find((fd) => fd.id === p.flat_due_id)?.flat_id === resident.flat_id),
    [payments, flatDues, resident.flat_id]
  );
  const pendingPayments = myPayments.filter((p) => p.status === "pending_verification");

  // society-wide collection % (no individual data exposed)
  const allDues = flatDues ?? [];
  const totalDue = allDues.reduce((s, d) => s + d.amount_due, 0);
  const totalPaid = allDues.reduce((s, d) => s + d.amount_paid, 0);
  const pct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  const overdue = currentDue && currentCycle ? daysOverdue(currentCycle.due_date) : 0;
  const balance = currentDue ? currentDue.amount_due - currentDue.amount_paid : 0;

  if (cycLoading || fdLoading || payLoading) return <LoadingBlock label="Loading your dues…" />;
  if (!currentDue || !currentCycle)
    return (
      <EmptyState
        title="No due yet for your flat"
        body="When your treasurer creates the next maintenance cycle, your dues will show up here."
      />
    );

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Namaste, {resident.name.split(" ")[0]} 👋</h1>
        <p className="text-sm text-slate-500">
          Flat {flatLabel({ flat_number: currentDue.flat_number, block: currentDue.block })} · {currentCycle.cycle_name}
        </p>
      </div>

      {/* Current due — large and unambiguous */}
      <div
        className={cls(
          "rounded-3xl p-6 text-white shadow-lg",
          balance > 0 && overdue > 0 ? "bg-gradient-to-b from-red-600 to-red-800" : "bg-gradient-to-b from-emerald-600 to-emerald-800"
        )}
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-white/80">
            {currentCycle.cycle_name} · due {fmtDate(currentCycle.due_date)}
          </p>
          <StatusPill status={currentDue.status} />
        </div>
        <p className="mt-3 text-5xl font-black tracking-tight">{fmtINR(balance)}</p>
        <p className="mt-1 text-sm text-white/80">
          {currentDue.amount_paid > 0 ? `paid ${fmtINR(currentDue.amount_paid)} of ${fmtINR(currentDue.amount_due)}` : `of ${fmtINR(currentDue.amount_due)}`}
          {currentDue.arrear_amount > 0 && <span className="ml-1 font-semibold text-amber-300">(incl. arrears {fmtINR(currentDue.arrear_amount)})</span>}
        </p>

        {balance > 0 && overdue > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">
            <AlertTriangle className="h-4 w-4" /> {overdue} day{overdue > 1 ? "s" : ""} overdue
            {currentDue.late_fee_applied > 0 && ` · late fee ${fmtINR(currentDue.late_fee_applied)} applied`}
          </div>
        )}
        {balance <= 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">
            <BadgeCheck className="h-4 w-4" /> All settled for this cycle. Thank you!
          </div>
        )}

        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-white transition-all"
            style={{ width: `${Math.min(100, Math.round((currentDue.amount_paid / Math.max(1, currentDue.amount_due)) * 100))}%` }}
          />
        </div>

        <Link href="/app/pay" className="btn-lg mt-5 w-full bg-white !text-emerald-900 hover:bg-emerald-50">
          <CircleDollarSign className="h-5 w-5" /> I&apos;ve paid — upload proof
        </Link>
      </div>

      {/* Pending verification banner */}
      {pendingPayments.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <Clock className="h-6 w-6 shrink-0 text-amber-600" />
          <div className="text-sm">
            <p className="font-bold text-amber-900">{pendingPayments.length} payment{pendingPayments.length > 1 ? "s" : ""} waiting for the treasurer to verify</p>
            <p className="text-amber-700">Once verified, it will reflect in your dues automatically.</p>
          </div>
        </div>
      )}

      {/* Payment history */}
      <div>
        <SectionTitle>Payment history</SectionTitle>
        {myPayments.length === 0 ? (
          <p className="card-pad text-sm text-slate-500">No payments recorded yet for this flat.</p>
        ) : (
          <div className="card divide-y divide-slate-100">
            {myPayments.slice(0, 8).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-semibold text-slate-800">{fmtINR(p.amount)} <span className="text-xs font-normal text-slate-400">· {p.cycle_name}</span></p>
                  <p className="text-xs text-slate-500">{fmtDate(p.payment_date)} · {p.payment_method.toUpperCase()}</p>
                </div>
                <StatusPill status={p.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Society-wide collection % + notices */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card-pad">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <TrendingUp className="h-4 w-4 text-emerald-600" /> Society collection
          </div>
          <p className="mt-1 text-3xl font-black text-slate-900">{pct}%</p>
          <p className="text-xs text-slate-500">{fmtINR(totalPaid)} of {fmtINR(totalDue)} collected this cycle</p>
        </div>
        <Link href="/app/notices" className="card-pad block">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <Bell className="h-4 w-4 text-emerald-600" /> Notices
          </div>
          {(notices ?? []).slice(0, 2).map((n) => (
            <p key={n.id} className="mt-1 truncate text-sm text-slate-600">
              {n.pinned && "📌 "}{n.title}
            </p>
          ))}
          {(notices ?? []).length === 0 && <p className="mt-1 text-sm text-slate-400">No notices yet.</p>}
        </Link>
      </div>

      {/* refresh helper after actions elsewhere */}
      <button className="btn-ghost btn-sm w-full text-slate-400" onClick={() => { refetchDues(); refetchPays(); }}>
        Refresh
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TREASURER / COMMITTEE DASHBOARD
// ─────────────────────────────────────────────────────────────────────────────
function TreasurerDashboard({ societyId, resident }: { societyId: string; resident: Resident }) {
  const { show, node } = useToast();
  const isTreasurer = resident.role === "treasurer";
  const { data: cycles, loading: cycLoading } = useData(() => api.listCycles(societyId), [societyId]);
  const { data: flatDues, loading: fdLoading, refetch: refetchDues } = useData(() => api.listFlatDues(societyId), [societyId]);
  const { data: payments, loading: payLoading } = useData(() => api.listPayments(societyId), [societyId]);
  const { data: expenses } = useData(() => api.listExpenses(societyId), [societyId]);
  const { data: notices } = useData(() => api.listNotices(societyId), [societyId]);

  const [selectedCycleId, setSelectedCycleId] = useState<string | "all">("all");

  const selectedCycle = useMemo(() => {
    if (selectedCycleId === "all") {
      return (cycles ?? []).find((c) => c.status === "open") ?? (cycles ?? [])[0] ?? null;
    }
    return (cycles ?? []).find((c) => c.id === selectedCycleId) ?? null;
  }, [cycles, selectedCycleId]);

  const cycleDues = useMemo(
    () => (flatDues ?? []).filter((fd) => fd.due_cycle_id === selectedCycle?.id),
    [flatDues, selectedCycle]
  );

  const totalDue = cycleDues.reduce((s, d) => s + d.amount_due, 0);
  const totalPaid = cycleDues.reduce((s, d) => s + d.amount_paid, 0);
  const outstanding = totalDue - totalPaid;
  const pct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;
  const defaulters = cycleDues.filter((d) => d.status !== "verified");
  const pendingProofs = (payments ?? []).filter((p) => p.status === "pending_verification");

  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthIncome = (payments ?? [])
    .filter((p) => p.status === "verified" && p.payment_date.startsWith(thisMonth))
    .reduce((s, p) => s + p.amount, 0);
  const monthExpense = (expenses ?? [])
    .filter((e) => e.expense_date.startsWith(thisMonth))
    .reduce((s, e) => s + e.amount, 0);

  const maxExpense = Math.max(...(expenses ?? []).map((e) => e.amount), 1);
  const byCategory = (expenses ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] ?? 0) + e.amount;
    return acc;
  }, {});

  if (cycLoading || fdLoading || payLoading) return <LoadingBlock label="Loading dashboard…" />;
  if (!selectedCycle) {
    return (
      <EmptyState
        title="No due cycles yet"
        body="Create your first maintenance cycle and every flat will get a due automatically."
        action={<Link href="/app/cycles" className="btn-primary btn-lg">Create a due cycle</Link>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Namaste, {resident.name.split(" ")[0]} 👋</h1>
          <p className="text-sm text-slate-500">{selectedCycle.cycle_name} collection summary</p>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {(cycles ?? []).slice(0, 4).map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCycleId(selectedCycleId === c.id ? "all" : c.id)}
              className={cls(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold",
                selectedCycleId === c.id ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
              )}
            >
              {c.cycle_name}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total due" value={fmtINR(totalDue)} icon={<Wallet className="h-4 w-4 text-slate-400" />} />
        <StatCard label="Collected" value={fmtINR(totalPaid)} tone={pct >= 80 ? "good" : "warn"} icon={<BadgeCheck className="h-4 w-4 text-emerald-500" />} />
        <StatCard label="Collected" value={`${pct}%`} sub={`of ${fmtINR(totalDue)}`} tone={pct >= 80 ? "good" : "warn"} icon={<TrendingUp className="h-4 w-4 text-emerald-500" />} />
        <StatCard
          label="Defaulters"
          value={String(defaulters.length)}
          tone={defaulters.length === 0 ? "good" : defaulters.length > 3 ? "bad" : "warn"}
          icon={<AlertTriangle className="h-4 w-4 text-red-500" />}
        />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3">
        <Link href="/app/verify" className={cls("btn-lg", pendingProofs.length > 0 ? "btn-primary" : "btn-secondary")}>
          <ShieldCheck className="h-5 w-5" />
          Verify proofs{pendingProofs.length > 0 ? ` (${pendingProofs.length})` : ""}
        </Link>
        <Link href="/app/cycles" className="btn-secondary btn-lg">
          <FileSpreadsheet className="h-5 w-5" /> New cycle
        </Link>
        {isTreasurer && (
          <>
            <Link href="/app/expenses" className="btn-secondary btn-lg">
              <CircleDollarSign className="h-5 w-5" /> Add expense
            </Link>
            <Link href="/app/export" className="btn-secondary btn-lg">
              <Users className="h-5 w-5" /> Export
            </Link>
          </>
        )}
      </div>

      {/* Defaulter list */}
      <div>
        <SectionTitle href="/app/defaulters" linkLabel="View all defaulters">Defaulters — {selectedCycle.cycle_name}</SectionTitle>
        {defaulters.length === 0 ? (
          <p className="card-pad text-sm text-slate-500">🎉 Everyone has paid for this cycle!</p>
        ) : (
          <div className="card divide-y divide-slate-100">
            {defaulters.slice(0, 5).map((d) => (
              <div key={d.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-semibold text-slate-800">{flatLabel(d)}</p>
                  <p className="text-xs text-slate-500">{DUE_STATUS_LABELS[d.status]}{d.late_fee_applied > 0 && ` · late fee ${fmtINR(d.late_fee_applied)}`}</p>
                </div>
                <p className={cls("font-bold", d.amount_due - d.amount_paid > 0 ? "text-red-600" : "text-emerald-600")}>
                  {fmtINR(Math.max(0, d.amount_due - d.amount_paid))}
                </p>
              </div>
            ))}
            {defaulters.length > 5 && (
              <Link href="/app/defaulters" className="block px-4 py-3 text-center text-sm font-semibold text-emerald-700">
                +{defaulters.length - 5} more defaulters →
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Income vs expense */}
      <div>
        <SectionTitle href="/app/expenses" linkLabel="Manage expenses">Income vs expenses — {new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</SectionTitle>
        <div className="card-pad">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-xs font-semibold text-emerald-700">Income (verified)</p>
              <p className="text-xl font-black text-emerald-800">{fmtINR(monthIncome)}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3">
              <p className="text-xs font-semibold text-red-600">Expenses</p>
              <p className="text-xl font-black text-red-700">{fmtINR(monthExpense)}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm">
            <span className="font-semibold text-slate-600">Net surplus</span>
            <span className={cls("font-black", monthIncome - monthExpense >= 0 ? "text-emerald-700" : "text-red-600")}>
              {fmtINR(monthIncome - monthExpense)}
            </span>
          </div>
          {Object.keys(byCategory).length > 0 && (
            <div className="mt-4">
              {Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
                <div key={cat} className="mb-2">
                  <div className="flex justify-between text-xs font-semibold text-slate-600">
                    <span className="capitalize">{cat}</span>
                    <span>{fmtINR(amt)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(amt / maxExpense) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Notices preview */}
      <div>
        <SectionTitle href="/app/notices" linkLabel="All notices">Notices</SectionTitle>
        <div className="space-y-2">
          {(notices ?? []).slice(0, 2).map((n) => (
            <Link key={n.id} href="/app/notices" className="card block px-4 py-3">
              <p className="font-semibold text-slate-800">{n.pinned && "📌 "}{n.title}</p>
              <p className="text-xs text-slate-500">{fmtDate(n.created_at)}</p>
            </Link>
          ))}
          {(notices ?? []).length === 0 && <p className="card-pad text-sm text-slate-500">No notices yet.</p>}
        </div>
      </div>

      <button className="btn-ghost btn-sm w-full text-slate-400" onClick={() => { refetchDues(); }}>
        Refresh
      </button>
      {node}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function AppPage() {
  const { user, loading } = useAuth();
  const { data: societies } = useData(() => api.listSocieties(), []);

  if (loading) return <LoadingBlock label="Loading…" />;

  if (!user || !user.society_id) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-10">
        <div className="card-pad text-center">
          <p className="text-lg font-bold text-slate-800">You're not part of a society yet.</p>
          <p className="mt-1 text-sm text-slate-500">
            Your treasurer adds flats and residents during onboarding. Ask them to add your flat.
          </p>
          <Link href="/onboarding" className="btn-primary btn-lg mt-5">
            Create my society (become treasurer)
          </Link>
        </div>
      </div>
    );
  }

  const society = (societies ?? []).find((s) => s.id === user.society_id);
  const isCommittee = user.role === "treasurer" || user.role === "committee";
  const resident: Resident = {
    id: user.id, society_id: user.society_id, flat_id: user.flat_id, name: user.name,
    phone: user.phone, email: user.email, role: user.role, is_primary_contact: true,
    user_id: user.id, is_active: true, created_at: new Date().toISOString(),
  };

  return (
    <div className="space-y-6">
      {society && !isCommittee && (
        <p className="text-center text-xs font-semibold text-slate-400">{society.name} · {society.city}</p>
      )}
      {isCommittee ? (
        <TreasurerDashboard societyId={user.society_id} resident={resident} />
      ) : (
        <ResidentDashboard societyId={user.society_id} resident={resident} />
      )}
    </div>
  );
}
