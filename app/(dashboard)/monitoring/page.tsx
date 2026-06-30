import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
  const tests = await prisma.test.findMany({
    include: { integration: true, control: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  const pass = tests.filter((t) => t.status === "PASS").length;
  const fail = tests.filter((t) => t.status === "FAIL").length;
  const error = tests.filter((t) => t.status === "ERROR").length;
  const pct = tests.length ? Math.round((pass / tests.length) * 100) : 0;

  const byCategory = new Map<string, typeof tests>();
  for (const t of tests) {
    const arr = byCategory.get(t.category) ?? [];
    arr.push(t);
    byCategory.set(t.category, arr);
  }

  return (
    <div>
      <PageHeader title="Continuous monitoring" subtitle="Automated control tests run against your connected systems on a schedule." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Tests passing" value={`${pct}%`} hint={`${pass} of ${tests.length}`} tone={fail ? "amber" : "green"} />
        <StatCard label="Failing" value={fail} tone={fail ? "red" : "green"} />
        <StatCard label="Errored" value={error} tone={error ? "amber" : "slate"} />
        <StatCard label="Total checks" value={tests.length} tone="slate" />
      </div>

      <div className="space-y-6">
        {Array.from(byCategory.entries()).map(([category, list]) => {
          const f = list.filter((t) => t.status === "FAIL").length;
          return (
            <div key={category}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">{category}</h3>
                <span className="text-xs text-slate-400">{list.length - f}/{list.length} passing</span>
              </div>
              <Card className="overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Check</th>
                      <th className="px-4 py-3">Control</th>
                      <th className="px-4 py-3">Last run</th>
                      <th className="px-4 py-3">Interval</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">{t.name}</p>
                          <p className="font-mono text-xs text-slate-400">{t.key}</p>
                          {t.status === "FAIL" && t.remediation && <p className="mt-0.5 text-xs text-rose-600">Fix: {t.remediation}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {t.control ? (
                            <Link href={`/controls/${t.control.id}`} className="font-mono text-xs text-brand-600 hover:underline">{t.control.code}</Link>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDate(t.lastRunAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">{t.intervalHours}h</td>
                        <td className="px-4 py-3"><StatusPill label={pill(t.status).label} tone={pill(t.status).tone} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
}
