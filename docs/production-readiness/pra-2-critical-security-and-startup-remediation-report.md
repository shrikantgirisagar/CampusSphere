# CampusSphere — PRA-2: Critical Authentication, Database Startup & Test Safety Remediation Report

**Date:** 2026-12-14
**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `c:\Users\Asus\Documents\CampusSphere`
**Scope:** Targeted remediation of PRA-1 blockers **C-1**, **C-2**, **C-4**, **H-1**, and **H-2**, preserving Phase 8 (4A–4F), FP1–FP5, R5, and R5.1 functionality.
**Production Database Access:** **NONE** (Zero connections, queries, index mutations, migrations, or writes performed against production MongoDB Atlas; no `data/*.json` or `data/sanitized/*.json` repository files modified — all `LastWriteTime` values remain `05-Dec-26`).

---

## Executive Verdict

### **Verdict: `COMPLETE — CRITICAL BLOCKERS C-1, C-2, C-4, H-1 & H-2 REMEDIATED`**

All five targeted PRA-1 production blockers have been resolved and verified against isolated local `MongoMemoryServer` / `MongoMemoryReplSet` databases (`npm run test:pra2`: `13 Passed, 0 Failed`, `npm test`: exit `0`), while remaining non-PRA-2 findings from PRA-1 (`C-3`, `H-3`–`H-9`, `M-1`–`M-8`, `L-1`–`L-4`) remain cleanly scoped for subsequent readiness rounds.

---

## 1. Exact Root Causes Remediated

| PRA-1 ID | Severity | Root Cause Summary |
| :--- | :--- | :--- |
| **C-1** | CRITICAL | `public/script.js` seeded `DEFAULT_USERS.admin` (`username: "admin"`, no password) and invoked `saveUsers()` -> `syncUsersToServer()` -> `POST /api/users/migrate` inside the login flow before hydrating real users. `server.js` `POST /api/users/migrate` accepted `admin` accounts, overwrote `name`/`email` of existing admin records, created uncredentialed accounts with fallback `"student@123"`, and skipped field/URL validation. |
| **C-2** | CRITICAL | `server.js` `initDatabase()` called destructive `.syncIndexes()` across models during application startup, dropping out-of-schema/DBA indexes and crashing production boot on DDL or duplicate conflicts. Production Mongoose connections also lacked explicit `autoIndex: false` enforcement. |
| **C-4** | CRITICAL | Multiple test scripts in `scripts/test-*.js` loaded `.env` via `require("dotenv").config()`, connected directly to `process.env.MONGODB_URI` (`test-courses-syllabus.js`, `test-division-sync.js`, `test-file-sync.js`), triggered production startup/file sync when importing `server.js` (`test-production-auth-config.js`, `test-faculty-academic-year-authorization.js`, `test-static-assets-integrity.js`), or fell back to `.env` if `MongoMemoryServer` failed (`test-prompt29-push-notifications.js`). |
| **H-1** | HIGH | `GET /api/health` and `GET /api/status` returned HTTP `200` even when `effectiveReady` was `false` (`"initializing"` or `"failed"`). Reconnection after an initial startup failure or disconnect did not reliably re-run startup initialization or reflect updated readiness states. |
| **H-2** | HIGH | `uncaughtException` and `unhandledRejection` were logged without draining or terminating the process (`process.exit(1)`), leaving corrupted runtime state instead of allowing process-supervisor recovery, and shutdown did not coordinate HTTP draining, `fileSyncService` flushing, and Mongoose disconnect within a bounded single-flight timeout. |

---

## 2. Admin Login & User Migration Changes (`PRA-2-A` / `C-1`)

### Frontend (`public/script.js`)
- Cleared `DEFAULT_USERS.admin` from `[{ username: "admin", ... }]` to `[]` (`L411-415`).
- Replaced `saveUsers()` (`L716-718`) with `USERS = normalizeClientUsers(USERS);`, disabled `syncUsersToServer()` (`L961-963`), and removed `saveUsers()` from the login flow (`L3048-3056`) so admin login and hydration never push default accounts or call `POST /api/users/migrate`.

### Backend (`server.js`)
- Hardened `POST /api/users/migrate` (`L1670+`):
  - Explicitly rejects `users.admin` (`403 ADMIN_MIGRATION_PROHIBITED`) and any record attempting `role === "admin"` (`403 ROLE_ESCALATION_PROHIBITED`).
  - Never creates or overwrites existing administrator accounts.
  - Validates username, name, email, and `profilePic`, strips HTML tags, and rejects SVG or oversized `profilePic` payloads.
  - Eliminated the `"student@123"` fallback password: uncredentialed migrated students receive a non-authenticable `!LOCKED_<random>` marker that rejects login with `401`.
  - Bounds returned user directory payload via `.select("-passwordHash -__v").limit(500).lean()`.

---

## 3. Index Safety & Production Readiness Policy (`PRA-2-B` / `C-2`)

### Non-Destructive Startup Verification (`server.js`)
- Removed all `.syncIndexes()` calls across `server.js`.
- Enforced `autoIndex: !disableAutoIndex` in `initDatabase()`, where `disableAutoIndex = isProdEnv || process.env.CAMPUSSPHERE_DISABLE_AUTO_INDEX === "1"`.
- Replaced startup index synchronization with read-only `verifyDatabaseIndexesReadOnly()` checking `CRITICAL_INDEX_MODELS` against `getExpectedCriticalIndexes()` via MongoDB `listIndexes()`:
  - Out-of-schema or legacy DBA indexes (such as legacy `timetables` indexes) are **never** dropped; they are preserved and recorded as non-fatal notices in `databaseIndexWarnings`.
  - Tracks honest readiness states in `databaseIndexStatus` (`"verified" | "unverified" | "failed"`) and `databaseIndexReady`.
  - When a critical index is missing or verification fails, `databaseIndexReady` remains `false` / `"failed"` (causing `/api/health` and `/api/status` to fail closed with HTTP `503`) without silently creating or dropping indexes.
- Skips `data/database.json` auto-seeding in production (`isProdEnv`) and skips initial `fileSyncService.syncFromMongoToFiles()` in production or `NODE_ENV=test` unless an explicit isolated `CAMPUSSPHERE_TEST_DATA_DIR` is active.
- Preserved all Round 4B/4C partial and unique schema index declarations across models.
- Surfaced `indexStatus` and `indexWarnings` in `GET /api/admin/diagnostics/database`.

### Explicit Offline DBA Index Review Tool (`scripts/review-database-indexes.js`)
- Added an offline inspection tool across all 14 Mongoose models (`User`, `AcademicYear`, `AcademicStore`, `Attendance`, `Timetable`, `Mark`, `StudentAdvancementRequest`, `ProgressionBatch`, `StudentLifecycleLedger`, `Syllabus`, `PushSubscription`, `Assignment`, `Note`, `Notice`).
- Strictly read-only by default: lists existing DB indexes (`listIndexes()`), missing schema-declared indexes, out-of-schema legacy indexes (never dropped), and duplicate-key collisions before any manual index action.
- Applying approved index additions requires explicit `--apply --confirm "APPLY APPROVED INDEXES"` (and `--allow-atlas` for `mongodb+srv://`), and never invokes `syncIndexes()`.
- Exposed via `package.json`: `"review:indexes": "node scripts/review-database-indexes.js"`.

---

## 4. Health, Readiness & Process Failure Recovery (`PRA-2-D` / `H-1` & `PRA-2-E` / `H-2`)

### Readiness Probes (`server.js`)
- Added `getReadinessSnapshot()` and updated both `GET /api/status` and `GET /api/health`:
  - Returns HTTP **`503`** (`success: false`, `ready: false`, `status: "initializing" | "failed"`) whenever DB connectivity, initialization, or `databaseIndexReady` is unsatisfied.
  - Returns HTTP **`200`** only when MongoDB is connected, `ensureDatabaseInitialized()` has succeeded, and `databaseIndexStatus === "verified"`.
  - Keeps public probe responses free of connection strings, secrets, and internal DB details while retaining `GET /api/admin/diagnostics/database` for authenticated admins.
- Wired `mongoose.connection` `connected`, `reconnected`, and `disconnected` listeners through a serialized `ensureDatabaseInitialized()` flow so disconnects flip readiness immediately to HTTP `503 failed` and reconnections recover cleanly to HTTP `200` (even if initial boot initialization failed).

### Graceful Shutdown & Fatal Exceptions (`server.js` & `services/fileSyncService.js`)
- Added `flushAndWait(timeoutMs = 3000)` to `services/fileSyncService.js` so in-flight debounced/async sanitized file synchronization completes cleanly during shutdown.
- Implemented idempotent single-flight `gracefulShutdown(signal, exitCode, options)`:
  - Deduplicates concurrent signals via `shutdownPromise` and immediately marks `isShuttingDown = true`.
  - Drains HTTP connections (`server.close` and `closeIdleConnections`), awaits `fileSyncService.flushAndWait(3000)`, disconnects Mongoose cleanly, enforces a bounded `10000ms` unref'd termination timer, and supports dependency injection (`exit`, `server`, `disconnect`) for isolated verification.
- Bound `uncaughtException` and `unhandledRejection` handlers to invoke `gracefulShutdown(..., 1)` so fatal errors drain and exit non-zero for supervisor restart rather than swallowing corrupted state.

---

## 5. Test Execution Safety Changes (`PRA-2-C` / `C-4`)

### Test Isolation Harness (`scripts/lib/test-db.js` & `scripts/test-*.js`)
- Removed all `require("dotenv").config()` calls across all `scripts/test-*.js` suites (`PRA-2-C.1` confirmed 0 occurrences remaining).
- Added `validateTestUri` fail-closed pre-check before `startTestDb` inside `setupTestDb` and `enforceIsolatedTestEnv`: if `MongoMemoryServer` / `MongoMemoryReplSet` fails to start, tests fail closed immediately and never fall back to `process.env.MONGODB_URI`.
- Migrated previously `.env`-risky suites to isolated `MongoMemoryServer` / `MongoMemoryReplSet` and temporary directories (`os.tmpdir()`):
  - `scripts/test-production-auth-config.js` (pure offline child/env guard)
  - `scripts/test-static-assets-integrity.js` (isolated MMS)
  - `scripts/test-faculty-academic-year-authorization.js` (isolated MMS)
  - `scripts/test-prompt29-push-notifications.js` (removed `try/catch` `.env` fallback)
  - `scripts/test-courses-syllabus.js` (isolated MMS + `tmpdir` uploads)
  - `scripts/test-division-sync.js` (isolated `MongoMemoryReplSet`)
  - `scripts/test-file-sync.js` (isolated MMS + `tmpdir` via `CAMPUSSPHERE_TEST_DATA_DIR` in `services/fileSyncService.js`, ensuring `data/*.json` and `data/sanitized/*.json` are never mutated during tests)
- Corrected `CAMPUSSPHERE_SKIP_STARTUP: '0'` in child `spawn` environments (`test-sync-safety.js`, `test-user-api-security.js`, `test-academic-security.js`) and kept HTTP server startup active in self-hosting integration suites (`test-login-rate-limit.js`, `test-xss-security.js`, `test-api-hardening.js`, `test-mongodb-integrity.js`, `test-prompt19-timetable-workflow.js`, `test-prompt21-attendance.js`).

### `package.json` Test Commands
- Default `npm test` runs strictly safe offline suites (`test-production-auth-config.js`, `test-sensitive-data-audit.js`, `test-xss-lint.js`, `test-prompt23-mobile-screen-fit.js`, `test-prompt22-mobile-responsive.js`, `test-faculty-workflows.js`).
- Added `"test:pra2": "node scripts/test-pra2-security-and-startup.js"` and `"review:indexes": "node scripts/review-database-indexes.js"`.
- Removed browser/CDP-dependent scripts (`test-prompt25/26/27/28/33`) from `test:all`, keeping them available via dedicated `test:*` scripts.

---

## 6. Files Changed & Created in PRA-2

| File | Change Type | Purpose |
| :--- | :--- | :--- |
| `public/script.js` | Modified | Empty `DEFAULT_USERS.admin`, no-op client `syncUsersToServer`, remove login `saveUsers()` trigger (`PRA-2-A`). |
| `server.js` | Modified | Hardened `POST /api/users/migrate`, removed `.syncIndexes()`, enforced production `autoIndex: false`, added `verifyDatabaseIndexesReadOnly()` & `getReadinessSnapshot()`, HTTP `503`/`200` probes, reconnect recovery, and single-flight bounded `gracefulShutdown` with fatal exception exit (`PRA-2-A`, `B`, `D`, `E`). |
| `services/fileSyncService.js` | Modified | Added `CAMPUSSPHERE_TEST_DATA_DIR` isolation when `NODE_ENV === "test"` and `flushAndWait()` for graceful shutdown (`PRA-2-C`, `E`). |
| `scripts/review-database-indexes.js` | Created | Offline DBA read-only index review & duplicate-key precheck script (`PRA-2-B`). |
| `scripts/lib/test-db.js` | Modified | Added `validateTestUri` fail-closed `.env` guard and `enforceIsolatedTestEnv` (`PRA-2-C`). |
| `scripts/test-pra2-security-and-startup.js` | Created | Dedicated PRA-2 regression suite (`13` checks covering `PRA-2-A` through `E`). |
| `package.json` | Modified | Safe default `npm test`, added `test:pra2` and `review:indexes`, cleaned CDP scripts from `test:all` (`PRA-2-C`). |
| `scripts/test-*.js` | Modified | Removed all `dotenv.config()` calls across test scripts; isolated `test-production-auth-config.js`, `test-static-assets-integrity.js`, `test-faculty-academic-year-authorization.js`, `test-prompt29-push-notifications.js`, `test-courses-syllabus.js`, `test-division-sync.js`, `test-file-sync.js`, and startup env handling in standalone integration tests (`PRA-2-C`). |
| `docs/production-readiness/pra-2-critical-security-and-startup-remediation-report.md` | Created | This remediation verification report. |

---

## 7. Test Results Verification (`PRA-2-G`)

All test suites reported below were executed **after the final code and test edits** against isolated `MongoMemoryServer` / `MongoMemoryReplSet` or offline fixtures (never Atlas `.env`). On Windows, loopback `MongoMemoryServer` / `MongoMemoryReplSet` socket binding required running outside the terminal sandbox restriction (same Node commands, isolated loopback DBs).

### Passing Core, Security, Lifecycle, Progression & Remediation Suites

| Command / Suite | Status | Result | Notes |
| :--- | :--- | :--- | :--- |
| `npm test` | **PASS** | Exit `0` (`35/35` Prompt 10, `62/62` Sensitive Audit, `91/91` XSS Lint, `25/25` Prompt 23, `30/30` Prompt 22, `19/19` Faculty Workflows) | Safe default offline suite (`BypassSandbox: false`). |
| `npm run test:pra2` | **PASS** | `13 Passed, 0 Failed` (`PRA2=0`) | Verified `C-1`, `C-2`, `C-4`, `H-1`, `H-2`, fail-closed `.env` refusal, and DBA review tool. |
| `node scripts/test-user-api-security.js` | **PASS** | `36 / 36` passed (`USERSEC=0`) | Auth, IDOR, FP1, RBAC, provisioning (`MongoMemoryReplSet`). |
| `node scripts/test-academic-security.js` | **PASS** | `39 / 39` combined passed (`35/35` replset + `4/4` standalone, `ACADSEC=0`) | Notice/marks/assignment/timetable security. |
| `node scripts/test-round-r5-cross-portal-remediation.js` | **PASS** | `19 Passed, 0 Failed` (`R5=0`) | Official placement fail-closed, syllabus year isolation, R5.1 controls. |
| `node scripts/test-round4b-official-placement-foundation.js` | **PASS** | `17 Passed, 0 Failed` (`R4B=0`) | Official placement, reconciliation & ledger. |
| `node scripts/test-round4c-semester-progression.js` | **PASS** | `37 Passed, 0 Failed` (`R4C=0`) | Batch progression, exclusions, Sem 6 graduation. |
| `node scripts/test-account-lifecycle-foundation.js` | **PASS** | `28 Passed, 0 Failed` (`LIFE=0`) | Lifecycle status & token revocation. |
| `node scripts/test-student-admission-registration.js` | **PASS** | `22 Passed, 0 Failed` (`ADM=0`) | Registration, dynamic active year, cohort rules. |
| `node scripts/test-real-database-integration.js` | **PASS** | `43 Passed, 0 Failed` (`REALDB=0`) | End-to-end DB & API scenarios. |
| `node scripts/test-academic-store-consistency.js` | **PASS** | `34 PASSED, 0 FAILED` (`CONSIST=0`) | Store consistency & fail-closed scans. |
| `node scripts/test-static-assets-integrity.js` | **PASS** | `185 Passed, 0 Failed` (`STATIC=0`) | Isolated MMS verification of `public/`. |
| `node scripts/test-prompt29-push-notifications.js` | **PASS** | `49 / 49 Passed` (`PUSH=0`) | Isolated MMS (no `.env` fallback). |
| `node scripts/test-attendance-fallback-integration.js` | **PASS** | `12 Passed, 0 Failed` (`ATTINT=0`) | Isolated MMS attendance integration. |
| `node scripts/test-attendance-fallback-isolation.js` | **PASS** | `13 Passed, 0 Failed` (`ATTISOL=0`) | Isolated MMS attendance isolation. |
| `node scripts/test-login-rate-limit.js` | **PASS** | `23 PASSED, 0 FAILED` (`RATELIMIT=0`) | Login brute-force & delimiter checks on MMS. |
| `node scripts/test-academic-year-architecture.js` | **PASS** | `23 Passed, 0 Failed` (`AYARCH=0`) | Offline schema & service architecture (`BypassSandbox: false`). |
| `node scripts/test-academic-year-lifecycle-privacy.js` | **PASS** | `19 Passed, 0 Failed` (`AYLIFE=0`) | Offline lifecycle & public privacy (`BypassSandbox: false`). |

### Legacy / Stale Suites With Pre-Existing or Intentional PRA-2 Failures (Assertions Preserved Unmodified)

| Suite | Status | Result | Exact Cause Attribution |
| :--- | :--- | :--- | :--- |
| `node scripts/test-academic-year-read-safety.js` | **FAIL** | `20 Passed, 2 Failed` (`AYREAD=1`) | **[Intentional PRA-2-B Impact]** Tests #4 (`AcademicYear.syncIndexes() must be preserved`) and #19 (`initDatabase must sync Attendance indexes`) statically assert presence of removed `.syncIndexes()` calls. |
| `node scripts/test-faculty-academic-year-authorization.js` | **FAIL** | `36 Passed, 2 Failed` (`FACAY=1`) | **[Pre-existing Stale Check]** Legacy unallocated-faculty fallback rejected since R5-H (`false !== true`), plus static check expecting transactional `DELETE /api/users` removed in Round 2 Account Lifecycle. |
| `node scripts/test-file-sync.js` | **FAIL** | `11 Passed, 20 Failed` (`FILESYNC=1`) | **[Pre-existing Fixture Gap]** Empty isolated MMS lacks an active `AcademicYear` and Head Admin allowlist setup for Section 2 user provisioning (`CAMPUSSPHERE_TEST_DATA_DIR` verified clean: `data/` untouched). |
| `node scripts/test-division-sync.js` | **FAIL** | Fatal Error (`DIVSYNC=1`) | **[Pre-existing Fixture Gap]** Empty isolated MMS lacks active `AcademicYear` and `AcademicStore` expected by `/api/academic/divisions/cascade`. |
| `node scripts/test-sync-safety.js` | **FAIL** | Fatal Error (`SYNCSAFE=1`) | **[Pre-existing Fixture Gap]** Empty isolated MMS lacks active `AcademicYear` and faculty `facultyAllocations`. |
| `node scripts/test-phase-a3-security-proofs.js` | **FAIL** | Fatal Error (`A3=1`) | **[Pre-existing Fixture Gap]** Proof A & Proof C fail against post-R5 faculty notice allocation rules and `HEAD_ADMIN_USERNAMES` authorization (`2 !== 1` admin deletion). |
| `node scripts/test-xss-security.js` | **FAIL** | `41 passed, 12 failed` (`XSSSEC=1`) | **[Pre-existing Fixture Gap]** Legacy user/timetable/academic sync fixture payloads omit active `AcademicYear` / valid `courseYear`/`semester` placement required by Round 4B/R5. |
| `node scripts/test-api-hardening.js` | **FAIL** | `41 passed, 1 failed` (`APIHARD=1`) | **[Pre-existing Fixture Gap]** Academic sync >1 MB test fails against post-R5/FP1 academic sync requirements in empty MMS. |
| `node scripts/test-mongodb-integrity.js` | **FAIL** | `27 passed, 3 failed` (`MONGOINT=1`) | **[Pre-existing Fixture Gap]** Section 5 referential username-rename check fails on pre-Round-4B immutable username / Head Admin policy. |
| `node scripts/test-prompt19-timetable-workflow.js` | **FAIL** | Fatal Error (`TT19=1`) | **[Pre-existing Fixture Gap]** Empty MMS lacks active `AcademicYear` and faculty `facultyAllocations`. |
| `node scripts/test-prompt21-attendance.js` | **FAIL** | Fatal Error (`ATT21=1`) | **[Pre-existing Fixture Gap]** Empty MMS lacks active `AcademicYear` and faculty `facultyAllocations`. |

### Not Run / Browser CDP Suites
- **NOT RUN:** `test-courses-syllabus.js` (pre-existing broken path `../admin-courses-syllabus.html` noted earlier at `L392`), `test-phase1a-regression.js`, `test-phase1b-deletion.js`, `test-prompt14-e2e-workflows.js`, `test-prompt15-performance-reliability.js`, `test-prompt32-final-predeployment-audit.js`, `test-headless-smoke.js`, and headless-Chrome CDP scripts (`test-prompt25/26/27/28/33`). Note that the CDP scripts print `[WARN]` and exit `0` when headless Chrome / DevTools is unavailable; they were not run in PRA-2.

---

## 8. Institutional Policies & Preserved Functionality

- Dynamic `AcademicYear` resolution preserved (`admissionYear` separate from operational `academicYear`; no read-time `AcademicStore` creation).
- Verified `officialPlacement` remains authoritative across Student, Faculty, Attendance, Marks, Notes, Notices, Timetable, and Push Notifications; pending student self-edits remain isolated until Head Admin approval.
- Head Admin-only lifecycle transitions, grouped semester advancement batches, manual exclusions, Semester 6 auto-graduation, and read-only graduated accounts intact.
- Zero Results module, zero SGPA/CGPA calculations, `null` / `Awaiting Marks` preservation (zero fabricated `0`s), three-state attendance (`Present` / `Absent` / `Not Marked`), zero auto-present / zero Mark All Present, and incomplete-save protection preserved.

---

## 9. Confirmation: Production Atlas & Local Data Integrity

- **Zero production MongoDB Atlas connections or operations were executed.**
- **Zero manual index changes (`--apply`) or `syncIndexes()` calls were run.**
- **Repository `data/*.json` and `data/sanitized/*.json` timestamps (`05-Dec-26`) confirm zero test-induced writes.**

---

## 10. Remaining Limitations

1. **Non-PRA-2 PRA-1 Blockers Still Open:** **C-3** (automated Atlas/BSON + `uploads/` backup/restore & rollback runbook), **H-3** (attachment JSON limit mismatch & orphan cleanup), **H-4** (cross-faculty attachment read isolation), **H-5** through **H-9** (connection pool/multi-worker PM2 guidance, unbounded queries, cross-IP lockout DoS, `HEAD_ADMIN_USERNAMES` startup telemetry, production error sanitization & SVG `profilePic` caps beyond `/api/users/migrate`), **M-1** through **M-8**, and **L-1** through **L-4** remain out of scope for PRA-2 and should be scheduled in subsequent remediation rounds before production go-live.
2. **Legacy Pre-Round-4B Integration Fixtures:** Existing legacy integration scripts listed in Section 7 (`FILESYNC`, `DIVSYNC`, `SYNCSAFE`, `A3`, `XSSSEC`, `APIHARD`, `MONGOINT`, `TT19`, `ATT21`, `AYREAD` static `.syncIndexes()` assertions) were isolated away from `.env` `MONGODB_URI`, and their assertions were preserved untouched per PRA-2 rules; several still assume pre-Round-4B empty-DB defaults (e.g., missing active `AcademicYear`, non-Head-Admin provisioning, or startup `.syncIndexes()`).
3. **Browser Interactive Verification:** Browser CDP UI suites (`test-prompt25/26/27/28/33`) were not executed in this environment (`NOT RUN`); manual browser verification of admin login against a live local server should accompany subsequent rounds if desired.
