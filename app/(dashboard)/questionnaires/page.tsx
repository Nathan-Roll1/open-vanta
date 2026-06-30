import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardList } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, StatCard, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function QuestionnairesPage() {
  const [questionnaires, library] = await Promise.all([
    prisma.securityQuestionnaire.findMany({
      include: { items: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.answerLibraryEntry.findMany({ orderBy: [{ category: "asc" }, { question: "asc" }] }),
  ]);

  const totalItems = questionnaires.reduce((n, q) => n + q.items.length, 0);
  const answeredItems = questionnaires.reduce((n, q) => n + q.items.filter((i) => i.answered).length, 0);
  const inProgress = questionnaires.filter((q) => q.status !== "SUBMITTED").length;

  const byCategory = library.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        title="Security questionnaires"
        subtitle="Respond to inbound customer & prospect security reviews. Answers auto-fill from your reusable answer library."
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Questionnaires" value={questionnaires.length} tone="slate" />
        <StatCard label="In progress" value={inProgress} tone={inProgress ? "amber" : "green"} />
        <StatCard label="Questions answered" value={`${totalItems ? Math.round((answeredItems / totalItems) * 100) : 0}%`} hint={`${answeredItems}/${totalItems}`} tone="brand" />
        <StatCard label="Answer library" value={library.length} hint={`${Object.keys(byCategory).length} categories`} tone="slate" />
      </div>

      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"><ClipboardList className="h-4 w-4 text-brand-500" /> Inbound questionnaires</h3>
      <Card className="mb-8 overflow-hidden">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Questionnaire</th>
              <th className="px-4 py-3">Requester</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3 w-48">Progress</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {questionnaires.map((q) => {
              const answered = q.items.filter((i) => i.answered).length;
              const pct = q.items.length ? Math.round((answered / q.items.length) * 100) : 0;
              const overdue = q.dueAt && q.status !== "SUBMITTED" && q.dueAt.getTime() < Date.now();
              return (
                <tr key={q.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/questionnaires/${q.id}`} className="font-medium text-brand-700 hover:underline">{q.name}</Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{q.requester}</td>
                  <td className={`whitespace-nowrap px-4 py-3 text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-500"}`}>{formatDate(q.dueAt)}</td>
                  <td className="px-4 py-3">
                    <ProgressBar value={pct} tone={pct === 100 ? "green" : "brand"} />
                    <p className="mt-1 text-[11px] text-slate-400">{answered}/{q.items.length} answered</p>
                  </td>
                  <td className="px-4 py-3"><StatusPill label={pill(q.status).label} tone={pill(q.status).tone} /></td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/questionnaires/${q.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"><BookOpen className="h-4 w-4 text-brand-500" /> Answer library</h3>
      <p className="mb-3 text-xs text-slate-400">Reusable, approved answers used to auto-fill questionnaires. Grouped by topic.</p>
      <div className="space-y-3">
        {Object.entries(byCategory).map(([cat]) => (
          <Card key={cat} className="p-5">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{cat}</h4>
            <div className="divide-y divide-slate-100">
              {library.filter((e) => e.category === cat).map((e) => (
                <div key={e.id} className="py-2.5">
                  <p className="text-sm font-medium text-slate-800">{e.question}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{e.answer}</p>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
