import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader, Card } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";

export const dynamic = "force-dynamic";

const STATUSES = ["ALL", "OK", "AT_RISK", "FAILING", "PENDING", "NOT_APPLICABLE"] as const;

export default async function ControlsPage({ searchParams }: { searchParams: { framework?: string; status?: string } }) {
  const frameworks = await prisma.framework.findMany();
  const activeFramework = searchParams.framework;
  const activeStatus = searchParams.status ?? "ALL";

  const controls = await prisma.control.findMany({
    where: {
      ...(activeFramework ? { framework: { key: activeFramework } } : {}),
      ...(activeStatus !== "ALL" ? { status: activeStatus as never } : {}),
    },
    orderBy: [{ frameworkId: "asc" }, { code: "asc" }],
    include: { framework: true, owner: true, tests: true, _count: { select: { evidenceLinks: true, findings: true } } },
  });

  const qs = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const fw = next.framework ?? activeFramework;
    const st = next.status ?? activeStatus;
    if (fw) p.set("framework", fw);
    if (st && st !== "ALL") p.set("status", st);
    const s = p.toString();
    return s ? `/controls?${s}` : "/controls";
  };

  return (
    <div>
      <PageHeader title="Controls" subtitle="Unified control library across all frameworks. One control can satisfy multiple criteria." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterPill href={qs({ framework: "" })} active={!activeFramework} label="All frameworks" />
        {frameworks.map((f) => (
          <FilterPill key={f.id} href={qs({ framework: f.key })} active={activeFramework === f.key} label={f.name.split(" (")[0]} />
        ))}
        <span className="mx-2 h-5 w-px bg-slate-200" />
        {STATUSES.map((s) => (
          <FilterPill key={s} href={qs({ status: s })} active={activeStatus === s} label={s === "ALL" ? "All statuses" : pill(s).label} />
        ))}
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Control</th>
              <th className="px-4 py-3">Framework</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3 text-center">Tests</th>
              <th className="px-4 py-3 text-center">Evidence</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {controls.map((c) => {
              const failing = c.tests.filter((t) => t.status === "FAIL").length;
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-600">
                    <Link href={`/controls/${c.id}`}>{c.code}</Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/controls/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600">{c.title}</Link>
                    <p className="text-xs text-slate-400">{c.category}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{c.framework.name.split(" (")[0]}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{c.owner?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-center text-slate-600">
                    {c.tests.length}
                    {failing > 0 && <span className="ml-1 text-rose-500">({failing}✗)</span>}
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600">{c._count.evidenceLinks}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(c.status).label} tone={pill(c.status).tone} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-slate-400">{controls.length} controls</p>
    </div>
  );
}

function FilterPill({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        active ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"
      }`}
    >
      {label}
    </Link>
  );
}
