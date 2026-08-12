"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { ShieldCheck, FileSpreadsheet, Smartphone, Eye } from "lucide-react";

const FEATURES = [
  {
    icon: <FileSpreadsheet className="h-6 w-6" />,
    title: "Replaces the Excel sheet",
    body: "One source of truth for who has paid, who owes what, and the full history — no more version conflicts.",
  },
  {
    icon: <Smartphone className="h-6 w-6" />,
    title: "Pay via your UPI app, upload proof",
    body: "Residents keep paying with GPay / PhonePe / UPI. They just upload the screenshot here instead of the WhatsApp group.",
  },
  {
    icon: <ShieldCheck className="h-6 w-6" />,
    title: "Treasurer verifies with one tap",
    body: "A simple verify/reject queue with notes. Late fees apply automatically by the rule the society sets.",
  },
  {
    icon: <Eye className="h-6 w-6" />,
    title: "Trust through transparency",
    body: "Every payment, expense and change is logged with a timestamp and verifier. Exportable for the AGM anytime.",
  },
];

export default function LandingPage() {
  const { user, loading } = useAuth();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col">
      <header className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-lg font-black text-white">T</span>
          <span className="text-lg font-extrabold tracking-tight">TSCLedger</span>
        </div>
        <Link href="/login" className="btn-secondary btn-sm">
          {loading ? "…" : user ? "Open app" : "Login"}
        </Link>
      </header>

      <main className="flex-1 px-4">
        <section className="rounded-3xl bg-gradient-to-b from-emerald-700 to-emerald-900 px-6 py-10 text-white sm:py-14">
          <p className="mb-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            For housing societies & RWAs
          </p>
          <h1 className="text-3xl font-black leading-tight sm:text-4xl">
            Maintenance due tracking that ends the WhatsApp + Excel chaos.
          </h1>
          <p className="mt-3 max-w-lg text-emerald-50/90">
            TSCLedger records who has paid, who owes what, and when. Residents upload their
            UPI payment proof, the treasurer verifies with one tap, and every rupee is
            visible to everyone in the society.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/login" className="btn-lg bg-white !text-emerald-900 hover:bg-emerald-50">
              Login with phone OTP
            </Link>
            <Link href="/login?new=1" className="btn-lg border border-white/40 bg-white/10 !text-white hover:bg-white/20">
              Set up my society
            </Link>
          </div>
          <p className="mt-4 text-xs text-emerald-100/70">
            No passwords to remember · No payment custody — TSCLedger only records what residents report and treasurers verify.
          </p>
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="card-pad">
              <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                {f.icon}
              </div>
              <h3 className="font-bold text-slate-900">{f.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.body}</p>
            </div>
          ))}
        </section>

        <section className="card-pad mt-8">
          <h2 className="text-lg font-bold text-slate-900">How it works</h2>
          <ol className="mt-4 space-y-4">
            {[
              ["1", "Treasurer creates the monthly due cycle", "Every active flat gets a due automatically — with the late fee rule the society decides."],
              ["2", "Residents pay via UPI and upload the screenshot", "GPay, PhonePe, Paytm, bank transfer, cash — the method is recorded with the payment."],
              ["3", "Treasurer verifies in the queue", "Approve or reject with one tap. A rejection carries a note so the resident knows why."],
              ["4", "Defaulter list & reminders", "Filter who hasn't paid and send a ready-made reminder message on WhatsApp — copy-paste, done."],
              ["5", "Export for the AGM", "Full ledger, collection summary, income vs expense — CSV and printable PDF, any time."],
            ].map(([n, t, b]) => (
              <li key={n} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">{n}</span>
                <div>
                  <p className="font-semibold text-slate-800">{t}</p>
                  <p className="text-sm text-slate-500">{b}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-bold text-amber-900">Important by design</h2>
          <p className="mt-1 text-sm text-amber-800">
            TSCLedger never collects or holds resident money — it is a ledger, not a payment
            aggregator. Residents pay their society directly through their own UPI app, and the
            platform only records what residents self-report and what treasurers verify. No
            payment-gateway or PA/PG licensing applies.
          </p>
        </section>
      </main>

      <footer className="px-4 py-8 text-center text-xs text-slate-400">
        TSCLedger · maintenance tracking for Indian housing societies & RWAs
      </footer>
    </div>
  );
}
