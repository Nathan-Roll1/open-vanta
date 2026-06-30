# GDPR Compliance — Implementation-Ready Research Report

**Prepared for:** OpenVanta (GRC / compliance-automation platform, Vanta-style)
**Scope:** GDPR operational obligations a compliance tool must track, mapped to SOC 2 Privacy (TSC) criteria, with concrete data-model entities, fields, enums, and the DSAR workflow state machine.
**Stack target:** Next.js 14 (App Router) + TypeScript + Tailwind + PostgreSQL via Prisma. Multi-tenant capable.
**Status:** Research only — no application code, no repo changes.

> Regulation citation convention used throughout: "Art X" = Article of Regulation (EU) 2016/679 (GDPR); "Rec N" = Recital. UK GDPR mirrors these article numbers (retained EU law) with the ICO/UK as supervisory authority; differences are flagged where material.

---

## 0. Executive Summary

GDPR compliance for a SaaS company decomposes into a finite set of **operational obligations** that are recurring, auditable, and therefore trackable as records + workflows + evidence in a GRC tool:

1. **Lawful basis governance** (Art 6) — every processing activity must have a documented, valid lawful basis.
2. **Special-category & criminal-data controls** (Art 9 / Art 10) — extra condition required on top of Art 6.
3. **Data Subject Rights fulfillment** (Art 12–22) — request intake, identity verification, SLA-bound workflows, and audit trail.
4. **Records of Processing Activities / ROPA** (Art 30) — the canonical inventory of processing.
5. **DPIA** (Art 35/36) — risk assessments for high-risk processing, with trigger criteria and prior consultation.
6. **Personal data breach management** (Art 33/34) — 72-hour authority notification + individual notification.
7. **Consent management** (Art 7, Rec 32/42/43; + ePrivacy for cookies) — capture, proof, withdrawal.
8. **Retention & data minimization** (Art 5(1)(c),(e)) — retention schedules + deletion enforcement.
9. **International transfers** (Chapter V, Art 44–49) — adequacy, SCCs, TIAs, derogations.
10. **Processor / sub-processor governance** (Art 28) — DPAs, sub-processor authorization, audit rights.
11. **DPO** (Art 37–39) — appointment criteria, tasks, independence, contactability.
12. **Privacy by design & by default** (Art 25) + **security of processing** (Art 32).
13. **Transparency** (Art 13/14) — privacy notices at collection.
14. **Accountability** (Art 5(2), 24) — the meta-obligation: demonstrate all of the above.

Each maps cleanly to GRC primitives: **Control** (a requirement to satisfy), **Task/Workflow** (recurring or event-driven action), **Evidence** (artifact proving the control operates), and **Record** (the data object the obligation produces — ROPA entry, DSAR, DPIA, breach, consent record, etc.).

---

## 1. Lawful Bases for Processing (Art 6)

Every processing activity needs **at least one** of the six lawful bases. The tool must force selection of a basis per processing activity and capture justifying detail.

| Enum value | Art 6(1) ref | Notes / what to capture |
|---|---|---|
| `CONSENT` | 6(1)(a) | Must meet Art 7 standard; link to ConsentRecord(s). Withdrawable. |
| `CONTRACT` | 6(1)(b) | Processing necessary to perform a contract with the data subject or pre-contract steps. |
| `LEGAL_OBLIGATION` | 6(1)(c) | Cite the specific law (e.g. tax, AML). |
| `VITAL_INTERESTS` | 6(1)(d) | Life-or-death; rare for SaaS. |
| `PUBLIC_TASK` | 6(1)(e) | Official authority / public interest; rare for private SaaS. |
| `LEGITIMATE_INTERESTS` | 6(1)(f) | Requires a documented **Legitimate Interests Assessment (LIA)** — purpose, necessity, balancing test. Not available to public authorities for their tasks. |

**Implementation rules the tool should enforce:**
- A `ProcessingActivity` must reference one or more `LawfulBasis` enum values, and the chosen basis must be **set before processing begins** and **documented** (accountability, Art 5(2)).
- If basis = `LEGITIMATE_INTERESTS`, require an attached LIA (purpose test, necessity test, balancing test, opt-out mechanism).
- If basis = `CONSENT`, require linkage to consent capture config and a withdrawal mechanism (Art 7(3) — withdrawal as easy as giving).
- If basis = `LEGAL_OBLIGATION` / `PUBLIC_TASK`, require a citation field for the underpinning law.
- Switching lawful basis mid-processing is discouraged and should be flagged/logged.

**Children's data:** Art 8 — where consent is the basis for information-society services offered directly to a child, parental consent required below the age threshold (16 default; Member States may lower to 13). Capture an `age_gating` flag + verification approach.

---

## 2. Special Categories & Criminal-Offence Data (Art 9, Art 10)

**Art 9 special categories:** racial/ethnic origin, political opinions, religious/philosophical beliefs, trade-union membership, genetic data, biometric data (for unique identification), health data, sex life, sexual orientation.

Processing is **prohibited unless** an Art 9(2) condition applies. Enum:

| Enum | Art 9(2) ref |
|---|---|
| `EXPLICIT_CONSENT` | (a) |
| `EMPLOYMENT_SOCIAL_SECURITY` | (b) |
| `VITAL_INTERESTS` | (c) |
| `NONPROFIT_BODY` | (d) |
| `MANIFESTLY_PUBLIC` | (e) |
| `LEGAL_CLAIMS` | (f) |
| `SUBSTANTIAL_PUBLIC_INTEREST` | (g) |
| `HEALTH_SOCIAL_CARE` | (h) |
| `PUBLIC_HEALTH` | (i) |
| `ARCHIVING_RESEARCH_STATISTICS` | (j) |

**Art 10:** criminal convictions/offences data may only be processed under official authority control or where authorized by law with safeguards.

**Implementation rules:**
- `ProcessingActivity.special_categories` (array of enum) — if non-empty, require an `art9_condition` and elevate risk scoring (likely DPIA trigger).
- Biometric-for-identification and health data are high-risk → auto-suggest DPIA.

---

## 3. Transparency / Privacy Notices (Art 12, 13, 14)

Information must be provided **at collection** (Art 13 — collected from the subject) or **within a reasonable period / ≤1 month** (Art 14 — obtained indirectly). Notice must include: identity & contact of controller (and DPO), purposes + lawful basis, legitimate interests if used, recipients, transfers + safeguards, retention period, the data-subject rights, right to withdraw consent, right to lodge a complaint with a supervisory authority, whether provision is statutory/contractual, and existence of automated decision-making/profiling with meaningful logic.

**Tool tracking:** maintain `PrivacyNotice` versions (versioned, timestamped, with effective dates) and link each `ProcessingActivity` to the notice that covers it. Art 12 requires concise, transparent, intelligible, plain language, free of charge.

---

## 4. Data Subject Rights (Art 15–22) — Workflows & SLAs

### 4.1 The rights

| Right | Article | Summary | Notable limits |
|---|---|---|---|
| Right to be informed | 13/14 | Privacy notice (above). | — |
| **Access** (DSAR) | **15** | Confirmation + copy of data + the Art 15(1) metadata (purposes, categories, recipients, retention, source, rights, automated decisions). | First copy free; can charge reasonable fee for further copies; cannot adversely affect rights of others. |
| **Rectification** | **16** | Correct inaccurate / complete incomplete data. | Must notify recipients (Art 19). |
| **Erasure ("right to be forgotten")** | **17** | Delete when grounds met (no longer necessary, consent withdrawn, unlawful, objection upheld, legal obligation). | Exemptions: freedom of expression, legal obligation, public interest, legal claims. |
| **Restriction of processing** | **18** | "Pause" processing (store only) in defined situations (accuracy contested, unlawful but subject opposes erasure, needed for claims, objection pending). | Must notify recipients (Art 19). |
| **Data portability** | **20** | Receive own data in structured, commonly used, machine-readable format; transmit to another controller. | Only where basis = consent OR contract **and** processing is automated. |
| **Object** | **21** | Object to processing based on legitimate interests/public task; absolute right to object to **direct marketing**. | For marketing: no balancing — must stop. |
| **Automated decision-making / profiling** | **22** | Not to be subject to solely automated decisions with legal/significant effect; right to human intervention. | Exceptions: necessary for contract, authorized by law, explicit consent. |

### 4.2 SLAs / time limits (Art 12(3)–(6))
- **Default: 1 month** from receipt (after identity verified) to respond.
- **Extendable by +2 months** (total 3) for complex / numerous requests — must inform the subject of the extension **and reasons within the first month**.
- If not acting on a request: inform the subject **within 1 month**, with reasons + right to complain to SA + judicial remedy.
- Generally **free**; may charge a reasonable fee or refuse if **manifestly unfounded or excessive** (controller bears the burden of proving this).
- **Identity verification:** if reasonable doubt, may request additional info (Art 12(6)); the SLA clock effectively starts once identity is confirmed — the tool should capture both `received_at` and `verified_at` and base the deadline on verified date while monitoring verification latency.

### 4.3 DSAR state machine

States (enum `DsarStatus`):
`RECEIVED → IDENTITY_VERIFICATION → IN_PROGRESS → (CLARIFICATION_NEEDED ↔ IN_PROGRESS) → REVIEW → COMPLETED`
with side-exits `REJECTED` (manifestly unfounded/excessive/exempt) and `EXTENDED` (sub-state of IN_PROGRESS adding +2 months), and `CANCELLED` / `WITHDRAWN`.

```
                 ┌─────────────────────────────────────────────┐
                 ▼                                             │
RECEIVED ──► IDENTITY_VERIFICATION ──► IN_PROGRESS ──► REVIEW ──► COMPLETED
   │               │   (failed)            │  ▲                      
   │               ▼                       ▼  │                      
   │           REJECTED              CLARIFICATION_NEEDED            
   │               ▲                       │                         
   │               │                       ▼                         
   └────────────► (manifestly unfounded / exempt / withdrawn) ──► REJECTED / WITHDRAWN
                                           │
                                           └─► EXTENDED (+2mo, notify subject w/ reasons)
```

Transition rules / guards:
- `RECEIVED → IDENTITY_VERIFICATION`: always; start `received_at`.
- `IDENTITY_VERIFICATION → IN_PROGRESS`: identity confirmed; set `verified_at`; compute `due_at = verified_at + 1 month`.
- `IDENTITY_VERIFICATION → REJECTED`: identity not provable / verification failed.
- `IN_PROGRESS → CLARIFICATION_NEEDED` and back: clock continues (clarification does not pause the statutory clock unless used for identity).
- `IN_PROGRESS → EXTENDED`: only for complex/numerous; requires `extension_reason` + `subject_notified_at` within first month; `due_at += 2 months`.
- `* → REJECTED`: requires `rejection_reason` enum (`MANIFESTLY_UNFOUNDED`, `EXCESSIVE`, `EXEMPTION_APPLIES`, `IDENTITY_NOT_VERIFIED`, `NOT_DATA_SUBJECT`) + free-text justification + SA-complaint notice sent.
- `REVIEW → COMPLETED`: response package delivered; set `responded_at`, `fulfilment_method`.
- SLA monitor: emit warnings at e.g. T-7 days and breach event at `now > due_at`.

Per-request-type behaviors:
- `ACCESS`: assemble data export + Art 15 metadata; redact third-party data.
- `ERASURE`: propagate deletion to processors/sub-processors (Art 17(2) notify), check legal-hold/retention exemptions, log what was deleted vs retained-with-reason.
- `PORTABILITY`: produce machine-readable export (JSON/CSV); optionally transmit to named controller.
- `RECTIFICATION` / `RESTRICTION`: apply change + Art 19 downstream notification.
- `OBJECTION`: if direct marketing → immediate suppression; else balancing test recorded.

---

## 5. Records of Processing Activities — ROPA (Art 30)

Required of controllers (Art 30(1)) and processors (Art 30(2)). The ≤250-employee exemption is narrow (does not apply if processing is not occasional, risks rights/freedoms, or involves special categories/criminal data) — for a SaaS, **assume ROPA is required**.

### 5.1 Controller ROPA fields (Art 30(1))
- (a) Name & contact details of the **controller** (+ joint controller, representative, DPO).
- (b) **Purposes** of processing.
- (c) **Categories of data subjects** and **categories of personal data**.
- (d) **Categories of recipients** (incl. in third countries / international orgs).
- (e) **Transfers to third countries/international orgs**, including the identification and the **suitable safeguards** (for Art 49(1) second-subpara transfers).
- (f) Where possible, **envisaged time limits for erasure** (retention).
- (g) Where possible, a **general description of technical and organizational security measures** (Art 32(1)).

### 5.2 Processor ROPA fields (Art 30(2))
- (a) Name/contact of each **controller** on whose behalf processing occurs (+ representatives, DPOs).
- (b) **Categories of processing** carried out for each controller.
- (c) **Transfers** to third countries + safeguards (as above).
- (d) General description of **security measures** (Art 32(1)).

### 5.3 Practical ROPA schema (superset; supports both controller & processor roles)
Each `ProcessingActivity` row should also capture lawful basis (§1), special categories (§2), linked DPIA (§6), linked retention policy (§8), linked processors (§10), and the covering privacy notice (§3). Records must be in writing/electronic and made available to the SA on request.

---

## 6. Data Protection Impact Assessment — DPIA (Art 35, 36)

### 6.1 When a DPIA is mandatory
A DPIA is required where processing is **likely to result in a high risk** (Art 35(1)). Art 35(3) lists three mandatory triggers; WP29/EDPB Guidelines (WP248 rev.01) provide 9 criteria — **2+ usually means DPIA**.

Art 35(3) explicit triggers:
- (a) **Systematic and extensive evaluation/profiling** with legal or similarly significant effects (incl. automated decisions).
- (b) **Large-scale processing of special categories** (Art 9) or criminal data (Art 10).
- (c) **Systematic monitoring of a publicly accessible area on a large scale**.

WP248 nine criteria (≥2 → DPIA): evaluation/scoring; automated decision-making with legal/significant effect; systematic monitoring; sensitive/highly personal data; data processed on a large scale; matching/combining datasets; data on vulnerable subjects; innovative use/new tech; processing that prevents subjects from exercising a right/using a service/contract.

Also consult the **SA's mandatory DPIA "blacklist"** (each authority publishes one). DPIA not required where processing has a legal basis already assessed in a general DPIA, or is on an SA "whitelist".

### 6.2 DPIA template fields (Art 35(7))
- (a) **Systematic description** of the processing & purposes (incl. legitimate interest if applicable).
- (b) **Necessity & proportionality** assessment relative to purposes.
- (c) **Risk assessment** to rights & freedoms of data subjects (likelihood × severity).
- (d) **Measures to mitigate** risks (safeguards, security, mechanisms to demonstrate compliance).
Plus operationally: DPO advice sought (Art 35(2)), views of data subjects where appropriate (Art 35(9)), review/re-assessment date, residual risk rating.

### 6.3 Prior consultation (Art 36)
If residual risk is **high despite mitigations**, the controller must **consult the SA before processing** (Art 36). The SA responds within up to 8 weeks (+6 weeks extension). Track `prior_consultation_required` and outcome.

---

## 7. Personal Data Breach Management (Art 33, 34; Art 4(12))

**Definition (Art 4(12)):** a breach of security leading to accidental/unlawful destruction, loss, alteration, unauthorized disclosure of, or access to, personal data.

### 7.1 Notify the supervisory authority (Art 33)
- **Within 72 hours** of becoming **aware**, "where feasible".
- **Unless** the breach is **unlikely to result in a risk** to rights & freedoms (document the risk assessment either way — accountability).
- If >72h, provide **reasons for the delay**.
- **Phased notification** allowed (Art 33(4)) when info not all available at once.
- Content (Art 33(3)): nature of breach (categories & approximate number of data subjects and records), name/contact of DPO/contact point, likely consequences, measures taken/proposed.
- **Processor → controller:** the processor must notify the controller **without undue delay** (Art 33(2)) — no fixed 72h, but feeds the controller's clock.
- **Internal breach register (Art 33(5)):** the controller must document ALL breaches (facts, effects, remedial action) regardless of notifiability.

### 7.2 Notify affected individuals (Art 34)
- Required when breach is **likely to result in a HIGH risk** to individuals.
- **Without undue delay**, in clear plain language, with Art 34(2) content (nature, DPO contact, likely consequences, measures).
- **Exemptions (Art 34(3)):** appropriate protections applied (e.g. encryption rendering data unintelligible); subsequent measures ensure high risk no longer likely; or it would involve disproportionate effort (then public communication instead).

### 7.3 Tooling implications
- Breach intake form → automatic 72h countdown from `discovered_at` (= awareness).
- Risk assessment step deciding `authority_notification_required` and `individual_notification_required`.
- Breach register satisfying Art 33(5) regardless of decision.
- UK GDPR equivalent: report to ICO within 72h.

---

## 8. Consent Management (Art 7; Rec 32/42/43; ePrivacy for cookies)

**Standard for valid consent:** freely given, specific, informed, unambiguous, by a clear affirmative action (no pre-ticked boxes; Rec 32). Art 7 specifics:
- (1) Controller must be able to **demonstrate** consent was given (proof).
- (2) Request must be clearly distinguishable, intelligible, plain language.
- (3) Right to **withdraw at any time**, as easy as giving; withdrawal doesn't affect prior lawful processing.
- (4) "Freely given" assessed incl. whether service is conditioned on consent not necessary for it (bundling/imbalance).
- Explicit consent needed for Art 9 special categories and Art 49(1)(a) transfers and Art 22 automated decisions.

**Cookies/tracking:** governed by **ePrivacy Directive (2002/58/EC) Art 5(3)** (and national implementations / forthcoming ePrivacy Regulation), requiring consent for non-essential cookies — track separately from GDPR consents.

**Tool must record per consent:** who, what purpose(s), when, how (UI/version), the exact text/version shown, and withdrawal events — i.e. an **immutable, append-only consent log** (proof of consent and proof of withdrawal).

---

## 9. Data Retention & Minimization (Art 5(1)(c) & (e))

- **Minimization (c):** adequate, relevant, limited to what is necessary.
- **Storage limitation (e):** kept in identifiable form no longer than necessary.

**Tool needs a `RetentionPolicy` engine:** per data category / processing activity, define retention duration + trigger (e.g. "X years after contract end"), disposition action (delete / anonymize / pseudonymize / review), and legal-hold overrides. Link to ROPA field (f). Provide scheduled jobs + audit log of deletions/anonymizations as evidence.

---

## 10. International Transfers (Chapter V, Art 44–49)

Transfers of personal data outside the EEA need a transfer mechanism. Decision order:

1. **Adequacy decision (Art 45)** — country/sector deemed adequate by the European Commission (e.g. UK, Switzerland, Japan, South Korea, Canada (commercial), New Zealand, Argentina, Israel, Uruguay, and the **EU–US Data Privacy Framework** for certified US organizations). No further safeguards needed.
2. **Appropriate safeguards (Art 46)** — most commonly **Standard Contractual Clauses (SCCs)** (2021 EU modular SCCs: C2C, C2P, P2P, P2C modules); also **Binding Corporate Rules (BCRs, Art 47)**, approved codes of conduct, certification.
   - **Transfer Impact Assessment (TIA)** required post-*Schrems II* (C-311/18): assess destination-country law and add **supplementary measures** (encryption, pseudonymization, contractual/organizational) if needed.
3. **Derogations (Art 49)** — explicit consent, contract necessity, important public interest, legal claims, vital interests, public register — narrow, exceptional, not for repetitive/large-scale.

**UK:** uses UK adequacy regs + the **IDTA** (International Data Transfer Agreement) or the **UK Addendum** to EU SCCs.

**Tool tracking:** per `Subprocessor`/recipient & per transfer: destination country, mechanism enum, SCC module + signature date + version, TIA reference, supplementary measures. Surface in ROPA fields (d)/(e).

`TransferMechanism` enum: `ADEQUACY_DECISION`, `EU_SCC`, `UK_IDTA`, `UK_ADDENDUM`, `BCR`, `CODE_OF_CONDUCT`, `CERTIFICATION`, `DEROGATION_ART49`, `DPF` (Data Privacy Framework).

---

## 11. Processor & Sub-processor Obligations (Art 28) + DPAs

Controllers may only use processors providing **sufficient guarantees** (Art 28(1)). Processing must be governed by a **contract / DPA** (Art 28(3)) containing the mandatory clauses:
- (a) process **only on documented instructions** (incl. transfers);
- (b) ensure persons authorized to process are under **confidentiality**;
- (c) take **Art 32 security** measures;
- (d) respect conditions for engaging **sub-processors** (Art 28(2),(4) — prior specific or general written authorization; flow-down terms; processor liable for sub-processor);
- (e) **assist the controller** in responding to data-subject rights requests;
- (f) **assist** with Art 32–36 (security, breach notification, DPIA);
- (g) **delete or return** all personal data at end of services;
- (h) make available info to demonstrate compliance and allow/contribute to **audits & inspections**.
Also: subject matter, duration, nature & purpose, type of data, categories of subjects must be specified (Art 28(3) chapeau).

**Tool tracking:** `Subprocessor`/vendor inventory with DPA on file (signed date, version), sub-processor authorization mode (`SPECIFIC` / `GENERAL_WITH_NOTICE`), notice/objection period, audit rights, security attestations (SOC 2 / ISO 27001), transfer mechanism (§10), and a **public sub-processor list** with change-notification workflow.

---

## 12. Data Protection Officer — DPO (Art 37–39)

### 12.1 Mandatory appointment (Art 37(1)) when:
- (a) processing by a **public authority/body**; or
- (b) core activities require **regular and systematic monitoring of data subjects on a large scale**; or
- (c) core activities consist of **large-scale processing of special categories (Art 9) or criminal data (Art 10)**.
A group of undertakings may appoint a single DPO (Art 37(2)). May be staff or external (37(6)). Contact details must be published and communicated to the SA (37(7)).

### 12.2 Position (Art 38) & Tasks (Art 39)
- **Independence:** involved in all data-protection matters, no instructions on task performance, reports to highest management, no conflict of interest, cannot be penalized for performing duties.
- **Tasks (Art 39):** inform/advise; monitor compliance & training/awareness; advise on & monitor DPIAs; cooperate with the SA; act as SA contact point; have due regard to risk.

**Tool tracking:** DPO appointment record (name, contact, internal/external, appointment date), publication evidence, SA notification evidence, conflict-of-interest attestation, and assignment of Art 39 tasks within the platform.

---

## 13. Privacy by Design & by Default (Art 25) + Security (Art 32)

- **Art 25(1) by design:** implement appropriate technical & organizational measures (e.g. **pseudonymization**, data minimization) integrating safeguards into processing.
- **Art 25(2) by default:** only personal data necessary for each specific purpose are processed by default (amount collected, extent of processing, storage period, accessibility).
- **Art 32 security of processing:** appropriate to risk, incl. (a) pseudonymization & encryption; (b) confidentiality, integrity, availability, resilience; (c) restore availability after incident; (d) regular testing/evaluation of effectiveness. Heavy overlap with SOC 2 Security/Common Criteria.

**Tool tracking:** map these to technical controls + evidence (encryption configs, access reviews, pen-test reports, backup/restore tests) — the same evidence reused for SOC 2.

---

## 14. Accountability (Art 5(2), Art 24)

The meta-control: the controller must be **able to demonstrate compliance** with the Art 5 principles (lawfulness/fairness/transparency, purpose limitation, minimization, accuracy, storage limitation, integrity & confidentiality). Everything above (ROPA, DPIAs, consent logs, breach register, policies, training records, DPAs) is the evidence base. The tool's core value proposition is being that evidence base + the workflow engine.

---

## 15. GDPR → SOC 2 Privacy (TSC) Mapping

SOC 2 is built on the AICPA Trust Services Criteria (TSC 2017, rev. 2022): **Common Criteria (CC1–CC9, = Security)** plus optional categories **Availability (A)**, **Processing Integrity (PI)**, **Confidentiality (C)**, and **Privacy (P1–P8)**. GDPR overlaps most with the **Privacy** category and with Confidentiality + Common Criteria (security). The Privacy series:

| TSC Privacy criterion | Theme | Strong GDPR overlap |
|---|---|---|
| **P1.0** | Notice & communication of privacy commitments | Art 12/13/14 transparency, privacy notices |
| **P2.0** | Choice & consent | Art 6(1)(a), Art 7, Art 9(2)(a) consent; Art 21 objection |
| **P3.0** | Collection | Art 5(1)(b)(c) purpose limitation & minimization; Art 6 lawful basis; Art 9 conditions |
| **P4.0** | Use, retention & disposal | Art 5(1)(b)(e) purpose limitation & storage limitation; Art 17 erasure; retention schedules |
| **P5.0** | Access | Art 15 access; Art 16 rectification (data-subject access to own data) |
| **P6.0** | Disclosure to third parties | Art 28 processors; Chapter V transfers; Art 44–49; recipient categories |
| **P7.0** | Quality | Art 5(1)(d) accuracy; Art 16 rectification |
| **P8.0** | Monitoring & enforcement | Art 5(2)/24 accountability; complaint handling; Art 12 DSAR handling; breach response |

Security-side overlaps:
- **CC6 (Logical & physical access)** ↔ Art 32 security, Art 25 by-default access limits.
- **CC7 (System operations / incident detection & response)** ↔ Art 33/34 breach detection & notification.
- **CC9 (Risk mitigation / vendors)** ↔ Art 28 processors, Art 35 DPIA, vendor risk.
- **C1 (Confidentiality)** ↔ Art 5(1)(f), Art 32 confidentiality, encryption/pseudonymization.

> Note: SOC 2 Privacy criteria are commitment/operations oriented, while GDPR imposes specific legal mechanics (72h, 1-month SLA, SCCs). A single piece of evidence (e.g. a DSAR workflow, a breach register, a sub-processor DPA) can satisfy **both** a GDPR obligation and a SOC 2 Privacy criterion — the tool should support **many-to-many control↔criterion mapping** and shared evidence.

---

## 16. Proposed Data Model (Prisma-flavored)

Conventions: every tenant-scoped table has `id` (cuid/uuid), `orgId` (tenant FK), `createdAt`, `updatedAt`, `createdById`, `updatedById`. Use Postgres enums (Prisma `enum`). Arrays use Postgres `text[]` or join tables where relational integrity matters.

### 16.1 Enums

```prisma
enum LawfulBasis { CONSENT CONTRACT LEGAL_OBLIGATION VITAL_INTERESTS PUBLIC_TASK LEGITIMATE_INTERESTS }

enum SpecialCategory {
  RACIAL_ETHNIC POLITICAL_OPINION RELIGIOUS_PHILOSOPHICAL TRADE_UNION
  GENETIC BIOMETRIC HEALTH SEX_LIFE SEXUAL_ORIENTATION CRIMINAL_OFFENCE
}

enum Art9Condition {
  EXPLICIT_CONSENT EMPLOYMENT_SOCIAL_SECURITY VITAL_INTERESTS NONPROFIT_BODY
  MANIFESTLY_PUBLIC LEGAL_CLAIMS SUBSTANTIAL_PUBLIC_INTEREST HEALTH_SOCIAL_CARE
  PUBLIC_HEALTH ARCHIVING_RESEARCH_STATISTICS
}

enum ControllerRole { CONTROLLER PROCESSOR JOINT_CONTROLLER }

enum DsarType { ACCESS RECTIFICATION ERASURE RESTRICTION PORTABILITY OBJECTION AUTOMATED_DECISION }

enum DsarStatus {
  RECEIVED IDENTITY_VERIFICATION IN_PROGRESS CLARIFICATION_NEEDED EXTENDED
  REVIEW COMPLETED REJECTED WITHDRAWN CANCELLED
}

enum DsarRejectionReason { MANIFESTLY_UNFOUNDED EXCESSIVE EXEMPTION_APPLIES IDENTITY_NOT_VERIFIED NOT_DATA_SUBJECT }

enum DpiaStatus { DRAFT IN_REVIEW DPO_REVIEW PRIOR_CONSULTATION APPROVED REJECTED ARCHIVED }
enum RiskLevel { LOW MEDIUM HIGH VERY_HIGH }

enum BreachStatus { DISCOVERED UNDER_ASSESSMENT CONTAINED AUTHORITY_NOTIFIED SUBJECTS_NOTIFIED CLOSED }
enum BreachType { CONFIDENTIALITY INTEGRITY AVAILABILITY }   // CIA classification
enum NotificationDecision { REQUIRED NOT_REQUIRED PENDING }

enum ConsentStatus { GRANTED WITHDRAWN EXPIRED }
enum ConsentChannel { WEB_FORM MOBILE_APP API IMPORT PAPER VERBAL }

enum TransferMechanism { ADEQUACY_DECISION EU_SCC UK_IDTA UK_ADDENDUM BCR CODE_OF_CONDUCT CERTIFICATION DEROGATION_ART49 DPF }

enum SubprocessorAuthMode { SPECIFIC GENERAL_WITH_NOTICE }

enum RetentionAction { DELETE ANONYMIZE PSEUDONYMIZE REVIEW }
enum RetentionTrigger { FROM_COLLECTION AFTER_CONTRACT_END AFTER_LAST_ACTIVITY AFTER_PURPOSE_FULFILLED LEGAL_PERIOD }

enum DpoType { INTERNAL EXTERNAL }
```

### 16.2 Core entities (field sketches)

**ProcessingActivity (ROPA, Art 30)**
```
id, orgId
name, description
role: ControllerRole
purposes: text[]                       // Art 30(1)(b)
lawfulBases: LawfulBasis[]             // Art 6
lia: Json?                             // legitimate-interest assessment if LEGITIMATE_INTERESTS
legalBasisCitation: String?            // for LEGAL_OBLIGATION/PUBLIC_TASK
dataSubjectCategories: text[]          // Art 30(1)(c)
dataCategories: text[]                 // Art 30(1)(c)
specialCategories: SpecialCategory[]   // Art 9/10
art9Condition: Art9Condition?
recipientCategories: text[]            // Art 30(1)(d)
systemsAssets: text[]                  // where data lives (apps/DBs)
retentionPolicyId: FK -> RetentionPolicy   // Art 30(1)(f)
securityMeasures: Json                  // Art 30(1)(g)/Art 32 summary
privacyNoticeId: FK -> PrivacyNotice
dpiaId: FK -> Dpia?                      // if high risk
involvesInternationalTransfer: Boolean
processors: m2m -> Subprocessor
isActive, reviewDueAt
```

**DataSubjectRequest (DSAR, Art 15–22)**
```
id, orgId
type: DsarType
status: DsarStatus
subjectName, subjectEmail, subjectIdentifiers: Json
receivedAt, verifiedAt?, dueAt?, respondedAt?, closedAt?
identityVerified: Boolean, identityVerificationMethod: String?
extensionApplied: Boolean, extensionReason: String?, subjectNotifiedOfExtensionAt?
rejectionReason: DsarRejectionReason?, rejectionJustification: String?
fulfilmentMethod: String?, exportArtifactUrl: String?   // for ACCESS/PORTABILITY
affectedProcessingActivities: m2m -> ProcessingActivity
linkedProcessorActions: Json            // downstream erasure/rectification notices (Art 19)
assigneeId, notes
auditTrail: 1..* DsarEvent
```

**DsarEvent** (append-only): `id, dsarId, fromStatus, toStatus, action, actorId, timestamp, metadata Json`.

**Dpia (Art 35)**
```
id, orgId, processingActivityId
title, status: DpiaStatus
triggerCriteria: text[]                 // Art 35(3) + WP248 criteria matched
systematicDescription: Text             // Art 35(7)(a)
necessityProportionality: Text          // (b)
risks: Json[]  // {description, likelihood, severity, inherentRisk: RiskLevel}
mitigations: Json[] // {risk, measure, residualRisk: RiskLevel}
residualRisk: RiskLevel
dpoAdviceSought: Boolean, dpoAdvice: Text?     // Art 35(2)
dataSubjectViews: Text?                  // Art 35(9)
priorConsultationRequired: Boolean       // Art 36
priorConsultationRef, priorConsultationOutcome
approvedById, approvedAt, reviewDueAt
```

**Breach (Art 33/34)**
```
id, orgId
reference, title, description
breachTypes: BreachType[]               // CIA
discoveredAt                            // = awareness; starts 72h clock
authorityDeadlineAt                     // discoveredAt + 72h (computed)
occurredAt?, containedAt?
dataCategories: text[], specialCategoriesInvolved: SpecialCategory[]
approxDataSubjects: Int, approxRecords: Int
riskToIndividuals: RiskLevel
authorityNotification: NotificationDecision, authorityNotifiedAt?, authorityRef?
delayJustification: String?             // if > 72h (Art 33(1))
phasedNotification: Boolean
individualNotification: NotificationDecision, individualsNotifiedAt?, individualNotificationMethod?
individualExemptionReason: String?      // Art 34(3)
likelyConsequences: Text, measuresTaken: Text
isProcessorReported: Boolean, processorId?, processorReportedAt?   // Art 33(2)
status: BreachStatus
// satisfies Art 33(5) internal register regardless of notifiability
```

**ConsentRecord (Art 7)**
```
id, orgId
subjectId/subjectEmail
purpose: String, processingActivityId?
status: ConsentStatus
grantedAt, withdrawnAt?, expiresAt?
channel: ConsentChannel
noticeVersionId: FK -> PrivacyNotice    // exact text/version shown
consentText: Text                        // immutable snapshot
proof: Json                              // ip, userAgent, formId, screenshotUrl
isExplicit: Boolean                      // Art 9/49/22
parentalConsent: Boolean, ageVerified: Boolean   // Art 8
// append-only history table ConsentEvent for audit
```

**Subprocessor / Vendor (Art 28)**
```
id, orgId
name, serviceDescription
role: ControllerRole                    // usually PROCESSOR
subjectMatter, durationOfProcessing, natureAndPurpose
dataCategories: text[], dataSubjectCategories: text[]
dpaSigned: Boolean, dpaSignedAt?, dpaVersion?, dpaDocumentUrl?
authMode: SubprocessorAuthMode
subprocessorListUrl?, changeNoticeDays: Int
auditRights: Boolean, lastAuditAt?
securityAttestations: text[]            // SOC2, ISO27001 etc.
country, involvesTransfer: Boolean
transferMechanism: TransferMechanism?, sccModule?, sccSignedAt?, tiaId?
deleteOrReturnOnTermination: RetentionAction   // Art 28(3)(g)
```

**RetentionPolicy (Art 5(1)(e))**
```
id, orgId
name, dataCategory
trigger: RetentionTrigger, durationDays: Int
action: RetentionAction
legalHoldOverridable: Boolean
appliesToProcessingActivities: m2m
lastRunAt?, nextRunAt?
```

**Dpo (Art 37–39)**
```
id, orgId
name, email, phone
type: DpoType
appointedAt, publishedContactUrl?
notifiedSupervisoryAuthorityAt?
conflictOfInterestAttested: Boolean
assignedTasks: text[]                   // Art 39 task assignments
```

**Supporting entities:**
- **PrivacyNotice** — `id, orgId, version, effectiveFrom, contentUrl/markdown, art13_14FieldsChecklist Json` (Art 12/13/14).
- **TransferImpactAssessment (TIA)** — `id, orgId, subprocessorId, destinationCountry, lawAssessment Text, supplementaryMeasures text[], conclusion, residualRisk RiskLevel`.
- **DataProcessingAgreement (DPA)** — `id, orgId, partyId, role, documentUrl, signedAt, version, clausesChecklist Json` (Art 28(3)(a)–(h)).
- **SupervisoryAuthority** — `id, name, country, leadAuthority Boolean, contactUrl` (one-stop-shop / lead SA).
- **Control** + **ControlEvidence** + **RequirementMapping** — generic GRC primitives that link a GDPR article and/or SOC 2 TSC criterion to evidence (many-to-many; see §15).
- **AuditLog** — append-only across all sensitive records (accountability, Art 5(2)).

### 16.3 Suggested UI screens
- **ROPA register** (list + per-activity detail with all Art 30 fields; filter by role/special-category/transfer).
- **DSAR console** (queue with SLA countdown, Kanban by `DsarStatus`, per-request workflow, export builder, downstream-notification tracker).
- **DPIA workspace** (trigger questionnaire → assessment form → risk matrix → DPO review → prior-consultation tracker).
- **Breach incident manager** (intake with live 72h timer, risk decisioning, authority & individual notification tracking, breach register/export).
- **Consent dashboard** (consent records, withdrawal handling, notice-version management, proof viewer).
- **Vendor / sub-processor register** (DPA status, transfer mechanism, attestations, public sub-processor list + change notices).
- **Retention schedule manager** (policies, scheduled runs, deletion/anonymization audit log).
- **DPO & governance** (DPO record, policy library, training records, accountability evidence).
- **Transfers map** (per recipient/country mechanism + TIA status).
- **Compliance overview / control mapping** (GDPR articles ↔ SOC 2 Privacy P1–P8 ↔ evidence coverage %).

---

## 17. SLA / Time-Limit Quick Reference (for engine config)

| Obligation | Clock start | Limit | Extension |
|---|---|---|---|
| DSAR response (Art 12(3)) | identity verified | 1 month | +2 months (complex/numerous), notify in month 1 |
| DSAR "no action" notice (Art 12(4)) | receipt | 1 month | — |
| Breach → SA (Art 33(1)) | awareness | 72 hours | phased allowed; justify delay |
| Breach → individuals (Art 34(1)) | awareness/high-risk determination | without undue delay | — |
| Processor → controller breach (Art 33(2)) | processor awareness | without undue delay | — |
| Art 14 indirect-collection notice | obtaining data | reasonable period, ≤1 month | — |
| Prior consultation response (Art 36(2)) | SA receipt | up to 8 weeks | +6 weeks |

---

## 18. Penalties (context for risk scoring)

Two tiers (Art 83):
- **Up to €10m or 2% of global annual turnover** (higher) — e.g. Art 8, 11, 25–39, 42, 43 (records, security, DPO, processor obligations, etc.).
- **Up to €20m or 4% of global annual turnover** (higher) — e.g. Art 5, 6, 7, 9 (principles, lawful basis, consent, special categories), data-subject rights (12–22), transfers (44–49).

Useful for a `risk score` / prioritization feature.

---

## 19. Primary Sources (URLs)

- GDPR full text (EUR-Lex, Reg (EU) 2016/679): https://eur-lex.europa.eu/eli/reg/2016/679/oj
- GDPR article-by-article (GDPR-info.eu): https://gdpr-info.eu/
- EDPB guidelines index: https://www.edpb.europa.eu/our-work-tools/general-guidance/guidelines-recommendations-best-practices_en
- WP29/EDPB DPIA Guidelines (WP248 rev.01): https://ec.europa.eu/newsroom/article29/items/611236
- ICO Guide to GDPR / DSAR / ROPA / DPIA: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/
- EU Standard Contractual Clauses (2021): https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/standard-contractual-clauses-scc_en
- Adequacy decisions: https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en
- EU–US Data Privacy Framework: https://www.dataprivacyframework.gov/
- AICPA Trust Services Criteria (2017, rev. 2022): https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- ICO international transfers / IDTA: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/

---

*End of report.*
