import Link from "next/link";
import { Check, X } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function Bool({ value }: { value: boolean }) {
  return value ? <Check className="h-4 w-4 text-emerald-500" /> : <X className="h-4 w-4 text-rose-400" />;
}

export default async function PeoplePage() {
  const employees = await prisma.employee.findMany({
    include: { _count: { select: { accounts: true } } },
    orderBy: [{ status: "asc" }, { name: "asc" }],
  });

  const active = employees.filter((e) => e.status === "ACTIVE").length;
  const trained = employees.filter((e) => e.securityTraining).length;
  const checksDone = employees.filter((e) => e.backgroundCheck).length;

  return (
    <div>
      <PageHeader title="People" subtitle="Personnel security: background checks, confidentiality agreements, security training and the joiner-mover-leaver lifecycle." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Headcount" value={employees.length} tone="slate" />
        <StatCard label="Active" value={active} tone="green" />
        <StatCard label="Training complete" value={`${trained}/${employees.length}`} tone={trained === employees.length ? "green" : "amber"} />
        <StatCard label="Background checks" value={`${checksDone}/${employees.length}`} tone={checksDone === employees.length ? "green" : "amber"} />
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-center">BG check</th>
              <th className="px-4 py-3 text-center">NDA</th>
              <th className="px-4 py-3 text-center">Training</th>
              <th className="px-4 py-3 text-center">Accounts</th>
              <th className="px-4 py-3">Start / end</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/people/${e.id}`} className="font-medium text-slate-800 hover:text-brand-600">{e.name}</Link>
                  <p className="text-xs text-slate-400">{e.jobTitle}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">{e.department}</td>
                <td className="px-4 py-3"><StatusPill label={pill(e.status).label} tone={pill(e.status).tone} /></td>
                <td className="px-4 py-3"><div className="flex justify-center"><Bool value={e.backgroundCheck} /></div></td>
                <td className="px-4 py-3"><div className="flex justify-center"><Bool value={e.ndaSigned} /></div></td>
                <td className="px-4 py-3"><div className="flex justify-center"><Bool value={e.securityTraining} /></div></td>
                <td className="px-4 py-3 text-center text-slate-600">{e._count.accounts}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {formatDate(e.startDate)}{e.endDate ? ` → ${formatDate(e.endDate)}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
