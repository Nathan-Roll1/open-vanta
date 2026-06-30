import { Cloud, KeyRound, GitBranch, Laptop, Users, Ticket, Plug } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const categoryIcon: Record<string, React.ElementType> = {
  CLOUD: Cloud,
  IDENTITY: KeyRound,
  SOURCE_CONTROL: GitBranch,
  MDM: Laptop,
  HRIS: Users,
  TICKETING: Ticket,
};

export default async function IntegrationsPage() {
  const integrations = await prisma.integration.findMany({
    include: { _count: { select: { tests: true, assets: true } } },
    orderBy: { name: "asc" },
  });
  const connected = integrations.filter((i) => i.status === "CONNECTED").length;

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle={`${connected} of ${integrations.length} systems connected. Integrations feed continuous control tests and asset inventory.`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {integrations.map((i) => {
          const Icon = categoryIcon[i.category] ?? Plug;
          return (
            <Card key={i.id} className="p-5">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                  <Icon className="h-5 w-5" />
                </span>
                <StatusPill label={pill(i.status).label} tone={pill(i.status).tone} />
              </div>
              <h3 className="mt-3 font-semibold text-slate-900">{i.name}</h3>
              <p className="mt-1 line-clamp-2 text-xs text-slate-500">{i.description}</p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                <span>{i._count.tests} tests · {i._count.assets} assets</span>
                <span>{i.lastSyncAt ? `synced ${formatDate(i.lastSyncAt)}` : "never synced"}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
