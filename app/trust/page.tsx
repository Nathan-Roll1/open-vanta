import type { Metadata } from "next";
import { ShieldCheck, Lock, Activity, FileText, Building2, Mail, ExternalLink, CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { controlRollup } from "@/lib/status";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trust Center — Acme Inc.",
  description: "Acme Inc.'s security and privacy posture, certifications, and sub-processors.",
};

export default async function TrustCenterPage() {
  const profile = await prisma.trustProfile.findFirst({
    where: { slug: "acme", published: true },
    include: { faqs: { orderBy: { order: "asc" } } },
  });

  // Not published / not configured → minimal notice (still public, no auth).
  if (!profile) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Trust Center unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">This trust page has not been published yet.</p>
      </main>
    );
  }

  const [frameworks, controls, tests, policies, subprocessors] = await Promise.all([
    prisma.framework.findMany({ orderBy: { name: "asc" } }),
    prisma.control.findMany({ select: { status: true, frameworkId: true } }),
    prisma.test.findMany({ select: { status: true } }),
    prisma.policy.findMany({ where: { status: "PUBLISHED" }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ where: { isSubprocessor: true, status: "ACTIVE" }, orderBy: { name: "asc" } }),
  ]);

  const roll = controlRollup(controls);
  const monitored = tests.length;
  const passing = tests.filter((t) => t.status === "PASS").length;
  const testPct = monitored ? Math.round((passing / monitored) * 100) : 0;

  return (
    <main className="min-h-screen bg-slate-50">
      {/* Hero */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 py-12">
          <div className="flex items-center gap-2 text-brand-600">
            <ShieldCheck className="h-6 w-6" />
            <span className="text-sm font-semibold uppercase tracking-wider">Trust Center</span>
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">{profile.headline}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">{profile.description}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {profile.contactEmail && (
              <a href={`mailto:${profile.contactEmail}`} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
                <Mail className="h-4 w-4" /> Request reports (SOC 2 / DPA)
              </a>
            )}
            {profile.statusPageUrl && (
              <a href={profile.statusPageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <ExternalLink className="h-4 w-4" /> System status
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-10 px-6 py-12">
        {/* Posture stats */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <PostureCard icon={<ShieldCheck className="h-5 w-5" />} label="Controls healthy" value={`${roll.coverage}%`} hint={`${roll.ok}/${roll.total} in scope`} />
          <PostureCard icon={<Activity className="h-5 w-5" />} label="Automated tests passing" value={`${testPct}%`} hint={`${passing}/${monitored} monitored`} />
          <PostureCard icon={<FileText className="h-5 w-5" />} label="Published policies" value={policies.length} hint="Reviewed annually" />
          <PostureCard icon={<Building2 className="h-5 w-5" />} label="Sub-processors" value={subprocessors.length} hint="DPAs on file" />
        </section>

        {/* Frameworks */}
        <section>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Compliance & certifications</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {frameworks.map((f) => {
              const fwRoll = controlRollup(controls.filter((c) => c.frameworkId === f.id));
              return (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    <h3 className="font-semibold text-slate-900">{f.name}</h3>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{f.description}</p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${fwRoll.coverage}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">{fwRoll.coverage}% of {fwRoll.total} criteria healthy</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Practices / policies */}
        <section className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900"><Lock className="h-5 w-5 text-brand-500" /> Security practices</h2>
            <ul className="space-y-2 text-sm text-slate-600">
              {[
                "Data encrypted at rest (AES-256) and in transit (TLS 1.2+)",
                "MFA enforced on all systems via SSO",
                "Continuous control monitoring with alerting",
                "Quarterly access reviews & least-privilege",
                "Annual third-party penetration testing",
                "Documented incident response with tabletop exercises",
              ].map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900"><FileText className="h-5 w-5 text-brand-500" /> Published policies</h2>
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {policies.length === 0 ? (
                <p className="px-4 py-4 text-sm text-slate-400">No published policies.</p>
              ) : (
                policies.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="text-sm text-slate-700">{p.name}</span>
                    <span className="text-xs text-slate-400">v{p.version}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Sub-processors */}
        <section>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Sub-processors</h2>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Sub-processor</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3 text-center">Handles PII</th>
                  <th className="px-4 py-3 text-center">DPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subprocessors.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{v.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{v.dataAccessed}</td>
                    <td className="px-4 py-3 text-center">{v.handlesPii ? <CheckCircle2 className="mx-auto h-4 w-4 text-amber-500" /> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-4 py-3 text-center">{v.dpaSigned ? <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" /> : <span className="text-rose-400">No</span>}</td>
                  </tr>
                ))}
                {subprocessors.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-4 text-sm text-slate-400">No sub-processors listed.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ */}
        {profile.faqs.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold text-slate-900">Frequently asked questions</h2>
            <div className="space-y-3">
              {profile.faqs.map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="text-sm font-semibold text-slate-900">{f.question}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="border-t border-slate-200 pt-6 text-xs text-slate-400">
          <p>{profile.companyName} · Live posture as of {formatDate(profile.updatedAt)}. Figures reflect the current state of our continuous compliance monitoring.</p>
          {profile.contactEmail && <p className="mt-1">Questions? <a className="text-brand-600 hover:underline" href={`mailto:${profile.contactEmail}`}>{profile.contactEmail}</a></p>}
        </footer>
      </div>
    </main>
  );
}

function PostureCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between text-brand-500">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
