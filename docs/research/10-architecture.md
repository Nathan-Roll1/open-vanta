# OpenVanta — Platform Architecture & Unified Data Model

**Research report for the parent build agent**
**Scope:** Platform architecture & overall data model (the unifying layer across all domains)
**Target frameworks:** SOC 2 (Type I & Type II) and GDPR
**Stack:** Next.js 14 (App Router) + TypeScript + Tailwind CSS + PostgreSQL via Prisma ORM
**Posture:** Multi-tenant-capable, primarily internal. Single-session MVP that still looks production-quality.

---

## 0. TL;DR for the build agent

Build a single Next.js 14 App Router monolith with:

- **One Prisma schema** (`prisma/schema.prisma`) containing ~30 models grouped into 9 domains, all hanging off an `Organization` (tenant) root and cross-linked through a central `Control` model and a polymorphic `Evidence` model.
- **Auth.js (NextAuth v5)** with a Prisma adapter, credentials + (optionally) Google OAuth, and a `role` claim on the session. RBAC roles: `ADMIN`, `CONTRIBUTOR`, `AUDITOR`, `EMPLOYEE`.
- **Server Actions** for mutations (forms) + a thin set of **Route Handlers** (`app/api/**`) for integrations webhooks, cron, and anything called by non-browser clients.
- **Seed script** (`prisma/seed.ts`) that loads frameworks → requirements → a control library → control↔requirement mappings → policy templates → a test catalog. Data lives in versioned JSON/TS under `prisma/seed-data/`.
- **Background jobs** via a Vercel/Cloudflare **cron route** (`app/api/cron/run-tests/route.ts`) protected by a bearer secret, which enqueues/executes due `Test` runs. For an MVP, run inline with a concurrency limit; design the `TestRun` table so a real queue (BullMQ/Redis or pg-boss) can be dropped in later.
- **Design system:** fixed left **sidebar layout**, content area with a sticky header, **status pills**, KPI stat cards, and a couple of charts (compliance score over time, control status donut). Tailwind + a small set of primitives (shadcn/ui-style) consistent with the existing `the main web app` repo (Tailwind + shadcn/ui + OKLCH tokens).

Everything below expands each of these with concrete IDs, field names, enums, and a full Prisma sketch.

---

## 1. Domain map (what the unified model must tie together)

The platform has nine functional domains. The architecture's job is to make them coherent through shared spine entities.

| # | Domain | Primary entities | Other research agents own the detail |
|---|--------|------------------|--------------------------------------|
| 1 | Frameworks & controls | `Framework`, `Requirement`, `Control`, `ControlRequirement` | Controls/Frameworks agent |
| 2 | Monitoring / tests | `Test`, `TestRun`, `Integration`, `IntegrationConnection` | Tests/Monitoring agent |
| 3 | Evidence | `Evidence`, `EvidenceLink` | Evidence agent |
| 4 | Policies | `Policy`, `PolicyVersion`, `PolicyAcceptance` | Policies agent |
| 5 | Vendors (TPRM) | `Vendor`, `VendorReview` | Vendor agent |
| 6 | Assets / devices | `Asset`, `Device`, `MdmEnrollment` | Inventory agent |
| 7 | People / HR | `Employee`, `EmployeeControlStatus`, `OnboardingTask` | People agent |
| 8 | Access reviews | `AccessReview`, `AccessReviewItem`, `AccessGrant` | Access-review agent |
| 9 | Audits & risk | `Audit`, `AuditRequest`, `Risk`, `Task`, `Comment` | Audit/Risk agent |

**Spine entities (this report's responsibility):** `Organization`, `User`, `Control`, `Evidence`, `Task`, `AuditLog`. These are the join points every other domain references.

### The central idea
- **`Control`** is the hub. Controls map to framework `Requirement`s (many-to-many) and are *satisfied by* `Test`s, `Policy`s, and `Evidence`. A control's health is derived from its tests and linked evidence freshness.
- **`Evidence`** is polymorphic: a single evidence record (a screenshot, an exported config, a test-run snapshot, a signed policy) can be linked to many controls/requirements via `EvidenceLink`.
- **`Task`** is a generic remediation/work item attachable to any object (control, risk, vendor, audit request, access-review item) via a nullable typed foreign-key + `entityType`/`entityId` pattern.

---

## 2. Entity-Relationship overview

```
Organization (tenant root)
 ├── User ──< Account/Session (Auth.js)
 ├── Framework ──< Requirement ──< ControlRequirement >── Control
 │                                                         │
 │                          Control ──< ControlTest >── Test ──< TestRun
 │                          Control ──< PolicyControl >── Policy ──< PolicyVersion ──< PolicyAcceptance
 │                          Control ──< EvidenceLink >── Evidence
 │                          Control ──< Task
 │
 ├── Integration ──< IntegrationConnection ──< Test (provider tests)
 ├── Vendor ──< VendorReview
 ├── Asset / Device ──< MdmEnrollment
 ├── Employee ──< EmployeeControlStatus, OnboardingTask, PolicyAcceptance
 ├── AccessReview ──< AccessReviewItem >── AccessGrant >── Employee
 ├── Audit ──< AuditRequest >── Evidence
 ├── Risk ──< RiskTreatment, Task
 └── AuditLog (append-only activity feed, references any entity)
```

Key cardinalities:
- `Framework 1..* Requirement` (e.g. SOC 2 has 33 points-of-focus-bearing criteria; GDPR has ~30 actionable articles).
- `Requirement *..* Control` via `ControlRequirement` (one control can satisfy CC6.1 in SOC 2 *and* Art. 32 in GDPR — cross-framework reuse is the whole point).
- `Control 1..* Test` and `Test 1..* TestRun` (history).
- `Control *..* Evidence` via `EvidenceLink` (also `Requirement *..* Evidence`, `AuditRequest *..* Evidence`).
- `Policy 1..* PolicyVersion 1..* PolicyAcceptance` (per-employee per-version signature).

---

## 3. Framework & control reference data (so the model is grounded in reality)

This is reference content the seed must encode. The data-model agent (this report) is responsible for the *shape*; values below are the concrete seed payload.

### 3.1 SOC 2 — Trust Services Criteria (TSC, 2017 w/ 2022 revised points of focus)

SOC 2 reports on the **five Trust Services Categories**: Security (a.k.a. Common Criteria — always in scope), Availability, Confidentiality, Processing Integrity, Privacy. The **Common Criteria (CC series)** are organized around the 17 COSO principles plus supplemental criteria.

Enumerate the Common Criteria as `Requirement` rows (`framework = SOC2`, `section = "Common Criteria"`):

- **CC1.0 — Control Environment**: CC1.1, CC1.2, CC1.3, CC1.4, CC1.5
- **CC2.0 — Communication & Information**: CC2.1, CC2.2, CC2.3
- **CC3.0 — Risk Assessment**: CC3.1, CC3.2, CC3.3, CC3.4
- **CC4.0 — Monitoring Activities**: CC4.1, CC4.2
- **CC5.0 — Control Activities**: CC5.1, CC5.2, CC5.3
- **CC6.0 — Logical & Physical Access Controls**: CC6.1, CC6.2, CC6.3, CC6.4, CC6.5, CC6.6, CC6.7, CC6.8
- **CC7.0 — System Operations**: CC7.1, CC7.2, CC7.3, CC7.4, CC7.5
- **CC8.0 — Change Management**: CC8.1
- **CC9.0 — Risk Mitigation**: CC9.1, CC9.2

Additional-category criteria (seed as separate `section`s, in-scope flag per category):
- **Availability**: A1.1, A1.2, A1.3
- **Confidentiality**: C1.1, C1.2
- **Processing Integrity**: PI1.1, PI1.2, PI1.3, PI1.4, PI1.5
- **Privacy**: P1.1, P2.1, P3.1, P3.2, P4.1, P4.2, P4.3, P5.1, P5.2, P6.1–P6.7, P7.1, P8.1

> Source: AICPA Trust Services Criteria (TSP section 100, 2017, revised 2022) — https://www.aicpa-cima.com/resources/download/trust-services-criteria

**Type I vs Type II** (store on `Audit.reportType`): Type I = design of controls *at a point in time*; Type II = design **and operating effectiveness** over an *audit window* (typically 3–12 months). This is why `TestRun` history and `Evidence.collectedAt` timestamps matter — Type II requires demonstrating controls operated throughout the period.

### 3.2 GDPR — actionable articles

Seed as `Requirement` rows (`framework = GDPR`, `section` by chapter). The implementation-relevant articles:

- **Principles** — Art. 5 (lawfulness, fairness, transparency, purpose limitation, data minimisation, accuracy, storage limitation, integrity & confidentiality, accountability), Art. 6 (lawful basis), Art. 7 (consent), Art. 9 (special categories).
- **Data subject rights** — Art. 12 (transparency), Art. 13/14 (information to be provided), Art. 15 (access), Art. 16 (rectification), Art. 17 (erasure / "right to be forgotten"), Art. 18 (restriction), Art. 20 (portability), Art. 21 (objection), Art. 22 (automated decision-making).
- **Controller/processor** — Art. 24 (responsibility), Art. 25 (data protection by design & by default), Art. 26 (joint controllers), Art. 28 (processor / DPA contracts), Art. 30 (Records of Processing Activities — RoPA), Art. 32 (security of processing), Art. 33 (breach notification to supervisory authority — 72h), Art. 34 (breach communication to data subjects), Art. 35 (DPIA), Art. 37–39 (DPO), Art. 44–49 (international transfers / SCCs).

> Source: Regulation (EU) 2016/679 — https://eur-lex.europa.eu/eli/reg/2016/679/oj

### 3.3 Control library shape

Each `Control` carries a stable `code` (e.g. `OV-AC-01`), a category, an owner, and a derived status. Seed ~40–60 controls grouped by family: Access Control (AC), Change Management (CM), Risk (RM), Vendor (VM), HR/People (HR), Data Protection/Privacy (DP), Business Continuity (BC), Monitoring/Logging (LM), Asset/Endpoint (EP), Encryption (EN), Incident Response (IR). Each control maps to one or more SOC 2 and/or GDPR requirements through `ControlRequirement`.

Example mapping rows:
- `OV-AC-01 "MFA enforced on all production systems"` → SOC 2 **CC6.1**, **CC6.6**; GDPR **Art. 32**.
- `OV-CM-01 "All prod changes peer-reviewed via PR"` → SOC 2 **CC8.1**.
- `OV-EP-02 "Disk encryption enforced on employee laptops"` → SOC 2 **CC6.7**; GDPR **Art. 32**.
- `OV-HR-01 "Background checks before hire"` → SOC 2 **CC1.4**.
- `OV-DP-03 "RoPA maintained"` → GDPR **Art. 30**.

---

## 4. Prisma schema sketch

This is the starting `prisma/schema.prisma`. It is deliberately complete enough to `prisma migrate dev` and seed against. Field-level comments call out intent.

```prisma
// ─────────────────────────────────────────────────────────────
// prisma/schema.prisma
// ─────────────────────────────────────────────────────────────
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ===================== ENUMS =====================

enum Role {
  ADMIN        // full config + user management
  CONTRIBUTOR  // owns controls, uploads evidence, runs tests
  AUDITOR      // read-only across org + audit workspace
  EMPLOYEE     // self-service: policies to accept, onboarding tasks
}

enum FrameworkKey {
  SOC2
  GDPR
}

enum RequirementCategory {     // SOC 2 TSC categories / GDPR chapters
  SECURITY
  AVAILABILITY
  CONFIDENTIALITY
  PROCESSING_INTEGRITY
  PRIVACY
  GDPR_GENERAL
}

enum ControlStatus {
  PASSING
  FAILING
  AT_RISK       // some tests passing, evidence stale
  NOT_APPLICABLE
  PENDING       // not yet implemented / no evidence
}

enum ControlCategory {
  ACCESS_CONTROL
  CHANGE_MANAGEMENT
  RISK_MANAGEMENT
  VENDOR_MANAGEMENT
  HR_PERSONNEL
  DATA_PROTECTION
  BUSINESS_CONTINUITY
  MONITORING_LOGGING
  ASSET_ENDPOINT
  ENCRYPTION
  INCIDENT_RESPONSE
}

enum TestSeverity { LOW MEDIUM HIGH CRITICAL }

enum TestRunStatus { PASS FAIL ERROR SKIPPED }

enum IntegrationProvider {
  AWS
  GITHUB
  GOOGLE_WORKSPACE
  OKTA
  AZURE_AD
  JAMF
  KANDJI
  CLOUDFLARE
  DATADOG
  CUSTOM
}

enum IntegrationStatus { CONNECTED DISCONNECTED ERROR PENDING }

enum EvidenceType {
  FILE          // uploaded doc/screenshot
  URL           // external link
  TEST_RESULT   // snapshot of a TestRun
  POLICY        // signed policy version
  CONFIG_EXPORT // JSON pulled from an integration
  ATTESTATION   // manual sign-off
}

enum EvidenceLinkTarget { CONTROL REQUIREMENT AUDIT_REQUEST RISK VENDOR }

enum PolicyStatus { DRAFT IN_REVIEW APPROVED ARCHIVED }

enum VendorTier { CRITICAL HIGH MEDIUM LOW }
enum VendorStatus { ACTIVE IN_REVIEW OFFBOARDED PROSPECT }
enum VendorReviewOutcome { APPROVED APPROVED_WITH_CONDITIONS REJECTED PENDING }

enum AssetType { LAPTOP SERVER MOBILE CLOUD_RESOURCE SAAS_ACCOUNT NETWORK_DEVICE }
enum DeviceCompliance { COMPLIANT NON_COMPLIANT UNKNOWN }

enum EmployeeStatus { ACTIVE ONBOARDING OFFBOARDING TERMINATED }

enum AccessReviewStatus { NOT_STARTED IN_PROGRESS COMPLETED OVERDUE }
enum AccessDecision { KEEP REVOKE MODIFY PENDING }

enum AuditType { SOC2_TYPE1 SOC2_TYPE2 GDPR_ASSESSMENT INTERNAL }
enum AuditStatus { PLANNING FIELDWORK IN_REVIEW COMPLETED }
enum AuditRequestStatus { OPEN SUBMITTED ACCEPTED REJECTED }

enum RiskStatus { IDENTIFIED ASSESSED TREATED ACCEPTED CLOSED }
enum RiskTreatmentType { MITIGATE ACCEPT TRANSFER AVOID }

enum TaskStatus { TODO IN_PROGRESS BLOCKED DONE }
enum TaskPriority { LOW MEDIUM HIGH URGENT }

enum EntityType {  // for generic Task / Comment / AuditLog references
  CONTROL TEST EVIDENCE POLICY VENDOR ASSET EMPLOYEE
  ACCESS_REVIEW AUDIT AUDIT_REQUEST RISK INTEGRATION
}

// ===================== TENANCY & AUTH =====================

model Organization {
  id            String   @id @default(cuid())
  name          String
  slug          String   @unique
  domain        String?           // primary email domain for auto-join
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  users          User[]
  frameworks     OrgFramework[]
  controls       Control[]
  tests          Test[]
  integrations   Integration[]
  evidence       Evidence[]
  policies       Policy[]
  vendors        Vendor[]
  assets         Asset[]
  employees      Employee[]
  accessReviews  AccessReview[]
  audits         Audit[]
  risks          Risk[]
  tasks          Task[]
  auditLogs      AuditLog[]
}

// Auth.js (NextAuth v5) standard models, scoped by org via User.orgId
model User {
  id            String    @id @default(cuid())
  orgId         String
  org           Organization @relation(fields: [orgId], references: [id])
  name          String?
  email         String    @unique
  emailVerified DateTime?
  image         String?
  hashedPassword String?            // credentials provider
  role          Role      @default(EMPLOYEE)
  employee      Employee?           // optional link to HR record
  createdAt     DateTime  @default(now())

  accounts      Account[]
  sessions      Session[]
  ownedControls Control[] @relation("ControlOwner")
  assignedTasks Task[]    @relation("TaskAssignee")

  @@index([orgId])
}

model Account {            // OAuth provider accounts (Auth.js)
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?
  session_state     String?
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime
  @@unique([identifier, token])
}

// ===================== FRAMEWORKS & CONTROLS =====================

model Framework {
  id           String       @id @default(cuid())
  key          FrameworkKey @unique
  name         String       // "SOC 2", "GDPR"
  version      String       // "TSC 2017 (rev. 2022)", "EU 2016/679"
  description  String?
  requirements Requirement[]
  orgs         OrgFramework[]
}

// Per-tenant enrollment in a framework (which categories are in scope)
model OrgFramework {
  id           String   @id @default(cuid())
  orgId        String
  org          Organization @relation(fields: [orgId], references: [id])
  frameworkId  String
  framework    Framework    @relation(fields: [frameworkId], references: [id])
  inScopeCategories RequirementCategory[]
  targetDate   DateTime?
  @@unique([orgId, frameworkId])
}

model Requirement {
  id           String   @id @default(cuid())
  frameworkId  String
  framework    Framework @relation(fields: [frameworkId], references: [id])
  code         String   // "CC6.1", "Art. 32", "A1.2"
  title        String
  description  String   @db.Text
  category     RequirementCategory
  section      String?  // "Logical & Physical Access Controls" / "Security of processing"
  controls     ControlRequirement[]
  evidenceLinks EvidenceLink[]
  @@unique([frameworkId, code])
}

model Control {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  code        String   // "OV-AC-01"
  name        String
  description String   @db.Text
  category    ControlCategory
  status      ControlStatus @default(PENDING)
  ownerId     String?
  owner       User?    @relation("ControlOwner", fields: [ownerId], references: [id])
  isAutomated Boolean  @default(false) // satisfied by tests vs manual
  lastEvaluatedAt DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  requirements ControlRequirement[]
  tests        ControlTest[]
  policies     PolicyControl[]
  evidenceLinks EvidenceLink[]
  tasks        Task[]
  @@unique([orgId, code])
  @@index([orgId, status])
}

// M:N Control <-> Requirement (cross-framework mapping)
model ControlRequirement {
  id            String   @id @default(cuid())
  controlId     String
  control       Control     @relation(fields: [controlId], references: [id], onDelete: Cascade)
  requirementId String
  requirement   Requirement @relation(fields: [requirementId], references: [id], onDelete: Cascade)
  @@unique([controlId, requirementId])
}

// ===================== MONITORING / TESTS =====================

model Integration {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  provider    IntegrationProvider
  status      IntegrationStatus @default(PENDING)
  config      Json     // non-secret config; secrets stored encrypted/in vault
  lastSyncedAt DateTime?
  connections IntegrationConnection[]
  tests       Test[]
  @@unique([orgId, provider])
}

model IntegrationConnection {
  id            String   @id @default(cuid())
  integrationId String
  integration   Integration @relation(fields: [integrationId], references: [id], onDelete: Cascade)
  externalId    String   // account id / org id at provider
  label         String?
  metadata      Json?
}

model Test {
  id            String   @id @default(cuid())
  orgId         String
  org           Organization @relation(fields: [orgId], references: [id])
  key           String   // "aws.s3.public-access-blocked"
  name          String
  description   String?
  severity      TestSeverity @default(MEDIUM)
  integrationId String?
  integration   Integration? @relation(fields: [integrationId], references: [id])
  schedule      String   @default("0 */6 * * *") // cron expr; null => manual
  enabled       Boolean  @default(true)
  lastRunStatus TestRunStatus?
  lastRunAt     DateTime?
  controls      ControlTest[]
  runs          TestRun[]
  @@unique([orgId, key])
  @@index([orgId, enabled])
}

model ControlTest {
  id        String  @id @default(cuid())
  controlId String
  control   Control @relation(fields: [controlId], references: [id], onDelete: Cascade)
  testId    String
  test      Test    @relation(fields: [testId], references: [id], onDelete: Cascade)
  @@unique([controlId, testId])
}

model TestRun {
  id          String   @id @default(cuid())
  testId      String
  test        Test     @relation(fields: [testId], references: [id], onDelete: Cascade)
  status      TestRunStatus
  startedAt   DateTime @default(now())
  finishedAt  DateTime?
  resultData  Json?    // raw findings (resources passing/failing)
  message     String?
  evidenceId  String?  // optional snapshot evidence
  @@index([testId, startedAt])
}

// ===================== EVIDENCE =====================

model Evidence {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  type        EvidenceType
  title       String
  description String?
  fileUrl     String?  // object-store key (S3/R2)
  externalUrl String?
  collectedAt DateTime @default(now())
  expiresAt   DateTime? // freshness window (e.g. evidence valid 90/365 days)
  collectedById String?
  metadata    Json?
  links       EvidenceLink[]
  @@index([orgId, type])
}

// Polymorphic link: one evidence -> many targets
model EvidenceLink {
  id            String   @id @default(cuid())
  evidenceId    String
  evidence      Evidence @relation(fields: [evidenceId], references: [id], onDelete: Cascade)
  targetType    EvidenceLinkTarget
  controlId     String?
  control       Control?     @relation(fields: [controlId], references: [id])
  requirementId String?
  requirement   Requirement? @relation(fields: [requirementId], references: [id])
  auditRequestId String?
  auditRequest  AuditRequest? @relation(fields: [auditRequestId], references: [id])
  @@index([evidenceId])
  @@index([controlId])
}

// ===================== POLICIES =====================

model Policy {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  name        String   // "Information Security Policy"
  slug        String
  status      PolicyStatus @default(DRAFT)
  ownerId     String?
  reviewCadenceMonths Int @default(12)
  nextReviewAt DateTime?
  versions    PolicyVersion[]
  controls    PolicyControl[]
  @@unique([orgId, slug])
}

model PolicyVersion {
  id          String   @id @default(cuid())
  policyId    String
  policy      Policy   @relation(fields: [policyId], references: [id], onDelete: Cascade)
  version     Int
  content     String   @db.Text  // markdown
  publishedAt DateTime?
  acceptances PolicyAcceptance[]
  @@unique([policyId, version])
}

model PolicyAcceptance {
  id              String   @id @default(cuid())
  policyVersionId String
  policyVersion   PolicyVersion @relation(fields: [policyVersionId], references: [id], onDelete: Cascade)
  employeeId      String
  employee        Employee @relation(fields: [employeeId], references: [id])
  acceptedAt      DateTime @default(now())
  @@unique([policyVersionId, employeeId])
}

model PolicyControl {
  id        String  @id @default(cuid())
  policyId  String
  policy    Policy  @relation(fields: [policyId], references: [id], onDelete: Cascade)
  controlId String
  control   Control @relation(fields: [controlId], references: [id], onDelete: Cascade)
  @@unique([policyId, controlId])
}

// ===================== VENDORS (TPRM) =====================

model Vendor {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  name        String
  url         String?
  tier        VendorTier @default(MEDIUM)
  status      VendorStatus @default(PROSPECT)
  dataAccess  String?  // what data they touch (PII, none, ...)
  hasDPA      Boolean  @default(false)  // GDPR Art. 28
  hasSubprocessors Boolean @default(false)
  ownerId     String?
  reviews     VendorReview[]
  @@index([orgId, status])
}

model VendorReview {
  id         String   @id @default(cuid())
  vendorId   String
  vendor     Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)
  reviewedAt DateTime @default(now())
  outcome    VendorReviewOutcome @default(PENDING)
  riskNotes  String?
  nextReviewAt DateTime?
}

// ===================== ASSETS / DEVICES =====================

model Asset {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  type        AssetType
  name        String
  identifier  String?  // serial / ARN / instance id
  ownerEmployeeId String?
  ownerEmployee Employee? @relation(fields: [ownerEmployeeId], references: [id])
  metadata    Json?
  device      Device?
  @@index([orgId, type])
}

model Device {
  id             String   @id @default(cuid())
  assetId        String   @unique
  asset          Asset    @relation(fields: [assetId], references: [id], onDelete: Cascade)
  osVersion      String?
  diskEncrypted  Boolean  @default(false)
  screenLock     Boolean  @default(false)
  antivirus      Boolean  @default(false)
  compliance     DeviceCompliance @default(UNKNOWN)
  mdmEnrolledAt  DateTime?
  lastCheckIn    DateTime?
}

// ===================== PEOPLE / HR =====================

model Employee {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  userId      String?  @unique
  user        User?    @relation(fields: [userId], references: [id])
  fullName    String
  email       String
  title       String?
  department  String?
  status      EmployeeStatus @default(ONBOARDING)
  startDate   DateTime?
  endDate     DateTime?
  backgroundCheckAt DateTime?
  assets      Asset[]
  acceptances PolicyAcceptance[]
  onboarding  OnboardingTask[]
  accessGrants AccessGrant[]
  @@index([orgId, status])
}

model OnboardingTask {
  id         String   @id @default(cuid())
  employeeId String
  employee   Employee @relation(fields: [employeeId], references: [id], onDelete: Cascade)
  label      String
  completed  Boolean  @default(false)
  completedAt DateTime?
}

// ===================== ACCESS REVIEWS =====================

model AccessReview {
  id         String   @id @default(cuid())
  orgId      String
  org        Organization @relation(fields: [orgId], references: [id])
  name       String   // "Q3 2026 Production Access Review"
  status     AccessReviewStatus @default(NOT_STARTED)
  dueDate    DateTime?
  startedAt  DateTime?
  completedAt DateTime?
  items      AccessReviewItem[]
  @@index([orgId, status])
}

model AccessReviewItem {
  id             String   @id @default(cuid())
  accessReviewId String
  accessReview   AccessReview @relation(fields: [accessReviewId], references: [id], onDelete: Cascade)
  accessGrantId  String
  accessGrant    AccessGrant @relation(fields: [accessGrantId], references: [id])
  decision       AccessDecision @default(PENDING)
  reviewerId     String?
  decidedAt      DateTime?
  note           String?
}

model AccessGrant {
  id          String   @id @default(cuid())
  orgId       String
  employeeId  String
  employee    Employee @relation(fields: [employeeId], references: [id])
  system      String   // "AWS prod", "GitHub org", "Postgres"
  roleOrScope String   // "AdministratorAccess", "write"
  grantedAt   DateTime @default(now())
  revokedAt   DateTime?
  reviewItems AccessReviewItem[]
  @@index([orgId, employeeId])
}

// ===================== AUDITS =====================

model Audit {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  name        String   // "SOC 2 Type II 2026"
  type        AuditType
  status      AuditStatus @default(PLANNING)
  periodStart DateTime?   // Type II observation window
  periodEnd   DateTime?
  auditFirm   String?
  requests    AuditRequest[]
  @@index([orgId, status])
}

model AuditRequest {
  id          String   @id @default(cuid())
  auditId     String
  audit       Audit    @relation(fields: [auditId], references: [id], onDelete: Cascade)
  refCode     String   // "PBC-001"
  title       String
  description String?
  status      AuditRequestStatus @default(OPEN)
  dueDate     DateTime?
  evidenceLinks EvidenceLink[]
}

// ===================== RISK =====================

model Risk {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  title       String
  description String?  @db.Text
  category    String?
  likelihood  Int      // 1-5
  impact      Int      // 1-5
  inherentScore Int    // likelihood * impact
  residualScore Int?
  status      RiskStatus @default(IDENTIFIED)
  ownerId     String?
  treatments  RiskTreatment[]
  tasks       Task[]
  @@index([orgId, status])
}

model RiskTreatment {
  id        String   @id @default(cuid())
  riskId    String
  risk      Risk     @relation(fields: [riskId], references: [id], onDelete: Cascade)
  type      RiskTreatmentType
  summary   String
  dueDate   DateTime?
}

// ===================== GENERIC: TASKS, COMMENTS, AUDIT LOG =====================

model Task {
  id          String   @id @default(cuid())
  orgId       String
  org         Organization @relation(fields: [orgId], references: [id])
  title       String
  description String?
  status      TaskStatus   @default(TODO)
  priority    TaskPriority @default(MEDIUM)
  dueDate     DateTime?
  assigneeId  String?
  assignee    User?    @relation("TaskAssignee", fields: [assigneeId], references: [id])
  // generic association
  entityType  EntityType?
  entityId    String?
  controlId   String?
  control     Control? @relation(fields: [controlId], references: [id])
  riskId      String?
  risk        Risk?    @relation(fields: [riskId], references: [id])
  createdAt   DateTime @default(now())
  @@index([orgId, status])
  @@index([entityType, entityId])
}

model AuditLog {              // append-only activity feed
  id         String   @id @default(cuid())
  orgId      String
  org        Organization @relation(fields: [orgId], references: [id])
  actorId    String?
  action     String   // "control.status_changed", "evidence.uploaded"
  entityType EntityType
  entityId   String
  diff       Json?
  createdAt  DateTime @default(now())
  @@index([orgId, createdAt])
  @@index([entityType, entityId])
}
```

### Schema notes for the build agent
- **Tenancy:** every domain row carries `orgId`. For an internal MVP you may run single-tenant, but keeping `orgId` everywhere makes multi-tenant trivial later and lets seed create one `Organization` ("Acme Inc.").
- **Derived `Control.status`:** compute from linked `TestRun`s (latest per test) + evidence freshness. Persist it (denormalized) and recompute on test runs / evidence changes via a `recomputeControlStatus(controlId)` helper, so the dashboard reads are cheap.
- **Evidence freshness:** `expiresAt` drives "stale evidence" warnings — central to SOC 2 Type II's "operated throughout the period."
- **Secrets:** `Integration.config` holds non-secret config only; OAuth tokens go in `Account` (Auth.js) or an encrypted secret store, never plaintext in `config`.
- **Soft delete:** optional `deletedAt DateTime?` on user-facing models if you want trash/restore; omitted above for brevity.

---

## 5. Recommended app folder structure

Route groups separate the authenticated app shell `(app)` from auth pages `(auth)`. Consistent with the existing `the main web app` App Router + shadcn/ui conventions.

```
open-vanta/
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── seed-data/
│       ├── frameworks.soc2.ts        # CC1.1..P8.1 requirement rows
│       ├── frameworks.gdpr.ts        # Art. 5..49 requirement rows
│       ├── controls.ts               # OV-* control library + mappings
│       ├── policies.ts               # policy templates (markdown)
│       └── tests.ts                   # test catalog (keys, schedules)
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── layout.tsx
│   │   ├── (app)/
│   │   │   ├── layout.tsx             # Sidebar + Topbar shell, session guard
│   │   │   ├── dashboard/page.tsx     # compliance score, status donut, tasks
│   │   │   ├── frameworks/
│   │   │   │   ├── page.tsx           # framework list + readiness %
│   │   │   │   └── [key]/page.tsx     # requirement coverage matrix
│   │   │   ├── controls/
│   │   │   │   ├── page.tsx           # filterable control table w/ status pills
│   │   │   │   └── [id]/page.tsx      # control detail: tests, evidence, mappings
│   │   │   ├── monitoring/
│   │   │   │   ├── page.tsx           # tests list + last run status
│   │   │   │   └── [id]/page.tsx      # test detail + run history
│   │   │   ├── policies/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx      # version history + acceptance status
│   │   │   ├── vendors/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── inventory/
│   │   │   │   ├── page.tsx           # assets + device compliance
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── people/
│   │   │   │   ├── page.tsx           # employees, onboarding, policy status
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── access-reviews/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx      # review campaign w/ keep/revoke
│   │   │   ├── audits/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx      # PBC request list + evidence linking
│   │   │   ├── risks/page.tsx         # risk register + heat map
│   │   │   └── settings/
│   │   │       ├── page.tsx
│   │   │       ├── integrations/page.tsx
│   │   │       ├── members/page.tsx   # RBAC user management (ADMIN)
│   │   │       └── organization/page.tsx
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── cron/run-tests/route.ts        # scheduled test runner
│   │   │   ├── integrations/[provider]/webhook/route.ts
│   │   │   └── evidence/upload/route.ts       # presigned upload
│   │   ├── layout.tsx                 # root: fonts, ThemeProvider, Toaster
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                        # shadcn primitives (button, card, table…)
│   │   ├── layout/                    # Sidebar, Topbar, PageHeader
│   │   ├── charts/                    # ComplianceScoreChart, StatusDonut
│   │   └── shared/                    # StatusPill, StatCard, EmptyState, DataTable
│   ├── lib/
│   │   ├── prisma.ts                  # singleton PrismaClient
│   │   ├── auth.ts                    # Auth.js config + RBAC helpers
│   │   ├── rbac.ts                    # requireRole(), can() helpers
│   │   ├── compliance.ts             # recomputeControlStatus, readiness %
│   │   └── integrations/             # provider clients (aws, github, …)
│   ├── server/
│   │   ├── actions/                   # server actions (controls.ts, evidence.ts…)
│   │   └── queries/                   # read helpers (typed)
│   └── types/
├── .env.example
├── tailwind.config.ts
└── package.json
```

> Note: `src/` is optional but recommended; if you prefer matching `the main web app` exactly, drop `src/` and put `app/`, `components/`, `lib/` at the repo root.

---

## 6. Auth & RBAC

**Library:** Auth.js / NextAuth v5 (`next-auth@beta`) with `@auth/prisma-adapter`.

**Providers:**
- **Credentials** (email + bcrypt `hashedPassword`) for the internal MVP — simplest to seed/demo.
- **Google OAuth** optional (the company uses Google Workspace per the speech-lab knowledge) — auto-provision `User` when email domain matches `Organization.domain`.

**Session strategy:** JWT sessions (no DB round-trip per request); put `role` and `orgId` into the token via the `jwt` callback, expose on `session.user`.

```ts
// lib/auth.ts (sketch)
callbacks: {
  async jwt({ token, user }) {
    if (user) { token.role = user.role; token.orgId = user.orgId; }
    return token;
  },
  async session({ session, token }) {
    session.user.role = token.role;
    session.user.orgId = token.orgId;
    return session;
  },
}
```

**RBAC matrix** (enforce in server actions + route handlers, and gate UI):

| Capability | ADMIN | CONTRIBUTOR | AUDITOR | EMPLOYEE |
|---|---|---|---|---|
| View dashboard/controls | ✓ | ✓ | ✓ (read) | own tasks only |
| Edit controls / upload evidence | ✓ | ✓ | ✗ | ✗ |
| Run/configure tests & integrations | ✓ | ✓ | ✗ | ✗ |
| Manage policies | ✓ | ✓ | ✗ | accept only |
| Vendors / risks / access reviews | ✓ | ✓ | ✗ (read) | ✗ |
| Audit workspace (PBC, evidence export) | ✓ | ✓ | ✓ (read + comment) | ✗ |
| Manage members / org settings | ✓ | ✗ | ✗ | ✗ |

**Enforcement helpers** (`lib/rbac.ts`): `requireRole(session, [ADMIN, CONTRIBUTOR])` throws/redirects; `can(session, 'control:write')` for fine-grained checks. Protect route groups with `middleware.ts` (redirect unauthenticated to `/login`) and re-check in each server action (never trust the client). The `AUDITOR` role is read-only org-wide + comment in audit workspace — important for giving an external auditor scoped access without leaking write paths.

---

## 7. Seeding framework / control / policy data

`prisma/seed.ts` runs `prisma db seed` and is **idempotent** (`upsert` on natural keys like `Requirement.frameworkId+code`, `Control.orgId+code`). Order:

1. **Organization** "Acme Inc." (+ a default ADMIN user with hashed password for demo login).
2. **Frameworks** SOC2 + GDPR, then their **Requirements** from `seed-data/frameworks.*.ts` (all CC/A/C/PI/P criteria; all GDPR articles listed in §3).
3. **OrgFramework** enrollment (SOC2 SECURITY in scope; GDPR enabled).
4. **Controls** (`OV-*`) from `seed-data/controls.ts`, each with its `ControlRequirement` mappings to SOC 2 + GDPR codes.
5. **Tests** from `seed-data/tests.ts` (keys, severities, cron schedules) and `ControlTest` links.
6. **Policies** from `seed-data/policies.ts` — standard SOC 2 policy set (see below) with an initial `PolicyVersion`.
7. Optional **demo data**: sample employees, a vendor or two, an open access review, an in-flight `Audit` (SOC2_TYPE2) with a few `AuditRequest`s, and seeded `TestRun`s so the dashboard isn't empty.

**Standard policy set to seed** (maps to SOC 2 CC1–CC9): Information Security Policy, Acceptable Use Policy, Access Control Policy, Change Management Policy, Risk Assessment Policy, Vendor Management Policy, Incident Response Policy, Business Continuity / DR Policy, Data Classification & Handling Policy, Data Retention & Disposal Policy, Encryption / Cryptography Policy, Asset Management Policy, Software Development Lifecycle (SDLC) Policy, HR Security Policy, Privacy Policy (GDPR), Data Protection / RoPA Policy.

`package.json`: `"prisma": { "seed": "tsx prisma/seed.ts" }`.

---

## 8. Background jobs (scheduled tests)

**MVP approach — cron route handler:**
- `app/api/cron/run-tests/route.ts` (GET). Protected by `Authorization: Bearer ${CRON_SECRET}`.
- Triggered by Vercel Cron (`vercel.json` `crons`) or Cloudflare Workers Cron / Railway cron (the speech-lab repo deploys on Cloudflare Pages + Railway, so a Railway scheduled job or Cloudflare cron trigger hitting this route works).
- Logic: find `Test`s where `enabled && due(schedule, lastRunAt)`, run each via its integration client, write a `TestRun`, update `Test.lastRunStatus/At`, then `recomputeControlStatus()` for affected controls, and append `AuditLog` rows.

```ts
// app/api/cron/run-tests/route.ts (sketch)
export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`)
    return new Response('Unauthorized', { status: 401 });
  const due = await getDueTests();
  await pMap(due, runTestAndRecord, { concurrency: 5 });
  return Response.json({ ran: due.length });
}
```

**Concurrency / scale path:** for the MVP, run inline with a small concurrency limit (`p-map`). The `TestRun` table already models async runs (`status=ERROR/SKIPPED`, `startedAt/finishedAt`), so you can later swap to **pg-boss** (Postgres-backed queue — no extra infra) or **BullMQ + Redis** by having the cron route only *enqueue* and a worker process consume. Manual "Run now" buttons call the same `runTest()` via a server action.

**Recommended cron cadence:** continuous-monitoring tests every 6h (`0 */6 * * *`); evidence-freshness/expiry sweep daily; policy review + access-review due reminders daily.

---

## 9. API design (Route Handlers vs Server Actions)

- **Server Actions (default for mutations):** all form submissions and in-app writes — create/edit control, upload evidence, accept policy, make access-review decision, run test now. Co-locate in `src/server/actions/*`. Use `revalidatePath`/`revalidateTag` after writes. Validate input with **Zod**; enforce RBAC at the top of every action.
- **Route Handlers (`app/api/**`):** only for (a) Auth.js, (b) cron, (c) inbound integration webhooks, (d) presigned upload URLs / file streaming, (e) any future external/programmatic API. Keep these stateless and secret-protected.
- **Reads:** React Server Components query Prisma directly via typed helpers in `src/server/queries/*` — no REST layer needed for the UI.
- **Validation & errors:** shared Zod schemas in `src/types`; return `{ ok, error }` shaped results from actions; surface via toasts.

---

## 10. Design system direction

Match `the main web app`: Tailwind + shadcn/ui primitives, OKLCH design tokens, clean and professional.

**Layout:** fixed **left sidebar** (~240px) with grouped nav (Overview · Compliance: Frameworks/Controls/Monitoring/Policies · Operations: Vendors/Inventory/People/Access Reviews · Audits · Risks · Settings), collapsible on mobile. Content area: sticky **Topbar** (page title, org switcher, user menu, global search) over a scrollable main with a max-width container.

**Core components to build first:**
- `StatusPill` — colored badge driven by `ControlStatus`/`TestRunStatus`/etc. Green=passing, red=failing, amber=at-risk, slate=pending, gray=N/A. One mapping function, reused everywhere.
- `StatCard` — KPI tiles (Compliance score %, Controls passing, Tests failing, Evidence expiring).
- `DataTable` — sortable/filterable table (controls, tests, vendors, employees) with column-level status pills and row links.
- `EmptyState`, `PageHeader`, `Breadcrumbs`.

**Charts** (use `recharts`, already common with shadcn):
- **ComplianceScoreChart** — line/area of overall readiness % over time (great for the Type II story).
- **StatusDonut** — control status distribution on the dashboard and per-framework.
- **RiskHeatMap** — 5×5 likelihood×impact grid on the risks page.

**Tokens / theme:** reuse the speech-lab OKLCH token approach; semantic colors for status (`--status-pass`, `--status-fail`, `--status-warn`). Support light/dark via `next-themes`. Keep it spacious, neutral grays, one accent (the company brand), rounded-lg cards, subtle borders — production-grade and calm, not flashy.

**Compliance score formula** (for the dashboard): `readiness% = passingControls / applicableControls` per framework, weighted by requirement coverage; show per-framework and overall. Define in `lib/compliance.ts` so UI and API agree.

---

## 11. Cross-cutting concerns / build checklist

- **Env:** `DATABASE_URL`, `NEXTAUTH_SECRET`/`AUTH_SECRET`, `AUTH_URL`, `CRON_SECRET`, object-store creds (`R2_*`/`S3_*`), per-integration secrets. Provide `.env.example`.
- **Prisma client singleton** (`lib/prisma.ts`) to avoid hot-reload connection storms.
- **Migrations:** `prisma migrate dev` in dev; `prisma migrate deploy` in CI/CD.
- **Object storage** for evidence files: Cloudflare R2 or S3 via presigned PUT (route handler), store only the key in `Evidence.fileUrl`.
- **Audit trail:** write `AuditLog` on every state-changing action — auditors expect immutable history; this also feeds the activity feed UI.
- **Multi-tenant guard:** a `withOrg(session)` query wrapper that injects `orgId` into every Prisma `where` to prevent cross-tenant reads, even if you launch single-tenant.
- **Testing/lint:** match repo conventions (ESLint, `tsc --noEmit`, Prettier). Add a `seed` smoke test that asserts framework/requirement/control counts.

---

## 12. Sources

- AICPA Trust Services Criteria (TSP §100, 2017 / 2022 points of focus): https://www.aicpa-cima.com/resources/download/trust-services-criteria
- AICPA SOC 2 overview: https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2
- GDPR full text (Regulation (EU) 2016/679), EUR-Lex: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- GDPR articles index: https://gdpr-info.eu/
- Next.js App Router docs: https://nextjs.org/docs/app
- Server Actions: https://nextjs.org/docs/app/building-your-application/data-fetching/server-actions-and-mutations
- Auth.js (NextAuth v5) + Prisma adapter: https://authjs.dev/ , https://authjs.dev/getting-started/adapters/prisma
- Prisma schema reference: https://www.prisma.io/docs/orm/prisma-schema
- Vercel Cron Jobs: https://vercel.com/docs/cron-jobs
- pg-boss (Postgres queue): https://github.com/timgit/pg-boss
- shadcn/ui: https://ui.shadcn.com/ ; Recharts: https://recharts.org/
```
