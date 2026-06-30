import Link from "next/link";
import {
  ShieldCheck,
  Activity,
  AlertTriangle,
  Building2,
  Laptop,
  Users,
  Scale,
  ListChecks,
  ClipboardList,
  ArrowRight,
} from "lucide-react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { PageHeader, Card, StatCard, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { CoverageDonut, CategoryBars } from "@/components/charts";
import { pill, controlRollup, severityTone } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  if (session?.user?.role === "AUDITOR") redirect("/auditor");

  const [frameworks, tests, openTasks, openFindings, vendors, devices, employees, dsars] = await Promise.all([
    prisma.framework.findMany({ include: { controls: true } }),
    prisma.test.findMany(),
    prisma.task.findMany({ where: { status: { not: "DONE" } }, orderBy: { dueAt: "asc" }, include: { assignee: true } }),
    prisma.finding.findMany({ where: { status: { not: "RESOLVED" } }, include: { audit: true, control: true }, orderBy: { severity: "desc" } }),
    prisma.vendor.findMany(),
    prisma.device.findMany(),
    prisma.employee.findMany(),
    prisma.dataSubjectRequest.findMany({ where: { status: { in: ["RECEIVED", "IN_PROGRESS"] } } }),
  ]);
  const openQuestionnaires = await prisma.securityQuestionnaire.count({ where: { status: { not: "SUBMITTED" } } });

  const soc2 = frameworks.find((f) => f.key === "soc2");
  const gdpr = frameworks.find((f) => f.key === "gdpr");
  const soc2Roll = controlRollup(soc2?.controls ?? []);
  const gdprRoll = controlRollup(gdpr?.controls ?? []);

  const testsPass = tests.filter((t) => t.status === "PASS").length;
  const testsFail = tests.filter((t) => t.status === "FAIL").length;
  const testPct = tests.length ? Math.round((testsPass / tests.length) * 100) : 0;

  const compliantDevices = devices.filter(
    (d) => d.encrypted && d.screenLock && d.antivirus && d.firewall && d.mdmEnrolled,
  ).length;
  const trainingComplete = employees.filter((e) => e.securityTraining).length;

  // SOC2 category coverage for the bar chart
  const byCategory = new Map<string, { ok: number; total: number }>();
  for (const c of soc2?.controls ?? []) {
    if (c.status === "NOT_APPLICABLE") continue;
    const e = byCategory.get(c.category) ?? { ok: 0, total: 0 };
    e.total++;
    if (c.status === "OK") e.ok++;
    byCategory.set(c.category, e);
  }
  const categoryData = Array.from(byCategory.entries())
    .map(([name, v]) => ({ name, coverage: Math.round((v.ok / v.total) * 100) }))
    .sort((a, b) => a.coverage - b.coverage);

  const donut = [
    { name: "Healthy", value: soc2Roll.ok, tone: "green" as const },
    { name: "At risk", value: soc2Roll.atRisk, tone: "amber" as const },
    { name: "Failing", value: soc2Roll.failing, tone: "red" as const },
    { name: "Pending", value: soc2Roll.pending, tone: "slate" as const },
  ];

  return (
    <div>
      <PageHeader
        title="Compliance overview"
        subtitle="Real-time posture across SOC 2 and GDPR for Acme Inc."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="SOC 2 readiness" value={`${soc2Roll.coverage}%`} hint={`${soc2Roll.ok}/${soc2Roll.total} controls healthy`} tone="brand" icon={<ShieldCheck className="h-5 w-5" />} />
        <StatCard label="GDPR readiness" value={`${gdprRoll.coverage}%`} hint={`${gdprRoll.ok}/${gdprRoll.total} articles healthy`} tone="brand" icon={<Scale className="h-5 w-5" />} />
        <StatCard label="Tests passing" value={`${testPct}%`} hint={`${testsFail} failing of ${tests.length}`} tone={testsFail ? "amber" : "green"} icon={<Activity className="h-5 w-5" />} />
        <StatCard label="Open findings" value={openFindings.length} hint="from active audits" tone={openFindings.length ? "red" : "green"} icon={<AlertTriangle className="h-5 w-5" />} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h3 className="text-sm font-semibold text-slate-900">SOC 2 control health</h3>
          <CoverageDonut data={donut} centerLabel="healthy" centerValue={`${soc2Roll.coverage}%`} />
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <Legend tone="green" label={`Healthy (${soc2Roll.ok})`} />
            <Legend tone="amber" label={`At risk (${soc2Roll.atRisk})`} />
            <Legend tone="red" label={`Failing (${soc2Roll.failing})`} />
            <Legend tone="slate" label={`Pending (${soc2Roll.pending})`} />
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Coverage by Common Criteria family</h3>
          <CategoryBars data={categoryData} />
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <MiniStat href="/vendors" icon={<Building2 className="h-4 w-4" />} label="Vendors" value={vendors.length} sub={`${vendors.filter((v) => v.riskTier === "HIGH" || v.riskTier === "CRITICAL").length} high/critical`} />
        <MiniStat href="/inventory" icon={<Laptop className="h-4 w-4" />} label="Devices compliant" value={`${compliantDevices}/${devices.length}`} sub="endpoint posture" />
        <MiniStat href="/people" icon={<Users className="h-4 w-4" />} label="Training complete" value={`${trainingComplete}/${employees.length}`} sub="security awareness" />
        <MiniStat href="/questionnaires" icon={<ClipboardList className="h-4 w-4" />} label="Questionnaires" value={openQuestionnaires} sub="in progress" />
        <MiniStat href="/privacy" icon={<Scale className="h-4 w-4" />} label="Open DSARs" value={dsars.length} sub="within SLA" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-rose-500" /> Open audit findings
            </h3>
            <Link href="/audits" className="text-xs text-brand-600 hover:underline">View audits</Link>
          </div>
          <div className="space-y-3">
            {openFindings.length === 0 && <p className="text-sm text-slate-400">No open findings.</p>}
            {openFindings.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0">
                <div>
                  <p className="text-sm font-medium text-slate-800">{f.title}</p>
                  <p className="text-xs text-slate-400">{f.control?.code} &middot; {f.audit.name}</p>
                </div>
                <StatusPill label={pill(f.severity).label} tone={severityTone(f.severity)} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ListChecks className="h-4 w-4 text-brand-500" /> My remediation tasks
            </h3>
          </div>
          <div className="space-y-3">
            {openTasks.length === 0 && <p className="text-sm text-slate-400">No open tasks.</p>}
            {openTasks.map((t) => (
              <div key={t.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0">
                <div>
                  <p className="text-sm font-medium text-slate-800">{t.title}</p>
                  <p className="text-xs text-slate-400">
                    {t.assignee?.name ?? "Unassigned"} &middot; due {formatDate(t.dueAt)}
                  </p>
                </div>
                <StatusPill label={pill(t.status).label} tone={pill(t.status).tone} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Frameworks</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {frameworks.map((f) => {
              const roll = controlRollup(f.controls);
              return (
                <Link key={f.id} href={`/frameworks/${f.key}`} className="group rounded-xl border border-slate-200 p-4 transition-colors hover:border-brand-300">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{f.name}</span>
                    <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-brand-500" />
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={roll.coverage} tone={roll.coverage > 80 ? "green" : roll.coverage > 50 ? "amber" : "red"} />
                    <span className="text-sm font-semibold text-slate-700">{roll.coverage}%</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{roll.total} applicable controls &middot; {roll.failing} failing</p>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Legend({ tone, label }: { tone: "green" | "amber" | "red" | "slate"; label: string }) {
  const c: Record<string, string> = { green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-rose-500", slate: "bg-slate-300" };
  return (
    <span className="flex items-center gap-1.5 text-slate-500">
      <span className={`h-2 w-2 rounded-full ${c[tone]}`} />
      {label}
    </span>
  );
}

function MiniStat({ href, icon, label, value, sub }: { href: string; icon: React.ReactNode; label: string; value: React.ReactNode; sub: string }) {
  return (
    <Link href={href} className="card flex items-center gap-4 p-4 transition-colors hover:border-brand-300">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{icon}</span>
      <div>
        <p className="text-lg font-semibold text-slate-900">{value}</p>
        <p className="text-xs text-slate-400">{label} &middot; {sub}</p>
      </div>
    </Link>
  );
}
