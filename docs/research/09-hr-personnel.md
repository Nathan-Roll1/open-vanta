# OpenVanta — Research Report: HR / Personnel Security & Security-Awareness Compliance

**Topic owner:** Research Agent (HR / Personnel Security, CC1.x)
**Target frameworks:** SOC 2 (Type I & II) — Trust Services Criteria 2017 (rev. 2022 POF); GDPR
**Intended consumer:** Parent build agent (data model + control library + UI)
**Stack assumptions:** Next.js 14 App Router + TypeScript + Tailwind + PostgreSQL via Prisma; multi-tenant-capable, primarily internal.

---

## 0. Executive Summary

Personnel security is where SOC 2 "people controls" live. It is governed primarily by the **CC1 series (Control Environment)** of the Common Criteria — specifically **CC1.1 (integrity & ethical values), CC1.4 (attract/develop/retain competent individuals), and CC1.5 (accountability)** — with strong cross-references into **CC2.2/CC2.3 (communication of policies), CC6.1–CC6.3 (provisioning/de-provisioning of access driven by HR status), and CC9.2 (contractor/vendor personnel)**. On the GDPR side, personnel security is mandated by **Art. 32(1)/(4) (security of processing & ensuring staff act only on instruction), Art. 28(3)(b)/Art. 29 (confidentiality commitments of authorized persons), Art. 39(1)(b) (DPO awareness-raising & staff training), and Art. 5(1)(f)/Art. 24 (accountability)**.

The platform must model the **employee lifecycle** (candidate → hire → active → leave → offboarding → terminated) and attach to each employee a set of **compliance obligations** that are time-bound and auditable: a completed **background check**, signed **agreements** (NDA/confidentiality, acceptable use, code of conduct), **policy acceptances**, **security-awareness training** at onboarding and annually, **role-based competency** evidence, and completed **onboarding/offboarding checklists**. An **HRIS integration** (Rippling/Gusto/Workday/BambooHR/HiBob/Deel via SCIM or native API + webhooks) is the system of record for headcount and employment status; OpenVanta ingests employees, derives obligations from start/termination dates and role, and runs **due-date & reminder logic** to drive each obligation to "complete" before the audit window.

This report enumerates the criteria, the concrete requirements/evidence, the HRIS integration design, a full Prisma-flavored **data model** (Employee, OnboardingTask, OffboardingTask, TrainingCourse, TrainingCompletion, BackgroundCheck, Agreement, AgreementAcceptance, plus supporting entities and enums), the **due-date/reminder engine**, and the **personnel-compliance dashboard UI**.

---

## 1. SOC 2 Control Environment (CC1 series) — Full Enumeration

The CC1 series maps 1:1 to **COSO Principles 1–5**. All five are in scope for a Security (and therefore any) SOC 2 engagement; CC1.4 and CC1.5 are the HR-heavy ones, but CC1.1 (code of conduct/integrity) is also satisfied largely through HR artifacts.

| Criterion | COSO Principle | Official focus | HR / personnel relevance |
|-----------|----------------|----------------|--------------------------|
| **CC1.1** | P1 — Demonstrates commitment to integrity and ethical values | Sets tone at the top; establishes standards of conduct; evaluates adherence; addresses deviations | **Code of Conduct** signed at hire & annually; disciplinary/sanctions process; ethics/whistleblower hotline |
| **CC1.2** | P2 — Board demonstrates independence & oversight | Board independence, oversight of internal control | Board/management charters; less HR-data-driven (governance docs) |
| **CC1.3** | P3 — Management establishes structures, reporting lines, authorities & responsibilities | Org charts, defined authorities | **Org chart**, **job descriptions**, reporting lines, segregation of duties |
| **CC1.4** | P4 — Commitment to attract, develop, and retain competent individuals | Recruits/develops/retains competent people; mentors; succession | **Background checks**, **job descriptions w/ required competencies**, **security-awareness training (onboarding + annual)**, role-based training, performance evaluations, succession planning |
| **CC1.5** | P5 — Holds individuals accountable for internal-control responsibilities | Accountability, performance measures, incentives, discipline | **Acknowledgment of policies**, performance reviews tied to control responsibilities, **disciplinary process** for violations |

### 1.1 CC1.1 — Integrity & Ethical Values (Points of Focus)
- Sets the tone at the top (management & board).
- **Establishes standards of conduct** → Code of Conduct / Code of Ethics document.
- **Evaluates adherence** → annual re-acknowledgment; monitoring.
- **Addresses deviations in a timely manner** → documented disciplinary/sanctions process.
- *Evidence:* signed Code of Conduct per employee (hire + annual), whistleblower policy, sanctions records.

### 1.2 CC1.3 — Structures, Reporting Lines, Authority
- Org chart; defined roles and responsibilities; segregation of duties.
- **Job descriptions** that define required competencies and security responsibilities.
- *Evidence:* current org chart, role definitions, JD repository.

### 1.3 CC1.4 — Competence (the core HR criterion). Points of focus:
1. **Establishes policies and practices** — HR/Personnel Security Policy defines screening, training, competence requirements.
2. **Evaluates competence and addresses shortcomings** — interviews, skills assessments, performance reviews.
3. **Attracts, develops, and retains individuals** — onboarding, training programs, career development.
4. **Plans and prepares for succession.**
- HR-driven evidence: **background check** completed before/around access grant; **job descriptions** mapping required skills; **security-awareness training** at onboarding and at least **annually**, with **tracked completion**; **role-based technical training** for engineering/IT/privileged roles; performance evaluation records.

### 1.4 CC1.5 — Accountability. Points of focus:
1. **Enforces accountability through structures, authorities, responsibilities.**
2. **Establishes performance measures, incentives, and rewards.**
3. **Evaluates performance measures, incentives, rewards for ongoing relevance.**
4. **Considers excessive pressures.**
5. **Evaluates performance and rewards/disciplines individuals** — including **disciplinary action for policy/security violations**.
- HR-driven evidence: signed **policy acknowledgments** (InfoSec, Acceptable Use, etc.), performance reviews referencing control duties, **documented disciplinary process** and any sanctions applied.

### 1.5 Cross-references (personnel security touches these too)
- **CC2.2 / CC2.3** — Internally and externally communicates information (policies, security responsibilities) to internal personnel and contractors. Policy distribution + acknowledgment lives here too.
- **CC6.1 / CC6.2 / CC6.3** — Logical access: **provisioning on hire** (CC6.2 user registration/authorization), **role-based least privilege** (CC6.3), and **timely de-provisioning on termination** (CC6.2/CC6.3). The HR **termination event** is the trigger; offboarding checklist + access-revocation evidence proves it. This is the single most-tested linkage between HR data and security controls.
- **CC9.2** — Vendor/business-partner risk: **contractors and vendor personnel** with system access must be screened and bound by confidentiality the same as employees.

> **Source:** AICPA 2017 Trust Services Criteria (rev.) — https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022 ; COSO 2013 framework. Control numbering corroborated by AuditFront (https://www.auditfront.com/frameworks/soc-2/common-criteria/) and WatchDog Security GRC wiki (https://watchdogsecurity.io/soc2/attract-develop-and-retain-competent-individuals).

---

## 2. Requirement-by-Requirement Detail (what the platform must track)

### 2.1 Background checks (pre-hire screening) — CC1.4
- **When:** before granting access to production/sensitive systems (best practice: before or on start date). Contractors with access included (CC9.2).
- **Scope (role-risk-based):** criminal (county/federal/national), identity/SSN trace, employment & education verification, sometimes credit (finance roles), global sanctions/watchlist, and re-checks for some regulated roles.
- **Constraints:** must comply with **FCRA (US)**, **ban-the-box** laws, and local law; in EU, processing of criminal-record data is restricted by **GDPR Art. 10** and member-state law — store **status + adjudication, not raw criminal data**, where possible.
- **Vendors to integrate/record:** Checkr, Certn, Vetty, Sterling, HireRight.
- **Evidence:** completed report status (clear/consider/adjudicated), date completed, vendor, adjudication decision. Store **result/adjudication metadata only**; do not persist raw PII reports in the GRC DB if avoidable (store a reference/URL to the vendor record).

### 2.2 Confidentiality / NDA agreements — CC1.4, CC1.1; GDPR Art. 28(3)(b), Art. 29
- Signed at hire (and on material role change). Required for employees **and** contractors with access to confidential data.
- Captures: agreement version, signed date, signature method (e-sign), counterparty.
- GDPR: persons authorized to process personal data must be under a **confidentiality obligation** (statutory or contractual) — the NDA/employment contract clause satisfies this.

### 2.3 Acceptance of policies / Code of Conduct — CC1.1, CC1.5, CC2.2
- Each employee must **acknowledge** the policy set at onboarding and **re-acknowledge annually** (and on material policy version change).
- Typical mandatory policy set:
  - Information Security Policy
  - Acceptable Use Policy
  - Code of Conduct / Code of Ethics
  - Data Classification & Handling Policy
  - Data Privacy Policy (GDPR)
  - Incident Response / breach-reporting responsibilities
  - Remote Work / BYOD Policy
  - Clean Desk Policy
- **Evidence:** per-employee, per-policy-version acceptance record with timestamp.

### 2.4 Security-awareness training — CC1.4 (+ GDPR Art. 39(1)(b), Art. 32)
- **At onboarding:** within a defined SLA (commonly **within 30 days** of start; stricter orgs use 14 days or "before access").
- **Annually thereafter:** recurring, must be **tracked to completion** for **all** active personnel (employees + contractors).
- **Role-based / specialized training:**
  - Engineers/IT → **secure coding (OWASP Top 10)**, secure SDLC.
  - Privileged/admin → privileged access handling.
  - Those processing personal data → **GDPR/data-privacy training**.
  - Finance/execs → anti-phishing / BEC / fraud.
- Often supplemented by **phishing simulations** (track click rate / report rate).
- **Evidence:** course, version, assigned date, completion date, score (if quiz), certificate. Completion % is the headline dashboard metric auditors sample.
- **Training vendors to integrate/record:** KnowBe4, Curricula/Huntress, Hook Security, Vanta-native, Drata-native, Wizer.

### 2.5 Role-based competency — CC1.3, CC1.4
- **Job descriptions** define required skills + security responsibilities; competence evaluated during hiring and via **performance reviews**.
- Map role → required training set and required competencies; store evaluation outcome.

### 2.6 Performance & disciplinary process — CC1.5, CC1.1
- Performance reviews on a cadence (annual/semi-annual) referencing control responsibilities.
- **Documented disciplinary process**: violation → investigation → sanction (verbal/written warning, suspension, termination). Track sanction records linked to policy violations (sensitive; restricted visibility).

### 2.7 Onboarding checklist (HR/compliance view) — CC1.4, CC6.2
Canonical items (each a trackable task):
1. Background check ordered & cleared
2. Offer letter / employment contract signed
3. NDA / confidentiality agreement signed
4. Policy pack acknowledged (all mandatory policies, current versions)
5. Code of Conduct accepted
6. Security-awareness training assigned & completed (onboarding SLA)
7. Role-based training assigned (if applicable)
8. Accounts provisioned (IdP/email/SaaS) per least-privilege role template (CC6.2/CC6.3)
9. MDM enrollment / endpoint hardening / disk encryption verified
10. Asset issued & recorded (laptop, hardware key)
11. MFA enrolled
12. Manager assigned; job description acknowledged

### 2.8 Offboarding checklist (HR/compliance view) — CC1.5, CC6.2, CC6.3
Canonical items:
1. Termination ticket created on HRIS termination event
2. **All access revoked / accounts disabled** (IdP de-provisioning) — SLA commonly **within 24 hours** of termination effective date (immediate for involuntary)
3. SSO/SaaS app access removed (SCIM deprovision)
4. MFA / hardware keys revoked
5. Company assets returned (laptop, badge, tokens)
6. Email forwarded/archived; mailbox handling per retention policy
7. Shared credentials/secrets rotated
8. Physical access (badge) deactivated
9. Exit interview / reminder of surviving confidentiality obligations
10. Final access-review sign-off by manager + IT

> **Sources:** soc2auditors.org evidence catalog (https://soc2auditors.org/insights/soc-2-documentation/); truvocyber HR mapping CC1.4/CC1.5/CC2.2/CC6.2 (https://truvocyber.com/blog/soc2-hr-security-no-auto-provisioning); WatchDog Security CC1.4 wiki.

---

## 3. GDPR Personnel-Security Requirements (article-precise)

| Article | Requirement | Platform implication |
|---------|-------------|----------------------|
| **Art. 5(1)(f)** | Integrity & confidentiality of processing | Underlies confidentiality obligations & training |
| **Art. 5(2) / Art. 24** | Accountability — demonstrate compliance | Retain auditable training/acknowledgment records |
| **Art. 28(3)(b)** | Processors ensure persons authorized to process commit to confidentiality | NDA/confidentiality clause per authorized person |
| **Art. 29** | Persons acting under authority process only on controller instruction | Policy acknowledgment + training evidence |
| **Art. 32(1)** | Appropriate technical & organizational measures (incl. staff awareness) | Security-awareness training program |
| **Art. 32(4)** | Ensure persons acting under authority don't process except on instruction | Training + confidentiality + access control |
| **Art. 39(1)(b)** | DPO tasks include **awareness-raising and training of staff** involved in processing | Mandatory privacy training; DPO oversight |
| **Art. 30** | Records of processing | Roles/personnel as part of ROPA where relevant |
| **Art. 10** | Processing of criminal-conviction data restricted | Limit/segregate background-check criminal data |
| **Art. 47** | Binding Corporate Rules require staff training | Training applies to intra-group transfers |

GDPR adds **no new entities** beyond SOC 2 here — it intensifies **training (privacy-specific), confidentiality commitments, and accountability/retention**. Model GDPR training as additional `TrainingCourse` rows tagged `framework=GDPR` and privacy clauses as `Agreement` types; map them to GDPR control items in the control library.

> **Source:** EUR-Lex GDPR (Regulation (EU) 2016/679) — https://eur-lex.europa.eu/eli/reg/2016/679/oj

---

## 4. HRIS Integration (system of record for headcount & employment status)

### 4.1 Why
The HRIS is authoritative for **who is employed, their role/department/manager, start date, and termination date**. OpenVanta must **not** maintain headcount manually — it ingests from HRIS, then derives compliance obligations and detects gaps (e.g., active employee with no training completion).

### 4.2 Providers & integration mechanisms
- **Native APIs / webhooks:** Rippling, Gusto, Workday, BambooHR, HiBob, Deel, Justworks, Namely, ADP.
- **Unified API aggregators (recommended for MVP):** **Merge.dev** or **Finch** — single integration normalizes many HRIS providers into a common schema (employees, employments, departments, groups). This is how Vanta/Drata/Secureframe do it.
- **SCIM 2.0 / IdP (Okta, Entra ID, Google Workspace):** complements HRIS for *access* provisioning/deprovisioning evidence (CC6.2). HRIS = employment truth; IdP = access truth. Reconcile the two.

### 4.3 Sync model
- **Pull:** scheduled full sync (e.g., every 6–24h) + **delta sync** (hourly).
- **Push:** subscribe to webhooks for `employee.created`, `employee.updated`, `employee.terminated` for near-real-time onboarding/offboarding triggers.
- **Identity matching:** match on HRIS `remote_id` (stable) primary; fall back to work email. Store `hrisProvider` + `hrisEmployeeId` on `Employee` (unique per tenant+provider).
- **Status mapping:** normalize provider statuses → internal `EmploymentStatus` enum (see §5). A transition to `TERMINATED`/`OFFBOARDING` auto-spawns offboarding tasks and an access-revocation SLA timer; `ACTIVE` new hire auto-spawns onboarding tasks + training assignments.
- **Headcount metrics:** derive active headcount, new hires in period, terminations in period, contractor vs FTE — straight from synced `Employee`/`Employment` rows.

### 4.4 Drift / reconciliation checks (auditor-valued)
- Active in HRIS but no IdP account (or vice versa).
- Terminated in HRIS but IdP account still enabled (access-revocation gap → CC6.2 finding).
- Active employee missing required training/agreement (compliance gap).

---

## 5. Proposed Data Model (Prisma / PostgreSQL)

Multi-tenant: every table carries `tenantId` (FK → `Tenant`) and is row-scoped. Common columns `id (cuid/uuid)`, `createdAt`, `updatedAt`, soft-delete `archivedAt?` omitted from listings for brevity except where noted.

### 5.1 Enums

```prisma
enum EmploymentStatus {
  CANDIDATE        // pre-hire (offer stage)
  ACTIVE
  ON_LEAVE
  OFFBOARDING      // termination scheduled / in progress
  TERMINATED
}

enum WorkerType {
  EMPLOYEE_FT
  EMPLOYEE_PT
  CONTRACTOR
  INTERN
  VENDOR_STAFF
}

enum TaskStatus {
  NOT_STARTED
  IN_PROGRESS
  COMPLETED
  BLOCKED
  WAIVED        // risk-accepted exception
  OVERDUE       // derived, but persisted for fast queries
}

enum TaskCategory {        // for checklist grouping & control mapping
  BACKGROUND_CHECK
  AGREEMENT
  POLICY_ACK
  TRAINING
  ACCESS_PROVISIONING
  ACCESS_DEPROVISIONING
  ASSET
  DEVICE_SECURITY
  HR_ADMIN
  EXIT
}

enum BackgroundCheckStatus {
  NOT_ORDERED
  ORDERED
  PENDING
  CLEAR
  CONSIDER          // adverse info — needs adjudication
  ADJUDICATED_PASS
  ADJUDICATED_FAIL
  EXPIRED
  CANCELED
}

enum BackgroundCheckType {
  CRIMINAL
  IDENTITY
  EMPLOYMENT_VERIFICATION
  EDUCATION_VERIFICATION
  CREDIT
  GLOBAL_WATCHLIST
  MOTOR_VEHICLE
}

enum AgreementType {
  NDA
  CONFIDENTIALITY
  ACCEPTABLE_USE
  CODE_OF_CONDUCT
  IP_ASSIGNMENT
  DATA_PRIVACY
  CONTRACTOR_AGREEMENT
}

enum AcceptanceStatus {
  PENDING
  ACCEPTED
  DECLINED
  SUPERSEDED        // newer version issued
  EXPIRED
}

enum TrainingType {
  SECURITY_AWARENESS
  GDPR_PRIVACY
  SECURE_CODING
  HIPAA
  ROLE_SPECIFIC
  PHISHING_SIMULATION
  CODE_OF_CONDUCT
}

enum TrainingFrequency {
  ONCE
  ANNUAL
  SEMIANNUAL
  QUARTERLY
}

enum CompletionStatus {
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  OVERDUE
  EXEMPT
  EXPIRED
}

enum ComplianceState {     // rolled-up per employee for dashboard
  COMPLIANT
  AT_RISK            // something due soon
  NON_COMPLIANT      // something overdue/missing
  EXEMPT
}

enum ReminderChannel { EMAIL  SLACK  IN_APP }
enum HrisProvider { RIPPLING GUSTO WORKDAY BAMBOOHR HIBOB DEEL ADP MERGE FINCH MANUAL }
enum Framework { SOC2 GDPR HIPAA ISO27001 }
```

### 5.2 `Employee` (central entity; HRIS-synced)

```prisma
model Employee {
  id                String           @id @default(cuid())
  tenantId          String
  // Identity
  firstName         String
  lastName          String
  workEmail         String
  personalEmail     String?
  // HRIS linkage
  hrisProvider      HrisProvider     @default(MANUAL)
  hrisEmployeeId    String?          // stable remote id
  // Employment
  status            EmploymentStatus @default(CANDIDATE)
  workerType        WorkerType
  jobTitle          String?
  departmentId      String?
  managerId         String?          // self-relation
  roleProfileId     String?          // -> RoleProfile (drives required training/agreements)
  startDate         DateTime?
  terminationDate   DateTime?        // effective term date
  terminationType   String?          // VOLUNTARY | INVOLUNTARY
  hasSystemAccess   Boolean          @default(true) // gates background-check requirement
  // Compliance rollup (denormalized for dashboard speed; recomputed on change)
  complianceState   ComplianceState  @default(AT_RISK)
  lastSyncedAt      DateTime?
  createdAt         DateTime         @default(now())
  updatedAt         DateTime         @updatedAt
  archivedAt        DateTime?

  manager           Employee?        @relation("Reports", fields: [managerId], references: [id])
  reports           Employee[]       @relation("Reports")
  onboardingTasks   OnboardingTask[]
  offboardingTasks  OffboardingTask[]
  backgroundChecks  BackgroundCheck[]
  acceptances       AgreementAcceptance[]
  trainingCompletions TrainingCompletion[]

  @@unique([tenantId, hrisProvider, hrisEmployeeId])
  @@index([tenantId, status])
  @@index([tenantId, complianceState])
}
```

Supporting: `RoleProfile` (maps role → `requiredTrainingCourseIds[]`, `requiredAgreementTypes[]`, `requiresBackgroundCheck`, risk tier), `Department`, `Tenant`.

### 5.3 `OnboardingTask` / `OffboardingTask`

Two tables (clear audit separation) sharing a shape; alternatively one `LifecycleTask` with a `phase` discriminator. Shown as two for clarity.

```prisma
model OnboardingTask {
  id            String       @id @default(cuid())
  tenantId      String
  employeeId    String
  templateKey   String       // e.g. "BG_CHECK","NDA_SIGN","SEC_TRAINING","ACCESS_PROVISION"
  title         String
  category      TaskCategory
  status        TaskStatus   @default(NOT_STARTED)
  required      Boolean      @default(true)
  assigneeId    String?      // responsible party (IT, HR, manager)
  dueDate       DateTime?    // derived from startDate + SLA offset
  completedAt   DateTime?
  completedById String?
  // linkage to the artifact that satisfies it (polymorphic refs)
  backgroundCheckId   String?
  agreementAcceptanceId String?
  trainingCompletionId  String?
  evidenceUrl   String?      // uploaded proof / ticket link
  waivedReason  String?
  employee      Employee     @relation(fields: [employeeId], references: [id])

  @@index([tenantId, status, dueDate])
  @@index([employeeId])
}

model OffboardingTask {
  id            String       @id @default(cuid())
  tenantId      String
  employeeId    String
  templateKey   String       // "REVOKE_ACCESS","RETURN_ASSET","DISABLE_SSO","ROTATE_SECRETS"
  title         String
  category      TaskCategory
  status        TaskStatus   @default(NOT_STARTED)
  required      Boolean      @default(true)
  assigneeId    String?
  dueDate       DateTime?    // terminationDate + SLA (often +24h, or immediate)
  completedAt   DateTime?
  completedById String?
  evidenceUrl   String?
  slaBreached   Boolean      @default(false) // critical for CC6.2 access-revocation finding
  employee      Employee     @relation(fields: [employeeId], references: [id])

  @@index([tenantId, status, dueDate])
  @@index([employeeId])
}
```

### 5.4 `BackgroundCheck`

```prisma
model BackgroundCheck {
  id            String                @id @default(cuid())
  tenantId      String
  employeeId    String
  vendor        String                // "Checkr","Sterling",...
  vendorCheckId String?               // external ref (do NOT store raw report)
  types         BackgroundCheckType[]
  status        BackgroundCheckStatus @default(NOT_ORDERED)
  orderedAt     DateTime?
  completedAt   DateTime?
  expiresAt     DateTime?             // for roles requiring periodic re-check
  adjudication  String?               // ENGAGED | DISENGAGED decision note
  adjudicatedById String?
  reportRef     String?               // URL/pointer to vendor-hosted report
  employee      Employee              @relation(fields: [employeeId], references: [id])

  @@index([tenantId, status])
  @@index([employeeId])
}
```
> **Privacy note:** store status/adjudication metadata only; keep raw criminal/PII reports in the vendor system (GDPR Art. 10, FCRA). `reportRef` is a pointer, not the data.

### 5.5 `Agreement` + `AgreementAcceptance` (template/version vs per-employee signature)

```prisma
model Agreement {
  id          String        @id @default(cuid())
  tenantId    String
  type        AgreementType
  title       String
  version     String        // semver or date; new version => re-acceptance
  bodyUrl     String?       // document storage
  isPolicy    Boolean       @default(false) // policy ack vs contract
  framework   Framework[]   // controls this maps to
  effectiveAt DateTime
  retiredAt   DateTime?
  acceptances AgreementAcceptance[]

  @@unique([tenantId, type, version])
}

model AgreementAcceptance {
  id            String           @id @default(cuid())
  tenantId      String
  employeeId    String
  agreementId   String
  status        AcceptanceStatus @default(PENDING)
  assignedAt    DateTime         @default(now())
  dueDate       DateTime?
  acceptedAt    DateTime?
  signatureMethod String?        // ESIGN | DOCUSIGN | CLICKWRAP
  ipAddress     String?          // signing evidence
  recurrence    TrainingFrequency? // e.g., ANNUAL re-ack for policies
  nextDueAt     DateTime?
  employee      Employee   @relation(fields: [employeeId], references: [id])
  agreement     Agreement  @relation(fields: [agreementId], references: [id])

  @@unique([tenantId, employeeId, agreementId])
  @@index([tenantId, status, dueDate])
}
```

### 5.6 `TrainingCourse` + `TrainingCompletion`

```prisma
model TrainingCourse {
  id            String            @id @default(cuid())
  tenantId      String
  name          String
  type          TrainingType
  provider      String?           // KnowBe4, Curricula, native
  externalCourseId String?
  version       String
  frequency     TrainingFrequency @default(ANNUAL)
  slaDays       Int               @default(30) // days from assignment to complete
  passingScore  Int?              // quiz threshold
  framework     Framework[]
  active        Boolean           @default(true)
  completions   TrainingCompletion[]

  @@unique([tenantId, name, version])
}

model TrainingCompletion {
  id            String           @id @default(cuid())
  tenantId      String
  employeeId    String
  courseId      String
  status        CompletionStatus @default(ASSIGNED)
  assignedAt    DateTime         @default(now())
  dueDate       DateTime         // assignedAt + course.slaDays (onboarding) / annual cycle
  startedAt     DateTime?
  completedAt   DateTime?
  score         Int?
  certificateUrl String?
  nextDueAt     DateTime?        // completedAt + frequency interval (annual recurrence)
  sourceSystem  String?          // who reported completion
  employee      Employee        @relation(fields: [employeeId], references: [id])
  course        TrainingCourse  @relation(fields: [courseId], references: [id])

  @@unique([tenantId, employeeId, courseId, assignedAt])
  @@index([tenantId, status, dueDate])
  @@index([employeeId])
}
```

### 5.7 Supporting entities
- **`Reminder`** — `{ id, tenantId, subjectType, subjectId, channel: ReminderChannel, scheduledFor, sentAt?, escalationLevel }` — generated by the due-date engine.
- **`PerformanceReview`** — `{ id, employeeId, period, reviewerId, completedAt, controlResponsibilitiesMet:Boolean, notes }` (CC1.5).
- **`DisciplinaryAction`** — `{ id, employeeId, relatedPolicyId?, severity, action, occurredAt, notes }` (restricted visibility; CC1.5/CC1.1).
- **`HrisSyncLog`** — `{ id, tenantId, provider, startedAt, finishedAt, recordsUpserted, errors }` (sync auditability).
- **`AuditEvent`** — immutable log of every status change (who/what/when) — critical for SOC 2 Type II "operating effectiveness over time."
- **`ControlMapping`** — links each obligation type (task templateKey, course, agreement type) to control IDs (CC1.1, CC1.4, CC1.5, CC6.2, GDPR articles) so completion auto-feeds the control library.

---

## 6. Due-Date & Reminder Logic

### 6.1 Derivation rules
| Obligation | Due date formula | Default SLA |
|------------|------------------|-------------|
| Background check | `startDate` (clear before access) | order at offer; clear by start |
| NDA / agreements | `startDate` | day 1 |
| Policy acknowledgments | `startDate`; re-ack `lastAcceptedAt + 1y` or on new version | 7 days |
| Security-awareness (onboarding) | `startDate + slaDays` | **30 days** |
| Security-awareness (annual) | `lastCompletedAt + 1y` (or fixed annual campaign date) | 30-day window |
| Role-based training | `roleAssignedAt + slaDays` | 30 days |
| Offboarding — access revocation | `terminationDate` (+ grace) | **≤ 24h** (immediate if involuntary) |
| Offboarding — asset return | `terminationDate + 7d` | 7 days |
| Background re-check (regulated roles) | `completedAt + interval` | per policy |

### 6.2 Status transitions (derived nightly + on event)
- `dueDate` in future & not complete → keep status; if `dueDate - now ≤ warnWindow (e.g., 7d)` → flag **AT_RISK**.
- `dueDate < now` & not complete → **OVERDUE** (offboarding access tasks also set `slaBreached=true`).
- On completion artifact recorded → mark **COMPLETED**, compute `nextDueAt` for recurring items.
- Employee `complianceState` rollup = `NON_COMPLIANT` if any required obligation OVERDUE/missing; `AT_RISK` if any due within warn window; else `COMPLIANT`.

### 6.3 Reminder/escalation cadence
- **Assignment notice** at creation.
- Reminders at **T-7d, T-3d, T-1d** before due (email + Slack + in-app).
- **Overdue:** daily reminder to employee; **escalate to manager** at +3d overdue; **escalate to HR/security owner** at +7d.
- **Offboarding access revocation:** immediate notice to IT/security on termination event; **page/escalate** if not complete within SLA (this is the high-severity CC6.2 control).
- Implemented as a scheduled job (cron / queue worker) that scans `*_Task`, `TrainingCompletion`, `AgreementAcceptance` for due/overdue rows and emits `Reminder` records; idempotent per (subject, escalationLevel, day).

---

## 7. Personnel-Compliance Dashboard UI

### 7.1 Screens
1. **Personnel Overview (org rollup)** — KPI cards: Active headcount, % fully compliant, # non-compliant, # at-risk, training completion %, overdue offboarding access count (red if >0), avg time-to-onboard. Trend sparkline of training completion over time (Type II story).
2. **Employee Compliance Table** — paginated, filterable (status, department, workerType, complianceState, framework). Columns: Name, Title, Dept, Status, **Background ✓/⚠/✗**, **Agreements x/y**, **Policies x/y**, **Training x/y**, **Onboarding %**, **Offboarding %** (if applicable), Compliance pill, Next due date. Color-coded chips (green/amber/red). Bulk actions: re-assign training, send reminder, export evidence.
3. **Employee Detail Drawer/Page** — timeline of lifecycle; sectioned cards for Background Check, Agreements & Acceptances, Policy Acks, Training (with due/next-due), Onboarding checklist, Offboarding checklist; each row links to evidence; "Send reminder" / "Mark complete (with evidence upload)" / "Waive (reason)".
4. **Onboarding Board** — kanban or checklist grid of new hires (last N days) × task columns; highlights overdue onboarding SLAs.
5. **Offboarding Board** — terminations with **access-revocation SLA countdown**; red banner for breached `slaBreached` rows. Most auditor-sensitive screen.
6. **Training Campaigns** — manage courses, launch annual campaign, completion funnel, per-course completion %, phishing-sim results.
7. **HRIS Sync & Reconciliation** — last sync time, provider, drift alerts (HRIS-terminated-but-IdP-active, active-but-untrained).
8. **Evidence Export** — generate auditor package (CSV/PDF) for a date range per control (CC1.4 training roster, CC6.2 deprovisioning log, etc.).

### 7.2 Component/UX notes
- Per-employee **compliance pill** (Compliant / At-Risk / Non-Compliant) consistent everywhere.
- Each obligation row maps visibly to its **control ID(s)** (tooltip: "CC1.4 — Security awareness training").
- Use Tailwind + shadcn/ui (matches existing the company stack): `DataTable`, `Badge`, `Progress`, `Sheet` (detail drawer), `Tabs`, `Card`.
- Server Components for tables (RSC data fetch), client components for interactive filters/actions; Next.js App Router route segments e.g. `/compliance/personnel`, `/compliance/personnel/[employeeId]`, `/compliance/onboarding`, `/compliance/offboarding`, `/compliance/training`.
- Empty/at-risk states must be obvious; default sort surfaces overdue/non-compliant first.

---

## 8. Control-Library Mapping (feed for the parent build)

| Internal control item | SOC 2 | GDPR | Evidence object |
|------------------------|-------|------|-----------------|
| Background check before access | CC1.4, CC9.2 | Art. 10 | `BackgroundCheck` |
| NDA / confidentiality signed | CC1.1, CC1.4 | Art. 28(3)(b), 29 | `AgreementAcceptance(NDA)` |
| Code of Conduct accepted (hire+annual) | CC1.1, CC1.5 | Art. 24 | `AgreementAcceptance(CODE_OF_CONDUCT)` |
| Policy pack acknowledged | CC1.5, CC2.2 | Art. 24, 29 | `AgreementAcceptance(isPolicy)` |
| Security-awareness training (onboarding) | CC1.4 | Art. 32 | `TrainingCompletion(SECURITY_AWARENESS)` |
| Security-awareness training (annual) | CC1.4 | Art. 32, 39(1)(b) | recurring `TrainingCompletion` |
| Role-based / secure-coding training | CC1.4 | Art. 32 | `TrainingCompletion(SECURE_CODING/ROLE_SPECIFIC)` |
| GDPR/privacy training | CC1.4 | Art. 39(1)(b) | `TrainingCompletion(GDPR_PRIVACY)` |
| Job description / competency | CC1.3, CC1.4 | — | `RoleProfile`, `PerformanceReview` |
| Performance review | CC1.5 | — | `PerformanceReview` |
| Disciplinary process | CC1.1, CC1.5 | — | `DisciplinaryAction` |
| Onboarding access provisioning | CC6.2, CC6.3 | Art. 32 | `OnboardingTask(ACCESS_PROVISIONING)` |
| Offboarding access revocation (≤24h) | CC6.2, CC6.3 | Art. 32 | `OffboardingTask(ACCESS_DEPROVISIONING)` |
| HRIS as headcount source | CC1.3, CC1.4 | Art. 30 | `HrisSyncLog`, `Employee` |

---

## 9. Implementation Recommendations / Open Decisions
1. **MVP HRIS:** integrate via **Merge.dev or Finch** (one connector → many providers) + Google Workspace/Okta SCIM for access truth. Manual CSV import as fallback.
2. **Single `LifecycleTask` vs split tables:** split (`OnboardingTask`/`OffboardingTask`) recommended for cleaner audit semantics and distinct SLA logic; document trade-off.
3. **PII minimization:** never store raw background-check reports or sensitive special-category data in the GRC DB; store status + pointer. Restrict `DisciplinaryAction` and background detail with field-level RBAC.
4. **Type II evidence:** the `AuditEvent` immutable log + recurring `nextDueAt` snapshots are what prove "operating effectiveness over the period" — prioritize these early.
5. **Recurrence engine** is the riskiest logic — annual training/policy re-acceptance cycles must not silently lapse; build idempotent scheduled jobs with `Reminder` + escalation.
6. **Contractors:** treat as first-class `Employee` rows (`workerType=CONTRACTOR/VENDOR_STAFF`) with the same obligations when they have system access (CC9.2) — do not bury them in a separate vendor module.

---

## 10. Sources
- AICPA — 2017 Trust Services Criteria (with 2022 revised points of focus): https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022 ; criteria PDF: https://assets.ctfassets.net/rb9cdnjh59cm/72xv4p67HVXKp6CjWmjkPk/1cdbfa19f6307e2720396b66a6194dc9/trust-services-criteria-updated-copyright.pdf
- COSO 2013 Internal Control — Integrated Framework (alignment): https://linfordco.com/blog/coso-principles/
- SOC 2 Common Criteria control list (CC1.1–CC9.2): https://www.auditfront.com/frameworks/soc-2/common-criteria/
- CC1.4 background checks / training / competence: https://watchdogsecurity.io/soc2/attract-develop-and-retain-competent-individuals
- HR security → CC1.4/CC1.5/CC2.2/CC6.2 mapping & manual onboarding/offboarding: https://truvocyber.com/blog/soc2-hr-security-no-auto-provisioning
- SOC 2 documentation & evidence catalog (HR/personnel evidence): https://soc2auditors.org/insights/soc-2-documentation/
- GDPR (Regulation (EU) 2016/679), Arts. 5, 10, 24, 28, 29, 30, 32, 39, 47: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- HRIS unified API options: Merge.dev (https://merge.dev), Finch (https://tryfinch.com)
