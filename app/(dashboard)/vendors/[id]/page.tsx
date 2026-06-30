import { notFound } from "next/navigation";
import { Check, X, ShieldCheck, FileText } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function Bool({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1 text-emerald-600"><Check className="h-4 w-4" /> Yes</span>
  ) : (
    <span className="inline-flex items-center gap-1 text-rose-500"><X className="h-4 w-4" /> No</span>
  );
}

export default async function VendorDetail({ params }: { params: { id: string } }) {
  const vendor = await prisma.vendor.findUnique({
    where: { id: params.id },
    include: { owner: true, reviews: { orderBy: { reviewedAt: "desc" } } },
  });
  if (!vendor) notFound();

  const overdue = vendor.nextReviewAt && vendor.nextReviewAt.getTime() < Date.now();

  return (
    <div>
      <Breadcrumb items={[{ label: "Vendors", href: "/vendors" }, { label: vendor.name }]} />
      <PageHeader
        title={vendor.name}
        subtitle={`${vendor.category} · ${vendor.dataAccessed}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusPill label={pill(vendor.riskTier).label} tone={pill(vendor.riskTier).tone} dot={false} />
            <StatusPill label={pill(vendor.status).label} tone={pill(vendor.status).tone} />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-brand-500" /> Due diligence
            </h3>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <Row label="Processes PII" value={<Bool value={vendor.handlesPii} />} />
              <Row label="GDPR sub-processor" value={<Bool value={vendor.isSubprocessor} />} />
              <Row label="SOC 2 report on file" value={<Bool value={vendor.hasSoc2} />} />
              <Row label="DPA signed" value={<Bool value={vendor.dpaSigned} />} />
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-brand-500" /> Review history ({vendor.reviews.length})
            </h3>
            {vendor.reviews.length === 0 ? (
              <p className="text-sm text-slate-400">No reviews recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {vendor.reviews.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{r.reviewer}</p>
                      <p className="text-xs text-slate-400">{r.notes ?? "No notes"}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusPill label={pill(r.riskTier).label} tone={pill(r.riskTier).tone} dot={false} />
                      <span className="text-xs text-slate-400">{formatDate(r.reviewedAt)}</span>
                    </div>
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
              <Row label="Owner" value={vendor.owner?.name ?? "Unassigned"} />
              <Row label="Risk tier" value={pill(vendor.riskTier).label} />
              <Row label="Last review" value={formatDate(vendor.lastReviewAt)} />
              <Row
                label="Next review"
                value={
                  <span className={overdue ? "font-medium text-rose-600" : undefined}>
                    {formatDate(vendor.nextReviewAt)}{overdue ? " (overdue)" : ""}
                  </span>
                }
              />
              <Row label="Onboarded" value={formatDate(vendor.createdAt)} />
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
