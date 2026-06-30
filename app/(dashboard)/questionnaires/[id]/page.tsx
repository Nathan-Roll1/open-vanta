import { notFound } from "next/navigation";
import { Sparkles, CheckCircle2, CircleDashed } from "lucide-react";
import { prisma } from "@/lib/db";
import { PageHeader, Card, Breadcrumb, StatCard, ProgressBar } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { pill } from "@/lib/status";
import { matchLibrary } from "@/lib/answers";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function QuestionnaireDetail({ params }: { params: { id: string } }) {
  const [questionnaire, library] = await Promise.all([
    prisma.securityQuestionnaire.findUnique({
      where: { id: params.id },
      include: { items: { orderBy: { order: "asc" } } },
    }),
    prisma.answerLibraryEntry.findMany(),
  ]);
  if (!questionnaire) notFound();

  const answered = questionnaire.items.filter((i) => i.answered).length;
  const pct = questionnaire.items.length ? Math.round((answered / questionnaire.items.length) * 100) : 0;
  const overdue = questionnaire.dueAt && questionnaire.status !== "SUBMITTED" && questionnaire.dueAt.getTime() < Date.now();

  return (
    <div>
      <Breadcrumb items={[{ label: "Questionnaires", href: "/questionnaires" }, { label: questionnaire.name }]} />
      <PageHeader
        title={questionnaire.name}
        subtitle={`Requested by ${questionnaire.requester}`}
        actions={<StatusPill label={pill(questionnaire.status).label} tone={pill(questionnaire.status).tone} />}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Questions" value={questionnaire.items.length} tone="slate" />
        <StatCard label="Answered" value={`${answered}/${questionnaire.items.length}`} tone={answered === questionnaire.items.length ? "green" : "amber"} />
        <StatCard label="Auto-fill coverage" value={`${questionnaire.items.length ? Math.round((questionnaire.items.filter((i) => i.autoFilled).length / questionnaire.items.length) * 100) : 0}%`} hint="from answer library" tone="brand" />
        <StatCard label="Due" value={formatDate(questionnaire.dueAt)} tone={overdue ? "red" : "slate"} />
      </div>

      <Card className="mb-6 p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-700">Completion</span>
          <span className="text-slate-400">{pct}%</span>
        </div>
        <div className="mt-2"><ProgressBar value={pct} tone={pct === 100 ? "green" : "brand"} /></div>
      </Card>

      <div className="space-y-3">
        {questionnaire.items.map((item, idx) => {
          const suggestion = !item.answered ? matchLibrary(item.question, library) : null;
          return (
            <Card key={item.id} className="p-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-xs font-semibold text-slate-400">{idx + 1}.</span>
                <div className="flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-slate-900">{item.question}</p>
                    {item.answered ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Answered</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600"><CircleDashed className="h-3.5 w-3.5" /> Needs answer</span>
                    )}
                  </div>

                  {item.answered && item.answer && (
                    <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                      {item.answer}
                      {item.autoFilled && (
                        <span className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-brand-500"><Sparkles className="h-3 w-3" /> Auto-filled from answer library</span>
                      )}
                    </div>
                  )}

                  {!item.answered && suggestion && (
                    <div className="mt-2 rounded-lg border border-brand-100 bg-brand-50/60 p-3 text-sm text-slate-600">
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-brand-600"><Sparkles className="h-3 w-3" /> Suggested from library · {suggestion.entry.category}</span>
                      <p className="mt-1">{suggestion.entry.answer}</p>
                    </div>
                  )}

                  {!item.answered && !suggestion && (
                    <p className="mt-2 text-xs text-slate-400">No library match — needs a manual answer.</p>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
