"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { cls, fmtINR } from "@/lib/types";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cls("animate-spin", className ?? "h-5 w-5")} />;
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
      <Spinner /> <span>{label}</span>
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card-pad flex flex-col items-center gap-3 py-10 text-center">
      <AlertCircle className="h-8 w-8 text-red-500" />
      <p className="text-sm text-slate-600">{message}</p>
      {onRetry && (
        <button className="btn-sm btn-secondary" onClick={onRetry}>Try again</button>
      )}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="card-pad flex flex-col items-center gap-2 py-12 text-center">
      <div className="text-4xl">🗂️</div>
      <p className="font-semibold text-slate-700">{title}</p>
      {body && <p className="max-w-sm text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    verified: "bg-emerald-100 text-emerald-800",
    paid: "bg-emerald-100 text-emerald-800",
    unpaid: "bg-red-100 text-red-700",
    partial: "bg-amber-100 text-amber-800",
    pending_verification: "bg-amber-100 text-amber-800",
    rejected: "bg-red-100 text-red-700",
    open: "bg-emerald-100 text-emerald-800",
    closed: "bg-slate-200 text-slate-600",
  };
  const labels: Record<string, string> = {
    verified: "Paid & verified",
    paid: "Paid",
    unpaid: "Unpaid",
    partial: "Partial",
    pending_verification: "Pending",
    rejected: "Rejected",
    open: "Open",
    closed: "Closed",
  };
  return <span className={cls("badge", map[status] ?? "bg-slate-100 text-slate-600")}>{labels[status] ?? status}</span>;
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className}>{fmtINR(value)}</span>;
}

export function Toast({ show, message, kind = "success" }: { show: boolean; message: string; kind?: "success" | "error" }) {
  if (!show) return null;
  const Icon = kind === "success" ? CheckCircle2 : XCircle;
  return (
    <div className={cls(
      "fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-lg flex items-center gap-2",
      kind === "success" ? "bg-emerald-600" : "bg-red-600"
    )}>
      <Icon className="h-4 w-4" /> {message}
    </div>
  );
}

export function useToast(timeout = 2600) {
  const [toast, setToast] = useState<{ msg: string; kind: "success" | "error" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (msg: string, kind: "success" | "error" = "success") => {
    setToast({ msg, kind });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), timeout);
  };
  const node = toast ? (
    <div className={cls(
      "fixed bottom-24 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full px-5 py-3 text-sm font-semibold text-white shadow-lg flex items-center gap-2",
      toast.kind === "success" ? "bg-emerald-600" : "bg-red-600"
    )}>
      {toast.kind === "success" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
      {toast.msg}
    </div>
  ) : null;
  return { show, node };
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <button className="btn-ghost btn-sm !rounded-full" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
