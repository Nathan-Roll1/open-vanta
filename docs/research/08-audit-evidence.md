# OpenVanta — Audit Management & Evidence Lifecycle (SOC 2 + GDPR)

**Research report for the parent build agent**
**Topic:** End-to-end audit projects, the evidence lifecycle, the mapping chain (evidence → tests → controls → framework), readiness scoring, auditor access, and audit-package export.
**Stack target:** Next.js 14 (App Router) + TypeScript + Tailwind + PostgreSQL via Prisma. Multi-tenant-capable, primarily internal.

> Scope note: This document is implementation-ready. It includes concrete control IDs, regulatory article numbers, SQL-ish/Prisma-ish field definitions, enums, a readiness-scoring formula, freshness rules, and UI screen specs. Other parallel agents own the broader control library, integrations, policies, vendor/risk, and people modules — this report focuses on the **audit + evidence** subsystem and how it consumes the control library.

---

## 0. Mental model & glossary

The core of any Vanta-style platform is one mapping chain. Get this right and everything else follows:

```
Framework  ──<has many>──  FrameworkRequirement (criterion / article)
                                   │ (many-to-many)
                                   ▼
                                Control  ──<satisfied by>──  ControlTest (a check, manual or automated)
                                   │                                │
                                   │                                ▼
                                   │                          ControlTestResult (a point-in-time PASS/FAIL run)
                                   │                                │
                                   ▼                                ▼
                              EvidenceItem  ◄── attached to ──  (test results & controls)
```

An **Audit** is a time-boxed project that *scopes in* one framework + categories, freezes the set of in-scope controls/requirements, gathers **EvidenceItems** in response to **EvidenceRequests**, records **ControlTestResults**, surfaces **Findings/Gaps**, computes a **readiness score**, grants **AuditorAccess**, and finally exports an **audit package**.

| Term | Definition |
|---|---|
| **Framework** | A standard being attested to (SOC 2, GDPR, ISO 27001, HIPAA…). |
| **FrameworkRequirement** | A single criterion/clause: SOC 2 `CC6.1`, GDPR `Art. 30`. |
| **Control** | An internal, auditable safeguard ("MFA enforced on all admin consoles"). One control can satisfy many requirements across frameworks ("cross-mapping"). |
| **ControlTest** | The repeatable check that proves a control works (automated integration check or manual attestation). |
| **ControlTestResult** | A timestamped execution of a test → PASS / FAIL / NEEDS_REVIEW, with attached evidence. |
| **EvidenceItem** | An artifact: screenshot, config export, log file, ticket link, signed PDF, automated JSON snapshot. |
| **EvidenceRequest** | An auditor's (or PBC list) ask for a specific artifact, assigned to an owner with a due date. PBC = "Prepared By Client". |
| **Finding / Gap** | A deficiency: missing control, failed test, stale evidence, exception noted during fieldwork. |
| **Audit** | The time-boxed engagement project (framework + type + window). |
| **AuditorAccess** | A scoped, read-only, time-bounded grant for an external auditor into a portal. |
| **Readiness score** | % of in-scope controls that are passing with fresh evidence; the "are we audit-ready?" number. |

---

## 1. How a SOC 2 audit works end-to-end

### 1.1 Type I vs Type II (this drives the data model)

| Dimension | **Type I** | **Type II** |
|---|---|---|
| What is assessed | **Design** of controls at a single *as-of date* | **Design + operating effectiveness** over a *period* |
| Audit window | One date (e.g. 2026-06-30) | A period — 3, 6, or 12 months (6+ preferred by enterprise buyers) |
| Management assertions | 2 (system description + suitability of design) | 3 (description + design + operating effectiveness) |
| Evidence character | Current-state snapshots (configs, screenshots, policies) | **Time-stamped, recurring** evidence spanning the whole period; populations + sampling |
| Auditor procedures | Inquiry, inspection, observation | + **Reperformance** and **sample testing** across the period |
| Typical timeline | ~6–8 weeks | period (3–12 mo) + ~6–8 weeks fieldwork |

**Data-model implication:** an `Audit` needs `auditType` (TYPE_I/TYPE_II), and for Type II a `periodStart`/`periodEnd`; for Type I an `asOfDate`. Type II requires the platform to retain a **population** of evidence over time (not just "latest"), so `EvidenceItem` is append-only/versioned and `ControlTestResult` is a historical series, never overwritten.

Sources: AICPA 2017 TSC (revised PoF 2022) https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022 ; Type I/II comparisons https://complyguide.co/learn/soc2/soc2-type1-vs-type2

### 1.2 Standard audit lifecycle (states)

1. **Scoping** — choose framework (SOC 2), categories (Security mandatory + optional Availability/Confidentiality/PI/Privacy), type, and window. Freeze the in-scope requirement + control set into `AuditScope`.
2. **Readiness / gap assessment** — run all tests, compute readiness %, list gaps. (Often a pre-audit dry run.)
3. **Remediation** — owners fix failing controls; collect missing evidence.
4. **Fieldwork** — auditor is granted portal access, issues a **PBC / evidence request list**, samples evidence, tests, raises exceptions.
5. **Findings & responses** — log exceptions, management responses, remediation plans.
6. **Reporting** — auditor issues opinion (Unqualified / Qualified / Adverse / Disclaimer); platform exports the audit-ready package.
7. **Closed / archived** — immutable snapshot retained for the report's validity window; next period's audit cloned from this one.

Enum: `AuditStatus = DRAFT | SCOPING | READINESS | REMEDIATION | FIELDWORK | IN_REVIEW | REPORTING | COMPLETED | ARCHIVED | CANCELLED`.

---

## 2. SOC 2 control framework — the criteria the audit maps to

SOC 2 uses the AICPA **2017 Trust Services Criteria (with revised Points of Focus, 2022)**. Security (the **Common Criteria, CC1–CC9, 33 criteria**) is mandatory in every report; the other four categories are scoped in based on customer commitments.

### 2.1 Common Criteria (Security) — full enumeration

> Seed these verbatim as `FrameworkRequirement` rows. Counts: CC1(5) CC2(3) CC3(4) CC4(2) CC5(3) CC6(8) CC7(5) CC8(1) CC9(2) = **33**.

**CC1 — Control Environment** (COSO Principles 1–5)
- `CC1.1` Demonstrates commitment to integrity and ethical values
- `CC1.2` Board exercises oversight responsibility / independence
- `CC1.3` Management establishes structure, reporting lines, authority & responsibility
- `CC1.4` Demonstrates commitment to attract, develop & retain competent individuals
- `CC1.5` Holds individuals accountable for internal control responsibilities

**CC2 — Communication and Information**
- `CC2.1` Obtains/uses relevant, quality information to support internal control
- `CC2.2` Internally communicates information (incl. objectives & responsibilities)
- `CC2.3` Communicates with external parties

**CC3 — Risk Assessment**
- `CC3.1` Specifies objectives to enable identification/assessment of risks
- `CC3.2` Identifies and analyzes risk to objectives
- `CC3.3` Assesses fraud risk
- `CC3.4` Identifies and assesses changes that could impact the system of internal control

**CC4 — Monitoring Activities**
- `CC4.1` Selects/develops/performs ongoing and/or separate evaluations
- `CC4.2` Evaluates and communicates internal control deficiencies

**CC5 — Control Activities**
- `CC5.1` Selects/develops control activities that mitigate risk
- `CC5.2` Selects/develops general control activities over technology
- `CC5.3` Deploys control activities through policies and procedures

**CC6 — Logical and Physical Access Controls**
- `CC6.1` Logical access security software, infrastructure & architectures (identity, least privilege, encryption)
- `CC6.2` Registration/authorization of new users; provisioning
- `CC6.3` Role-based access, modification & removal (deprovisioning)
- `CC6.4` Restricts physical access to facilities & assets
- `CC6.5` Discontinues logical/physical protections when assets removed (secure disposal)
- `CC6.6` Implements logical access controls over the network perimeter (boundary protection)
- `CC6.7` Restricts transmission/movement of information; encryption in transit; removable media
- `CC6.8` Prevents/detects unauthorized or malicious software

**CC7 — System Operations**
- `CC7.1` Detection/monitoring of configuration changes & vulnerabilities (vuln scanning)
- `CC7.2` Monitors components for anomalies indicative of malicious acts / security events
- `CC7.3` Evaluates security events to determine whether they are incidents
- `CC7.4` Responds to identified security incidents (incident response program)
- `CC7.5` Recovers from identified security incidents

**CC8 — Change Management**
- `CC8.1` Authorizes, designs, develops, tests, approves & implements changes (SDLC, PR review, CI/CD)

**CC9 — Risk Mitigation**
- `CC9.1` Identifies, selects & develops risk mitigation activities (incl. business disruption / insurance)
- `CC9.2` Assesses and manages risks associated with vendors and business partners (vendor risk)

### 2.2 Optional category criteria

**Availability `A1.1`–`A1.3`** (3): capacity/performance monitoring; environmental protection & backup; recovery infrastructure tested (DR/BCP).
**Confidentiality `C1.1`–`C1.2`** (2): identify & protect confidential info; dispose of confidential info.
**Processing Integrity `PI1.1`–`PI1.5`** (5): processing objectives defined; inputs complete/accurate/valid; processing accurate/complete/timely/authorized; outputs complete/accurate/timely; stored data integrity.
**Privacy `P1`–`P8`** (~18 control points across 8 series): `P1` Notice; `P2` Choice & consent; `P3` Collection; `P4` Use, retention & disposal; `P5` Access; `P6` Disclosure to third parties; `P7` Quality; `P8` Monitoring & enforcement.

Sources: https://soc2auditors.org/insights/soc-2-controls-list/ and https://www.strac.io/blog/soc-2-controls (counts: CC=33, A=3, C=2, PI=5, P≈18).

### 2.3 Example control → criteria → test → evidence mapping (seed data)

| Control (internal) | Satisfies criteria | Test (how proven) | Typical EvidenceItem(s) |
|---|---|---|---|
| MFA enforced on all production & admin consoles | CC6.1, CC6.6 | Automated: pull IdP policy via API; assert MFA=required | IdP MFA policy JSON export; screenshot of Okta/Google policy |
| Quarterly user access reviews | CC6.2, CC6.3 | Manual attestation each quarter + reviewer sign-off | Signed access-review spreadsheet; ticket with approvals |
| Offboarding revokes access ≤24h | CC6.3 | Sample terminations in period; verify revocation timestamps | HRIS termination record + IdP deprovision logs |
| Encryption at rest & in transit | CC6.1, CC6.7 | Automated: cloud config check (KMS, TLS) | AWS config export; SSL Labs report |
| PR review + branch protection before deploy | CC8.1 | Automated: VCS branch-protection API; sample merged PRs | GitHub branch-protection JSON; sampled PR links |
| Vulnerability scanning + remediation SLAs | CC7.1 | Recurring scan reports; verify remediation within SLA | Scanner reports over period; remediation tickets |
| Incident response plan tested annually | CC7.3–CC7.5 | Manual: tabletop exercise record | IR plan PDF (signed); tabletop after-action report |
| Backups + DR test | A1.2, A1.3 | Automated backup status + annual DR test record | Backup job logs; DR test report |
| Vendor risk reviews | CC9.2 | Manual: vendor inventory + security review records | Vendor list; SOC 2 reports of subprocessors; review tickets |

---

## 3. GDPR documentation & evidence (treated as a second framework)

GDPR has no certified "SOC 2 report," but OpenVanta models it as a `Framework` whose `FrameworkRequirement` rows are **Articles** and whose evidence is **accountability documentation**. Map controls to articles the same way.

### 3.1 Key GDPR requirements to seed as `FrameworkRequirement`

| Article | Requirement | Evidence / document artifact |
|---|---|---|
| **Art. 5** | Principles (lawfulness, fairness, transparency, purpose/data minimization, accuracy, storage limitation, integrity & confidentiality, accountability) | Data-protection policy; mapping of principles to controls |
| **Art. 6 / 9** | Lawful basis (and conditions for special categories) | Lawful-basis register per processing activity |
| **Art. 7** | Conditions for consent | Consent records, consent-management config |
| **Arts. 12–14** | Transparency / privacy notices | Published privacy notice versions |
| **Arts. 15–22** | Data subject rights (access, rectification, erasure/"right to be forgotten", restriction, portability, objection, automated decisions) | **DSAR register**, request workflow logs, response SLAs |
| **Art. 24** | Controller responsibility | Governance docs |
| **Art. 25** | Data protection by design & by default | Design review records, default-settings evidence |
| **Art. 26** | Joint controllers | Joint-controller agreements |
| **Art. 28** | Processor obligations | **DPAs** (Data Processing Agreements) with vendors |
| **Art. 30** | **Records of Processing Activities (RoPA)** | RoPA register (see fields below) |
| **Art. 32** | Security of processing | Maps to SOC 2 CC6/CC7 controls (cross-map!) |
| **Arts. 33–34** | Breach notification (≤72h to SA; to data subjects) | Breach register, notification templates, incident logs |
| **Art. 35** | **DPIA** (Data Protection Impact Assessment) | DPIA documents for high-risk processing |
| **Art. 36** | Prior consultation with supervisory authority | Consultation records |
| **Arts. 37–39** | DPO designation & tasks | DPO appointment record, DPO contact details |
| **Arts. 44–49** | International transfers | SCCs, adequacy decisions, TIA records |

Sources: Art. 30 RoPA fields per GDPR text & ICO https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/documentation/ ; controller/processor obligations Arts 24–39 https://docs.modulos.ai/frameworks/gdpr/controller-obligations-and-breach-notification

### 3.2 Article 30 RoPA — concrete fields (a structured evidence type)

RoPA is structured data, not a flat PDF — model it as its own table so it can be edited and exported. Controller record (Art. 30(1)) fields:

- Controller (+ joint controller, representative, DPO) name & contact
- Purposes of processing
- Categories of data subjects
- Categories of personal data
- Categories of recipients (incl. third countries / international orgs)
- International transfers + safeguards (SCCs/adequacy)
- Retention periods (envisaged time limits for erasure)
- General description of technical & organizational security measures (Art. 32(1))

Processor record (Art. 30(2)) is a reduced subset (controllers on whose behalf processing occurs, categories of processing, transfers, security measures).

### 3.3 GDPR-specific entities (extend the model)

`ProcessingActivity` (RoPA row), `DataSubjectRequest` (DSAR), `DPIA`, `DataBreach`, `Subprocessor`/`DPA`. These plug into the same Audit/Evidence machinery (a GDPR audit scopes in Article requirements and requests RoPA/DPIA/DSAR-log evidence).

---

## 4. The evidence lifecycle (the heart of this subsystem)

```
 REQUESTED ─▶ ASSIGNED ─▶ UPLOADED/COLLECTED ─▶ UNDER_REVIEW ─▶ ACCEPTED ─▶ (time passes) ─▶ EXPIRING_SOON ─▶ EXPIRED ─▶ (re-collect)
                                   │                              │
                                   └────── REJECTED ◀─────────────┘   (auditor/reviewer rejects → back to ASSIGNED)
```

### 4.1 Evidence types (enum `EvidenceType`)

`SCREENSHOT | CONFIG_EXPORT | LOG_FILE | TICKET_LINK | SIGNED_DOCUMENT | POLICY_DOCUMENT | AUTOMATED_SNAPSHOT (JSON from an integration) | SPREADSHEET | REPORT (e.g. pentest/scan) | ATTESTATION (manual sign-off) | URL_REFERENCE | OTHER`.

**Collection method** `EvidenceSource = AUTOMATED_INTEGRATION | MANUAL_UPLOAD | MANUAL_ATTESTATION | API_PUSH`. Automated evidence (e.g. nightly cloud-config pull) carries `collectorId` + `integrationId` and is auto-refreshed; manual evidence relies on owner uploads.

### 4.2 Freshness / expiry model (critical, especially for Type II)

Each evidence type and each control has a **validity window**. Evidence becomes stale when `collectedAt + freshnessIntervalDays < now`.

- Define `freshnessIntervalDays` on the **Control** (e.g. quarterly access review = 90d; annual pentest = 365d; daily backup check = 1–7d; policy doc = 365d).
- Derive per-`EvidenceItem`: `expiresAt = collectedAt + freshnessIntervalDays`.
- Status buckets: **FRESH** (`now < expiresAt − warnWindow`), **EXPIRING_SOON** (within `warnWindow`, default 14d), **EXPIRED** (`now ≥ expiresAt`).
- Type II nuance: evidence must also **cover the audit period** — a single snapshot at period-end is insufficient for recurring controls. Track `periodCoverageStart/End` on evidence and flag **coverage gaps** (e.g. only 2 of 4 expected quarterly reviews present).

A nightly job recomputes freshness, flips statuses, fires notifications to owners, and decrements readiness.

### 4.3 Evidence ↔ test ↔ control linking

- `EvidenceItem` ↔ `ControlTestResult` is **many-to-many** (one screenshot can prove several tests; one test may need several artifacts) → join table `EvidenceTestResultLink`.
- `ControlTest` belongs to one `Control`; `Control` ↔ `FrameworkRequirement` is many-to-many via `ControlRequirementMapping` (enables cross-framework reuse: one control satisfies SOC 2 CC6.1 *and* GDPR Art. 32).
- An `EvidenceRequest` references the `controlId` (and/or `requirementId`) it is meant to satisfy, so accepted evidence auto-attaches up the chain.

---

## 5. Proposed data model (Prisma-/SQL-flavored)

> Conventions: every tenant-owned table has `orgId` (tenant key), `id` (cuid/uuid PK), `createdAt`, `updatedAt`, soft-delete `archivedAt?`. FKs shown as `*Id`. Enums listed in §6.

### 5.1 Framework / control library (consumed, likely owned by another agent — included for completeness)

```
Framework        { id, orgId?, key (SOC2|GDPR|ISO27001...), name, version, description }
FrameworkRequirement {
  id, frameworkId →Framework, code ("CC6.1","Art.30"), title, description,
  category (e.g. "Security","CC6","Art30"), parentCode?, sortOrder
}
Control {
  id, orgId, key, name, description, ownerUserId?,
  category, controlType (PREVENTIVE|DETECTIVE|CORRECTIVE),
  automation (AUTOMATED|MANUAL|HYBRID),
  freshnessIntervalDays Int,        // drives evidence expiry
  status (NOT_IMPLEMENTED|IMPLEMENTED|NEEDS_ATTENTION|DISABLED),
  isKeyControl Boolean
}
ControlRequirementMapping { id, controlId →Control, requirementId →FrameworkRequirement }  // M:N
ControlTest {
  id, controlId →Control, name, description,
  method (INQUIRY|INSPECTION|OBSERVATION|REPERFORMANCE|AUTOMATED),
  schedule (CONTINUOUS|DAILY|WEEKLY|MONTHLY|QUARTERLY|ANNUAL|ON_DEMAND),
  integrationId?, expectedResultSpec Json
}
ControlTestResult {                 // append-only time series
  id, controlTestId →ControlTest, controlId, auditId?,
  result (PASS|FAIL|NEEDS_REVIEW|NOT_APPLICABLE),
  executedAt, executedBy (system|userId), method,
  sampleSize?, populationSize?, notes, rawOutput Json
}
```

### 5.2 Audit subsystem (this report's core deliverable)

```
Audit {
  id, orgId, name, frameworkId →Framework,
  auditType (TYPE_I|TYPE_II|GAP_ASSESSMENT|GDPR_ASSESSMENT|ISO_CERT),
  status AuditStatus,
  asOfDate? Date,                    // Type I
  periodStart? Date, periodEnd? Date,// Type II
  fieldworkStart? Date, fieldworkEnd? Date,
  auditFirmName?, leadAuditorName?, leadAuditorEmail?,
  reportType (UNQUALIFIED|QUALIFIED|ADVERSE|DISCLAIMER)?, // set at completion
  reportIssuedDate?, reportValidUntil?,
  readinessScore Decimal,            // cached, recomputed nightly
  ownerUserId, createdFromAuditId?   // clone-from-previous-period
}
AuditScope {                         // freezes what is in-scope at scoping time
  id, auditId →Audit,
  categories String[] (SECURITY,AVAILABILITY,CONFIDENTIALITY,PROCESSING_INTEGRITY,PRIVACY) // for SOC 2
  includedRequirementIds String[],   // snapshot of FrameworkRequirement ids
  includedControlIds String[],       // snapshot of Control ids in scope
  systemDescription Text,            // SOC 2 "Description of the System"
  inScopeSystems Json, exclusions Text
}
EvidenceItem {
  id, orgId, title, description,
  type EvidenceType, source EvidenceSource,
  controlId? →Control, requirementId? →FrameworkRequirement,
  fileUrl? (S3/object store key), fileHash (sha256), mimeType, fileSizeBytes,
  collectedAt, collectedByUserId? , integrationId?, collectorId?,
  periodCoverageStart? , periodCoverageEnd? ,   // Type II coverage
  freshnessIntervalDays Int,          // copied from control at collection
  expiresAt,                          // = collectedAt + freshnessIntervalDays
  freshnessStatus (FRESH|EXPIRING_SOON|EXPIRED),
  reviewStatus (PENDING|ACCEPTED|REJECTED|SUPERSEDED),
  version Int, supersedesEvidenceId?, // versioning, append-only history
  confidential Boolean, redactedFileUrl?
}
EvidenceRequest {                    // the PBC list item
  id, orgId, auditId →Audit, title, description,
  controlId? →Control, requirementId? →FrameworkRequirement,
  requestedByUserId? (or auditorAccessId), assigneeUserId?,
  status (OPEN|IN_PROGRESS|SUBMITTED|ACCEPTED|REJECTED|OVERDUE),
  priority (LOW|MEDIUM|HIGH|CRITICAL),
  dueDate?, submittedAt?, resolvedAt?,
  fulfilledByEvidenceIds String[]
}
EvidenceTestResultLink { id, evidenceItemId, controlTestResultId }  // M:N
EvidenceRequestComment { id, evidenceRequestId, authorUserId|auditorAccessId, body, createdAt }
Finding {                            // gap / exception / deficiency
  id, orgId, auditId →Audit,
  controlId? , requirementId? , relatedTestResultId? ,
  type (GAP|EXCEPTION|DEFICIENCY|OBSERVATION),
  severity (LOW|MEDIUM|HIGH|CRITICAL),
  status (OPEN|IN_REMEDIATION|REMEDIATED|RISK_ACCEPTED|CLOSED),
  title, description, identifiedBy (USER|AUTOMATED|AUDITOR), identifiedAt,
  managementResponse Text?, remediationPlan Text?, remediationOwnerUserId?,
  targetRemediationDate?, remediatedAt?, riskAcceptedByUserId?
}
AuditorAccess {                      // scoped external auditor grant
  id, orgId, auditId →Audit,
  auditorName, auditorEmail, auditFirm?,
  role (AUDITOR_READONLY|AUDITOR_REQUESTOR), // requestor can raise EvidenceRequests
  status (INVITED|ACTIVE|SUSPENDED|EXPIRED|REVOKED),
  invitedByUserId, invitedAt, acceptedAt?,
  expiresAt,                          // time-boxed access (e.g. fieldwork window)
  scopeRequirementIds String[]?,      // optionally limit to a subset
  lastAccessAt?, mfaRequired Boolean (default true)
}
AuditReportExport {
  id, auditId →Audit, generatedByUserId, generatedAt,
  format (PDF|ZIP|JSON), fileUrl, fileHash,
  includesEvidence Boolean, snapshotManifest Json   // immutable manifest of what was included
}
AuditActivityLog {                   // immutable audit trail (who did what)
  id, orgId, auditId?, actorType (USER|AUDITOR|SYSTEM), actorId,
  action, targetType, targetId, metadata Json, ipAddress?, createdAt
}
```

### 5.3 GDPR extension entities

```
ProcessingActivity {  // Art. 30 RoPA row
  id, orgId, name, roleType (CONTROLLER|PROCESSOR|JOINT_CONTROLLER),
  purposes String[], lawfulBasis (CONSENT|CONTRACT|LEGAL_OBLIGATION|VITAL_INTERESTS|PUBLIC_TASK|LEGITIMATE_INTERESTS),
  dataSubjectCategories String[], personalDataCategories String[], specialCategories Boolean,
  recipientCategories String[], internationalTransfers Json (countries+safeguards),
  retentionPeriod String, securityMeasures Text, dpoContact?
}
DataSubjectRequest { id, orgId, type (ACCESS|RECTIFICATION|ERASURE|RESTRICTION|PORTABILITY|OBJECTION|AUTOMATED_DECISION),
  requesterEmail, receivedAt, dueAt (received+30d), status (NEW|VERIFYING|IN_PROGRESS|COMPLETED|REJECTED), fulfilledAt }
DPIA { id, orgId, processingActivityId?, title, riskLevel, status (DRAFT|IN_REVIEW|APPROVED), assessmentDoc evidenceItemId?, approvedByUserId? }
DataBreach { id, orgId, detectedAt, severity, affectedSubjects Int?, reportedToSAAt?, reportedToSubjectsAt?, within72h Boolean, description }
Subprocessor { id, orgId, name, purpose, location, dpaEvidenceItemId?, transferMechanism (SCC|ADEQUACY|BCR|NONE) }
```

---

## 6. Enums (consolidated)

```
AuditType            = TYPE_I | TYPE_II | GAP_ASSESSMENT | GDPR_ASSESSMENT | ISO_CERT
AuditStatus          = DRAFT | SCOPING | READINESS | REMEDIATION | FIELDWORK | IN_REVIEW | REPORTING | COMPLETED | ARCHIVED | CANCELLED
ReportOpinion        = UNQUALIFIED | QUALIFIED | ADVERSE | DISCLAIMER
Soc2Category         = SECURITY | AVAILABILITY | CONFIDENTIALITY | PROCESSING_INTEGRITY | PRIVACY
ControlAutomation    = AUTOMATED | MANUAL | HYBRID
ControlType          = PREVENTIVE | DETECTIVE | CORRECTIVE
ControlStatus        = NOT_IMPLEMENTED | IMPLEMENTED | NEEDS_ATTENTION | DISABLED
TestMethod           = INQUIRY | INSPECTION | OBSERVATION | REPERFORMANCE | AUTOMATED
TestSchedule         = CONTINUOUS | DAILY | WEEKLY | MONTHLY | QUARTERLY | ANNUAL | ON_DEMAND
TestResult           = PASS | FAIL | NEEDS_REVIEW | NOT_APPLICABLE
EvidenceType         = SCREENSHOT | CONFIG_EXPORT | LOG_FILE | TICKET_LINK | SIGNED_DOCUMENT | POLICY_DOCUMENT | AUTOMATED_SNAPSHOT | SPREADSHEET | REPORT | ATTESTATION | URL_REFERENCE | OTHER
EvidenceSource       = AUTOMATED_INTEGRATION | MANUAL_UPLOAD | MANUAL_ATTESTATION | API_PUSH
FreshnessStatus      = FRESH | EXPIRING_SOON | EXPIRED
EvidenceReviewStatus = PENDING | ACCEPTED | REJECTED | SUPERSEDED
EvidenceRequestStatus= OPEN | IN_PROGRESS | SUBMITTED | ACCEPTED | REJECTED | OVERDUE
FindingType          = GAP | EXCEPTION | DEFICIENCY | OBSERVATION
FindingSeverity      = LOW | MEDIUM | HIGH | CRITICAL
FindingStatus        = OPEN | IN_REMEDIATION | REMEDIATED | RISK_ACCEPTED | CLOSED
AuditorRole          = AUDITOR_READONLY | AUDITOR_REQUESTOR
AuditorAccessStatus  = INVITED | ACTIVE | SUSPENDED | EXPIRED | REVOKED
```

---

## 7. Readiness scoring

### 7.1 Per-control readiness

A control is **PASSING** when *all* of:
1. `Control.status = IMPLEMENTED`, AND
2. its latest relevant `ControlTestResult.result = PASS`, AND
3. it has ≥1 `EvidenceItem` with `reviewStatus = ACCEPTED` and `freshnessStatus = FRESH`, AND
4. (Type II only) evidence **covers the audit period** (no coverage gaps).

Per-control state → `READY (passing) | AT_RISK (passing but evidence EXPIRING_SOON or minor coverage gap) | FAILING (test fail / missing/expired evidence) | NOT_APPLICABLE`.

### 7.2 Org / audit readiness formula

Let in-scope, applicable controls = `N` (exclude `NOT_APPLICABLE`). Default (binary) score:

```
readinessScore = (count(controls where state = READY) / N) * 100
```

**Weighted variant** (recommended) — key controls and severity matter more:

```
weight(c)        = isKeyControl ? 2.0 : 1.0
contribution(c)  = state==READY ? 1.0 : state==AT_RISK ? 0.5 : 0.0
readinessScore   = ( Σ weight(c)·contribution(c) / Σ weight(c) ) * 100
```

- Compute **overall** and **per-criteria-family** (e.g. CC6 = 80%, CC7 = 60%) and **per-category** scores; display all.
- "Audit-ready" threshold (configurable) typically ≥ 95–100% with zero CRITICAL/HIGH open findings.
- Recompute on every evidence/test change and via the nightly freshness job; persist to `Audit.readinessScore` and keep a `ReadinessSnapshot` time series for the trend chart.

### 7.3 Gap analysis output

For each non-READY control, emit a `Finding` (type `GAP`) describing the reason (no control implemented / test failing / no evidence / evidence expired / coverage gap), with severity derived from `isKeyControl` + framework criticality. The gap list **is** the remediation backlog.

---

## 8. Auditor access & controlled sharing

- **Read-only auditor role** (`AUDITOR_READONLY`): can view in-scope controls, accepted evidence, test results, and the readiness dashboard — but **cannot edit** controls, upload/alter evidence, or see out-of-scope data or other tenants. Optional `AUDITOR_REQUESTOR` can additionally raise `EvidenceRequest`s and comment.
- **Time-boxed**: `AuditorAccess.expiresAt` defaults to `fieldworkEnd`; access auto-expires (status → EXPIRED) and is manually revocable (REVOKED).
- **Scoped**: optionally limit to `scopeRequirementIds`; never exposes other audits/tenants. Enforce tenant isolation via `orgId` row-level checks on every query.
- **Secure**: MFA required by default; all auditor actions written to `AuditActivityLog` (immutable, with IP). Evidence with `confidential=true` is served via `redactedFileUrl` if present; downloads are watermarked and logged.
- **Controlled sharing**: invite by email → magic-link/SSO → accept → scoped portal. Sharing individual artifacts externally uses signed, expiring URLs (never public buckets).

---

## 9. Audit-ready report / package export

`AuditReportExport` produces an **immutable** package; record a `snapshotManifest` (hashes of every included artifact) so the export is verifiable and reproducible.

Package contents (ZIP and/or PDF):
1. **Cover & metadata** — org, framework, type (I/II), audit window, auditor firm.
2. **System description** (from `AuditScope.systemDescription`) — SOC 2 Section III.
3. **Management assertion** — design (Type I) + operating effectiveness (Type II).
4. **Scope** — categories, in-scope systems, exclusions.
5. **Controls matrix** — each in-scope `FrameworkRequirement` → mapped `Control`(s) → `ControlTest`(s) → latest `ControlTestResult` → linked evidence references. This is the auditor's primary test matrix (SOC 2 Section IV style).
6. **Evidence appendix** — accepted evidence with collected/expiry timestamps and hashes (full files in ZIP; references + hashes in PDF).
7. **Findings & responses** — exceptions, severities, management responses, remediation status.
8. **Readiness summary** — overall + per-family scores, trend.

Also support a **machine-readable JSON export** (entire mapping chain) for the auditor's own tooling, and a **gap-assessment report** for the pre-audit readiness phase.

---

## 10. UI / screens

### 10.1 Internal app (the company users)

1. **Audits list** — cards/table per audit: name, framework badge, Type I/II, window, status pill, big readiness % ring, days-to-fieldwork. CTA "New audit".
2. **Audit detail / overview** — header (framework, type, window, status, auditor), **readiness ring + per-family bars**, open-findings count, evidence freshness summary (FRESH/EXPIRING/EXPIRED donut), recent activity. Tabs: Scope · Controls · Evidence Requests · Evidence · Findings · Auditor Access · Export.
3. **Scope builder** — pick framework, toggle SOC 2 categories, multiselect/auto-populate in-scope requirements & controls, write system description; "Freeze scope" snapshots `AuditScope`.
4. **Controls / test matrix** — table: requirement code → control → automation badge → latest test result → evidence freshness → state (READY/AT_RISK/FAILING). Filters by family (CC6, CC7…), state, owner. Row → control drawer with test history and evidence.
5. **Evidence Requests (PBC) board** — kanban (Open / In progress / Submitted / Accepted / Rejected / Overdue) or table; due dates, assignees, priority; bulk-assign; auditor-raised requests flagged.
6. **Evidence repository** — searchable/filterable grid (type, source, freshness, control, date); preview pane; version history; freshness badge; "collected automatically" vs "manual"; upload/drag-drop; redaction toggle.
7. **Evidence detail** — preview, metadata (hash, collectedAt, expiresAt, coverage), linked control(s)/test(s), review actions (Accept/Reject + comment), version timeline.
8. **Findings / gaps** — list with severity, status, owner, target date; detail with management response + remediation plan editor; "create finding from failing control".
9. **Readiness dashboard** — hero readiness % with trend line (`ReadinessSnapshot`), per-category & per-family breakdown, top blocking gaps, evidence-expiring-soon widget, "what's blocking audit-readiness" checklist.
10. **Auditor access management** — list of grants, invite modal (email, role, scope, expiry), revoke/suspend, last-access + activity log viewer.
11. **Export** — choose format/contents, generate, download; history of past exports with hashes.

### 10.2 External **auditor portal** (separate, minimal, scoped)

- Branded login (magic link/SSO + MFA) → lands on the **read-only audit overview** for the single audit they're invited to.
- **Controls test matrix** (read-only) with drill-down to accepted evidence (preview + download of non-confidential, watermarked).
- **Evidence requests** — view fulfillment; if `AUDITOR_REQUESTOR`, raise new requests + comment threads.
- **Findings** — view + comment.
- **Readiness** summary (read-only).
- Persistent "access expires on {date}" banner; everything they do is logged. No navigation to other audits, settings, or tenant data.

---

## 11. Key build decisions / recommendations

1. **Append-only evidence & test results.** Never overwrite — use `version` + `supersedesEvidenceId` and a time series of `ControlTestResult`. Type II audits require historical populations and the export must be reproducible.
2. **Snapshot scope at scoping time.** `AuditScope.includedControlIds/RequirementIds` freeze the audit so later library changes don't retroactively alter a closed audit.
3. **Freshness is a first-class, control-driven property.** Put `freshnessIntervalDays` on `Control`, derive `expiresAt` per evidence, run a nightly job to flip statuses and re-score.
4. **One control, many frameworks.** `ControlRequirementMapping` M:N is what lets SOC 2 CC6/CC7 controls double as GDPR Art. 32 evidence — build cross-mapping from day one.
5. **Hard tenant isolation + immutable audit log.** Every query scoped by `orgId`; `AuditActivityLog` records all user/auditor/system actions (esp. auditor portal) with IP.
6. **Auditor access is scoped, MFA'd, and time-boxed**, defaulting to read-only and expiring at fieldwork end.
7. **Seed data first.** Ship SOC 2 (33 CC + A/C/PI/P) and GDPR (articles) `FrameworkRequirement` seeds plus a starter control library with default tests, evidence types, and freshness intervals so a new tenant gets an instant readiness baseline.

---

## 12. Sources
- AICPA — 2017 Trust Services Criteria (with Revised Points of Focus, 2022): https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- SOC 2 controls list & counts (CC=33, A=3, C=2, PI=5, P≈18): https://soc2auditors.org/insights/soc-2-controls-list/ and https://www.strac.io/blog/soc-2-controls
- Type I vs Type II (window, assertions, sampling): https://complyguide.co/learn/soc2/soc2-type1-vs-type2 and https://nocodelisted.com/blog/soc2-type-i-vs-type-ii-management-assertion-differences
- GDPR Art. 30 RoPA fields (ICO / CNIL): https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/documentation/ and https://www.cnil.fr/en/gdpr-toolkit/record-processing-activities
- GDPR controller/processor obligations Arts. 24–39: https://docs.modulos.ai/frameworks/gdpr/controller-obligations-and-breach-notification
