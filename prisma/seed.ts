/* eslint-disable @typescript-eslint/no-var-requires */
import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

const now = new Date();
const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400000);
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000);

type Criterion = { id: string; category: string; group: string; title: string; description: string };

const groupCategory: Record<string, string> = {
  CC1: "Control Environment",
  CC2: "Communication & Information",
  CC3: "Risk Assessment",
  CC4: "Monitoring Activities",
  CC5: "Control Activities",
  CC6: "Logical & Physical Access",
  CC7: "System Operations",
  CC8: "Change Management",
  CC9: "Risk Mitigation",
  A1: "Availability",
  C1: "Confidentiality",
  PI1: "Processing Integrity",
  P1: "Privacy — Notice",
  P2: "Privacy — Choice & Consent",
  P3: "Privacy — Collection",
  P4: "Privacy — Use, Retention & Disposal",
  P5: "Privacy — Access",
  P6: "Privacy — Disclosure & Notification",
  P7: "Privacy — Quality",
  P8: "Privacy — Monitoring & Enforcement",
};

// Deterministic status spread so the dashboard looks realistic but stable.
function controlStatus(code: string): "OK" | "AT_RISK" | "FAILING" | "NOT_APPLICABLE" | "PENDING" {
  const failing = ["CC6.8", "CC7.2", "A1.3"];
  const atRisk = ["CC6.2", "CC6.3", "CC8.1", "CC1.4", "C1.2", "CC9.2"];
  const pending = ["CC4.1", "PI1.4"];
  if (failing.includes(code)) return "FAILING";
  if (atRisk.includes(code)) return "AT_RISK";
  if (pending.includes(code)) return "PENDING";
  if (code.startsWith("PI1")) return "NOT_APPLICABLE";
  return "OK";
}

async function main() {
  console.log("Seeding OpenVanta…");

  // ---------------------------------------------------------------- users
  const pw = await bcrypt.hash("password123", 10);
  const [admin, contributor, auditor] = await Promise.all([
    prisma.user.upsert({
      where: { email: "admin@acme.com" },
      update: {},
      create: { email: "admin@acme.com", name: "Avery Admin", passwordHash: pw, role: "ADMIN", title: "Head of Security & Compliance" },
    }),
    prisma.user.upsert({
      where: { email: "sam@acme.com" },
      update: {},
      create: { email: "sam@acme.com", name: "Sam Contributor", passwordHash: pw, role: "CONTRIBUTOR", title: "Security Engineer" },
    }),
    prisma.user.upsert({
      where: { email: "auditor@external-cpa.com" },
      update: {},
      create: { email: "auditor@external-cpa.com", name: "Jordan Auditor", passwordHash: pw, role: "AUDITOR", title: "Lead Auditor, External CPA" },
    }),
  ]);

  // ---------------------------------------------------------- SOC 2 frame
  const soc2 = await prisma.framework.upsert({
    where: { key: "soc2" },
    update: {},
    create: {
      key: "soc2",
      name: "SOC 2 (AICPA Trust Services Criteria)",
      description:
        "2017 Trust Services Criteria (revised points of focus). Security is mandatory (Common Criteria CC1–CC9); Availability, Confidentiality, Processing Integrity and Privacy are added per service commitments.",
      version: "2017 TSC",
    },
  });

  const dataDir = path.join(__dirname, "data");
  const common: Criterion[] = JSON.parse(fs.readFileSync(path.join(dataDir, "soc2_common.json"), "utf8"));
  const supplemental: Criterion[] = JSON.parse(fs.readFileSync(path.join(dataDir, "soc2_supplemental.json"), "utf8"));
  const criteria = [...common, ...supplemental];

  const controlByCode: Record<string, string> = {};
  for (const c of criteria) {
    const owner = c.group.startsWith("CC6") || c.group.startsWith("CC7") ? contributor.id : admin.id;
    const ctrl = await prisma.control.upsert({
      where: { frameworkId_code: { frameworkId: soc2.id, code: c.id } },
      update: { title: c.title, description: c.description, category: groupCategory[c.group] ?? c.group },
      create: {
        frameworkId: soc2.id,
        code: c.id,
        category: groupCategory[c.group] ?? c.group,
        title: c.title,
        description: c.description,
        status: controlStatus(c.id),
        ownerId: owner,
      },
    });
    controlByCode[c.id] = ctrl.id;
  }
  console.log(`  SOC 2: ${criteria.length} criteria`);

  // ----------------------------------------------------------- GDPR frame
  const gdpr = await prisma.framework.upsert({
    where: { key: "gdpr" },
    update: {},
    create: {
      key: "gdpr",
      name: "GDPR (EU 2016/679)",
      description:
        "General Data Protection Regulation. Modeled as a framework whose controls are key operational articles. Several reuse SOC 2 Privacy/Security evidence ('control once, comply many').",
      version: "2016/679",
    },
  });

  const gdprControls: { code: string; category: string; title: string; description: string; status?: ReturnType<typeof controlStatus> }[] = [
    { code: "Art.5", category: "Principles", title: "Principles of processing", description: "Lawfulness, fairness, transparency, purpose limitation, data minimisation, accuracy, storage limitation, integrity & confidentiality, accountability." },
    { code: "Art.6", category: "Lawful Basis", title: "Lawfulness of processing", description: "Processing requires at least one of six lawful bases (consent, contract, legal obligation, vital interests, public task, legitimate interests)." },
    { code: "Art.7", category: "Consent", title: "Conditions for consent", description: "Consent must be freely given, specific, informed, unambiguous and as easy to withdraw as to give." },
    { code: "Art.9", category: "Special Categories", title: "Special category data", description: "Processing of special-category data is prohibited unless an Art. 9(2) condition applies." },
    { code: "Art.12-14", category: "Transparency", title: "Information & transparency", description: "Provide privacy notices to data subjects at collection (Art. 13/14) in concise, transparent, intelligible form (Art. 12)." },
    { code: "Art.15", category: "Data Subject Rights", title: "Right of access", description: "Data subjects can obtain confirmation and a copy of their personal data within one month.", status: "AT_RISK" },
    { code: "Art.16", category: "Data Subject Rights", title: "Right to rectification", description: "Data subjects can have inaccurate personal data corrected without undue delay." },
    { code: "Art.17", category: "Data Subject Rights", title: "Right to erasure", description: "The 'right to be forgotten' — erase personal data when grounds apply, and notify downstream recipients." },
    { code: "Art.20", category: "Data Subject Rights", title: "Right to data portability", description: "Provide data in a structured, commonly used, machine-readable format where processing is by consent/contract and automated." },
    { code: "Art.25", category: "Security", title: "Data protection by design & default", description: "Implement appropriate technical and organisational measures by design and by default (minimal access, minimal data)." },
    { code: "Art.28", category: "Processors", title: "Processor obligations & DPAs", description: "Use only processors providing sufficient guarantees; bind them with a DPA containing the eight mandatory clauses; control sub-processor authorisation.", status: "AT_RISK" },
    { code: "Art.30", category: "Records", title: "Records of processing activities", description: "Maintain a Record of Processing Activities (ROPA) for controller and processor roles." },
    { code: "Art.32", category: "Security", title: "Security of processing", description: "Implement appropriate security measures (encryption, confidentiality, integrity, availability, resilience, regular testing)." },
    { code: "Art.33", category: "Breach", title: "Breach notification to authority", description: "Notify the supervisory authority of a personal data breach within 72 hours of becoming aware, unless unlikely to result in risk." },
    { code: "Art.34", category: "Breach", title: "Breach notification to subjects", description: "Notify affected data subjects without undue delay when a breach is likely to result in high risk to their rights." },
    { code: "Art.35", category: "DPIA", title: "Data Protection Impact Assessment", description: "Carry out a DPIA for processing likely to result in high risk; consult the authority where high residual risk remains (Art. 36)." },
    { code: "Art.37-39", category: "Governance", title: "Data Protection Officer", description: "Designate a DPO where required; the DPO informs, advises, monitors compliance and trains staff." },
    { code: "Art.44-49", category: "Transfers", title: "International transfers", description: "Transfer personal data outside the EEA only with adequacy, appropriate safeguards (SCCs/BCRs) or a derogation." },
  ];
  for (const g of gdprControls) {
    await prisma.control.upsert({
      where: { frameworkId_code: { frameworkId: gdpr.id, code: g.code } },
      update: { title: g.title, description: g.description },
      create: {
        frameworkId: gdpr.id,
        code: g.code,
        category: g.category,
        title: g.title,
        description: g.description,
        status: g.status ?? "OK",
        ownerId: admin.id,
      },
    });
  }
  console.log(`  GDPR: ${gdprControls.length} articles`);

  // --------------------------------------------------------- integrations
  const integrationsSeed: { key: string; name: string; category: any; description: string; status: any; lastSyncAt?: Date }[] = [
    { key: "aws", name: "Amazon Web Services", category: "CLOUD", description: "Read-only SecurityAudit role used to test S3, IAM, CloudTrail, RDS, security groups.", status: "CONNECTED", lastSyncAt: daysAgo(0) },
    { key: "gcp", name: "Google Cloud Platform", category: "CLOUD", description: "Security Reviewer service account testing storage, SQL, IAM and audit logging.", status: "CONNECTED", lastSyncAt: daysAgo(0) },
    { key: "github", name: "GitHub", category: "SOURCE_CONTROL", description: "Branch protection, required reviews, secret scanning and 2FA enforcement.", status: "CONNECTED", lastSyncAt: daysAgo(0) },
    { key: "okta", name: "Okta", category: "IDENTITY", description: "MFA enforcement, password policy and timely deprovisioning checks.", status: "CONNECTED", lastSyncAt: daysAgo(1) },
    { key: "google-workspace", name: "Google Workspace", category: "IDENTITY", description: "Identity, 2-step verification and OAuth app inventory.", status: "CONNECTED", lastSyncAt: daysAgo(1) },
    { key: "jamf", name: "Jamf Pro (MDM)", category: "MDM", description: "macOS endpoint posture: FileVault, screen lock, firewall, OS version.", status: "CONNECTED", lastSyncAt: daysAgo(2) },
    { key: "merge-hris", name: "HRIS (Merge.dev)", category: "HRIS", description: "Authoritative roster of employees and employment status.", status: "DISCONNECTED" },
  ];
  const integByKey: Record<string, string> = {};
  for (const i of integrationsSeed) {
    const rec = await prisma.integration.upsert({
      where: { key: i.key },
      update: { status: i.status, lastSyncAt: i.lastSyncAt },
      create: i,
    });
    integByKey[i.key] = rec.id;
  }

  // ---------------------------------------------------------------- tests
  type T = { key: string; name: string; description: string; remediation: string; category: string; integ: string; control: string; status: "PASS" | "FAIL" | "ERROR" | "NOT_RUN"; interval?: number };
  const tests: T[] = [
    { key: "aws_root_mfa_enabled", name: "AWS root account has MFA", description: "The AWS account root user has a hardware or virtual MFA device enabled.", remediation: "Enable MFA on the root user in the IAM console.", category: "Cloud / AWS", integ: "aws", control: "CC6.1", status: "PASS" },
    { key: "aws_iam_user_mfa", name: "All IAM users with console access have MFA", description: "Every IAM user with a console password has an MFA device assigned.", remediation: "Require MFA via IAM policy and enroll users without a device.", category: "Cloud / AWS", integ: "aws", control: "CC6.1", status: "PASS" },
    { key: "aws_iam_password_policy", name: "Strong IAM password policy", description: "Min length ≥ 14, complexity required, max age ≤ 90d, reuse prevention ≥ 24.", remediation: "Update the account password policy in IAM.", category: "Cloud / AWS", integ: "aws", control: "CC6.1", status: "PASS" },
    { key: "aws_s3_block_public_access", name: "S3 Block Public Access enabled", description: "Account-level and bucket-level Block Public Access flags are all true.", remediation: "Enable all four BPA flags at the account and bucket level.", category: "Cloud / AWS", integ: "aws", control: "CC6.1", status: "PASS" },
    { key: "aws_s3_encryption_at_rest", name: "S3 buckets encrypted at rest", description: "All buckets have default encryption (SSE-S3 or SSE-KMS).", remediation: "Enable default encryption on the flagged buckets.", category: "Cloud / AWS", integ: "aws", control: "CC6.7", status: "PASS" },
    { key: "aws_cloudtrail_enabled", name: "CloudTrail enabled (multi-region)", description: "At least one multi-region trail is logging.", remediation: "Create a multi-region CloudTrail trail with logging enabled.", category: "Cloud / AWS", integ: "aws", control: "CC7.2", status: "PASS" },
    { key: "aws_sg_no_open_ssh_rdp", name: "No security group exposes SSH/RDP to 0.0.0.0/0", description: "No SG ingress rule allows the internet to ports 22 or 3389.", remediation: "Restrict ingress on ports 22/3389 to known CIDRs.", category: "Cloud / AWS", integ: "aws", control: "CC6.6", status: "FAIL" },
    { key: "aws_rds_encryption", name: "RDS storage encrypted", description: "All RDS instances/clusters have StorageEncrypted = true.", remediation: "Recreate unencrypted RDS instances from an encrypted snapshot.", category: "Cloud / AWS", integ: "aws", control: "CC6.7", status: "PASS" },
    { key: "aws_rds_backup_retention", name: "RDS automated backups retained ≥ 7 days", description: "BackupRetentionPeriod ≥ 7 for all DB instances.", remediation: "Increase the backup retention period to ≥ 7 days.", category: "Cloud / AWS", integ: "aws", control: "A1.2", status: "PASS" },
    { key: "gcp_storage_not_public", name: "GCS buckets are not public", description: "No bucket IAM binding grants allUsers/allAuthenticatedUsers.", remediation: "Remove public IAM bindings from the flagged buckets.", category: "Cloud / GCP", integ: "gcp", control: "CC6.1", status: "PASS" },
    { key: "gcp_sql_no_public_ip", name: "Cloud SQL has no public IP", description: "Cloud SQL instances disable public IPv4 or restrict authorized networks.", remediation: "Disable public IP and use private connectivity.", category: "Cloud / GCP", integ: "gcp", control: "CC6.6", status: "PASS" },
    { key: "gcp_audit_logging_enabled", name: "GCP audit logging enabled", description: "Data Access audit logs are enabled for all services.", remediation: "Enable Data Access audit logs in the org policy.", category: "Cloud / GCP", integ: "gcp", control: "CC7.2", status: "FAIL" },
    { key: "scm_branch_protection", name: "Default branch is protected", description: "The default branch of every repository has branch protection enabled.", remediation: "Enable branch protection on the default branch.", category: "Source Control / GitHub", integ: "github", control: "CC8.1", status: "PASS" },
    { key: "scm_required_reviews", name: "Pull requests require review", description: "Protected branches require at least one approving review before merge.", remediation: "Set required_approving_review_count ≥ 1.", category: "Source Control / GitHub", integ: "github", control: "CC8.1", status: "FAIL" },
    { key: "scm_secret_scanning", name: "Secret scanning enabled", description: "Secret scanning and push protection are enabled on all repositories.", remediation: "Enable secret scanning in repository security settings.", category: "Source Control / GitHub", integ: "github", control: "CC6.8", status: "FAIL" },
    { key: "scm_2fa_org", name: "Org requires two-factor auth", description: "The GitHub organization requires 2FA for all members.", remediation: "Enable 'Require two-factor authentication' in org settings.", category: "Source Control / GitHub", integ: "github", control: "CC6.1", status: "PASS" },
    { key: "scm_required_status_checks", name: "CI status checks required to merge", description: "Protected branches require passing status checks before merge.", remediation: "Require status checks with strict mode in branch protection.", category: "Source Control / GitHub", integ: "github", control: "CC8.1", status: "PASS" },
    { key: "idp_mfa_enforced_all", name: "MFA enforced for all users", description: "100% of active users have a strong MFA factor enrolled.", remediation: "Apply an MFA enrollment policy to all users.", category: "Identity / Okta", integ: "okta", control: "CC6.1", status: "PASS" },
    { key: "idp_mfa_admins", name: "All admins have MFA", description: "Every privileged/admin user has MFA.", remediation: "Enforce MFA for administrator groups.", category: "Identity / Okta", integ: "okta", control: "CC6.1", status: "PASS" },
    { key: "idp_deprovisioning_timely", name: "Terminated users deprovisioned ≤ 24h", description: "Accounts of terminated employees are suspended within the SLA.", remediation: "Automate offboarding to suspend accounts on termination.", category: "Identity / Okta", integ: "okta", control: "CC6.2", status: "FAIL" },
    { key: "idp_password_policy", name: "Strong IdP password policy", description: "Password policy enforces length, complexity and lockout.", remediation: "Strengthen the Okta password policy.", category: "Identity / Okta", integ: "okta", control: "CC6.1", status: "PASS" },
    { key: "gws_2sv_enforced", name: "Google Workspace 2-step verification enforced", description: "2SV is enforced for all Workspace users.", remediation: "Enforce 2SV in the Admin console security settings.", category: "Identity / Google", integ: "google-workspace", control: "CC6.1", status: "PASS" },
    { key: "mdm_disk_encryption", name: "All laptops have disk encryption", description: "FileVault/BitLocker is enabled on every enrolled device.", remediation: "Enforce disk encryption via the MDM configuration profile.", category: "Endpoints / Jamf", integ: "jamf", control: "CC6.7", status: "FAIL" },
    { key: "mdm_screen_lock", name: "Screen lock enforced (≤ 15 min)", description: "Auto-lock with password is enforced within 15 minutes of inactivity.", remediation: "Push a screen-lock policy via MDM.", category: "Endpoints / Jamf", integ: "jamf", control: "CC6.1", status: "PASS" },
    { key: "mdm_firewall", name: "Endpoint firewall enabled", description: "The host firewall is enabled on all managed devices.", remediation: "Enable the firewall via MDM profile.", category: "Endpoints / Jamf", integ: "jamf", control: "CC6.6", status: "PASS" },
    { key: "mdm_os_up_to_date", name: "Operating systems up to date", description: "Devices run an OS version at or above the approved baseline.", remediation: "Enforce automatic updates and remediate stale devices.", category: "Endpoints / Jamf", integ: "jamf", control: "CC7.1", status: "FAIL" },
    { key: "mdm_antivirus", name: "Antivirus / EDR running", description: "An approved EDR/antivirus agent is present and running.", remediation: "Deploy the EDR agent to all devices.", category: "Endpoints / Jamf", integ: "jamf", control: "CC6.8", status: "FAIL" },
    { key: "mdm_enrolled_coverage", name: "All employee laptops are MDM-enrolled", description: "Every active employee laptop is enrolled in MDM.", remediation: "Enroll unmanaged devices in MDM.", category: "Endpoints / Jamf", integ: "jamf", control: "CC6.1", status: "PASS" },
  ];

  for (const t of tests) {
    const test = await prisma.test.upsert({
      where: { key: t.key },
      update: { status: t.status, lastRunAt: daysAgo(0) },
      create: {
        key: t.key,
        name: t.name,
        description: t.description,
        remediation: t.remediation,
        category: t.category,
        integrationId: integByKey[t.integ],
        controlId: controlByCode[t.control],
        status: t.status,
        lastRunAt: daysAgo(0),
        intervalHours: t.interval ?? 24,
      },
    });
    // a little history
    await prisma.testResult.createMany({
      data: [3, 2, 1, 0].map((d) => ({
        testId: test.id,
        status: d === 0 ? t.status : ("PASS" as const),
        detail: d === 0 ? (t.status === "FAIL" ? "Check failed on latest run" : "Check passed") : "Check passed",
        createdAt: daysAgo(d),
      })),
    });
  }
  console.log(`  Tests: ${tests.length} (with result history)`);

  // ------------------------------------------------------------- policies
  type P = { key: string; name: string; category: string; status: any; summary: string; review: number };
  const policies: P[] = [
    { key: "infosec", name: "Information Security Policy", category: "GOVERNANCE", status: "PUBLISHED", summary: "Overarching security program charter: scope, objectives, roles, management commitment, exceptions and enforcement.", review: 200 },
    { key: "aup", name: "Acceptable Use Policy", category: "SECURITY", status: "PUBLISHED", summary: "Permitted and prohibited use of company systems, email, internet and AI tools; monitoring notice and consequences.", review: 150 },
    { key: "access-control", name: "Access Control Policy", category: "SECURITY", status: "PUBLISHED", summary: "Least privilege, RBAC, provisioning/deprovisioning, periodic access reviews, MFA and segregation of duties.", review: 180 },
    { key: "password", name: "Password & Authentication Policy", category: "SECURITY", status: "PUBLISHED", summary: "Minimum length/complexity, MFA mandate, password manager, secrets handling and lockout requirements.", review: 90 },
    { key: "change-mgmt", name: "Change Management Policy", category: "OPERATIONS", status: "PUBLISHED", summary: "SDLC change process, approvals, testing, dev/prod separation, rollback and emergency changes.", review: 120 },
    { key: "sdlc", name: "Secure Software Development Policy", category: "DEVELOPMENT", status: "PUBLISHED", summary: "Secure coding (OWASP), code review, dependency/SCA scanning, SAST/DAST and secrets scanning.", review: 60 },
    { key: "incident-response", name: "Incident Response Plan", category: "SECURITY", status: "PUBLISHED", summary: "Incident severity tiers, IR roles, detection→containment→recovery→post-mortem, and breach notification timelines.", review: 30 },
    { key: "bcdr", name: "Business Continuity & DR Policy", category: "OPERATIONS", status: "PUBLISHED", summary: "BIA, RTO/RPO targets, backup strategy, failover and DR testing cadence.", review: -10 },
    { key: "risk-mgmt", name: "Risk Assessment & Management Policy", category: "GOVERNANCE", status: "PUBLISHED", summary: "Risk methodology (likelihood × impact), register, treatment options, appetite and annual assessment.", review: 220 },
    { key: "vendor-risk", name: "Vendor / Third-Party Risk Policy", category: "GOVERNANCE", status: "PUBLISHED", summary: "Vendor inventory, tiering, security reviews, DPAs, ongoing monitoring and subprocessor management.", review: 140 },
    { key: "data-classification", name: "Data Classification & Handling Policy", category: "SECURITY", status: "PUBLISHED", summary: "Classification tiers, labeling, handling rules per tier and PII/special-category treatment.", review: 170 },
    { key: "data-retention", name: "Data Retention & Disposal Policy", category: "PRIVACY", status: "PUBLISHED", summary: "Retention schedules by data type, legal holds and secure deletion (NIST 800-88).", review: 160 },
    { key: "encryption", name: "Encryption / Cryptography Policy", category: "SECURITY", status: "PUBLISHED", summary: "Encryption at rest and in transit, key management lifecycle, approved algorithms and rotation.", review: 110 },
    { key: "asset-mgmt", name: "Asset Management Policy", category: "OPERATIONS", status: "PUBLISHED", summary: "Asset inventory and ownership, lifecycle, configuration baselines and return on offboarding.", review: 130 },
    { key: "vuln-mgmt", name: "Vulnerability & Patch Management Policy", category: "SECURITY", status: "PUBLISHED", summary: "Scanning cadence, severity-based remediation SLAs, pen testing and patch windows.", review: 80 },
    { key: "logging", name: "Logging & Monitoring Policy", category: "OPERATIONS", status: "PUBLISHED", summary: "What is logged, log retention, centralized SIEM, alerting and log integrity.", review: 100 },
    { key: "physical", name: "Physical & Environmental Security Policy", category: "SECURITY", status: "APPROVED", summary: "Facility access, visitor management, clean desk and environmental controls (or cloud carve-out reliance).", review: 190 },
    { key: "hr-security", name: "Human Resources Security Policy", category: "HR", status: "PUBLISHED", summary: "Background checks, onboarding security, NDA, training, disciplinary process and offboarding revocation.", review: 175 },
    { key: "security-training", name: "Security Awareness & Training Policy", category: "HR", status: "PUBLISHED", summary: "Mandatory onboarding + annual training, phishing simulation and completion tracking.", review: 155 },
    { key: "byod", name: "Mobile Device & BYOD Policy", category: "SECURITY", status: "PUBLISHED", summary: "MDM enrollment, device encryption, remote wipe, minimum OS and lost-device reporting.", review: 145 },
    { key: "remote-work", name: "Remote Work Policy", category: "OPERATIONS", status: "PUBLISHED", summary: "Secure home network, VPN, physical security off-site and equipment care.", review: 135 },
    { key: "code-of-conduct", name: "Code of Conduct", category: "GOVERNANCE", status: "PUBLISHED", summary: "Ethical standards, conflicts of interest, anti-fraud, whistleblower reporting and anti-harassment.", review: 210 },
    { key: "privacy-policy", name: "Privacy Policy (internal)", category: "PRIVACY", status: "PUBLISHED", summary: "How the org processes personal data: lawful bases, minimization, DSAR handling, retention and DPO role.", review: 165 },
    { key: "dsar", name: "Data Subject Rights / DSAR Policy", category: "PRIVACY", status: "PUBLISHED", summary: "Procedure for access/erasure/portability requests, identity verification and 1-month response SLA.", review: 125 },
    { key: "breach-notification", name: "Data Breach Notification Policy", category: "PRIVACY", status: "DRAFT", summary: "Breach definition, escalation, 72-hour supervisory authority notice, data-subject notice and breach register.", review: 0 },
  ];

  const policyContent = (p: P) => `# ${p.name}

> **Status:** ${p.status} · **Version:** 1.2 · **Owner:** Head of Security & Compliance

## 1. Purpose
${p.summary}

## 2. Scope
This policy applies to all Acme Inc. personnel (employees and contractors), systems, and information assets.

## 3. Policy Statements
- Roles and responsibilities are defined and communicated.
- Requirements are enforced through documented procedures and supporting controls.
- Exceptions require documented risk acceptance by the Head of Security & Compliance.

## 4. Roles & Responsibilities
The Head of Security & Compliance owns this policy. Managers ensure their teams comply.

## 5. Enforcement
Violations may result in disciplinary action up to and including termination.

## 6. Review
This policy is reviewed at least annually and upon material change.

## Version History
| Version | Date | Change |
|---|---|---|
| 1.0 | Initial release | Initial publication |
| 1.2 | Latest | Annual review and refresh |
`;

  const policyRecords: { id: string; key: string }[] = [];
  for (const p of policies) {
    const rec = await prisma.policy.upsert({
      where: { key: p.key },
      update: { status: p.status },
      create: {
        key: p.key,
        name: p.name,
        category: p.category,
        status: p.status,
        summary: p.summary,
        content: policyContent(p),
        version: "1.2",
        ownerName: "Avery Admin",
        approvedAt: p.status === "PUBLISHED" || p.status === "APPROVED" ? daysAgo(200 - p.review) : null,
        reviewDueAt: daysFromNow(p.review),
      },
    });
    policyRecords.push({ id: rec.id, key: p.key });
  }
  console.log(`  Policies: ${policies.length}`);

  // ------------------------------------------------------------- employees
  const employeesSeed = [
    { name: "Avery Admin", email: "admin@acme.com", jobTitle: "Head of Security & Compliance", department: "Security", startDays: 800, bg: true, nda: true, training: true, status: "ACTIVE", userId: admin.id },
    { name: "Sam Contributor", email: "sam@acme.com", jobTitle: "Security Engineer", department: "Engineering", startDays: 400, bg: true, nda: true, training: true, status: "ACTIVE", userId: contributor.id },
    { name: "Riley Chen", email: "riley@acme.com", jobTitle: "Backend Engineer", department: "Engineering", startDays: 200, bg: true, nda: true, training: false, status: "ACTIVE" },
    { name: "Morgan Patel", email: "morgan@acme.com", jobTitle: "Product Designer", department: "Product", startDays: 120, bg: true, nda: false, training: true, status: "ACTIVE" },
    { name: "Taylor Brooks", email: "taylor@acme.com", jobTitle: "Account Executive", department: "Sales", startDays: 20, bg: false, nda: false, training: false, status: "ONBOARDING" },
    { name: "Jamie Rivera", email: "jamie@acme.com", jobTitle: "ML Researcher", department: "Research", startDays: 300, bg: true, nda: true, training: true, status: "ACTIVE" },
    { name: "Casey Wong", email: "casey@acme.com", jobTitle: "Data Engineer", department: "Engineering", startDays: 500, bg: true, nda: true, training: false, status: "ACTIVE" },
    { name: "Drew Olsen", email: "drew@acme.com", jobTitle: "Contractor — DevOps", department: "Engineering", startDays: 60, endDays: 5, bg: true, nda: true, training: true, status: "OFFBOARDED" },
  ];
  const employeeByEmail: Record<string, string> = {};
  for (const e of employeesSeed) {
    const rec = await prisma.employee.upsert({
      where: { email: e.email },
      update: {},
      create: {
        name: e.name,
        email: e.email,
        jobTitle: e.jobTitle,
        department: e.department,
        startDate: daysAgo(e.startDays),
        endDate: (e as any).endDays ? daysAgo((e as any).endDays) : null,
        status: e.status as any,
        backgroundCheck: e.bg,
        ndaSigned: e.nda,
        securityTraining: e.training,
        trainingDueAt: e.training ? daysFromNow(180) : daysFromNow(-10),
        userId: (e as any).userId ?? null,
      },
    });
    employeeByEmail[e.email] = rec.id;
  }
  console.log(`  Employees: ${employeesSeed.length}`);

  // acknowledgements: published policies x employees (most acknowledged)
  const publishedPolicies = policyRecords.filter((p) => !["physical", "breach-notification"].includes(p.key));
  let ackCount = 0;
  for (const emp of Object.values(employeeByEmail)) {
    for (const pol of publishedPolicies) {
      const acked = Math.random() > 0.18;
      await prisma.policyAcknowledgement.upsert({
        where: { policyId_employeeId: { policyId: pol.id, employeeId: emp } },
        update: {},
        create: { policyId: pol.id, employeeId: emp, acknowledgedAt: acked ? daysAgo(Math.floor(Math.random() * 60)) : null },
      });
      ackCount++;
    }
  }
  console.log(`  Policy acknowledgements: ${ackCount}`);

  // --------------------------------------------------------------- vendors
  const vendorsSeed = [
    { name: "Amazon Web Services", category: "Cloud Infrastructure", dataAccessed: "All production data and PII (hosting)", pii: true, sub: true, tier: "CRITICAL", soc2: true, dpa: true, review: 90 },
    { name: "OpenAI", category: "AI / LLM API", dataAccessed: "Prompt content, may include user data", pii: true, sub: true, tier: "HIGH", soc2: true, dpa: true, review: 180 },
    { name: "Stripe", category: "Payments", dataAccessed: "Billing and payment metadata", pii: true, sub: true, tier: "HIGH", soc2: true, dpa: true, review: 200 },
    { name: "Datadog", category: "Observability", dataAccessed: "Logs and telemetry (may contain metadata)", pii: false, sub: true, tier: "MEDIUM", soc2: true, dpa: true, review: 240 },
    { name: "GitHub", category: "Source Control", dataAccessed: "Source code and CI secrets", pii: false, sub: false, tier: "HIGH", soc2: true, dpa: true, review: 150 },
    { name: "Slack", category: "Collaboration", dataAccessed: "Internal communications", pii: true, sub: true, tier: "MEDIUM", soc2: true, dpa: true, review: 260 },
    { name: "Notion", category: "Knowledge Base", dataAccessed: "Internal docs (may contain confidential data)", pii: false, sub: true, tier: "MEDIUM", soc2: true, dpa: false, review: -20 },
    { name: "Calendly", category: "Scheduling", dataAccessed: "Names and emails of prospects", pii: true, sub: true, tier: "LOW", soc2: false, dpa: false, review: -45 },
  ];
  for (const v of vendorsSeed) {
    const vendor = await prisma.vendor.create({
      data: {
        name: v.name,
        category: v.category,
        status: "ACTIVE",
        dataAccessed: v.dataAccessed,
        handlesPii: v.pii,
        isSubprocessor: v.sub,
        riskTier: v.tier as any,
        hasSoc2: v.soc2,
        dpaSigned: v.dpa,
        ownerId: admin.id,
        lastReviewAt: daysAgo(365 - v.review),
        nextReviewAt: daysFromNow(v.review),
        reviews: {
          create: { reviewer: "Avery Admin", riskTier: v.tier as any, notes: "Annual security review completed; SOC 2 report on file.", reviewedAt: daysAgo(365 - v.review) },
        },
      },
    });
    void vendor;
  }
  console.log(`  Vendors: ${vendorsSeed.length}`);

  // ----------------------------------------------------------- assets/devices
  const devicesSeed = [
    { name: "MacBook Pro 16 (Avery)", os: "macOS", osVersion: "14.5", enc: true, lock: true, av: true, fw: true, pw: true, auto: true, mdm: true, email: "admin@acme.com" },
    { name: "MacBook Air (Sam)", os: "macOS", osVersion: "14.5", enc: true, lock: true, av: true, fw: true, pw: true, auto: true, mdm: true, email: "sam@acme.com" },
    { name: "MacBook Pro 14 (Riley)", os: "macOS", osVersion: "13.2", enc: true, lock: true, av: false, fw: true, pw: true, auto: false, mdm: true, email: "riley@acme.com" },
    { name: "MacBook Air (Morgan)", os: "macOS", osVersion: "14.4", enc: false, lock: true, av: true, fw: true, pw: true, auto: true, mdm: true, email: "morgan@acme.com" },
    { name: "ThinkPad X1 (Jamie)", os: "Windows", osVersion: "11 23H2", enc: true, lock: true, av: true, fw: true, pw: true, auto: true, mdm: true, email: "jamie@acme.com" },
    { name: "MacBook Pro (Casey)", os: "macOS", osVersion: "12.7", enc: true, lock: false, av: false, fw: true, pw: true, auto: false, mdm: false, email: "casey@acme.com" },
    { name: "MacBook Air (Drew, contractor)", os: "macOS", osVersion: "14.5", enc: true, lock: true, av: true, fw: true, pw: true, auto: true, mdm: true, email: "drew@acme.com" },
  ];
  for (const d of devicesSeed) {
    await prisma.asset.create({
      data: {
        name: d.name,
        type: "LAPTOP",
        integrationId: integByKey["jamf"],
        ownerEmail: d.email,
        device: {
          create: {
            os: d.os,
            osVersion: d.osVersion,
            encrypted: d.enc,
            screenLock: d.lock,
            antivirus: d.av,
            firewall: d.fw,
            passwordSet: d.pw,
            autoUpdates: d.auto,
            mdmEnrolled: d.mdm,
            assignedToEmail: d.email,
            lastCheckAt: daysAgo(1),
          },
        },
      },
    });
  }
  // a few cloud/saas assets
  await prisma.asset.createMany({
    data: [
      { name: "prod-api (EC2)", type: "SERVER", identifier: "i-0a1b2c3d", integrationId: integByKey["aws"], ownerEmail: "sam@acme.com" },
      { name: "acme-prod-data (S3)", type: "DATASTORE", identifier: "arn:aws:s3:::acme-prod-data", integrationId: integByKey["aws"], ownerEmail: "sam@acme.com" },
      { name: "acme/ml-platform", type: "REPOSITORY", identifier: "github.com/acme/ml-platform", integrationId: integByKey["github"], ownerEmail: "sam@acme.com" },
      { name: "OpenAI API", type: "SAAS_APP", integrationId: null, ownerEmail: "admin@acme.com" },
    ],
  });
  console.log(`  Assets: ${devicesSeed.length + 4}`);

  // ------------------------------------------------------- accounts + reviews
  const accountsSeed = [
    { system: "AWS", username: "avery", roleName: "AdministratorAccess", email: "admin@acme.com", active: true },
    { system: "AWS", username: "sam", roleName: "PowerUser", email: "sam@acme.com", active: true },
    { system: "GitHub", username: "riley", roleName: "Maintain", email: "riley@acme.com", active: true },
    { system: "GitHub", username: "drew", roleName: "Admin", email: "drew@acme.com", active: true },
    { system: "Okta", username: "casey", roleName: "User", email: "casey@acme.com", active: true },
    { system: "Datadog", username: "jamie", roleName: "Admin", email: "jamie@acme.com", active: true },
  ];
  const accountIds: string[] = [];
  for (const a of accountsSeed) {
    const rec = await prisma.account.create({
      data: { system: a.system, username: a.username, roleName: a.roleName, employeeId: employeeByEmail[a.email] ?? null, active: a.active },
    });
    accountIds.push(rec.id);
  }
  await prisma.accessReview.create({
    data: {
      name: "Q2 2026 Production Access Review",
      system: "AWS + GitHub",
      status: "OPEN",
      dueAt: daysFromNow(12),
      items: {
        create: accountsSeed.map((a, i) => ({
          accountId: accountIds[i],
          subject: `${a.username} (${a.email})`,
          roleName: `${a.system} · ${a.roleName}`,
          decision: a.email === "drew@acme.com" ? "REVOKE" : a.roleName === "AdministratorAccess" ? "PENDING" : "KEEP",
          note: a.email === "drew@acme.com" ? "Contractor offboarded — access must be removed." : null,
        })),
      },
    },
  });
  await prisma.accessReview.create({
    data: { name: "Q1 2026 Production Access Review", system: "AWS + GitHub", status: "COMPLETED", dueAt: daysAgo(80), completedAt: daysAgo(78) },
  });
  console.log(`  Accounts + 2 access reviews`);

  // --------------------------------------------------------------- audits
  const audit = await prisma.audit.create({
    data: {
      name: "SOC 2 Type II — FY2026",
      frameworkId: soc2.id,
      type: "TYPE_II",
      status: "IN_PROGRESS",
      auditor: "External CPA LLP",
      periodStart: daysAgo(120),
      periodEnd: daysFromNow(60),
      findings: {
        create: [
          { controlId: controlByCode["CC6.8"], title: "Endpoint AV coverage gap", detail: "Two laptops lack a running EDR agent.", severity: "HIGH", status: "REMEDIATING" },
          { controlId: controlByCode["CC8.1"], title: "PR reviews not enforced on all repos", detail: "Required reviews missing on one repository's default branch.", severity: "MEDIUM", status: "OPEN" },
          { controlId: controlByCode["CC6.2"], title: "Deprovisioning SLA exceeded", detail: "One terminated contractor retained GitHub admin access beyond 24h.", severity: "HIGH", status: "OPEN" },
        ],
      },
    },
  });
  await prisma.audit.create({
    data: { name: "GDPR Readiness Assessment 2026", frameworkId: gdpr.id, type: "TYPE_I", status: "PLANNED", auditor: "Internal", periodStart: daysFromNow(30) },
  });
  void audit;
  console.log(`  Audits: 2`);

  // ---------------------------------------------------------------- risks
  const risksSeed = [
    { refId: "R-001", title: "Unencrypted employee laptop", description: "A managed laptop has FileVault disabled, risking data exposure if lost.", category: "Endpoint Security", likelihood: 3, impact: 4, status: "MITIGATING", treatment: "MITIGATE" },
    { refId: "R-002", title: "Delayed contractor deprovisioning", description: "Offboarding does not always revoke access within SLA.", category: "Access Management", likelihood: 3, impact: 4, status: "MITIGATING", treatment: "MITIGATE" },
    { refId: "R-003", title: "Third-party LLM data exposure", description: "User content sent to LLM APIs could be retained by the provider.", category: "Vendor / Privacy", likelihood: 2, impact: 5, status: "ASSESSED", treatment: "MITIGATE" },
    { refId: "R-004", title: "Public-facing SSH on cloud host", description: "A security group exposes SSH to the internet.", category: "Cloud Security", likelihood: 4, impact: 4, status: "IDENTIFIED", treatment: "MITIGATE" },
    { refId: "R-005", title: "Single-region backups", description: "Backups are not geo-redundant, affecting DR objectives.", category: "Availability", likelihood: 2, impact: 4, status: "ACCEPTED", treatment: "ACCEPT" },
    { refId: "R-006", title: "Missing DPAs with sub-processors", description: "Some sub-processors lack a signed DPA.", category: "Privacy / GDPR", likelihood: 3, impact: 3, status: "MITIGATING", treatment: "MITIGATE" },
    { refId: "R-007", title: "Incomplete security training", description: "Several employees are overdue on annual security training.", category: "People", likelihood: 3, impact: 2, status: "MITIGATING", treatment: "MITIGATE" },
    { refId: "R-008", title: "Secret scanning disabled", description: "Secret scanning is not enabled across all repos.", category: "AppSec", likelihood: 3, impact: 4, status: "IDENTIFIED", treatment: "MITIGATE" },
  ];
  for (const r of risksSeed) {
    await prisma.risk.create({ data: { ...r, status: r.status as any, treatment: r.treatment as any, ownerId: admin.id } });
  }
  console.log(`  Risks: ${risksSeed.length}`);

  // -------------------------------------------------------- GDPR records
  await prisma.processingActivity.createMany({
    data: [
      { name: "Customer account management", purpose: "Provide and administer the product to customers", dataCategories: "Name, email, account settings", dataSubjects: "Customers / end users", lawfulBasis: "CONTRACT", retentionPeriod: "Duration of contract + 30 days", recipients: "AWS (hosting), Stripe (billing)", transfersOutsideEea: true, transferMechanism: "SCCs + EU-US DPF" },
      { name: "Speech model inference logs", purpose: "Quality monitoring and model improvement", dataCategories: "Audio, transcripts (may contain personal data)", dataSubjects: "End users", lawfulBasis: "LEGITIMATE_INTERESTS", retentionPeriod: "90 days", recipients: "Datadog, OpenAI", transfersOutsideEea: true, transferMechanism: "SCCs" },
      { name: "Marketing & waitlist", purpose: "Send product updates to opted-in prospects", dataCategories: "Name, email", dataSubjects: "Prospects", lawfulBasis: "CONSENT", retentionPeriod: "Until consent withdrawn", recipients: "Email provider", transfersOutsideEea: false },
      { name: "Recruitment", purpose: "Evaluate job applicants", dataCategories: "CV, contact details, interview notes", dataSubjects: "Candidates", lawfulBasis: "LEGITIMATE_INTERESTS", retentionPeriod: "12 months after decision", recipients: "ATS provider", transfersOutsideEea: false },
      { name: "Employee HR records", purpose: "Manage employment relationship", dataCategories: "Contact, payroll, performance", dataSubjects: "Employees", lawfulBasis: "CONTRACT", retentionPeriod: "Employment + statutory period", recipients: "HRIS, payroll provider", transfersOutsideEea: false },
    ],
  });
  await prisma.dataSubjectRequest.createMany({
    data: [
      { refId: "DSAR-2026-001", requesterName: "Lena Fischer", requesterEmail: "lena@example.com", type: "ACCESS", status: "IN_PROGRESS", receivedAt: daysAgo(8), dueAt: daysFromNow(22) },
      { refId: "DSAR-2026-002", requesterName: "Marco Rossi", requesterEmail: "marco@example.com", type: "ERASURE", status: "RECEIVED", receivedAt: daysAgo(2), dueAt: daysFromNow(28) },
      { refId: "DSAR-2026-003", requesterName: "Sophie Dubois", requesterEmail: "sophie@example.com", type: "PORTABILITY", status: "COMPLETED", receivedAt: daysAgo(40), dueAt: daysAgo(11), completedAt: daysAgo(14) },
      { refId: "DSAR-2026-004", requesterName: "Tomas Novak", requesterEmail: "tomas@example.com", type: "ACCESS", status: "COMPLETED", receivedAt: daysAgo(60), dueAt: daysAgo(31), completedAt: daysAgo(35) },
      { refId: "DSAR-2026-005", requesterName: "Anna Kowalski", requesterEmail: "anna@example.com", type: "OBJECTION", status: "IN_PROGRESS", receivedAt: daysAgo(15), dueAt: daysFromNow(15) },
    ],
  });
  await prisma.breach.createMany({
    data: [
      { refId: "BR-2026-001", title: "Misconfigured logging bucket", description: "A logging bucket was briefly publicly readable; no evidence of access.", detectedAt: daysAgo(20), status: "CLOSED", affectedRecords: 0, authorityNotified: false, subjectsNotified: false },
      { refId: "BR-2026-002", title: "Phishing — credential exposure", description: "An employee entered credentials on a phishing page; account secured and reset.", detectedAt: daysAgo(3), status: "CONTAINED", affectedRecords: 1, authorityNotified: true, authorityNotifiedAt: daysAgo(2), subjectsNotified: false },
    ],
  });
  console.log(`  GDPR: 5 ROPA, 5 DSARs, 2 breaches`);

  // ---------------------------------------------------------- evidence + tasks
  type Ev = { name: string; type: "DOCUMENT" | "CONFIG_EXPORT" | "SCREENSHOT" | "LOG" | "ATTESTATION"; description: string; collected: number; expires: number; controls: string[] };
  const evidenceSeed: Ev[] = [
    { name: "Q2 Access Review export.pdf", type: "DOCUMENT", description: "Completed quarterly access review attestations.", collected: 80, expires: 10, controls: ["CC6.2", "CC6.3"] },
    { name: "Penetration test report 2026.pdf", type: "DOCUMENT", description: "Annual third-party penetration test with remediation tracking.", collected: 150, expires: 215, controls: ["CC4.1", "CC7.1", "CC7.4"] },
    { name: "AWS Config export.json", type: "CONFIG_EXPORT", description: "Snapshot of AWS security configuration baseline.", collected: 1, expires: 29, controls: ["CC6.1", "CC6.6", "CC6.7"] },
    { name: "Risk assessment 2026.xlsx", type: "DOCUMENT", description: "Annual enterprise risk assessment workbook.", collected: 95, expires: 270, controls: ["CC3.1", "CC3.2", "CC3.4"] },
    { name: "Security awareness training completion.csv", type: "LOG", description: "Per-employee security training completion export.", collected: 25, expires: 65, controls: ["CC1.4", "CC2.2"] },
    { name: "Vendor SOC 2 reports (bundle).zip", type: "DOCUMENT", description: "Sub-processor SOC 2 Type II reports on file.", collected: 40, expires: 325, controls: ["CC9.2"] },
    { name: "Incident response tabletop minutes.pdf", type: "DOCUMENT", description: "IR tabletop exercise notes and action items.", collected: 60, expires: 305, controls: ["CC7.3", "CC7.4", "CC7.5"] },
    { name: "Change management tickets (sample).pdf", type: "SCREENSHOT", description: "Sampled change tickets showing review and approval.", collected: 12, expires: 78, controls: ["CC8.1"] },
    { name: "Board oversight meeting minutes.pdf", type: "DOCUMENT", description: "Quarterly security review presented to the board.", collected: 70, expires: 295, controls: ["CC1.1", "CC1.2", "CC2.3"] },
    { name: "Backup restore test results.pdf", type: "DOCUMENT", description: "Evidence of successful backup restoration test.", collected: 33, expires: 150, controls: ["A1.2", "A1.3"] },
    { name: "Encryption standard attestation.pdf", type: "ATTESTATION", description: "Signed attestation of encryption-at-rest/in-transit standards.", collected: 18, expires: 200, controls: ["CC6.7", "C1.1"] },
    { name: "DPA register & ROPA export.xlsx", type: "DOCUMENT", description: "Data processing agreements and records of processing.", collected: 22, expires: 180, controls: ["P4.1", "P6.1"] },
  ];
  let evLinkCount = 0;
  for (const e of evidenceSeed) {
    const ev = await prisma.evidence.create({
      data: { name: e.name, type: e.type, description: e.description, collectedAt: daysAgo(e.collected), expiresAt: daysFromNow(e.expires) },
    });
    const links = e.controls.map((code) => controlByCode[code]).filter(Boolean).map((controlId) => ({ evidenceId: ev.id, controlId }));
    if (links.length) {
      await prisma.evidenceLink.createMany({ data: links });
      evLinkCount += links.length;
    }
  }
  await prisma.task.createMany({
    data: [
      { title: "Enable FileVault on Casey's MacBook", description: "Remediate R-001 / CC6.7.", status: "IN_PROGRESS", dueAt: daysFromNow(3), assigneeId: contributor.id, relatedType: "risk", relatedId: "R-001" },
      { title: "Revoke Drew's GitHub admin access", description: "Offboarding deprovisioning — CC6.2.", status: "TODO", dueAt: daysFromNow(1), assigneeId: admin.id },
      { title: "Sign DPA with Notion", description: "Close GDPR Art.28 gap.", status: "TODO", dueAt: daysFromNow(14), assigneeId: admin.id },
      { title: "Enable secret scanning org-wide", description: "Remediate CC6.8 finding.", status: "TODO", dueAt: daysFromNow(7), assigneeId: contributor.id },
    ],
  });
  console.log(`  Evidence: ${evidenceSeed.length} artifacts, ${evLinkCount} control links`);

  // --------------------------------------------------------- trust center
  await prisma.trustProfile.create({
    data: {
      slug: "acme",
      companyName: "Acme Inc.",
      headline: "Security & privacy at Acme Inc.",
      description:
        "Acme Inc. builds cloud software for modern teams. We treat the security and privacy of customer data as foundational. This page shares our real-time compliance posture, the controls we monitor continuously, and the sub-processors we rely on.",
      contactEmail: "security@acme.com",
      statusPageUrl: "https://status.acme.com",
      published: true,
      faqs: {
        create: [
          { order: 0, question: "Is Acme SOC 2 compliant?", answer: "Acme Inc. maintains a SOC 2 Type II program covering the Security, Availability and Confidentiality trust services criteria. Our controls are monitored continuously and a current report is available under NDA." },
          { order: 1, question: "Are you GDPR compliant?", answer: "Yes. We maintain Records of Processing Activities (ROPA), run Data Protection Impact Assessments for high-risk processing, honor data subject requests within statutory timelines, and sign DPAs with sub-processors." },
          { order: 2, question: "How is data encrypted?", answer: "All customer data is encrypted in transit (TLS 1.2+) and at rest (AES-256). Encryption keys are managed via our cloud provider's KMS." },
          { order: 3, question: "How can I request your SOC 2 report or DPA?", answer: "Email security@acme.com. We will share our SOC 2 Type II report and DPA under a mutual NDA." },
        ],
      },
    },
  });
  console.log("  Trust Center: 1 profile, 4 FAQs");

  // ----------------------------------------------------- answer library
  const answerLibrary = [
    { category: "Encryption", question: "Is data encrypted at rest and in transit?", answer: "Yes. Data is encrypted at rest with AES-256 and in transit with TLS 1.2 or higher. Keys are managed by our cloud KMS.", keywords: "encryption rest transit tls aes kms" },
    { category: "Access Control", question: "Do you enforce multi-factor authentication?", answer: "MFA is enforced for all employees on all systems via our identity provider (Okta), including privileged/admin accounts.", keywords: "mfa multi-factor authentication 2fa sso okta login" },
    { category: "Access Control", question: "How often do you perform access reviews?", answer: "User access to production systems is reviewed at least quarterly. Reviews are tracked with keep/revoke decisions and evidence retained.", keywords: "access review quarterly least privilege deprovision" },
    { category: "Monitoring", question: "Do you have continuous security monitoring?", answer: "Yes. We run automated control tests across cloud, identity, source control and endpoint integrations, with alerting on failures.", keywords: "monitoring continuous tests alerting logging siem" },
    { category: "Incident Response", question: "Do you have an incident response plan?", answer: "Yes. We maintain a documented incident response plan, run tabletop exercises, and notify affected customers without undue delay.", keywords: "incident response plan breach tabletop notification" },
    { category: "Business Continuity", question: "Do you back up data and test restores?", answer: "Customer data is backed up automatically and restore tests are performed periodically to validate recovery objectives.", keywords: "backup restore disaster recovery dr rto rpo continuity" },
    { category: "Personnel", question: "Do employees undergo background checks and security training?", answer: "All employees complete background checks at hire (where lawful), sign confidentiality agreements, and complete security awareness training annually.", keywords: "background check training nda confidentiality personnel hr onboarding" },
    { category: "Privacy", question: "How do you handle GDPR data subject requests?", answer: "We track DSARs from intake to completion and respond within statutory timelines. We maintain a ROPA and run DPIAs for high-risk processing.", keywords: "gdpr privacy dsar data subject ropa dpia retention" },
    { category: "Sub-processors", question: "Do you sign DPAs with sub-processors?", answer: "Yes. We maintain a current sub-processor inventory and sign Data Processing Agreements incorporating SCCs where required for international transfers.", keywords: "subprocessor dpa vendor third party scc transfer" },
    { category: "Vulnerability Management", question: "Do you perform penetration testing?", answer: "We engage an independent third party to perform annual penetration tests and track remediation of findings to closure.", keywords: "penetration test pentest vulnerability scanning remediation appsec" },
  ];
  await prisma.answerLibraryEntry.createMany({ data: answerLibrary });
  console.log(`  Answer library: ${answerLibrary.length} entries`);

  // simple keyword auto-fill used at seed time to mimic the in-app matcher
  const libEntries = await prisma.answerLibraryEntry.findMany();
  const matchAnswer = (q: string) => {
    const ql = q.toLowerCase();
    let best: { id: string; answer: string; score: number } | null = null;
    for (const e of libEntries) {
      const terms = (e.keywords ?? "").split(/\s+/).filter(Boolean);
      const score = terms.reduce((n, t) => (ql.includes(t) ? n + 1 : n), 0);
      if (score > 0 && (!best || score > best.score)) best = { id: e.id, answer: e.answer, score };
    }
    return best;
  };

  const questionnaires = [
    {
      name: "Acme Corp — Vendor Security Assessment",
      requester: "Acme Corp Procurement",
      dueAt: daysFromNow(9),
      status: "IN_PROGRESS" as const,
      questions: [
        "Is customer data encrypted at rest and in transit?",
        "Do you enforce multi-factor authentication for all employees?",
        "How frequently are user access reviews performed?",
        "Do you maintain continuous security monitoring?",
        "Do you have a documented incident response plan?",
        "Do you perform annual penetration testing?",
        "Do all employees complete security awareness training?",
      ],
    },
    {
      name: "Globex — Privacy & GDPR Questionnaire",
      requester: "Globex Data Protection Office",
      dueAt: daysFromNow(20),
      status: "DRAFT" as const,
      questions: [
        "How do you handle GDPR data subject requests?",
        "Do you sign DPAs with your sub-processors?",
        "Do you back up data and test restores?",
      ],
    },
  ];
  let qItemCount = 0;
  for (const q of questionnaires) {
    const items = q.questions.map((question, i) => {
      const m = matchAnswer(question);
      const answered = q.status !== "DRAFT" && !!m;
      return {
        order: i,
        question,
        answer: m?.answer ?? null,
        answered,
        autoFilled: !!m,
        libraryEntryId: m?.id ?? null,
      };
    });
    qItemCount += items.length;
    await prisma.securityQuestionnaire.create({
      data: { name: q.name, requester: q.requester, dueAt: q.dueAt, status: q.status, items: { create: items } },
    });
  }
  console.log(`  Questionnaires: ${questionnaires.length} (${qItemCount} questions)`);

  // ---------------------------------------------------------------- DPIAs
  const ropaInference = await prisma.processingActivity.findFirst({ where: { name: "Speech model inference logs" } });
  const ropaRecruitment = await prisma.processingActivity.findFirst({ where: { name: "Recruitment" } });
  await prisma.dpia.create({
    data: {
      refId: "DPIA-2026-001",
      name: "Speech model inference logging",
      description: "Assessment of privacy risk from retaining audio and transcripts (which may contain personal or special-category data) for model quality monitoring and improvement.",
      processingActivityId: ropaInference?.id ?? null,
      status: "APPROVED",
      necessity: "Processing is necessary for our legitimate interest in maintaining and improving model accuracy. Less intrusive alternatives (no logging) would materially degrade quality monitoring; logging is minimized and time-boxed.",
      inherentLikelihood: 4,
      inherentImpact: 4,
      safeguards: "90-day retention cap; pseudonymization of identifiers; access restricted to ML on-call; DPA + SCCs with sub-processors (Datadog, OpenAI); opt-out honored; audio excluded from training without consent.",
      residualLikelihood: 2,
      residualImpact: 3,
      dpoReviewer: "External DPO (Privacy Counsel LLP)",
      reviewedAt: daysAgo(30),
    },
  });
  await prisma.dpia.create({
    data: {
      refId: "DPIA-2026-002",
      name: "Candidate evaluation & recruitment",
      description: "Assessment of privacy risk from processing applicant CVs, contact details and interview notes within the ATS.",
      processingActivityId: ropaRecruitment?.id ?? null,
      status: "IN_REVIEW",
      necessity: "Necessary to evaluate applicants for employment. Data minimized to what is relevant to the role; retention limited to 12 months after a decision.",
      inherentLikelihood: 3,
      inherentImpact: 3,
      safeguards: "Role-based access in the ATS; 12-month retention then deletion; no automated decision-making; candidate privacy notice provided at application.",
      residualLikelihood: 2,
      residualImpact: 2,
      dpoReviewer: "External DPO (Privacy Counsel LLP)",
    },
  });
  console.log("  DPIAs: 2");

  // --------------------------------------------- onboarding / offboarding
  const onboardingTemplate = [
    "Background check completed",
    "Confidentiality / NDA signed",
    "Security awareness training assigned",
    "Accounts provisioned (least privilege)",
    "Company device enrolled in MDM",
    "Acceptable Use Policy acknowledged",
  ];
  const offboardingTemplate = [
    "All system accounts deactivated",
    "MFA tokens / SSO sessions revoked",
    "Company device returned & wiped",
    "Access to repositories & cloud revoked",
    "Exit interview & data handover completed",
  ];
  const taylor = employeeByEmail["taylor@acme.com"];
  const drew = employeeByEmail["drew@acme.com"];
  let jmlCount = 0;
  if (taylor) {
    await prisma.onboardingTask.createMany({
      data: onboardingTemplate.map((title, i) => ({
        employeeId: taylor,
        kind: "ONBOARDING" as const,
        title,
        order: i,
        done: i < 2, // first two complete, rest pending
        dueAt: daysFromNow(10 - i),
        completedAt: i < 2 ? daysAgo(1) : null,
      })),
    });
    jmlCount += onboardingTemplate.length;
  }
  if (drew) {
    await prisma.onboardingTask.createMany({
      data: offboardingTemplate.map((title, i) => ({
        employeeId: drew,
        kind: "OFFBOARDING" as const,
        title,
        order: i,
        done: i < 4, // one outstanding offboarding task (overdue revocation)
        dueAt: daysAgo(5 - i),
        completedAt: i < 4 ? daysAgo(4) : null,
      })),
    });
    jmlCount += offboardingTemplate.length;
  }
  console.log(`  JML checklist tasks: ${jmlCount}`);

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

// Prisma namespace import kept for potential typing use.
void Prisma;
