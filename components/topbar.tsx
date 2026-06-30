"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

export function Topbar({ name, email, role }: { name: string; email: string; role: string }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-end gap-4 border-b border-slate-200 bg-white/80 px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
          {initials}
        </div>
        <div className="leading-tight">
          <div className="text-sm font-medium text-slate-900">{name}</div>
          <div className="text-[11px] text-slate-400">
            {email} &middot; {role}
          </div>
        </div>
      </div>
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        className="btn-ghost"
        title="Sign out"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </header>
  );
}
