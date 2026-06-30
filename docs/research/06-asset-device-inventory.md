# OpenVanta — Research Report
## Asset Inventory & Endpoint/Device (MDM) Compliance Monitoring

**Author:** Research Agent (Asset & Endpoint topic)
**Audience:** Parent build agent — translate directly into Prisma schema, control library, and UI.
**Scope frameworks:** SOC 2 (Type I & II) Trust Services Criteria (2017, rev. 2022); GDPR.
**Stack target:** Next.js 14 (App Router) + TypeScript + Tailwind + PostgreSQL via Prisma.

---

## 0. Executive Summary

A compliance-automation platform ("Vanta clone") proves to auditors that the organization
**knows what it owns** (asset inventory) and that **employee endpoints are configured securely**
(endpoint/device posture). These two pillars feed the SOC 2 Common Criteria — primarily the
**CC6 (Logical & Physical Access)** family, with supporting evidence into **CC3 (Risk Assessment)**,
**CC7 (System Operations)**, and **CC8 (Change Management)** — and the GDPR **Article 32**
"security of processing" obligation plus **Article 30** records of processing.

This report specifies:
1. The full **asset taxonomy** a compliance tool must inventory.
2. The canonical **endpoint compliance checks** Vanta enforces, with exact **pass/fail logic** per OS.
3. **Device → employee assignment** and **collection architecture** (agent vs MDM-API).
4. A concrete **Prisma/PostgreSQL data model** (entities, enums, columns, relations).
5. **Control roll-up** logic (how device results aggregate into CC6.x control pass/fail).
6. The **asset inventory UI** (screens, columns, filters, states).

---

## 1. What a Compliance Tool Must Inventory

A GRC platform must maintain a **single asset register** spanning every category of resource that
can store, process, or transmit data, or that grants access. Auditors test that the inventory is
**complete, current, owned, and classified**. The categories below are the standard Vanta asset
groupings.

### 1.1 Asset categories (the `AssetType` enum)

| Category | Examples | Primary source of truth | Why it's in scope |
|---|---|---|---|
| **Employee endpoint / workstation** | MacBooks, Windows laptops, Linux dev machines | MDM (Kandji, Jamf, Intune), agent | CC6.1, CC6.6, CC6.7 — access points & data at rest |
| **Mobile device** | iPhone/Android (corporate or BYOD enrolled) | MDM (Intune, Jamf, Kandji) | CC6.7 — mobile data, MFA push targets |
| **Server / compute instance** | EC2, GCE, Azure VM, bare-metal, k8s nodes | Cloud provider API (AWS/GCP/Azure) | CC6.1, CC6.6, CC7.1 — production systems |
| **Container / serverless** | ECS tasks, EKS pods, Lambda, Cloud Run | Cloud API / orchestrator | CC6.1, CC8.1 |
| **Managed datastore** | RDS, Aurora, DynamoDB, Cloud SQL, S3 buckets, GCS | Cloud API | CC6.1, CC6.7 (encryption), confidentiality |
| **Network resource** | VPCs, security groups, load balancers, DNS zones | Cloud API | CC6.6 (boundary protection) |
| **Application / service** | Internal microservices, deployed apps | Code repo / deploy metadata / manual | CC6.1, CC8.1 |
| **SaaS / vendor application** | Google Workspace, Slack, GitHub, Datadog, AWS | SSO/IdP (Okta, Google), vendor APIs | CC6.1, CC6.2, CC6.3, CC9.2 (vendor mgmt) |
| **Code repository** | GitHub/GitLab/Bitbucket repos | VCS API | CC8.1 (change mgmt), CC6.1 |
| **Identity / user account** | IdP users, service accounts, IAM roles | IdP / cloud IAM | CC6.1, CC6.2, CC6.3 |
| **Data store / data asset (logical)** | "Customer PII table", "payments DB" | Manual + datastore scan | GDPR Art. 30, data classification |

> **Design note:** Model **Asset** as the abstract supertype carrying fields common to everything
> (owner, classification, environment, source, lifecycle). Specialize into concrete tables
> (`Device`, `CloudResource`, `SaaSAccount`, `Repository`, `DataStore`) via 1:1 detail records keyed
> by `assetId`. This keeps the inventory query uniform while allowing type-specific columns.

### 1.2 Cross-cutting attributes every asset must carry

- **Owner** (FK to Employee) — auditors require an accountable human per asset.
- **Data classification** — `PUBLIC | INTERNAL | CONFIDENTIAL | RESTRICTED` (and PII flag for GDPR).
- **Environment** — `PRODUCTION | STAGING | DEVELOPMENT | CORPORATE`.
- **In-scope flag** — whether the asset is in the audit boundary (auditors test scoping decisions).
- **Source / discovery method** — `MDM | CLOUD_API | IDP | VCS | AGENT | MANUAL`.
- **Lifecycle state** — `ACTIVE | INACTIVE | DECOMMISSIONED`.
- **First seen / last seen** timestamps — staleness detection (a device not seen in N days is flagged).
- **External ID** — the provider's native id (MDM device id, EC2 instance id, GitHub repo id) for idempotent sync.

---

## 2. Employee Device (Endpoint) Compliance Checks

This is the heart of the topic. Vanta runs a fixed battery of **endpoint posture checks** against
every enrolled, in-scope employee workstation/laptop and (a subset) against mobile devices. Each
check produces a **pass / fail / not-applicable / unknown** result, is timestamped, and rolls up to
controls. Below is each standard check, the OS-specific signal, and explicit pass/fail logic.

### 2.1 The canonical check set (`DeviceCheckType` enum)

1. `DISK_ENCRYPTION`
2. `SCREEN_LOCK` (auto-lock / inactivity timeout)
3. `PASSWORD_SET` (login password / passcode required)
4. `ANTIVIRUS_EDR` (antivirus / endpoint detection & response present and running)
5. `OS_UP_TO_DATE` (OS version within allowed patch window)
6. `FIREWALL_ENABLED`
7. `AUTO_UPDATES` (automatic OS/app updates enabled)
8. `MDM_ENROLLED` (device is managed / enrolled)
9. *(supporting)* `AGENT_INSTALLED` / `AGENT_HEARTBEAT` (the monitoring agent is present & reporting)
10. *(optional, increasingly standard)* `SCREEN_LOCK_PASSWORD` (password required to wake from lock/screensaver)
11. *(optional)* `LOCATION_SERVICES` / `FIND_MY` (remote-wipe capability), `BIOMETRICS`, `USB_BLOCKING`

### 2.2 Per-check detail and pass/fail logic

#### (1) Full-Disk Encryption — `DISK_ENCRYPTION`
- **Control intent:** Data-at-rest protection (CC6.1, CC6.7; GDPR Art. 32(1)(a) encryption).
- **macOS signal:** FileVault status — `fdesetup status` → "FileVault is On." MDM reports `FileVaultEnabled=true`. Also verify the recovery key is escrowed by MDM.
- **Windows signal:** BitLocker — `Get-BitLockerVolume` → `ProtectionStatus = On` for the OS volume (C:). Intune reports `isEncrypted` / encryption state. TPM-backed preferred.
- **Linux signal:** LUKS / dm-crypt on root volume (`lsblk`, `cryptsetup status`).
- **PASS:** OS/system volume encryption is **On/Enabled** (and, where applicable, recovery key escrowed).
- **FAIL:** Encryption Off, suspended, or "encrypting" stuck/decrypted.
- **N/A:** Asset type does not support (rare for workstations).

#### (2) Screen Lock / Auto-Lock Timeout — `SCREEN_LOCK`
- **Control intent:** Unattended-session protection (CC6.1).
- **macOS signal:** Combination of `askForPassword=1` and screensaver/idle delay (`com.apple.screensaver idleTime`). Effective lock delay = idle time + grace.
- **Windows signal:** Screen saver timeout with "On resume, display logon" (`ScreenSaveActive=1`, `ScreenSaverIsSecure=1`, `ScreenSaveTimeOut`), or Intune inactivity lock policy.
- **PASS:** Auto-lock engages and a credential is required, with timeout **≤ policy threshold** (Vanta default **15 minutes / 900 s**; configurable per org, commonly 5–15 min).
- **FAIL:** No auto-lock, lock without password, or timeout **> threshold**.
- **Note:** Make the threshold a tenant-configurable policy value (`org_policy.screen_lock_max_seconds`).

#### (3) Password / Passcode Set — `PASSWORD_SET`
- **Control intent:** Authentication to the device (CC6.1).
- **Signal:** Account has a non-empty login password (macOS), Windows account password required / not blank, mobile passcode set.
- **PASS:** A login password/passcode is set on the account(s) in use.
- **FAIL:** Auto-login enabled with no password, or blank password.

#### (4) Antivirus / EDR Present & Running — `ANTIVIRUS_EDR`
- **Control intent:** Malware protection / threat detection (CC6.8, CC7.1).
- **macOS signal:** Built-in XProtect + a recognized AV/EDR process running (CrowdStrike `falcond`, SentinelOne, Defender for Mac), or MDM-reported AV state.
- **Windows signal:** `Get-MpComputerStatus` (Defender: `AntivirusEnabled=true`, `RealTimeProtectionEnabled=true`, signatures current) **or** an approved third-party EDR (CrowdStrike, SentinelOne) registered in Security Center.
- **PASS:** An approved AV/EDR is **installed AND running** with real-time protection on (and definitions not stale, e.g. ≤ 7 days).
- **FAIL:** No AV, AV disabled, real-time protection off, or definitions stale beyond threshold.
- **Config:** Maintain an org allowlist of approved AV/EDR product names.

#### (5) OS Up To Date — `OS_UP_TO_DATE`
- **Control intent:** Patch/vulnerability management (CC7.1, CC7.2; GDPR Art. 32).
- **Signal:** Reported OS version vs. a maintained "minimum acceptable version" table per platform.
- **PASS:** Installed OS version **≥ minimum required** for its major track, OR latest patch installed within an allowed **patch grace window** (Vanta commonly allows the **current and one prior** major OS, and patch level within ~N days of release).
- **FAIL:** OS older than minimum, or end-of-life OS (e.g. macOS 3+ majors back, Windows out of support), or critical patch overdue.
- **Implementation:** Requires a `os_version_baseline` reference table updated as Apple/Microsoft ship releases; compute via semver comparison.

#### (6) Firewall Enabled — `FIREWALL_ENABLED`
- **Control intent:** Host boundary protection (CC6.6).
- **macOS signal:** Application Layer Firewall `socketfilterfw --getglobalstate` = on (`/usr/libexec/ApplicationFirewall`).
- **Windows signal:** `Get-NetFirewallProfile` → all profiles (Domain/Private/Public) `Enabled=True`.
- **PASS:** Host firewall enabled (all active profiles on Windows).
- **FAIL:** Firewall off (or any active profile off on Windows).

#### (7) Automatic Updates — `AUTO_UPDATES`
- **Control intent:** Timely patching (CC7.1).
- **macOS signal:** `com.apple.SoftwareUpdate AutomaticCheckEnabled=1`, `AutomaticDownload=1`, `AutomaticallyInstallMacOSUpdates=1` (and `CriticalUpdateInstall`).
- **Windows signal:** Windows Update auto-install enabled (`AUOptions`), not paused.
- **PASS:** Automatic check + download + install of OS (security) updates enabled.
- **FAIL:** Auto-updates disabled or updates paused.

#### (8) MDM Enrollment — `MDM_ENROLLED`
- **Control intent:** Device is centrally managed/enforceable; enables remote wipe (CC6.1, CC6.7).
- **Signal:** Device appears in MDM as enrolled/managed (`profiles status -type enrollment` on macOS; Intune compliance state; Jamf/Kandji enrollment record).
- **PASS:** Device enrolled and managed by the org MDM (supervised preferred for corporate).
- **FAIL:** Not enrolled, or enrollment removed (un-managed device with corporate access).

#### (9) Agent Installed & Reporting — `AGENT_HEARTBEAT` (collection health, not a posture control per se)
- **PASS:** Agent (or MDM sync) reported within the freshness window (e.g. last 24–72 h).
- **FAIL/STALE:** No check-in beyond window → device marked **stale**; its posture checks become `UNKNOWN` rather than silently passing. (Auditors care that "no data" is not treated as "compliant.")

### 2.3 Result statuses (`CheckStatus` enum)

`PASS | FAIL | NOT_APPLICABLE | UNKNOWN | ERROR`

- `UNKNOWN` — device stale / signal not collected. **Must not count as pass.**
- `NOT_APPLICABLE` — check doesn't apply to the OS/device class.
- `ERROR` — collection attempted but provider returned an error.

### 2.4 Mobile vs. workstation applicability matrix

| Check | macOS / Win / Linux laptop | iOS / Android (managed) |
|---|---|---|
| Disk encryption | ✅ | ✅ (default-on; verify) |
| Screen lock timeout | ✅ | ✅ |
| Passcode set | ✅ | ✅ |
| Antivirus/EDR | ✅ | ⚠️ usually N/A |
| OS up to date | ✅ | ✅ |
| Firewall | ✅ | ⚠️ N/A |
| Auto-updates | ✅ | ✅ |
| MDM enrolled | ✅ | ✅ |

---

## 3. Device → Employee Assignment

Auditors require every in-scope device to be **assigned to an accountable employee** (and that
offboarded employees have **no active devices with access**).

- **Assignment model:** `Device.ownerEmployeeId` FK → `Employee`. Optionally support multiple
  assignees / shared devices via a join table `DeviceAssignment(deviceId, employeeId, role, assignedAt, unassignedAt)`.
- **Assignment sources (in priority order):**
  1. **MDM user mapping** — MDM associates a device with the enrolling user (Apple Business Manager / Intune primary user). Highest fidelity.
  2. **IdP/email correlation** — match device's logged-in user email to the IdP directory.
  3. **Manual assignment** — admin assigns in UI when automated mapping is absent.
- **Unassigned devices** are a finding: surface an "Unassigned devices" queue.
- **Offboarding linkage:** when an `Employee.status = OFFBOARDED`, their devices must be
  `DECOMMISSIONED`/wiped and **excluded** from compliance scope; an offboarded employee with an
  active assigned device is a control failure (ties to access-removal control CC6.2/CC6.3).
- **Scope rules:** Only count devices for **active employees**, **in-scope**, and **not exempted**.
  Support per-device **exceptions/exemptions** with reason + expiry (auditors review the exception list).

---

## 4. Collection Architecture: Agent vs. MDM-API

Two complementary collection strategies. A mature platform supports **both** and reconciles them.

### 4.1 Lightweight Agent (Vanta Agent model)
- A small daemon installed on the workstation (osquery-based or custom) that periodically (e.g. hourly)
  reads local posture (FileVault/BitLocker state, firewall, screensaver settings, AV process, OS build,
  update settings) and POSTs signed results to the platform.
- **Pros:** Direct, high-fidelity local signals even without MDM; works for BYOD/unmanaged where MDM
  isn't deployed; can read things MDM doesn't expose.
- **Cons:** Must be deployed & kept running (its own `AGENT_HEARTBEAT` check); endpoint footprint;
  needs code-signing/notarization and secure enrollment (per-device token).
- **Identity:** Agent enrolls with a one-time org token → receives a device-scoped credential; binds
  to a hardware identifier (serial number / hardware UUID) for idempotency.

### 4.2 MDM API Integration
- The platform calls the MDM provider's API to pull the device list and reported compliance attributes.
- **Providers & APIs:**
  - **Jamf Pro** (macOS) — Classic/Pro APIs (`/api/v1/computers-inventory`).
  - **Kandji** (macOS) — Devices + Device Details API.
  - **Microsoft Intune** (Win/macOS/mobile) — Microsoft Graph `deviceManagement/managedDevices`, `complianceState`.
  - **Google Workspace** endpoint management, **Hexnode**, **Mosyle**, **JumpCloud**.
- **Pros:** No endpoint agent to deploy; authoritative enrollment + assignment data; covers mobile.
- **Cons:** Limited to attributes the MDM surfaces; depends on MDM policy being configured; data can lag.
- **Auth:** OAuth2 client-credentials or API token per integration; store encrypted (see Integration entity).

### 4.3 Reconciliation
- Key devices by **hardware serial / hardware UUID** to dedupe across agent + MDM + IdP.
- Precedence policy per check (e.g. trust agent for FileVault if both present; trust MDM for enrollment).
- Record `source` on each `DeviceComplianceResult` so the auditor evidence shows provenance.
- A device may have `collectionMethods = [AGENT, MDM]`; missing both → cannot be assessed.

### 4.4 Sync & freshness
- Scheduled sync jobs per integration (cron/queue worker). Persist `lastSyncAt`, `syncStatus`.
- Define a **freshness SLA** (e.g. data older than 24h → `UNKNOWN`). Store `collectedAt` on every result.

---

## 5. Proposed Data Model (Prisma / PostgreSQL)

Below is an implementation-ready schema sketch. Multi-tenant: every table carries `orgId`
(or `tenantId`) and is row-scoped. Use `cuid()`/UUID PKs, `createdAt`/`updatedAt` on all.

### 5.1 Enums

```prisma
enum AssetType {
  WORKSTATION        // employee laptop/desktop
  MOBILE_DEVICE
  SERVER             // VM / compute instance
  CONTAINER
  DATASTORE          // RDS, S3, etc.
  NETWORK_RESOURCE
  APPLICATION        // internal app/service
  SAAS_APPLICATION   // vendor SaaS
  CODE_REPOSITORY
  IDENTITY_ACCOUNT
  DATA_ASSET         // logical data store (PII table)
}

enum AssetEnvironment { PRODUCTION  STAGING  DEVELOPMENT  CORPORATE }

enum DataClassification { PUBLIC  INTERNAL  CONFIDENTIAL  RESTRICTED }

enum AssetLifecycle { ACTIVE  INACTIVE  DECOMMISSIONED }

enum DiscoverySource { MDM  CLOUD_API  IDP  VCS  AGENT  MANUAL }

enum DevicePlatform { MACOS  WINDOWS  LINUX  IOS  ANDROID  CHROMEOS  UNKNOWN }

enum DeviceCheckType {
  DISK_ENCRYPTION
  SCREEN_LOCK
  PASSWORD_SET
  ANTIVIRUS_EDR
  OS_UP_TO_DATE
  FIREWALL_ENABLED
  AUTO_UPDATES
  MDM_ENROLLED
  AGENT_HEARTBEAT
}

enum CheckStatus { PASS  FAIL  NOT_APPLICABLE  UNKNOWN  ERROR }

enum CollectionMethod { AGENT  MDM  CLOUD_API  MANUAL }

enum EmployeeStatus { ACTIVE  ONBOARDING  OFFBOARDED  CONTRACTOR }

enum ControlStatus { PASSING  FAILING  AT_RISK  NOT_MONITORED  DISABLED }

enum IntegrationType {
  MDM_JAMF  MDM_KANDJI  MDM_INTUNE  MDM_JUMPCLOUD
  IDP_OKTA  IDP_GOOGLE  IDP_AZUREAD
  CLOUD_AWS  CLOUD_GCP  CLOUD_AZURE
  VCS_GITHUB  VCS_GITLAB
  AGENT
}
```

### 5.2 Core entities

```prisma
model Asset {
  id              String            @id @default(cuid())
  orgId           String
  type            AssetType
  name            String
  externalId      String?           // provider-native id
  source          DiscoverySource
  environment     AssetEnvironment  @default(CORPORATE)
  classification  DataClassification @default(INTERNAL)
  containsPII     Boolean           @default(false)   // GDPR flag
  inScope         Boolean           @default(true)
  lifecycle       AssetLifecycle    @default(ACTIVE)
  ownerEmployeeId String?
  owner           Employee?         @relation(fields: [ownerEmployeeId], references: [id])
  firstSeenAt     DateTime          @default(now())
  lastSeenAt      DateTime          @default(now())
  device          Device?           // 1:1 specialization
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@unique([orgId, source, externalId])
  @@index([orgId, type, lifecycle])
}

model Device {
  id                 String            @id @default(cuid())
  orgId              String
  assetId            String            @unique
  asset              Asset             @relation(fields: [assetId], references: [id])
  platform           DevicePlatform
  osVersion          String?
  serialNumber       String?
  hardwareUuid       String?
  model              String?
  hostname           String?
  ownerEmployeeId    String?
  owner              Employee?         @relation(fields: [ownerEmployeeId], references: [id])
  mdmIntegrationId   String?           // which integration manages it
  collectionMethods  CollectionMethod[]
  isManaged          Boolean           @default(false)  // MDM enrolled
  lastCheckInAt      DateTime?
  isStale            Boolean           @default(false)
  compliant          Boolean           @default(false)  // rolled-up device verdict
  results            DeviceComplianceResult[]

  @@unique([orgId, serialNumber])
  @@index([orgId, platform, compliant])
}

model DeviceComplianceResult {
  id          String          @id @default(cuid())
  orgId       String
  deviceId    String
  device      Device          @relation(fields: [deviceId], references: [id])
  checkType   DeviceCheckType
  status      CheckStatus
  source      CollectionMethod
  observed    Json?           // raw signal: { fileVault: "On", timeoutSec: 600, ... }
  reason      String?         // human-readable explanation of fail
  collectedAt DateTime        // when the signal was gathered
  createdAt   DateTime        @default(now())

  @@unique([deviceId, checkType])   // latest result per check; keep history in *_History
  @@index([orgId, checkType, status])
}

// optional append-only history for trend/Type II evidence over the audit period
model DeviceComplianceResultHistory {
  id          String          @id @default(cuid())
  orgId       String
  deviceId    String
  checkType   DeviceCheckType
  status      CheckStatus
  collectedAt DateTime
  @@index([orgId, deviceId, checkType, collectedAt])
}
```

### 5.3 People, policy, controls

```prisma
model Employee {
  id         String         @id @default(cuid())
  orgId      String
  fullName   String
  email      String
  status     EmployeeStatus @default(ACTIVE)
  idpUserId  String?
  startDate  DateTime?
  endDate    DateTime?
  devices    Device[]
  assets     Asset[]
  @@unique([orgId, email])
}

model OrgDevicePolicy {            // tenant-configurable thresholds
  id                   String  @id @default(cuid())
  orgId                String  @unique
  screenLockMaxSeconds Int     @default(900)     // 15 min
  freshnessHours       Int     @default(72)
  approvedAvProducts   String[]
  osBaseline           Json    // { MACOS: "14.0", WINDOWS: "10.0.19045", ... }
}

model Control {
  id            String        @id @default(cuid())
  orgId         String
  code          String        // e.g. "CC6.1"
  name          String
  framework     String        // "SOC2" | "GDPR"
  status        ControlStatus @default(NOT_MONITORED)
  tests         ControlTest[]
  @@unique([orgId, framework, code])
}

model ControlTest {            // a monitored "test"/automated check feeding a control
  id          String        @id @default(cuid())
  orgId       String
  controlId   String
  control     Control       @relation(fields: [controlId], references: [id])
  key         String        // e.g. "all_workstations_encrypted"
  status      ControlStatus @default(NOT_MONITORED)
  lastRunAt   DateTime?
  // computed from DeviceComplianceResult aggregation
}

model Integration {
  id            String          @id @default(cuid())
  orgId         String
  type          IntegrationType
  displayName   String
  status        String          // CONNECTED | ERROR | DISCONNECTED
  credentials   Json            // ENCRYPTED at rest (KMS / app-level)
  lastSyncAt    DateTime?
  syncStatus    String?
  @@index([orgId, type])
}

model Exception {              // documented risk acceptance / exemption
  id          String   @id @default(cuid())
  orgId       String
  deviceId    String?
  checkType   DeviceCheckType?
  reason      String
  approvedBy  String
  expiresAt   DateTime?
  createdAt   DateTime @default(now())
}
```

---

## 6. Roll-up: Device Results → Controls

The platform must turn thousands of per-device check results into a **per-control pass/fail** that
maps to the SOC 2 criteria. Two aggregation layers:

### 6.1 Device-level verdict
`Device.compliant = TRUE` iff **every applicable, in-scope check** for that device is `PASS`
(checks in `UNKNOWN`/`FAIL`/`ERROR` make the device non-compliant; `NOT_APPLICABLE` ignored;
active `Exception` can suppress a specific check from failing the device).

### 6.2 Control-test verdict (fleet aggregation)
A **ControlTest** like `all_production_workstations_encrypted` passes iff
`count(devices in scope where DISK_ENCRYPTION = FAIL or UNKNOWN) == 0`.
General rule: **a fleet check passes only if 100% of in-scope devices pass** (Vanta's model —
one failing laptop fails the test, surfacing the specific device(s)).

### 6.3 Check → Control mapping (SOC 2)

| Device check | Primary control(s) | Rationale |
|---|---|---|
| `DISK_ENCRYPTION` | **CC6.1**, **CC6.7** | Data-at-rest protection / encryption of confidential info |
| `SCREEN_LOCK` | **CC6.1** | Logical access — unattended sessions |
| `PASSWORD_SET` | **CC6.1** | Authentication to endpoint |
| `ANTIVIRUS_EDR` | **CC6.8**, **CC7.1** | Prevent/detect malicious software; monitoring |
| `OS_UP_TO_DATE` | **CC7.1**, **CC7.2** | Vulnerability & patch management |
| `FIREWALL_ENABLED` | **CC6.6** | Boundary protection of the endpoint |
| `AUTO_UPDATES` | **CC7.1** | Timely remediation of vulnerabilities |
| `MDM_ENROLLED` | **CC6.1**, **CC6.7** | Centralized enforcement + remote wipe capability |
| Asset inventory completeness | **CC3.2**, **CC6.1** | Risk assessment requires asset identification |
| Device→owner assignment | **CC6.1**, **CC6.2/6.3** | Accountability; access removal on offboarding |

### 6.4 SOC 2 Common Criteria — full reference (so build agent can seed the control library)

The 2017 TSC (rev. 2022) Common Criteria, organized by family. Device/asset evidence lands mostly in CC6:

- **CC1 — Control Environment:** CC1.1, CC1.2, CC1.3, CC1.4, CC1.5
- **CC2 — Communication & Information:** CC2.1, CC2.2, CC2.3
- **CC3 — Risk Assessment:** CC3.1, CC3.2, CC3.3, CC3.4  *(CC3.2 = identify/assess risks incl. asset inventory)*
- **CC4 — Monitoring Activities:** CC4.1, CC4.2
- **CC5 — Control Activities:** CC5.1, CC5.2, CC5.3
- **CC6 — Logical & Physical Access Controls:** CC6.1, CC6.2, CC6.3, CC6.4, CC6.5, CC6.6, CC6.7, CC6.8
  - CC6.1 logical access security (encryption, auth) · CC6.2 user registration/provisioning · CC6.3 access modification/removal · CC6.4 physical access · CC6.5 disposal of assets/data · CC6.6 boundary protection · CC6.7 data transmission/movement & device protection (encryption, remote wipe) · CC6.8 prevent/detect malicious software
- **CC7 — System Operations:** CC7.1 (config/vuln mgmt), CC7.2 (monitoring), CC7.3 (incident evaluation), CC7.4 (incident response), CC7.5 (recovery)
- **CC8 — Change Management:** CC8.1
- **CC9 — Risk Mitigation:** CC9.1, CC9.2 (vendor/SaaS management)

(Plus optional categories: **Availability A1.1–A1.3**, **Confidentiality C1.1–C1.2**,
**Processing Integrity PI1.1–PI1.5**, **Privacy P1–P8** — not core to device posture but part of the library.)

### 6.5 GDPR mapping

- **Art. 32 (Security of processing):** device encryption, access control, patching, AV/EDR are the
  "appropriate technical and organisational measures." Map all 8 endpoint checks here.
- **Art. 30 (Records of processing):** the **asset/data inventory** (DataStore + DataClassification +
  containsPII) is the evidence backbone.
- **Art. 5(1)(f) (integrity & confidentiality):** overarching principle device security supports.
- **Art. 25 (Data protection by design/default):** secure-by-default device configuration.

---

## 7. Asset Inventory UI

### 7.1 Screens

1. **Inventory list (`/inventory`)** — master table across all asset types.
   - **Columns:** Name/identifier · Type (badge) · Owner (avatar+name) · Environment · Classification · Source · Compliance status (✓/✗/—) · Last seen.
   - **Filters (left rail or top bar):** asset type, environment, classification, owner, source, compliance status, in-scope, stale.
   - **Search:** by name/serial/hostname/external id.
   - **Bulk actions:** assign owner, mark in/out of scope, add exception, export CSV.
   - **Tabs / segmented views:** All · Devices · Cloud · SaaS · Repos · Data stores.

2. **Devices view (`/inventory/devices`)** — endpoint-focused.
   - Columns: Device · Platform icon · OS version · Owner · Managed (MDM) · **per-check status chips** (8 checks as small ✓/✗ pills) · Overall compliant · Last check-in.
   - Visual emphasis on **failing devices** (red row accent), **stale** (gray/clock icon).

3. **Device detail drawer/page (`/inventory/devices/[id]`)**
   - Header: hostname, model, serial, platform, owner, MDM, last check-in, overall verdict.
   - **Checks panel:** each of the 8 checks with status, the observed value (e.g. "FileVault: On", "Auto-lock: 30 min — exceeds 15 min policy"), source (Agent/MDM), and `collectedAt`.
   - **History/trend** of the device's compliance over the audit period (Type II evidence).
   - **Actions:** add exception, reassign owner, force re-sync.

4. **Asset detail (generic, `/inventory/[id]`)** — owner, classification, environment, linked controls, source, raw provider metadata (JSON viewer).

5. **Unassigned / Needs attention queue** — devices with no owner, stale devices, devices failing checks; the daily triage surface.

6. **Integrations (`/integrations`)** — connect/manage MDM, IdP, cloud, VCS; show `lastSyncAt`, sync status, device counts pulled.

### 7.2 Dashboard widgets (compliance home)
- **Fleet compliance gauge:** "% of devices fully compliant" (e.g. 42/45 = 93%).
- **Failing checks breakdown:** bar chart by check type (e.g. 3 devices fail OS_UP_TO_DATE).
- **Per-control status tiles:** CC6.1, CC6.6, CC6.7, CC6.8, CC7.1 with passing/failing.
- **Stale devices** count, **unassigned** count.

### 7.3 States & UX rules
- Empty state: "Connect an MDM or install the agent to start monitoring devices."
- Loading/skeletons during sync; show "Last synced X min ago" per integration.
- **Never** render `UNKNOWN`/stale as green — use neutral/warning, with tooltip "No recent data."
- Each failing check links to **remediation guidance** ("How to enable FileVault") — Vanta-style help.
- Color semantics: green=pass, red=fail, amber=at-risk/exception, gray=unknown/NA.

---

## 8. Implementation Notes & Edge Cases (for the build agent)

- **Idempotent sync:** upsert on `(orgId, source, externalId)` for assets and `(orgId, serialNumber)` /
  `hardwareUuid` for devices to avoid duplicates across re-syncs.
- **Latest-vs-history:** keep one current `DeviceComplianceResult` per `(deviceId, checkType)` for fast
  queries; append to `DeviceComplianceResultHistory` each sync for SOC 2 **Type II** (evidence over a period).
- **Exceptions** must be time-boxed (`expiresAt`) and shown in the auditor evidence list; an expired
  exception re-fails the check.
- **Scope discipline:** auditors test that out-of-scope decisions are justified — store a reason when
  `inScope=false`.
- **BYOD/contractors:** decide policy (often agent-only, subset of checks). Mark `Employee.status=CONTRACTOR`.
- **Encryption of integration credentials:** never store MDM/cloud tokens in plaintext — use KMS or
  app-layer encryption; the `Integration.credentials` JSON should hold ciphertext refs only.
- **Multi-tenant isolation:** every query filtered by `orgId`; consider Postgres RLS as defense-in-depth.
- **Time zones / freshness:** compute staleness in UTC against `OrgDevicePolicy.freshnessHours`.

---

## 9. Sources / References

- AICPA — **2017 Trust Services Criteria (with revised points of focus, 2022)**: https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022
- Vanta — **Monitoring & device/computer compliance** docs: https://help.vanta.com/ (Vanta Agent, computer monitoring, endpoint checks)
- Vanta — endpoint/computer compliance checks overview: https://www.vanta.com/products/automated-compliance
- Apple — **FileVault** / MDM: `fdesetup`, `man fdesetup`; https://support.apple.com/guide/deployment/
- Microsoft — **BitLocker** (`Get-BitLockerVolume`): https://learn.microsoft.com/windows/security/operating-system-security/data-protection/bitlocker/
- Microsoft — **Defender status** (`Get-MpComputerStatus`): https://learn.microsoft.com/powershell/module/defender/
- Microsoft — **Intune managed devices / Graph API**: https://learn.microsoft.com/graph/api/resources/intune-devices-manageddevice
- Jamf Pro API: https://developer.jamf.com/jamf-pro/reference/
- Kandji API: https://api-docs.kandji.io/
- osquery (agent collection): https://osquery.io/
- GDPR — **Art. 32 Security of processing**: https://gdpr-info.eu/art-32-gdpr/ ; **Art. 30**: https://gdpr-info.eu/art-30-gdpr/ ; **Art. 25**: https://gdpr-info.eu/art-25-gdpr/

*Note: Vanta's exact default thresholds (e.g. 15-min auto-lock) and the precise wording of its
checks are based on Vanta's published product behavior and standard endpoint-hardening practice;
make all thresholds tenant-configurable via `OrgDevicePolicy` rather than hard-coding.*
