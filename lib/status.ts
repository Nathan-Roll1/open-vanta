// Central mapping of domain enum values to StatusPill tones + human labels,
// plus small roll-up helpers shared across pages.

type Tone = "green" | "amber" | "red" | "slate" | "blue" | "violet";

export type PillSpec = { label: string; tone: Tone };

const map: Record<string, PillSpec> = {
  // ControlStatus
  OK: { label: "Healthy", tone: "green" },
  AT_RISK: { label: "At risk", tone: "amber" },
  FAILING: { label: "Failing", tone: "red" },
  NOT_APPLICABLE: { label: "N/A", tone: "slate" },
  PENDING: { label: "Pending", tone: "slate" },
  // TestStatus
  PASS: { label: "Pass", tone: "green" },
  FAIL: { label: "Fail", tone: "red" },
  ERROR: { label: "Error", tone: "amber" },
  NOT_RUN: { label: "Not run", tone: "slate" },
  // ConnectionStatus
  CONNECTED: { label: "Connected", tone: "green" },
  DISCONNECTED: { label: "Disconnected", tone: "slate" },
  // PolicyStatus
  DRAFT: { label: "Draft", tone: "slate" },
  IN_REVIEW: { label: "In review", tone: "amber" },
  APPROVED: { label: "Approved", tone: "blue" },
  PUBLISHED: { label: "Published", tone: "green" },
  ARCHIVED: { label: "Archived", tone: "slate" },
  // RiskStatus
  IDENTIFIED: { label: "Identified", tone: "amber" },
  ASSESSED: { label: "Assessed", tone: "blue" },
  MITIGATING: { label: "Mitigating", tone: "violet" },
  ACCEPTED: { label: "Accepted", tone: "slate" },
  CLOSED: { label: "Closed", tone: "green" },
  // RiskTier
  LOW: { label: "Low", tone: "green" },
  MEDIUM: { label: "Medium", tone: "amber" },
  HIGH: { label: "High", tone: "red" },
  CRITICAL: { label: "Critical", tone: "red" },
  // VendorStatus / EmploymentStatus
  PROSPECTIVE: { label: "Prospective", tone: "slate" },
  ACTIVE: { label: "Active", tone: "green" },
  OFFBOARDED: { label: "Offboarded", tone: "slate" },
  ONBOARDING: { label: "Onboarding", tone: "amber" },
  // AccessReview / AccessDecision
  OPEN: { label: "Open", tone: "amber" },
  COMPLETED: { label: "Completed", tone: "green" },
  KEEP: { label: "Keep", tone: "green" },
  REVOKE: { label: "Revoke", tone: "red" },
  // AuditStatus
  PLANNED: { label: "Planned", tone: "slate" },
  IN_PROGRESS: { label: "In progress", tone: "blue" },
  // FindingSeverity / FindingStatus
  REMEDIATING: { label: "Remediating", tone: "violet" },
  RESOLVED: { label: "Resolved", tone: "green" },
  // DsarStatus
  RECEIVED: { label: "Received", tone: "amber" },
  REJECTED: { label: "Rejected", tone: "red" },
  // BreachStatus
  CONTAINED: { label: "Contained", tone: "amber" },
  // TaskStatus
  TODO: { label: "To do", tone: "slate" },
  DONE: { label: "Done", tone: "green" },
  // QuestionnaireStatus
  SUBMITTED: { label: "Submitted", tone: "green" },
};

export function pill(value: string | null | undefined): PillSpec {
  if (!value) return { label: "—", tone: "slate" };
  return map[value] ?? { label: value.replace(/_/g, " ").toLowerCase(), tone: "slate" };
}

export function severityTone(sev: string): Tone {
  return sev === "HIGH" ? "red" : sev === "MEDIUM" ? "amber" : "slate";
}

// Roll-up of a set of control statuses into headline coverage numbers.
export function controlRollup<T extends { status: string }>(controls: T[]) {
  const applicable = controls.filter((c) => c.status !== "NOT_APPLICABLE");
  const ok = applicable.filter((c) => c.status === "OK").length;
  const atRisk = applicable.filter((c) => c.status === "AT_RISK").length;
  const failing = applicable.filter((c) => c.status === "FAILING").length;
  const pending = applicable.filter((c) => c.status === "PENDING").length;
  const total = applicable.length;
  const coverage = total === 0 ? 0 : Math.round((ok / total) * 100);
  return { total, ok, atRisk, failing, pending, coverage, notApplicable: controls.length - applicable.length };
}
