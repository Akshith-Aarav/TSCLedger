"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { MOCK_MODE } from "@/lib/config";
import { Spinner } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const wantsNew = params.get("new") === "1";
  const { signInWithOtp, sendOtp, user, loading } = useAuth();

  const [kind, setKind] = useState<"phone" | "email">("phone");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"identifier" | "code">("identifier");
  const [sentTo, setSentTo] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user && !loading) {
    router.replace("/app");
  }

  async function handleSend() {
    setError(null);
    if (!identifier.trim()) {
      setError(kind === "phone" ? "Enter your mobile number" : "Enter your email");
      return;
    }
    setBusy(true);
    try {
      const res = await sendOtp(identifier, kind);
      setDemoCode((res as any)?.code ?? null);
      setSentTo(identifier);
      setStep("code");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send code");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    setError(null);
    setBusy(true);
    try {
      await signInWithOtp(identifier, code.trim(), kind);
      router.replace(wantsNew ? "/onboarding" : "/app");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid code");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-10">
      <Link href="/" className="mb-8 flex items-center gap-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-xl font-black text-white">T</span>
        <span className="text-xl font-extrabold tracking-tight text-slate-900">TSCLedger</span>
      </Link>

      <h1 className="text-2xl font-extrabold text-slate-900">
        {wantsNew ? "Set up your society" : "Login to TSCLedger"}
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        {wantsNew
          ? "Create your society, add flats, and become the treasurer."
          : "No passwords — we send a one-time code to your phone or email."}
      </p>

      {MOCK_MODE && (
        <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800">
          <p className="font-bold">Demo mode — no Supabase credentials configured.</p>
          <p className="mt-1">
            Use <b>9822012345</b> (treasurer), <b>9822012348</b> (resident) or <b>9822012350</b> (committee),
            any 6-digit code. Or type any other number to try onboarding.
          </p>
        </div>
      )}

      <div className="card-pad mt-6">
        {step === "identifier" ? (
          <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {(["phone", "email"] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={`rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                    kind === k ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
                  }`}
                >
                  {k === "phone" ? "📱 Phone OTP" : "✉️ Email link"}
                </button>
              ))}
            </div>

            <label className="label">{kind === "phone" ? "Mobile number" : "Email address"}</label>
            <input
              className="input"
              type={kind === "phone" ? "tel" : "email"}
              inputMode={kind === "phone" ? "numeric" : "email"}
              placeholder={kind === "phone" ? "10-digit mobile number" : "you@example.com"}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoFocus
            />
            {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
            <button className="btn-primary btn-lg mt-4 w-full" onClick={handleSend} disabled={busy}>
              {busy ? <Spinner className="h-5 w-5" /> : kind === "phone" ? "Send OTP" : "Send magic link"}
            </button>
            <p className="mt-3 text-center text-xs text-slate-400">
              {kind === "phone"
                ? "Residents: the number registered with your society treasurer."
                : "Treasurers & committee members can also use email."}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Enter the 6-digit code sent to <b>{sentTo}</b>.
            </p>
            {MOCK_MODE && (
              <p className="mt-1 rounded-lg bg-sky-50 px-2 py-1 text-xs text-sky-700">
                Demo: any 6-digit code works (e.g. 123456){demoCode ? ` — generated code ${demoCode}` : ""}
              </p>
            )}
            <input
              className="input mt-4 text-center text-2xl font-bold tracking-[0.5em]"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••••"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
            {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
            <button className="btn-primary btn-lg mt-4 w-full" onClick={handleVerify} disabled={busy || code.length !== 6}>
              {busy ? <Spinner className="h-5 w-5" /> : "Verify & login"}
            </button>
            <button className="btn-ghost btn-sm mt-2 w-full text-slate-500" onClick={() => { setStep("identifier"); setCode(""); setError(null); }}>
              ← Change number
            </button>
          </>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        New to TSCLedger? Your treasurer or committee adds you — ask them to invite your flat.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Spinner /></div>}>
      <LoginForm />
    </Suspense>
  );
}
