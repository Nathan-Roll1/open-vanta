import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader, Card, ProgressBar, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill, controlRollup } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function FrameworkDetail({ params }: { params: { key: string } }) {
  const framework = await prisma.framework.findUnique({
    where: { key: params.key },
    include: {
      controls: {
        orderBy: { code: "asc" },
        include: { tests: true, _count: { select: { evidenceLinks: true } }, owner: true },
      },
    },
  });
  if (!framework) notFound();

  const roll = controlRollup(framework.controls);
  const groups = new Map<string, typeof framework.controls>();
  for (const c of framework.controls) {
    const arr = groups.get(c.category) ?? [];
    arr.push(c);
    groups.set(c.category, arr);
  }

  return (
    <div>
      <Breadcrumb items={[{ label: "Frameworks", href: "/frameworks" }, { label: framework.name }]} />
      <PageHeader title={framework.name} subtitle={framework.description} />

      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center gap-6">
          <div className="min-w-[180px]">
            <div className="flex items-center gap-3">
              <ProgressBar value={roll.coverage} tone={roll.coverage > 80 ? "green" : roll.coverage > 50 ? "amber" : "red"} />
              <span className="text-lg font-semibold text-slate-800">{roll.coverage}%</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">readiness</p>
          </div>
          <div className="flex gap-6 text-sm">
            <span><b className="text-emerald-600">{roll.ok}</b> healthy</span>
            <span><b className="text-amber-600">{roll.atRisk}</b> at risk</span>
            <span><b className="text-rose-600">{roll.failing}</b> failing</span>
            <span><b className="text-slate-500">{roll.notApplicable}</b> N/A</span>
          </div>
        </div>
      </Card>

      <div className="space-y-6">
        {Array.from(groups.entries()).map(([category, controls]) => (
          <div key={category}>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">{category}</h3>
            <div className="card divide-y divide-slate-100">
              {controls.map((c) => {
                const failing = c.tests.filter((t) => t.status === "FAIL").length;
                return (
                  <Link key={c.id} href={`/controls/${c.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-600">{c.code}</span>
                        <span className="truncate text-sm font-medium text-slate-800">{c.title}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {c.tests.length} tests{failing ? ` · ${failing} failing` : ""} · {c._count.evidenceLinks} evidence · {c.owner?.name ?? "Unassigned"}
                      </p>
                    </div>
                    <StatusPill label={pill(c.status).label} tone={pill(c.status).tone} />
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
