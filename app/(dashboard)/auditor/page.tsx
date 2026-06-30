import Link from "next/link";
import { Download, ArrowRight, ShieldCheck, FolderLock, FileText, ScrollText } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill, controlRollup } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AuditorWorkspace() {
  const audits = await prisma.audit.findMany({
    include: {
      framework: { include: { controls: { select: { status: true } } } },
      _count: { select: { findings: true } },
      findings: { select: { status: true } },
    },
    orderBy: { periodStart: "desc" },
  });

  const [evidenceCount, expiredEvidence, publishedPolicies, failingControls] = await Promise.all([
    prisma.evidence.count(),
    prisma.evidence.count({ where: { expiresAt: { lt: new Date() } } }),
    prisma.policy.count({ where: { status: "PUBLISHED" } }),
    prisma.control.count({ where: { status: "FAILING" } }),
  ]);

  const activeAudits = audits.filter((a) => a.status === "IN_PROGRESS").length;

  return (
    <div>
      <PageHeader
        title="Auditor workspace"
        subtitle="A read-only home for external auditors: in-scope engagements, control readiness, evidence and exportable packets."
      />

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 border-brand-100 bg-brand-50/40 p-5">
        <div className="text-sm text-slate-600">
          <p className="font-medium text-slate-800">Welcome — here is everything you need to perform your review.</p>
          <p className="mt-1">
            Open an engagement to see each control with its test results and evidence, or jump straight to the{" "}
            <Link href="/controls" className="text-brand-600 hover:underline">control library</Link>,{" "}
            <Link href="/evidence" className="text-brand-600 hover:underline">evidence register</Link> and{" "}
            <Link href="/policies" className="text-brand-600 hover:underline">policies</Link>.
          </p>
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active engagements" value={activeAudits} hint={`${audits.length} total`} tone="brand" icon={<ScrollText className="h-4 w-4" />} />
        <StatCard label="Evidence artifacts" value={evidenceCount} hint={expiredEvidence ? `${expiredEvidence} expired` : "all current"} tone={expiredEvidence ? "amber" : "green"} icon={<FolderLock className="h-4 w-4" />} />
        <StatCard label="Published policies" value={publishedPolicies} tone="slate" icon={<FileText className="h-4 w-4" />} />
        <StatCard label="Failing controls" value={failingControls} tone={failingControls ? "red" : "green"} icon={<ShieldCheck className="h-4 w-4" />} />
      </div>

      <h3 className="mb-3 text-sm font-semibold text-slate-700">Engagements</h3>
      <div className="space-y-4">
        {audits.map((a) => {
          const roll = controlRollup(a.framework.controls);
          const open = a.findings.filter((f) => f.status !== "RESOLVED").length;
          return (
            <Card key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link href={`/audits/${a.id}`} className="text-base font-semibold text-slate-900 hover:text-brand-600">{a.name}</Link>
                    <StatusPill label={pill(a.status).label} tone={pill(a.status).tone} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {a.framework.name.split(" (")[0]} · {a.type.replace("_", " ")} · Auditor: {a.auditor ?? "TBD"}
                    {a.periodStart && <> · {formatDate(a.periodStart)} → {a.periodEnd ? formatDate(a.periodEnd) : "—"}</>}
                  </p>
                  <div className="mt-3 flex max-w-md items-center gap-3">
                    <ProgressBar value={roll.coverage} tone={roll.coverage > 80 ? "green" : roll.coverage > 50 ? "amber" : "red"} />
                    <span className="whitespace-nowrap text-xs text-slate-500">{roll.coverage}% ready · {open} open finding{open === 1 ? "" : "s"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a className="btn-outline px-2.5 py-1.5 text-xs" href={`/api/export/audit/${a.id}?type=controls`} title="Control matrix CSV">
                    <Download className="h-3.5 w-3.5" /> Matrix
                  </a>
                  <a className="btn-outline px-2.5 py-1.5 text-xs" href={`/api/export/audit/${a.id}?type=evidence`} title="Evidence index CSV">
                    <Download className="h-3.5 w-3.5" /> Evidence
                  </a>
                  <Link href={`/audits/${a.id}`} className="btn-primary px-2.5 py-1.5 text-xs">
                    Open <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
