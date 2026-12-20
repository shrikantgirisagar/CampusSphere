# CampusSphere — Phase 8
## Round 3.38: Consolidated DBA Review Checklist

**Document Classification:** Offline DBA Pre-Authorization Review Checklist (Documentation-Only)
**Target System:** Academic Management Portal — Bharatesh College of Computer Applications, Belagavi
**Target Production Lock:** **ACTIVE (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`)**

> **Status Key Used Throughout This Document:**
> - **`VERIFIED`** — Supported by recorded evidence in Phase 8 repository/restore artifacts.
> - **`PARTIALLY VERIFIED`** — Some evidence exists locally or offline, but important production/Atlas checks remain.
> - **`UNVERIFIED`** — No sufficient evidence is recorded for the managed production environment.
> - **`BLOCKED`** — Must not proceed under the current production lock (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`).

---

## A. Executive Status

| Readiness Area | Status | Summary of Recorded Posture |
| :--- | :--- | :--- |
| **Read-Only Audit Tooling & Local Engine Verification** | **`PARTIALLY VERIFIED`** | Adapter, CLI wrapper, pure consistency reconciler, local authenticated MongoDB `8.2.6` replica-set tests (`43` adapter tests, `34` scanner tests), and local backup restore evidence (`621` documents, `49` inspected indexes) are documented. Managed Atlas runtime behavior remains unverified. |
| **Managed MongoDB Atlas Custom Role & Connectivity** | **`UNVERIFIED`** | Target Atlas custom-role support (especially M0 shared-tier role capability), real SRV/DNS/TLS certificates, network allowlisting/private-endpoint posture, and live `connectionStatus` response have not been verified against Atlas. |
| **Atlas Production Recovery & Backup Assurance** | **`PARTIALLY VERIFIED`** | Local logical restore (`mongorestore` of `C:\CampusSphere_Backups\CampusSphere_20261127_110801`) succeeded locally (`621` documents). Atlas-managed backups/PITR (reported unavailable on Atlas M0), BSON checksums, and a DBA recovery drill remain unverified. |
| **Live Production Audit / Migration / Index Changes** | **`BLOCKED`** | Live Atlas execution is hard-blocked in code (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30` and CLI `local_test` enforcement). No audit, migration, index edit, or repair is authorized. |

### Readiness Summary
- **Completed Offline Phase 8 Readiness Work:** Read-only reconciliation engine and isolated adapter design, local authenticated replica-set compatibility tests without `killCursors`, DBA readiness handoff package (`round-3.33`), and local backup restore documentation (`round-3.37`).
- **Tested Only Locally:** Adapter privilege evaluation, `readConcern: { level: "majority" }` on `connectionStatus`, non-zero cursor close/abort (`find`, `aggregate`, `SIGINT`, `SIGTERM`, and simulated SDAM abort), privacy minimization, and `mongorestore` of `621` BSON documents into local MongoDB `8.2.6` (`127.0.0.1:27019`).
- **Still Requires an Authorized MongoDB DBA:** Target cluster/database verification, managed Atlas custom-role validation, network/DNS/TLS review, backup/PITR assurance, assessment of the legacy `timetables` unique index and `0`-document collections (`academicyears`, `syllabuses`), dedicated temporary audit-account lifecycle management, and formal production gating.
- **Why Local Test Success Does Not Establish Production Readiness:** Disposable local MongoDB `8.2.6` (`MongoMemoryReplSet` and single-node `mongod` on `127.0.0.1`) uses synthetic fixtures, local simulation doubles for SRV/TLS/SDAM checks, and a small static dump (`0.41 MB`). It cannot validate live Atlas cluster routing, Atlas M0 custom-role limits, production certificate chains, PrivateLink/IP allowlists, or live operational workload impact.

---

## B. Evidence Inventory & Cross-Document Reconciliation

### Source Documents Consolidated
1. **[round-3.33-dba-readiness-package.md](file:///C:/Users/Asus/Documents/CampusSphere/docs/phase8/round-3.33-dba-readiness-package.md)** (`VERIFIED` present) — Defines the strictly read-only adapter architecture, 9-collection allowlist, minimum-privilege custom role template (no `killCursors`), dedicated temporary identity controls, network/TLS/DNS/backup prerequisites, operational safety limits, privacy redaction, and `PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30` boundary.
2. **[round-3.37-local-backup-restore-evidence.md](file:///C:/Users/Asus/Documents/CampusSphere/docs/phase8/round-3.37-local-backup-restore-evidence.md)** (`VERIFIED` present) — Preserves owner-supplied Round 3.36 PowerShell and Node.js verification evidence for the isolated local restore test of the `27-Nov-2026` logical `mongodump` backup.

### Recorded Evidence Baseline
- **Round 3.33 (`VERIFIED`):** Produced the pre-authorization DBA readiness package summarizing local `43` adapter tests and `34` consistency scanner tests.
- **Round 3.36 / Round 3.37 (`PARTIALLY VERIFIED` as local evidence only):** Documented restoring `621` documents across `14` collections from `C:\CampusSphere_Backups\CampusSphere_20261127_110801` into isolated local `CampusSphere_RestoreTest` (`MongoDB 8.2.6`, `127.0.0.1:27019`), reporting `0` failed documents, matching independent per-collection counts (`621` total, correcting an earlier `620` arithmetic typo), `49` indexes independently listed across `9` audit collections, clean `mongod` shutdown (`27019` closed), and preservation of both backup and restore directories.
- **Explicit Qualification:** These local restore results verify BSON loadability in a local sandbox; they **do not** prove a successful production disaster recovery, Atlas-managed restore capability, or live data completeness.

### Documented Source Inconsistencies Requiring DBA Attention
1. **Atlas Managed Backup & PITR Assumption (`round-3.33` Section F vs. `round-3.37` Section 9):** `round-3.33` instructs the DBA to confirm healthy automated Atlas Cloud Backups and continuous Point-in-Time Recovery (PITR) oplog capture. `round-3.37` records that Atlas M0 lacks managed Atlas Cloud Backup and PITR functionality. The DBA must reconcile cluster-tier backup controls before granting production recovery assurance.
2. **Database Naming & Snapshot Scope (`round-3.33` vs. `round-3.37`):** `round-3.33` uses template placeholder `<DBA_CONFIRMED_TARGET_DB>` for the 9 audit collections, whereas `round-3.37` records a `14`-collection snapshot under `CampusSphere` (`5` outside the 9-collection allowlist, and `academicyears` restored with `0` documents — which `round-3.37` notes would trigger `CONFIGURATION_MISMATCH` in the consistency scanner if `AcademicStore.activeAcademicYear` is set).

---

## C. Proposed Least-Privilege Audit Account

| Control | Recorded Requirement / Status | Status Label |
| :--- | :--- | :--- |
| **Target Database** | `listCollections` on database `CampusSphere` (`{ db: "CampusSphere", collection: "" }`) — exact live case-sensitive DB name requires DBA confirmation | **`PARTIALLY VERIFIED`** |
| **Collection Allowlist (`find` only)** | Collection-level `find` on **exactly nine** collections: `academicyears`, `users`, `attendances`, `marks`, `assignments`, `notes`, `notices`, `timetables`, `academicstores` | **`PARTIALLY VERIFIED`** |
| **`killCursors` Omission** | Not required per local MongoDB `8.2.6` tests showing owned-cursor cleanup succeeds without `killCursors` | **`PARTIALLY VERIFIED`** |
| **Prohibited Roles & Actions** | Built-in `read` role is rejected (`WILDCARD_COLLECTION_PRIVILEGE_REJECTED`); zero write, DDL, index-management, `killAnyCursor`, wildcard, or administrative permissions permitted | **`VERIFIED` (Locally)** |
| **Dedicated Identity Separation** | Must be a separate temporary dedicated audit account; never use the application runtime user, admin accounts, or the `campussphere_backup_reader` backup account | **`DBA ACTION PENDING`** (`UNVERIFIED`) |
| **Managed Atlas Custom Role Behavior** | Actual creation, assignment, and `connectionStatus({ showPrivileges: true })` expansion on managed Atlas (including Atlas M0 custom-role support) | **`UNVERIFIED`** |

*Note: Zero database users, custom roles, or permissions were created in Round 3.38.*

---

## D. Backup and Recovery Review

### Verified Local Evidence (Round 3.36 / Round 3.37)
- **`VERIFIED` (Local / Owner-Supplied):** Isolated local `mongorestore` succeeded (`621` documents restored, `0` failed, `14` collections processed) into `CampusSphere_RestoreTest` on `127.0.0.1:27019`.
- **`VERIFIED` (Local / Owner-Supplied):** Individual collection counts summed to `621`, matching the recorded backup restoration count.
- **`VERIFIED` (Local / Owner-Supplied):** Port `27019` and `mongod` processes were shut down cleanly.
- **`VERIFIED` (Local / Owner-Supplied):** Original backup folder (`C:\CampusSphere_Backups\CampusSphere_20261127_110801`) and local restore data directory (`C:\CampusSphere_RestoreTest_Data`) were preserved.

### Outstanding Production / Atlas Evidence (`UNVERIFIED`)
- **`UNVERIFIED`:** Atlas-managed backup and Point-in-Time Recovery (PITR) availability (noted unavailable on Atlas M0 in `round-3.37`; tier capability and alternative strategy require DBA sign-off).
- **`UNVERIFIED`:** Formal backup retention schedule, RPO (Recovery Point Objective), and RTO (Recovery Time Objective).
- **`UNVERIFIED`:** File-level BSON backup integrity validation and cryptographic checksum evidence for `C:\CampusSphere_Backups\CampusSphere_20261127_110801`.
- **`UNVERIFIED`:** Atlas-side backup logs, `mongodump` audit trail, and documented production recovery runbooks.
- **`UNVERIFIED`:** DBA-approved recovery test plan and validation of whether the current Atlas cluster tier satisfies organizational recovery controls prior to any production audit.

---

## E. Outstanding Data and Index Findings (`CampusSphere_RestoreTest` Evidence)

1. **Empty `academicyears` Collection (`0` Documents) — `PARTIALLY VERIFIED`:** Observed in the restored snapshot (`round-3.37` Section 5). Does **not** prove production data is missing, but requires DBA/application review because `audit-academic-store-consistency.js` evaluates `AcademicStore` active-year mirrors against `academicyears`.
2. **Empty `syllabuses` Collection (`0` Documents) — `PARTIALLY VERIFIED`:** Observed in the restored snapshot outside the 9-collection audit allowlist. Does **not** prove data loss; reflects only snapshot contents.
3. **Coexisting `timetables` Unique Indexes (`6` Total Indexes Inspected) — `PARTIALLY VERIFIED`:**
   - **Legacy unique index:** `{ division: 1, semester: 1, day: 1, time: 1 }` (lacks `academicYear`).
   - **Newer year-scoped unique index:** `{ academicYear: 1, semester: 1, division: 1 }`.
   - **Risk Requiring DBA Review:** Unscoped uniqueness on `{ division: 1, semester: 1, day: 1, time: 1 }` may reject or constrain equivalent timetable slots across distinct academic years (`E11000` collisions) or affect modern grid documents depending on key presence.

**Required Review Policy:** Do **not** delete, drop, rebuild, or repair any index or collection immediately. Full historical-data and application-query impact analysis must be completed and approved before any future schema or index change is proposed.

---

## F. Production Connectivity and Security Review

None of the production Atlas connectivity, identity, or operational controls below have been proven by local MongoDB tests (`UNVERIFIED` on live Atlas unless explicitly confirmed by the DBA):

| Check Area | Required DBA Verification | Status |
| :--- | :--- | :--- |
| **Cluster Identity & Environment** | Confirm exact approved Atlas cluster SRV host, tier, and non-system target database (`CampusSphere`) | **`UNVERIFIED`** |
| **DNS / SRV / TXT & TLS Behavior** | Confirm live `_mongodb._tcp.<host>` SRV targets, single TXT record options (`authsource`, `replicaset`, `loadbalanced`), and strict Atlas TLS certificate/hostname verification | **`UNVERIFIED`** |
| **Network Access & Connectivity** | Confirm temporary scoped IP allowlist or PrivateLink/VPC peering design vs. adapter `allowPrivateEndpoints: false` blocking RFC1918 resolutions | **`UNVERIFIED`** |
| **Custom Role & Effective Privileges** | Confirm custom role creation succeeds on Atlas tier and passes `evaluateEffectivePrivileges()` without wildcard/built-in `read` rejection | **`UNVERIFIED`** |
| **`connectionStatus` Behavior** | Confirm live `connectionStatus({ showPrivileges: true })` succeeds with `readPreference: "primary"` and `readConcern: { level: "majority" }` on Atlas | **`UNVERIFIED`** |
| **Collection Inventory & Allowlist** | Confirm existence of all 9 required collections (`MISSING_MODEL` fails closed if any collection is uninitialized) | **`UNVERIFIED`** |
| **Audit Account Ownership & Lifecycle** | Confirm dedicated user provisioning (`--expected-db-user`), strict separation from backup/app accounts, and immediate post-audit deletion | **`UNVERIFIED`** |
| **Credential Handling & Secret Storage** | Confirm vaulted secret generation and ephemeral `--uri-stdin` injection with zero CLI argv/chat/log/report exposure | **`PARTIALLY VERIFIED` (Local CLI)** / **`UNVERIFIED` (Prod Ops)** |
| **Query Limits, Timeouts & Monitoring** | Confirm batch sizes (`1..500`), timeouts (`queryTimeoutMS <= 15000`), `allowDiskUse: false`, `maxStudentMapEntries <= 5000`, uniform keyset `_id` types, no retries, and live Atlas metric monitoring | **`PARTIALLY VERIFIED` (Local)** / **`UNVERIFIED` (Prod Scale)** |

---

## G. Academic Data Audit Readiness

Prior to authoring any authorized production audit execution plan, DBA and engineering reviewers must verify offline applicability of the scanner across:
- **Academic-Year Records & Operational Status:** How active/completed academic years are stored given the `academicyears: 0` snapshot observation vs. `AcademicStore.activeAcademicYear`.
- **Year-Scoped Domain Collections:** Readiness of primary records (`users`, `attendances`, `marks`, `assignments`, `notes`, `notices`, `timetables`) and embedded `AcademicStore` data (`621` documents locally restored across 14 collections) for read-only keyset reconciliation.
- **Cross-Year Identity & Fallback Risks:** Verification that historical matching keys (`attendanceId`, `assignmentId`, `noteId`, `noticeId`, `markId`) and legacy fallback behavior align with non-inferred classification rules.
- **Historical & Legacy Data Classification:** Handling of unversioned or malformed historical entries (`UNVERSIONED`, `AMBIGUOUS_IDENTIFIER`, `CONFIGURATION_MISMATCH`) purely as read-only diagnostic metrics.
- **Timetable Uniqueness & Index Compatibility:** Impact of coexisting `{ division: 1, semester: 1, day: 1, time: 1 }` and `{ academicYear: 1, semester: 1, division: 1 }` unique indexes on `timetables` reads, uniqueness guarantees, and any eventual future remediation design.

*(This review neither runs any audit nor infers live production data correctness.)*

---

## H. Explicit Production Gate

**No production audit, migration, index change, or database repair is authorized by this checklist.**
The production lock **`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`** remains strictly in force in source code until separately reviewed and explicitly lifted by an authorized change decision.

Before **any** future production audit can be authorized, all seven gates below must be satisfied:
1. **Checklist Review & Approval:** A qualified MongoDB DBA has reviewed and approved every item in this consolidated checklist.
2. **Exact Atlas Target Confirmation:** The exact Atlas cluster SRV hostname, cluster tier, and target database (`CampusSphere`) are formally confirmed.
3. **Least-Privilege Role & Account Confirmation:** The custom role (`listCollections` on DB + collection-level `find` on the 9 collections) and dedicated temporary audit account permissions (`connectionStatus`) are verified compatible on Atlas.
4. **Backup & Recovery Assurance:** Validated backup/recovery arrangements appropriate to the Atlas tier (and tested restore recoverability) are explicitly confirmed by the DBA.
5. **Data & Index Findings Reviewed:** The `timetables` legacy unique index and empty-collection (`academicyears: 0`, `syllabuses: 0`) observations have been reviewed with documented engineering/DBA disposition.
6. **Documented Scope & Safety Plan:** Maintenance window, network allowlisting/private connectivity, resource limits, monitoring, abort conditions, zero-retry rule, output retention, and account revocation steps are formally documented.
7. **Explicit Separate Authorization:** Dedicated written authorization is granted specifically for the scoped read-only production audit (never implicitly inferred from local test or backup evidence).

---

## I. DBA Sign-Off Table

| Review Item | Current Status | DBA Finding / Evidence | DBA Decision | Date / Reviewer |
| :--- | :--- | :--- | :--- | :--- |
| **1. Production Lock Intact (`PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30`)** | `VERIFIED` (`BLOCKED` until authorized) | | | |
| **2. Atlas Cluster Tier, Hostname & `CampusSphere` DB Confirmation** | `UNVERIFIED` | | | |
| **3. Custom Least-Privilege Role Support (`listCollections` + 9 `find`, no `read`)** | `UNVERIFIED` | | | |
| **4. Dedicated Temporary Audit User & Revocation Plan (Non-App / Non-Backup)** | `UNVERIFIED` | | | |
| **5. DNS/SRV/TXT, TLS Verification & IP Allowlist / PrivateLink Compatibility** | `UNVERIFIED` | | | |
| **6. Backup Strategy, Integrity Checksums, & Recovery Test Assurance (Atlas M0 Gap)** | `PARTIALLY VERIFIED` | | | |
| **7. Empty `academicyears` (`0`) & `syllabuses` (`0`) Snapshot Disposition** | `PARTIALLY VERIFIED` | | | |
| **8. `timetables` Legacy Unique Index (`division, semester, day, time`) Risk Review** | `PARTIALLY VERIFIED` | | | |
| **9. Bounded Limits, Monitoring, & Maintenance Window Plan** | `PARTIALLY VERIFIED` | | | |
| **10. Privacy / Output Retention & Post-Audit Teardown Approval** | `PARTIALLY VERIFIED` | | | |

---

## J. Final Recommendation

- **Recommended Next Safe Human Step:** Provide this consolidated checklist ([round-3.38-consolidated-dba-review-checklist.md](file:///C:/Users/Asus/Documents/CampusSphere/docs/phase8/round-3.38-consolidated-dba-review-checklist.md)) alongside [round-3.33-dba-readiness-package.md](file:///C:/Users/Asus/Documents/CampusSphere/docs/phase8/round-3.33-dba-readiness-package.md) and [round-3.37-local-backup-restore-evidence.md](file:///C:/Users/Asus/Documents/CampusSphere/docs/phase8/round-3.37-local-backup-restore-evidence.md) to a **qualified MongoDB DBA** for offline review and formal recording of findings in Section I.
- **Do Not Connect to Atlas:** No immediate Atlas connection, backup/restore command, schema/index change, or production audit should be attempted until all Section H gate criteria and DBA sign-offs are explicitly satisfied.
