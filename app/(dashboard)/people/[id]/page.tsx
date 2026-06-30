import { notFound } from "next/navigation";
import { Check, X, UserCog, KeyRound, ListChecks } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function Bool({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1 text-emerald-600"><Check className="h-4 w-4" /> Complete</span>
  ) : (
    <span className="inline-flex items-center gap-1 text-rose-500"><X className="h-4 w-4" /> Missing</span>
  );
}

export default async function EmployeeDetail({ params }: { params: { id: string } }) {
  const employee = await prisma.employee.findUnique({
    where: { id: params.id },
    include: {
      accounts: { orderBy: { system: "asc" } },
      acknowledgements: { include: { policy: true }, orderBy: { policy: { name: "asc" } } },
      jmlTasks: { orderBy: { order: "asc" } },
    },
  });
  if (!employee) notFound();

  const acked = employee.acknowledgements.filter((a) => a.acknowledgedAt).length;
  const jmlKind = employee.jmlTasks[0]?.kind;
  const jmlDone = employee.jmlTasks.filter((t) => t.done).length;

  return (
    <div>
      <Breadcrumb items={[{ label: "People", href: "/people" }, { label: employee.name }]} />
      <PageHeader
        title={employee.name}
        subtitle={`${employee.jobTitle} · ${employee.department}`}
        actions={<StatusPill label={pill(employee.status).label} tone={pill(employee.status).tone} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <UserCog className="h-4 w-4 text-brand-500" /> Onboarding & compliance
            </h3>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <Row label="Background check" value={<Bool value={employee.backgroundCheck} />} />
              <Row label="Confidentiality / NDA" value={<Bool value={employee.ndaSigned} />} />
              <Row label="Security training" value={<Bool value={employee.securityTraining} />} />
              <Row label="Training due" value={formatDate(employee.trainingDueAt)} />
            </dl>
          </Card>

          {employee.jmlTasks.length > 0 && (
            <Card className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ListChecks className="h-4 w-4 text-brand-500" /> {jmlKind === "OFFBOARDING" ? "Offboarding" : "Onboarding"} checklist ({jmlDone}/{employee.jmlTasks.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {employee.jmlTasks.map((t) => {
                  const overdue = !t.done && t.dueAt && t.dueAt.getTime() < Date.now();
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="flex items-center gap-2 text-sm">
                        {t.done ? <Check className="h-4 w-4 text-emerald-500" /> : <span className="h-4 w-4 rounded-full border border-slate-300" />}
                        <span className={t.done ? "text-slate-500 line-through" : "text-slate-700"}>{t.title}</span>
                      </span>
                      {t.done ? (
                        <span className="text-xs text-emerald-600">Done {formatDate(t.completedAt)}</span>
                      ) : (
                        <span className={`text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-400"}`}>Due {formatDate(t.dueAt)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-brand-500" /> System accounts ({employee.accounts.length})
            </h3>
            {employee.accounts.length === 0 ? (
              <p className="text-sm text-slate-400">No provisioned accounts.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {employee.accounts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{a.system}</p>
                      <p className="text-xs text-slate-400">{a.username} · {a.roleName}</p>
                    </div>
                    <StatusPill label={a.active ? "Active" : "Disabled"} tone={a.active ? "green" : "slate"} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Policy acknowledgements ({acked}/{employee.acknowledgements.length})
            </h3>
            {employee.acknowledgements.length === 0 ? (
              <p className="text-sm text-slate-400">No policies assigned.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {employee.acknowledgements.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-sm text-slate-700">{a.policy.name}</span>
                    {a.acknowledgedAt ? (
                      <span className="text-xs text-emerald-600">Acknowledged {formatDate(a.acknowledgedAt)}</span>
                    ) : (
                      <StatusPill label="Pending" tone="amber" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Details</h3>
            <dl className="space-y-3 text-sm">
              <Row label="Email" value={employee.email} />
              <Row label="Department" value={employee.department} />
              <Row label="Start date" value={formatDate(employee.startDate)} />
              <Row label="End date" value={formatDate(employee.endDate)} />
            </dl>
          </Card>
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
