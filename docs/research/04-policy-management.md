# OpenVanta — Policy Management for SOC 2 / GDPR Programs

**Research report — implementation-ready**
Prepared for the OpenVanta build (Next.js 14 App Router + TypeScript + Tailwind + PostgreSQL/Prisma).
Scope of this report: the **Policy Management** module — the policy library, policy lifecycle, employee acknowledgement workflow, the data model, and a seedable starter template library, plus mappings to SOC 2 controls and GDPR articles.

---

## 0. Executive summary

A SOC 2 / GDPR program is, in large part, a **documented-and-attested control environment**. Auditors expect (a) a complete set of written policies covering the Trust Services Criteria, (b) evidence each policy is **owned, reviewed at least annually, version-controlled, and formally approved by management**, and (c) evidence that **every in-scope employee/contractor has read and acknowledged** the policies relevant to them, on hire and on each material change. The Policy Management module must therefore model not just policy *documents* but the **governance metadata and the human attestation trail** around them.

The three pillars this module must deliver:

1. **A policy library** — ~22–28 canonical policies (full list in §1) each mapped to one or more SOC 2 Common Criteria and, where relevant, GDPR articles.
2. **A policy lifecycle** — `DRAFT → IN_REVIEW → APPROVED → PUBLISHED → (scheduled) UNDER_REVIEW → … → ARCHIVED`, with immutable versioning and a captured approval record (who/when/what version).
3. **An acknowledgement workflow** — assignment of published policies to people/groups, capture of signed acknowledgements with timestamp/IP/version hash, automated reminders, and an exportable audit trail for auditors.

Why it matters to auditors: SOC 2 (AICPA TSC 2017, rev. 2022) **CC5.3** requires the entity to deploy control activities *through policies that establish what is expected and procedures that put policies into action*; **CC1.x** ties policy to governance/tone-at-the-top; **CC2.2/CC2.3** require internal & external communication of policy. GDPR **Art. 5(2) (accountability)** and **Art. 24** require demonstrable documented measures; **Art. 30** records of processing; **Art. 32** security policy; **Art. 13–14** the external privacy notice.

---

## 1. The standard SOC 2 / GDPR policy library

Below is the canonical set. "Tier" indicates how universally auditors expect it: **Core** = expected in essentially every SOC 2 report; **Standard** = expected for most SaaS orgs; **Conditional** = required when the condition applies (e.g., BYOD only if employees use personal devices). Each row lists primary SOC 2 criteria and GDPR articles it satisfies; full control mapping is in §5.

| # | Policy | Tier | Must cover (summary) | Primary SOC 2 | GDPR |
|---|--------|------|----------------------|---------------|------|
| 1 | **Information Security Policy** (master/ISMS policy) | Core | Overarching security program charter; scope, security objectives, roles & responsibilities (CISO/security officer), management commitment, reference to all sub-policies, exceptions process, enforcement, review cadence. | CC1.1, CC1.3, CC5.3, CC2.2 | Art. 24, 32 |
| 2 | **Acceptable Use Policy (AUP)** | Core | Permitted/prohibited use of company systems, email, internet, AI tools; personal use limits; monitoring notice; data handling on company assets; consequences. | CC1.1, CC2.2, CC6.1 | Art. 32 |
| 3 | **Access Control Policy** (incl. Identity & Access Mgmt) | Core | Least privilege, RBAC, provisioning/deprovisioning, periodic access reviews, privileged access, MFA, password/authentication requirements, segregation of duties, joiner/mover/leaver. | CC6.1, CC6.2, CC6.3 | Art. 32(1)(b) |
| 4 | **Password / Authentication Policy** (often folded into Access Control) | Standard | Min length/complexity, rotation/expiry stance, MFA mandate, password manager, secrets handling, lockout, reuse prohibition. | CC6.1 | Art. 32 |
| 5 | **Change Management Policy** | Core | SDLC change process, change request/approval, testing, segregation of dev/prod, rollback, emergency changes, infrastructure-as-code change control, peer review. | CC8.1, CC6.8 | Art. 32 |
| 6 | **Secure Software Development Policy (SDLC)** | Standard | Secure coding standards (OWASP), code review, dependency/SCA scanning, SAST/DAST, secrets scanning, threat modeling, separation of environments, test data handling. | CC8.1, CC7.1 | Art. 25 (privacy by design) |
| 7 | **Incident Response Plan / Policy** | Core | Incident definition & severity tiers, IR roles (IRT), detection→triage→containment→eradication→recovery→post-mortem, escalation, communications, evidence preservation, **breach notification timelines**. | CC7.2, CC7.3, CC7.4, CC7.5, CC2.3 | Art. 33 (72h supervisory authority), Art. 34 (data subject) |
| 8 | **Business Continuity & Disaster Recovery Policy (BC/DR)** | Core | BIA, RTO/RPO targets, backup strategy, failover, DR testing cadence, crisis communication, continuity of operations, pandemic/remote contingency. | A1.1, A1.2, A1.3, CC7.5 | Art. 32(1)(c) availability/resilience |
| 9 | **Risk Assessment & Risk Management Policy** | Core | Risk methodology (likelihood×impact), risk register, treatment options, risk appetite, annual + triggered assessments, fraud risk, vendor risk linkage. | CC3.1, CC3.2, CC3.3, CC3.4, CC9.1 | Art. 24, 32, 35 (DPIA) |
| 10 | **Vendor / Third-Party Risk Management Policy** | Core | Vendor inventory, due diligence/tiering, security review (SOC 2/ISO), contracts/DPAs, ongoing monitoring, offboarding, subprocessor management. | CC9.2, CC3.x | Art. 28 (processors), Art. 44–49 (transfers) |
| 10b | **Subprocessor / Data Processing Policy** (privacy-specific) | Conditional (controller/processor) | Subprocessor list, DPAs, SCCs, transfer mechanisms, customer notice of changes. | CC9.2 | Art. 28, 44–49 |
| 11 | **Data Classification & Handling Policy** | Core | Classification tiers (e.g., Public/Internal/Confidential/Restricted), labeling, handling rules per tier, PII/special-category data treatment. | CC6.1, CC6.7, C1.1 | Art. 5, 9, 25, 32 |
| 12 | **Data Retention & Disposal Policy** | Core | Retention schedules by data type, legal holds, secure deletion/destruction (media sanitization NIST 800-88), backups expiry, certificate of destruction. | C1.2, CC6.5, P4.2 (privacy) | Art. 5(1)(e) storage limitation, Art. 17 erasure |
| 13 | **Encryption / Cryptography Policy** | Core | Encryption at rest & in transit (TLS 1.2+/AES-256), key management lifecycle, approved algorithms, certificate management, key rotation, prohibited ciphers. | CC6.1, CC6.7 | Art. 32(1)(a) |
| 14 | **Asset Management Policy** | Standard | Asset inventory (hardware/software/cloud/data), ownership, lifecycle, acceptable disposal, endpoint controls, configuration baselines, asset return on offboarding. | CC6.1, CC6.7, CC3.2 | Art. 32 |
| 15 | **Vulnerability & Patch Management Policy** | Standard | Scanning cadence, severity-based SLAs for remediation, pen testing, patch windows, exception handling. | CC7.1, CC7.2 | Art. 32 |
| 16 | **Logging & Monitoring Policy** | Standard | What is logged, log retention, centralized logging/SIEM, alerting, log integrity/tamper protection, review cadence. | CC7.1, CC7.2, CC7.3 | Art. 32 |
| 17 | **Physical & Environmental Security Policy** | Standard (Conditional if fully cloud) | Facility access, visitor mgmt, badge controls, clean desk, environmental controls; for cloud-only, reliance on data-center SOC 2 (carve-out/inclusive). | CC6.4, CC6.5 | Art. 32 |
| 18 | **Human Resources / Personnel Security Policy** | Core | Background checks, onboarding security, confidentiality/NDA, role-based training, disciplinary process, **offboarding/termination** access revocation. | CC1.4, CC1.5, CC6.2, CC6.3 | Art. 32(4) |
| 19 | **Security Awareness & Training Policy** | Standard | Mandatory onboarding + annual training, phishing simulation, role-specific training (devs, privacy), tracking/completion. | CC1.4, CC2.2 | Art. 39 (DPO training duties) |
| 20 | **Acceptable Encryption / Mobile Device & BYOD Policy** | Conditional (BYOD used) | MDM enrollment, device encryption, remote wipe, minimum OS, separation of corp/personal data, lost device reporting. | CC6.1, CC6.7 | Art. 32 |
| 21 | **Remote Work / Teleworking Policy** | Conditional (remote staff) | Secure home network, VPN, physical security off-site, approved devices, confidentiality in public, equipment care. | CC6.1, CC6.6 | Art. 32 |
| 22 | **Code of Conduct / Ethics Policy** | Core | Ethical standards, conflicts of interest, anti-fraud, whistleblower/anonymous reporting, harassment, compliance with laws — supports tone at the top. | CC1.1, CC1.5 | — |
| 23 | **Privacy Policy (internal data protection policy)** | Core (GDPR) | How the org processes personal data internally: lawful bases, data minimization, DSAR handling, retention, roles (DPO), records of processing, cross-border transfers. | CC2.3, C1.1, P-series | Art. 5, 6, 13–22, 24, 30, 35 |
| 23b | **External Privacy Notice** (website-facing) | Core (GDPR) | Identity of controller, processing purposes & legal bases, categories of data, recipients, retention, data-subject rights, contact/DPO, transfers. | — | Art. 12, 13, 14 |
| 24 | **Data Subject Rights / DSAR Policy** | Standard (GDPR) | Procedure for access/rectification/erasure/portability/objection, identity verification, 1-month response SLA, logging requests. | — | Art. 15–22 |
| 25 | **Data Breach Notification Policy** (often part of IR) | Standard (GDPR) | Breach definition, internal escalation, 72-hour supervisory authority notice, data-subject notice criteria, breach register. | CC7.4, CC7.5 | Art. 33, 34 |
| 26 | **Backup Policy** (may fold into BC/DR) | Standard | Backup frequency, scope, encryption, offsite/region redundancy, restore testing, retention. | A1.2, CC7.5 | Art. 32(1)(c) |
| 27 | **Network Security Policy** | Standard | Firewalls/segmentation, IDS/IPS, secure config, remote access, wireless, DMZ, zero-trust posture. | CC6.1, CC6.6, CC7.1 | Art. 32 |
| 28 | **Configuration / Hardening Management Policy** | Standard | Baseline configs (CIS benchmarks), hardening, drift detection, IaC, change-linked. | CC6.1, CC7.1, CC8.1 | Art. 32 |
| 29 | **Artificial Intelligence / Acceptable AI Use Policy** | Conditional (modern, relevant to the company speech AI) | Approved AI tools, data that may/may not be input, model governance, output review, IP & confidentiality. | CC1.1, CC2.2 | Art. 22 (automated decisions), 5, 25 |

**Minimum "Core" set most auditors require for a first SOC 2:** #1, 2, 3, 5, 7, 8, 9, 10, 11, 12, 13, 18, 22, 23 (+ external notice 23b for GDPR). Mature programs implement most or all of the above.

> Sources: AICPA Trust Services Criteria (2017, rev. 2022) — https://www.aicpa-cima.com/resources/download/trust-services-criteria ; GDPR full text — https://gdpr-info.eu/ ; ISO/IEC 27001:2022 Annex A (commonly used as the policy backbone) — https://www.iso.org/standard/27001 ; NIST SP 800-88 (media sanitization) — https://csrc.nist.gov/pubs/sp/800/88/r1/final ; OWASP ASVS — https://owasp.org/www-project-application-security-verification-standard/ . Vendor references for the canonical policy list: Vanta, Drata, Secureframe policy libraries.

---

## 2. Policy lifecycle

### 2.1 States

```
DRAFT ──► IN_REVIEW ──► APPROVED ──► PUBLISHED
                │                        │
                │ (changes requested)    │ (annual/triggered review due)
                ▼                        ▼
            DRAFT  ◄─────────────── UNDER_REVIEW ──► (no change) re-attest/re-approve ──► PUBLISHED
                                         │
                                         └► (superseded by new version) ──► ARCHIVED
```

`PolicyStatus` enum: `DRAFT`, `IN_REVIEW`, `APPROVED`, `PUBLISHED`, `UNDER_REVIEW`, `ARCHIVED`, `RETIRED`.

### 2.2 Lifecycle stages (what happens, who acts, what is recorded)

| Stage | Actor | Action | Recorded artifact |
|-------|-------|--------|-------------------|
| **Draft** | Policy Owner / author | Create or edit content from template; set owner, scope, applicability groups. | New `PolicyVersion` row in `DRAFT`. |
| **Review** | Reviewers (security lead, legal/privacy, dept heads) | Comment, request changes, approve-to-advance. | `PolicyReview` records (reviewer, decision, comments, timestamp). |
| **Approve** | Approver(s) — typically CISO/CEO/management; may require multiple. | Formal sign-off binding the version. | `PolicyApproval` (approver, role, decision, signature, version snapshot/hash, timestamp). |
| **Publish** | System / Policy Admin | Make active, set `effectiveDate`, trigger acknowledgement assignments to applicable population. | Version `status=PUBLISHED`; supersedes prior published version → prior becomes `ARCHIVED`. Acknowledgement campaign created. |
| **Annual Review** | Owner | On `nextReviewDate` (default = effectiveDate + 12 months), system moves to `UNDER_REVIEW` & notifies owner. Owner either re-affirms (no change → new version with same content, re-approval) or edits (new draft version). | `reviewDueDate`, `lastReviewedAt`; review audit event. |
| **Versioning** | System | Every material change creates a new immutable `PolicyVersion` (semver: major.minor). Published versions are read-only. | Append-only version history. |
| **Archive/Retire** | Policy Admin | Superseded versions auto-archive; policies no longer applicable are `RETIRED` (kept for audit history, never hard-deleted). | Retention of full history for audit (≥ audit period + retention policy). |

### 2.3 Key governance rules to enforce in code

- A policy is **PUBLISHED** only via an **APPROVED** version; you cannot publish an unapproved version.
- Published `PolicyVersion` content is **immutable** (store a `contentHash`, e.g. SHA-256, captured at approval — the same hash is stored on each acknowledgement so you can prove *what exactly* was acknowledged).
- **Annual review is mandatory** for SOC 2 — surface overdue policies on a dashboard; an overdue policy is a finding. Default cadence configurable per policy (`reviewIntervalMonths`, default 12).
- **Separation of duties**: author ≠ sole approver where feasible (configurable; record both).
- **Effective date / acknowledgement deadline**: each publish sets an `effectiveDate` and an acknowledgement `dueDate` (e.g., effective + 14 days).

---

## 3. Employee acknowledgement / acceptance workflow

### 3.1 Who must acknowledge

- **Applicability is scoped per policy**, not blanket. Model an `applicability` targeting: `ALL_EMPLOYEES`, `ALL_PERSONNEL` (incl. contractors), specific `DEPARTMENT`, `ROLE`, `GROUP`, or `LOCATION`.
  - e.g. AUP, InfoSec, Code of Conduct → all personnel; SDLC/Secure Dev → engineering; DSAR → privacy/support; Physical Security → office-based staff.
- Triggers requiring acknowledgement: **on hire/onboarding**, **on publish of a new policy**, **on each new major version**, and **annually** (re-attestation) for designated policies.

### 3.2 Workflow

```
PUBLISH policy v(n)
  └─► create Acknowledgement assignments for every person matching applicability
        ├─ assignment.status = PENDING, dueDate set
        ├─ notification (email/Slack/in-app) sent
        ├─ reminders on schedule (e.g., T-7, T-1, overdue daily/weekly) until ACKNOWLEDGED
        └─ person opens policy, scrolls/reads, clicks "I acknowledge", optional typed-name e-signature
              └─► Acknowledgement record written: userId, policyVersionId, contentHash,
                  acknowledgedAt, ipAddress, userAgent, method (CLICKWRAP|ESIGN|SSO)
```

### 3.3 What the acknowledgement record must capture (audit-grade)

- `userId`, full name & email snapshot (people change), `policyId`, `policyVersionId`, `versionLabel`, **`contentHash`** of the exact version, `acknowledgedAt` (UTC), `ipAddress`, `userAgent`, `acknowledgementMethod`, optional `signatureText` (typed name) / `attestationStatement`.
- Status lifecycle: `PENDING → ACKNOWLEDGED` (or `EXPIRED` / `WAIVED` with reason + approver, or `SUPERSEDED` when a new version reassigns).

### 3.4 Reminders & escalation

- Configurable reminder cadence; escalate to manager after due date; surface non-compliant users to admins.
- Onboarding integration: new-hire automatically assigned the full "all personnel" pack via HRIS/SSO event (joiner workflow).
- Offboarding: stop reminders, retain historical acknowledgements.

### 3.5 Reporting / audit export

- **Coverage report**: % of in-scope population acknowledged per policy/version (the artifact auditors sample).
- **Per-user attestation history** and **per-policy acknowledgement roster**, exportable CSV/PDF for the audit evidence request. This directly supports CC2.2/CC2.3 (communication) and CC1.x.

---

## 4. Data model (PostgreSQL / Prisma-oriented)

Below are the proposed entities. Types are PostgreSQL/Prisma-flavored. `cuid`/`uuid` PKs, `createdAt`/`updatedAt` timestamps assumed on all tables.

### 4.1 Enums

```
enum PolicyStatus      { DRAFT IN_REVIEW APPROVED PUBLISHED UNDER_REVIEW ARCHIVED RETIRED }
enum PolicyCategory    { SECURITY PRIVACY HR OPERATIONS GOVERNANCE DEVELOPMENT }
enum ApprovalDecision  { APPROVED REJECTED CHANGES_REQUESTED }
enum ReviewDecision    { APPROVE REQUEST_CHANGES COMMENT }
enum AckStatus         { PENDING ACKNOWLEDGED EXPIRED WAIVED SUPERSEDED }
enum AckMethod         { CLICKWRAP ESIGN SSO_ATTEST }
enum ApplicabilityType { ALL_PERSONNEL ALL_EMPLOYEES DEPARTMENT ROLE GROUP LOCATION }
```

### 4.2 Tables

**Policy** — the logical policy (stable identity across versions)
```
id                 String   @id
tenantId           String          -- multi-tenant
slug               String          -- e.g. "information-security-policy"
title              String
category           PolicyCategory
description        String?
ownerId            String          -> User (accountable owner)
status             PolicyStatus    -- denormalized current status
currentVersionId   String?  @unique -> PolicyVersion (the live PUBLISHED version)
reviewIntervalMonths Int    @default(12)
nextReviewDate     DateTime?
lastReviewedAt     DateTime?
templateKey        String?         -- which seed template it derives from
isRequired         Boolean  @default(true)
createdAt updatedAt
@@unique([tenantId, slug])
```

**PolicyVersion** — immutable once approved/published
```
id              String   @id
policyId        String          -> Policy
versionLabel    String          -- semver "1.0", "1.1", "2.0"
versionNumber   Int             -- monotonic for ordering
status          PolicyStatus
content         String          -- markdown/rich text body
contentHash     String          -- SHA-256 of content at approval (proof of exact text)
changeSummary   String?         -- what changed vs prior version
authorId        String          -> User
effectiveDate   DateTime?
publishedAt     DateTime?
supersedesId    String?         -> PolicyVersion (prior)
createdAt
@@unique([policyId, versionNumber])
```

**PolicyReview** — review-stage decisions/comments
```
id              String @id
policyVersionId String -> PolicyVersion
reviewerId      String -> User
decision        ReviewDecision
comments        String?
reviewedAt      DateTime
```

**PolicyApproval** — formal sign-off binding a version
```
id              String @id
policyVersionId String -> PolicyVersion
approverId      String -> User
approverRole    String          -- "CISO", "CEO"
decision        ApprovalDecision
signatureText   String?         -- typed name / e-sign
contentHash     String          -- hash approved (must match version)
approvedAt      DateTime
@@index([policyVersionId])
```

**PolicyAssignment** (acknowledgement campaign target) — who owes an ack for a version
```
id              String @id
policyVersionId String -> PolicyVersion
userId          String -> User
status          AckStatus @default(PENDING)
assignedAt      DateTime
dueDate         DateTime?
lastRemindedAt  DateTime?
reminderCount   Int @default(0)
@@unique([policyVersionId, userId])
@@index([userId, status])
```

**PolicyAcknowledgement** — the audit-grade attestation record
```
id              String @id
assignmentId    String? -> PolicyAssignment
policyVersionId String  -> PolicyVersion
userId          String  -> User
userNameSnapshot  String
userEmailSnapshot String
contentHash     String          -- exact version acknowledged
versionLabel    String
method          AckMethod
signatureText   String?
acknowledgedAt  DateTime
ipAddress       String?
userAgent       String?
@@index([policyVersionId]) @@index([userId])
```

**PolicyApplicability** — scoping rules (who a policy applies to)
```
id           String @id
policyId     String -> Policy
type         ApplicabilityType
targetValue  String?   -- department/role/group/location id or name; null for ALL_*
```

**PolicyControlMapping** — link policies to SOC 2 controls (and frameworks)
```
id          String @id
policyId     String -> Policy
controlId    String -> Control   -- references the Control library (other agent's domain)
framework    String              -- "SOC2" | "GDPR" | "ISO27001"
criteriaRef  String              -- "CC5.3", "Art.32", "A.5.1"
```

**Relationships:** `Policy 1—* PolicyVersion`; `PolicyVersion 1—* PolicyReview / PolicyApproval / PolicyAssignment / PolicyAcknowledgement`; `Policy 1—* PolicyApplicability`; `Policy *—* Control` via `PolicyControlMapping`. All deletes are soft (status `RETIRED`/`ARCHIVED`) — never hard-delete acknowledgement or approval evidence.

---

## 5. Policy ↔ SOC 2 control mapping

SOC 2 Common Criteria (2017 TSC, rev. 2022). **CC5.3 is the linchpin** — it explicitly requires control deployment *via policies*. The full Common Criteria series:

- **CC1.x — Control Environment** (CC1.1 integrity/ethics, CC1.2 board oversight, CC1.3 structure/authority, CC1.4 competence, CC1.5 accountability)
- **CC2.x — Communication & Information** (CC2.1 info quality, CC2.2 internal comm of policy, CC2.3 external comm)
- **CC3.x — Risk Assessment** (CC3.1 objectives, CC3.2 identify risk, CC3.3 fraud risk, CC3.4 change)
- **CC4.x — Monitoring Activities** (CC4.1 ongoing eval, CC4.2 deficiency comm)
- **CC5.x — Control Activities** (CC5.1 selection, CC5.2 technology, **CC5.3 policy deployment**)
- **CC6.x — Logical & Physical Access** (CC6.1 access controls, CC6.2 registration/auth, CC6.3 access modification/removal, CC6.4 physical, CC6.5 disposal, CC6.6 boundary, CC6.7 transmission/encryption, CC6.8 malicious software)
- **CC7.x — System Operations** (CC7.1 vulnerability detection, CC7.2 monitoring/anomalies, CC7.3 incident evaluation, CC7.4 incident response, CC7.5 recovery)
- **CC8.x — Change Management** (CC8.1)
- **CC9.x — Risk Mitigation** (CC9.1 risk mitigation, CC9.2 vendor/business partner)
- **Availability (A1.1–A1.3)**, **Confidentiality (C1.1–C1.2)**, **Processing Integrity (PI1.x)**, **Privacy (P1–P8)** — for the additional categories in scope.

**Mapping table (policy → criteria):**

| Policy | SOC 2 criteria | GDPR articles |
|--------|----------------|---------------|
| Information Security Policy | CC1.1, CC1.3, CC2.2, CC5.3 | 24, 32 |
| Acceptable Use | CC1.1, CC2.2, CC6.1 | 32 |
| Access Control / IAM | CC6.1, CC6.2, CC6.3 | 32(1)(b) |
| Password/Authentication | CC6.1 | 32 |
| Change Management | CC8.1, CC6.8 | 32 |
| Secure Development (SDLC) | CC8.1, CC7.1 | 25 |
| Incident Response | CC7.2, CC7.3, CC7.4, CC7.5, CC2.3 | 33, 34 |
| Business Continuity/DR | A1.1, A1.2, A1.3, CC7.5 | 32(1)(c) |
| Risk Assessment/Mgmt | CC3.1, CC3.2, CC3.3, CC3.4, CC9.1 | 24, 32, 35 |
| Vendor/Third-Party Risk | CC9.2 | 28, 44–49 |
| Data Classification | CC6.1, CC6.7, C1.1 | 5, 9, 25, 32 |
| Data Retention & Disposal | C1.2, CC6.5 | 5(1)(e), 17 |
| Encryption/Cryptography | CC6.1, CC6.7 | 32(1)(a) |
| Asset Management | CC6.1, CC6.7, CC3.2 | 32 |
| Vulnerability & Patch Mgmt | CC7.1, CC7.2 | 32 |
| Logging & Monitoring | CC7.1, CC7.2, CC7.3 | 32 |
| Physical & Environmental | CC6.4, CC6.5 | 32 |
| HR/Personnel Security | CC1.4, CC1.5, CC6.2, CC6.3 | 32(4) |
| Security Awareness & Training | CC1.4, CC2.2 | 39 |
| BYOD/Mobile | CC6.1, CC6.7 | 32 |
| Remote Work | CC6.1, CC6.6 | 32 |
| Code of Conduct | CC1.1, CC1.5 | — |
| Privacy Policy (internal) | CC2.3, C1.1, P1–P8 | 5, 6, 13–22, 24, 30, 35 |
| External Privacy Notice | CC2.3 | 12, 13, 14 |
| DSAR Policy | C1.1 | 15–22 |
| Data Breach Notification | CC7.4, CC7.5 | 33, 34 |
| AI Acceptable Use | CC1.1, CC2.2 | 5, 22, 25 |

---

## 6. UI screens (suggested)

1. **Policy Library / Dashboard** — table of all policies: title, category, owner, status badge, current version, last reviewed, next review (with overdue highlighting), acknowledgement coverage %. Filters by category/status/framework.
2. **Policy Detail** — rendered current version, version history sidebar, owner & approver, mapped controls/criteria chips, applicability, acknowledgement roster + coverage chart, "Edit / New version" and "Publish" actions.
3. **Policy Editor** — markdown/rich-text editor seeded from template; metadata panel (owner, category, applicability, review interval); save as draft / submit for review.
4. **Review & Approval workflow view** — reviewer queue, comment threads, approve/request-changes, approver sign-off modal with e-signature.
5. **My Policies (employee view)** — list of policies the logged-in user must acknowledge, with PENDING/ACKNOWLEDGED status and due dates; read+acknowledge flow with scroll-to-bottom gate and signature.
6. **Acknowledgement Campaign / Coverage report** — per-policy roster, who has/hasn't acknowledged, send-reminder, export CSV/PDF.
7. **Compliance/Audit export** — bundle of policies + versions + approvals + acknowledgement evidence for an audit period.
8. **Admin settings** — reminder cadence, default review interval, applicability groups, approver roles, e-sign settings.

---

## 7. Starter policy template library (seed data)

Each template below = a `templateKey`, title, category, default applicability, and a section outline ready to seed as the initial `PolicyVersion.content`. These are the canonical sections auditors expect; the build agent can render them as markdown skeletons.

> Common header block for every template: **Purpose · Scope · Roles & Responsibilities · Policy Statements · Exceptions · Enforcement · Related Documents · Definitions · Review Cadence · Version History · Approval**.

1. **`information-security-policy`** — *Information Security Policy* (SECURITY, ALL_PERSONNEL)
   Sections: Purpose & Objectives · Scope · Information Security Roles (CISO, owners, all staff) · Management Commitment · Risk Management Reference · Acceptable Use Reference · Access Control · Data Protection · Incident Management · Business Continuity · Compliance & Legal · Exceptions · Enforcement · Review · Version History · Approval.

2. **`acceptable-use-policy`** — *Acceptable Use Policy* (SECURITY, ALL_PERSONNEL)
   Purpose · Scope · General Use & Ownership · Acceptable Use · Unacceptable Use (systems/network/email) · Email & Communications · Internet & Social Media · AI Tools Use · Monitoring & Privacy · Software & Licensing · Reporting Misuse · Enforcement.

3. **`access-control-policy`** — *Access Control Policy* (SECURITY, ALL_PERSONNEL)
   Purpose · Scope · Access Principles (least privilege, need-to-know) · User Registration/Deregistration (JML) · Authentication & MFA · Password Requirements · Privileged Access · Periodic Access Reviews · Remote Access · Segregation of Duties · Logging · Enforcement.

4. **`password-authentication-policy`** — *Password & Authentication Policy* (SECURITY, ALL_PERSONNEL)
   Purpose · Scope · Password Standards · MFA Requirements · Password Managers · Secrets & API Keys · Account Lockout · Service Accounts · Prohibited Practices · Enforcement.

5. **`change-management-policy`** — *Change Management Policy* (DEVELOPMENT, ENGINEERING)
   Purpose · Scope · Change Types (standard/normal/emergency) · Request & Approval · Testing & Validation · Code Review · Environment Separation · Deployment & Rollback · Emergency Changes · Documentation · Enforcement.

6. **`secure-development-policy`** — *Secure Software Development (SDLC) Policy* (DEVELOPMENT, ENGINEERING)
   Purpose · Scope · Secure Coding Standards (OWASP) · SDLC Phases · Code Review · Dependency/SCA & Secrets Scanning · SAST/DAST · Threat Modeling · Test Data & Environments · Release Management · Enforcement.

7. **`incident-response-policy`** — *Incident Response Plan* (SECURITY, ALL_PERSONNEL + IRT detail)
   Purpose · Scope · Definitions & Severity Classification · IR Team & Roles · Phases (Prepare/Detect/Analyze/Contain/Eradicate/Recover/Post-Incident) · Escalation Matrix · Communications (internal/external) · Breach Notification (GDPR 72h) · Evidence Preservation · Lessons Learned · Testing.

8. **`business-continuity-dr-policy`** — *Business Continuity & Disaster Recovery Policy* (OPERATIONS, ALL_PERSONNEL)
   Purpose · Scope · Business Impact Analysis · RTO/RPO · Backup Strategy · DR Procedures & Failover · Crisis Communication · Roles · Testing Schedule · Plan Maintenance.

9. **`risk-assessment-policy`** — *Risk Assessment & Management Policy* (GOVERNANCE, security/management)
   Purpose · Scope · Risk Methodology (likelihood×impact) · Risk Appetite · Risk Register · Identification & Assessment · Treatment (accept/mitigate/transfer/avoid) · Fraud Risk · Monitoring & Reporting · Review Cadence.

10. **`vendor-risk-management-policy`** — *Third-Party / Vendor Risk Management Policy* (OPERATIONS, procurement/security)
    Purpose · Scope · Vendor Inventory & Tiering · Due Diligence (SOC 2/ISO review) · Contracts & DPAs · Risk Assessment · Ongoing Monitoring · Subprocessors · Offboarding.

11. **`data-classification-policy`** — *Data Classification & Handling Policy* (SECURITY, ALL_PERSONNEL)
    Purpose · Scope · Classification Tiers (Public/Internal/Confidential/Restricted) · Labeling · Handling per Tier (storage/transmission/sharing/disposal) · PII & Special Categories · Responsibilities.

12. **`data-retention-disposal-policy`** — *Data Retention & Disposal Policy* (SECURITY/PRIVACY, ALL_PERSONNEL)
    Purpose · Scope · Retention Schedule (by data type) · Legal Holds · Secure Disposal (NIST 800-88) · Backup Expiry · Certificates of Destruction · Responsibilities.

13. **`encryption-policy`** — *Encryption / Cryptography Policy* (SECURITY, ENGINEERING)
    Purpose · Scope · Approved Algorithms · Encryption at Rest · Encryption in Transit (TLS) · Key Management Lifecycle · Key Rotation · Certificate Management · Prohibited Ciphers · Exceptions.

14. **`asset-management-policy`** — *Asset Management Policy* (OPERATIONS, ALL_PERSONNEL)
    Purpose · Scope · Asset Inventory · Ownership · Acceptable Use Link · Endpoint Controls · Configuration Baselines · Asset Lifecycle · Return on Offboarding · Disposal.

15. **`vulnerability-management-policy`** — *Vulnerability & Patch Management Policy* (SECURITY, ENGINEERING/IT)
    Purpose · Scope · Scanning Cadence · Severity Ratings & Remediation SLAs · Patch Management · Penetration Testing · Exception Handling · Reporting.

16. **`logging-monitoring-policy`** — *Logging & Monitoring Policy* (SECURITY, ENGINEERING/IT)
    Purpose · Scope · Events to Log · Log Retention · Centralized Logging/SIEM · Alerting · Log Integrity · Review Cadence · Privacy Considerations.

17. **`physical-security-policy`** — *Physical & Environmental Security Policy* (OPERATIONS, office staff)
    Purpose · Scope · Facility Access & Badging · Visitor Management · Clean Desk/Clear Screen · Environmental Controls · Equipment Security · Cloud Data Center Reliance.

18. **`hr-personnel-security-policy`** — *Human Resources Security Policy* (HR, ALL_PERSONNEL)
    Purpose · Scope · Pre-Employment (background checks) · Confidentiality/NDA · Onboarding Security · Training Requirements · Disciplinary Process · Offboarding & Access Revocation.

19. **`security-awareness-training-policy`** — *Security Awareness & Training Policy* (HR/SECURITY, ALL_PERSONNEL)
    Purpose · Scope · Onboarding Training · Annual Training · Phishing Simulations · Role-Specific Training · Tracking & Completion · Enforcement.

20. **`byod-mobile-device-policy`** — *Mobile Device & BYOD Policy* (SECURITY, ALL_PERSONNEL)
    Purpose · Scope · Eligibility & Registration · MDM Enrollment · Minimum Security (encryption, lock, OS) · Separation of Data · Lost/Stolen Reporting · Remote Wipe · Acceptable Use.

21. **`remote-work-policy`** — *Remote Work / Teleworking Policy* (OPERATIONS/SECURITY, remote staff)
    Purpose · Scope · Eligibility · Secure Connectivity (VPN) · Home Network Security · Physical & Visual Security · Approved Devices · Equipment Care · Confidentiality.

22. **`code-of-conduct`** — *Code of Conduct & Ethics* (GOVERNANCE, ALL_PERSONNEL)
    Purpose · Core Values · Conflicts of Interest · Anti-Fraud & Anti-Corruption · Harassment & Discrimination · Confidentiality · Whistleblower/Reporting · Compliance with Laws · Enforcement.

23. **`privacy-policy-internal`** — *Data Protection / Privacy Policy* (PRIVACY, ALL_PERSONNEL)
    Purpose · Scope · Data Protection Principles (Art. 5) · Lawful Bases (Art. 6) · Roles (DPO, controllers/processors) · Records of Processing (Art. 30) · Data Subject Rights · Retention · International Transfers · DPIAs (Art. 35) · Breach Procedure · Training.

24. **`external-privacy-notice`** — *Privacy Notice (public)* (PRIVACY, public — not an internal ack)
    Who We Are · What Data We Collect · Purposes & Legal Bases · Cookies · Recipients/Sharing · International Transfers · Retention · Your Rights (Art. 15–22) · How to Exercise Rights · DPO/Contact · Complaints (supervisory authority) · Changes.

25. **`dsar-policy`** — *Data Subject Access Request (DSAR) Policy* (PRIVACY, support/privacy)
    Purpose · Scope · Types of Rights · Receiving Requests · Identity Verification · Response Timeline (1 month, extensions) · Fulfillment Process · Refusals/Exemptions · Logging & Records.

26. **`data-breach-notification-policy`** — *Data Breach Notification Policy* (PRIVACY/SECURITY, ALL_PERSONNEL)
    Purpose · Scope · Breach Definition · Internal Reporting & Escalation · Assessment & Risk Evaluation · Supervisory Authority Notification (72h, Art. 33) · Data Subject Notification (Art. 34) · Breach Register · Lessons Learned.

27. **`ai-acceptable-use-policy`** — *Artificial Intelligence Acceptable Use Policy* (GOVERNANCE/SECURITY, ALL_PERSONNEL)
    Purpose · Scope · Approved AI Tools · Permitted/Prohibited Data Inputs · Confidentiality & IP · Output Review & Accountability · Model/Vendor Governance · Automated Decision-Making (Art. 22) · Enforcement.

(Optional further seeds: `backup-policy`, `network-security-policy`, `configuration-hardening-policy`, `subprocessor-policy` — outlined in §1 rows 26–28, 10b.)

---

## 8. Implementation notes & recommendations for the build agent

- **Seed once per tenant**: on tenant creation, copy the template library into `Policy` + initial `DRAFT` `PolicyVersion` rows (with `templateKey` set), so each tenant owns/edits its own copies. Keep a global, read-only `PolicyTemplate` catalog separate from tenant `Policy` rows.
- **Content storage**: store policy body as Markdown in `PolicyVersion.content`; compute `contentHash = sha256(content)` at approval and copy it onto every `PolicyAcknowledgement` — this is the cryptographic proof of "what was acknowledged."
- **Immutability**: enforce at the service layer that `PUBLISHED`/`APPROVED` versions cannot be edited; edits fork a new `PolicyVersion`.
- **Auditor export** is a first-class feature: produce a per-period evidence bundle (policies + approvals + acknowledgement coverage). This is the single most-requested artifact in a SOC 2 audit.
- **Overdue review = compliance finding**: drive the dashboard and notifications off `nextReviewDate`.
- **Tie into Controls module** via `PolicyControlMapping` so a control's "policy" evidence auto-satisfies when the mapped policy is published + acknowledged above a threshold.
- **GDPR-specific**: the external Privacy Notice and Records of Processing (Art. 30) are related but distinct artifacts — model the Art. 30 RoPA elsewhere (data-mapping module), but link from the Privacy Policy.

### Sources
- AICPA Trust Services Criteria (2017, rev. 2022): https://www.aicpa-cima.com/resources/download/trust-services-criteria
- GDPR (Regulation (EU) 2016/679), full text: https://gdpr-info.eu/
- ISO/IEC 27001:2022 & Annex A controls: https://www.iso.org/standard/27001
- NIST SP 800-88 Rev.1 (Media Sanitization): https://csrc.nist.gov/pubs/sp/800/88/r1/final
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- Vendor policy libraries (canonical policy set reference): Vanta, Drata, Secureframe.
