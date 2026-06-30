import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, AlertTriangle, FolderLock, ListChecks, Info } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard, Breadcrumb, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { PrintButton } from "@/components/print-button";
import { pill, severityTone, controlRollup } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function freshness(expiresAt: Date | null) {
  if (!expiresAt) return "none" as const;
  const days = (expiresAt.getTime() - Date.now()) / 86400000;
  if (days < 0) return "expired" as const;
  if (days < 14) return "expiring" as const;
  return "fresh" as const;
}

export default async function AuditRoom({ params }: { params: { id: string } }) {
  const audit = await prisma.audit.findUnique({
    where: { id: params.id },
    include: {
      framework: true,
      findings: { include: { control: true }, orderBy: { severity: "desc" } },
    },
  });
  if (!audit) notFound();

  const controls = await prisma.control.findMany({
    where: { frameworkId: audit.frameworkId },
    orderBy: { code: "asc" },
    include: {
      owner: true,
      tests: true,
      _count: { select: { evidenceLinks: true } },
      findings: { where: { auditId: audit.id } },
    },
  });

  const evidence = await prisma.evidence.findMany({
    where: { links: { some: { control: { frameworkId: audit.frameworkId } } } },
    select: { expiresAt: true },
  });

  const roll = controlRollup(controls);
  const totalTests = controls.reduce((n, c) => n + c.tests.length, 0);
  const passingTests = controls.reduce((n, c) => n + c.tests.filter((t) => t.status === "PASS").length, 0);
  const testRate = totalTests === 0 ? 0 : Math.round((passingTests / totalTests) * 100);
  const evFresh = evidence.filter((e) => freshness(e.expiresAt) === "fresh" || freshness(e.expiresAt) === "none").length;
  const evStale = evidence.length - evFresh;
  const openFindings = audit.findings.filter((f) => f.status !== "RESOLVED").length;
  const noEvidence = controls.filter((c) => c.status !== "NOT_APPLICABLE" && c._count.evidenceLinks === 0).length;

  return (
    <div>
      <Breadcrumb items={[{ label: "Audits", href: "/audits" }, { label: audit.name }]} />
      <PageHeader
        title={audit.name}
        subtitle={`${audit.framework.name.split(" (")[0]} · ${audit.type.replace("_", " ")} · Auditor of record: ${audit.auditor ?? "TBD"}`}
        actions={
          <>
            <StatusPill label={pill(audit.status).label} tone={pill(audit.status).tone} />
            <a className="btn-outline no-print" href={`/api/export/audit/${audit.id}?type=controls`}>
              <Download className="h-4 w-4" /> Control matrix
            </a>
            <a className="btn-outline no-print" href={`/api/export/audit/${audit.id}?type=evidence`}>
              <Download className="h-4 w-4" /> Evidence index
            </a>
            <PrintButton />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Readiness" value={`${roll.coverage}%`} hint={`${roll.ok}/${roll.total} healthy`} tone={roll.coverage > 80 ? "green" : roll.coverage > 50 ? "amber" : "red"} />
        <StatCard label="Controls in scope" value={roll.total} hint={`${roll.notApplicable} N/A`} tone="slate" />
        <StatCard label="Tests passing" value={`${testRate}%`} hint={`${passingTests}/${totalTests} automated`} tone={testRate > 80 ? "green" : "amber"} />
        <StatCard label="Evidence current" value={evFresh} hint={evStale ? `${evStale} stale/expired` : "all fresh"} tone={evStale ? "amber" : "green"} />
        <StatCard label="Open findings" value={openFindings} hint={`${audit.findings.length} total`} tone={openFindings ? "red" : "green"} />
      </div>

      <Card className="mb-6 flex items-start gap-3 border-brand-100 bg-brand-50/40 p-4 no-print">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <div className="text-sm text-slate-600">
          <span className="font-medium text-slate-800">Reviewing this engagement?</span> Every in-scope control is listed below with its
          status, automated test results, and linked evidence. Click any control to open its full evidence trail, or export the{" "}
          <span className="font-medium">control matrix</span> / <span className="font-medium">evidence index</span> as CSV.
          {noEvidence > 0 && <> {noEvidence} in-scope control{noEvidence === 1 ? "" : "s"} currently {noEvidence === 1 ? "has" : "have"} no evidence linked — flagged in the table.</>}
        </div>
      </Card>

      {audit.findings.length > 0 && (
        <Card className="mb-6 p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-rose-500" /> Findings ({openFindings} open / {audit.findings.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {audit.findings.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-800">{f.title}</span>
                    {f.control && (
                      <Link href={`/controls/${f.control.id}`} className="font-mono text-xs text-brand-600 hover:underline">
                        {f.control.code}
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{f.detail}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusPill label={pill(f.severity).label} tone={severityTone(f.severity)} dot={false} />
                  <StatusPill label={pill(f.status).label} tone={pill(f.status).tone} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <ListChecks className="h-4 w-4 text-brand-500" />
          <h3 className="text-sm font-semibold text-slate-900">Control coverage matrix</h3>
          <span className="text-xs text-slate-400">{controls.length} controls</span>
        </div>
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Control</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3 text-center">Tests</th>
              <th className="px-4 py-3 text-center">Evidence</th>
              <th className="px-4 py-3 text-center">Findings</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {controls.map((c) => {
              const failing = c.tests.filter((t) => t.status === "FAIL").length;
              const open = c.findings.filter((f) => f.status !== "RESOLVED").length;
              const naFlag = c.status !== "NOT_APPLICABLE";
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-600">
                    <Link href={`/controls/${c.id}`}>{c.code}</Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/controls/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600">{c.title}</Link>
                    <p className="text-xs text-slate-400">{c.category}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{c.owner?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-center text-slate-600">
                    {c.tests.length}
                    {failing > 0 && <span className="ml-1 text-rose-500">({failing}✗)</span>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {c._count.evidenceLinks > 0 ? (
                      <span className="text-slate-600">{c._count.evidenceLinks}</span>
                    ) : naFlag ? (
                      <span className="text-rose-500" title="No evidence linked">0</span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600">{open > 0 ? <span className="text-rose-500">{open}</span> : "—"}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(c.status).label} tone={pill(c.status).tone} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Engagement details</h3>
          <dl className="space-y-3 text-sm">
            <Row label="Framework" value={audit.framework.name.split(" (")[0]} />
            <Row label="Type" value={audit.type.replace("_", " ")} />
            <Row label="Auditor of record" value={audit.auditor ?? "TBD"} />
            <Row label="Period start" value={audit.periodStart ? formatDate(audit.periodStart) : "—"} />
            <Row label="Period end" value={audit.periodEnd ? formatDate(audit.periodEnd) : "—"} />
          </dl>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
              <span>Evidence coverage</span>
              <span>{roll.total - noEvidence}/{roll.total}</span>
            </div>
            <ProgressBar value={roll.total === 0 ? 0 : Math.round(((roll.total - noEvidence) / roll.total) * 100)} tone="brand" />
          </div>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FolderLock className="h-4 w-4 text-brand-500" /> Evidence freshness
          </h3>
          <p className="text-sm text-slate-600">
            {evidence.length} evidence artifacts are linked to in-scope controls. {evFresh} are current and {evStale} are expiring or expired.
            Review the full <Link href="/evidence" className="text-brand-600 hover:underline">evidence register</Link> for collection dates and freshness windows.
          </p>
        </Card>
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
