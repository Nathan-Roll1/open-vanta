import { prisma } from "@/lib/db";
import { PageHeader, Card, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AccessReviewsPage() {
  const reviews = await prisma.accessReview.findMany({
    include: { items: { include: { account: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader title="Access reviews" subtitle="Periodic user access review (UAR) campaigns. Reviewers certify or revoke each entitlement." />

      <div className="space-y-6">
        {reviews.map((r) => {
          const decided = r.items.filter((i) => i.decision !== "PENDING").length;
          const revoked = r.items.filter((i) => i.decision === "REVOKE").length;
          const pct = r.items.length ? Math.round((decided / r.items.length) * 100) : 0;
          return (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{r.name}</h3>
                    <StatusPill label={pill(r.status).label} tone={pill(r.status).tone} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">System: {r.system}</p>
                </div>
                <div className="text-right text-xs text-slate-400">
                  <p>Due {formatDate(r.dueAt)}</p>
                  <p>{decided}/{r.items.length} decided · {revoked} revoked</p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <ProgressBar value={pct} tone={pct === 100 ? "green" : "amber"} />
                <span className="text-xs font-medium text-slate-600">{pct}%</span>
              </div>

              <div className="mt-4 overflow-hidden rounded-lg border border-slate-100">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Subject</th>
                      <th className="px-4 py-2">Role</th>
                      <th className="px-4 py-2">Decision</th>
                      <th className="px-4 py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {r.items.map((i) => (
                      <tr key={i.id}>
                        <td className="px-4 py-2 text-slate-700">{i.subject}</td>
                        <td className="px-4 py-2 text-slate-500">{i.roleName}</td>
                        <td className="px-4 py-2"><StatusPill label={pill(i.decision).label} tone={pill(i.decision).tone} dot={false} /></td>
                        <td className="px-4 py-2 text-xs text-slate-400">{i.note ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
