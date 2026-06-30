import Link from "next/link";
import { Download, ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill, severityTone } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AuditsPage() {
  const audits = await prisma.audit.findMany({
    include: { framework: true, findings: { include: { control: true } } },
    orderBy: { periodStart: "desc" },
  });

  return (
    <div>
      <PageHeader title="Audits" subtitle="Audit engagements, auditor of record and open findings. Open an engagement for the full audit room." />

      <div className="space-y-6">
        {audits.map((a) => {
          const open = a.findings.filter((f) => f.status !== "RESOLVED").length;
          return (
            <Card key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Link href={`/audits/${a.id}`} className="text-base font-semibold text-slate-900 hover:text-brand-600">{a.name}</Link>
                    <StatusPill label={pill(a.status).label} tone={pill(a.status).tone} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {a.framework.name.split(" (")[0]} · {a.type.replace("_", " ")} · Auditor: {a.auditor ?? "TBD"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="text-right text-xs text-slate-400">
                    <p>Window: {formatDate(a.periodStart)} → {formatDate(a.periodEnd)}</p>
                    <p>{a.findings.length} findings · {open} open</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a className="btn-outline px-2.5 py-1.5 text-xs" href={`/api/export/audit/${a.id}?type=controls`} title="Download control matrix (CSV)">
                      <Download className="h-3.5 w-3.5" /> CSV
                    </a>
                    <Link href={`/audits/${a.id}`} className="btn-primary px-2.5 py-1.5 text-xs">
                      Audit room <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              {a.findings.length > 0 && (
                <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                  {a.findings.map((f) => (
                    <div key={f.id} className="flex items-start justify-between gap-3 py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-800">{f.title}</span>
                          {f.control && <span className="font-mono text-xs text-brand-600">{f.control.code}</span>}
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
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
