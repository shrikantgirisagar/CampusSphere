# CampusSphere — Phase 8, Section 3.3.3.33
## Round 3.33: Final DBA Readiness & Production Authorization Package

**Document Classification:** Internal Engineering & Database Administration Handoff
**Target System:** Academic Management Portal — Bharatesh College of Computer Applications, Belagavi
**Scope:** Proposed Read-Only `AcademicStore` Consistency Audit (MongoDB Atlas)
**Authorization Status:** **DOCUMENTATION ONLY — PRODUCTION ACCESS REMAINS LOCKED (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`)**

---

## A. Executive Summary

### 1. Purpose and Strictly Read-Only Scope
This document provides Database Administration (DBA), Security, and Operations reviewers with the technical architecture, security invariants, least-privilege permissions, operational prerequisites, and verification gate required before any future production read-only `AcademicStore` consistency audit can be reviewed or authorized.

By implementation contract in `scripts/audit-academic-store-consistency.js`, `scripts/adapters/atlas-readonly-adapter.js`, and `scripts/audit-academic-store-atlas.js`:
- **Read-Only Guarantee:** `isReadOnly: true`, `writesPerformed: 0`, `migrationAuthorized: false`, `durableReportPersisted: false`, `retryWrites: false`, `autoIndex: false`, and `autoCreate: false`.
- **Isolated Connection Boundary:** The adapter never imports `server.js`, `models/*`, `scripts/migrate-academic-years.js`, or `dotenv`, never reads `.env` or `process.env.MONGODB_URI`, never uses the default Mongoose connection singleton, and owns a single bounded `mongoose.createConnection()` pool (`maxPoolSize: 2`, `minPoolSize: 0`).
- **Write/DDL Method Prohibition:** Collection facades freeze all exposed interfaces and explicitly block `save`, `create`, `insertOne`, `insertMany`, `updateOne`, `updateMany`, `replaceOne`, `deleteOne`, `deleteMany`, `bulkWrite`, `findOneAndUpdate`, `findOneAndReplace`, `findOneAndDelete`, `createIndex`, `createIndexes`, `dropIndex`, `syncIndexes`, `drop`, and arbitrary `aggregate` calls (`FORBIDDEN_WRITE_OPERATION`).

### 2. What Authenticated Local Compatibility Tests Have Established (Round 3.32.2)
Local compatibility verification was executed against an isolated, disposable authenticated local **MongoDB `8.2.6`** single-node replica set (`MongoMemoryReplSet` bound to `127.0.0.1`) using an account (`rs_no_killcursors`) granted **only** database-scoped `listCollections` and collection-scoped `find` across the nine approved collections (no `killCursors`, no writes, no DDL, and no administrative roles):
- **Adapter Test Suite (`scripts/test-atlas-readonly-adapter.js`):** **43 passed, 0 failed** (including both local unit/mock checks and authenticated replica-set integration checks).
- **Scanner Test Suite (`scripts/test-academic-store-consistency.js`):** **34 passed, 0 failed**.
- **Privilege Verification Compatibility:** `db.command({ connectionStatus: 1, showPrivileges: true }, { readPreference: "primary", readConcern: { level: "majority" }, maxTimeMS })` succeeded on MongoDB `8.2.6` and matched `evaluateEffectivePrivileges()`.
- **Non-Zero Cursor Cleanup Without `killCursors`:** Closing open, unexhausted non-zero `find` cursors and `academicstores` aggregation cursors succeeded cleanly without an explicit `killCursors` privilege.
- **Interrupted Operations & Signal Cleanup:** Mid-operation query interruptions (`find` and `aggregate`), deterministic `SIGINT` and `SIGTERM` aborts, cleanup failure reporting, connection teardown (`ownedConnectionClosed: true`), zero leftover idle server cursors (`$currentOp` check), and CLI exit-code handling were verified cleanly.
- **Local Topology-Abort Simulation:** SDAM member/topology abort (`UNAPPROVED_TOPOLOGY_HOST`) during an active non-zero local cursor was verified using an authorized local simulation test double (`_internalCreateConnectionFn` + `LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN`) wrapping a real authenticated local replica-set connection. **Note:** This simulation does *not* constitute a real MongoDB Atlas test.

### 3. What Remains Unverified Against Managed MongoDB Atlas
The following behaviors remain **unverified** against real managed MongoDB Atlas infrastructure:
- Live `mongodb+srv://` DNS SRV (`_mongodb._tcp.<host>`) and DNS TXT lookup across production resolvers and Atlas cluster topologies.
- Real Atlas TLS server certificates, intermediate CA chains, SNI routing, and `checkServerIdentity` behavior against Atlas shard/router hostnames.
- Managed Atlas network paths (IP access lists, VPC peering, or AWS/Azure/GCP PrivateLink private endpoints vs. `createSafeDnsLookup` private-IP blocking).
- Behavior under managed Atlas proxy / `mongos` / Atlas shared or dedicated tier privilege evaluation (`connectionStatus`), `readConcern: { level: "majority" }`, and actual production dataset volume/latency.

---

## B. Exact Collection Allowlist

`scripts/adapters/atlas-readonly-adapter.js` enforces an immutable 9-collection allowlist (`APPROVED_COLLECTION_MAP`), mapping scanner logical keys to exact MongoDB collection names:

| # | Scanner Logical Key | Exact MongoDB Collection Name | Query Interface Enforced by Facade |
| :-: | :--- | :--- | :--- |
| 1 | `academicYears` | `academicyears` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.academicYears`) |
| 2 | `users` | `users` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.users`) |
| 3 | `attendance` | `attendances` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.attendance`) |
| 4 | `marks` | `marks` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.marks`) |
| 5 | `assignments` | `assignments` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.assignments`) |
| 6 | `notes` | `notes` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.notes`) |
| 7 | `notices` | `notices` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.notices`) |
| 8 | `timetables` | `timetables` | Bounded keyset `find` (`_id: 1`, `PRIMARY_PROJECTIONS.timetables`) |
| 9 | `academicStores` | `academicstores` | Fixed minimization `aggregate` pipeline (`$limit: batchSize`, `allowDiskUse: false`, `$objectToArray` / `$size` gate) |

### Collection Naming & Discovery Enforcement
- **Target Database Scoping:** `validateConnectionTarget()` requires an explicit non-system `expectedDb` (matching the URI database path and prohibiting `admin`, `local`, and `config`).
- **Pre-Scan Inventory Check:** `inspectApprovedCollections()` runs `db.listCollections({}, { nameOnly: true, readPreference: "primary", maxTimeMS })` to verify which of the 9 exact real collection names exist in `expectedDb`.
- **Fail-Closed Missing Collection Handling:** Any missing required collection is recorded in `adapterMetadata.missingRealCollections` and surfaces as `MISSING_MODEL` (`SCAN_INCOMPLETE`) in dependent domains rather than silently treating an uncreated collection as empty.
- **Unapproved Collections Rejected:** Requests or privileges targeting any other collection (such as `pushsubscriptions` or custom operational collections) are blocked (`FORBIDDEN_COLLECTION` / `UNAPPROVED_COLLECTION_PRIVILEGE`).

---

## C. Minimum-Privilege Custom Role

### 1. Required Actions (Strictly Scoped)
Based on `evaluateEffectivePrivileges()` in `scripts/adapters/atlas-readonly-adapter.js`:
1. **Database-Scoped Discovery:** `listCollections` on `{ db: "<targetDb>", collection: "" }` (required so `inspectApprovedCollections()` succeeds without collection wildcard `find`).
2. **Collection-Scoped Read:** `find` granted individually on **only** each of the 9 exact collections listed in Section B (`{ db: "<targetDb>", collection: "<collectionName>" }`).
3. **Omission of `killCursors`:** Explicit `killCursors` permission is **not required**. Round 3.32.2 authenticated local MongoDB `8.2.6` tests confirmed that the adapter's single-user, single-connection cursor close and abort cleanup (`find`, `aggregate`, interruptions, `SIGINT`, `SIGTERM`, and local SDAM simulation) complete cleanly without explicit `killCursors`, and `evaluateEffectivePrivileges()` does not require `killCursors`. *(Note: `killAnyCursor` is explicitly forbidden.)*

### 2. Explicitly Prohibited Permissions & Roles
`evaluateEffectivePrivileges()` fails closed (`queriesExecuted === 0`) if `connectionStatus({ showPrivileges: true })` reports any of the following:
- **Forbidden Actions (`FORBIDDEN_PRIVILEGE_ACTIONS`):** `insert`, `update`, `remove`, `createIndex`, `dropIndex`, `createCollection`, `dropCollection`, `collMod`, `renameCollection`, `applyOps`, `killAnyCursor`, `killop`, `bypassDocumentValidation`, `eval`, `anyAction`, `inprog`, `unlock`, or any collection action other than `find` (and optional collection-scoped `killCursors`).
- **Forbidden Built-In Roles (`FORBIDDEN_BUILT_IN_ROLES`):** `readWrite`, `readWriteAnyDatabase`, `readAnyDatabase`, `dbAdmin`, `dbAdminAnyDatabase`, `dbOwner`, `userAdmin`, `userAdminAnyDatabase`, `clusterAdmin`, `clusterMonitor`, `hostManager`, `atlasAdmin`, `root`, `backup`, `restore`.
- **Do Not Use Built-In `read` Role:** MongoDB's built-in `read` role grants database-wide wildcard `collection: ""` privileges (including `find` and metadata/stream actions across all collections in the database). Local testing confirmed `read` is rejected fail-closed with `WILDCARD_COLLECTION_PRIVILEGE_REJECTED`.
- **No Wildcards or Cross-DB Privileges:** `resource.cluster: true`, `resource.anyResource: true`, `resource.db: ""`, privileges on any database other than `<targetDb>`, or non-`listCollections` actions on `{ db: "<targetDb>", collection: "" }` are strictly rejected.

### 3. Proposed Custom Role Template (Requires DBA Validation)
> **Notice:** The JSON structure below is a **proposed template derived from local MongoDB role testing (`createRole`)**. Managed MongoDB Atlas Custom Roles UI/API syntax, action-level support, and `connectionStatus` expansion must be **validated by the Atlas DBA** prior to any future non-production/production trial.

```json
{
  "role": "campussphere_audit_readonly_proposed_template",
  "privileges": [
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "" }, "actions": ["listCollections"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "academicyears" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "users" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "attendances" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "marks" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "assignments" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "notes" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "notices" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "timetables" }, "actions": ["find"] },
    { "resource": { "db": "<DBA_CONFIRMED_TARGET_DB>", "collection": "academicstores" }, "actions": ["find"] }
  ],
  "roles": []
}
```

---

## D. Dedicated Audit Account

1. **Dedicated Temporary Identity:** Create a dedicated, time-bounded database user (e.g., `cs_audit_ro_<ticket>`) assigned **only** the validated minimum-privilege custom role on `<targetDb>`. Pass `--expected-db-user=<username>` so the adapter rejects authentication under any unintended principal (`UNEXPECTED_AUTHENTICATED_USER`).
2. **Strict Separation of Identities:**
   - **Never** use the CampusSphere application runtime database user (`MONGODB_URI`).
   - **Never** use an Atlas Project/Org Owner, `atlasAdmin`, `dbAdmin`, or administrative root account.
   - **Never** reuse existing application passwords or service tokens.
3. **Secure Credential Handling:**
   - Supply the ephemeral connection string exclusively through an approved secret management / vaulted pipeline and pipe via `--uri-stdin` (`node scripts/audit-academic-store-atlas.js ... --uri-stdin`).
   - Passing credentials inside `--uri=...` CLI arguments is rejected before connecting (`CLI_CREDENTIALS_IN_ARGV_FORBIDDEN`) to prevent process-table (`ps`) exposure.
   - **Never** paste credentials, URIs with passwords, or connection secrets into chat messages, tickets, source code, `.env` edits, or audit reports. (`scrubSensitiveMessage()` redacts `mongodb(+srv)://user:pass@` patterns and email addresses in adapter error messages.)
   - Note that URI `authSource` is restricted to `admin` (standard Atlas SCRAM/Database User auth source) or `<targetDb>` (`FORBIDDEN_URI_QUERY_PARAMETER`).
4. **Post-Audit Revocation & Rotation:** Immediately upon audit completion, abort, or window expiration, disable/delete the dedicated temporary audit user, revoke any temporary custom role binding, rotate any staging/vault credential material used, and confirm zero active sessions or cursors remain.

---

## E. Network and TLS Prerequisites

1. **Exact DBA Confirmation of Target Identity:** The DBA must explicitly confirm and document the exact Atlas cluster SRV hostname (matching `*.mongodb.net` or separately reviewed custom hostname) and exact target database name (`expectedDb`). **Do not guess hostnames, cluster IDs, or connection strings.**
2. **DNS / SRV / TXT Resolution Requirements:**
   - `validateConnectionTarget()` in Atlas mode enforces `mongodb+srv://` (or explicit `tls=true`/`ssl=true` if `mongodb://`).
   - `verifySrvAndTxtRecords()` queries `_mongodb._tcp.<expectedHost>` and TXT `<expectedHost>` before connection:
     - All SRV targets must stay within the cluster parent domain (`isHostWithinClusterDomain`).
     - At most one TXT record is permitted (`MULTIPLE_TXT_RECORDS`), and TXT options are restricted exclusively to `authsource`, `replicaset`, and `loadbalanced` (`ALLOWED_SRV_TXT_KEYS`).
3. **Mandatory TLS & Hostname Verification:**
   - The adapter forces `tls: true` and `rejectUnauthorized: true`, attaches `createSafeCheckServerIdentity()`, and verifies post-construction (`DRIVER_SECURITY_HOOK_NOT_FORWARDED`) that `MongoClient.options` retains `tls`, `rejectUnauthorized`, `lookup`, and `checkServerIdentity`.
   - URI parameters and options disabling verification (`tls=false`, `ssl=false`, `tlsInsecure=true`, `tlsAllowInvalidCertificates=true`, `tlsAllowInvalidHostnames=true`, or `directConnection=true` with `mongodb+srv://`) are hard-rejected (`TLS_DOWNGRADE_FORBIDDEN`).
   - URI query parameters are restricted strictly to `authsource`, `replicaset`, `appname`, `tls`, and `ssl` (`ALLOWED_URI_QUERY_PARAMS`), with duplicate query keys rejected (`DUPLICATE_URI_QUERY_PARAMETER`).
4. **Network Allowlisting / Private Connectivity:**
   - Only approved ephemeral operator egress (Atlas IP Access List scoped cleanly to the single authorized runner IP for the maintenance window, or reviewed private connectivity) should be permitted.
   - **Important Private-Endpoint Note:** In default Atlas mode, `createSafeDnsLookup()` (`allowPrivateEndpoints: false`) rejects private/RFC1918, loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), and ULA (`fc00::/7`) IPs (`FORBIDDEN_PRIVATE_IP_RESOLUTION`). If the target Atlas cluster uses AWS/Azure/GCP PrivateLink private endpoints resolving to RFC1918 addresses, dedicated review and architecture sign-off are required before any connection attempt.

---

## F. Backup and Recovery Prerequisites

Before any future authorization to touch a production Atlas database is granted, the DBA must explicitly verify and sign off on:
1. **Current Backup & PITR Coverage:** Confirm that automated Atlas Cloud Backups and continuous Point-in-Time Recovery (PITR) oplog capture are actively healthy and cover the target cluster right up to the audit window.
2. **Verified Recovery Procedures:** Confirm documented restore procedures (cluster/collection restore runbook, RPO/RTO targets, and DBA on-call ownership) are available and understood.
3. **No False Inference from Configuration:** Enabling a backup toggle or schedule in Atlas **must never** be treated as proof that backups are valid or recoverable; the DBA must confirm healthy recent snapshot completion and appropriate recovery assurance before production authorization.

---

## G. Operational Safety

1. **Approved Maintenance / Low-Traffic Window:** Execute any future authorized audit strictly inside a DBA-scheduled low-traffic or maintenance window with explicit DBA monitoring coverage.
2. **Resource & Bounded Query Controls (`audit-academic-store-consistency.js` & `atlas-readonly-adapter.js`):**
   - **Pagination & Bounds (`DEFAULT_SCAN_LIMITS`):**
     - `primaryBatchSize`: default `100`, hard ceiling `500` (`--batch-size=<1..500>`).
     - `maxEmbeddedArrayLength`: default `5000`, ceiling `20000`.
     - `maxStudentMapEntries`: default `2000`, ceiling `5000` (checked **DB-side** via `$size: { $objectToArray: "$students" }` *before* transmitting student entries over the wire).
   - **Query & Connection Timeouts (`DEFAULT_ADAPTER_TIMEOUTS`):**
     - `serverSelectionTimeoutMS: 5000`
     - `connectTimeoutMS: 5000`
     - `socketTimeoutMS: 15000`
     - `queryTimeoutMS: 5000` (per-query `maxTimeMS`, configurable `200..15000`)
     - `shutdownTimeoutMS: 5000`
   - **Consistency & Server Load Posture:** `readPreference: "primary"`, `readConcern: { level: "majority" }`, keyset pagination sorted strictly `{ _id: 1 }`, `academicStores` aggregation sets `allowDiskUse: false` and `$limit: batchSize`, `maxPoolSize: 2`.
   - **Consistency Caveat:** Execution uses sequential per-batch majority reads from the primary (`consistencyLevel: "NON_SNAPSHOT_MAJORITY_PRIMARY"`), not a single multi-collection point-in-time snapshot transaction.
3. **Monitoring:** DBA should monitor Atlas primary CPU, memory/wiredTiger cache pressure, active cursors, lock/operation latency, and slow-query metrics throughout execution.
4. **Immediate Abort Conditions & Signal Cleanup:**
   - Stop immediately (including operator `SIGINT` / `SIGTERM`) upon unexpected replica-set/topology host changes (`UNAPPROVED_TOPOLOGY_HOST`), privilege rejection, TLS/DNS validation failure, missing collection (`MISSING_MODEL`), timeout, `STUDENT_MAP_LIMIT_EXCEEDED`, `EMBEDDED_ARRAY_LIMIT_EXCEEDED`, or partial batch failure (`SCAN_INCOMPLETE`).
   - On abort or error, `abortCursorsAndCloseOwnedConn()` closes tracked cursors and terminates only the adapter's `ownedConn`.
5. **No Repeated Automated Retries:** Do **not** wrap the CLI or adapter in retry loops. Any failed or incomplete audit must stop cleanly and undergo DBA review rather than re-issuing load against production.

---

## H. Audit Output and Privacy

1. **Pseudonymization & Data Minimization:**
   - **Wire-Level Minimization:** `PRIMARY_PROJECTIONS` and `buildAcademicStoreMinimizationPipeline()` project only reconciliation metadata (IDs, `academicYear`, `academicYearId`, subject/division/semester/date identifiers, and structural timetable keys).
   - **Prohibited Sensitive Fields Excluded Before Wire Transfer & Sanitized at Ingestion (`sanitizeStudentMapAtIngestion`):** Full student `name`, `email`, `passwordHash`, raw attendance status metrics (`taken`, `attended`), numeric internal marks (`internal1`, `internal2`, `assignment`, `total`, `grade`), study note `fileData` payloads, and notice `title` / `text` bodies are excluded.
   - **Ephemeral Opaque Identifiers:** Each audit run generates a fresh cryptographic key (`crypto.randomBytes(32)`) in `createOpaqueRefGenerator()` to emit per-run non-reversible HMAC-SHA256 digests (`ref_<domain>_<12-hex-chars>`) in findings instead of raw student usernames or document identifiers.
2. **Aggregate Output vs. Restricted Diagnostics:**
   - Default CLI stdout outputs only aggregate reconciliation statuses, counts, error codes, and `adapterMetadata` (`ACADEMICSTORE READ-ONLY AUDIT SUMMARY [AGGREGATE ONLY]`).
   - `--show-restricted-diagnostics` prints `restrictedDetails` and `restrictedDiagnosticEvidence` to **ephemeral stdout only** and is omitted by default.
3. **Storage, Access Control, Retention, and Deletion:**
   - **No Automatic Persistence:** `durableReportPersisted: false`; neither the adapter nor CLI writes reports to disk or database.
   - If saving output is separately approved for an authorized incident/audit ticket, store only the minimum required aggregate JSON (avoiding `--show-restricted-diagnostics` unless explicitly authorized), restrict access strictly to named project leads and DBAs, retain no longer than the remediation ticket lifecycle, and securely delete temporary files after closure.

---

## I. Production Verification Checklist

| Category | Check Item | Current Status | Notes / Verification Basis |
| :--- | :--- | :--- | :--- |
| **Authorization Lock** | Production Atlas execution guard (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`) active and intact | `VERIFIED LOCALLY` | Confirmed in `atlas-readonly-adapter.js` & `audit-academic-store-atlas.js`; Test 25 & 39 verify Atlas URIs fail closed |
| **Authorization Lock** | Formal Change/Operations approval to lift production lock and run live audit | `EXPLICIT AUTHORIZATION REQUIRED` | Round 3.33 is documentation-only; no production run authorized |
| **Identity** | Dedicated, time-bound, non-admin, non-app audit database user created & `--expected-db-user` matched | `DBA CONFIRMATION REQUIRED` | Locally verified (`evaluateEffectivePrivileges`, Tests 33, 38) |
| **Identity** | Credentials transmitted via secure vault / piped `--uri-stdin`, zero CLI argv secrets | `VERIFIED LOCALLY` | CLI hard-blocks `--uri` with `@`; Test 31 & 47 verify `--uri-stdin` and scrubbing |
| **Privileges** | Custom role with DB `listCollections` + 9 collection-scoped `find` permissions (no `killCursors`, no `read`, no writes/DDL) | `VERIFIED LOCALLY` / `DBA CONFIRMATION REQUIRED` | Validated locally on MongoDB `8.2.6` (Tests 33–47); Atlas Custom Role definition & `connectionStatus` response must be confirmed by DBA |
| **Database Target** | Exact Atlas target database name (`expectedDb`, non-system) and presence of all 9 collections | `DBA CONFIRMATION REQUIRED` | 9 exact names verified in `APPROVED_COLLECTION_MAP`; `MISSING_MODEL` fails closed locally (Test 15) |
| **TLS & Certificates** | Strict TLS (`tls: true`, `rejectUnauthorized: true`) and server identity verification on real Atlas certificates | `NOT VERIFIED AGAINST ATLAS` | `Mongoose` -> `MongoClient` hook forwarding verified locally (Test 26); live Atlas cert chain untested |
| **DNS / SRV / TXT** | Real `_mongodb._tcp.<host>` SRV targets and single TXT record compliance | `NOT VERIFIED AGAINST ATLAS` | Logic verified with mocked resolvers (Tests 4, 26); real Atlas DNS untested |
| **Network** | Atlas IP Allowlist / PrivateLink path vs. `createSafeDnsLookup` private-IP guard | `DBA CONFIRMATION REQUIRED` / `NOT VERIFIED AGAINST ATLAS` | `createSafeDnsLookup` blocks private IPs by default (`allowPrivateEndpoints: false`) |
| **Backup & Recovery** | Active Atlas Cloud Backup / PITR health + verified recovery procedure assurance | `DBA CONFIRMATION REQUIRED` | Must be confirmed prior to any production authorization |
| **Operational Window** | Scheduled low-traffic maintenance window + DBA monitoring & abort escalation | `DBA CONFIRMATION REQUIRED` | Must be scheduled before production audit approval |
| **Resource Limits** | Bounded batching (`1..500`), timeouts (`queryTimeoutMS <= 15000`), `allowDiskUse: false`, no retries | `VERIFIED LOCALLY` | Verified in code (`resolveScannerLimits`, `resolveAdapterTimeouts`) and local tests; production scale timing unverified |
| **Cursor Cleanup** | Owned non-zero `find` & `aggregate` cleanup on error, `SIGINT`, `SIGTERM`, and SDAM abort without `killCursors` | `VERIFIED LOCALLY` | Verified on local MongoDB `8.2.6` replica set (Tests 40–47); SDAM test used authorized local simulation double |
| **Output Handling** | Privacy minimization, opaque HMAC refs, restricted diagnostic access control, zero durable persistence | `VERIFIED LOCALLY` | Wire redaction & PII stripping verified in local MongoDB tests (Tests 20–21, Scanner Tests 15, 29) |
| **Post-Audit Cleanup** | Temporary audit user & network allowlist rule removed immediately after audit/abort | `DBA CONFIRMATION REQUIRED` | Mandatory operational closure step after any future authorized run |

---

## J. Authorization Boundary

> **`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`**
>
> Live MongoDB Atlas execution remains **strictly disabled** in code (`scripts/adapters/atlas-readonly-adapter.js` and `scripts/audit-academic-store-atlas.js`) and **must remain unchanged**.

Specifically:
1. **No Production Authorization Granted:** This Round 3.33 DBA readiness package does **not** authorize connecting to MongoDB Atlas or any production database.
2. **Local Verification Does Not Prove Managed Atlas Compatibility:** Passing local `MongoMemoryReplSet` (`8.2.6`) tests confirms compatibility with the local MongoDB engine and adapter logic, **not** managed Atlas `mongodb+srv://`, TLS certificates, `mongos` / Atlas proxy routing, or PrivateLink networking.
3. **Zero Mutating Scope:** No production audit, data migration, write operation, index creation/modification, or schema change is authorized by this document.
4. **Separate Future Approval Gate:** Any future removal or scoped elevation of `PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30` requires completion of every `DBA CONFIRMATION REQUIRED` item above, an approved change/maintenance ticket, explicit security/DBA sign-off, and a dedicated authorized execution round.

---

## Mandatory Test Evidence Reference (Accepted Round 3.32.2 Baseline)

- **Environment:** Disposable local authenticated single-node replica set (`MongoMemoryReplSet`, MongoDB `8.2.6`, `127.0.0.1`), account `rs_no_killcursors` (`listCollections` on DB + `find` on 9 approved collections; zero `killCursors`, write, DDL, or admin privileges).
- **Adapter Suite (`node scripts/test-atlas-readonly-adapter.js`):** **43 passed, 0 failed** (including Tests 40–47 verifying non-zero `find` and `academicstores` `aggregate` cursor cleanup before exhaustion, interrupted `find` & `aggregate` cleanup, `SIGINT` & `SIGTERM` aborts, local-simulation SDAM topology abort, cleanup error reporting, signal handler restoration, CLI exit codes, and zero leftover idle server cursors/open connections).
- **Scanner Suite (`node scripts/test-academic-store-consistency.js`):** **34 passed, 0 failed**.
- **Simulation Caveat:** SDAM topology abort verification (Test 46) used the authorized local simulation hook (`_internalCreateConnectionFn` + `LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN`) wrapping a real authenticated local `MongoMemoryReplSet` connection and must not be interpreted as a live Atlas cluster test.
