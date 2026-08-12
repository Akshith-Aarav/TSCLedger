"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, FileText, Home, LayoutDashboard, LogOut, ReceiptText, ShieldCheck, Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cls } from "@/lib/types";

function NavItem({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <Link href={href} className={cls("nav-link", active && "nav-link-active")}>
      {icon}
      <span>{label}</span>
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isTreasurer = user?.role === "treasurer";
  const isCommittee = user?.role === "treasurer" || user?.role === "committee";
  const isResident = user?.role === "resident";
  const sid = user?.society_id;

  const residentTabs = [
    { href: "/app", label: "My Dues", icon: <Home className="h-5 w-5" /> },
    { href: "/app/pay", label: "Pay", icon: <ReceiptText className="h-5 w-5" /> },
    { href: "/app/notices", label: "Notices", icon: <Bell className="h-5 w-5" /> },
  ];
  const treasurerTabs = [
    { href: "/app", label: "Dashboard", icon: <LayoutDashboard className="h-5 w-5" /> },
    { href: "/app/verify", label: "Verify", icon: <ShieldCheck className="h-5 w-5" /> },
    { href: "/app/cycles", label: "Cycles", icon: <FileText className="h-5 w-5" /> },
    { href: "/app/ledger", label: "Ledger", icon: <ReceiptText className="h-5 w-5" /> },
    { href: "/app/people", label: "Flats", icon: <Users className="h-5 w-5" /> },
  ];
  const committeeTabs = treasurerTabs.filter((t) => t.href !== "/app/verify");

  const tabs = isTreasurer ? treasurerTabs : isCommittee ? committeeTabs : residentTabs;
  const roleLabel = isTreasurer ? "Treasurer" : isCommittee ? "Committee" : "Resident";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col">
      {/* header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/app" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-lg font-black text-white">T</span>
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight text-slate-900">TSCLedger</p>
              <p className="text-[11px] text-slate-500">{user?.society_id ? user.name : "Maintenance tracking"}</p>
            </div>
          </Link>
          <div className="flex items-center gap-1">
            <span className="badge bg-emerald-100 text-emerald-800">{roleLabel}</span>
            <button
              className="btn-ghost btn-sm !rounded-full"
              title="Sign out"
              onClick={async () => {
                await signOut();
                router.push("/login");
              }}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* body */}
      <main className="flex-1 px-4 pb-28 pt-4 sm:pb-24">{children}</main>

      {/* bottom nav (mobile-first) */}
      {sid && (
        <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-3xl -translate-x-1/2 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className={cls("grid", tabs.length === 5 ? "grid-cols-5" : "grid-cols-3")}>
            {tabs.map((t) => (
              <NavItem key={t.href} {...t} active={pathname === t.href || pathname.startsWith(t.href + "/")} />
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
