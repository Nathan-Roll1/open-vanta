import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, ProgressBar } from "@/components/ui";
import { controlRollup } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function FrameworksPage() {
  const frameworks = await prisma.framework.findMany({ include: { controls: true, audits: true } });

  return (
    <div>
      <PageHeader title="Frameworks" subtitle="Compliance frameworks Acme Inc. maintains, with live control coverage." />
      <div className="grid gap-4 md:grid-cols-2">
        {frameworks.map((f) => {
          const roll = controlRollup(f.controls);
          return (
            <Link key={f.id} href={`/frameworks/${f.key}`} className="group">
              <Card className="p-6 transition-colors group-hover:border-brand-300">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{f.name}</h3>
                    {f.version && <p className="text-xs text-slate-400">{f.version}</p>}
                  </div>
                  <ArrowRight className="h-5 w-5 text-slate-300 group-hover:text-brand-500" />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-500">{f.description}</p>
                <div className="mt-4 flex items-center gap-3">
                  <ProgressBar value={roll.coverage} tone={roll.coverage > 80 ? "green" : roll.coverage > 50 ? "amber" : "red"} />
                  <span className="text-sm font-semibold text-slate-700">{roll.coverage}%</span>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                  <Stat label="Controls" value={f.controls.length} />
                  <Stat label="Healthy" value={roll.ok} />
                  <Stat label="Failing" value={roll.failing} />
                  <Stat label="Audits" value={f.audits.length} />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-slate-50 py-2">
      <div className="text-base font-semibold text-slate-900">{value}</div>
      <div className="text-slate-400">{label}</div>
    </div>
  );
}
