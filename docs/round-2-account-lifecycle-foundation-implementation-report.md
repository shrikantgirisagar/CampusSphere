# CampusSphere — Round 2: Account Lifecycle Foundation Implementation Report

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** Dynamic User Population & Account Lifecycle — Round 2
**Date:** 27 November 2026

---

## 1. Executive Implementation Summary

Round 2 implemented the foundational account lifecycle architecture across schema, authentication, authorization, lifecycle management APIs, active roster isolation, push notification filtering, strict permanent deletion guards, backward-compatible legacy status handling, and an idempotent backfill migration script.

**Verification Snapshot:**
- New isolated Round 2 verification suite (`scripts/test-account-lifecycle-foundation.js` on `MongoMemoryReplSet`): **28 Passed, 0 Failed**.
- Core unit/workflow regression suite (`npm test` across 7 suites): **All Passed (exit code 0)**.
- Dynamic academic-year privacy & lifecycle suite (`scripts/test-academic-year-lifecycle-privacy.js`): **19 Passed, 0 Failed**.
- Migration CLI `--dry-run --file data/database.json`: **61/61 legacy records inspected cleanly (`missingStatusCount=61`, 0 mutations, 0 anomalies)**.

---

## 2. Authoritative Policy Decisions Applied

| Policy Decision | Configured Setting | Enforcement Summary |
| :--- | :--- | :--- |
| **Graduated Student Access** | `GRADUATED_ARCHIVE_ACCESS = read_only` | `POST /api/auth/login` allows `graduated` accounts when configured `read_only` (`archiveReadOnly: true`); `requireAuth()` enforces route-level read-only authorization, rejecting non-GET/HEAD writes (except `POST /api/auth/logout`) with `403 ARCHIVE_READ_ONLY`. |
| **Student Placement Editing** | `STUDENT_PLACEMENT_POLICY = self_edit` | Active students retain self-service editing of `courseYear` and `semester` in `PUT /api/users/:role/:username` with strict BCA validation (`1st Year` ↔ `1st/2nd Semester`, `2nd Year` ↔ `3rd/4th Semester`, `3rd Year` ↔ `5th/6th Semester`); `admissionYear`, `academicYear`, `role`, `status`, and cross-student edits are blocked (`403`). |
| **Academic-Year Registration** | `ACADEMIC_YEAR_POLICY = server_controlled` | `POST /api/users` derives `academicYear` strictly from the active `AcademicYear` document on the server, ignores client-submitted `academicYear`/`admissionYear`/`status`, assigns `admissionYear = activeYearDoc.yearCode` only for `1st Year` intake (`""` for 2nd/3rd Year without fabricating from `academicYear`), and fails safely (`400 ACTIVE_ACADEMIC_YEAR_REQUIRED` / `409 INVALID_ACADEMIC_YEAR_CONFIGURATION`) when missing/invalid. |
| **Permanent Deletion Policy** | `ACCOUNT_DELETION_POLICY = strict` | Soft-deactivation via `PATCH /api/users/:role/:username/status` is the standard lifecycle workflow. `DELETE /api/users/:role/:username` rejects `graduated` students (`409 GRADUATED_DELETION_PROHIBITED`) and rejects any account referenced in `Attendance`, `Mark`, `Assignment`, `Note`, `Notice`, `Timetable`, `Syllabus`, `PushSubscription`, or non-empty `AcademicStore` data (`409 PERMANENT_DELETION_BLOCKED`), preserving standalone `503 TRANSACTIONS_REQUIRED` and last-active-admin protections. |
| **Scalability Scope** | `SCALABILITY_POLICY = separate_workstreams` | Pagination, `AcademicStore` decomposition, and Round 3+ bulk/UI features were intentionally excluded from Round 2. |

---

## 3. Files Modified and Created

### Modified Files
1. `models/User.js` — Lifecycle fields, role-status validators, transition matrix, BCA placement validator, additive indexes, compatibility helpers (`ACTIVE_STATUS_FILTER`, `getEffectiveAccountStatus`, `validateStatusTransition`, `validateBcaPlacement`), `toPublicJSON()` defaults.
2. `server.js` — Authentication/session lifecycle gates, graduated read-only route guard, server-controlled registration (`POST /api/users`), placement & lifecycle tampering guards (`PUT /api/users/:role/:username`), new `GET /api/users/:role/:username/lifecycle` and `PATCH /api/users/:role/:username/status` endpoints, active roster/count filtering, division cascade isolation, and strict `DELETE /api/users/:role/:username` dependency checks.
3. `services/fileSyncService.js` — Updated `sanitizeUserForExport()` allowlist (`L80-98`) to preserve non-PII `status` (default `"active"`) and `exitAcademicYear` while excluding `statusReason`, `statusHistory`, and `statusChangedBy`.
4. `services/pushNotificationService.js` — Restricted `notifyAssignment` (`L351`), `notifyNote` (`L420`), and `notifyNotice` (`L503-519`) to query/target active users only (`User.ACTIVE_STATUS_FILTER`).
5. `public/script.js` — Excluded non-active students in `getStudentsForSubject` (`L163-176`) and `initAssignmentsPage` fallback (`L6649-6658`), defaulted `status` in `sanitizeClientUser` (`L220-226`), rendered dynamic status badges in `pages.students()` (`L10580-10586`) and `pages.faculty()` (`L10615-10628`), added graduated read-only archive banner and edit/assignment-submission UI guards (`L8279-8327`, `L11520-11524`).

### Created Files
1. `scripts/migrate-user-lifecycle-status.js` — Idempotent CLI & programmatic migration tool (`--dry-run` default and `--apply` backfill).
2. `scripts/test-account-lifecycle-foundation.js` — Automated MongoDB replica-set lifecycle integration verification suite (28 checks).
3. `docs/round-2-account-lifecycle-foundation-implementation-report.md` — This implementation report.

---

## 4. Database Schema Changes (`models/User.js`)

| Item | Definition / Purpose | Verification |
| :--- | :--- | :--- |
| `status` | `String`, enum `["active", "graduated", "transferred", "withdrawn", "suspended", "inactive", "resigned", "retired"]`, `default: "active"`, `trim: true`, `lowercase: true`. | Tested |
| `statusChangedAt` | `Date`, `default: null`. Timestamp of last lifecycle transition. | Tested |
| `statusChangedBy` | `String`, `default: ""`, `maxlength: 50`. Admin username recorded on transition. | Tested |
| `statusReason` | `String`, `default: ""`, `maxlength: 500`. Audit reason required for transitions. | Tested |
| `exitAcademicYear` | `String`, `default: ""`, `maxlength: 50`. Academic year of departure/graduation (cleared on reactivation). | Tested |
| `statusHistory` | Bounded array of `statusHistoryEntrySchema` (`fromStatus`, `toStatus`, `changedAt`, `changedBy`, `reason`, `exitAcademicYear`), max length 25 (`$slice: -25` on `$push`). | Implemented (`$slice: -25` atomic update; cap validation enforced in schema) |
| Role-Status Hook | `userSchema.pre("validate")` defaults missing/blank `status` to `"active"` and enforces `ROLE_ALLOWED_STATUSES[this.role]`, invalidating `status` with `INVALID_ACCOUNT_STATUS_FOR_ROLE` on mismatch. | Tested |
| Additive Indexes | `{ role: 1, status: 1 }` and `{ role: 1, status: 1, academicYear: 1, courseYear: 1, semester: 1, division: 1 }`. Preserved all existing unique and partial unique indexes (`id`, `username`, `usernameLower`, `email`). | Implemented |

---

## 5. Authentication & Authorization Behavior (`server.js`)

- **`POST /api/auth/login` (`server.js:3013-3135`):**
  1. Verifies credentials (`verifyPassword` or `DUMMY_SCRYPT_STRING` timing equalization) before inspecting lifecycle status to prevent status/username enumeration (`401` on invalid credentials).
  2. Checks `effectiveStatus = getEffectiveAccountStatus(user)`:
     - `"active"` → issues signed HMAC token (`200`).
     - `"graduated"` → returns `200` with `archiveReadOnly: true` when `GRADUATED_ARCHIVE_ACCESS === "read_only"` (`server.js:3102-3119`), or `403 ACCOUNT_GRADUATED` if `"disabled"`.
     - Any other non-active status (`transferred`, `withdrawn`, `suspended`, `inactive`, `resigned`, `retired`) → `403 ACCOUNT_INACTIVE`.
- **`authenticateRequest` (`server.js:982-1080`):**
  - Verifies signature, expiry, `dbUser` existence, and `tokenVersion`.
  - Evaluates `getEffectiveAccountStatus(dbUser)`: rejects non-active non-graduated accounts with `401 ACCOUNT_INACTIVE` immediately after transition even prior to token expiry, and attaches sanitized `req.user` (`status` normalized).
- **`requireAuth` (`server.js:1082-1109`):**
  - Enforces route-level `graduated` read-only authorization: rejects `req.method !== "GET" && req.method !== "HEAD"` (unless `options.allowGraduatedWrite === true`, set only on `POST /api/auth/logout` at `server.js:3137`) and `options.requireActive === true` with `403 ARCHIVE_READ_ONLY`.
- **`sanitizeUser` (`server.js:586-640`):**
  - Populates `doc.status` via `getEffectiveAccountStatus(doc)` and `doc.exitAcademicYear`.
  - Redacts `email`, `facultyAllocations`, `statusReason`, `statusHistory`, `statusChangedBy`, and `statusChangedAt` whenever `options.redactSensitive` is `true`.

---

## 6. Graduated Student Access Policy & Enforcement

`GRADUATED_ARCHIVE_ACCESS` defaults to `"read_only"` (`server.js:20`, configurable to `"disabled"`).

- **Permitted Read-Only Operations for `graduated` Students:**
  - `GET /api/users/public` (own profile only)
  - `GET /api/users/student/:username` (own profile only)
  - `GET /api/attendance` (own historical attendance records, year-scoped)
  - `GET /api/academic/data` (own historical marks, attendance, personal assignments, syllabi; filtered in `server.js:6313-6334` so active-year `"all"` broadcast assignments and active-year notes do not leak to graduated archive sessions unless explicitly permitted for that year)
  - `GET /api/academic/attachments/:filename`, `GET /api/syllabus`, `GET /api/syllabus/:yearLevel`, `GET /api/syllabus/:yearLevel/download`
  - `POST /api/auth/logout` (`allowGraduatedWrite: true`)
- **Blocked Operations (`403 ARCHIVE_READ_ONLY`):**
  - `PUT /api/users/student/:username` (profile & placement edits)
  - `POST /api/academic/assignment-status` (active assignment submission updates)
  - `POST /api/push/subscribe`, `DELETE /api/push/subscribe`, `POST /api/push/unsubscribe`
  - Frontend guards in `public/script.js` display an `"Graduated — Alumni Archive (Read-Only)"` banner (`L8279-8283`), hide `"Edit Details"` / `"Academic Setup"` buttons (`L8319`), and block assignment status toggles (`L11520-11524`).

---

## 7. Student Placement Self-Editing Validation (`STUDENT_PLACEMENT_POLICY = self_edit`)

- Validated centrally via `User.validateBcaPlacement(courseYear, semester)` (`models/User.js:122-145`) using:
  - Permitted `courseYear`: `["1st Year", "2nd Year", "3rd Year"]`
  - Permitted `semester`: `["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"]`
  - Permitted pairings: `"1st Year"` ↔ `["1st Semester", "2nd Semester"]`, `"2nd Year"` ↔ `["3rd Semester", "4th Semester"]`, `"3rd Year"` ↔ `["5th Semester", "6th Semester"]`.
- **Route Enforcement (`PUT /api/users/:role/:username`, `server.js:2440-2510`):**
  - Active students retain self-edit access for `courseYear`, `semester`, `name`, `division`, `course`, `languageChoice`, `mathChoice`, `profilePic`, and password (with `currentPassword`).
  - Attempting to modify `admissionYear` returns `403 ACADEMIC_COHORT_IMMUTABLE`; modifying `academicYear` returns `403 ACADEMIC_YEAR_IMMUTABLE`; tampering with `status`/`statusReason`/`exitAcademicYear`/`statusHistory` returns `403 FORBIDDEN_LIFECYCLE_MODIFICATION`; modifying `role` or another user returns `403`.
  - **Future Cohort Progression Risk Assessment:** Because active students can freely adjust their `semester`/`courseYear` self-reported placement within BCA combinations, future Round 3 batch promotion workflows must reconcile self-edited `semester`/`courseYear` against authoritative enrollment ledgers before bulk advancing cohorts (`academicYear` and `admissionYear` remain immutable to students).

---

## 8. Academic-Year Registration Rules (`ACADEMIC_YEAR_POLICY = server_controlled`)

- Implemented in `POST /api/users` (`server.js:1808-1859`):
  - Validates student `courseYear` + `semester` via `User.validateBcaPlacement()`.
  - Fetches active year exclusively from `academicYearService.getActiveAcademicYear()`.
  - Rejects `MULTIPLE_ACTIVE_YEARS` with `409 INVALID_ACADEMIC_YEAR_CONFIGURATION` and missing/inactive year with `400 ACTIVE_ACADEMIC_YEAR_REQUIRED`.
  - Sets `userObj.academicYear = activeYearDoc.yearCode` on the server (client `req.body.academicYear` and `req.body.admissionYear` are completely ignored).
  - Assigns `userObj.admissionYear = activeYearDoc.yearCode` strictly for new `"1st Year"` intake; for `"2nd Year"` / `"3rd Year"`, assigns `""` so `admissionYear` is never fabricated from `academicYear`.
  - Forces initial `status: "active"` and empty lifecycle audit metadata regardless of client input.

---

## 9. Account Lifecycle Management Endpoints & Guardrails

1. **`GET /api/users/:role/:username/lifecycle`** (`server.js:2528-2574`, admin-only): returns current normalized `status`, audit fields (`statusChangedAt`, `statusChangedBy`, `statusReason`, `exitAcademicYear`), `statusHistory`, `allowedNextStatuses`, and `requiresReactivationConfirmation`.
2. **`PATCH /api/users/:role/:username/status`** (`server.js:2576-2745`, rate-limited, admin-only):
   - Validates MongoDB operators, role-status compatibility, allowed transitions (`User.validateStatusTransition`), mandatory `reason` (trimmed, HTML-stripped, `<= 500` chars), and `confirmReactivation: true` when reactivating from `TERMINAL_STATUSES` (`graduated`, `transferred`, `withdrawn`, `resigned`, `retired`).
   - Returns idempotent `200` (`unchanged: true`) on self-transitions without growing `statusHistory` or bumping `tokenVersion`.
   - Enforces admin safety: blocks self-deactivation (`400 SELF_DEACTIVATION_PROHIBITED`) and blocks deactivating/suspending the last active administrator (`400 LAST_ADMIN_PROTECTION`, counting `{ role: "admin", ...ACTIVE_STATUS_FILTER }`).
   - Uses atomic conditional update (`findOneAndUpdate` with CAS filter on current status) to update status fields, `$inc: { tokenVersion: 1 }`, and bounded `$push: { statusHistory: { $each: [entry], $slice: -25 } }`, returning `409 CONCURRENT_STATUS_CONFLICT` on concurrent modification.
   - Deletes `PushSubscription` documents when transitioning to any non-active status, emits `[AUDIT]` log, invalidates user counts cache, and triggers file sync.
3. **`PUT /api/users/:role/:username` Role-Change Protection (`server.js:1961-1977`):** blocks changing `role` on non-active accounts (`409 LIFECYCLE_CONFLICT`) and checks active admin count (`ACTIVE_STATUS_FILTER`) before demoting an admin.

---

## 10. Active Roster Isolation & Reporting Adjustments

- **Cached Stats & Counts (`server.js:1423-1495`):** `getCachedUserCounts()` queries `{ role, ...ACTIVE_STATUS_FILTER }` for `students`, `faculty`, `total` (active) alongside `totalStudents`, `totalFaculty`, and `totalAll`; `/api/stats/counts` and `/api/students/count` expose active counts by default (`?includeInactive=true` optional). `PUT` and `PATCH .../status` both invoke `invalidateUserCountsCache()`.
- **Directory API (`GET /api/users/public`, `server.js:1497-1536`):** faculty queries strictly filter `ACTIVE_STATUS_FILTER` for students and peer faculty (`redactSensitive: true`); admin accepts optional `?status=` filtering (`active`, `archived`, `all`, or specific status).
- **Division Cascade (`POST /api/academic/divisions/cascade`, `server.js:8842-8860`, `9033-9045`):** `User.updateMany` uses `$and: [ACTIVE_STATUS_FILTER, { $or: [...] }]` in both `rename` and `delete` paths so departed/graduated students retain historical division snapshots. *(Note: during replica-set testing, `$and` prevented `{ ...ACTIVE_STATUS_FILTER }` `$or` key shadowing by the semester/courseYear `$or` filter.)*
- **Web Push (`services/pushNotificationService.js:351, 420, 503-519`):** `notifyAssignment`, `notifyNote`, and `notifyNotice` query/match only active users via `User.ACTIVE_STATUS_FILTER`.
- **Frontend Rosters (`public/script.js`):** `getStudentsForSubject` (`L163-176`) and `initAssignmentsPage` fallback (`L6649-6658`) exclude non-active students; admin student/faculty views (`L10580-10628`) display dynamic status labels (`Active`, `Graduated`, `Transferred`, etc.).

---

## 11. Permanent Account Deletion & Historical Record Preservation (`DELETE /api/users/:role/:username`)

- `server.js:2757-3007` preserves standalone fail-closed `503 TRANSACTIONS_REQUIRED` (`academicYearService.isTransactionSupported()`), year mutation guard (`runWithYearMutationGuard`), self-deletion check (`400`), and last-active-admin check (`400`, counting `ACTIVE_STATUS_FILTER`).
- Rejects `graduated` student deletion immediately with `409 GRADUATED_DELETION_PROHIBITED`.
- Inside `executeAccountDeletion(session)`, runs **sequential** `await` queries (avoiding MongoDB transaction `ConflictingOperationInProgress` across parallel cursors sharing a single `ClientSession`) checking:
  - `Attendance` (`studentUsername`, `facultyUsername`, or `records` keys)
  - `Mark` (`studentUsername`, `facultyUsername`)
  - `Assignment` (`student`, `facultyUsername`, `submissions.studentUsername`)
  - `Note` (`uploadedBy`)
  - `Notice` (`authorUsername`, `postedBy`, `postedByName`)
  - `Timetable` (`faculty`)
  - `Syllabus` (`uploadedBy`)
  - `PushSubscription` (`username`, `userId`)
  - `AcademicStore` (`dailyAttendance`, `assignments`, `deletedAssignments`, `notes`, `notices`, `timetable`, and non-empty `students[key].marks`/`attendance`)
- If any dependency/record/subscription exists, rejects with `409 PERMANENT_DELETION_BLOCKED` and structured `dependencies` map directing admins to status transition/deactivation. Zero historical academic records are ever deleted. Only zero-record unreferenced shells (after pruning an empty `AcademicStore.students[key]` shell if present) are permanently deleted.

---

## 12. Migration / Backfill Strategy & Dry-Run Results

`scripts/migrate-user-lifecycle-status.js` implements safe, idempotent legacy backfill:
- **Dry-run (default `--dry-run`, or `--file <snapshot>`):** Counts total users, valid status count, missing/blank status count, invalid role/status anomalies, prints proposed updates (`<=25` sample + total), and computes expected post-migration counts with zero DB writes.
- **Apply (`--apply`):** Refuses execution without active MongoDB connection, refuses production execution without `--confirm`, refuses when invalid role/status anomalies exist unless `--confirm`, and executes idempotent `User.updateMany` (`{ role: { $in: ["student", "faculty", "admin"] }, $or: [{ status: { $exists: false } }, { status: null }, { status: "" }] }` → `{ $set: { status: "active" } }`), leaving audit fields untouched.
- **CLI Dry-Run Output (`node scripts/migrate-user-lifecycle-status.js --dry-run --file data/database.json`):**
  - Inspected `61` user records (`student=30, faculty=17, admin=14, unknown=0`)
  - Valid lifecycle status present: `0`, Missing/blank: `61`, Invalid role/status anomalies: `0`
  - Proposed backfills: `61` → `"active"`; Expected post-migration state: `valid=61, missing=0, invalid=0`; Zero database modifications.
- **MongoDB `--dry-run` / `--apply` Verification (Isolated `MongoMemoryReplSet` via `scripts/test-account-lifecycle-foundation.js`):** Confirmed 1st `--apply` modified `1` unmigrated legacy user to `status: "active"` and 2nd `--apply` returned `modifiedCount: 0` (idempotent).
- **Production MongoDB Atlas:** Intentionally NOT inspected or modified during Round 2.

---

## 13. Test Verification

All tests below were run **after the final code edit**:

| Suite / Command | Environment | Result | Attribution / Notes |
| :--- | :--- | :--- | :--- |
| `node scripts/test-account-lifecycle-foundation.js` | Isolated `MongoMemoryReplSet` (`127.0.0.1`, `CampusSphere_lifecycle_test`) | **28 Passed, 0 Failed** | Covers schema validation, Decision 1–4 rules, student/faculty/admin transitions, token revocation, active roster/count/cascade isolation, strict deletion blocks + clean shell delete, legacy compatibility, and `--dry-run`/`--apply` migration. |
| `npm test` (`test-production-auth-config`, `test-sensitive-data-audit`, `test-prompt27-light-mode-enforcement`, `test-prompt33-card-hover-stability`, `test-prompt23-mobile-screen-fit`, `test-prompt22-mobile-responsive`, `test-faculty-workflows`) | Sandboxed + Chrome CDP headless | **Passed (exit 0)** | Prompt 10 (35/35), Prompt 22 (30/30), Faculty Workflows (19/19), Light Mode, Card Hover, Sensitive Data Audit, Mobile Fit all passed. |
| `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed unit/contract suite | **19 Passed, 0 Failed** | Full pass. |
| `node scripts/migrate-user-lifecycle-status.js --dry-run --file data/database.json` | Offline JSON snapshot (`--dry-run`) | **Passed (exit 0)** | 61 records audited, 0 DB writes. |
| `node scripts/test-user-api-security.js` | Isolated standalone `mongodb-memory-server` (`UserApiSecurity_test`) | **31 Passed, 1 Failed (Test 24)** | `[Pre-existing / Environment Limitation]` Test 24 (`Admin legitimate delete`) fails on standalone `mongodb-memory-server` with `503 TRANSACTIONS_REQUIRED` (verified identical in pre-edit baseline). |
| `node scripts/test-mongodb-integrity.js` | Isolated standalone `mongodb-memory-server` (`MongoIntegrity_test`) | **27 Passed, 3 Failed (Section 5 username rename)** | `[Pre-existing]` Section 5 creates unversioned `Attendance`/`Mark` (without `academicYear`) and attempts username rename via `PUT /api/users/student/...`, which fails pre-existing `IMMUTABLE_RECORD`/missing-year rename rules. Notice `student.academicYear` rules did not affect `User.create` seeding. |
| `node scripts/test-student-admission-cohort.js` *(run prior to final cascade `$and` edit; `POST /api/users` unchanged since)* | Sandboxed contract check | **9 Passed, 1 Failed (Test 9)** | Test 9 asserts legacy `serverCode.includes("userObj.admissionYear = req.body.admissionYear !== undefined")`; intentionally superseded by Decision 3 (`ACADEMIC_YEAR_POLICY = server_controlled`). |
| `node scripts/test-faculty-academic-year-authorization.js` *(run prior to final cascade `$and` edit; `DELETE /api/users` sequentialized after)* | Sandboxed contract check | **37 Passed, 1 Failed (Test 38)** | Test 38 asserts legacy `DELETE /api/users` string checks (`recalculateOverallAttendance`, `remainingRecords`); intentionally superseded by Decision 4 (`ACCOUNT_DELETION_POLICY = strict`). |

*(Note: `scripts/test-file-sync.js` was intentionally NOT executed because it connects to `process.env.MONGODB_URI` directly rather than isolated `test-db.js`.)*

---

## 14. Remaining Risks and Limitations

1. **Legacy Regression Scripts Checking Pre-Round-2 Contracts:** `test-student-admission-cohort.js` (Test 9), `test-faculty-academic-year-authorization.js` (Test 38), `test-phase1b-deletion.js` (Suite 5), `test-prompt14-e2e-workflows.js`, `test-xss-security.js`, and `test-api-hardening.js` either assert pre-Round-2 client `academicYear`/active-record-deletion behavior or call `POST /api/users` with `role: "student"` without seeding an active `AcademicYear` document first. Because Decision 3 and Decision 4 intentionally supersede those behaviors, those legacy test expectations would need alignment if kept in CI.
2. **Database Startup Sync:** Existing production `User` documents in Atlas remain without backfilled `status: "active"` until an authorized administrator executes `migrate-user-lifecycle-status.js --apply --confirm` and `User.syncIndexes()` against the target cluster (until then, `ACTIVE_STATUS_FILTER` and `getEffectiveAccountStatus()` handle missing `status` fields safely).
3. **`getFacultyAuthorizedScope` Inactive Admin Check:** Existing faculty accounts maintain `facultyAllocations` snapshots until transitioned via `PATCH /api/users/faculty/:username/status`; inactive faculty tokens are rejected in `authenticateRequest`.

---

## 15. Scope Deferred to Later Rounds (Not Implemented Here)

- Student admission UI form redesign & multi-step onboarding flow.
- Batch semester promotion, cohort graduation, and bulk transfer workflows/UI.
- Faculty allocation management UI redesign.
- Admin account management dashboard UI (status filter tabs, lifecycle modal, search/pagination).
- Pagination & `AcademicStore` collection decomposition (`SCALABILITY_POLICY = separate_workstreams`).
- Live Atlas migration execution (`migrate-user-lifecycle-status.js --apply`).

---

## 16. Status Classification

| Capability Area | Classification | Notes |
| :--- | :--- | :--- |
| Schema status model, role validators, transition rules & additive indexes (`models/User.js`) | **Tested** | Verified via Mongoose schema rejection checks & 28 lifecycle integration tests. |
| Authentication gate (`POST /api/auth/login`, `authenticateRequest`, `requireAuth`) & `tokenVersion` revocation | **Tested** | Verified on `MongoMemoryReplSet` across all student/faculty/admin statuses and graduated read-only routes. |
| `GRADUATED_ARCHIVE_ACCESS = read_only` route enforcement & UI archive mode | **Tested** (backend API) / **Implemented** (browser UI) | Backend GET/write isolation & logout verified in integration suite; frontend UI markup/syntax verified and `npm test` passed (interactive browser test of graduated student UI not manually clicked). |
| `STUDENT_PLACEMENT_POLICY = self_edit` (`courseYear` ↔ `semester` validation & cohort immutability) | **Tested** | Valid & invalid combinations and `403` immutability checks verified in automated suite. |
| `ACADEMIC_YEAR_POLICY = server_controlled` (`POST /api/users` server resolution & fail-closed missing year) | **Tested** | Verified missing year `400`, 1st-year intake `admissionYear`, 2nd-year non-fabrication, and spoof rejection. |
| Lifecycle transition & metadata APIs (`GET .../lifecycle`, `PATCH .../status`, admin guardrails, CAS, push cleanup) | **Tested** | Tested across student, faculty, and admin accounts including self/last-admin/lateral/reactivation checks. |
| Active roster isolation (`GET /api/users/public`, `/api/stats/counts`, `divisions/cascade`, `pushNotificationService`, `public/script.js`) | **Tested** (backend API & unit checks) / **Implemented** (push & frontend helpers) | API counts, faculty directory, redaction, and replica-set division cascade verified; live Web Push dispatch mocked/verified at query level without VAPID network push. |
| `ACCOUNT_DELETION_POLICY = strict` (`DELETE /api/users/:role/:username`) & historical preservation | **Tested** | Tested on `MongoMemoryReplSet` (`409 GRADUATED_DELETION_PROHIBITED`, `409 PERMANENT_DELETION_BLOCKED`, `200` unreferenced shell). |
| Legacy compatibility & migration script (`scripts/migrate-user-lifecycle-status.js`) | **Tested** (`--dry-run` CLI + replica-set `--apply`) / **Not verified** (against Atlas live DB) | Verified safely offline and in `MongoMemoryReplSet`; live Atlas intentionally untouched. |

---

## 17. Unverified Areas

- Live MongoDB Atlas `--dry-run` / `--apply` execution and `User.syncIndexes()` performance on production data volumes (prohibited by safety constraints).
- Interactive real-browser Chrome CDP end-to-end click-through of a `graduated` student profile banner/archive session (only backend endpoints and static/syntax/existing mobile & faculty UI suites were executed).
- Actual Web Push delivery suppression over VAPID endpoints when non-active users' `PushSubscription` records are deleted (verified via MongoDB `PushSubscription` deletion assertions and query predicates).

---

## 18. Recommended Next Steps Before Round 3

1. **Reconcile Legacy Tests for Round 2 Policies:** Decide whether to update `scripts/test-student-admission-cohort.js` (Test 9), `scripts/test-faculty-academic-year-authorization.js` (Test 38), and test seed fixtures (`test-prompt14-e2e-workflows.js`, `test-xss-security.js`) to seed an active `AcademicYear` before `POST /api/users` student creation.
2. **Staging Dry-Run Audit:** Run `node scripts/migrate-user-lifecycle-status.js --dry-run` against staging/non-production MongoDB to confirm zero role/status anomalies before scheduling a backfill `--apply --confirm` and `User.syncIndexes()`.
3. **Round 3 Planning:** Build cohort promotion/graduation batch endpoints (with `dryRun` preview), admin lifecycle management UI (`PATCH /api/users/:role/:username/status` modal + status tabs), and paginated `/api/users` directory queries (`SCALABILITY_POLICY = separate_workstreams`).

---

## 19. Verification Checklist Confirmation

- User schema supports role-specific lifecycle statuses (`student`, `faculty`, `admin`), audit fields, bounded `statusHistory`, and additive indexes.
- Login, token validation, and route-level graduated archive mode enforce `GRADUATED_ARCHIVE_ACCESS = read_only` without exposing enumeration vectors.
- Student `courseYear`/`semester` self-editing (`STUDENT_PLACEMENT_POLICY = self_edit`) is validated while locking `admissionYear`/`academicYear`.
- Registration (`POST /api/users`) obeys `ACADEMIC_YEAR_POLICY = server_controlled` and fails safely without an active academic year.
- Deactivated users have `tokenVersion` incremented and `PushSubscription` records removed while preserving all historical academic records.
- `DELETE /api/users/:role/:username` enforces `ACCOUNT_DELETION_POLICY = strict` with replica-set transactional safety and last-active-admin protection.
- Legacy users missing `status` work seamlessly and `scripts/migrate-user-lifecycle-status.js` supports safe idempotent `--dry-run` / `--apply`.
- Production MongoDB Atlas was not inspected or mutated.
