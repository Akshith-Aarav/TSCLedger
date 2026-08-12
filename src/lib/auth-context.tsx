"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { MOCK_MODE } from "./config";
import { createClient as createSupabaseClient } from "./supabase/client";
import { api, type MockUser } from "./api";
import type { Session } from "@supabase/supabase-js";

interface AuthState {
  user: MockUser | null;
  loading: boolean;
  signInWithOtp: (identifier: string, code: string, kind: "phone" | "email") => Promise<void>;
  sendOtp: (identifier: string, kind: "phone" | "email") => Promise<{ code?: string }>;
  signOut: () => Promise<void>;
  refresh: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MockUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // mock mode: session lives in localStorage
    if (MOCK_MODE) {
      setUser(api.getCurrentUser());
      setLoading(false);
      return;
    }
    // real mode: wire up Supabase auth state
    let mounted = true;
    (async () => {
      const client = createSupabaseClient();
      const { data } = await client.auth.getSession();
      if (!mounted) return;
      if (data.session?.user) {
        const { data: resident } = await client.from("residents").select("*").eq("user_id", data.session.user.id).maybeSingle();
        setUser({
          id: data.session.user.id,
          phone: data.session.user.phone ?? null,
          email: data.session.user.email ?? null,
          name: (resident as any)?.name ?? data.session.user.email?.split("@")[0] ?? "Resident",
          role: (resident as any)?.role ?? "resident",
          society_id: (resident as any)?.society_id ?? null,
          flat_id: (resident as any)?.flat_id ?? null,
          isSuperAdmin: false,
        });
      }
      setLoading(false);
      const { data: sub } = client.auth.onAuthStateChange((_event: string, session: Session | null) => {
        if (!mounted) return;
        if (session?.user) {
          client.from("residents").select("*").eq("user_id", session.user.id).maybeSingle().then(({ data: r }) => {
            const res = r as any;
            setUser({
              id: session.user!.id,
              phone: session.user!.phone ?? null,
              email: session.user!.email ?? null,
              name: res?.name ?? session.user!.email?.split("@")[0] ?? "Resident",
              role: res?.role ?? "resident",
              society_id: res?.society_id ?? null,
              flat_id: res?.flat_id ?? null,
              isSuperAdmin: false,
            });
          });
        } else {
          setUser(null);
        }
        setLoading(false);
      });
      return () => {
        mounted = false;
        sub.subscription.unsubscribe();
      };
    })();
  }, []);

  const refresh = useCallback(() => {
    setUser(api.getCurrentUser());
  }, []);

  const signInWithOtp = useCallback(async (identifier: string, code: string, kind: "phone" | "email") => {
    const u = await api.verifyOtp(identifier, code, kind);
    setUser(u);
  }, []);

  const sendOtp = useCallback(async (identifier: string, kind: "phone" | "email") => {
    return api.sendOtp(identifier, kind);
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signInWithOtp, sendOtp, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
