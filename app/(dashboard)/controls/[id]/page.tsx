import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, FolderLock, AlertTriangle } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill, severityTone } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ControlDetail({ params }: { params: { id: string } }) {
  const control = await prisma.control.findUnique({
    where: { id: params.id },
    include: {
      framework: true,
      owner: true,
      tests: { include: { integration: true } },
      evidenceLinks: { include: { evidence: true } },
      findings: { include: { audit: true } },
    },
  });
  if (!control) notFound();

  return (
    <div>
      <Breadcrumb
        items={[
          { label: "Controls", href: "/controls" },
          { label: control.framework.name.split(" (")[0], href: `/frameworks/${control.framework.key}` },
          { label: control.code },
        ]}
      />
      <PageHeader
        title={`${control.code} — ${control.title}`}
        subtitle={control.framework.name}
        actions={<StatusPill label={pill(control.status).label} tone={pill(control.status).tone} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Description</h3>
            <p className="text-sm leading-relaxed text-slate-600">{control.description}</p>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-brand-500" /> Automated tests ({control.tests.length})
            </h3>
            {control.tests.length === 0 ? (
              <p className="text-sm text-slate-400">No automated tests mapped. Evidence is collected manually.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {control.tests.map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{t.name}</p>
                      <p className="text-xs text-slate-400">{t.integration?.name} · last run {formatDate(t.lastRunAt)}</p>
                      {t.status === "FAIL" && t.remediation && (
                        <p className="mt-1 text-xs text-rose-600">Fix: {t.remediation}</p>
                      )}
                    </div>
                    <StatusPill label={pill(t.status).label} tone={pill(t.status).tone} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          {control.findings.length > 0 && (
            <Card className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-rose-500" /> Audit findings
              </h3>
              <div className="divide-y divide-slate-100">
                {control.findings.map((f) => (
                  <div key={f.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{f.title}</p>
                      <p className="text-xs text-slate-400">{f.detail}</p>
                      <p className="text-xs text-slate-400">{f.audit.name}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusPill label={pill(f.severity).label} tone={severityTone(f.severity)} />
                      <StatusPill label={pill(f.status).label} tone={pill(f.status).tone} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Details</h3>
            <dl className="space-y-3 text-sm">
              <Row label="Category" value={control.category} />
              <Row label="Owner" value={control.owner?.name ?? "Unassigned"} />
              <Row label="Framework" value={control.framework.name.split(" (")[0]} />
              <Row label="Last updated" value={formatDate(control.updatedAt)} />
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FolderLock className="h-4 w-4 text-brand-500" /> Evidence ({control.evidenceLinks.length})
            </h3>
            {control.evidenceLinks.length === 0 ? (
              <p className="text-sm text-slate-400">No evidence linked.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {control.evidenceLinks.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-700">{l.evidence.name}</span>
                    <span className="text-xs text-slate-400">{formatDate(l.evidence.collectedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/evidence" className="mt-3 inline-block text-xs text-brand-600 hover:underline">Manage evidence →</Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right font-medium text-slate-700">{value}</dd>
    </div>
  );
}
