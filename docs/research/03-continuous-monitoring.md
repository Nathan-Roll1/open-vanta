# Continuous Control Monitoring & Automated Evidence Collection

**Research report for "OpenVanta" (Vanta-style GRC automation)**
Scope: SOC 2 (Type I & II) + GDPR · Stack: Next.js 14 (App Router) + TypeScript + Tailwind + PostgreSQL/Prisma · Multi-tenant-capable, internal-first.

This document is implementation-ready. It is the source-of-truth for the build agent producing (a) the data model, (b) the control/test library, and (c) the monitoring UI.

---

## 0. Executive summary — how Vanta-style CCM actually works

Continuous Control Monitoring (CCM) replaces the one-time, screenshot-driven audit with an always-on loop:

```
 connect integration  ->  discover resources/assets  ->  run scheduled tests
        ^                                                        |
        |                                                        v
   remediate (ticket)  <-  control status rollup  <-  store TestResult + evidence artifact
```

1. **Connect**: An admin authorizes an integration (OAuth, API key, cloud role assumption, or read-only IAM). Credentials are stored encrypted in `IntegrationConnection`.
2. **Discover**: A sync job pulls the inventory of *resources* the integration exposes (EC2 instances, S3 buckets, Okta users, GitHub repos, laptops, employees). These become `Resource` rows.
3. **Test**: On a schedule (typically hourly→daily), each `Test` definition evaluates one assertion against one or more resources (or aggregate account state). Each evaluation emits a `TestResult` with `PASS | FAIL | ERROR | NA`, the affected resource list, and an **evidence artifact** (raw JSON snapshot + human-readable rendering).
4. **Roll up**: Test results map (many-to-many) to **controls**; controls map to **framework requirements** (SOC 2 Common Criteria, GDPR articles). A control is `OK` only if all mapped tests pass (and all manual evidence is current). Failing tests open/auto-close findings and optionally create tickets.
5. **Evidence**: Every TestResult snapshot is immutable, timestamped, and retained — this is the artifact an auditor samples. For Type II, the *history* of passing results across the audit window (e.g., 3–12 months) is the evidence of operating effectiveness.

The two SOC 2 report types drive the data design:
- **Type I** = controls *designed* appropriately at a point in time → needs the *latest* passing TestResult.
- **Type II** = controls *operated effectively* over a period → needs **continuous history** of TestResults across the window. This is why `TestResult` must be append-only/time-series, never overwritten.

Sources: AICPA TSC 2017 (rev. 2022); Vanta/Drata/Secureframe public docs; cloud provider security best-practice docs (CIS Benchmarks, AWS Foundational Security Best Practices, CIS GCP/Azure). URLs inline below.

---

## 1. Integration catalog

Each integration is a *plugin* exposing: (a) an auth method, (b) a `discover()` that materializes `Resource`s, (c) a set of `Test` definitions. Categories below.

| Category | Providers | Primary evidence value |
|---|---|---|
| Cloud / IaaS | AWS, GCP, Azure | Infra config: encryption, logging, network exposure, IAM |
| Identity / IdP / SSO | Okta, Google Workspace, Microsoft Entra ID (Azure AD), JumpCloud, OneLogin | MFA, provisioning/deprovisioning, password policy, SSO coverage |
| Source control & CI/CD | GitHub, GitLab, Bitbucket | Branch protection, code review, secret scanning, SDLC |
| MDM / Endpoint | Jamf Pro, Kandji, Microsoft Intune, Hexnode, Fleet, CrowdStrike | Disk encryption, screen lock, OS patch level, AV/EDR |
| Task / Ticketing | Jira, Linear, GitHub Issues, Asana, ServiceNow | Change management, remediation SLAs, risk register workflow |
| HRIS | Rippling, Gusto, Workday, Bamboo HR, Justworks, Deel | Employee roster (source of truth for "who is in scope"), onboarding/offboarding, background checks, policy/training acceptance |
| Version control of policies / training | Vanta-native, KnowBe4, Curricula | Security-awareness training completion, policy acceptance |
| Vuln mgmt / monitoring | Snyk, Dependabot, AWS Inspector, Qualys, Datadog, PagerDuty | Vulnerability remediation SLAs, alerting/on-call, log monitoring |

The **HRIS roster is the master in-scope-personnel list**: identity, MDM, and training checks are evaluated *per employee* by joining on HRIS-discovered people. This join is central — most "X% of employees have MFA / encrypted laptops / completed training" rollups are HRIS ⨝ {IdP, MDM, training}.

---

## 2. Per-integration automated checks (Tests)

Notation for each test: **`test_key`** — assertion → **pass/fail logic** → *evidence artifact*. `target` = the resource type the test owns. Severity is the default finding severity.

### 2.1 AWS (assume-role, read-only `SecurityAudit` + `ViewOnlyAccess`)

Discovery: accounts, regions, IAM users/roles/policies, S3 buckets, EBS volumes, RDS instances, EC2 instances, security groups, CloudTrail trails, KMS keys, Config recorders, GuardDuty detectors, VPCs.

| test_key | Assertion / pass logic | target | evidence artifact | sev |
|---|---|---|---|---|
| `aws_root_mfa_enabled` | `GetAccountSummary.AccountMFAEnabled == 1` | Account | account summary JSON | crit |
| `aws_root_no_access_keys` | Root has 0 active access keys (`AccountAccessKeysPresent == 0`) | Account | credential report row | crit |
| `aws_iam_user_mfa` | Every IAM user with console password has MFA device | IamUser | credential report (per user) | high |
| `aws_iam_password_policy` | Min length ≥ 14, requires symbols/numbers/upper/lower, max-age ≤ 90d, reuse-prevention ≥ 24 | Account | `GetAccountPasswordPolicy` JSON | med |
| `aws_iam_unused_credentials_90d` | No active access key / password unused > 90 days | IamUser | credential report (last-used) | med |
| `aws_iam_no_admin_star` | No customer-managed policy grants `Action:* Resource:*` to users | IamPolicy | policy document JSON | high |
| `aws_s3_block_public_access` | Account-level + bucket-level BPA all 4 flags `true` | S3Bucket | `GetPublicAccessBlock` per bucket | crit |
| `aws_s3_no_public_acl_policy` | No bucket ACL grants AllUsers/AuthenticatedUsers; no policy allows `Principal:*` without condition | S3Bucket | ACL + policy JSON | crit |
| `aws_s3_encryption_at_rest` | `GetBucketEncryption` present (SSE-S3 or SSE-KMS) | S3Bucket | encryption config JSON | high |
| `aws_s3_versioning` | Versioning = Enabled (for critical buckets) | S3Bucket | versioning status | low |
| `aws_ebs_encryption` | All volumes `Encrypted == true`; account default EBS encryption on | EbsVolume | volume describe JSON | high |
| `aws_rds_encryption` | `StorageEncrypted == true` for all DB instances/clusters | RdsInstance | describe JSON | high |
| `aws_rds_not_public` | `PubliclyAccessible == false` | RdsInstance | describe JSON | high |
| `aws_rds_backup_retention` | `BackupRetentionPeriod >= 7` (or policy threshold) | RdsInstance | describe JSON | med |
| `aws_cloudtrail_enabled` | ≥1 multi-region trail, `IsLogging == true` | CloudTrail | trail status JSON | crit |
| `aws_cloudtrail_log_validation` | `LogFileValidationEnabled == true` | CloudTrail | trail config | med |
| `aws_cloudtrail_encrypted` | Trail logs encrypted with KMS (`KmsKeyId` set) | CloudTrail | trail config | med |
| `aws_config_enabled` | AWS Config recorder enabled, recording all resources, in every active region | ConfigRecorder | recorder status | med |
| `aws_guardduty_enabled` | GuardDuty detector exists & `Status == ENABLED` per region | GuardDutyDetector | detector JSON | high |
| `aws_sg_no_open_ssh_rdp` | No SG ingress `0.0.0.0/0` to ports 22/3389 | SecurityGroup | SG rules JSON | crit |
| `aws_sg_no_open_all_ports` | No SG ingress `0.0.0.0/0` to all ports | SecurityGroup | SG rules JSON | high |
| `aws_kms_key_rotation` | Customer-managed CMKs have annual rotation enabled | KmsKey | `GetKeyRotationStatus` | med |
| `aws_vpc_flow_logs` | Flow logs enabled on every VPC | Vpc | flow-log describe | med |
| `aws_ebs_snapshots_not_public` | No snapshot has `CreateVolumePermission` Group=all | EbsSnapshot | snapshot attr | high |

Refs: AWS Foundational Security Best Practices (https://docs.aws.amazon.com/securityhub/latest/userguide/fsbp-standard.html); CIS AWS Foundations Benchmark v3 (https://www.cisecurity.org/benchmark/amazon_web_services).

### 2.2 GCP (service-account JSON key or Workload Identity Federation; roles: `viewer` + `securityReviewer`)

Discovery: projects, folders, org; Compute instances, disks, firewall rules, networks; Cloud Storage buckets; Cloud SQL; service accounts & IAM bindings; KMS keyrings/keys; logging sinks.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `gcp_storage_uniform_access` | Bucket uniform bucket-level access enabled | GcsBucket | bucket metadata | med |
| `gcp_storage_not_public` | No IAM binding grants `allUsers`/`allAuthenticatedUsers` on bucket | GcsBucket | IAM policy JSON | crit |
| `gcp_cmek_encryption` | Sensitive buckets/disks use CMEK (`kmsKeyName` set) | GcsBucket/Disk | metadata | med |
| `gcp_sql_no_public_ip` | Cloud SQL `ipConfiguration.ipv4Enabled == false` or no `0.0.0.0/0` authorized network | CloudSqlInstance | settings JSON | high |
| `gcp_sql_require_ssl` | `settings.ipConfiguration.requireSsl == true` | CloudSqlInstance | settings JSON | med |
| `gcp_compute_disk_encryption` | Disks encrypted (default Google or CMEK) | ComputeDisk | metadata | med |
| `gcp_firewall_no_open_ssh_rdp` | No firewall allows `0.0.0.0/0` to tcp:22/3389 | FirewallRule | rule JSON | crit |
| `gcp_sa_no_user_managed_keys` | Service accounts have no user-managed keys (or rotated < 90d) | ServiceAccount | key list | high |
| `gcp_iam_no_primitive_roles` | No member granted primitive `roles/owner|editor` at project level (prefer predefined) | IamBinding | policy JSON | med |
| `gcp_audit_logging_enabled` | Data Access audit logs enabled for all services | Project | audit config | high |
| `gcp_kms_rotation` | KMS keys have `rotationPeriod` set (≤ 90d) | KmsKey | key metadata | med |
| `gcp_os_login_enabled` | `enable-oslogin` metadata = TRUE org/project-wide | Project | metadata | low |

Refs: CIS Google Cloud Platform Foundation Benchmark (https://www.cisecurity.org/benchmark/google_cloud_computing_platform).

### 2.3 Azure (Entra ID app registration / managed identity; `Reader` + `Security Reader`)

Discovery: subscriptions, resource groups, storage accounts, VMs, disks, NSGs, SQL servers/DBs, Key Vaults, Activity Log settings, Defender plans.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `azure_storage_secure_transfer` | Storage account `supportsHttpsTrafficOnly == true` | StorageAccount | properties JSON | med |
| `azure_storage_not_public` | `allowBlobPublicAccess == false`; no anonymous containers | StorageAccount | properties + container ACL | crit |
| `azure_storage_encryption` | Encryption at rest enabled (default; CMK for sensitive) | StorageAccount | properties | med |
| `azure_disk_encryption` | OS/data disks encrypted (SSE/ADE) | ManagedDisk | properties | high |
| `azure_sql_tde` | SQL DB Transparent Data Encryption = Enabled | SqlDatabase | TDE config | high |
| `azure_sql_auditing` | SQL Server auditing enabled | SqlServer | auditing settings | med |
| `azure_nsg_no_open_ssh_rdp` | No NSG rule allows `Internet`/`*` source to 22/3389 | NetworkSecurityGroup | rule JSON | crit |
| `azure_defender_enabled` | Microsoft Defender for Cloud standard tier on key plans | Subscription | pricing config | med |
| `azure_activity_log_retention` | Activity log / diagnostic settings exported & retained ≥ 90d | Subscription | diagnostic settings | med |
| `azure_keyvault_soft_delete` | Key Vault soft-delete + purge protection enabled | KeyVault | properties | med |

Entra ID identity tests are listed under §2.4 (treated as an IdP).
Refs: CIS Microsoft Azure Foundations Benchmark (https://www.cisecurity.org/benchmark/azure).

### 2.4 Identity providers — Okta / Google Workspace / Microsoft Entra ID

Discovery: users (active/suspended/deprovisioned), groups, MFA factors, apps/SSO assignments, password policy, admin roles.

| test_key | Pass logic | applies | target | evidence | sev |
|---|---|---|---|---|---|
| `idp_mfa_enforced_all` | 100% of active users have ≥1 strong MFA factor enrolled (or covered by an enforced MFA policy) | all | IdpUser | per-user factor list | crit |
| `idp_mfa_admins` | All admin/privileged users have MFA | all | IdpUser | factor list | crit |
| `idp_password_policy` | Min length ≥ 12 (≥14 preferred), complexity, lockout threshold set, history ≥ 4 | all | IdpPolicy | policy JSON | high |
| `idp_session_timeout` | Idle session timeout ≤ policy (e.g. ≤ 12h / SSO re-auth) | Okta/Entra | IdpPolicy | policy JSON | low |
| `idp_deprovisioning_timely` | No user `status == DEPROVISIONED/SUSPENDED` in HRIS-terminated set still has active sessions/app access; deactivation within SLA (e.g. 24h of HRIS termination) | all | IdpUser | join HRIS term date vs IdP deactivation | crit |
| `idp_no_orphan_accounts` | Every active IdP user maps to an active HRIS employee (or approved service/non-human exception) | all | IdpUser | HRIS ⨝ IdP diff | high |
| `idp_admin_count_minimized` | Number of super-admins ≤ threshold (least privilege) | all | IdpUser | admin role list | med |
| `gw_2sv_enforced` | Google Workspace 2-Step Verification enforced org-wide | GW | IdpPolicy | enforcement setting | high |
| `gw_less_secure_apps_off` | "Less secure apps" disabled | GW | setting | low |
| `entra_security_defaults_or_ca` | Entra security defaults OR conditional-access MFA policy enabled | Entra | IdpPolicy | CA policy JSON | high |
| `okta_factor_strength` | Phishing-resistant / disallow SMS-only where policy requires | Okta | IdpPolicy | factor policy | med |

Note: MFA "enrolled" vs "enforced" differ — prefer testing the *enforcement policy* plus per-user factor enrollment, and report both.

### 2.5 Source control & CI — GitHub / GitLab / Bitbucket

Discovery: org, repos, default branches, branch-protection rules, members & roles, webhooks, secret-scanning/Dependabot status, CODEOWNERS.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `scm_branch_protection_default` | Default branch has protection enabled | Repo | branch-protection JSON | high |
| `scm_required_reviews` | `required_pull_request_reviews.required_approving_review_count >= 1` (2 for critical repos) | Repo | protection JSON | high |
| `scm_dismiss_stale_reviews` | Stale approvals dismissed on new commits | Repo | protection JSON | med |
| `scm_no_force_push` | Force-push to protected branch disabled | Repo | protection JSON | med |
| `scm_no_direct_push` | Direct pushes disallowed (PR required); admins included (`enforce_admins`) | Repo | protection JSON | med |
| `scm_required_status_checks` | CI status checks required to merge (`strict == true`) | Repo | protection JSON | med |
| `scm_secret_scanning` | GitHub secret scanning + push protection enabled (or GitLab secret detection) | Repo | repo security settings | high |
| `scm_dependabot_alerts` | Dependabot/vulnerability alerts enabled | Repo | security settings | med |
| `scm_codeowners_present` | CODEOWNERS file exists for critical repos | Repo | file existence | low |
| `scm_2fa_org` | Org requires 2FA for all members | ScmOrg | org settings | crit |
| `scm_no_external_admins` | No unexpected external collaborators with admin | Repo | collaborator list | med |
| `scm_signed_commits` | Require signed commits on protected branch (if policy) | Repo | protection JSON | low |

Refs: GitHub branch protection API (https://docs.github.com/rest/branches/branch-protection); GitLab protected branches API.

### 2.6 MDM / Endpoint — Jamf Pro / Kandji / Microsoft Intune / Fleet / CrowdStrike

Discovery: enrolled devices, owner (join to HRIS/IdP), OS + version, FileVault/BitLocker status, screen-lock policy, last check-in, installed AV/EDR.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `mdm_disk_encryption` | FileVault (macOS) / BitLocker (Windows) `enabled == true` on every managed laptop | Device | device inventory record | crit |
| `mdm_screen_lock` | Screen-lock/auto-lock enforced, timeout ≤ policy (e.g. ≤ 15 min) with password | Device | profile/inventory | high |
| `mdm_os_up_to_date` | OS version ≥ minimum supported / within N versions of latest | Device | inventory OS field | med |
| `mdm_password_required` | Login password/passcode required at startup & wake | Device | profile | high |
| `mdm_antivirus_present` | EDR/AV agent installed and running (e.g. CrowdStrike/Defender) | Device | installed-apps inventory | high |
| `mdm_firewall_on` | Host firewall enabled | Device | inventory | med |
| `mdm_recent_checkin` | Last check-in within N days (e.g. 30) — proves agent live | Device | last_seen timestamp | low |
| `mdm_enrolled_coverage` | Every HRIS employee with a workstation has ≥1 enrolled, compliant device | Device | HRIS ⨝ MDM diff | high |
| `mdm_auto_updates` | Automatic OS/security updates enabled | Device | profile | med |

Coverage tests (`mdm_enrolled_coverage`) are the most audit-relevant: they require the HRIS roster join to detect employees with *no* managed device.

### 2.7 Task / Ticketing — Jira / Linear / GitHub Issues / ServiceNow

Used for **change management**, **vulnerability remediation SLA**, and as the **remediation sink** for findings.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `ticket_change_mgmt_linked` | Sampled prod changes (deploys/PRs) reference an approved ticket | Ticket | ticket + PR linkage | med |
| `ticket_vuln_sla` | Critical/high vulns have a ticket resolved within SLA (e.g. crit ≤ 30d, high ≤ 90d) | Ticket | ticket lifecycle timestamps | high |
| `ticket_remediation_open_aged` | No compliance finding ticket open beyond SLA | Ticket | ticket age | med |

The platform also *writes* tickets here on FAIL (see §6 remediation).

### 2.8 HRIS — Rippling / Gusto / Workday / BambooHR / Justworks / Deel

Source of truth for personnel. Discovery: employees (active/terminated), hire/term dates, roles/departments, contractor flag, background-check status, manager.

| test_key | Pass logic | target | evidence | sev |
|---|---|---|---|---|
| `hris_background_check` | Every employee has completed background check before/at start (where legally permitted) | Employee | HRIS bg-check field | high |
| `hris_offboarding_complete` | Terminated employees deprovisioned from IdP/MDM within SLA (cross-system) | Employee | term date ⨝ IdP/MDM | crit |
| `hris_onboarding_policy_accept` | New hires accepted required policies within N days | Employee | policy-acceptance join | med |
| `hris_security_training` | Every active employee completed annual security-awareness training | Employee | training completion join | high |
| `hris_roster_freshness` | Roster synced within last 24h (data quality gate) | Connection | sync timestamp | low |

### 2.9 Native / Vanta-style internal checks (no external integration)

- `policy_published_current` — required policies (InfoSec, Access Control, IR, BCP/DR, Vendor Mgmt, Data Retention, etc.) exist, approved, and reviewed within 12 months.
- `vendor_review_current` — each in-scope subprocessor/vendor has a current risk review + DPA.
- `risk_assessment_annual` — risk assessment performed within 12 months.
- `pentest_annual` — penetration test report on file within window.
- `incident_response_test` — IR tabletop/test conducted within window.
- `bcdr_test` — backup restore / DR test evidence within window.

---

## 3. Data model (PostgreSQL / Prisma)

### 3.1 Entity overview

```
Organization 1───* IntegrationConnection *───1 Integration(catalog)
IntegrationConnection 1───* Resource
TestDefinition(catalog) 1───* TestInstance(per connection) 1───* TestResult 1───* TestResultResource *───1 Resource
TestDefinition *───* Control (TestControlMapping)
Control *───* Requirement (ControlRequirementMapping)   Requirement *───1 Framework
TestResult ──(fail)──> Finding 1───* RemediationTicket
Employee(HRIS) used as join key across Resource(owner)
```

### 3.2 Enums

```prisma
enum IntegrationCategory { CLOUD IDENTITY SCM MDM TICKETING HRIS VULN MONITORING NATIVE }
enum AuthMethod { OAUTH2 API_KEY AWS_ASSUME_ROLE GCP_SERVICE_ACCOUNT AZURE_APP BASIC TOKEN }
enum ConnectionStatus { PENDING CONNECTED DEGRADED ERROR DISCONNECTED EXPIRED }
enum TestResultStatus { PASS FAIL ERROR NOT_APPLICABLE DISABLED }
enum TestSeverity { CRITICAL HIGH MEDIUM LOW INFO }
enum ControlStatus { OK AT_RISK FAILING DEACTIVATED NEEDS_ATTENTION NOT_MONITORED }
enum FindingStatus { OPEN REMEDIATING RESOLVED ACCEPTED_RISK FALSE_POSITIVE }
enum FrameworkType { SOC2 GDPR ISO27001 HIPAA CUSTOM }
enum EvidenceType { TEST_SNAPSHOT DOCUMENT SCREENSHOT MANUAL_ATTESTATION EXTERNAL_URL }
enum ScheduleCadence { HOURLY EVERY_6H DAILY WEEKLY MONTHLY ON_DEMAND }
```

### 3.3 Core tables (Prisma-flavored; `orgId` on every tenant-scoped table)

```prisma
model Integration {              // static catalog of supported providers
  id            String   @id @default(cuid())
  slug          String   @unique          // "aws", "okta", "github", "jamf"
  name          String
  category      IntegrationCategory
  authMethod    AuthMethod
  logoUrl       String?
  configSchema  Json                       // JSON schema describing required connection fields
  docsUrl       String?
  isBeta        Boolean  @default(false)
  testDefs      TestDefinition[]
  connections   IntegrationConnection[]
}

model IntegrationConnection {     // a tenant's authorized instance of an Integration
  id             String   @id @default(cuid())
  orgId          String
  integrationId  String
  displayName    String                      // "AWS – prod (1234...)"
  status         ConnectionStatus @default(PENDING)
  authMethod     AuthMethod
  // Secrets: store ONLY ciphertext. Encrypt with envelope encryption (KMS data key).
  encryptedCredentials Bytes                  // AES-256-GCM ciphertext blob
  credentialKeyId      String                 // KMS/data-key id used (for rotation)
  oauthScopes    String[]
  tokenExpiresAt DateTime?
  externalAccountId String?                   // AWS account id, Okta org url, GH org slug
  lastSyncAt     DateTime?
  lastSyncStatus String?
  syncError      String?
  createdById    String
  createdAt      DateTime @default(now())
  integration    Integration @relation(fields: [integrationId], references: [id])
  resources      Resource[]
  testInstances  TestInstance[]
  @@index([orgId, integrationId])
}

model Resource {                   // asset discovered via an integration
  id             String   @id @default(cuid())
  orgId          String
  connectionId   String
  resourceType   String                       // "s3_bucket","iam_user","github_repo","device","employee"
  externalId     String                       // ARN, email, repo node id, device udid
  name           String?
  region         String?
  ownerEmployeeId String?                      // join to Employee (device/account owner)
  metadata       Json                          // raw provider object (last seen)
  firstSeenAt    DateTime @default(now())
  lastSeenAt     DateTime @default(now())
  isActive       Boolean  @default(true)        // soft-delete when no longer discovered
  connection     IntegrationConnection @relation(fields: [connectionId], references: [id])
  @@unique([connectionId, resourceType, externalId])
  @@index([orgId, resourceType])
}

model TestDefinition {            // static catalog entry of a check (the "what")
  id             String   @id @default(cuid())
  key            String   @unique             // "aws_s3_block_public_access"
  integrationId  String?                       // null for NATIVE
  title          String
  description    String
  rationale      String                        // why it matters / what auditors look for
  remediation    String                        // how to fix
  targetResourceType String?                    // resource type it evaluates
  severity       TestSeverity
  defaultCadence ScheduleCadence @default(DAILY)
  evidenceTemplate Json                         // how to render the artifact
  integration    Integration? @relation(fields: [integrationId], references: [id])
  controlLinks   TestControlMapping[]
  instances      TestInstance[]
}

model TestInstance {              // a TestDefinition bound to a specific connection (the "where/when")
  id             String   @id @default(cuid())
  orgId          String
  testDefId      String
  connectionId   String?                        // null for native/org-level
  enabled        Boolean  @default(true)
  cadence        ScheduleCadence                 // overrides default
  cronExpr       String?                          // explicit cron if cadence==custom
  nextRunAt      DateTime?
  lastRunAt      DateTime?
  muted          Boolean  @default(false)         // suppress findings (with reason+expiry)
  muteReason     String?
  muteExpiresAt  DateTime?
  testDef        TestDefinition @relation(fields: [testDefId], references: [id])
  results        TestResult[]
  @@unique([orgId, testDefId, connectionId])
  @@index([orgId, nextRunAt])
}

model TestResult {                // APPEND-ONLY time-series — the heart of Type II evidence
  id             String   @id @default(cuid())
  orgId          String
  testInstanceId String
  status         TestResultStatus
  evaluatedAt    DateTime @default(now())
  durationMs     Int?
  passingCount   Int      @default(0)            // resources passing
  failingCount   Int      @default(0)
  summary        String?                          // "3 of 42 buckets allow public access"
  evidence       Json                              // immutable snapshot artifact (raw + rendered)
  evidenceHash   String                            // sha256 of evidence for integrity
  errorMessage   String?
  testInstance   TestInstance @relation(fields: [testInstanceId], references: [id])
  affected       TestResultResource[]
  @@index([orgId, testInstanceId, evaluatedAt])
}

model TestResultResource {        // which resources failed/passed in a given result
  id            String  @id @default(cuid())
  testResultId  String
  resourceId    String
  passed        Boolean
  detail        Json?
  testResult    TestResult @relation(fields: [testResultId], references: [id])
  @@index([resourceId])
}
```

### 3.4 Controls, frameworks, mappings, findings

```prisma
model Framework {
  id        String @id @default(cuid())
  type      FrameworkType
  name      String                 // "SOC 2 Security (TSC 2017)"
  version   String
  requirements Requirement[]
}

model Requirement {                // a single criterion/article
  id          String @id @default(cuid())
  frameworkId String
  code        String               // "CC6.1", "Art. 32", "Art. 30"
  title       String
  text        String               // full requirement text
  framework   Framework @relation(fields: [frameworkId], references: [id])
  controlLinks ControlRequirementMapping[]
  @@unique([frameworkId, code])
}

model Control {                    // org's internal control statement
  id          String @id @default(cuid())
  orgId       String
  code        String               // "AC-01"
  name        String
  description String
  ownerUserId String?
  status      ControlStatus @default(NOT_MONITORED)   // derived (denormalized cache)
  statusComputedAt DateTime?
  testLinks   TestControlMapping[]
  reqLinks    ControlRequirementMapping[]
  manualEvidence Evidence[]
  @@unique([orgId, code])
}

model TestControlMapping {
  testDefId String
  controlId String
  testDef   TestDefinition @relation(fields: [testDefId], references: [id])
  control   Control        @relation(fields: [controlId], references: [id])
  @@id([testDefId, controlId])
}

model ControlRequirementMapping {
  controlId     String
  requirementId String
  control       Control     @relation(fields: [controlId], references: [id])
  requirement   Requirement @relation(fields: [requirementId], references: [id])
  @@id([controlId, requirementId])
}

model Finding {                    // opened when a TestInstance is failing
  id            String @id @default(cuid())
  orgId         String
  testInstanceId String
  status        FindingStatus @default(OPEN)
  severity      TestSeverity
  openedAt      DateTime @default(now())
  resolvedAt    DateTime?
  firstResultId String                 // result that opened it
  lastResultId  String
  ticketId      String?                 // external ticket linkage
  ticketUrl     String?
  @@index([orgId, status])
}

model Evidence {                   // manual/doc evidence + pointer to test snapshots
  id          String @id @default(cuid())
  orgId       String
  controlId   String?
  type        EvidenceType
  title       String
  fileUrl     String?
  collectedAt DateTime @default(now())
  expiresAt   DateTime?              // e.g. annual docs expire after 12 months
  testResultId String?               // when EvidenceType==TEST_SNAPSHOT
  control     Control? @relation(fields: [controlId], references: [id])
  @@index([orgId, controlId])
}

model Employee {                   // HRIS-sourced roster (join key for coverage tests)
  id            String @id @default(cuid())
  orgId         String
  hrisId        String
  email         String
  fullName      String
  status        String              // ACTIVE | TERMINATED | ON_LEAVE
  hireDate      DateTime?
  termDate      DateTime?
  isContractor  Boolean @default(false)
  bgCheckStatus String?
  department    String?
  @@unique([orgId, hrisId])
  @@index([orgId, email])
}
```

### 3.5 Why these shapes

- **`TestDefinition` (catalog) vs `TestInstance` (bound)**: one definition `aws_s3_block_public_access` becomes N instances — one per AWS connection. Schedules and mute live on the instance.
- **`TestResult` append-only**: never updated. The full pass/fail timeline is required to prove Type II *operating effectiveness* over the audit window; auditors sample results within the period.
- **`evidenceHash`**: SHA-256 over the snapshot guarantees tamper-evidence; store with the row, optionally to WORM/object storage.
- **`Resource.ownerEmployeeId`**: enables HRIS coverage joins (e.g., employees with no encrypted laptop).
- **Soft-delete via `isActive`/`lastSeenAt`**: keeps historical resources for past evidence while reflecting current inventory.
- **Secrets**: only `encryptedCredentials` (envelope-encrypted with a KMS data key + `credentialKeyId` for rotation). Never store plaintext or log it.

---

## 4. Control status rollup

### 4.1 Status of a single TestInstance (latest evaluation)

```
PASS    -> latest TestResult.status == PASS
FAILING -> latest TestResult.status == FAIL  (and not muted)
ERROR   -> latest TestResult.status == ERROR (data/connection problem; surfaced separately)
NA      -> NOT_APPLICABLE (no in-scope resources)
MUTED   -> instance.muted && now < muteExpiresAt (excluded from rollup, shown as info)
```

### 4.2 Control status (derived/denormalized into `Control.status`)

```ts
function computeControlStatus(control): ControlStatus {
  const tests = control.testLinks.map(latestResultFor).filter(notMuted, notNA);
  const manual = control.manualEvidence;

  if (tests.length === 0 && manual.length === 0) return 'NOT_MONITORED';
  if (tests.some(t => t.status === 'ERROR'))      return 'NEEDS_ATTENTION';
  if (tests.some(t => t.status === 'FAIL'))       return 'FAILING';        // any failing test fails the control
  if (manual.some(e => e.expiresAt && e.expiresAt < now)) return 'AT_RISK'; // stale doc evidence
  return 'OK';
}
```

Rule of thumb (matches Vanta/Drata UX): **a control is green only when every mapped automated test passes AND every required manual evidence item is present and unexpired.** A single failing test turns the control (and the requirements it maps to) red.

### 4.3 Framework / requirement rollup

- Requirement status = worst status among controls mapped to it.
- Framework readiness % = `controlsOK / controlsTotal` (weighted optionally by criticality).
- Dashboard surfaces: framework progress bars (SOC 2 %, GDPR %), failing-control count, tests-by-status donut, and a remediation queue sorted by severity × age.

### 4.4 SOC 2 Common Criteria to seed (TSC 2017, rev. 2022)

Security (Common Criteria) — required for every SOC 2:
- **CC1.x** Control Environment: CC1.1–CC1.5 (integrity/ethics, board oversight, structure/authority, competence, accountability).
- **CC2.x** Communication & Information: CC2.1–CC2.3.
- **CC3.x** Risk Assessment: CC3.1–CC3.4 (objectives, identify/analyze risk, fraud risk, change-impact).
- **CC4.x** Monitoring Activities: CC4.1–CC4.2.
- **CC5.x** Control Activities: CC5.1–CC5.3.
- **CC6.x** Logical & Physical Access: CC6.1–CC6.8 (logical access provisioning, registration/auth, deprovisioning, access reviews, physical, data disposal, encryption-in-transit, malware/endpoint).
- **CC7.x** System Operations: CC7.1–CC7.5 (vuln detection, monitoring/anomaly, incident eval, incident response, recovery).
- **CC8.x** Change Management: CC8.1.
- **CC9.x** Risk Mitigation: CC9.1–CC9.2 (business disruption, vendor/subprocessor risk).

Optional Trust Service Categories (add only if in scope): **A1.1–A1.3** Availability, **C1.1–C1.2** Confidentiality, **PI1.1–PI1.5** Processing Integrity, **P1–P8** Privacy.

Example test→CC mapping:
- `aws_iam_user_mfa`, `idp_mfa_enforced_all`, `idp_password_policy` → **CC6.1**
- `idp_deprovisioning_timely`, `hris_offboarding_complete` → **CC6.2 / CC6.3**
- access-review evidence → **CC6.3**
- `aws_s3_encryption_at_rest`, `aws_ebs_encryption`, `azure_sql_tde` → **CC6.1 (encryption) / C1.x**
- TLS/`aws_s3_no_public_acl_policy` → **CC6.7**
- `mdm_antivirus_present`, `mdm_os_up_to_date` → **CC6.8**
- `aws_guardduty_enabled`, `gcp_audit_logging_enabled`, `aws_cloudtrail_enabled` → **CC7.1 / CC7.2**
- `scm_required_reviews`, `scm_branch_protection_default`, `ticket_change_mgmt_linked` → **CC8.1**
- `ticket_vuln_sla`, `scm_dependabot_alerts` → **CC7.1**
- `vendor_review_current` → **CC9.2**

Source: AICPA Trust Services Criteria (https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022).

### 4.5 GDPR articles to seed (most relevant to a tech platform)

- **Art. 5** Principles (lawfulness, minimisation, accuracy, storage limitation, integrity & confidentiality).
- **Art. 6** Lawful basis; **Art. 7** Consent.
- **Art. 12–14** Transparency/information to data subjects.
- **Art. 15–22** Data-subject rights (access, rectification, erasure/"right to be forgotten" Art. 17, portability Art. 20, objection Art. 21).
- **Art. 24** Controller responsibility; **Art. 25** Data protection by design & by default.
- **Art. 28** Processor obligations (DPAs with subprocessors).
- **Art. 30** Records of Processing Activities (RoPA).
- **Art. 32** Security of processing (encryption, confidentiality/integrity/availability/resilience, restore testing) — **maps directly to most cloud/MDM/identity tests**.
- **Art. 33/34** Breach notification (72h to authority / to data subjects).
- **Art. 35** Data Protection Impact Assessment (DPIA).
- **Art. 37–39** DPO.
- **Art. 44–49** International transfers (SCCs/adequacy).

Example mapping: encryption/access/backup tests → **Art. 32**; deprovisioning/access control → **Art. 32 + Art. 5(1)(f)**; RoPA document evidence → **Art. 30**; subprocessor reviews/DPAs → **Art. 28**; breach-response IR test → **Art. 33/34**.

Source: GDPR full text (https://gdpr-info.eu/).

---

## 5. Scheduling

### 5.1 Cadence model

- Each `TestInstance` has a `cadence` enum (HOURLY/EVERY_6H/DAILY/WEEKLY/MONTHLY/ON_DEMAND) or an explicit `cronExpr`.
- Default cadences by category: cloud config = **daily**; identity/MFA = **daily**; SCM = **daily**; MDM = **every 6h–daily** (device check-ins); HRIS = **daily**; native/doc-expiry = **daily** (cheap) but effectively evaluated against `expiresAt`.
- A scheduler computes `nextRunAt` and enqueues due instances. Recommended infra: a durable job queue (BullMQ/Redis or `pg-boss` on Postgres) + a cron dispatcher (Vercel Cron is removed per the org's stack — use a worker process / Railway cron / `node-cron` in a long-running worker, or `pg_cron`).

### 5.2 Execution loop (pseudo)

```ts
// dispatcher (every minute)
const due = await db.testInstance.findMany({
  where: { enabled: true, nextRunAt: { lte: now() } }, take: 500,
});
for (const inst of due) await queue.add('run-test', { testInstanceId: inst.id });

// worker
async function runTest({ testInstanceId }) {
  const inst = await loadWithDefAndConnection(testInstanceId);
  const ctx  = await buildContext(inst.connection);          // decrypt creds, build client
  const out  = await registry.get(inst.testDef.key).run(ctx, inst);
  const res  = await db.testResult.create({ data: {
    testInstanceId, status: out.status, evidence: out.evidence,
    evidenceHash: sha256(out.evidence), passingCount: out.pass, failingCount: out.fail,
    summary: out.summary,
  }});
  await db.testResultResource.createMany({ data: out.resourceResults });
  await reconcileFinding(inst, res);                          // open/close findings, ticket
  await scheduleNext(inst);                                    // set nextRunAt by cadence
  await recomputeAffectedControls(inst.testDef);               // refresh Control.status cache
}
```

### 5.3 Sync vs test

Two distinct job types: **`sync`** (discover/refresh `Resource`s per connection) runs first and on its own cadence; **`run-test`** evaluates against the latest synced resources. Tests should read from stored `Resource`/fresh API per their nature (config tests can use cached inventory; coverage tests need fresh HRIS+target).

---

## 6. Remediation & findings lifecycle

- On `FAIL`: open or update a `Finding` (dedupe by `testInstanceId`); optionally auto-create a `RemediationTicket` in Jira/Linear with severity, affected resources, and remediation text from `TestDefinition.remediation`.
- On return to `PASS`: auto-resolve the Finding (`resolvedAt`), close the ticket (or comment).
- **Mute/exception**: `TestInstance.muted` with `muteReason` + `muteExpiresAt` (risk-accepted), excluded from rollup but tracked for the auditor.
- SLA timers per severity drive `ticket_vuln_sla` / `ticket_remediation_open_aged`.

---

## 7. Extensible plugin interface (TypeScript)

The whole system is a registry of typed plugins. Adding an integration or a test should require *only* implementing these interfaces and registering them — no core changes.

```ts
// ── shared types ───────────────────────────────────────────────
export type TestStatus = 'PASS' | 'FAIL' | 'ERROR' | 'NOT_APPLICABLE';

export interface EvidenceArtifact {
  raw: unknown;                       // exact provider response(s)
  rendered: Record<string, unknown>;  // normalized, human-readable
  capturedAt: string;                 // ISO timestamp
}

export interface ResourceResult {
  externalId: string;
  resourceType: string;
  passed: boolean;
  detail?: Record<string, unknown>;
}

export interface TestOutcome {
  status: TestStatus;
  summary: string;
  evidence: EvidenceArtifact;
  resourceResults: ResourceResult[];
  passingCount: number;
  failingCount: number;
}

export interface ConnectionContext {
  connectionId: string;
  orgId: string;
  // typed client factory; decrypts creds internally, never exposes plaintext upstream
  getClient<TClient>(): Promise<TClient>;
  listResources(resourceType: string): Promise<DiscoveredResource[]>;
  logger: Logger;
}

export interface DiscoveredResource {
  resourceType: string;
  externalId: string;
  name?: string;
  region?: string;
  ownerEmail?: string;            // for HRIS join
  metadata: Record<string, unknown>;
}

// ── a single check ─────────────────────────────────────────────
export interface TestPlugin {
  key: string;                    // "aws_s3_block_public_access" (unique, == TestDefinition.key)
  title: string;
  description: string;
  rationale: string;
  remediation: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  integrationSlug: string | null; // null => native
  targetResourceType?: string;
  defaultCadence: 'HOURLY' | 'EVERY_6H' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  controls: string[];             // control codes this test supports, e.g. ["CC6.1","Art.32"]
  run(ctx: ConnectionContext): Promise<TestOutcome>;
}

// ── an integration provider ────────────────────────────────────
export interface IntegrationPlugin {
  slug: string;                   // "aws"
  name: string;
  category: 'CLOUD' | 'IDENTITY' | 'SCM' | 'MDM' | 'TICKETING' | 'HRIS' | 'VULN' | 'MONITORING';
  authMethod: 'OAUTH2' | 'API_KEY' | 'AWS_ASSUME_ROLE' | 'GCP_SERVICE_ACCOUNT' | 'AZURE_APP' | 'TOKEN';
  configSchema: JSONSchema;       // fields the connect UI renders
  validateConnection(ctx: ConnectionContext): Promise<{ ok: boolean; error?: string }>;
  discover(ctx: ConnectionContext): Promise<DiscoveredResource[]>;
  tests: TestPlugin[];
}

// ── registry ───────────────────────────────────────────────────
class IntegrationRegistry {
  private integrations = new Map<string, IntegrationPlugin>();
  private tests = new Map<string, TestPlugin>();
  register(p: IntegrationPlugin) {
    this.integrations.set(p.slug, p);
    for (const t of p.tests) this.tests.set(t.key, t);
  }
  get(slug: string)        { return this.integrations.get(slug); }
  getTest(key: string)     { return this.tests.get(key); }
  all()                    { return [...this.integrations.values()]; }
}
export const registry = new IntegrationRegistry();
```

Example test implementation:

```ts
const awsS3PublicAccess: TestPlugin = {
  key: 'aws_s3_block_public_access',
  title: 'S3 Block Public Access enabled on all buckets',
  description: 'Ensures account- and bucket-level Block Public Access is fully enabled.',
  rationale: 'Public buckets are the #1 source of cloud data leaks; auditors verify no public S3 (CC6.1/CC6.7).',
  remediation: 'Enable account-level BPA and per-bucket BPA (all 4 flags) in the S3 console or via API.',
  severity: 'CRITICAL',
  integrationSlug: 'aws',
  targetResourceType: 's3_bucket',
  defaultCadence: 'DAILY',
  controls: ['CC6.1', 'CC6.7', 'Art.32'],
  async run(ctx) {
    const s3 = await ctx.getClient<S3Client>();
    const buckets = await ctx.listResources('s3_bucket');
    const results: ResourceResult[] = [];
    for (const b of buckets) {
      const bpa = await getPublicAccessBlock(s3, b.externalId);
      const passed = bpa && bpa.BlockPublicAcls && bpa.IgnorePublicAcls
                   && bpa.BlockPublicPolicy && bpa.RestrictPublicBuckets;
      results.push({ externalId: b.externalId, resourceType: 's3_bucket', passed: !!passed, detail: { bpa } });
    }
    const failing = results.filter(r => !r.passed);
    return {
      status: failing.length ? 'FAIL' : 'PASS',
      summary: `${failing.length} of ${results.length} buckets do not fully block public access`,
      evidence: { raw: results, rendered: { buckets: results }, capturedAt: new Date().toISOString() },
      resourceResults: results,
      passingCount: results.length - failing.length,
      failingCount: failing.length,
    };
  },
};
```

Adding a new check = implement `TestPlugin`, push into the provider's `tests`, add `TestDefinition` seed row + control mappings. Adding a new provider = implement `IntegrationPlugin` and `registry.register(...)`.

---

## 8. Build recommendations / sequencing

1. **Seed framework data first**: load SOC 2 CC requirements (CC1.1–CC9.2) and GDPR articles into `Framework`/`Requirement`; define ~30–50 starter `Control`s with code+description.
2. **Build the plugin registry + 3 integrations** that cover the most controls fastest: **AWS** (cloud config), **an IdP** (Okta or Google Workspace — MFA/deprovisioning), and **GitHub** (SDLC). Add **HRIS + MDM** next for coverage joins.
3. **Implement scheduler/worker** (queue + cron) and the append-only `TestResult` pipeline before building UI, so the dashboard has real data.
4. **UI screens** (see §9).
5. Layer findings/tickets, mute/exceptions, and auditor export (evidence package per requirement).

---

## 9. Suggested UI screens (Next.js App Router)

- `/dashboard` — framework readiness (SOC 2 %, GDPR %), tests-by-status donut, top failing controls, remediation queue.
- `/frameworks/[type]` — requirement tree (CC1→CC9 / GDPR articles) with control status per node.
- `/controls` and `/controls/[code]` — control detail: mapped tests (live status), mapped requirements, manual evidence, owner, history.
- `/tests` — searchable test library filtered by integration/severity/status; `/tests/[key]` shows definition + result history time-series chart (Type II view).
- `/integrations` — catalog grid (connect buttons) and `/integrations/[slug]` connection detail: status, last sync, discovered resources, per-connection test results.
- `/resources` — inventory explorer (filter by type/connection/owner), drill to which tests touch each resource.
- `/findings` — open findings, severity/age sort, ticket links, mute/accept-risk actions.
- `/evidence` — evidence library + auditor export (bundle snapshots per requirement across a date range).
- `/settings/connections` — credential management (rotate, disconnect), schedules, notification routing.

---

## 10. Source references

- AICPA Trust Services Criteria (TSC 2017, rev. POF 2022): https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- GDPR full text (article-by-article): https://gdpr-info.eu/
- CIS AWS Foundations Benchmark: https://www.cisecurity.org/benchmark/amazon_web_services
- AWS Foundational Security Best Practices: https://docs.aws.amazon.com/securityhub/latest/userguide/fsbp-standard.html
- CIS Google Cloud Platform Benchmark: https://www.cisecurity.org/benchmark/google_cloud_computing_platform
- CIS Microsoft Azure Foundations Benchmark: https://www.cisecurity.org/benchmark/azure
- GitHub branch-protection REST API: https://docs.github.com/rest/branches/branch-protection
- Okta API (users/factors/policies): https://developer.okta.com/docs/reference/
- Google Workspace Admin SDK: https://developers.google.com/admin-sdk
- Microsoft Graph (Entra ID / Intune): https://learn.microsoft.com/graph/
- Jamf Pro API: https://developer.jamf.com/
- Vanta / Drata / Secureframe public product & trust documentation (integration catalogs, control libraries).
```
