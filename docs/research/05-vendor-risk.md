# Third-Party / Vendor Risk Management (TPRM) — Implementation-Ready Research Report

**For:** OpenVanta (GRC platform, Vanta-style) — SOC 2 (Type I & II) + GDPR
**Stack target:** Next.js 14 (App Router) + TypeScript + Tailwind + PostgreSQL/Prisma, multi-tenant-capable
**Scope of this report:** Vendor inventory, inherent vs. residual risk scoring, vendor security-review workflow, continuous monitoring, GDPR sub-processor/DPA linkage, full data model (entities/fields/enums), scoring formula, and dashboard UI.

---

## 0. Executive summary

Vanta-style TPRM is built around five repeating loops:

1. **Inventory** — discover and catalog every third party (auto-discovered via SSO/Google Workspace/Microsoft 365 OAuth grants, finance/expense integrations, and manual add), then enrich each with risk-relevant attributes.
2. **Tiering** — assign an **inherent risk** tier from the data the vendor touches and how critical it is, *before* controls are considered.
3. **Assess** — run a security review proportional to the tier: collect documents (SOC 2, ISO 27001, pen test, DPA), send a security questionnaire, and record findings.
4. **Score residual risk** — combine inherent risk with the strength of the vendor's controls (and any compensating the company-side controls) to produce a residual score that drives accept/mitigate/reject decisions.
5. **Monitor continuously** — re-review on a cadence keyed to tier, watch for document expiry (SOC 2 reports lapse after ~12 months), and ingest external signals (breach feeds, security-rating downgrades, sub-processor change notices).

For SOC 2 this satisfies the **CC9.2** common criterion ("The entity assesses and manages risks associated with vendors and business partners") plus CC3.x risk-assessment criteria. For GDPR it satisfies **Art. 28** (processor obligations / contracts), **Art. 28(2)&(4)** (sub-processor authorization), **Art. 32** (security of processing), **Art. 44–49** (international transfers), and **Art. 30(1)(d)** (records of recipients).

---

## 1. How Vanta actually does TPRM (behavioral reference)

Observed/published Vanta behaviors worth mirroring:

- **Auto-discovery of vendors.** Vanta infers vendors from connected integrations: OAuth app grants in Google Workspace / Microsoft 365 (any app a user authorized), identity provider (Okta/Entra) app assignments, and expense/finance tools. Each discovered app becomes a *candidate vendor* the user confirms or dismisses.
- **Owner assignment.** Every vendor must have an internal owner accountable for the relationship and its review.
- **Risk levels.** Vanta uses a small ordinal scale — typically **Low / Medium / High** (some plans add **Critical** and **None/N/A**). The level is initially suggested from the data the vendor accesses.
- **Document vault.** Vendors carry documents: their SOC 2 / ISO 27001 report, pen test summary, DPA, BAA (for PHI), security/privacy pages. Documents have an *expiration* and Vanta nudges when stale.
- **Security reviews on a cadence.** High-risk vendors are reviewed annually (or more often); lower tiers less frequently. Vanta tracks "last reviewed" and "next review due" and flags overdue reviews.
- **Questionnaire automation.** Vanta sends standardized security questionnaires (and supports custom ones), tracks send → respond → review states, and stores responses.
- **Sub-processor / DPA tracking.** Vanta links vendors flagged as processors/sub-processors to DPA records, and can publish a public sub-processor list/trust page.
- **Continuous monitoring.** Integrations + security-rating data raise alerts when a vendor's posture changes or a document expires.

We mirror all of the above but make scoring explicit and auditable (Vanta's exact internal formula is not public; we propose a defensible one in §5).

Sources: Vanta product docs & trust center (`https://www.vanta.com/products/vendor-risk-management`, `https://help.vanta.com/`), AICPA TSC 2017 (rev. 2022), GDPR full text (`https://gdpr-info.eu/`), NIST SP 800-161r1 (C-SCRM), ISO/IEC 27036, Shared Assessments SIG, CAIQ v4 (CSA).

---

## 2. Vendor inventory — attributes to capture

### 2.1 Identity & ownership
| Attribute | Type | Notes |
|---|---|---|
| `name` | string | Legal + common name. |
| `legalName` | string | For contracts/DPAs. |
| `website` / `domain` | string | Primary domain; used as join key for monitoring + auto-discovery. |
| `description` | text | What the service does / why the company uses it. |
| `category` | enum `VendorCategory` | See §4 enums (e.g. Cloud Infrastructure, Analytics, HR). |
| `businessOwnerId` | FK→User | Accountable internal owner. |
| `technicalOwnerId` | FK→User (nullable) | Eng/security contact. |
| `vendorContactName/Email` | string | External relationship contact. |
| `status` | enum `VendorStatus` | Prospective → Active → Offboarding → Archived. |
| `onboardedAt` / `offboardedAt` | date | Lifecycle dates. |

### 2.2 Data & access (drives inherent risk)
| Attribute | Type | Notes |
|---|---|---|
| `dataTypesAccessed` | enum[] `DataType` | None, Public, Internal, Confidential, PII, PHI, PCI/Cardholder, Credentials/Secrets, Source Code. |
| `pii` | bool | Personal data per GDPR Art. 4(1). |
| `phi` | bool | Health data (HIPAA) — triggers BAA requirement. |
| `pci` | bool | Cardholder data — triggers PCI scoping. |
| `dataResidency` | enum[] `Region` | Where data is stored/processed (EU, US, UK, APAC…). |
| `dataVolume` | enum `DataVolume` | None / Limited / Moderate / Large. |
| `systemAccess` | enum `AccessLevel` | None, Read, Read-Write, Admin/Privileged. |
| `networkAccess` | bool | Can reach internal network/VPN. |
| `authenticationMethod` | enum `AuthMethod` | SSO/SAML, OIDC, SCIM-provisioned, MFA, Password-only, API key, Service account, OAuth-grant. |
| `ssoEnforced` / `mfaEnforced` | bool | Control signals (improve residual score). |
| `integrationType` | enum | OAuth grant, API key, SFTP, Webhook, None. |

### 2.3 Criticality & dependency (drives inherent risk)
| Attribute | Type | Notes |
|---|---|---|
| `businessCriticality` | enum `Criticality` | Low / Medium / High / Critical (impact if vendor unavailable). |
| `operationalDependency` | enum | None / Supporting / Important / Mission-critical. |
| `annualSpend` | numeric (nullable) | From finance integration; informs leverage + materiality. |
| `userCount` | int (nullable) | # internal users with access (from IdP). |
| `inScopeForSOC2` | bool | Whether vendor is in SOC 2 system boundary. |
| `subServiceOrganization` | bool | If carved-out/inclusive in the company's own SOC 2. |

### 2.4 Security & compliance posture (drives residual risk)
| Attribute | Type | Notes |
|---|---|---|
| `soc2Status` | enum `AttestationStatus` | None / SOC2 Type I / SOC2 Type II / In progress / Unknown. |
| `soc2ReportDate`, `soc2PeriodEnd` | date | Type II covers a period; track period end + bridge letter. |
| `iso27001Certified` | bool + `iso27001Expiry` | Certificate validity. |
| `otherCerts` | enum[] | ISO 27017/27018/27701, PCI-DSS, HIPAA, FedRAMP, CSA STAR, Cyber Essentials. |
| `penTestOnFile` | bool + `penTestDate` | Most recent independent pen test. |
| `securityPageUrl`, `trustCenterUrl`, `statusPageUrl` | string | Continuous-monitoring sources. |
| `securityRating` | int 0–100 (nullable) | From external rating provider (BitSight/SecurityScorecard-style). |
| `breachHistory` | json/text | Known incidents/CVEs. |

### 2.5 Privacy / GDPR (drives DPA + sub-processor logic)
| Attribute | Type | Notes |
|---|---|---|
| `gdprRole` | enum `ProcessingRole` | Controller / Processor / Sub-processor / Joint-controller / N/A. |
| `isSubProcessor` | bool | True when this vendor processes personal data on the company's behalf as part of delivering a service to the company's customers. |
| `dpaSigned` | bool + `dpaSignedDate` + `dpaUrl` | Art. 28 contract. |
| `sccsInPlace` | bool | EU Standard Contractual Clauses (Art. 46) for transfers. |
| `transferMechanism` | enum `TransferMechanism` | Adequacy decision / SCCs / BCRs / Derogation(Art.49) / None/N/A. |
| `dpfCertified` | bool | EU-US Data Privacy Framework participant. |
| `dataRetentionPeriod` | string | Per DPA. |
| `purposeOfProcessing` | text | Art. 30 record. |
| `dataSubjectCategories` | enum[] | Employees, Customers, End-users, Prospects, Children. |

---

## 3. Inherent vs. residual risk methodology

### 3.1 Definitions
- **Inherent risk** = risk *before* considering the vendor's security controls. A function of (a) data sensitivity, (b) access/blast radius, and (c) business criticality. This sets the **tier** and therefore the **review depth and cadence**.
- **Control strength** = how well the vendor mitigates risk (attestations, questionnaire answers, pen tests, SSO/MFA enforcement, DPA).
- **Residual risk** = inherent risk reduced by control strength (and any the company-side compensating controls). This drives the **accept / mitigate / reject** decision.

```
Inherent Risk  ──(minus)──►  Control Strength  ──────►  Residual Risk
   (tiering)                  (assessment)              (decision + monitoring cadence)
```

### 3.2 Inherent-risk inputs and weights (proposed)
Each factor scored 0–4; weighted sum normalized to 0–100.

| Factor | Source attribute | Weight |
|---|---|---|
| Data sensitivity | max over `dataTypesAccessed` (PHI/PCI/Credentials=4, PII/Confidential=3, Internal=2, Public=1, None=0) | 0.35 |
| Access level / blast radius | `systemAccess` + `networkAccess` (Admin/network=4 … None=0) | 0.20 |
| Business criticality | `businessCriticality` (Critical=4 … Low=1) | 0.20 |
| Data volume | `dataVolume` (Large=4 … None=0) | 0.10 |
| Operational dependency | `operationalDependency` | 0.10 |
| Regulatory exposure | PHI/PCI/cross-border PII flags (any=4) | 0.05 |

`inherentScore = round(100 * Σ(factor_norm_i * weight_i) / 4)` where `factor_norm_i = raw/4`.

**Inherent tier mapping:**
| Score | Tier (`RiskTier`) |
|---|---|
| 0–24 | LOW |
| 25–49 | MEDIUM |
| 50–74 | HIGH |
| 75–100 | CRITICAL |

### 3.3 Control-strength inputs (proposed)
Score 0–100 from assessment evidence:

| Signal | Contribution |
|---|---|
| SOC 2 Type II (current) | +30 (Type I +18; expired/none 0) |
| ISO 27001 current | +15 |
| Pen test < 12 months | +10 |
| Questionnaire score (0–100) | × 0.30 (i.e., up to +30) |
| SSO + MFA enforced | +8 |
| DPA signed (when PII) | +5 (gating, see below) |
| Open findings penalty | − (5 × #high + 2 × #medium), floor 0 |

`controlStrength = clamp(Σ contributions, 0, 100)`.

### 3.4 Residual-risk formula (proposed, auditable)
```
residualScore = round( inherentScore * (1 - (controlStrength/100) * MITIGATION_CAP) )
MITIGATION_CAP = 0.85   // controls can remove at most 85% of inherent risk; never 100%
```
- A CRITICAL inherent vendor (score 80) with strong controls (controlStrength 90):
  `80 * (1 - 0.90*0.85) = 80 * 0.235 = 18.8` → residual LOW–MEDIUM, but **never auto-cleared below a tier floor** for PHI/PCI/credential vendors (regulatory floor = MEDIUM).
- **Residual tier mapping** uses the same bands as inherent (§3.2), with **floors**: if `phi||pci||credentials`, residual tier ≥ MEDIUM; if no DPA and `pii`, residual decision cannot be ACCEPTED.

### 3.5 Decision outcomes (`ReviewDecision`)
`ACCEPTED` / `ACCEPTED_WITH_CONDITIONS` / `MITIGATION_REQUIRED` / `REJECTED` / `PENDING`. Store rationale + approver + expiry.

---

## 4. Enums (Prisma-style)

```prisma
enum VendorStatus       { PROSPECTIVE  ACTIVE  IN_REVIEW  OFFBOARDING  ARCHIVED }
enum VendorCategory     { CLOUD_INFRASTRUCTURE  SAAS_APPLICATION  ANALYTICS  PAYMENTS
                          HR_PAYROLL  COMMUNICATION  SECURITY_TOOLING  MARKETING
                          DEV_TOOLS  DATA_PROCESSING  PROFESSIONAL_SERVICES  AI_ML  OTHER }
enum RiskTier           { LOW  MEDIUM  HIGH  CRITICAL }
enum Criticality        { LOW  MEDIUM  HIGH  CRITICAL }
enum DataType           { NONE  PUBLIC  INTERNAL  CONFIDENTIAL  PII  PHI  PCI
                          CREDENTIALS  SOURCE_CODE }
enum AccessLevel        { NONE  READ  READ_WRITE  ADMIN }
enum AuthMethod         { SSO_SAML  OIDC  SCIM  MFA  PASSWORD_ONLY  API_KEY
                          SERVICE_ACCOUNT  OAUTH_GRANT  NONE }
enum AttestationStatus  { NONE  IN_PROGRESS  SOC2_TYPE_I  SOC2_TYPE_II  UNKNOWN }
enum ProcessingRole     { CONTROLLER  PROCESSOR  SUB_PROCESSOR  JOINT_CONTROLLER  NA }
enum TransferMechanism  { ADEQUACY  SCC  BCR  DEROGATION_ART49  DPF  NONE  NA }
enum DocumentType       { SOC2_TYPE_I  SOC2_TYPE_II  ISO_27001  ISO_27701  PEN_TEST
                          DPA  BAA  SCC  CERT_INSURANCE  QUESTIONNAIRE_RESPONSE
                          SECURITY_POLICY  PRIVACY_POLICY  BRIDGE_LETTER  OTHER }
enum DocumentStatus     { REQUESTED  RECEIVED  UNDER_REVIEW  APPROVED  EXPIRED  REJECTED }
enum ReviewType         { ONBOARDING  PERIODIC  AD_HOC  OFFBOARDING  TRIGGERED }
enum ReviewStatus       { NOT_STARTED  IN_PROGRESS  AWAITING_VENDOR  IN_REVIEW
                          COMPLETED  OVERDUE  CANCELLED }
enum ReviewDecision     { PENDING  ACCEPTED  ACCEPTED_WITH_CONDITIONS
                          MITIGATION_REQUIRED  REJECTED }
enum QuestionnaireStatus{ DRAFT  SENT  IN_PROGRESS  SUBMITTED  REVIEWED  EXPIRED }
enum FindingSeverity    { INFO  LOW  MEDIUM  HIGH  CRITICAL }
enum FindingStatus      { OPEN  ACCEPTED_RISK  REMEDIATING  RESOLVED  WONT_FIX }
enum MonitoringSignal   { DOC_EXPIRING  DOC_EXPIRED  RATING_DROP  BREACH_DISCLOSED
                          SUBPROCESSOR_CHANGE  REVIEW_DUE  CERT_LAPSED  STATUS_INCIDENT }
```

---

## 5. Data model (entities, fields, relations)

### 5.1 `Vendor`
```prisma
model Vendor {
  id                   String   @id @default(cuid())
  tenantId             String   // multi-tenant scoping
  name                 String
  legalName            String?
  domain               String?
  description          String?
  category             VendorCategory
  status               VendorStatus  @default(PROSPECTIVE)

  businessOwnerId      String        // FK User
  technicalOwnerId     String?
  vendorContactName    String?
  vendorContactEmail   String?

  // data & access
  dataTypesAccessed    DataType[]
  pii                  Boolean  @default(false)
  phi                  Boolean  @default(false)
  pci                  Boolean  @default(false)
  dataResidency        String[]      // region codes
  dataVolume           String?
  systemAccess         AccessLevel   @default(NONE)
  networkAccess        Boolean  @default(false)
  authenticationMethod AuthMethod    @default(NONE)
  ssoEnforced          Boolean  @default(false)
  mfaEnforced          Boolean  @default(false)

  // criticality
  businessCriticality  Criticality   @default(LOW)
  operationalDependency String?
  annualSpend          Decimal?
  userCount            Int?
  inScopeForSOC2       Boolean  @default(false)
  subServiceOrg        Boolean  @default(false)

  // posture (denormalized latest values for fast dashboard filters)
  soc2Status           AttestationStatus @default(UNKNOWN)
  soc2PeriodEnd        DateTime?
  iso27001Certified    Boolean  @default(false)
  iso27001Expiry       DateTime?
  penTestDate          DateTime?
  securityRating       Int?

  // privacy / GDPR
  gdprRole             ProcessingRole @default(NA)
  isSubProcessor       Boolean  @default(false)
  dpaSigned            Boolean  @default(false)
  dpaSignedDate        DateTime?
  transferMechanism    TransferMechanism @default(NA)
  dpfCertified         Boolean  @default(false)
  purposeOfProcessing  String?
  dataRetentionPeriod  String?

  // scoring (latest snapshot; full history in RiskScore)
  inherentTier         RiskTier?
  residualTier         RiskTier?
  currentRiskScoreId   String?

  // lifecycle / monitoring
  onboardedAt          DateTime?
  offboardedAt         DateTime?
  lastReviewedAt       DateTime?
  nextReviewDueAt      DateTime?
  source               String?       // MANUAL | OAUTH_DISCOVERY | FINANCE | IDP

  reviews     VendorReview[]
  documents   VendorDocument[]
  riskScores  RiskScore[]
  assessments Assessment[]
  findings    Finding[]
  signals     MonitoringEvent[]
  dpa         Dpa?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  @@index([tenantId, status])
  @@index([tenantId, residualTier])
}
```

### 5.2 `VendorReview`
```prisma
model VendorReview {
  id            String        @id @default(cuid())
  tenantId      String
  vendorId      String
  type          ReviewType
  status        ReviewStatus  @default(NOT_STARTED)
  reviewerId    String        // FK User
  periodStart   DateTime?
  dueDate       DateTime
  completedAt   DateTime?
  decision      ReviewDecision @default(PENDING)
  decisionRationale String?
  approvedById  String?
  inherentScore Int?
  residualScore Int?
  controlStrength Int?
  riskScoreId   String?       // FK RiskScore snapshot
  assessmentId  String?       // FK Assessment used
  notes         String?
  nextReviewDueAt DateTime?
  vendor        Vendor   @relation(fields:[vendorId], references:[id])
  findings      Finding[]
  createdAt     DateTime @default(now())
  @@index([tenantId, status, dueDate])
}
```

### 5.3 `VendorDocument`
```prisma
model VendorDocument {
  id           String         @id @default(cuid())
  tenantId     String
  vendorId     String
  type         DocumentType
  status       DocumentStatus @default(REQUESTED)
  title        String
  fileUrl      String?        // object storage key
  issuedDate   DateTime?
  expiresAt    DateTime?      // drives DOC_EXPIRING/EXPIRED signals
  reviewedById String?
  reviewedAt   DateTime?
  // SOC 2 specifics
  auditor      String?
  reportScope  String?        // which TSC: Security, Availability, Confidentiality...
  exceptionsNoted Boolean?    // qualified opinion / exceptions in report
  bridgeLetterUrl String?
  vendor       Vendor @relation(fields:[vendorId], references:[id])
  createdAt    DateTime @default(now())
  @@index([tenantId, type, expiresAt])
}
```

### 5.4 `RiskScore` (immutable snapshots → audit trail)
```prisma
model RiskScore {
  id              String   @id @default(cuid())
  tenantId        String
  vendorId        String
  reviewId        String?
  inherentScore   Int      // 0-100
  inherentTier    RiskTier
  controlStrength Int      // 0-100
  residualScore   Int      // 0-100
  residualTier    RiskTier
  methodVersion   String   // e.g. "v1.0" for reproducibility
  factorBreakdown Json     // {dataSensitivity:4, access:3, ...} for transparency
  computedAt      DateTime @default(now())
  computedById    String?
  vendor          Vendor @relation(fields:[vendorId], references:[id])
  @@index([tenantId, vendorId, computedAt])
}
```

### 5.5 `Questionnaire` (template) + `Assessment` (sent instance) + `AssessmentResponse`
```prisma
model Questionnaire {           // reusable template
  id        String  @id @default(cuid())
  tenantId  String
  name      String              // e.g. "SIG Lite", "CAIQ v4", "the company Standard"
  version   String
  framework String?             // SIG | CAIQ | NIST | CUSTOM
  isActive  Boolean @default(true)
  questions QuestionnaireQuestion[]
}
model QuestionnaireQuestion {
  id              String @id @default(cuid())
  questionnaireId String
  ref             String   // stable ID e.g. "AC-01"
  domain          String   // Access Control, Encryption, BCP, Subprocessing...
  text            String
  answerType      String   // YES_NO | MULTI | TEXT | FILE
  weight          Int      @default(1)   // contributes to questionnaire score
  riskIfNo        FindingSeverity?       // auto-finding mapping
  order           Int
}
model Assessment {              // an instance sent to a vendor
  id              String @id @default(cuid())
  tenantId        String
  vendorId        String
  questionnaireId String
  reviewId        String?
  status          QuestionnaireStatus @default(DRAFT)
  sentAt          DateTime?
  dueAt           DateTime?
  submittedAt     DateTime?
  reviewedAt      DateTime?
  score           Int?         // 0-100 normalized
  shareToken      String?      // external vendor portal access
  vendor          Vendor @relation(fields:[vendorId], references:[id])
  responses       AssessmentResponse[]
}
model AssessmentResponse {
  id           String @id @default(cuid())
  assessmentId String
  questionRef  String
  answer       String
  fileUrl      String?
  flagged      Boolean @default(false)
  reviewerNote String?
}
```

### 5.6 `Finding`, `MonitoringEvent`, `Dpa`/`SubProcessor`
```prisma
model Finding {
  id          String @id @default(cuid())
  tenantId    String
  vendorId    String
  reviewId    String?
  severity    FindingSeverity
  status      FindingStatus @default(OPEN)
  title       String
  description String?
  source      String?     // QUESTIONNAIRE | DOC_REVIEW | MONITORING | MANUAL
  dueDate     DateTime?
  ownerId     String?
  resolvedAt  DateTime?
  vendor      Vendor @relation(fields:[vendorId], references:[id])
}
model MonitoringEvent {
  id         String @id @default(cuid())
  tenantId   String
  vendorId   String
  signal     MonitoringSignal
  severity   FindingSeverity @default(INFO)
  payload    Json
  acknowledged Boolean @default(false)
  detectedAt DateTime @default(now())
  vendor     Vendor @relation(fields:[vendorId], references:[id])
  @@index([tenantId, signal, acknowledged])
}
model Dpa {                         // GDPR Art.28 contract record
  id               String @id @default(cuid())
  tenantId         String
  vendorId         String @unique
  signed           Boolean @default(false)
  signedDate       DateTime?
  version          String?
  documentUrl      String?
  subProcessorsAllowed Boolean @default(false)
  subProcessorListUrl  String?
  transferMechanism TransferMechanism @default(NA)
  vendor           Vendor @relation(fields:[vendorId], references:[id])
  subProcessors    SubProcessor[]
}
model SubProcessor {                // vendor's own downstream processors (Art.28(4))
  id          String @id @default(cuid())
  dpaId       String
  name        String
  purpose     String?
  location    String?
  notifiedAt  DateTime?            // change-notification tracking
  objectedAt  DateTime?
}
```

---

## 6. Vendor security-review workflow

### 6.1 Onboarding (new vendor)
1. **Add/discover** vendor → capture §2 attributes (owner required).
2. **Compute inherent score/tier** (§3.2) automatically → suggest review depth.
3. **Request documents** by tier (SOC 2 / ISO / pen test / DPA / BAA). Create `VendorDocument` rows in `REQUESTED`.
4. **Send questionnaire** sized to tier (see 6.3). Create `Assessment`.
5. **Review responses + docs** → log `Finding`s; compute `controlStrength`.
6. **Compute residual** (§3.4), snapshot `RiskScore`.
7. **Decision** (`ReviewDecision`) by approver; set `nextReviewDueAt` from cadence (6.4).

### 6.2 State machine (review)
`NOT_STARTED → IN_PROGRESS → AWAITING_VENDOR → IN_REVIEW → COMPLETED`; any → `OVERDUE` (past `dueDate`), `CANCELLED`. Triggered reviews start from `TRIGGERED` events.

### 6.3 Review depth by tier
| Tier | Questionnaire | Required docs | Approver |
|---|---|---|---|
| LOW | Lightweight (≤15 q) or skip | Security page URL | Owner |
| MEDIUM | SIG Lite / CAIQ-Lite (~40 q) | SOC 2 or ISO **or** questionnaire; DPA if PII | Security reviewer |
| HIGH | Full SIG / CAIQ v4 | SOC 2 Type II **and** pen test; DPA + SCCs if PII transfer | Security lead |
| CRITICAL | Full + interview/architecture review | Above + insurance + remediation plan for findings | CISO / sign-off |

### 6.4 Re-review cadence (drives `nextReviewDueAt`)
| Residual tier | Cadence |
|---|---|
| LOW | 36 months (or event-driven only) |
| MEDIUM | 24 months |
| HIGH | 12 months |
| CRITICAL | 6–12 months |
Plus **event-triggered** reviews on any `MonitoringEvent` of severity ≥ MEDIUM (breach, rating drop, sub-processor change, doc expiry).

---

## 7. Continuous monitoring

Signals → `MonitoringEvent` rows → dashboard alerts + optional auto-triggered review:

- **Document expiry watcher** (cron): SOC 2 reports lapse ~12 months after period end; surface `DOC_EXPIRING` 60/30 days out, `DOC_EXPIRED` after. Track bridge letters.
- **Review-due watcher**: emits `REVIEW_DUE` and flips reviews to `OVERDUE`.
- **External security ratings**: poll provider API (BitSight/SecurityScorecard-style) keyed on `domain`; `RATING_DROP` when score falls > threshold.
- **Breach/CVE feeds**: match vendor `domain`/product → `BREACH_DISCLOSED`.
- **Sub-processor change notices**: scrape/subscribe to vendor sub-processor pages → `SUBPROCESSOR_CHANGE` (also a GDPR Art.28(2) objection-window trigger).
- **Status pages**: ingest incidents → `STATUS_INCIDENT` for availability-critical vendors.

Each event has `acknowledged` + can auto-create a `TRIGGERED` `VendorReview`.

---

## 8. GDPR sub-processor & DPA linkage

- **Role classification.** `gdprRole` decides obligations: the company is typically *controller* for its own data; vendors processing personal data on the company's behalf are *processors*; their downstream vendors are *sub-processors* (Art. 28(4)).
- **DPA gating.** If `pii=true` and `gdprRole ∈ {PROCESSOR, SUB_PROCESSOR}`, a signed `Dpa` is **mandatory** — block `ACCEPTED` decision without it (Art. 28(3)).
- **International transfers.** If `dataResidency` leaves the EEA, require a `transferMechanism` (Adequacy / SCCs / BCRs / DPF). Record per Art. 44–49.
- **Sub-processor register.** `Dpa.subProcessors[]` captures the vendor's downstream processors with purpose + location; `notifiedAt`/`objectedAt` support Art. 28(2) change-notification + objection rights.
- **Records of processing (Art. 30).** Vendor + DPA fields (`purposeOfProcessing`, `dataSubjectCategories`, `dataRetentionPeriod`, recipients) feed the RoPA report.
- **Trust-page publication.** Vendors with `isSubProcessor=true` (the company's *own* sub-processors, i.e. those the company discloses to its customers) can be published to a public sub-processor list with change-notification subscriptions.
- **BAA** (not GDPR but parallel): `phi=true` requires a signed BAA (`DocumentType.BAA`).

---

## 9. Vendor-risk dashboard UI (screens)

### 9.1 Vendor list / inventory (`/vendors`)
- Table: Name, Category, Owner, **Inherent tier**, **Residual tier** (colored chips), SOC 2 status, DPA ✓/✗, Last reviewed, Next review due, Status.
- Filters: tier, category, data type (PII/PHI), owner, review status (overdue), sub-processor, missing DPA.
- Bulk actions: send questionnaire, request docs, start review.
- Top KPI cards: total vendors, # High/Critical, # overdue reviews, # docs expiring ≤30d, # missing DPAs.

### 9.2 Vendor detail (`/vendors/[id]`) — tabbed
- **Overview**: attributes, owner, inherent vs residual gauge, score breakdown (factor radar/bar), current decision + expiry.
- **Reviews**: timeline of `VendorReview`s with decisions; "Start review" CTA.
- **Documents**: vault grid with type, status, expiry badges (green/amber/red); upload/request.
- **Assessment**: questionnaire status, responses, flagged answers, score.
- **Findings**: open/closed with severity, owner, due date.
- **Privacy/GDPR**: role, DPA card, transfer mechanism, sub-processor table.
- **Monitoring**: signal feed (ratings, breaches, incidents) with acknowledge.

### 9.3 Risk dashboard (`/risk` or `/vendors/dashboard`)
- **Risk heatmap**: inherent (x) × residual (y) bubble matrix, bubble size = annualSpend/userCount.
- Distribution donut by residual tier; bar of vendors by category.
- "Needs attention" queue: overdue reviews, expiring docs, unacknowledged high signals, missing DPAs.
- Trend line: residual-risk exposure over time.

### 9.4 Review workspace (`/vendors/[id]/reviews/[reviewId]`)
- Split view: evidence (docs + questionnaire) left, scoring + decision panel right, findings inline. Decision requires rationale + approver; on submit, snapshots `RiskScore` and sets next due date.

### 9.5 Questionnaire builder + external vendor portal
- Internal: build/clone templates (SIG/CAIQ/custom), map questions→findings/weights.
- External (token-gated, no login): vendor answers questionnaire + uploads documents; submission flips `Assessment` to `SUBMITTED`.

---

## 10. SOC 2 / framework mapping (for control library)

| Requirement | Where satisfied in this design |
|---|---|
| SOC 2 **CC9.2** (vendor/business-partner risk) | Whole TPRM module: inventory, reviews, scoring, monitoring |
| SOC 2 **CC3.1–CC3.4** (risk assessment) | Inherent/residual scoring + RiskScore snapshots |
| SOC 2 **CC1.x / CC2.x** | Owner accountability + communication of vendor risk |
| GDPR **Art. 28** | Dpa entity, gating, sub-processor register |
| GDPR **Art. 30(1)(d)** | Vendor recipients + purpose fields → RoPA |
| GDPR **Art. 32** | Questionnaire/security-posture capture |
| GDPR **Art. 44–49** | transferMechanism field + validation |
| Standards reused | Shared Assessments **SIG/SIG-Lite**, CSA **CAIQ v4**, NIST **SP 800-161r1**, ISO/IEC **27036** |

---

## 11. Implementation notes / recommendations
- **Scoring is versioned** (`RiskScore.methodVersion`, `factorBreakdown`) so historical decisions remain reproducible and auditable.
- **Denormalize** latest tiers/scores onto `Vendor` for fast filtering; keep full history in `RiskScore`.
- **Tenant scoping** on every table (`tenantId`) + composite indexes for the dashboard filters.
- **Gating rules belong in a service layer** (not just UI): DPA-required-for-PII, residual floors for PHI/PCI, no-ACCEPT-without-approver.
- **Auto-discovery** ingest pipeline writes `Vendor.source` so confirmed vs. candidate vendors are distinguishable.
- Seed a **default questionnaire** (the company Standard ≈ SIG-Lite) and a **document checklist per tier** at tenant creation.

### Sources
- AICPA Trust Services Criteria (2017, rev. 2022) — CC series, esp. CC9.2.
- GDPR full text — `https://gdpr-info.eu/` (Arts. 28, 30, 32, 44–49).
- Vanta VRM product + help docs — `https://www.vanta.com/products/vendor-risk-management`, `https://help.vanta.com/`.
- Shared Assessments SIG/SIG-Lite; CSA CAIQ v4 — `https://cloudsecurityalliance.org/`.
- NIST SP 800-161r1 (C-SCRM); ISO/IEC 27001 / 27036 / 27701.
