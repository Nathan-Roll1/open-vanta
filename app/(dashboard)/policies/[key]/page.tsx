import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function renderMarkdown(md: string) {
  // Lightweight, dependency-free markdown rendering for the seeded policy bodies.
  const lines = md.split("\n");
  const out: React.ReactNode[] = [];
  let table: string[][] = [];
  const flushTable = () => {
    if (table.length === 0) return;
    const [head, , ...rows] = table;
    out.push(
      <table key={`t${out.length}`} className="my-3 w-full border-collapse text-sm">
        <thead>
          <tr>{head.map((h, i) => <th key={i} className="border-b border-slate-200 px-2 py-1 text-left text-xs font-semibold text-slate-500">{h.trim()}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} className="border-b border-slate-100 px-2 py-1 text-slate-600">{c.trim()}</td>)}</tr>)}
        </tbody>
      </table>,
    );
    table = [];
  };
  for (const line of lines) {
    if (line.startsWith("|")) {
      table.push(line.replace(/^\||\|$/g, "").split("|"));
      continue;
    }
    flushTable();
    if (line.startsWith("# ")) out.push(<h1 key={out.length} className="mb-2 text-xl font-semibold text-slate-900">{line.slice(2)}</h1>);
    else if (line.startsWith("## ")) out.push(<h2 key={out.length} className="mb-1 mt-4 text-base font-semibold text-slate-800">{line.slice(3)}</h2>);
    else if (line.startsWith("> ")) out.push(<p key={out.length} className="my-2 border-l-2 border-brand-200 pl-3 text-sm text-slate-500">{line.slice(2)}</p>);
    else if (line.startsWith("- ")) out.push(<li key={out.length} className="ml-5 list-disc text-sm text-slate-600">{line.slice(2)}</li>);
    else if (line.trim()) out.push(<p key={out.length} className="my-1.5 text-sm leading-relaxed text-slate-600">{line}</p>);
  }
  flushTable();
  return out;
}

export default async function PolicyDetail({ params }: { params: { key: string } }) {
  const [policy, employeeCount] = await Promise.all([
    prisma.policy.findUnique({
      where: { key: params.key },
      include: { acknowledgements: { include: { employee: true } } },
    }),
    prisma.employee.count(),
  ]);
  if (!policy) notFound();

  const acked = policy.acknowledgements.filter((a) => a.acknowledgedAt);
  const pending = policy.acknowledgements.filter((a) => !a.acknowledgedAt);
  const ackPct = employeeCount ? Math.round((acked.length / employeeCount) * 100) : 0;

  return (
    <div>
      <Breadcrumb items={[{ label: "Policies", href: "/policies" }, { label: policy.name }]} />
      <PageHeader
        title={policy.name}
        subtitle={`Version ${policy.version} · Owner ${policy.ownerName ?? "—"}`}
        actions={<StatusPill label={pill(policy.status).label} tone={pill(policy.status).tone} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">{renderMarkdown(policy.content)}</Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Lifecycle</h3>
            <dl className="space-y-2 text-sm">
              <Row label="Status" value={pill(policy.status).label} />
              <Row label="Approved" value={formatDate(policy.approvedAt)} />
              <Row label="Review due" value={formatDate(policy.reviewDueAt)} />
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Acknowledgement</h3>
            <div className="flex items-center gap-2">
              <ProgressBar value={ackPct} tone={ackPct === 100 ? "green" : ackPct > 60 ? "amber" : "red"} />
              <span className="text-sm font-semibold text-slate-700">{ackPct}%</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">{acked.length} of {employeeCount} acknowledged</p>
            {pending.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-medium text-slate-500">Pending:</p>
                <ul className="mt-1 space-y-1 text-xs text-slate-500">
                  {pending.map((a) => <li key={a.id}>{a.employee.name}</li>)}
                </ul>
              </div>
            )}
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
