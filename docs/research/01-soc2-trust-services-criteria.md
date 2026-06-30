# SOC 2 Trust Services Criteria — Full Control Framework & Control-Library Data Model

**Research deliverable for "OpenVanta" (GRC / compliance-automation platform).**
Scope of this report: the complete AICPA **Trust Services Criteria (TSC)** used in SOC 2 examinations — all Common Criteria (CC1.x–CC9.x) plus the supplemental criteria for **Availability (A1.x)**, **Confidentiality (C1.x)**, **Processing Integrity (PI1.x)**, and **Privacy (P1.x–P8.x)** — followed by a normalized, implementation-ready control-library data model and a ready-to-seed list of every criterion as structured records.

---

## 0. Background, versions, and how SOC 2 is structured

### 0.1 What the TSC is
The **Trust Services Criteria** are the control criteria published by the AICPA Assurance Services Executive Committee (ASEC) used in **SOC 2** (and SOC 3) engagements. The authoritative document is:

- **TSP Section 100 — *2017 Trust Services Criteria for Security, Availability, Processing Integrity, Confidentiality, and Privacy* (with revised Points of Focus — March 2020 update)**. AICPA.
  - Source: https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
  - Overview: https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2

> Note on dates: The current criteria are commonly called the **"2017 TSC."** The *points of focus* were revised (the PDF is frequently labeled "2022"). The criteria IDs (CC1.1, A1.1, etc.) have been stable since 2017. There is no "2022 TSC" renumbering — only refreshed points of focus and implementation guidance.

### 0.2 The five Trust Services Categories
A SOC 2 report covers one or more of five **categories**. **Security is mandatory** (it is the "common criteria"); the other four are optional and added based on the service commitments the organization makes.

| Category | Code prefix | Mandatory? | Theme |
|---|---|---|---|
| Security (a.k.a. "Common Criteria") | CC | **Yes** | Protection against unauthorized access (logical & physical), disclosure, and damage to systems. |
| Availability | A | No | System is available for operation and use per commitments/SLAs. |
| Confidentiality | C | No | Information designated confidential is protected per commitments. |
| Processing Integrity | PI | No | System processing is complete, valid, accurate, timely, authorized. |
| Privacy | P | No | Personal information is collected, used, retained, disclosed, disposed of per the entity's privacy notice and criteria. |

### 0.3 The Common Criteria map to the five categories
The **Common Criteria (CC series)** *are* the Security category. They are organized to align with the **COSO 2013 Internal Control — Integrated Framework** (CC1–CC5 map directly to the 17 COSO principles) plus SOC-2-specific supplemental criteria (CC6–CC9).

| CC group | Title | COSO component / SOC-2 extension |
|---|---|---|
| CC1 | Control Environment | COSO Component 1 (Principles 1–5) |
| CC2 | Communication and Information | COSO Component 4 (Principles 13–15) |
| CC3 | Risk Assessment | COSO Component 2 (Principles 6–9) |
| CC4 | Monitoring Activities | COSO Component 5 (Principles 16–17) |
| CC5 | Control Activities | COSO Component 3 (Principles 10–12) |
| CC6 | Logical and Physical Access Controls | SOC 2 supplemental |
| CC7 | System Operations | SOC 2 supplemental |
| CC8 | Change Management | SOC 2 supplemental |
| CC9 | Risk Mitigation | SOC 2 supplemental |

> Implementation note: In the AICPA document, CC1=Control Environment, CC2=Communication & Information, CC3=Risk Assessment, CC4=Monitoring, CC5=Control Activities. This ordering follows the COSO *presentation* order, **not** strict component numbering (note CC2 covers COSO component 4 and CC5 covers component 3). Seed the framework using the exact CC numbering below.

### 0.4 Type I vs Type II
- **SOC 2 Type I**: design of controls **as of a point in time** (suitability of design only).
- **SOC 2 Type II**: design **and operating effectiveness** over a **period** (typically 3–12 months). Type II requires evidence sampled across the period (the data model must therefore support time-bounded evidence and recurring tests).

### 0.5 Points of focus (PoF)
Each criterion has **points of focus** — illustrative attributes the auditor considers. PoF are **not** mandatory requirements (you do not have to satisfy every PoF), but they describe what "meeting the criterion" typically looks like. The data model below stores PoF as child records of a criterion.

---

## 1. COMMON CRITERIA (Security) — CC1.x through CC9.x

For each criterion: **Official ID**, **official description** (paraphrased faithfully from TSP §100; exact wording should be pulled from the licensed AICPA PDF for production seeding), **typical points of focus**, and **example evidence** an auditor expects.

> Legal note on wording: the AICPA criteria text is copyrighted. The descriptions below are accurate paraphrases suitable for internal product design and mapping. For the *verbatim* control text displayed to auditors, license the AICPA TSC PDF and store the official string in `Control.official_text`.

### CC1 — Control Environment (COSO Principles 1–5)

**CC1.1** — *The entity demonstrates a commitment to integrity and ethical values.*
- Points of focus: tone at the top set by board/management; documented standards of conduct / code of ethics; processes to evaluate adherence; timely handling of deviations.
- Example evidence: signed Code of Conduct + employee acknowledgments; HR onboarding records; whistleblower/ethics hotline policy; disciplinary action records.

**CC1.2** — *The board of directors demonstrates independence from management and exercises oversight of the development and performance of internal control.*
- Points of focus: board independence; board/committee charters; oversight of control responsibilities; relevant board expertise.
- Example evidence: board charter; board meeting minutes showing security/risk oversight; org chart showing board independence; audit committee composition.

**CC1.3** — *Management establishes, with board oversight, structures, reporting lines, and appropriate authorities and responsibilities in pursuit of objectives.*
- Points of focus: organizational structure; defined reporting lines; assignment of authority and responsibility; segregation of duties.
- Example evidence: org chart; documented roles & responsibilities (RACI); job descriptions; delegation-of-authority matrix.

**CC1.4** — *The entity demonstrates a commitment to attract, develop, and retain competent individuals in alignment with objectives.*
- Points of focus: competency requirements/job descriptions; recruiting & training; security awareness training; succession planning.
- Example evidence: training completion reports (security awareness); job descriptions with competencies; performance review records; certifications.

**CC1.5** — *The entity holds individuals accountable for their internal control responsibilities in the pursuit of objectives.*
- Points of focus: accountability via performance measures, incentives, and rewards; corrective action for control failures.
- Example evidence: performance evaluations tying to control responsibilities; documented disciplinary processes; KPIs tied to security responsibilities.

### CC2 — Communication and Information (COSO Principles 13–15)

**CC2.1** — *The entity obtains or generates and uses relevant, quality information to support the functioning of internal control.*
- Points of focus: identifies information requirements; captures internal & external data sources; processes data into quality information.
- Example evidence: data flow diagrams; system inventory / asset register; logging/monitoring dashboards; data classification documentation.

**CC2.2** — *The entity internally communicates information, including objectives and responsibilities for internal control, necessary to support the functioning of internal control.*
- Points of focus: communicates control responsibilities internally; communication channels (incl. anonymous); communicates objectives to personnel.
- Example evidence: published security policies on intranet; onboarding acknowledgments; internal newsletters/Slack announcements; security policy acceptance logs.

**CC2.3** — *The entity communicates with external parties regarding matters affecting the functioning of internal control.*
- Points of focus: communicates with customers, vendors, regulators; channels for external parties to report issues; communicates commitments and requirements externally.
- Example evidence: published Trust/Security page; customer-facing SLAs and DPAs; vendor security requirements; public security contact / responsible-disclosure policy.

### CC3 — Risk Assessment (COSO Principles 6–9)

**CC3.1** — *The entity specifies objectives with sufficient clarity to enable the identification and assessment of risks relating to objectives.*
- Points of focus: operational, reporting, and compliance objectives defined; reflects service commitments and system requirements.
- Example evidence: documented business/security objectives; service commitments register; system requirements documentation.

**CC3.2** — *The entity identifies risks to the achievement of its objectives across the entity and analyzes risks as a basis for determining how the risks should be managed.*
- Points of focus: identifies risks at entity & activity levels; analyzes internal & external factors; assesses likelihood & impact; considers fraud and vendor/third-party risk.
- Example evidence: risk register with likelihood/impact scoring; annual risk assessment report; threat modeling docs; risk assessment methodology.

**CC3.3** — *The entity considers the potential for fraud in assessing risks to the achievement of objectives.*
- Points of focus: considers fraud types (fraudulent reporting, asset misappropriation, corruption); assesses incentives/pressures, opportunities, and rationalizations.
- Example evidence: fraud risk assessment section of risk register; segregation-of-duties analysis; access reviews mitigating fraud.

**CC3.4** — *The entity identifies and assesses changes that could significantly impact the system of internal control.*
- Points of focus: assesses changes in external environment, business model, and leadership; integrates change assessment into risk process.
- Example evidence: change-impact assessments; risk register updates tied to org/tech changes; periodic risk reassessment cadence evidence.

### CC4 — Monitoring Activities (COSO Principles 16–17)

**CC4.1** — *The entity selects, develops, and performs ongoing and/or separate evaluations to ascertain whether the components of internal control are present and functioning.*
- Points of focus: mix of ongoing and separate evaluations; uses knowledgeable evaluators; adjusts scope/frequency based on risk; baseline understanding.
- Example evidence: internal audit reports; continuous control monitoring dashboards; vulnerability scan schedules; penetration test reports; self-assessment results.

**CC4.2** — *The entity evaluates and communicates internal control deficiencies in a timely manner to those parties responsible for taking corrective action, including senior management and the board of directors, as appropriate.*
- Points of focus: assesses results; communicates deficiencies to responsible parties; monitors remediation.
- Example evidence: deficiency/finding tracker; remediation tickets (Jira/Linear); management/board reporting of control issues; POA&M (plan of action & milestones).

### CC5 — Control Activities (COSO Principles 10–12)

**CC5.1** — *The entity selects and develops control activities that contribute to the mitigation of risks to the achievement of objectives to acceptable levels.*
- Points of focus: integrates with risk assessment; considers entity-specific factors; mix of control types (manual/automated, preventive/detective).
- Example evidence: control matrix mapping risks→controls; documented control procedures; control design documentation.

**CC5.2** — *The entity also selects and develops general control activities over technology to support the achievement of objectives.*
- Points of focus: dependency between tech and business processes; controls over tech infrastructure, security management, acquisition/development/maintenance.
- Example evidence: ITGC documentation; IAM control procedures; SDLC controls; infrastructure hardening standards.

**CC5.3** — *The entity deploys control activities through policies that establish what is expected and in procedures that put policies into action.*
- Points of focus: policies establish expectations; procedures operationalize policies; responsible personnel; timely performance; corrective actions; reassessment.
- Example evidence: full policy library with version history and approval dates; procedure documents; annual policy review/approval records.

### CC6 — Logical and Physical Access Controls (SOC 2 supplemental)

**CC6.1** — *The entity implements logical access security software, infrastructure, and architectures over protected information assets to protect them from security events to meet the entity's objectives.*
- Points of focus: identifies & manages assets; restricts logical access; manages identification/authentication; protects credentials; encryption of data at rest; protects encryption keys.
- Example evidence: IAM/SSO configuration; password & MFA policy + enforcement screenshots; encryption-at-rest config (KMS, disk encryption); asset inventory; network architecture diagram.

**CC6.2** — *Prior to issuing system credentials and granting system access, the entity registers and authorizes new internal and external users whose access is administered by the entity. For those users whose access is administered by the entity, user system credentials are removed when user access is no longer authorized.*
- Points of focus: access provisioning is authorized; registration/authorization workflow; timely deprovisioning on termination.
- Example evidence: access request/approval tickets; onboarding & offboarding checklists; deprovisioning logs showing timely removal; HRIS-to-IAM sync.

**CC6.3** — *The entity authorizes, modifies, or removes access to data, software, functions, and other protected information assets based on roles, responsibilities, or the system design and changes, giving consideration to the concepts of least privilege and segregation of duties, to meet the entity's objectives.*
- Points of focus: role-based access; least privilege & segregation of duties; periodic access review/recertification.
- Example evidence: RBAC role definitions; quarterly/periodic user access reviews with sign-off; segregation-of-duties matrix; access modification tickets.

**CC6.4** — *The entity restricts physical access to facilities and protected information assets (for example, data center facilities, back-up media storage, and other sensitive locations) to authorized personnel to meet the entity's objectives.*
- Points of focus: physical access authorization & restriction; periodic physical access review; badge/visitor controls.
- Example evidence: data center SOC 2 reports (if cloud-hosted, e.g. AWS/GCP) ; badge access logs; visitor logs; physical access review records.

**CC6.5** — *The entity discontinues logical and physical protections over physical assets only after the ability to read or recover data and software from those assets has been diminished and is no longer required to meet the entity's objectives.*
- Points of focus: secure data disposal; sanitization/destruction of media before disposal/reuse.
- Example evidence: media destruction / data sanitization policy; certificates of destruction; cloud provider decommissioning attestations.

**CC6.6** — *The entity implements logical access security measures to protect against threats from sources outside its system boundaries.*
- Points of focus: restricts external access points; protects boundaries (firewalls, WAF); identification/authentication for external access; protects against external threats.
- Example evidence: firewall / security group rules; WAF config; VPN config; IDS/IPS; network penetration test results.

**CC6.7** — *The entity restricts the transmission, movement, and removal of information to authorized internal and external users and processes, and protects it during transmission, movement, or removal to meet the entity's objectives.*
- Points of focus: encryption in transit (TLS); restricts use of removable media; data loss prevention; protects mobile devices.
- Example evidence: TLS/HTTPS configuration & SSL Labs scan; MDM policy; DLP configuration; removable-media policy.

**CC6.8** — *The entity implements controls to prevent or detect and act upon the introduction of unauthorized or malicious software to meet the entity's objectives.*
- Points of focus: anti-malware/EDR; restricts software installation; detects unauthorized software; vulnerability scanning.
- Example evidence: EDR/antivirus deployment coverage report; allowlisting policy; vulnerability scan results; file integrity monitoring.

### CC7 — System Operations (SOC 2 supplemental)

**CC7.1** — *To meet its objectives, the entity uses detection and monitoring procedures to identify (1) changes to configurations that result in the introduction of new vulnerabilities, and (2) susceptibilities to newly discovered vulnerabilities.*
- Points of focus: configuration standards/baselines; vulnerability scanning; monitoring for new vulnerabilities.
- Example evidence: hardening baselines (CIS benchmarks); recurring vulnerability scan reports; configuration management tooling output; SIEM config-change alerts.

**CC7.2** — *The entity monitors system components and the operation of those components for anomalies that are indicative of malicious acts, natural disasters, and errors affecting the entity's ability to meet its objectives; anomalies are analyzed to determine whether they represent security events.*
- Points of focus: monitoring infrastructure for anomalies; logging; defined event thresholds; analysis of anomalies.
- Example evidence: SIEM dashboards & alerts; log aggregation (e.g., Datadog/Splunk); alerting thresholds config; on-call/monitoring runbooks.

**CC7.3** — *The entity evaluates security events to determine whether they could or have resulted in a failure of the entity to meet its objectives (security incidents) and, if so, takes actions to prevent or address such failures.*
- Points of focus: responds to security events; evaluates impact; determines if it's an incident.
- Example evidence: incident response policy; triaged security event/incident tickets; incident severity classification records.

**CC7.4** — *The entity responds to identified security incidents by executing a defined incident response program to understand, contain, remediate, and communicate security incidents, as appropriate.*
- Points of focus: defined IR program with roles; containment/remediation; communication; root cause; recovery.
- Example evidence: incident response plan with defined roles; tabletop exercise records; post-incident/postmortem reports; breach notification procedures.

**CC7.5** — *The entity identifies, develops, and implements activities to recover from identified security incidents.*
- Points of focus: restores operations; root-cause remediation; lessons learned; improvement of controls.
- Example evidence: postmortems with corrective actions; recovery procedures executed; remediation tracking tickets.

### CC8 — Change Management (SOC 2 supplemental)

**CC8.1** — *The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes to infrastructure, data, software, and procedures to meet its objectives.*
- Points of focus: change management process; testing before deployment; segregation of dev/test/prod; emergency changes; baseline configuration; approval & documentation.
- Example evidence: pull-request review records (GitHub PRs with required reviews); CI/CD pipeline config; change tickets with approvals; separate dev/staging/prod environments; rollback procedures; emergency change records.

### CC9 — Risk Mitigation (SOC 2 supplemental)

**CC9.1** — *The entity identifies, selects, and develops risk mitigation activities for risks arising from potential business disruptions.*
- Points of focus: business continuity & disaster recovery planning; insurance; mitigation of disruption risk.
- Example evidence: business continuity plan (BCP); disaster recovery plan (DRP) + test results; cyber insurance policy; backup & restore test evidence.

**CC9.2** — *The entity assesses and manages risks associated with vendors and business partners.*
- Points of focus: vendor due diligence; vendor risk assessment; vendor agreements with security/confidentiality terms; ongoing vendor monitoring; vendor offboarding.
- Example evidence: vendor inventory/register with risk tiers; collected vendor SOC 2 reports; signed DPAs/MSAs with security clauses; annual vendor reviews.

---

## 2. AVAILABILITY — A1.x (supplemental category)

**A1.1** — *The entity maintains, monitors, and evaluates current processing capacity and use of system components (infrastructure, data, and software) to manage capacity demand and to enable the implementation of additional capacity to help meet its objectives.*
- Points of focus: capacity monitoring; forecasting demand; scaling.
- Example evidence: capacity/utilization dashboards; autoscaling configuration; capacity planning docs; resource utilization alerts.

**A1.2** — *The entity authorizes, designs, develops or acquires, implements, operates, approves, maintains, and monitors environmental protections, software, data backup processes, and recovery infrastructure to meet its objectives.*
- Points of focus: environmental protections (power, fire, HVAC — typically inherited from cloud provider); backups; DR infrastructure.
- Example evidence: backup configuration & success logs; backup restoration test results; cloud provider environmental controls (data center SOC report); redundancy/HA architecture; DR site/region config.

**A1.3** — *The entity tests recovery plan procedures supporting system recovery to meet its objectives.*
- Points of focus: DR/BCP testing; documented test results; remediation of test gaps.
- Example evidence: DR test plan & results; failover test records; backup restore test logs with timestamps.

---

## 3. CONFIDENTIALITY — C1.x (supplemental category)

**C1.1** — *The entity identifies and maintains confidential information to meet the entity's objectives related to confidentiality.*
- Points of focus: identifies confidential information; data classification; protects confidential info throughout retention.
- Example evidence: data classification policy & inventory; data classification tagging; confidentiality designations in contracts; encryption of confidential data.

**C1.2** — *The entity disposes of confidential information to meet the entity's objectives related to confidentiality.*
- Points of focus: identifies confidential info for disposal; secure disposal/destruction per retention.
- Example evidence: data retention & disposal policy; secure deletion logs; certificates of destruction; automated TTL/retention configuration.

---

## 4. PROCESSING INTEGRITY — PI1.x (supplemental category)

**PI1.1** — *The entity obtains or generates, uses, and communicates relevant, quality information regarding the objectives related to processing, including definitions of data processed and product and service specifications, to support the use of products and services.*
- Points of focus: defines data and processing specifications; communicates processing definitions.
- Example evidence: data dictionary; processing/spec documentation; API/product specifications; SLAs defining processing expectations.

**PI1.2** — *The entity implements policies and procedures over system inputs, including controls over completeness and accuracy, to result in products, services, and reporting to meet the entity's objectives.*
- Points of focus: input validation; completeness & accuracy of inputs; error handling at input.
- Example evidence: input validation rules/code; schema validation; input error logs & handling; data quality checks at ingest.

**PI1.3** — *The entity implements policies and procedures over system processing to result in products, services, and reporting to meet the entity's objectives.*
- Points of focus: processing is complete, accurate, timely, authorized; detects/corrects processing errors.
- Example evidence: processing reconciliation reports; job success/failure monitoring; data integrity checks; idempotency/transaction controls.

**PI1.4** — *The entity implements policies and procedures to make available or deliver output completely, accurately, and timely in accordance with specifications to meet the entity's objectives.*
- Points of focus: output completeness/accuracy; output distributed only to authorized parties; output timeliness.
- Example evidence: output validation; delivery confirmation logs; access controls on output; reconciliation of output vs input.

**PI1.5** — *The entity implements policies and procedures to store inputs, items in processing, and outputs completely, accurately, and timely in accordance with system specifications to meet the entity's objectives.*
- Points of focus: storage completeness/accuracy; protects stored items; backup/archival of processing data.
- Example evidence: data storage integrity checks; backups of in-flight/processed data; checksums/hashing; archival retention config.

---

## 5. PRIVACY — P1.x through P8.x (supplemental category)

The Privacy category is organized around the data lifecycle: **Notice → Choice/Consent → Collection → Use/Retention/Disposal → Access → Disclosure → Quality → Monitoring/Enforcement.**

### P1 — Notice and Communication of Objectives
**P1.1** — *The entity provides notice to data subjects about its privacy practices to meet the entity's objectives related to privacy. The notice is updated and communicated to data subjects in a timely manner for changes to the entity's privacy practices, including changes in the use of personal information.*
- Points of focus: privacy notice content (purposes, choices, rights); timely communication of changes.
- Example evidence: published privacy policy/notice; version history; change notifications to users; consent banner copy.

### P2 — Choice and Consent
**P2.1** — *The entity communicates choices available regarding the collection, use, retention, disclosure, and disposal of personal information to data subjects and obtains consent, if required, for the collection, use, retention, disclosure, and disposal of personal information to meet the entity's objectives related to privacy.*
- Points of focus: communicates choices; obtains/ documents consent; consent for sensitive data; mechanism to withdraw consent.
- Example evidence: consent management records; cookie consent logs; opt-in/opt-out records; preference center; consent withdrawal handling.

### P3 — Collection
**P3.1** — *Personal information is collected consistent with the entity's objectives related to privacy.*
- Points of focus: collection limited to identified purposes; lawful collection; consent for collection.
- Example evidence: data collection inventory mapped to purposes; data minimization review; lawful basis documentation (GDPR Art. 6).

**P3.2** — *For information requiring explicit consent, the entity communicates the need for such consent, as well as the consequences of a failure to provide consent for the request for personal information, and obtains the consent prior to the collection of the information to meet the entity's objectives related to privacy.*
- Points of focus: explicit consent for sensitive/special-category data; communicates consequences; obtains consent before collection.
- Example evidence: explicit consent capture for sensitive data; consent UI text; timestamped consent records.

### P4 — Use, Retention, and Disposal
**P4.1** — *The entity limits the use of personal information to the purposes identified in the entity's objectives related to privacy.*
- Points of focus: use limited to consented purposes; controls preventing unauthorized use.
- Example evidence: purpose-limitation policy; access controls by purpose; processing records (GDPR Art. 30 RoPA).

**P4.2** — *The entity retains personal information consistent with the entity's objectives related to privacy.*
- Points of focus: retention per stated purposes/legal requirements; retention schedule.
- Example evidence: data retention schedule; automated retention/TTL enforcement; retention policy.

**P4.3** — *The entity securely disposes of personal information to meet the entity's objectives related to privacy.*
- Points of focus: secure disposal when no longer needed; disposal of all copies/backups.
- Example evidence: deletion logs; data subject erasure (GDPR Art. 17) workflow records; certificates of destruction; backup purge procedures.

### P5 — Access
**P5.1** — *The entity grants identified and authenticated data subjects the ability to access their stored personal information for review and, upon request, provides physical or electronic copies of that information to data subjects to meet the entity's objectives related to privacy. If access is denied, data subjects are informed of the denial and reason for such denial, as required, to meet the entity's objectives related to privacy.*
- Points of focus: authenticates data subject; provides access (DSAR); communicates denials with reasons.
- Example evidence: DSAR (data subject access request) workflow & logs; identity verification process; access request response records (GDPR Art. 15).

**P5.2** — *The entity corrects, amends, or appends personal information based on information provided by data subjects and communicates such information to third parties, as committed or required, to meet the entity's objectives related to privacy. If a request for correction is denied, data subjects are informed of the denial and reason for such denial to meet the entity's objectives related to privacy.*
- Points of focus: rectification of data (GDPR Art. 16); propagation to third parties; communicates denial.
- Example evidence: rectification request logs; data correction workflow; third-party notification records.

### P6 — Disclosure and Notification
**P6.1** — *The entity discloses personal information to third parties with the explicit consent of data subjects, and such consent is obtained prior to disclosure to meet the entity's objectives related to privacy.*
- Example evidence: disclosure consent records; data sharing agreements; disclosure logs.

**P6.2** — *The entity creates and retains a complete, accurate, and timely record of authorized disclosures of personal information to meet the entity's objectives related to privacy.*
- Example evidence: disclosure log/register; audit trail of data shared with third parties.

**P6.3** — *The entity creates and retains a complete, accurate, and timely record of detected or reported unauthorized disclosures (including breaches) of personal information to meet the entity's objectives related to privacy.*
- Example evidence: breach/incident register; unauthorized disclosure records; breach log (GDPR Art. 33(5) record-keeping).

**P6.4** — *The entity obtains privacy commitments from vendors and other third parties who have access to personal information to meet the entity's objectives related to privacy.*
- Example evidence: signed DPAs / data processing agreements; vendor privacy commitments; vendor due diligence on privacy.

**P6.5** — *The entity obtains commitments from vendors and other third parties with access to personal information to notify the entity in the event of actual or suspected unauthorized disclosures of personal information. Such notifications are reported to appropriate personnel and acted on in accordance with established incident response procedures to meet the entity's objectives related to privacy.*
- Example evidence: vendor breach-notification clauses in DPAs; sub-processor notification logs; IR integration with vendor notices.

**P6.6** — *The entity provides notification of breaches and incidents to affected data subjects, regulators, and others to meet the entity's objectives related to privacy.*
- Example evidence: breach notification procedures & templates; regulator notification records (GDPR Art. 33/34 — 72-hour rule); data-subject notification logs.

**P6.7** — *The entity provides data subjects with an accounting of the personal information held and disclosure of the data subjects' personal information, upon the data subjects' request, to meet the entity's objectives related to privacy.*
- Example evidence: accounting-of-disclosures reports; DSAR responses including disclosure history.

### P7 — Quality
**P7.1** — *The entity collects and maintains accurate, up-to-date, complete, and relevant personal information to meet the entity's objectives related to privacy.*
- Points of focus: data accuracy/completeness; mechanisms for data subjects to update; periodic data quality review.
- Example evidence: data quality controls; user self-service profile update; data validation rules; periodic data accuracy reviews.

### P8 — Monitoring and Enforcement
**P8.1** — *The entity implements a process for receiving, addressing, resolving, and communicating the resolution of inquiries, complaints, and disputes from data subjects and others and periodically monitors compliance to meet the entity's objectives related to privacy, including a process to address deficiencies and to revise policies and procedures.*
- Points of focus: privacy complaint/inquiry handling; compliance monitoring; corrective action; periodic privacy review.
- Example evidence: privacy complaint log & resolution records; privacy compliance monitoring reports; privacy program review records; DPO contact channel (GDPR Art. 38/39).

---

## 6. Summary counts (for seeding & validation)

| Category | Criteria | Count |
|---|---|---|
| CC1 Control Environment | CC1.1–CC1.5 | 5 |
| CC2 Communication & Information | CC2.1–CC2.3 | 3 |
| CC3 Risk Assessment | CC3.1–CC3.4 | 4 |
| CC4 Monitoring Activities | CC4.1–CC4.2 | 2 |
| CC5 Control Activities | CC5.1–CC5.3 | 3 |
| CC6 Logical & Physical Access | CC6.1–CC6.8 | 8 |
| CC7 System Operations | CC7.1–CC7.5 | 5 |
| CC8 Change Management | CC8.1 | 1 |
| CC9 Risk Mitigation | CC9.1–CC9.2 | 2 |
| **Common Criteria total** | | **33** |
| Availability | A1.1–A1.3 | 3 |
| Confidentiality | C1.1–C1.2 | 2 |
| Processing Integrity | PI1.1–PI1.5 | 5 |
| Privacy | P1.1, P2.1, P3.1–P3.2, P4.1–P4.3, P5.1–P5.2, P6.1–P6.7, P7.1, P8.1 | 18 |
| **All-categories total** | | **61** |

> When all five categories are in scope, the full TSC has **61 criteria**. Security-only (the common case for a first SOC 2) = **33 criteria**.

---

## 7. Normalized control-library data model

### 7.1 Conceptual model
The model separates **regulatory criteria (immutable, framework-defined)** from **the organization's controls (mutable, tenant-defined)**, joined many-to-many. A single internal control can satisfy multiple criteria (and multiple frameworks — e.g. one MFA control maps to SOC 2 CC6.1, ISO 27001 A.9, and GDPR Art. 32). Evidence and tests attach to controls; status rolls up.

```
Framework 1──* FrameworkCriterion *──* ControlMapping *──1 Control
                     │                                      │
                     │ 1                                  1  │
                     *                                       *
              CriterionPointOfFocus              ControlEvidence *──1 EvidenceItem
                                                 ControlTest  1──* TestRun
                                                 Control 1──* ControlOwner ─* User
```

### 7.2 Entities (Prisma-flavored, but DB-agnostic)

```prisma
// ---------- Framework & criteria (reference data, seeded) ----------

model Framework {
  id          String   @id @default(cuid())
  key         String   @unique          // "SOC2", "GDPR", "ISO27001"
  name        String                    // "SOC 2 (2017 TSC)"
  version     String                    // "2017 (rev. 2022 PoF)"
  authority   String                    // "AICPA"
  sourceUrl   String?
  description String?
  criteria    FrameworkCriterion[]
  createdAt   DateTime @default(now())
}

model FrameworkCriterion {
  id            String   @id @default(cuid())
  frameworkId   String
  framework     Framework @relation(fields: [frameworkId], references: [id])
  code          String                  // "CC6.1", "A1.2", "P6.6"
  category      CriterionCategory       // enum below
  group         String                  // "CC6", "A1", "P6"
  title         String                  // short title
  description   String   @db.Text       // plain-language description
  officialText  String?  @db.Text       // verbatim AICPA text (licensed)
  cosoPrinciple String?                 // e.g. "Principle 12" for CC1-CC5
  sortOrder     Int
  pointsOfFocus CriterionPointOfFocus[]
  mappings      ControlMapping[]
  @@unique([frameworkId, code])
  @@index([frameworkId, category])
}

model CriterionPointOfFocus {
  id           String   @id @default(cuid())
  criterionId  String
  criterion    FrameworkCriterion @relation(fields: [criterionId], references: [id])
  text         String   @db.Text
  sortOrder    Int
}

// ---------- Tenant controls (mutable) ----------

model Control {
  id           String   @id @default(cuid())
  tenantId     String                    // multi-tenant scoping
  key          String                    // human key e.g. "AC-MFA-01"
  name         String
  description  String   @db.Text
  controlType  ControlType               // PREVENTIVE / DETECTIVE / CORRECTIVE
  automation   AutomationType            // MANUAL / AUTOMATED / HYBRID
  status       ControlStatus  @default(NOT_ASSESSED)
  frequency    TestFrequency?            // how often the control/test runs
  lastTestedAt DateTime?
  nextDueAt    DateTime?
  owners       ControlOwner[]
  mappings     ControlMapping[]
  evidence     ControlEvidence[]
  tests        ControlTest[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  @@unique([tenantId, key])
  @@index([tenantId, status])
}

model ControlMapping {            // M:N control <-> criterion
  id           String   @id @default(cuid())
  controlId    String
  control      Control  @relation(fields: [controlId], references: [id])
  criterionId  String
  criterion    FrameworkCriterion @relation(fields: [criterionId], references: [id])
  coverage     CoverageLevel @default(FULL)   // FULL / PARTIAL
  note         String?
  @@unique([controlId, criterionId])
}

model ControlOwner {
  id        String   @id @default(cuid())
  controlId String
  control   Control  @relation(fields: [controlId], references: [id])
  userId    String
  role      OwnerRole               // OWNER / APPROVER / CONTRIBUTOR
  @@unique([controlId, userId, role])
}

// ---------- Evidence & tests ----------

model EvidenceItem {              // a reusable artifact (file, link, integration pull)
  id          String   @id @default(cuid())
  tenantId    String
  title       String
  type        EvidenceType         // FILE / SCREENSHOT / URL / API_PULL / ATTESTATION / TICKET / LOG_EXPORT / CONFIG
  source      String?              // integration source e.g. "aws", "github", "okta", "manual"
  storageRef  String?              // S3 key / URL
  collectedAt DateTime
  validFrom   DateTime?            // for Type II period coverage
  validUntil  DateTime?
  freshnessTtl Int?                // days until re-collection required
  metadata    Json?
  links       ControlEvidence[]
}

model ControlEvidence {           // M:N control <-> evidence
  id           String  @id @default(cuid())
  controlId    String
  control      Control @relation(fields: [controlId], references: [id])
  evidenceId   String
  evidence     EvidenceItem @relation(fields: [evidenceId], references: [id])
  @@unique([controlId, evidenceId])
}

model ControlTest {               // a defined test/check for a control
  id            String   @id @default(cuid())
  controlId     String
  control       Control  @relation(fields: [controlId], references: [id])
  name          String
  testType      TestType           // AUTOMATED_CHECK / MANUAL_REVIEW / INSPECTION / REPERFORMANCE / OBSERVATION / INQUIRY
  frequency     TestFrequency
  procedure     String   @db.Text  // what the auditor/automation does
  runs          TestRun[]
}

model TestRun {
  id          String   @id @default(cuid())
  testId      String
  test        ControlTest @relation(fields: [testId], references: [id])
  runAt       DateTime @default(now())
  result      TestResult           // PASS / FAIL / WARN / SKIPPED
  detail      String?  @db.Text
  evidenceRef String?              // pointer to EvidenceItem produced
}
```

### 7.3 Enums

```prisma
enum CriterionCategory {
  SECURITY          // CC series
  AVAILABILITY      // A
  CONFIDENTIALITY   // C
  PROCESSING_INTEGRITY // PI
  PRIVACY           // P
}

enum ControlStatus {
  OK                // operating effectively
  AT_RISK           // operating but with issues / evidence stale soon
  FAILING           // not operating effectively / failed test
  NOT_APPLICABLE    // scoped out (document justification)
  NOT_ASSESSED      // newly created / no evidence yet
}

enum ControlType        { PREVENTIVE  DETECTIVE  CORRECTIVE }
enum AutomationType     { MANUAL  AUTOMATED  HYBRID }
enum CoverageLevel      { FULL  PARTIAL }
enum OwnerRole          { OWNER  APPROVER  CONTRIBUTOR }
enum EvidenceType       { FILE  SCREENSHOT  URL  API_PULL  ATTESTATION  TICKET  LOG_EXPORT  CONFIG  POLICY_DOC }
enum TestType           { AUTOMATED_CHECK  MANUAL_REVIEW  INSPECTION  REPERFORMANCE  OBSERVATION  INQUIRY }
enum TestResult         { PASS  FAIL  WARN  SKIPPED }
enum TestFrequency      { CONTINUOUS  DAILY  WEEKLY  MONTHLY  QUARTERLY  SEMI_ANNUAL  ANNUAL  AD_HOC }
```

### 7.4 Status roll-up logic (suggested)
- **Control.status** is derived from latest `TestRun.result` of its tests + evidence freshness:
  - all tests PASS and evidence fresh → `OK`
  - any test PASS but evidence within X days of `freshnessTtl` expiry, or a WARN → `AT_RISK`
  - any required test FAIL or required evidence missing/expired → `FAILING`
  - explicitly scoped out → `NOT_APPLICABLE` (require `note` justification)
  - no tests/evidence yet → `NOT_ASSESSED`
- **Criterion coverage** = aggregate of mapped controls: a criterion is "covered" only if ≥1 mapped control is `OK` with `coverage=FULL` (or a combination of `PARTIAL` controls fully covering it).
- **Framework readiness %** = covered criteria / total in-scope criteria.

### 7.5 Why this shape
- **Framework/Criterion are immutable reference data** → seed once, version with the framework; never edited per tenant.
- **Control ↔ Criterion is many-to-many** → enables cross-framework reuse (one control satisfies SOC 2 + ISO + GDPR), the core value-prop of a Vanta-like tool.
- **Evidence is a first-class reusable entity** → the same SOC 2 report or access-review export satisfies many controls; avoids duplication and supports Type II period validity (`validFrom`/`validUntil`) and freshness (`freshnessTtl`).
- **Tests + TestRuns** separate the *definition* of a check from its *time-series results* → required for continuous monitoring dashboards and Type II evidence-over-time.

---

## 8. Suggested UI screens (for the build agent)

1. **Framework overview / readiness dashboard** — per framework (SOC 2, GDPR): % criteria covered, donut of control statuses (OK/At Risk/Failing/N/A/Not assessed), upcoming evidence-refresh due dates.
2. **Criteria explorer** — tree by category → group → criterion (CC1 → CC1.1…). Each criterion shows description, points of focus, mapped controls, and live coverage status.
3. **Control detail** — description, owners, type/automation, mapped criteria (multi-framework chips), attached evidence (with freshness badges), test history timeline, status.
4. **Control library / list** — filter by status, category, owner, framework; bulk-assign owners.
5. **Evidence library** — all evidence items, source (integration vs manual), validity window, which controls use each; "stale evidence" filter.
6. **Tests & monitoring** — automated check results feed, pass/fail trend, alerting on new failures.
7. **Owner "my controls" view** — controls I own that are at risk / due soon.
8. **Audit/export view** — generate the control matrix mapping criteria → controls → evidence for the auditor; Type I (design) vs Type II (period) toggle.
9. **Vendor / third-party register** (CC9.2, P6.4–P6.5) — vendor list, risk tier, collected SOC 2 reports/DPAs, review dates.
10. **Policy library** (CC5.3) — versioned policies, approval dates, acknowledgment tracking.

---

## 9. Ready-to-seed structured records — ALL Common Criteria (CC1.x–CC9.x)

JSON array of `{ id, category, group, title, description }`. `category` is `SECURITY` for all CC. Descriptions are concise plain-language; replace `officialText` from the licensed AICPA PDF for verbatim display.

```json
[
  { "id": "CC1.1", "category": "SECURITY", "group": "CC1", "title": "Commitment to integrity and ethical values", "description": "The entity demonstrates a commitment to integrity and ethical values." },
  { "id": "CC1.2", "category": "SECURITY", "group": "CC1", "title": "Board independence and oversight", "description": "The board of directors demonstrates independence from management and exercises oversight of the development and performance of internal control." },
  { "id": "CC1.3", "category": "SECURITY", "group": "CC1", "title": "Structures, reporting lines, authority and responsibility", "description": "Management establishes, with board oversight, structures, reporting lines, and appropriate authorities and responsibilities in pursuit of objectives." },
  { "id": "CC1.4", "category": "SECURITY", "group": "CC1", "title": "Commitment to competence", "description": "The entity demonstrates a commitment to attract, develop, and retain competent individuals in alignment with objectives." },
  { "id": "CC1.5", "category": "SECURITY", "group": "CC1", "title": "Accountability for internal control", "description": "The entity holds individuals accountable for their internal control responsibilities in the pursuit of objectives." },

  { "id": "CC2.1", "category": "SECURITY", "group": "CC2", "title": "Quality information", "description": "The entity obtains or generates and uses relevant, quality information to support the functioning of internal control." },
  { "id": "CC2.2", "category": "SECURITY", "group": "CC2", "title": "Internal communication", "description": "The entity internally communicates information, including objectives and responsibilities for internal control, necessary to support the functioning of internal control." },
  { "id": "CC2.3", "category": "SECURITY", "group": "CC2", "title": "External communication", "description": "The entity communicates with external parties regarding matters affecting the functioning of internal control." },

  { "id": "CC3.1", "category": "SECURITY", "group": "CC3", "title": "Specify objectives", "description": "The entity specifies objectives with sufficient clarity to enable the identification and assessment of risks relating to objectives." },
  { "id": "CC3.2", "category": "SECURITY", "group": "CC3", "title": "Identify and analyze risk", "description": "The entity identifies risks to the achievement of its objectives across the entity and analyzes risks as a basis for determining how the risks should be managed." },
  { "id": "CC3.3", "category": "SECURITY", "group": "CC3", "title": "Consider fraud risk", "description": "The entity considers the potential for fraud in assessing risks to the achievement of objectives." },
  { "id": "CC3.4", "category": "SECURITY", "group": "CC3", "title": "Identify and assess change", "description": "The entity identifies and assesses changes that could significantly impact the system of internal control." },

  { "id": "CC4.1", "category": "SECURITY", "group": "CC4", "title": "Ongoing and separate evaluations", "description": "The entity selects, develops, and performs ongoing and/or separate evaluations to ascertain whether the components of internal control are present and functioning." },
  { "id": "CC4.2", "category": "SECURITY", "group": "CC4", "title": "Evaluate and communicate deficiencies", "description": "The entity evaluates and communicates internal control deficiencies in a timely manner to those parties responsible for taking corrective action, including senior management and the board of directors, as appropriate." },

  { "id": "CC5.1", "category": "SECURITY", "group": "CC5", "title": "Select and develop control activities", "description": "The entity selects and develops control activities that contribute to the mitigation of risks to the achievement of objectives to acceptable levels." },
  { "id": "CC5.2", "category": "SECURITY", "group": "CC5", "title": "Technology general controls", "description": "The entity also selects and develops general control activities over technology to support the achievement of objectives." },
  { "id": "CC5.3", "category": "SECURITY", "group": "CC5", "title": "Deploy through policies and procedures", "description": "The entity deploys control activities through policies that establish what is expected and in procedures that put policies into action." },

  { "id": "CC6.1", "category": "SECURITY", "group": "CC6", "title": "Logical access security architecture", "description": "The entity implements logical access security software, infrastructure, and architectures over protected information assets to protect them from security events to meet the entity's objectives." },
  { "id": "CC6.2", "category": "SECURITY", "group": "CC6", "title": "User registration and deprovisioning", "description": "Prior to issuing system credentials and granting system access, the entity registers and authorizes new internal and external users; credentials are removed when access is no longer authorized." },
  { "id": "CC6.3", "category": "SECURITY", "group": "CC6", "title": "Role-based access, least privilege, segregation of duties", "description": "The entity authorizes, modifies, or removes access based on roles, responsibilities, or system design, giving consideration to least privilege and segregation of duties." },
  { "id": "CC6.4", "category": "SECURITY", "group": "CC6", "title": "Physical access controls", "description": "The entity restricts physical access to facilities and protected information assets to authorized personnel to meet the entity's objectives." },
  { "id": "CC6.5", "category": "SECURITY", "group": "CC6", "title": "Secure data and media disposal", "description": "The entity discontinues logical and physical protections over physical assets only after the ability to read or recover data and software has been diminished and is no longer required." },
  { "id": "CC6.6", "category": "SECURITY", "group": "CC6", "title": "Protection against external threats", "description": "The entity implements logical access security measures to protect against threats from sources outside its system boundaries." },
  { "id": "CC6.7", "category": "SECURITY", "group": "CC6", "title": "Protect data in transmission/movement", "description": "The entity restricts the transmission, movement, and removal of information to authorized users and processes and protects it during transmission, movement, or removal." },
  { "id": "CC6.8", "category": "SECURITY", "group": "CC6", "title": "Prevent/detect malicious software", "description": "The entity implements controls to prevent or detect and act upon the introduction of unauthorized or malicious software to meet the entity's objectives." },

  { "id": "CC7.1", "category": "SECURITY", "group": "CC7", "title": "Detect configuration and vulnerability changes", "description": "The entity uses detection and monitoring procedures to identify changes to configurations that introduce new vulnerabilities and susceptibilities to newly discovered vulnerabilities." },
  { "id": "CC7.2", "category": "SECURITY", "group": "CC7", "title": "Monitor for anomalies", "description": "The entity monitors system components for anomalies indicative of malicious acts, natural disasters, and errors, and analyzes anomalies to determine whether they represent security events." },
  { "id": "CC7.3", "category": "SECURITY", "group": "CC7", "title": "Evaluate security events", "description": "The entity evaluates security events to determine whether they could or have resulted in a failure to meet objectives (security incidents) and takes action accordingly." },
  { "id": "CC7.4", "category": "SECURITY", "group": "CC7", "title": "Respond to security incidents", "description": "The entity responds to identified security incidents by executing a defined incident response program to understand, contain, remediate, and communicate incidents." },
  { "id": "CC7.5", "category": "SECURITY", "group": "CC7", "title": "Recover from security incidents", "description": "The entity identifies, develops, and implements activities to recover from identified security incidents." },

  { "id": "CC8.1", "category": "SECURITY", "group": "CC8", "title": "Change management", "description": "The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes to infrastructure, data, software, and procedures to meet its objectives." },

  { "id": "CC9.1", "category": "SECURITY", "group": "CC9", "title": "Business disruption risk mitigation", "description": "The entity identifies, selects, and develops risk mitigation activities for risks arising from potential business disruptions." },
  { "id": "CC9.2", "category": "SECURITY", "group": "CC9", "title": "Vendor and business partner risk", "description": "The entity assesses and manages risks associated with vendors and business partners." }
]
```

## 10. Ready-to-seed structured records — Supplemental criteria (A, C, PI, P)

```json
[
  { "id": "A1.1", "category": "AVAILABILITY", "group": "A1", "title": "Capacity management", "description": "The entity maintains, monitors, and evaluates current processing capacity and use of system components to manage capacity demand and enable additional capacity to meet its objectives." },
  { "id": "A1.2", "category": "AVAILABILITY", "group": "A1", "title": "Environmental protections, backups, recovery infrastructure", "description": "The entity authorizes, designs, develops or acquires, implements, operates, approves, maintains, and monitors environmental protections, software, data backup processes, and recovery infrastructure to meet its objectives." },
  { "id": "A1.3", "category": "AVAILABILITY", "group": "A1", "title": "Test recovery procedures", "description": "The entity tests recovery plan procedures supporting system recovery to meet its objectives." },

  { "id": "C1.1", "category": "CONFIDENTIALITY", "group": "C1", "title": "Identify and maintain confidential information", "description": "The entity identifies and maintains confidential information to meet the entity's objectives related to confidentiality." },
  { "id": "C1.2", "category": "CONFIDENTIALITY", "group": "C1", "title": "Dispose of confidential information", "description": "The entity disposes of confidential information to meet the entity's objectives related to confidentiality." },

  { "id": "PI1.1", "category": "PROCESSING_INTEGRITY", "group": "PI1", "title": "Processing definitions and specifications", "description": "The entity obtains or generates, uses, and communicates relevant, quality information regarding processing objectives, including data definitions and product/service specifications." },
  { "id": "PI1.2", "category": "PROCESSING_INTEGRITY", "group": "PI1", "title": "Input completeness and accuracy", "description": "The entity implements policies and procedures over system inputs, including controls over completeness and accuracy, to meet its objectives." },
  { "id": "PI1.3", "category": "PROCESSING_INTEGRITY", "group": "PI1", "title": "Processing completeness and accuracy", "description": "The entity implements policies and procedures over system processing to result in products, services, and reporting that meet its objectives." },
  { "id": "PI1.4", "category": "PROCESSING_INTEGRITY", "group": "PI1", "title": "Output completeness, accuracy, timeliness", "description": "The entity implements policies and procedures to make available or deliver output completely, accurately, and timely in accordance with specifications to meet its objectives." },
  { "id": "PI1.5", "category": "PROCESSING_INTEGRITY", "group": "PI1", "title": "Storage of inputs, processing items, outputs", "description": "The entity implements policies and procedures to store inputs, items in processing, and outputs completely, accurately, and timely in accordance with system specifications." },

  { "id": "P1.1", "category": "PRIVACY", "group": "P1", "title": "Privacy notice", "description": "The entity provides notice to data subjects about its privacy practices, updated and communicated in a timely manner for changes, including changes in the use of personal information." },
  { "id": "P2.1", "category": "PRIVACY", "group": "P2", "title": "Choice and consent", "description": "The entity communicates choices regarding collection, use, retention, disclosure, and disposal of personal information and obtains consent if required." },
  { "id": "P3.1", "category": "PRIVACY", "group": "P3", "title": "Collection consistent with objectives", "description": "Personal information is collected consistent with the entity's objectives related to privacy." },
  { "id": "P3.2", "category": "PRIVACY", "group": "P3", "title": "Explicit consent for collection", "description": "For information requiring explicit consent, the entity communicates the need for consent and consequences of failure to provide it, and obtains consent prior to collection." },
  { "id": "P4.1", "category": "PRIVACY", "group": "P4", "title": "Limit use", "description": "The entity limits the use of personal information to the purposes identified in its objectives related to privacy." },
  { "id": "P4.2", "category": "PRIVACY", "group": "P4", "title": "Retention", "description": "The entity retains personal information consistent with its objectives related to privacy." },
  { "id": "P4.3", "category": "PRIVACY", "group": "P4", "title": "Secure disposal", "description": "The entity securely disposes of personal information to meet its objectives related to privacy." },
  { "id": "P5.1", "category": "PRIVACY", "group": "P5", "title": "Data subject access", "description": "The entity grants authenticated data subjects access to their stored personal information and provides copies upon request; denials are communicated with reasons." },
  { "id": "P5.2", "category": "PRIVACY", "group": "P5", "title": "Correction and amendment", "description": "The entity corrects, amends, or appends personal information based on data subject input and communicates to third parties as required; denials are communicated with reasons." },
  { "id": "P6.1", "category": "PRIVACY", "group": "P6", "title": "Disclosure with consent", "description": "The entity discloses personal information to third parties with the explicit consent of data subjects, obtained prior to disclosure." },
  { "id": "P6.2", "category": "PRIVACY", "group": "P6", "title": "Record of authorized disclosures", "description": "The entity creates and retains a complete, accurate, and timely record of authorized disclosures of personal information." },
  { "id": "P6.3", "category": "PRIVACY", "group": "P6", "title": "Record of unauthorized disclosures", "description": "The entity creates and retains a complete, accurate, and timely record of detected or reported unauthorized disclosures (including breaches)." },
  { "id": "P6.4", "category": "PRIVACY", "group": "P6", "title": "Vendor privacy commitments", "description": "The entity obtains privacy commitments from vendors and other third parties who have access to personal information." },
  { "id": "P6.5", "category": "PRIVACY", "group": "P6", "title": "Vendor breach notification commitments", "description": "The entity obtains commitments from vendors to notify it of actual or suspected unauthorized disclosures, which are reported and acted on per incident response procedures." },
  { "id": "P6.6", "category": "PRIVACY", "group": "P6", "title": "Breach notification", "description": "The entity provides notification of breaches and incidents to affected data subjects, regulators, and others to meet its objectives related to privacy." },
  { "id": "P6.7", "category": "PRIVACY", "group": "P6", "title": "Accounting of disclosures", "description": "The entity provides data subjects with an accounting of personal information held and disclosures, upon request." },
  { "id": "P7.1", "category": "PRIVACY", "group": "P7", "title": "Data quality", "description": "The entity collects and maintains accurate, up-to-date, complete, and relevant personal information to meet its objectives related to privacy." },
  { "id": "P8.1", "category": "PRIVACY", "group": "P8", "title": "Monitoring and enforcement", "description": "The entity implements a process for receiving, addressing, resolving, and communicating resolution of inquiries, complaints, and disputes, and periodically monitors compliance, addressing deficiencies and revising policies and procedures." }
]
```

---

## 11. GDPR cross-mapping notes (for the parent agent's GDPR work)

The platform also targets GDPR. Several SOC 2 Privacy and Security criteria map directly to GDPR articles; storing these as additional `Framework`+`ControlMapping` rows enables one control to satisfy both:

| SOC 2 criterion | GDPR article(s) |
|---|---|
| CC6.1, CC6.7 (encryption) | Art. 32 (security of processing) |
| CC7.3–CC7.4, P6.3, P6.6 (incident/breach) | Art. 33 (notify supervisory authority ≤72h), Art. 34 (notify data subjects) |
| P1.1 (notice) | Art. 12–14 (transparency / information to be provided) |
| P2.1, P3.2 (consent) | Art. 6, Art. 7, Art. 9 (lawful basis, consent, special categories) |
| P4.1 (use limitation) | Art. 5(1)(b) purpose limitation, Art. 30 (records of processing) |
| P4.2 (retention) | Art. 5(1)(e) storage limitation |
| P4.3 (disposal) | Art. 17 (right to erasure) |
| P5.1 (access) | Art. 15 (right of access) |
| P5.2 (correction) | Art. 16 (rectification) |
| P6.4–P6.5 (vendor commitments) | Art. 28 (processor obligations / DPAs) |
| P8.1 (complaints/monitoring) | Art. 37–39 (DPO), Art. 77 (right to lodge complaint) |
| CC9.2 (vendor risk) | Art. 28, Art. 44–49 (international transfers) |

> Recommendation: model GDPR as a separate `Framework` with its own `FrameworkCriterion` rows (one per relevant article/sub-article), then reuse the same `Control` records via `ControlMapping`. This is the canonical "control once, comply many" pattern.

---

## 12. Sources

- AICPA — *2017 Trust Services Criteria for Security, Availability, Processing Integrity, Confidentiality, and Privacy (with revised points of focus)*: https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- AICPA — SOC 2 overview / Audit & Assurance: https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2
- COSO — *Internal Control — Integrated Framework (2013)* (CC1–CC5 alignment): https://www.coso.org/guidance-ic
- AICPA — *SOC 2 Reporting on an Examination of Controls* (guide): https://www.aicpa-cima.com/cpe-learning/publication/soc-2-r-reporting-on-an-examination-of-controls-at-a-service-organization-relevant-to-security-availability-processing-integrity-confidentiality-or-privacy
- GDPR full text (for cross-mapping): https://gdpr-info.eu/

> **Production accuracy reminder:** criterion IDs, categories, and counts above are authoritative and stable. The *verbatim* criterion text and the full enumerated points of focus are AICPA-copyrighted; license the TSC PDF and load the exact strings into `FrameworkCriterion.officialText` and `CriterionPointOfFocus.text` before customer-facing display.
