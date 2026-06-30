import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PoliciesPage() {
  const [policies, employeeCount] = await Promise.all([
    prisma.policy.findMany({
      orderBy: { name: "asc" },
      include: { acknowledgements: true },
    }),
    prisma.employee.count(),
  ]);

  const published = policies.filter((p) => p.status === "PUBLISHED").length;
  const overdue = policies.filter((p) => p.reviewDueAt && p.reviewDueAt.getTime() < Date.now()).length;

  return (
    <div>
      <PageHeader title="Policies" subtitle="Canonical policy library with lifecycle status, review cadence and employee acknowledgement tracking." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="Policies" value={policies.length} tone="slate" />
        <StatCard label="Published" value={published} tone="green" />
        <StatCard label="Review overdue" value={overdue} tone={overdue ? "red" : "green"} />
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Policy</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 w-48">Acknowledgement</th>
              <th className="px-4 py-3">Review due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {policies.map((p) => {
              const acked = p.acknowledgements.filter((a) => a.acknowledgedAt).length;
              const ackPct = employeeCount ? Math.round((acked / employeeCount) * 100) : 0;
              const overdueRow = p.reviewDueAt && p.reviewDueAt.getTime() < Date.now();
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/policies/${p.key}`} className="font-medium text-slate-800 hover:text-brand-600">{p.name}</Link>
                    <p className="line-clamp-1 text-xs text-slate-400">{p.summary}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{p.category.toLowerCase()}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(p.status).label} tone={pill(p.status).tone} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ProgressBar value={ackPct} tone={ackPct === 100 ? "green" : ackPct > 60 ? "amber" : "red"} />
                      <span className="w-10 text-right text-xs text-slate-500">{ackPct}%</span>
                    </div>
                  </td>
                  <td className={`whitespace-nowrap px-4 py-3 text-xs ${overdueRow ? "font-medium text-rose-600" : "text-slate-500"}`}>
                    {formatDate(p.reviewDueAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
