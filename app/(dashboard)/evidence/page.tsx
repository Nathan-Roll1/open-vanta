import { FileText, Image, FileCode, ScrollText, Ticket, BadgeCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const typeIcon: Record<string, React.ElementType> = {
  DOCUMENT: FileText,
  SCREENSHOT: Image,
  CONFIG_EXPORT: FileCode,
  LOG: ScrollText,
  TICKET: Ticket,
  ATTESTATION: BadgeCheck,
};

function freshness(expiresAt: Date | null) {
  if (!expiresAt) return { label: "No expiry", tone: "slate" as const };
  const days = Math.round((expiresAt.getTime() - Date.now()) / 86400000);
  if (days < 0) return { label: "Expired", tone: "red" as const };
  if (days < 14) return { label: `Expiring (${days}d)`, tone: "amber" as const };
  return { label: `Fresh (${days}d)`, tone: "green" as const };
}

export default async function EvidencePage() {
  const evidence = await prisma.evidence.findMany({
    include: { links: { include: { control: true } } },
    orderBy: { collectedAt: "desc" },
  });

  const expired = evidence.filter((e) => e.expiresAt && e.expiresAt.getTime() < Date.now()).length;
  const expiring = evidence.filter((e) => {
    if (!e.expiresAt) return false;
    const d = (e.expiresAt.getTime() - Date.now()) / 86400000;
    return d >= 0 && d < 14;
  }).length;

  return (
    <div>
      <PageHeader title="Evidence" subtitle="Collected artifacts mapped to controls. Freshness is tracked for Type II coverage." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="Evidence items" value={evidence.length} tone="slate" />
        <StatCard label="Expiring soon" value={expiring} tone={expiring ? "amber" : "green"} />
        <StatCard label="Expired" value={expired} tone={expired ? "red" : "green"} />
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Evidence</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Mapped controls</th>
              <th className="px-4 py-3">Collected</th>
              <th className="px-4 py-3">Freshness</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {evidence.map((e) => {
              const Icon = typeIcon[e.type] ?? FileText;
              const f = freshness(e.expiresAt);
              return (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{e.name}</p>
                    {e.description && <p className="text-xs text-slate-400">{e.description}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Icon className="h-3.5 w-3.5" /> {e.type.replace("_", " ").toLowerCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {e.links.map((l) => (
                        <span key={l.id} className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[11px] text-brand-700">{l.control.code}</span>
                      ))}
                      {e.links.length === 0 && <span className="text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDate(e.collectedAt)}</td>
                  <td className="px-4 py-3"><StatusPill label={f.label} tone={f.tone} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
