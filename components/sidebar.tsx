"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShieldCheck,
  Layers,
  Activity,
  FileText,
  FolderLock,
  AlertTriangle,
  Building2,
  Laptop,
  Users,
  ClipboardCheck,
  ScrollText,
  Plug,
  Scale,
  Gavel,
  ClipboardList,
  Globe,
} from "lucide-react";
import { cn } from "@/lib/utils";

const nav: { section: string; items: { href: string; label: string; icon: React.ElementType; external?: boolean }[] }[] = [
  {
    section: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/auditor", label: "Auditor Workspace", icon: Gavel },
    ],
  },
  {
    section: "Compliance",
    items: [
      { href: "/frameworks", label: "Frameworks", icon: Layers },
      { href: "/controls", label: "Controls", icon: ShieldCheck },
      { href: "/monitoring", label: "Monitoring", icon: Activity },
      { href: "/evidence", label: "Evidence", icon: FolderLock },
      { href: "/policies", label: "Policies", icon: FileText },
      { href: "/questionnaires", label: "Questionnaires", icon: ClipboardList },
      { href: "/audits", label: "Audits", icon: ScrollText },
    ],
  },
  {
    section: "Risk & Operations",
    items: [
      { href: "/risks", label: "Risk Register", icon: AlertTriangle },
      { href: "/vendors", label: "Vendors", icon: Building2 },
      { href: "/inventory", label: "Inventory", icon: Laptop },
      { href: "/people", label: "People", icon: Users },
      { href: "/access-reviews", label: "Access Reviews", icon: ClipboardCheck },
    ],
  },
  {
    section: "Privacy (GDPR)",
    items: [{ href: "/privacy", label: "Privacy Center", icon: Scale }],
  },
  {
    section: "Settings",
    items: [
      { href: "/integrations", label: "Integrations", icon: Plug },
      { href: "/trust", label: "Trust Center", icon: Globe, external: true },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="no-print fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-slate-900">OpenVanta</div>
          <div className="text-[11px] text-slate-400">SOC 2 &middot; GDPR</div>
        </div>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {nav.map((group) => (
          <div key={group.section}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.section}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      target={item.external ? "_blank" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active && !item.external
                          ? "bg-brand-50 text-brand-700"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
