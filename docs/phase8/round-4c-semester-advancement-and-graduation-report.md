# CampusSphere — Phase 8, Round 4C Report
## Student Semester Advancement Requests, Head Admin Bulk Approval & Automatic Graduation

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Canonical Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** 8 — Account Lifecycle and Student Cohort Progression
**Round:** 4C — Controlled Backend Implementation
**Git Baseline:** Branch `main` at commit `9b80b1139a21eb027aefe63eae95dec7581a78a7`
**Date:** 29 November 2026

---

## 1. Executive Verdict

**Verdict: PASS — ROUND 4C BACKEND FOUNDATION IMPLEMENTED AND VERIFIED (`403 / 403` POST-EDIT ASSERTIONS PASSED, `0` FAILED; PRE-EXISTING `test-prompt14` BLOCKER DOCUMENTED WITHOUT SOURCE WORKAROUNDS).**

Round 4C delivers the transaction-safe, idempotent backend engine for student-initiated semester advancement requests (`1st -> 2nd` through `5th -> 6th`, plus `6th -> Graduated`), semester-wise Head Admin batch review and single-action bulk approval (`ProgressionBatch` + `StudentAdvancementRequest`), dynamic `AcademicYear` transition resolution, automatic post-Semester-6 graduation (`active -> graduated` with token/push revocation and read-only archive preservation), strict prohibition of division transfers, and Head Admin graduation reversal (`graduation_correction`) without a mandatory written reason.

---

## 2. Pre-Implementation Inspection Findings

1. **Canonical Root & Git Preservation (`main`, `9b80b1139a21eb027aefe63eae95dec7581a78a7`):** Verified all pre-existing modified (`M`) and untracked (`??`) files from Rounds 1–4B.1 were preserved intact without `git reset` or `git clean`.
2. **Existing Placement & Head Admin Guard ([`models/User.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/User.js), [`services/placementService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/placementService.js)):**
   - `officialPlacement` (`admin_verified`, `admin_approved_student_change`, `legacy_backfill_verified`, `registration_verified`, `legacy_unverified`) and `placementState` (`aligned`, `student_modified_pending_review`, `legacy_verification_required`) were active and authoritative.
   - `placementService.requireHeadAdmin()` and `isDesignatedHeadAdmin()` enforced `HEAD_ADMIN_USERNAMES` server allowlist checks cleanly.
3. **Academic Year Schema ([`models/AcademicYear.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/AcademicYear.js), [`services/academicYearService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/academicYearService.js)):**
   - Partial unique index enforces at most one `status: "active"` document.
   - `semesterConfiguration` stores `{ semester, cycle, courseYear, isOperational, status }` per year; `academicYearService.isTransactionSupported()` accurately distinguishes replica-set transactions from standalone topology.
4. **Ledger, Archive & Revocation Primitives ([`models/StudentLifecycleLedger.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentLifecycleLedger.js), [`models/PushSubscription.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/PushSubscription.js), [`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js)):**
   - `StudentLifecycleLedger` already supported `"semester_advancement"`, `"graduation"`, and `"graduation_correction"` with optional `reason` and strict `APPEND_ONLY_LEDGER` hooks.
   - `server.js` enforced `tokenVersion` checks (`L1037-1045`) and `ARCHIVE_READ_ONLY` (`L1098-1114`).
   - `utils.js` exports `stripHtmlTags`, while `containsDangerousHtml` and `hasMongoOperators` live directly in `server.js`.

---

## 3. Files Created and Modified

### Created Files
1. [`models/StudentAdvancementRequest.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentAdvancementRequest.js) — Bounded request schema with DB-enforced partial unique indexes preventing multiple pending requests per student.
2. [`models/ProgressionBatch.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/ProgressionBatch.js) — Bounded batch metadata, outcome counts, and unique `operationId` idempotency store.
3. [`services/progressionService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/progressionService.js) — Dynamic transition resolution, student request lifecycle, batch preview, transactional/CAS bulk approval, automatic Sem-6 graduation, and graduation correction logic.
4. [`scripts/test-round4c-semester-progression.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-round4c-semester-progression.js) — Isolated `MongoMemoryReplSet` integration suite (31 assertions across 5 test groups).
5. [`docs/phase8/round-4c-semester-advancement-and-graduation-report.md`](file:///c:/Users/Asus/Documents/CampusSphere/docs/phase8/round-4c-semester-advancement-and-graduation-report.md) — This Round 4C deliverable report.

### Modified Files
1. [`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js) — Wired `StudentAdvancementRequest`, `ProgressionBatch`, and `progressionService` (`L31-37`); added `StudentAdvancementRequest` and `ProgressionBatch` index sync to `criticalIndexTargets` (`L1168-1171`); exposed student advancement request routes, Head Admin batch queue/preview/execute/lookup routes, individual-approval lockdown, and Head Admin graduation correction route (`L2831-3206`).

---

## 4. Advancement Request Schema

Defined in [`models/StudentAdvancementRequest.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentAdvancementRequest.js):
- **Core Fields:** `requestId` (unique), `studentId`, `studentUsername`, `currentCourseYear`, `currentSemester`, `currentDivision`, `currentAcademicYear`, `requestedCourseYear`, `requestedNextSemester` (`1st..6th Semester` or `"Graduated"`), `targetAcademicYear`, `isGraduationRequest`, `officialPlacementSource`, `status` (`"pending" | "approved" | "cancelled"`), `createdAt` / `updatedAt`, `processedAt`, `processedBy`, `cancelledAt`, `cancelledBy`, `batchId`. No reason field is collected or required.
- **Uniqueness & Query Indexes:**
  - `{ studentId: 1, status: 1 }` with `unique: true, partialFilterExpression: { status: "pending" }`
  - `{ studentUsername: 1, status: 1 }` with `unique: true, partialFilterExpression: { status: "pending" }`
  - `{ status: 1, currentSemester: 1, createdAt: 1 }`, `{ studentId: 1, createdAt: -1 }`, `{ batchId: 1, studentId: 1 }`.
- **`toSafeJSON(viewerRole)`:** Masks `processedBy` / admin actor identity when serialized for students.

---

## 5. Student Request API Behavior

- **`POST /api/advancement-requests`** (`requireAuth(["student"], { requireActive: true })`):
  - Enforces active status (`ACCOUNT_NOT_ACTIVE` / `ARCHIVE_READ_ONLY`), verified `officialPlacement` (`OFFICIAL_PLACEMENT_UNVERIFIED`), aligned placement state (`PLACEMENT_PENDING_REVIEW`), valid configured transition + operational target semester/academic year, and zero existing pending request (`DUPLICATE_PENDING_ADVANCEMENT_REQUEST` including E11000 concurrent race catch).
  - Always anchors the request to `User.officialPlacement`, ignoring self-edit state cleanly.
  - Rejects mass assignment (`status`, `officialPlacement`, `batchId`, `targetAcademicYear`, etc.), arbitrary `requestedNextSemester` values (`400 INVALID_SEMESTER_TRANSITION`), and any division change attempt (`403 DIVISION_TRANSFER_PROHIBITED`).
  - Zero backlog, CIE marks, attendance, or SGPA/CGPA checks are performed.
- **`GET /api/advancement-requests/my`** (`requireAuth(["student"])`):
  - Permitted for active students and read-only graduated alumni (`requests` sorted newest first). Rejects IDOR query overrides (`?studentUsername=...`, `?studentId=...`) with `403 FORBIDDEN_IDOR`.
- **`GET /api/advancement-requests/:requestId`** (`requireAuth(["student", "admin"])`):
  - Owning student or Admin only (`403 FORBIDDEN` across students).
- **`POST /api/advancement-requests/:requestId/cancel`** (`requireAuth(["student"], { requireActive: true })`):
  - Allows an active owning student to cancel only their own `"pending"` request using CAS.
- **`POST /api/advancement-requests/:requestId/approve` & `PATCH/PUT/DELETE /:requestId`:**
  - Explicitly blocked with `403 INDIVIDUAL_APPROVAL_PROHIBITED` so neither students nor admins can bypass semester-wise bulk approval.

---

## 6. Academic Semester / Year Transition Resolution

Implemented in `progressionService.resolveSemesterTransitionForPlacement(officialPlacement, options)` (`L86-225`):
- **Transition Catalog (`SEMESTER_TRANSITION_MAP`):** Maps `1st->2nd`, `2nd->3rd` (`1st Year -> 2nd Year`), `3rd->4th`, `4th->5th` (`2nd Year -> 3rd Year`), `5th->6th`, and `6th->Graduated` (`3rd Year`, preserves placement and transitions `active -> graduated`).
- **Dynamic Resolution & Fail-Closed Guards:**
  1. Validates current official `(courseYear, semester)` (`User.validateBcaPlacement`) and preserves official division validated via `placementService.validateDivisionForCourseYear()`.
  2. Verifies student's `sourceAcademicYear` exists and is not `archived` (`INVALID_SOURCE_ACADEMIC_YEAR`).
  3. Queries active `AcademicYear` (`status: "active"`): fails closed on `0` active years (`400 ACTIVE_ACADEMIC_YEAR_REQUIRED`) or `> 1` active years (`409 INVALID_ACADEMIC_YEAR_CONFIGURATION`). If an explicit `targetAcademicYear` is provided, requires it to match that active operational year (`409 TARGET_ACADEMIC_YEAR_NOT_ACTIVE`).
  4. Checks chronological `startDate` ordering:
     - **Inter-year promotions (`2nd->3rd`, `4th->5th`):** Requires `targetYearDoc.yearCode !== sourceYearDoc.yearCode` and `targetYear.startDate > sourceYear.startDate`; fails closed with `409 SUCCESSOR_ACADEMIC_YEAR_REQUIRED` if no subsequent active academic year has been activated yet.
     - **Intra-year (`1st->2nd`, `3rd->4th`, `5th->6th`) & `6th->Graduated`:** Permits same active year (`targetYear.startDate >= sourceYear.startDate`).
  5. Verifies target operational semester via `AcademicYear.semesterConfiguration` (`isOperational === true && status === "active"` — `6th Semester` for graduation batch, `targetSemester` for advancement batches). Fails closed (`409 TARGET_SEMESTER_NOT_OPERATIONAL`) whenever the target semester is still `upcoming` or disabled.
  - Zero hardcoded academic years (`2026–27`, etc.) and zero automatic `AcademicYear` / `AcademicStore` creation.

---

## 7. Head Admin Batch Preview Behavior

- **`GET /api/admin/progression/requests/pending`** & **`GET/POST /api/admin/progression/batches/preview`**:
  - Gated strictly by `requireAuth(["admin"], { requireActive: true })` and `placementService.requireHeadAdmin()`. Regular Admins and Students fail closed (`403 HEAD_ADMIN_REQUIRED` / `403`).
  - Re-evaluates every `"pending"` request against the live `User` document and current `AcademicYear` configuration using `evaluateRequestForBatch()` without writing anything to the database.
  - Returns `currentSemester`, `targetSemester`, `targetCourseYear`, `targetAcademicYear`, `isGraduationBatch`, `pendingCount`, `eligibleCount`, `excludedCount`, `eligibleStudents`, `invalidRequests`, `placementConflicts` (students with `student_modified_pending_review`), and `excludedStudents` (lifecycle/placement/config exclusions).
  - Blocks division-transfer payload fields (`403 DIVISION_TRANSFER_PROHIBITED`).

---

## 8. Bulk Approval Transaction & Idempotency Design

Executed via `POST /api/admin/progression/batches/execute` -> `progressionService.executeSemesterAdvancementBatch`:
1. **Replica-Set Transaction Requirement:** Checks `academicYearService.isTransactionSupported()` upfront; standalone topologies fail closed with `503 TRANSACTIONS_REQUIRED`.
2. **Same-Process Barrier & MongoDB TX:** Runs inside `academicYearService.runWithYearMutationGuard()` and `session.withTransaction(...)` (all session queries execute sequentially to prevent `ConflictingOperationInProgress`). Resetting `txOutcome = null` on each TX callback guarantees safe retry behavior.
3. **Strict `operationId` Idempotency:** Unique index on `ProgressionBatch.operationId`. Pre-TX, in-TX, and `11000` race checks return `{ idempotentReplay: true, batch }` cleanly for repeated requests with zero duplicate student updates or ledger writes (`409 OPERATION_ID_MISMATCH` if reused for a different `sourceSemester`).
4. **Concurrent Multi-Batch Serialization & CAS:**
   - Every eligible request is claimed with `{ _id, status: "pending" }`.
   - Every eligible student is updated with `{ _id, role: "student", ...ACTIVE_STATUS_FILTER, placementState: "aligned", __v: expectedVersion }`.
   - Concurrent batch approvals for the same semester abort cleanly on MongoDB `WriteConflict` / CAS miss and observe `0` remaining pending requests (`409 NO_PENDING_REQUESTS`), ensuring at most one batch succeeds.
5. **Consistency & Preserved Invariants:** Both `User.officialPlacement` (`source: "admin_verified"`, `updatedBy: headAdmin.username`) and editable placement (`courseYear`, `semester`, `division`, `academicYear`) advance together (`placementState: "aligned"`). Original `admissionYear` and `division` are strictly preserved untouched. Any error inside the TX aborts atomically with zero partial mutations.
6. **Batch Inspection Endpoints:** `GET /api/admin/progression/batches` and `GET /api/admin/progression/batches/:batchId` allow Head Admins to inspect executed batch summaries.

---

## 9. Automatic Graduation Behavior

When the Head Admin approves the `"6th Semester"` batch inside `executeSemesterAdvancementBatch`:
- Valid pending `"6th Semester"` students automatically transition `status: "active" -> "graduated"` inside the same transaction with no separate graduation approval endpoint or SGPA/exam checks:
  1. Preserves `officialPlacement` (`3rd Year`, `6th Semester`, `division`, `academicYear`) and original `admissionYear`.
  2. Sets `exitAcademicYear` to resolved `targetAcademicYear`, `statusChangedAt`, `statusChangedBy = headAdmin.username`, `statusReason = "Automatic graduation upon approved Semester 6 progression"`, and pushes bounded `statusHistory` (`$slice: -25`).
  3. Increments `tokenVersion` (`$inc: { tokenVersion: 1, __v: 1 }`), immediately invalidating active writable JWTs (`401`).
  4. Deletes all student `PushSubscription` documents inside the transaction.
  5. Inserts `"graduation"` event into `StudentLifecycleLedger` with Head Admin actor and timestamp.
  6. Preserves existing graduated read-only archive enforcement (`archiveReadOnly: true` login, GET allowed, writes blocked with `403 ARCHIVE_READ_ONLY`, historical `Attendance`/`Mark`/`Assignment` intact).

---

## 10. Graduation Correction Behavior

Implemented via `POST /api/users/student/:username/graduation-correction` -> `progressionService.correctStudentGraduation`:
- Protected by `requireAuth(["admin"], { requireActive: true })` and `placementService.requireHeadAdmin()`.
- Requires `confirmCorrection: true` (`400 GRADUATION_CORRECTION_CONFIRMATION_REQUIRED`); rejects arbitrary `status`, `division`, `semester`, `courseYear`, `academicYear`, or `admissionYear` parameters (`403 FORBIDDEN_GRADUATION_CORRECTION_FIELD`).
- **Reason Optional:** Works with empty or omitted `reason` while still sanitizing optional text.
- **Verified Placement Prerequisite:** Requires existing verified `officialPlacement` (`hasVerifiedOfficialPlacement` + `validatePlacementCandidate`); rejects unverified/missing/corrupted placements (`409 GRADUATION_CORRECTION_PLACEMENT_BLOCKED`) rather than inventing semester placement.
- **Atomic CAS & Session Revocation:** Runs inside replica-set TX (`503 TRANSACTIONS_REQUIRED` if unsupported) matching `{ _id, role: "student", status: "graduated", __v }`; restores `status: "active"`, clears `exitAcademicYear`, aligns editable placement to verified `officialPlacement` (preserving `admissionYear`), increments `tokenVersion` (revoking `archiveReadOnly` JWTs), and appends a `"graduation_correction"` ledger event recording `actorUsername` and `eventAt` without altering original `"graduation"` ledger records or historical attendance/marks. Repeated calls fail with `409 STUDENT_NOT_GRADUATED`.

---

## 11. Lifecycle Ledger Integration

Reuses [`models/StudentLifecycleLedger.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentLifecycleLedger.js) unmodified:
- Records `"semester_advancement"` (with `previousPlacement`, `newPlacement`, `previousStatus: "active"`, `newStatus: "active"`, `actorRole: "head_admin"`, `operationRef: batchId`, empty `reason`).
- Records `"graduation"` (with `previousStatus: "active"`, `newStatus: "graduated"`, `operationRef: batchId`, `actorRole: "head_admin"`).
- Records `"graduation_correction"` (with `previousStatus: "graduated"`, `newStatus: "active"`, optional `reason`, `actorUsername`, `eventAt`, `operationRef`).
- Idempotent batch replays and rejected duplicate corrections create zero duplicate ledger entries. Ledger immutability (`APPEND_ONLY_LEDGER`) remains intact.

---

## 12. Security and Authorization Findings

- Verified strict RBAC isolation: Regular Admins (`HEAD_ADMIN_REQUIRED`) and Students (`FORBIDDEN_ADMIN_ONLY`) cannot call pending grouped queues, batch preview, batch execute, batch inspection, or graduation correction (`403`).
- Verified student IDOR lockdown on `/api/advancement-requests/my` (`?studentUsername`/`?studentId` blocked with `403`), `/api/advancement-requests/:requestId` (`403` across students), `/api/advancement-requests/:requestId/cancel` (`403`), and `/approve` / `PATCH` individual-approval bypasses (`403`).
- Verified Mongo operator filtering (`hasMongoOperators`) and HTML/XSS tag checks on all request payloads.
- Verified `HEAD_ADMIN_USERNAMES` remains strictly out-of-band env config with no user-editable boolean.

---

## 13. Test Commands and Actual Results (All Executed After Final Edit)

| Suite / Command | Environment / Attribution | Observed Output | Result |
|---|---|---|---|
| `node scripts/test-round4c-semester-progression.js` | `MongoMemoryReplSet` (`BypassSandbox: true`; sandboxed run hit expected `EACCES 127.0.0.1:59387` loopback guard) | `31 Passed, 0 Failed` | **PASS (`31/31`)** |
| `node scripts/test-round4b-official-placement-foundation.js` | `MongoMemoryReplSet` (`BypassSandbox: true`) | `17 Passed, 0 Failed` | **PASS (`17/17`)** |
| `node scripts/test-account-lifecycle-foundation.js` | `MongoMemoryReplSet` (`BypassSandbox: true`) | `28 Passed, 0 Failed` | **PASS (`28/28`)** |
| `node scripts/test-student-admission-registration.js` | `MongoMemoryReplSet` (`BypassSandbox: true`) | `22 Passed, 0 Failed` | **PASS (`22/22`)** |
| `node scripts/test-user-api-security.js` | `MongoMemoryReplSet` (`BypassSandbox: true`) | `32 Passed, 0 Failed` | **PASS (`32/32`)** |
| `node scripts/test-attendance-fallback-integration.js` | `MongoMemoryServer` (`BypassSandbox: true`) | `12 Passed, 0 Failed` | **PASS (`12/12`)** |
| `npm test` (Auth Config `35/35`, Non-Destructive Audit `62/62`, Light Mode `19/19`, Card Hover `29/29`, Mobile Fit `25/25`, Mobile Responsive `30/30`, Faculty Workflows `19/19`) | Sandboxed (`BypassSandbox: false`) | `219 Passed, 0 Failed` | **PASS (`219/219`)** |
| `node scripts/test-student-admission-cohort.js` | Sandboxed (`BypassSandbox: false`) | `10 Passed, 0 Failed` | **PASS (`10/10`)** |
| `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed (`BypassSandbox: false`) | `19 Passed, 0 Failed` | **PASS (`19/19`)** |
| `node scripts/test-attendance-fallback-isolation.js` | Sandboxed (`BypassSandbox: false`) | `13 Passed, 0 Failed` | **PASS (`13/13`)** |

**Combined Post-Edit Total Verified:** **403 Passed, 0 Failed**.

---

## 14. Existing E2E Fixture Issue Inspection (`scripts/test-prompt14-e2e-workflows.js`)

Inspected [`scripts/test-prompt14-e2e-workflows.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-prompt14-e2e-workflows.js) and [`scripts/lib/test-db.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/lib/test-db.js):
- **Finding (`[Pre-existing]` Blocker — Left Untouched per Scope Rules):**
  1. `test-prompt14-e2e-workflows.js` (`L107`) boots `setupTestDb("Prompt14_test")` on an empty standalone `MongoMemoryServer` with zero `AcademicYear` documents, triggering Round 3's fail-closed `400 ACTIVE_ACADEMIC_YEAR_REQUIRED` guard on Part 2 student registration.
  2. Resolving only the missing `AcademicYear` seed does **not** make `Prompt14` standalone-clean because Part 7 (`L612-625`) executes `DELETE /api/users/student/...`, which fails closed (`503 TRANSACTIONS_REQUIRED`) on standalone `MongoMemoryServer` (shared across 14 other tests in `scripts/lib/test-db.js`), and Part 4/5 academic sync payloads use `"Division A"` while canonical registration normalizes students to `"Div A"`.
- **Action Taken:** Per Section 13 instructions, neither the production `ACTIVE_ACADEMIC_YEAR_REQUIRED` guard nor shared `test-db.js` / legacy `test-prompt14-e2e-workflows.js` were modified; the exact blocker is documented for a dedicated E2E test-harness modernization task.

---

## 15. Git Change Summary

- **Branch & Commit:** `main` at `9b80b1139a21eb027aefe63eae95dec7581a78a7`.
- **Added (`??`) in Round 4C:**
  - `models/StudentAdvancementRequest.js`
  - `models/ProgressionBatch.js`
  - `services/progressionService.js`
  - `scripts/test-round4c-semester-progression.js`
  - `docs/phase8/round-4c-semester-advancement-and-graduation-report.md`
- **Modified (`M`) in Round 4C:**
  - `server.js`
- All pre-existing uncommitted and untracked files from prior rounds were preserved cleanly with zero throwaway files remaining.

---

## 16. Production Database Safety Confirmation

Zero production MongoDB Atlas connections, zero production schema updates or index drops, zero production user writes, and zero production migrations occurred during Round 4C. All tests ran exclusively against isolated disposable in-memory `MongoMemoryReplSet` / `MongoMemoryServer` test databases.

---

## 17. Remaining Limitations

1. **No Round 4D UI Implemented (Intentional Scope Boundary):** Student UI controls for submitting/viewing advancement requests and Head Admin UI controls for grouped pending queue, batch preview/bulk approval, and graduation reversal remain intentionally unimplemented until Round 4D.
2. **Transfer-Out, Withdrawal & Division-Transfer Workflows:** Explicitly excluded by Round 4C scope (and division transfers remain permanently prohibited for current/upcoming semesters per institutional rule).
3. **`test-prompt14-e2e-workflows.js` Harness Upgrade:** Still requires switching off standalone `setupTestDb` to replica-set `MongoMemoryReplSet` plus seeding active `AcademicYear` / `AcademicStore`.

---

## 18. Exact Recommended Next Round

**Proceed to Round 4D: Student Advancement Request UI, Head Admin Bulk Progression & Graduation Management Console, and Interactive Browser QA.**
Round 4D should connect `public/script.js` and `public/index.html` cleanly to the verified Round 4C APIs (`/api/advancement-requests/*`, `/api/admin/progression/*`, and `/api/users/student/:username/graduation-correction`) preserving light mode, Sora + DM Sans typography, existing design tokens, and responsive viewports (`1440px` -> `360px`).
