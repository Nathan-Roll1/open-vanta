# OpenVanta — Research Report

## Topic: Identity, Access Control & Periodic User Access Reviews (UAR)

**Audience:** Parent build agent constructing the OpenVanta GRC platform (Next.js 14 App Router + TypeScript + Tailwind + PostgreSQL/Prisma).
**Scope of this report:** Identity & access management (IAM), least-privilege/RBAC expectations for SOC 2 (CC6.1–CC6.3), the Joiner–Mover–Leaver (JML) lifecycle, onboarding provisioning, offboarding/deprovisioning verification within SLA, and the periodic (quarterly) access-review campaign. Includes a concrete, implementation-ready Prisma/Postgres data model, enums, UI screens, and automation logic.
**Standards covered:** SOC 2 (AICPA Trust Services Criteria 2017 rev. 2022) + GDPR (access-control-relevant articles).

---

## 1. Executive Summary

Access control is the single highest-leverage area in a Vanta-style GRC platform: it produces the bulk of recurring evidence, the most audit findings, and the most automation value. For SOC 2 the relevant criteria are the **CC6.x "Logical and Physical Access Controls"** family, primarily **CC6.1, CC6.2, CC6.3** (provisioning/least-privilege/RBAC), with strong dependencies on **CC6.6/CC6.7** (boundary & transmission), **CC6.8** (unauthorized software), and the **lifecycle pair CC6.2 (registration/authorization) and CC6.3 (modification/removal)**. GDPR overlays this with **Art. 5(1)(f) integrity & confidentiality**, **Art. 25 data protection by design/default**, **Art. 32 security of processing**, and the **accountability** requirement of **Art. 5(2)/Art. 24**.

The platform must model **people (Employees/Users)**, the **systems/integrations** they hold accounts in, the **accounts** themselves, the **access grants/roles** on those accounts, and then drive two engines on top: (1) a **JML automation engine** that provisions on join, adjusts on role change, and deprovisions + *verifies* removal on leave within an SLA; and (2) a **periodic Access Review campaign engine** that snapshots the full `User × System × Role` matrix, routes each row to a reviewer who attests **keep/revoke/modify**, and tracks remediation of every revoke to closure with evidence.

---

## 2. SOC 2 — The Relevant Criteria (verbatim intent + control expectations)

SOC 2 is built on the **Trust Services Criteria (TSC)**. The "Security" / Common Criteria category is mandatory in every SOC 2. Access control lives in the **CC6 series**. Source: AICPA *Trust Services Criteria* (2017, revised 2022) — https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022

### 2.1 Full Common Criteria list (for completeness — so the control library is exhaustive)

| ID | Title (abbrev.) |
|----|-----------------|
| CC1.1–CC1.5 | Control Environment (integrity/ethics, board oversight, org structure, competence, accountability) |
| CC2.1–CC2.3 | Communication & Information |
| CC3.1–CC3.4 | Risk Assessment (objectives, risk ID, fraud, change) |
| CC4.1–CC4.2 | Monitoring Activities |
| CC5.1–CC5.3 | Control Activities (selection, technology, policies) |
| **CC6.1** | Logical access — identify/manage/protect assets, least privilege, encryption, credentials |
| **CC6.2** | **Registration & authorization of new users** before granting access; provisioning |
| **CC6.3** | **Modify/remove access** based on roles/responsibilities; least privilege & segregation of duties; **periodic review** |
| CC6.4 | Physical access to facilities |
| CC6.5 | Secure disposal / decommissioning of physical assets |
| CC6.6 | Boundary protection (external threats, firewalls, VPN, MFA at boundary) |
| CC6.7 | Restrict transmission/movement of data; encryption in transit; removable media |
| CC6.8 | Prevent/detect unauthorized & malicious software |
| CC7.1–CC7.5 | System Operations (vuln mgmt, monitoring, incident response) |
| CC8.1 | Change Management |
| CC9.1–CC9.2 | Risk Mitigation (business disruption, vendor/third-party) |

> The IAM/UAR product surface maps almost entirely to **CC6.1, CC6.2, CC6.3**, with CC6.6 (MFA/SSO at boundary) and CC6.8 referenced by individual controls.

### 2.2 CC6.1 — Logical access security (least privilege + RBAC foundation)

**Criterion intent:** "The entity implements logical access security software, infrastructure, and architectures over protected information assets to protect them from security events to meet the entity's objectives."

**Points of focus → concrete controls OpenVanta should ship:**
- Identify and manage the inventory of information assets and the people/roles permitted to them.
- **Restrict logical access** — access is granted on a **least-privilege / need-to-know** basis.
- Manage **identification & authentication** — unique IDs per user (no shared accounts), SSO, **MFA enforced**.
- Manage **credentials** for infrastructure/software — key/secret rotation, password policy.
- Manage **points of access** (network segmentation).
- **Protect encryption keys**.
- Use **RBAC**: access defined by job role, not per-person ad hoc.

### 2.3 CC6.2 — Registration & authorization (the "Joiner" control)

**Criterion intent:** "Prior to issuing system credentials and granting system access, the entity registers and **authorizes new internal and external users** whose access is administered by the entity. For those users whose access is administered by the entity, **user system credentials are removed when user access is no longer authorized**."

**Concrete controls:**
- New-user access requires a **documented authorization/approval** (manager + system owner) *before* credentials are issued.
- Access requests are **logged with an approver and a timestamp** (this is the audit evidence).
- Access is **provisioned from a role template** (RBAC), not free-form.
- Credentials are **removed promptly** when access is no longer authorized (links to CC6.3 / offboarding).

### 2.4 CC6.3 — Modify/remove access + periodic review (the "Mover/Leaver + UAR" control)

**Criterion intent:** "The entity **authorizes, modifies, or removes access** to data, software, functions, and other protected information assets based on **roles, responsibilities, or the system design and changes**, giving consideration to the concepts of **least privilege and segregation of duties**, to meet the entity's objectives."

**Concrete controls:**
- Access changes when a person changes role ("Mover") — old grants removed, new granted.
- **Segregation of Duties (SoD)** — conflicting roles (e.g., a developer who can also approve & deploy to prod without review) flagged.
- **Periodic access reviews** (commonly **quarterly** for privileged/production systems, **annually or semi-annually** for lower-risk systems) — management reviews who has access to what and attests it is appropriate.
- **Removal of access on termination** within a defined SLA.

> **Auditor evidence expectations:** access-request tickets with approvals; the access-review campaign artifacts (the reviewed matrix + reviewer sign-off + remediation tickets showing revokes were completed); termination tickets showing deprovisioning timestamps vs. termination date; an SoD/least-privilege analysis.

### 2.5 Type I vs. Type II implication for the data model

- **Type I** = controls *designed* appropriately at a **point in time** → you need the *current* state (current roles, current campaign config, policies exist).
- **Type II** = controls *operating effectively* over a **period (typically 3–12 months)** → you need a **complete time-series of events**: every grant created/removed with timestamps, every review campaign run on schedule, every termination's deprovisioning latency. **This is why the data model must be append-only/event-logged, not just current-state.** Every entity below carries audit timestamps and most have an associated immutable event log row.

---

## 3. GDPR Overlay (access-control-relevant)

GDPR doesn't prescribe RBAC mechanics but mandates the *outcome*. Map controls to articles for the cross-framework control library. Source: https://gdpr-info.eu/

| Article | Requirement | IAM/UAR control mapping |
|---------|-------------|--------------------------|
| **Art. 5(1)(f)** | Integrity & confidentiality (security principle) | Least-privilege, access restriction |
| **Art. 5(2) / Art. 24** | **Accountability** — demonstrate compliance | Access-review evidence, audit logs |
| **Art. 25** | Data protection by design & **by default** (default = minimal access) | Least-privilege defaults, RBAC role templates |
| **Art. 28** | Processor obligations — ensure persons authorised to process are committed to confidentiality | Account/role tracking for processors; offboarding |
| **Art. 29 / Art. 32(4)** | Process personal data only on instruction / under authority | Authorization before access (CC6.2 analog) |
| **Art. 30** | Records of processing activities (RoPA) | System inventory → which systems process PII |
| **Art. 32** | Security of processing — appropriate technical measures, ability to ensure ongoing confidentiality, **regular testing/evaluation** | MFA, encryption, **periodic access review = the "regular evaluation"** |
| **Art. 17 / Art. 5(1)(e)** | Erasure / storage limitation | Offboarding deprovisioning, account deletion within SLA |

**Practical model implication:** tag each `System` with whether it `processesPersonalData` and a `dataClassification`; tag `Account`s in PII-processing systems for prioritized review and erasure tracking.

---

## 4. The JML (Joiner–Mover–Leaver) Lifecycle

### 4.1 Joiner (onboarding / provisioning)

**Trigger sources:** HRIS new-hire event (Workday, BambooHR, Rippling, Gusto, HiBob), or manual create.

**Flow:**
1. HRIS webhook/sync creates an `Employee` with `startDate`, `department`, `jobTitle`, `manager`.
2. Employee is assigned one or more **Role Templates / Access Profiles** (a bundle of system+role grants tied to department/title — e.g. "Backend Engineer" → GitHub:write on `org/backend-*`, AWS:Developer, Datadog:standard, Slack, Google Workspace).
3. Each entitlement in the profile creates an **AccessRequest** that is routed for **approval** (manager + system owner) — this is the **CC6.2 evidence**.
4. On approval, the platform either **auto-provisions** via integration API (SCIM / vendor API) or generates a **manual provisioning task** for the system owner.
5. Provisioned grants become live **AccessGrant** rows; the `Account` per system is created/linked.
6. Completion is gated on `startDate`; checklist tracks MFA enrolled, security training assigned, laptop/MDM enrolled.

**Onboarding checklist items (typical):** identity created in IdP (Okta/Google/Entra), MFA enrolled, security-awareness training assigned, acceptable-use & confidentiality policy accepted, device enrolled in MDM, role-based app access granted, background check (if applicable).

### 4.2 Mover (role change / transfer)

**Trigger:** HRIS update to `department`/`jobTitle`/`manager`, or manual.
**Flow:** compute **diff** between old role profile and new role profile → **revoke** entitlements no longer needed, **request+approve+grant** new ones. The critical SOC 2 risk here is **access accretion** (privilege creep) — Movers must *lose* old access, not just gain new. The UAR campaign is the backstop that catches missed Mover revocations.

### 4.3 Leaver (offboarding / deprovisioning) — the highest-risk control

**Trigger:** HRIS termination event with `terminationDate` (or manual, e.g. immediate involuntary termination).
**Flow:**
1. Termination event creates an **OffboardingChecklist** with one **deprovisioning task per Account** the employee holds.
2. Platform attempts **automated deprovisioning** (SCIM deactivate / vendor API delete) for integrated systems; generates **manual tasks** for non-integrated ones.
3. **SLA clock starts at `terminationDate`** (or at event receipt for immediate terms). Typical SLA: **24 hours for critical systems, 1–7 days for all systems** (configurable per policy).
4. Other offboarding tasks: disable SSO/IdP account, revoke MFA/hardware tokens, rotate any **shared secrets the person knew**, reclaim devices (MDM wipe), revoke physical access badges, transfer data ownership (Google Drive, repos), forward/disable email.

### 4.4 How Vanta verifies deprovisioning within SLA (replicate this)

This is the killer feature. Vanta does **not trust the checklist checkbox** — it **independently re-pulls the account list from each integrated system on its sync cadence and confirms the terminated person's account is actually gone/deactivated.** Replicate:

1. On termination, snapshot the employee's known accounts across systems.
2. Each integration runs a periodic **account sync** (e.g. every few hours) pulling the full live user list from the system (Google Workspace Admin SDK, AWS IAM, GitHub org members, Okta, Datadog, etc.).
3. After termination, the platform **diffs** the live account list against the terminated employee's expected-removed accounts.
4. For each account, record `deprovisionedConfirmedAt` = the time the sync **first observed the account absent/deactivated**.
5. Compute `deprovisionLatency = deprovisionedConfirmedAt − terminationDate`. Compare against the per-system SLA. Mark each task `WITHIN_SLA` or `SLA_BREACH`.
6. Surface breaches as **failing tests / findings** until remediated. This automated re-verification (not the human checkbox) is the audit evidence that "access was removed when no longer authorized" (CC6.2/CC6.3).

> **Matching logic caveat:** identity matching across systems is by email/username/external ID and is imperfect — model an `AccountMatchConfidence` and allow manual linking of orphaned accounts to employees (orphaned/unmatched accounts are themselves a finding).

---

## 5. The Periodic Access Review (UAR) Campaign Engine

### 5.1 What it is

On a schedule (commonly **quarterly** for in-scope/production systems), management performs a **User Access Review**: pull **every active user × every in-scope system × the roles/permissions they hold**, route each row to a **designated reviewer** (system owner or people-manager), who **attests each grant is still appropriate** by deciding **Keep / Revoke / Modify**, then every Revoke/Modify is **remediated and verified to closure**. The completed, signed campaign + remediation evidence is the **CC6.3 periodic-review evidence**.

### 5.2 Campaign lifecycle (state machine)

```
DRAFT → SCHEDULED → SNAPSHOTTING → IN_PROGRESS → PENDING_REMEDIATION → COMPLETED → ARCHIVED
                                        │
                                        └── (overdue) → ESCALATED
```

1. **DRAFT/SCHEDULED** — admin defines scope (which systems), reviewer assignment rules, due date, recurrence (quarterly).
2. **SNAPSHOTTING** — engine pulls the live `User × System × Role` matrix from each in-scope integration and **freezes it** into immutable `AccessReviewItem` rows. *Snapshot must be immutable* — auditors review what was presented at review time, even if access later changes.
3. **IN_PROGRESS** — items routed to reviewers (grouped by system or by reviewed-employee). Reviewer sets a **decision** per item; bulk actions allowed; comments/justification required especially for `KEEP` on privileged grants and always on `REVOKE`.
4. **PENDING_REMEDIATION** — every `REVOKE`/`MODIFY` spawns a **remediation task**; integration auto-revokes where possible, else manual task; closure is **verified by re-sync** (same mechanism as offboarding).
5. **COMPLETED** — all items decided AND all remediations verified closed; reviewers + campaign owner **sign off** (attestation captured with name + timestamp + optional e-signature hash).
6. **ARCHIVED** — locked evidence package (exportable PDF/CSV) for the auditor.

### 5.3 Reviewer experience / decisions

Per `AccessReviewItem` decision enum: **`KEEP`**, **`REVOKE`**, **`MODIFY`** (reduce/change role), **`FLAG`** (needs investigation), **`NO_DECISION`** (default/unreviewed). Reviewer sees: employee name, system, account, role/permission level, whether privileged/admin, last login (staleness signal), date access granted, who approved it originally, and whether the employee is active/terminated (terminated-but-still-has-access = auto-flag).

### 5.4 Key signals to surface to reviewers (drive good decisions)

- **Privileged/admin** grants (highlight).
- **Stale access** — no login in N days.
- **Orphaned accounts** — account with no matching active employee.
- **Terminated employees still holding access** — critical finding.
- **SoD conflicts** — e.g., same person has both "create payment" and "approve payment."
- **Out-of-profile grants** — access not explained by the person's role template.

---

## 6. Data Model (PostgreSQL / Prisma-oriented)

Conventions: every table has `id` (cuid/uuid), `createdAt`, `updatedAt`; tenant-scoped via `organizationId` (multi-tenant). Append-only history captured in `*_event` / audit-log tables. Below uses Prisma-ish notation with notes.

### 6.1 Enums

```prisma
enum EmploymentStatus { ACTIVE ON_LEAVE TERMINATED SUSPENDED PENDING_START }
enum EmployeeType    { EMPLOYEE CONTRACTOR VENDOR SERVICE_ACCOUNT INTERN }
enum AccountStatus   { ACTIVE SUSPENDED DEACTIVATED DELETED UNKNOWN ORPHANED }
enum AccessLevel     { READ WRITE ADMIN OWNER CUSTOM }            // coarse classification
enum GrantStatus     { REQUESTED APPROVED PROVISIONED ACTIVE REVOKE_REQUESTED REVOKED REJECTED EXPIRED }
enum GrantSource     { ROLE_TEMPLATE MANUAL_REQUEST DISCOVERED_DRIFT JML_ONBOARD JML_MOVE }
enum ApprovalStatus  { PENDING APPROVED REJECTED CANCELLED }
enum JmlEventType    { JOINER MOVER LEAVER }
enum ProvisioningMethod { SCIM API_INTEGRATION MANUAL }
enum ReviewCampaignStatus { DRAFT SCHEDULED SNAPSHOTTING IN_PROGRESS PENDING_REMEDIATION ESCALATED COMPLETED ARCHIVED }
enum ReviewDecision  { NO_DECISION KEEP REVOKE MODIFY FLAG }
enum RemediationStatus { OPEN IN_PROGRESS VERIFYING DONE FAILED CANCELLED }
enum SlaStatus       { PENDING WITHIN_SLA SLA_BREACH NOT_APPLICABLE }
enum ChecklistItemStatus { TODO IN_PROGRESS BLOCKED DONE VERIFIED SKIPPED }
enum DataClassification { PUBLIC INTERNAL CONFIDENTIAL RESTRICTED PII }
enum ReviewFrequency { MONTHLY QUARTERLY SEMI_ANNUAL ANNUAL }
```

### 6.2 Core identity & system entities

```prisma
model Employee {                       // a person (joiner-mover-leaver subject)
  id              String   @id @default(cuid())
  organizationId  String
  hrisId          String?            // external HRIS id
  email           String             // primary work email (matching key)
  firstName       String
  lastName        String
  status          EmploymentStatus
  type            EmployeeType
  jobTitle        String?
  department      String?
  managerId       String?            // self-relation -> Employee
  startDate       DateTime?
  terminationDate DateTime?          // drives offboarding SLA clock
  roleProfiles    RoleProfileAssignment[]
  accounts        Account[]
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  @@index([organizationId, status])
  @@unique([organizationId, email])
}

model System {                        // an integrated app/infra (GitHub, AWS, Okta...)
  id                   String  @id @default(cuid())
  organizationId       String
  name                 String
  vendor               String?
  category             String?        // IdP, Cloud, Code, Comms, HRIS...
  inScopeForSoc2       Boolean @default(true)
  processesPersonalData Boolean @default(false)   // GDPR tagging
  dataClassification   DataClassification @default(INTERNAL)
  integrationType      ProvisioningMethod
  syncEnabled          Boolean @default(false)
  syncIntervalMinutes  Int?           // account re-pull cadence
  lastSyncedAt         DateTime?
  deprovisionSlaHours  Int @default(24)           // per-system SLA
  ownerEmployeeId      String?        // system owner = default reviewer
  accounts             Account[]
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt
}

model Account {                       // a login/identity within ONE system
  id               String  @id @default(cuid())
  organizationId   String
  systemId         String
  employeeId       String?            // null = ORPHANED (no matched person)
  externalId       String             // id in the source system
  username         String?
  email            String?
  status           AccountStatus
  isPrivileged     Boolean @default(false)
  isServiceAccount Boolean @default(false)
  matchConfidence  Float?             // identity-matching confidence 0..1
  lastLoginAt      DateTime?          // staleness signal
  firstSeenAt      DateTime
  lastSeenAt       DateTime           // last sync that observed this account
  deprovisionedConfirmedAt DateTime?  // sync first saw it absent/deactivated
  grants           AccessGrant[]
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  @@unique([systemId, externalId])
  @@index([organizationId, status])
}
```

### 6.3 Roles, profiles & grants

```prisma
model Role {                          // a role/permission set within a system (RBAC)
  id             String @id @default(cuid())
  organizationId String
  systemId       String
  name           String              // e.g. "AdministratorAccess", "write:repo"
  accessLevel    AccessLevel
  isPrivileged   Boolean @default(false)
  description    String?
}

model RoleProfile {                   // bundle of entitlements per job role (onboarding template)
  id             String @id @default(cuid())
  organizationId String
  name           String              // "Backend Engineer", "Sales Rep"
  department     String?
  entitlements   RoleProfileEntitlement[]   // -> (System, Role) pairs
}

model RoleProfileEntitlement {
  id            String @id @default(cuid())
  roleProfileId String
  systemId      String
  roleId        String
}

model RoleProfileAssignment {         // which profile(s) an employee has
  id         String @id @default(cuid())
  employeeId String
  roleProfileId String
  assignedAt DateTime @default(now())
}

model AccessGrant {                   // the live fact: account X has role Y
  id            String      @id @default(cuid())
  organizationId String
  accountId     String
  roleId        String?
  permission    String?              // free-form when no normalized Role
  status        GrantStatus
  source        GrantSource
  grantedAt     DateTime?
  revokedAt     DateTime?
  approvalId    String?              // links to the authorization (CC6.2 evidence)
  expiresAt     DateTime?            // for time-bound / JIT access
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@index([organizationId, status])
}

model AccessRequest {                 // CC6.2 — authorization before access
  id            String @id @default(cuid())
  organizationId String
  employeeId    String
  systemId      String
  roleId        String?
  justification String?
  status        ApprovalStatus
  requestedById String
  approverId    String?
  decidedAt     DateTime?
  createdAt     DateTime @default(now())
}
```

### 6.4 JML lifecycle & offboarding

```prisma
model JmlEvent {                      // immutable record of every lifecycle change
  id             String @id @default(cuid())
  organizationId String
  employeeId     String
  type           JmlEventType         // JOINER | MOVER | LEAVER
  source         String               // "HRIS:BambooHR" | "manual"
  effectiveDate  DateTime
  payload        Json                 // before/after dept,title for movers
  createdAt      DateTime @default(now())
}

model OffboardingChecklist {
  id             String @id @default(cuid())
  organizationId String
  employeeId     String
  jmlEventId     String
  terminationDate DateTime            // SLA clock origin
  status         ChecklistItemStatus  // rolls up from items
  completedAt    DateTime?
  items          OffboardingTask[]
  createdAt      DateTime @default(now())
}

model OffboardingTask {               // one per account/action to deprovision
  id              String @id @default(cuid())
  checklistId     String
  systemId        String?
  accountId       String?
  title           String              // "Deactivate Okta", "Rotate shared key"
  method          ProvisioningMethod
  status          ChecklistItemStatus
  slaHours        Int
  dueAt           DateTime            // terminationDate + slaHours
  completedAt     DateTime?
  deprovisionedConfirmedAt DateTime?  // verified by re-sync (not human checkbox)
  slaStatus       SlaStatus
  assigneeId      String?
}

// Generic onboarding checklist mirrors OffboardingChecklist/Task with JOINER context.
```

### 6.5 Access Review campaign (UAR)

```prisma
model AccessReviewCampaign {
  id             String @id @default(cuid())
  organizationId String
  name           String               // "Q3 2026 Access Review"
  status         ReviewCampaignStatus
  frequency      ReviewFrequency
  scopeSystemIds String[]             // in-scope systems
  snapshotAt     DateTime?            // when matrix was frozen
  dueDate        DateTime
  ownerId        String               // campaign owner (attests overall)
  startedAt      DateTime?
  completedAt    DateTime?
  items          AccessReviewItem[]
  createdAt      DateTime @default(now())
}

model AccessReviewItem {              // ONE row of the frozen User x System x Role matrix
  id             String @id @default(cuid())
  campaignId     String
  employeeId     String?
  accountId      String
  systemId       String
  roleId         String?
  // ---- frozen snapshot fields (immutable copies at snapshot time) ----
  snapEmployeeName String
  snapSystemName   String
  snapRoleName     String?
  snapIsPrivileged Boolean
  snapLastLoginAt  DateTime?
  snapGrantedAt    DateTime?
  snapEmployeeStatus EmploymentStatus
  // ---- review ----
  reviewerId     String?
  decision       ReviewDecision @default(NO_DECISION)
  decisionNote   String?
  decidedAt      DateTime?
  // ---- computed risk flags ----
  isStale        Boolean @default(false)
  isOrphaned     Boolean @default(false)
  isOutOfProfile Boolean @default(false)
  sodConflict    Boolean @default(false)
  remediationId  String?
  @@index([campaignId, reviewerId, decision])
}

model RemediationTask {               // closes out every REVOKE/MODIFY (and SLA breaches)
  id             String @id @default(cuid())
  organizationId String
  sourceType     String               // "ACCESS_REVIEW" | "OFFBOARDING" | "DRIFT"
  reviewItemId   String?
  accountId      String?
  systemId       String
  action         String               // "REVOKE" | "REDUCE_ROLE"
  status         RemediationStatus
  assigneeId     String?
  dueAt          DateTime?
  verifiedAt     DateTime?            // re-sync confirmed change applied
  createdAt      DateTime @default(now())
}

model Attestation {                   // reviewer/owner sign-off evidence
  id           String @id @default(cuid())
  campaignId   String
  attestorId   String
  scope        String                // "REVIEWER" | "CAMPAIGN_OWNER"
  statement    String                // "I attest the access I reviewed is appropriate"
  signedAt     DateTime
  signatureHash String?
}

model AuditLog {                      // append-only, every state change (Type II evidence)
  id             String @id @default(cuid())
  organizationId String
  actorId        String?
  entityType     String
  entityId       String
  action         String               // CREATE/UPDATE/REVOKE/APPROVE/DECIDE...
  before         Json?
  after          Json?
  createdAt      DateTime @default(now())
  @@index([organizationId, entityType, entityId])
}
```

---

## 7. UI Screens / Workflow

### 7.1 People & Access
- **People (Employees) list** — status, dept, manager, # accounts, # privileged grants, JML status badges (Joiner pending / Mover diff pending / Leaver in progress).
- **Employee detail** — identity, role profiles, full account/grant inventory across systems, onboarding/offboarding checklist, access history timeline.

### 7.2 Systems & Integrations
- **Integrations catalog** — connect/configure systems, set sync cadence, per-system deprovision SLA, designate system owner/default reviewer, tag PII-processing & in-scope.
- **System detail** — all accounts, orphaned accounts, last sync status.

### 7.3 JML
- **Onboarding board** — pending joiners with checklist progress, blocked provisioning tasks.
- **Offboarding board** — terminated employees, per-account deprovision status, **SLA countdown timers**, **breaches highlighted red**, "verified by sync" badges.

### 7.4 Access Reviews (UAR) — the centerpiece
- **Campaigns list** — status, due date, % complete, # open remediations.
- **Campaign builder** — scope systems, reviewer assignment rules (by system owner / by people-manager), recurrence (quarterly), due date.
- **Reviewer worklist** — the assigned `AccessReviewItem` rows in a dense table: employee · system · role · privileged badge · last login · granted date · risk flags. Inline **Keep / Revoke / Modify / Flag** buttons, bulk-select actions, required note on Revoke, filter by flag. Progress bar + "submit & attest" at completion.
- **Remediation tracker** — all REVOKE/MODIFY tasks with status and verification.
- **Evidence/export** — completed campaign package (matrix + decisions + attestations + remediation proof) as PDF/CSV for auditors.

### 7.5 Dashboard / findings
- Tiles: terminated-with-access count, SLA breaches, orphaned accounts, overdue review items, SoD conflicts, MFA coverage %, privileged-access count. Each tile = a failing "test" linking to the offending records.

---

## 8. JML & Verification Automation — Logic Summary

| Engine | Trigger | Action | Evidence produced |
|--------|---------|--------|-------------------|
| **Joiner** | HRIS new-hire | assign role profile → AccessRequests → approvals → provision → grants | AccessRequest approvals (CC6.2) |
| **Mover** | HRIS dept/title change | diff old vs new profile → revoke + request/grant delta | JmlEvent + grant revoke/add logs (CC6.3) |
| **Leaver** | HRIS termination | OffboardingChecklist + per-account tasks → auto/manual deprovision | task completion + **sync-verified removal** (CC6.2/6.3) |
| **Deprovision verifier** | scheduled account sync | re-pull live accounts, diff vs expected-removed, set `deprovisionedConfirmedAt`, compute SLA | latency vs SLA, breach findings |
| **Drift detector** | scheduled sync | compare live grants vs role profiles → flag out-of-profile grants | drift findings feeding next UAR |
| **UAR scheduler** | quarterly cron | create campaign, snapshot matrix, route items, escalate overdue | frozen matrix + decisions + attestations (CC6.3) |
| **SoD analyzer** | on grant/snapshot | evaluate conflict ruleset | SoD flags |

---

## 9. Concrete Recommendations / Build Notes

1. **Append-only first.** Make `AuditLog`, `JmlEvent`, and frozen `AccessReviewItem` immutable — Type II audits demand time-series evidence, not just current state.
2. **Snapshot immutability for campaigns** — copy display fields onto `AccessReviewItem` at snapshot time; never join to live `Account` for the reviewed values.
3. **Verify, don't trust checkboxes** — deprovisioning and remediation closure must be confirmed by an independent integration re-sync (the Vanta differentiator).
4. **Identity matching is the hard part** — invest in account↔employee matching (email/SSO subject/external id) with a confidence score and a manual-link UI; orphaned/unmatched accounts are themselves findings.
5. **Privileged + stale + terminated** are the three highest-value auto-flags; surface them everywhere.
6. **SLA per system**, not global — critical/prod systems get 24h; others longer.
7. **Cross-framework mapping table** — store each control's mapping to CC6.x and GDPR articles so one piece of evidence satisfies multiple frameworks.
8. **Quarterly cadence** for in-scope/privileged systems; allow per-scope frequency overrides.

---

## 10. Sources

- AICPA Trust Services Criteria (2017, rev. 2022): https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- AICPA SOC 2 overview: https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2
- GDPR full text (articles): https://gdpr-info.eu/ (Art. 5, 24, 25, 28, 29, 30, 32)
- Vanta — Access reviews & user access reviews: https://www.vanta.com/products/user-access-reviews ; https://help.vanta.com (access reviews, off-boarding, integrations)
- NIST SP 800-53 rev.5 AC family (AC-2 Account Mgmt, AC-3, AC-5 SoD, AC-6 Least Privilege) for control depth: https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final
- SCIM 2.0 (RFC 7644) for provisioning/deprovisioning integration: https://datatracker.ietf.org/doc/html/rfc7644
