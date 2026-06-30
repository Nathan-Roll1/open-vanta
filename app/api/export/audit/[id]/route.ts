import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toCsv } from "@/lib/csv";
import { pill } from "@/lib/status";

export const dynamic = "force-dynamic";

function freshnessLabel(expiresAt: Date | null): string {
  if (!expiresAt) return "No expiry";
  const days = Math.round((expiresAt.getTime() - Date.now()) / 86400000);
  if (days < 0) return "Expired";
  if (days < 14) return `Expiring (${days}d)`;
  return `Fresh (${days}d)`;
}

function isoDate(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const type = new URL(req.url).searchParams.get("type") ?? "controls";

  const audit = await prisma.audit.findUnique({
    where: { id: params.id },
    include: { framework: true },
  });
  if (!audit) return new Response("Not found", { status: 404 });

  const controls = await prisma.control.findMany({
    where: { frameworkId: audit.frameworkId },
    orderBy: { code: "asc" },
    include: {
      owner: true,
      tests: true,
      _count: { select: { evidenceLinks: true } },
      findings: { where: { auditId: audit.id } },
    },
  });

  const slug = audit.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  let csv: string;
  let filename: string;

  if (type === "evidence") {
    const evidence = await prisma.evidence.findMany({
      where: { links: { some: { control: { frameworkId: audit.frameworkId } } } },
      orderBy: { collectedAt: "desc" },
      include: { links: { include: { control: true } } },
    });
    const rows: (string | number)[][] = [
      ["Evidence", "Type", "Mapped controls", "Collected", "Expires", "Freshness"],
    ];
    for (const e of evidence) {
      rows.push([
        e.name,
        e.type,
        e.links.map((l) => l.control.code).join(" "),
        isoDate(e.collectedAt),
        isoDate(e.expiresAt),
        freshnessLabel(e.expiresAt),
      ]);
    }
    csv = toCsv(rows);
    filename = `${slug}-evidence-index.csv`;
  } else {
    const rows: (string | number)[][] = [
      ["Code", "Control", "Category", "Status", "Owner", "Tests", "Tests failing", "Evidence", "Open findings", "Last updated"],
    ];
    for (const c of controls) {
      const failing = c.tests.filter((t) => t.status === "FAIL").length;
      const openFindings = c.findings.filter((f) => f.status !== "RESOLVED").length;
      rows.push([
        c.code,
        c.title,
        c.category,
        pill(c.status).label,
        c.owner?.name ?? "Unassigned",
        c.tests.length,
        failing,
        c._count.evidenceLinks,
        openFindings,
        isoDate(c.updatedAt),
      ]);
    }
    csv = toCsv(rows);
    filename = `${slug}-control-matrix.csv`;
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
