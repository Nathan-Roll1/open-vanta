import { Laptop, Server, Cloud, Database, Smartphone, Box, Check, X } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const typeIcon: Record<string, React.ElementType> = {
  LAPTOP: Laptop,
  MOBILE: Smartphone,
  SERVER: Server,
  CLOUD_RESOURCE: Cloud,
  SAAS_APP: Box,
  REPOSITORY: Box,
  DATASTORE: Database,
};

const deviceChecks = [
  { key: "encrypted", label: "Disk encryption" },
  { key: "screenLock", label: "Screen lock" },
  { key: "antivirus", label: "Antivirus" },
  { key: "firewall", label: "Firewall" },
  { key: "passwordSet", label: "Password" },
  { key: "autoUpdates", label: "Auto-updates" },
  { key: "mdmEnrolled", label: "MDM" },
] as const;

export default async function InventoryPage() {
  const assets = await prisma.asset.findMany({
    include: { device: true, integration: true },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  const devices = assets.filter((a) => a.device);
  const compliant = devices.filter((a) => {
    const d = a.device!;
    return d.encrypted && d.screenLock && d.antivirus && d.firewall && d.mdmEnrolled;
  }).length;

  return (
    <div>
      <PageHeader title="Asset inventory" subtitle="Endpoints, cloud resources and applications in scope, with device compliance posture from MDM." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="Assets" value={assets.length} tone="slate" />
        <StatCard label="Managed devices" value={devices.length} tone="slate" />
        <StatCard label="Device compliant" value={`${compliant}/${devices.length}`} tone={compliant === devices.length ? "green" : "amber"} />
      </div>

      <h3 className="mb-2 text-sm font-semibold text-slate-700">Endpoints</h3>
      <Card className="mb-8 overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Device</th>
              <th className="px-4 py-3">Assigned to</th>
              {deviceChecks.map((c) => <th key={c.key} className="px-2 py-3 text-center">{c.label}</th>)}
              <th className="px-4 py-3">Last check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {devices.map((a) => {
              const d = a.device!;
              return (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{a.name}</p>
                    <p className="text-xs text-slate-400">{d.os}{d.osVersion ? ` ${d.osVersion}` : ""}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{d.assignedToEmail ?? a.ownerEmail ?? "—"}</td>
                  {deviceChecks.map((c) => (
                    <td key={c.key} className="px-2 py-3">
                      <div className="flex justify-center">
                        {d[c.key] ? <Check className="h-4 w-4 text-emerald-500" /> : <X className="h-4 w-4 text-rose-400" />}
                      </div>
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(d.lastCheckAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <h3 className="mb-2 text-sm font-semibold text-slate-700">Cloud & applications</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {assets.filter((a) => !a.device).map((a) => {
          const Icon = typeIcon[a.type] ?? Box;
          return (
            <Card key={a.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Icon className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">{a.name}</p>
                  <p className="truncate font-mono text-xs text-slate-400">{a.identifier ?? a.type.toLowerCase()}</p>
                  {a.integration && <p className="mt-1 text-xs text-slate-400">via {a.integration.name}</p>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
