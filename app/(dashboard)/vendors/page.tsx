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

export default async function VendorsPage() {
  const vendors = await prisma.vendor.findMany({ include: { owner: true }, orderBy: { name: "asc" } });
  const highRisk = vendors.filter((v) => v.riskTier === "HIGH" || v.riskTier === "CRITICAL").length;
  const subprocessors = vendors.filter((v) => v.isSubprocessor).length;
  const reviewOverdue = vendors.filter((v) => v.nextReviewAt && v.nextReviewAt.getTime() < Date.now()).length;

  return (
    <div>
      <PageHeader title="Vendors" subtitle="Third-party risk register with tiering, SOC 2 / DPA status and GDPR sub-processor tracking." />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Vendors" value={vendors.length} tone="slate" />
        <StatCard label="High / critical" value={highRisk} tone={highRisk ? "red" : "green"} />
        <StatCard label="Sub-processors" value={subprocessors} tone="slate" />
        <StatCard label="Review overdue" value={reviewOverdue} tone={reviewOverdue ? "amber" : "green"} />
      </div>

      <Card className="overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Data accessed</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3 text-center">PII</th>
              <th className="px-4 py-3 text-center">Sub-proc</th>
              <th className="px-4 py-3 text-center">SOC 2</th>
              <th className="px-4 py-3 text-center">DPA</th>
              <th className="px-4 py-3">Next review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vendors.map((v) => {
              const overdue = v.nextReviewAt && v.nextReviewAt.getTime() < Date.now();
              return (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/vendors/${v.id}`} className="font-medium text-slate-800 hover:text-brand-600">{v.name}</Link>
                    <p className="text-xs text-slate-400">{v.category}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{v.dataAccessed}</td>
                  <td className="px-4 py-3"><StatusPill label={pill(v.riskTier).label} tone={pill(v.riskTier).tone} dot={false} /></td>
                  <td className="px-4 py-3"><div className="flex justify-center"><Bool value={v.handlesPii} /></div></td>
                  <td className="px-4 py-3"><div className="flex justify-center"><Bool value={v.isSubprocessor} /></div></td>
                  <td className="px-4 py-3"><div className="flex justify-center"><Bool value={v.hasSoc2} /></div></td>
                  <td className="px-4 py-3"><div className="flex justify-center"><Bool value={v.dpaSigned} /></div></td>
                  <td className={`whitespace-nowrap px-4 py-3 text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-500"}`}>{formatDate(v.nextReviewAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
