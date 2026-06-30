import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";

export const dynamic = "force-dynamic";

function scoreTone(score: number) {
  if (score >= 15) return "red" as const;
  if (score >= 8) return "amber" as const;
  return "green" as const;
}

export default async function RisksPage() {
  const risks = await prisma.risk.findMany({ include: { owner: true }, orderBy: { refId: "asc" } });
  const open = risks.filter((r) => r.status !== "CLOSED" && r.status !== "ACCEPTED").length;
  const high = risks.filter((r) => r.likelihood * r.impact >= 15).length;

  return (
    <div>
      <PageHeader title="Risk register" subtitle="Inherent risk scored as likelihood × impact (1–5 scale), with treatment and ownership." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="Total risks" value={risks.length} tone="slate" />
        <StatCard label="Open" value={open} tone={open ? "amber" : "green"} />
        <StatCard label="High exposure" value={high} tone={high ? "red" : "green"} />
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-center">L</th>
              <th className="px-4 py-3 text-center">I</th>
              <th className="px-4 py-3 text-center">Score</th>
              <th className="px-4 py-3">Treatment</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Owner</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {risks.map((r) => {
              const score = r.likelihood * r.impact;
              return (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">{r.refId}</td>
                  <td className="px-4 py-3">
                    <Link href={`/risks/${r.id}`} className="font-medium text-slate-800 hover:text-brand-600">{r.title}</Link>
                    <p className="line-clamp-1 text-xs text-slate-400">{r.description}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{r.category}</td>
                  <td className="px-4 py-3 text-center text-slate-600">{r.likelihood}</td>
                  <td className="px-4 py-3 text-center text-slate-600">{r.impact}</td>
                  <td className="px-4 py-3 text-center"><StatusPill label={String(score)} tone={scoreTone(score)} dot={false} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{r.treatment.toLowerCase()}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(r.status).label} tone={pill(r.status).tone} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{r.owner?.name ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
