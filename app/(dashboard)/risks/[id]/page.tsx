import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function scoreTone(score: number) {
  if (score >= 15) return "red" as const;
  if (score >= 8) return "amber" as const;
  return "green" as const;
}

export default async function RiskDetail({ params }: { params: { id: string } }) {
  const risk = await prisma.risk.findUnique({
    where: { id: params.id },
    include: { owner: true },
  });
  if (!risk) notFound();

  const score = risk.likelihood * risk.impact;

  return (
    <div>
      <Breadcrumb items={[{ label: "Risk register", href: "/risks" }, { label: risk.refId }]} />
      <PageHeader
        title={`${risk.refId} — ${risk.title}`}
        subtitle={risk.category}
        actions={<StatusPill label={pill(risk.status).label} tone={pill(risk.status).tone} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Description</h3>
            <p className="text-sm leading-relaxed text-slate-600">{risk.description}</p>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Inherent risk scoring</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <Metric label="Likelihood" value={`${risk.likelihood} / 5`} />
              <Metric label="Impact" value={`${risk.impact} / 5`} />
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Score</p>
                <div className="mt-2 flex justify-center">
                  <StatusPill label={String(score)} tone={scoreTone(score)} dot={false} />
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Details</h3>
            <dl className="space-y-3 text-sm">
              <Row label="Treatment" value={risk.treatment.toLowerCase()} />
              <Row label="Status" value={pill(risk.status).label} />
              <Row label="Owner" value={risk.owner?.name ?? "Unassigned"} />
              <Row label="Identified" value={formatDate(risk.createdAt)} />
              <Row label="Last updated" value={formatDate(risk.updatedAt)} />
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 text-lg font-semibold text-slate-800">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right font-medium capitalize text-slate-700">{value}</dd>
    </div>
  );
}
