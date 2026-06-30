import { notFound } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function RiskMatrix({ likelihood, impact, label }: { likelihood: number; impact: number; label: string }) {
  const score = likelihood * impact;
  const tone = score >= 15 ? "text-rose-600" : score >= 8 ? "text-amber-600" : "text-emerald-600";
  return (
    <div className="rounded-lg border border-slate-200 p-4 text-center">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${tone}`}>{score}</p>
      <p className="mt-1 text-xs text-slate-400">Likelihood {likelihood} × Impact {impact}</p>
    </div>
  );
}

export default async function DpiaDetail({ params }: { params: { id: string } }) {
  const dpia = await prisma.dpia.findUnique({
    where: { id: params.id },
    include: { processingActivity: true },
  });
  if (!dpia) notFound();

  return (
    <div>
      <Breadcrumb items={[{ label: "Privacy center", href: "/privacy" }, { label: dpia.refId }]} />
      <PageHeader
        title={dpia.name}
        subtitle={`${dpia.refId} · Data Protection Impact Assessment (GDPR Art. 35)`}
        actions={<StatusPill label={pill(dpia.status).label} tone={pill(dpia.status).tone} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Description of processing</h3>
            <p className="text-sm leading-relaxed text-slate-600">{dpia.description}</p>
          </Card>

          <Card className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Necessity & proportionality</h3>
            <p className="text-sm leading-relaxed text-slate-600">{dpia.necessity}</p>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Risk assessment</h3>
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <RiskMatrix likelihood={dpia.inherentLikelihood} impact={dpia.inherentImpact} label="Inherent risk" />
              <ArrowDown className="mx-auto h-5 w-5 text-slate-300 sm:rotate-[-90deg]" />
              <RiskMatrix likelihood={dpia.residualLikelihood} impact={dpia.residualImpact} label="Residual risk" />
            </div>
            <div className="mt-4">
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Mitigating safeguards</h4>
              <p className="text-sm leading-relaxed text-slate-600">{dpia.safeguards}</p>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Details</h3>
            <dl className="space-y-3 text-sm">
              <Row label="Status" value={<StatusPill label={pill(dpia.status).label} tone={pill(dpia.status).tone} />} />
              <Row label="DPO reviewer" value={dpia.dpoReviewer ?? "—"} />
              <Row label="Reviewed" value={formatDate(dpia.reviewedAt)} />
              <Row label="Created" value={formatDate(dpia.createdAt)} />
            </dl>
          </Card>

          {dpia.processingActivity && (
            <Card className="p-5">
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Linked processing activity</h3>
              <p className="text-sm font-medium text-slate-800">{dpia.processingActivity.name}</p>
              <p className="mt-1 text-xs text-slate-500">{dpia.processingActivity.purpose}</p>
              <dl className="mt-3 space-y-2 text-xs">
                <Row label="Lawful basis" value={dpia.processingActivity.lawfulBasis.replace(/_/g, " ").toLowerCase()} />
                <Row label="Retention" value={dpia.processingActivity.retentionPeriod} />
              </dl>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right font-medium text-slate-700">{value}</dd>
    </div>
  );
}
