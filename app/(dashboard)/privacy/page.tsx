import Link from "next/link";
import { Check, X, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const [activities, dsars, breaches, dpias] = await Promise.all([
    prisma.processingActivity.findMany({ orderBy: { name: "asc" } }),
    prisma.dataSubjectRequest.findMany({ orderBy: { receivedAt: "desc" } }),
    prisma.breach.findMany({ orderBy: { detectedAt: "desc" } }),
    prisma.dpia.findMany({ orderBy: { refId: "asc" } }),
  ]);

  const openDsars = dsars.filter((d) => d.status === "RECEIVED" || d.status === "IN_PROGRESS").length;
  const overdueDsars = dsars.filter((d) => !d.completedAt && d.dueAt.getTime() < Date.now()).length;

  return (
    <div>
      <PageHeader title="Privacy center (GDPR)" subtitle="Records of processing (Art. 30), data subject requests (Art. 12–22) and breach register (Art. 33–34)." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Processing activities" value={activities.length} tone="slate" />
        <StatCard label="DPIAs" value={dpias.length} tone="slate" />
        <StatCard label="Open DSARs" value={openDsars} tone={openDsars ? "amber" : "green"} />
        <StatCard label="DSARs overdue" value={overdueDsars} tone={overdueDsars ? "red" : "green"} />
        <StatCard label="Breaches (open)" value={breaches.filter((b) => b.status !== "CLOSED").length} tone={breaches.some((b) => b.status !== "CLOSED") ? "red" : "green"} />
      </div>

      <h3 className="mb-2 text-sm font-semibold text-slate-700">Records of processing activities (ROPA)</h3>
      <Card className="mb-8 overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Activity</th>
              <th className="px-4 py-3">Lawful basis</th>
              <th className="px-4 py-3">Data categories</th>
              <th className="px-4 py-3">Retention</th>
              <th className="px-4 py-3 text-center">Outside EEA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activities.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{a.name}</p>
                  <p className="line-clamp-1 text-xs text-slate-400">{a.purpose}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{a.lawfulBasis.replace(/_/g, " ").toLowerCase()}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{a.dataCategories}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{a.retentionPeriod}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-center">
                    {a.transfersOutsideEea ? <Check className="h-4 w-4 text-amber-500" /> : <X className="h-4 w-4 text-slate-300" />}
                    {a.transfersOutsideEea && a.transferMechanism && <span className="text-[10px] text-slate-400">{a.transferMechanism}</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"><ShieldAlert className="h-4 w-4 text-brand-500" /> Data Protection Impact Assessments (Art. 35)</h3>
      <Card className="mb-8 overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Assessment</th>
              <th className="px-4 py-3 text-center">Inherent risk</th>
              <th className="px-4 py-3 text-center">Residual risk</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dpias.map((d) => {
              const inherent = d.inherentLikelihood * d.inherentImpact;
              const residual = d.residualLikelihood * d.residualImpact;
              return (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">{d.refId}</td>
                  <td className="px-4 py-3">
                    <Link href={`/privacy/dpia/${d.id}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link>
                    <p className="line-clamp-1 text-xs text-slate-400">{d.description}</p>
                  </td>
                  <td className="px-4 py-3 text-center"><RiskBadge score={inherent} /></td>
                  <td className="px-4 py-3 text-center"><RiskBadge score={residual} /></td>
                  <td className="px-4 py-3"><StatusPill label={pill(d.status).label} tone={pill(d.status).tone} /></td>
                </tr>
              );
            })}
            {dpias.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-sm text-slate-400">No DPIAs recorded.</td></tr>}
          </tbody>
        </table>
      </Card>

      <h3 className="mb-2 text-sm font-semibold text-slate-700">Data subject requests</h3>
      <Card className="mb-8 overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Requester</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Received</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dsars.map((d) => {
              const overdue = !d.completedAt && d.dueAt.getTime() < Date.now();
              return (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">{d.refId}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{d.requesterName}</p>
                    <p className="text-xs text-slate-400">{d.requesterEmail}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{d.type.toLowerCase()}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(d.receivedAt)}</td>
                  <td className={`whitespace-nowrap px-4 py-3 text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-500"}`}>{formatDate(d.dueAt)}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(d.status).label} tone={pill(d.status).tone} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <h3 className="mb-2 text-sm font-semibold text-slate-700">Breach register</h3>
      <div className="space-y-3">
        {breaches.map((b) => (
          <Card key={b.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-400">{b.refId}</span>
                  <h4 className="font-semibold text-slate-900">{b.title}</h4>
                  <StatusPill label={pill(b.status).label} tone={pill(b.status).tone} />
                </div>
                <p className="mt-1 text-sm text-slate-500">{b.description}</p>
              </div>
              <div className="text-right text-xs text-slate-400">
                <p>Detected {formatDate(b.detectedAt)}</p>
                <p>{b.affectedRecords.toLocaleString()} records affected</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                {b.authorityNotified ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <X className="h-3.5 w-3.5 text-rose-400" />}
                Authority notified (72h){b.authorityNotifiedAt ? ` · ${formatDate(b.authorityNotifiedAt)}` : ""}
              </span>
              <span className="flex items-center gap-1.5">
                {b.subjectsNotified ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <X className="h-3.5 w-3.5 text-rose-400" />}
                Data subjects notified
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function RiskBadge({ score }: { score: number }) {
  const tone = score >= 15 ? "bg-rose-100 text-rose-700" : score >= 8 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700";
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${tone}`}>{score}</span>;
}
