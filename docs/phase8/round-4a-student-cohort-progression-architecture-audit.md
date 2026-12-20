# CampusSphere — Round 4A: Student Cohort Progression & Lifecycle Architecture Audit

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** Dynamic User Population & Account Lifecycle
**Round:** 4A — Student Cohort Progression & Lifecycle Architecture Audit
**Mode:** STRICT READ-ONLY AUDIT / ARCHITECTURE DESIGN (Zero source code, schema, test, or database modifications)
**Date:** 28 November 2026

---

## 1. Executive Verdict

**Verdict: FOUNDATIONAL LIFECYCLE & YEAR ISOLATION ARE SOLID; PROGRESSION ENGINE, OFFICIAL PLACEMENT SEPARATION & ADMIN UI REMAIN UNIMPLEMENTED (BLOCKED FOR IMPLEMENTATION PENDING 9 INSTITUTIONAL DECISIONS IN SECTION 13).**

CampusSphere's Round 1–3 architecture has cleanly established per-account `status` enforcement (`models/User.js`), server-authoritative intake (`POST /api/users`), single-account lifecycle transitions (`PATCH /api/users/:role/:username/status`), read-only `graduated` archive enforcement (`requireAuth`), year-scoped `Mark` / `Attendance` / `Assignment` persistence, and strict decoupling between `AcademicYear` transitions and student records (`services/academicYearService.js`).

However, inspecting the active codebase confirms **six structural gaps** that prevent safe multi-year student cohort progression today:
1. **No Separation Between Editable Placement and Official Cohort Placement:** `models/User.js` stores a single mutable `courseYear`, `semester`, and `division`. Because `STUDENT_PLACEMENT_POLICY = self_edit` lets active students update these fields via `PUT /api/users/student/:username`, self-reported placement overwrites the exact fields read by rosters and future batch selectors.
2. **Zero Progression, Transfer, Withdrawal, or Graduation Batch Workflows:** No endpoints or services exist for `Sem 1→2`..`5→6` advancement preview/execution, year-to-year cohort promotion, division transfer auditing, transfer-in cohort verification, structured withdrawal, or batch graduation approval.
3. **Zero Admin Lifecycle Management UI:** `pages.students()` (`public/script.js:10648-10676`) currently renders only `+ Register Student`, `Refresh List`, search, a passive status badge, and `Remove` (`DELETE`). Admins have **no UI** to filter non-active/graduated students cleanly, inspect `GET /api/users/:role/:username/lifecycle`, invoke `PATCH /api/users/:role/:username/status`, transfer divisions, or run progression previews.
4. **Bounded Single-Account Audit vs. Multi-Year Audit Retention:** `User.statusHistory` is strictly capped at 25 status transitions (`$slice: -25`), and `PUT /api/users/:role/:username` leaves zero audit history for division/semester/year changes. Batch progression, official placement overrides, and division transfers require an external append-only audit/batch ledger without unbounded embedded arrays.
5. **Startup Index Synchronization Gap for `User`:** `initDatabase()` (`server.js:1155-1160`) synchronizes indexes on `Attendance`, `AcademicYear`, `Timetable`, and `Mark`, omitting `User.syncIndexes()`.
6. **Unresolved Institutional Academic Policies:** Promotion, backlog handling, mid-year division transfer permission, graduation evidence, and placement dispute rules require explicit institutional confirmation before implementation.

---

## 2. Current Implementation Findings

### 2.1 Existing Authoritative Policy Enforcement (`VERIFIED` in active code)
| Policy | Current Enforcement Verified |
| :--- | :--- |
| **`GRADUATED_ARCHIVE_ACCESS = read_only`** | `server.js:3102-3119` issues `archiveReadOnly: true` tokens on login; `server.js:1040-1052` permits session validation; `server.js:1090-1106` blocks non-GET/HEAD writes (except `POST /api/auth/logout` at `L3137`) with `403 ARCHIVE_READ_ONLY`. Frontend (`public/script.js`) displays read-only alumni banner and disables edits. |
| **`STUDENT_PLACEMENT_POLICY = self_edit`** | `server.js:2431-2495` permits active students (`role === "student"`) to edit `courseYear`, `semester` (validated via `User.validateBcaPlacement` at `models/User.js:122-145`), and `division` while rejecting `admissionYear` (`403 ACADEMIC_COHORT_IMMUTABLE`) and `academicYear` (`403 ACADEMIC_YEAR_IMMUTABLE`). |
| **`ACADEMIC_YEAR_POLICY = server_controlled`** | `server.js:1808-1855` resolves operational `academicYear` strictly from `academicYearService.getActiveAcademicYear()`; assigns `admissionYear = activeYearDoc.yearCode` exclusively for `1st Year` intake (`""` for 2nd/3rd Year without fabricating); ignores client tampering. |
| **`ACCOUNT_DELETION_POLICY = strict`** | `server.js:2757-3007` blocks `graduated` deletion (`409 GRADUATED_DELETION_PROHIBITED`), requires replica-set transactions (`503 TRANSACTIONS_REQUIRED`), sequentially scans `Attendance`, `Mark`, `Assignment`, `Note`, `Notice`, `Timetable`, `Syllabus`, `PushSubscription`, and `AcademicStore`, rejecting deletion (`409 PERMANENT_DELETION_BLOCKED`) whenever references exist. |
| **`SCALABILITY_POLICY = separate_workstreams`** | `GET /api/users/counts` & `GET /api/stats/counts` (`server.js:1458-1495`) use dynamic database `countDocuments` queries with `ACTIVE_STATUS_FILTER` (zero hardcoded population limits). Pagination and `AcademicStore` decomposition remain isolated from lifecycle scope. |

### 2.2 Academic Year Lifecycle Decoupling (`VERIFIED`)
- `models/AcademicYear.js` defines `yearCode`, `title`, `startDate`, `endDate`, `status` (`"upcoming" | "active" | "completed" | "archived"` with unique partial index `{ status: 1 }` for `"active"`), `activeCycle` (`"odd" | "even" | "both" | "custom"`), `semesterConfiguration` (per-semester `isOperational` & `status`), and monotonic `mutationEpoch`.
- `services/academicYearService.js` enforces writer-preference same-process locking (`runWithLifecycleTransition` / `runWithYearMutationGuard`), MongoDB transactions (replica sets) or CAS + compensating rollback (standalone), and updates **only** `AcademicYear` + `AcademicStore.activeAcademicYear`. **Activating or completing an academic year does NOT automatically promote, alter, or graduate any student.**

### 2.3 Historical Academic Record Collections (`VERIFIED`)
| Collection / Model | Key Identity & Year Scoping | Behavior Under Placement Change / Transfer / Promotion |
| :--- | :--- | :--- |
| **`Mark` (`models/Mark.js:146-164`)** | Keyed by `markId = ${academicYear}_${studentUsername}_${subject}`; unique index `{ academicYear: 1, studentUsername: 1, subject: 1 }`; does **not** store `division`. | Marks remain intact across division transfers and isolated per `academicYear` across multi-year promotions. |
| **`Attendance` (`models/Attendance.js:9-107`)** | Stores `academicYear`, `subject`, `division`, `semester`, `courseYear`, `records` map (`studentUsername -> status`), plus `studentUsername`. | `GET /api/attendance` (`server.js:5212-5259`) queries students by `studentUsername` or `records.<username>` + `academicYear`, preserving marked logs regardless of subsequent division change. Caveat in fallback `GET /api/academic/data` (`server.js:6339-6348`): unmarked general session entries filter on current `req.user.division` and `req.user.semester`, though rows containing `records[username]` pass regardless. |
| **`Assignment` (`models/Assignment.js:15-119`)** | Stores `academicYear`, `semester`, `targetDivision`, `student` (`"all"` or username), `submissions[]` (`studentUsername`). | Personal assignments match `studentUsername` + `academicYear`. `"all"` broadcasts filter by current `req.user.division` (`server.js:6321-6326`). |
| **`Note` (`models/Note.js:10-83`)** | Stores `academicYear`, `subject`, `division`. No `semester` field on `Note` schema itself (inferred via subject). | Student access filters on current `req.user.division` and `academicYear` (`server.js:6330-6335`). |
| **`Notice` (`models/Notice.js:9-106`)** | Stores `academicYear`, `targetRole`, `targetDivision`, `targetSemester`. | Student filtering checks current `req.user.division`, `req.user.semester`, and `academicYear` (`server.js:6300-6311`). |
| **`Timetable` (`models/Timetable.js:76-103`)** | Scoped by `academicYear`, `semester`, `division`. | Active student view matches current `semester`/`division`/`academicYear`. |

### 2.4 Data Synchronization & Push Services (`VERIFIED`)
- `services/fileSyncService.js` (`L61-129`): `sanitizeUserForExport` exports synthetic names/emails while preserving `status`, `exitAcademicYear`, `academicYear`, `admissionYear`, `courseYear`, `semester`, and `division`, while explicitly stripping `statusReason`, `statusHistory`, and `statusChangedBy`.
- `services/pushNotificationService.js` (`L351, 420, 503-519`): Restricts notifications exclusively to active users via `User.ACTIVE_STATUS_FILTER`. Non-active and graduated users also have `PushSubscription` records deleted upon status transition (`server.js:2728-2737`).

---

## 3. Existing Lifecycle API Assessment

| Endpoint | Auth & Method | Capabilities | Gaps for Round 4 Progression |
| :--- | :--- | :--- | :--- |
| `GET /api/users/public` | Optional auth | Admin gets `?status=active|archived|all|<status>`, `.limit(500)`. Faculty gets active students/peers (redacted). Student gets self only. | Fixed `.limit(500)` truncation without `sort`, total count, or filter by `academicYear` / `admissionYear` / `courseYear` / `semester` / `placementConflict`. |
| `PUT /api/users/:role/:username` (`server.js:1871-2526`) | Owner or Admin | Active student self-edits `courseYear`, `semester`, `division`, profile fields. Admin can edit `admissionYear` & `academicYear`. Blocks status tampering (`403`/`400 USE_LIFECYCLE_ENDPOINT`). | **No separation between student-edited vs. official placement**; division changes are unvalidated against `AcademicStore.divisions[courseYear]` and completely unaudited; `admissionYear`/`academicYear` admin corrections produce zero audit trail. |
| `GET /api/users/:role/:username/lifecycle` (`server.js:2528-2574`) | Admin only | Returns `status`, `statusChangedAt`, `statusChangedBy`, `statusReason`, `exitAcademicYear`, `statusHistory`, `allowedNextStatuses`, `requiresReactivationConfirmation`. | Unused by any Admin UI control today; returns no cohort/progression/placement-divergence metadata. |
| `PATCH /api/users/:role/:username/status` (`server.js:2576-2755`) | Admin only, rate-limited | Atomic CAS per-user transition across `ALLOWED_TRANSITIONS`, mandatory `reason`, auto/explicit `exitAcademicYear` on terminal transitions, `$inc tokenVersion`, `$slice: -25` `statusHistory`, revokes push subscriptions, blocks last/self admin deactivation. | Single-user only; lacks `effectiveDate`, lacks `withdrawalType` (`voluntary`/`administrative`), lacks `transferDestination`/cohort metadata, lacks batch execution/idempotency, and cannot perform placement updates atomically alongside graduation/promotion. |
| `DELETE /api/users/:role/:username` (`server.js:2757-3007`) | Admin only | Hard-deletes only zero-dependency non-graduated shell accounts inside TX. | Appropriately restricted (`strict`); must remain never used for exits/graduations. |
| `POST /api/academic/divisions/cascade` (`server.js:8654+`) | Admin only | Adds/renames/deletes division labels across active `AcademicYear` scope (`ACTIVE_STATUS_FILTER` preserves historical divisions on departed students). | Handles structural division catalog renames, **not** individual/batch student transfers between divisions. |

---

## 4. Data-Model Gap Analysis (`models/User.js` & New Supporting Models)

### 4.1 Current `User` Fields vs. Progression Requirements
| Concept | Current `User` Field(s) | Gap Identified |
| :--- | :--- | :--- |
| **Student-Editable Placement** | `courseYear`, `semester`, `division` | Shared with official rosters; any student self-edit directly alters operational UI & roster visibility (`getStudentsForSubject`). |
| **Official Institutional Placement** | *None* | No server/admin-approved `officialCourseYear`, `officialSemester`, `officialDivision`, `officialAcademicYear`, or approval metadata (`officialPlacementUpdatedAt`, `officialPlacementUpdatedBy`). |
| **Placement Conflict Flag** | *None* | No stored or derived indicator flagging when student-edited `(courseYear, semester, division)` differs from official institutional placement. |
| **Admission Cohort & Lateral Entry** | `admissionYear` (`""` for 2nd/3rd yr signup) | Needs `cohortEntryType` (`"direct_first_year" | "transfer_in" | "re_admitted" | "legacy_unverified"`) and optional `transferInDetails` (`previousInstitution`, `verifiedThroughSemester`, `verifiedBy`, `verifiedAt`) so 2nd/3rd year transfer-in admissions are cleanly distinguished from legacy unverified records. |
| **Exit / Withdrawal / Graduation Metadata** | `status`, `exitAcademicYear`, `statusChangedAt`, `statusChangedBy`, `statusReason` | Missing explicit `exitEffectiveDate` (`Date`, distinct from entry timestamp `statusChangedAt`), `exitReasonCategory` (e.g., voluntary vs. administrative withdrawal, transfer-out institution/TC reference), and `graduationMetadata` (`graduatedCohortYear`, `approvedBy`, `batchId`). |
| **Multi-Year Progression Audit Trail** | `statusHistory` (`<= 25` entries, status changes only) | `statusHistory` only tracks lifecycle `status` transitions (`active -> graduated`), NOT semester `1->2`, year `1st->2nd`, division transfers, or placement reconciliations. Keeping all progression events inside an embedded array risks hitting bounds or dropping history if sliced. |

### 4.2 Recommended Additive Collections (No Unbounded Embedded Arrays, No `AcademicStore` Bloat)
1. **Additive Fields on `User` (bounded scalars/subobject only):**
   - `officialPlacement`: `{ courseYear, semester, division, academicYear, updatedAt, updatedBy, source }` (`source`: `"registration" | "admin_promotion" | "admin_advancement" | "admin_transfer" | "admin_reconciliation" | "backfill"`).
   - `placementState`: `{ type: String, enum: ["aligned", "student_modified_pending_review"], default: "aligned" }` (recomputed on `PUT` self-edit and reset on official admin sync).
   - `cohortEntryType`: `"direct_intake" | "transfer_in" | "legacy_backfill"`.
   - `exitEffectiveDate`: `Date` (nullable), `withdrawalCategory`: `"" | "voluntary" | "administrative"`, `transferOutDetails`: `{ destinationInstitution, referenceNo, effectiveDate }` (tiny fixed object).
   - `graduationRecord`: `{ exitAcademicYear, effectiveDate, approvedBy, approvedAt, batchId }` (tiny fixed object).
2. **New Collection `CohortProgressionBatch` (Batch Idempotency & Summary Ledger):**
   - Tracks `{ batchId, idempotencyKey (unique), operationType ("semester_advance" | "year_promote" | "batch_graduate" | "batch_transfer"), sourceAcademicYear, targetAcademicYear, criteria, status ("previewed" | "executing" | "completed" | "partial_failed" | "rolled_back"), previewHash, executedBy, executedAt, counts: { eligible, approved, skipped, conflicted, succeeded, failed }, reason }`.
3. **New Collection `StudentLifecycleLedger` (Append-Only Academic Progression & Transfer Audit Trail):**
   - One small indexed document per milestone (`{ studentId, studentUsername, role, eventType ("admission" | "semester_advancement" | "cohort_promotion" | "division_transfer" | "transfer_in" | "transfer_out" | "withdrawal" | "graduation" | "reactivation" | "placement_reconciliation" | "cohort_correction"), fromState, toState, academicYear, effectiveDate, reason, actorUsername, batchId, createdAt }`).
   - Indexed on `{ studentUsername: 1, createdAt: -1 }`, `{ batchId: 1 }`, `{ academicYear: 1, eventType: 1 }`. **Eliminates unbounded array growth on `User` and `AcademicStore`.**

---

## 5. Editable Placement vs. Official Institutional Placement Analysis

### How `self_edit` Currently Interacts with the System
- `PUT /api/users/student/:username` (`server.js:2455-2484`) lets any active student change their own `courseYear` (`1st Year`–`3rd Year`), `semester` (`1st`–`6th`), and `division`.
- Immediately upon save, faculty attendance/marks rosters (`getStudentsForSubject` in `public/script.js:167-175`) and student notices/timetable views use the student-edited `courseYear`, `semester`, and `division`.
- **Risk for Round 4:** If a 1st-Year (`2nd Semester`) student self-edits their profile to `"2nd Year" / "3rd Semester"` before official progression (or edits downward), a promotion engine reading only `user.courseYear`/`user.semester` would either skip them (`2nd Year` already?), falsely promote them from `2nd Year -> 3rd Year` (double-jumping!), or silently validate an unapproved advance.

### Proposed Safe Separation (Preserving `STUDENT_PLACEMENT_POLICY = self_edit`)
1. **Student Self-Edit Channel Preserved (`courseYear`, `semester`, `division`):**
   - Active students continue using `PUT /api/users/student/:username` identically (`self_edit` policy preserved, existing Round 2 tests continue passing without breaking changes).
   - Server blocks (`403 FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION`) any non-admin request attempting to write `officialPlacement`, `placementState`, `admissionYear`, `academicYear`, or `cohortEntryType`.
   - When a student's `PUT` changes `(courseYear, semester, division)` away from `officialPlacement`, the server automatically marks `placementState = "student_modified_pending_review"` and writes a `self_edit_divergence` audit note (or stores previous official state untouched in `officialPlacement`).
2. **Official Institutional Channel (Admin-Controlled Progression):**
   - All Round 4 batch previews, eligibility calculations, promotions, graduations, and official student counts by batch evaluate **`User.officialPlacement`** (with a legacy migration fallback to `User.courseYear`/`User.semester` ONLY for pre-Round 4 records flagged `officialPlacement.source = "legacy_backfill"` until verified).
   - Whenever `placementState === "student_modified_pending_review"`, the student appears under an explicit **"Placement Conflict / Requires Reconciliation"** bucket in Admin previews and cannot be batch-promoted blindly.
   - Admin reconciliation actions (explicitly audited in `StudentLifecycleLedger`):
     - **Accept Student Self-Edit into Official Record:** updates `officialPlacement` to match current `(courseYear, semester, division)` with reason.
     - **Enforce Official Placement:** resets operational `(courseYear, semester, division)` back to `officialPlacement`, setting `placementState = "aligned"`.
   - Upon an approved official progression (`Sem 1→2`, `1st→2nd Year`, etc.), both `officialPlacement` **and** student operational `(courseYear, semester, division, academicYear)` are updated atomically in the transaction and `placementState` resets to `"aligned"`.

---

## 6. Semester Advancement Architecture

### Scope
Supports intra-year and inter-year transitions across all 6 NEP BCA semesters (`1→2`, `2→3`, `3→4`, `4→5`, `5→6`). Note that even transitions (`1→2`, `3→4`, `5→6`) typically occur within the **same `AcademicYear`** (transitioning from `odd` cycle to `even` cycle via `AcademicYear.semesterConfiguration`), whereas odd transitions (`2→3`, `4→5`) coincide with progression into a **new `AcademicYear`** (`courseYear` increment + `yearCode` change).

### 5-State Student Progression Classification Model
A preview query never assumes blanket pass/eligibility; it classifies each student in scope into one of five explicit buckets:
1. **`eligible`:** Active status, `officialPlacement` matches source semester, target academic year & target semester `isOperational`/configured cleanly, zero placement conflicts, and meets configured institutional criteria (configurable once Institution answers Decisions #1–#2).
2. **`awaiting_review`:** Active student requiring manual academic/administrative review (e.g., missing internal/exam evaluation records, attendance below configured threshold if enabled, or incomplete backlog clearance once policy confirmed).
3. **`not_approved` (Held / Detained):** Explicitly marked `hold` / `not_approved` by admin (or failing mandatory institutional criteria); stays in source `courseYear`/`semester` (or repeats under new operational `academicYear` per institutional rule).
4. **`exception`:** Exceptional academic circumstance (e.g., medical condonation, lateral entry credit transfer review, disciplinary `suspended` hold, incomplete 1st-year `admissionYear` metadata). Requires individual admin override with written reason.
5. **`conflict`:** `placementState === "student_modified_pending_review"` (student self-edited `semester`/`courseYear`/`division` diverges from `officialPlacement`). **Blocked from bulk execution** until admin chooses a reconciliation action (`Enforce Official` or `Accept Self-Edit`).

### Workflow Design
1. **Context Validation:** Verify target `AcademicYear` exists and target semester is configured cleanly in `semesterConfiguration` (`models/AcademicYear.js:165-171`).
2. **Preview (`POST /api/admin/progression/semesters/preview`):** Read-only aggregation over `User` matching `{ role: "student", ...ACTIVE_STATUS_FILTER, "officialPlacement.semester": sourceSemester, "officialPlacement.academicYear": sourceAcademicYear }`, cross-checking `Mark`/`Attendance` completeness (if configured) and `placementState`. Returns categorized rosters + cryptographic `previewHash` + summary counts.
3. **Approval & Execution (`POST /api/admin/progression/semesters/execute`):** Admin supplies `idempotencyKey`, `previewHash`, `sourceAcademicYear`, `targetAcademicYear`, `sourceSemester`, `targetSemester`, explicit list of approved student IDs (`approvedStudentIds`), explicit per-student exception overrides (`overrideDecisions` with reason), and `reason`.
   - Rejects stale previews (`409 STALE_PREVIEW`) if underlying user epochs/placements changed since preview!
   - Executes inside MongoDB transaction (or strict fail-closed `503 TRANSACTIONS_REQUIRED` guard matching `DELETE` pattern).
   - Preserves `admissionYear` strictly untouched (`immutable`).
   - Records `CohortProgressionBatch` + `StudentLifecycleLedger` rows atomically.

---

## 7. Cohort Promotion Architecture (Year-to-Year & 3rd-Year Completion)

### Covered Transitions
- **1st Year → 2nd Year:** Typically `officialPlacement: (1st Year, 2nd Semester, sourceYear)` → `(2nd Year, 3rd Semester, targetYear)`. `admissionYear` remains unchanged (`sourceYear` or earlier original cohort).
- **2nd Year → 3rd Year:** `(2nd Year, 4th Semester, sourceYear)` → `(3rd Year, 5th Semester, targetYear)`. `admissionYear` remains unchanged.
- **3rd Year Completion Candidate Identification:** Identifies active `(3rd Year, 6th Semester, sourceYear)` students for review/handoff to **Graduation Workflow (Section 9)** — never auto-graduates solely upon year rollover!

### Mandatory Safeguards Enforced by Design
1. **No Auto-Promotion on Academic Year Change:** `services/academicYearService.js` strictly never mutates `User` documents. Switching active year `2026–27 → 2027–28` leaves existing students in `(2026–27, prior placement)` until an Admin runs Cohort Promotion Preview & Approval!
2. **Official Placement Source Only:** Candidates queried from `officialPlacement`, ignoring unreviewed `self_edit` mutations (`flagged as conflict`).
3. **Division Continuity Option:** Preserves student's verified division unless target `AcademicYear` divisions in target `courseYear` exclude it (in which case Admin must assign target division during preview/approval rather than silent fallback).
4. **Atomic Transaction + CAS + Idempotency:**
   - Unique `CohortProgressionBatch.idempotencyKey` guarantees retrying an approved batch submit cannot double-promote (`1st Year → 2nd Year → 3rd Year`).
   - Conditional filter verifies each student's `officialPlacement` and `status === "active"` have not changed between preview and execution (`__v` / timestamp CAS check).
   - Requires MongoDB replica-set transactions (`503 TRANSACTIONS_REQUIRED` if standalone), avoiding half-promoted cohorts.
5. **Rollback / Correction Strategy:**
   - Because batch updates record exact `fromState` snapshots in `StudentLifecycleLedger` tagged with `batchId`, an authorized Admin **Rollback Batch** (`POST /api/admin/progression/batches/:batchId/rollback` with mandatory reason) can atomically restore affected students to `fromState` ONLY if no subsequent progression/exit events occurred for those students (`409 SUBSEQUENT_MUTATIONS_EXIST` guard; otherwise requires individual admin correction).
   - **Original `admissionYear` Immutability:** Batch promotion **never** overwrites `admissionYear`. Separate audited **Admin Cohort Correction** endpoint (`PATCH /api/users/student/:username/cohort`, admin-only, mandatory reason) handles rare data-entry corrections (`StudentLifecycleLedger` `eventType: "cohort_correction"`).

---

## 8. Transfers & Withdrawals Architecture

Transfers and withdrawals are distinct institutional processes with separate validations, semantics, and record retention rules:

### 8.1 Transfers (4 Distinct Cases)
| Transfer Type | Status Change? | Workflow & Validations | Historical Data Accessibility |
| :--- | :--- | :--- | :--- |
| **A. Intra-Year Division Transfer** (`Div A → Div B`) | Remains `active` | Admin-only `POST /api/users/student/:username/transfer-division`. Validates target division exists in `AcademicStore.divisions[courseYear]` and whether mid-year transfer is permitted (Decision #5). Updates `division` + `officialPlacement.division`; records `fromDivision -> toDivision`, `effectiveDate`, `reason` in `StudentLifecycleLedger`. | Prior `Mark` (no division key) and `Attendance` rows containing `records[username]` remain accessible to the student. Future active attendance, notes, notices, and timetable scope immediately to target division. *Recommendation:* add optional `StudentLifecycleLedger` enrollment division-window lookup so historical notices/attachments from the old division remain readable for the prior date range. |
| **B. Cohort / Year Realignment Transfer** | Remains `active` | Admin-only (with mandatory reason, optional approval reference) for detained/rejoining students moving from cohort `admissionYear X` to operational `academicYear Y` without falsifying original `admissionYear`. Preserves original `admissionYear`; updates operational `academicYear`, `courseYear`, `semester` + `officialPlacement`. | Marks/Attendance stay tied to their respective `academicYear` strings (`2025–26` vs `2026–27`). |
| **C. Transfer Out of Institution** | `active → transferred` | Admin action requiring `effectiveDate`, `exitAcademicYear` (verified existing `AcademicYear`), mandatory `reason`, and optional destination institution / TC reference (`transferOutDetails`). Increments `tokenVersion` (`revokes session immediately`), deletes `PushSubscription` rows, updates `officialPlacement` archive lock, appends `statusHistory` + `StudentLifecycleLedger`. | Account login blocked (`403 ACCOUNT_INACTIVE`). All `Attendance`, `Mark`, `Assignment` records remain permanently preserved in MongoDB (`strict` deletion guard blocks `DELETE`). |
| **D. Transfer-In Admission** | Created `active` | Dedicated Admin-only intake path (`POST /api/users/student/transfer-in` or explicit flag inside authenticated admin `POST /api/users`) for 2nd/3rd Year lateral transfer students. Assigns operational `academicYear` from active year, sets `cohortEntryType = "transfer_in"`, records `transferInDetails` (`previousInstitution`, `admissionReference`, `verifiedSemesterHistory`, `verifiedBy`), and sets verified `admissionYear` **only if institutionally provided & verified** (otherwise `""` with `cohortEntryType = "transfer_in"`, never fabricated from current year!). | Historical CampusSphere records begin cleanly in target `academicYear` with full provenance explaining absent prior-year CampusSphere attendance/marks. |

### 8.2 Withdrawals (Voluntary vs. Administrative)
- **Status Transition:** `active` (or `suspended`) → `withdrawn`.
- **Mandatory Payload (`POST /api/users/student/:username/withdraw` or enhanced lifecycle endpoint):**
  - `withdrawalCategory`: `"voluntary"` | `"administrative"` (explicit separation — never conflated with `transferred`).
  - `effectiveDate`: validated calendar date (`<= now` or scheduled institutional date policy).
  - `exitAcademicYear`: defaults to active `AcademicYear.yearCode` if active exists (validated against `AcademicYear` collection, rejecting arbitrary free-text typos unless legacy).
  - `reason`: mandatory non-empty string (`<= 500` chars, HTML-stripped).
  - `changedBy`: captured strictly from `req.user.username` (`admin` role required).
- **Access Restriction & Retention:**
  - Immediate `tokenVersion += 1`, deletes all `PushSubscription` records, updates `statusChangedAt`/`statusChangedBy`/`statusReason`/`exitAcademicYear`/`exitEffectiveDate`, logs `StudentLifecycleLedger`, invalidates active user counts cache (`getCachedUserCounts`), and preserves 100% of `Attendance`, `Mark`, `Assignment`, `Note`, `Notice` attribution cleanly.
  - Future login rejected with `403 ACCOUNT_INACTIVE`. Reactivation (re-admission after withdrawal) permitted ONLY via explicit admin action (`confirmReactivation: true` + mandatory reason + re-verification of placement `courseYear`/`semester`/`academicYear`).

---

## 9. Graduation Architecture

- **Candidate Scoping (Never Automatic):** Active 3rd Year (`6th Semester`) students whose `officialPlacement` aligns with an active or completing `AcademicYear` enter a **Graduation Candidate Preview** (`GET`/`POST /api/admin/progression/graduation/preview`) showing attendance/CIE completeness and any `student_modified_pending_review` conflicts.
- **Explicit Approval & Guardrails:** CampusSphere **must not invent external Rani Channamma University (RCUB) exam results or SGPA/CGPA rules** (`AGENTS.md` Rule 6.4 strict prohibition). Eligibility confirmation relies purely on **explicit administrative graduation approval** backed by institutional evidence rules (Decision #6).
- **Execution (`POST /api/admin/progression/graduation/execute`):**
  - Transaction-safe batch (with `idempotencyKey`, `previewHash`, `exitAcademicYear`, `effectiveDate`, `reason`, `approvedStudentIds`).
  - Transitions each approved student `active → graduated` (or `suspended → graduated` only if explicitly overridden with reason), setting `exitAcademicYear`, `exitEffectiveDate`, `graduationRecord`, `statusChangedAt`, `statusChangedBy`, `statusReason`.
  - Appends `statusHistory` (`$slice: -25`) + unbounded `StudentLifecycleLedger` (`eventType: "graduation"`).
  - Bumps `tokenVersion` (`+1` — invalidates active writable student session so the student re-authenticates into `archiveReadOnly: true` mode on next request or sees read-only refresh) and removes push subscriptions.
- **Post-Graduation Access (`GRADUATED_ARCHIVE_ACCESS = read_only`):** Preserved completely: student logs in with `archiveReadOnly: true` and reads historical attendance, marks, personal assignments, syllabi, and attachments; all write routes (`PUT`, assignment submission, push subscribe) reject with `403 ARCHIVE_READ_ONLY`, and `DELETE` is permanently blocked (`409 GRADUATED_DELETION_PROHIBITED`).
- **Correction / Reactivation Scenario:** Supported only under explicit confirmation rules once **Institutional Decision #8** is confirmed (if allowed, requires `confirmReactivation: true`, mandatory reason, and placement restoration workflow; if strictly prohibited for genuine alumni or limited strictly to clerical error reversal within N days, transition matrix `ALLOWED_TRANSITIONS.student.graduated` is tightened accordingly).

---

## 10. Administrative Lifecycle Management UI Architecture

To keep the Admin Portal aligned without blocking future pagination (`SCALABILITY_POLICY = separate_workstreams`), the UI integrates cleanly with existing Vanilla JS panels (`panel`, `panel-head`, `badge`, `table-wrap`, `modal`, `withActionLock`):

1. **Upgraded Student Management Console (`pages.students()`):**
   - **Status Filter Tabs / Pills:** `Active`, `Graduated`, `Transferred`, `Withdrawn`, `Suspended`, `Conflicts` (self-edit vs. official mismatch), `All` — backed by `GET /api/users/public?status=...` (ready to accept future `?page=&limit=&courseYear=&semester=` params when pagination workstream arrives).
   - **Row Metadata & Badges:** Add columns/chips for `Official Placement` vs `Self-Edited` indicator (`Placement Conflict` warn badge when mismatched), `Admission Cohort` (`admissionYear` or `"Transfer-In"`/`"Unverified"`), and `Status` / `Exit Year`.
   - **Row Actions:** Replace standalone `Remove` as primary action with **`Manage Lifecycle`** (opens Student Lifecycle Drawer/Modal) and move `Remove` (strictly disabled/guarded when records exist) inside secondary options with clear guidance toward deactivation.
2. **Individual Student Lifecycle Inspector & Action Modal:**
   - Consumes `GET /api/users/student/:username/lifecycle` (+ ledger endpoint).
   - Displays current `status`, `officialPlacement`, student-edited `(courseYear, semester, division)`, `admissionYear`, `academicYear`, `exitAcademicYear`, `exitEffectiveDate`, bounded `statusHistory` + `StudentLifecycleLedger` timeline.
   - Provides clean action tabs:
     - **Reconcile Placement** (when conflicted: `Enforce Official` / `Accept Student Edit` + reason)
     - **Transfer Division / Cohort** (dropdown of active divisions + `effectiveDate` + reason)
     - **Change Lifecycle Status** (`Suspend`, `Withdraw` with voluntary/administrative selector + effective date, `Transfer Out`, `Reactivate` with explicit confirmation checkbox)
     - **Correct Cohort (`admissionYear`)** (restricted override with warning + mandatory audit reason)
3. **New Admin Sub-Module / Workspace: `Cohort Progression & Graduation`:**
   - Accessible from Sidebar (`Cohort Progression`) and quick-linked from `Academic Years & Cycles` with explicit note: *"Changing Active Academic Year does not auto-promote students."*
   - **Step 1 — Configure Operation:** Select operation (`Semester Advancement`, `Cohort Promotion`, `Batch Graduation`) + Source Academic Year/Semester + Target Academic Year/Semester.
   - **Step 2 — Preview & Triage Table:** Renders summary counts (`Eligible`, `Awaiting Review`, `Not Approved`, `Exceptions`, `Conflicts`) with per-student checkboxes, conflict resolution links, and exception reason inputs. Confirm button remains disabled until preview succeeds and zero unresolved `Conflicts` exist in the selection set.
   - **Step 3 — Confirm & Audit:** Requires non-empty administrative reason + typed/explicit confirmation summary (`"Promote N students to 2nd Year (2027–28)"`), executes with `withActionLock` and displays `batchId` summary + link to **Batch Audit & Rollback History**.
4. **Pagination Readiness (Non-Breaking Contract):**
   - Preview and ledger endpoints accept `{ page, limit, search, status, academicYear, courseYear, semester }` query parameters with sensible bounded defaults while returning `{ items, total, page, limit }`, ensuring the dedicated Pagination Workstream can drop in server-side table paging cleanly without rewriting Admin UI state.

---

## 11. Security & Data Integrity Assessment

| Vector | Risk if Unaddressed | Required Round 4 Mitigation |
| :--- | :--- | :--- |
| **Standalone vs. Replica-Set Transactions** | Half-promoted cohort on mid-batch crash (`User` updated, `StudentLifecycleLedger` missing, or partial batch). | Enforce `academicYearService.isTransactionSupported()` (`503 TRANSACTIONS_REQUIRED` fail-closed on standalone, matching `DELETE` pattern) and wrap all batch updates + ledger writes inside `session.withTransaction(...)`. |
| **Concurrent Admin Executions / Stale Previews** | Two admins run Semester Advancement simultaneously or a student self-edits between preview and submit. | Compute `previewHash` over `(studentId, officialPlacement, placementState, __v)`; pass `expectedActiveYearId`/mutation guard via `academicYearService.runWithYearMutationGuard()`; enforce per-user CAS predicate in `bulkWrite`/updates (`409 CONCURRENT_MODIFICATION`). |
| **Duplicate Batch Submission** | Network retry / double-click runs `1st→2nd→3rd Year` twice. | Require client-generated UUID `idempotencyKey` with unique index on `CohortProgressionBatch`; replay stored batch outcome instead of re-executing. |
| **Student IDOR & Privilege Escalation** | Student injects `officialPlacement`, `admissionYear`, `academicYear`, or calls progression endpoints. | Reject non-admin writes to protected fields (`403`); protect all `/api/admin/progression/*`, `/lifecycle`, `/transfer*`, `/withdraw`, `/graduate` routes with `requireAuth(["admin"])` + `rateLimitExpensive` + `hasMongoOperators`. |
| **Last-Active-Admin & Token Revocation** | Existing protections bypassed by future batch endpoints. | Bulk user operations must scope strictly to `role: "student"` (`role !== "admin"` invariant) and continue incrementing `tokenVersion` + deleting `PushSubscription` on all exit/suspension/graduation transitions. |
| **Unbounded Document / Array Growth** | Appending every semester advancement to `User.statusHistory` or `AcademicStore` risks 16MB BSON overflow / truncation loss. | Keep `User.statusHistory` strictly bounded at 25 entries (`$slice: -25`); store unlimited multi-year progression & transfer history in `StudentLifecycleLedger` and `CohortProgressionBatch` collections; keep `AcademicStore` untouched. |
| **Missing Startup `User` Index Sync** | `initDatabase()` omits `User.syncIndexes()`, risking slow queries if lifecycle indexes drift. | Add `{ name: "User", sync: () => User.syncIndexes() }` to `criticalIndexTargets` in `server.js` alongside new `StudentLifecycleLedger` & `CohortProgressionBatch` index sync. |
| **Injection & Secret Safety** | Reason strings or transfer institution fields containing XSS/HTML tags. | Apply `stripHtmlTags()` + `containsDangerousHtml()` server-side and `escapeHtml()`/`escapeAttr()` client-side; exclude sensitive fields from `fileSyncService` public exports. |

---

## 12. Scalability Constraints Verification

- **Zero Hardcoded Student/Faculty/Admin Caps:** All preview queries, counts, batch operations, and UI tables must operate dynamically over MongoDB documents via indexed `{ role, status, "officialPlacement.academicYear", "officialPlacement.courseYear", "officialPlacement.semester" }` queries.
- **Zero Permanent Academic-Year Assumptions:** Never hardcode `2025–26`, `2026–27`, `2027–28`, or fixed admission-year math (`yearCode - admissionYear`) as substitutes for explicit `AcademicYear` lookups and `officialPlacement` records.
- **Separated Workstreams Respected (`SCALABILITY_POLICY = separate_workstreams`):**
  - Full client-side/server-side directory pagination refactoring remains an independent workstream (`GET /api/users/public` `.limit(500)` refactor tracked separately), though Round 4 batch/ledger APIs will support `{ page, limit }` parameters cleanly from day one.
  - `AcademicStore` decomposition into per-collection storage remains an independent workstream; Round 4 **must not** add new arrays or student progression ledgers inside `AcademicStore`.

---

## 13. Institutional Decisions Required Before Implementation

**Zero answers are assumed below.** Bharatesh College of Computer Applications administration must confirm these **9 institutional decisions** before Round 4B implementation begins:

| # | Decision Area | Question Requiring Institutional Confirmation | Impact on Round 4 Design |
| :--- | :--- | :--- | :--- |
| **1** | **Semester Advancement Prerequisites** | Does intra-year or inter-year semester advancement (`1→2`, `2→3`, `3→4`, `4→5`, `5→6`) require RCUB examination results, minimum CIE/attendance thresholds, or exclusively formal administrative approval? | Determines whether preview calculates automated readiness flags or relies strictly on Admin approval checklists. |
| **2** | **Carryover / Backlog Advancement Policy** | Under NEP / RCUB BCA regulations followed by the college, can students with active backlogs (fail/absent papers) advance to the next semester/year (e.g., odd→even or 1st→2nd Year carry-over rules), and up to what threshold? | Governs `eligible` vs. `awaiting_review` vs. `not_approved` preview classification and whether detain workflows apply. |
| **3** | **Individual vs. Cohort Batch Authorization** | Once eligibility criteria are satisfied, is progression executed as an approved cohort batch (with exceptions excluded) or must every student be individually toggled/approved? | Configures batch default selection UX (`Select all eligible` vs. explicit opt-in per student). |
| **4** | **Transfer-In Record Verification** | What documentation/verification evidence is mandatory when admitting a lateral 2nd Year or 3rd Year transfer-in student (e.g., prior marks card reference, NOC/TC number, origin university, verified `admissionYear` vs. unverified legacy)? | Defines required fields and validation rules on Admin Transfer-In intake and historical display. |
| **5** | **Mid-Academic-Year Division Transfers** | Can an active student transfer between divisions (e.g., `Div A ↔ Div B`) **during** an active semester, or only between semesters/academic years — and should past-division attendance logs remain visible under the old division or merged summary? | Controls whether mid-semester transfer is enabled/warned and how `GET /api/attendance` / `GET /api/academic/data` present split-division summaries. |
| **6** | **Graduation Approval Evidence** | What institutional evidence/sign-off is required before transitioning 3rd Year (6th Sem) accounts to `graduated` (remembering CampusSphere does **not** store external RCUB results or SGPA/CGPA)? | Determines mandatory approval fields (e.g., external pass list verification confirmation checkbox / council resolution reference / effective graduation date). |
| **7** | **Role Authority for Graduation & Withdrawal** | Are **all** authenticated `admin` accounts equally authorized to execute graduation, withdrawals, transfers, and batch promotions, or does the institution require a secondary confirmation / specific head-admin designation? | Determines RBAC checks and whether dual-confirmation/passcode prompts apply on batch exits. |
| **8** | **Graduated Account Reactivation Rules** | Should `graduated → active` reactivation remain supported strictly for clerical error reversal (with confirmation + reason + time window), or should genuine alumni accounts be permanently non-reactivatable into active student rosters? | Determines updates to `User.ALLOWED_TRANSITIONS.student.graduated` and UI controls. |
| **9** | **Placement Conflict & Dispute Resolution** | When a student uses `self_edit` to change their `courseYear`/`semester` away from `officialPlacement`, should faculty operational attendance/CIE rosters continue seeing the student-edited placement (`current behavior`) until Admin reconciles, or use `officialPlacement` for faculty rosters while letting the student browse resources? | Clarifies boundary between preserving `self_edit` convenience and ensuring faculty CIE/attendance sheets only track officially enrolled cohorts. |

---

## 14. Recommended Implementation Sequence (Post-Decision Approval)

| Phase | Scope | Precondition |
| :--- | :--- | :--- |
| **Round 4B — Data Model, Ledger & Placement Reconciliation** | Add `officialPlacement`, `placementState`, `cohortEntryType`, `exitEffectiveDate`, `withdrawalCategory`, `graduationRecord`, `StudentLifecycleLedger`, `CohortProgressionBatch`; add `User.syncIndexes()` to `initDatabase()`; update `PUT /api/users/student/:username` to flag `placementState` without breaking `self_edit`; build placement reconciliation + legacy `officialPlacement` backfill CLI (`--dry-run` / `--apply`). | Confirm **Decisions #4, #8, #9**. |
| **Round 4C — Progression, Transfer, Withdrawal & Graduation APIs** | Implement transaction-safe batch & individual APIs (semester advancement preview/execute, cohort year promotion preview/execute, division transfer, transfer-in, transfer-out, withdrawal, graduation preview/execute, idempotent batch rollback) with full unit & `MongoMemoryReplSet` concurrency/IDOR test suites. | Confirm **Decisions #1–#7** + Round 4B complete. |
| **Round 4D — Admin Lifecycle Management & Progression UI + Browser QA** | Upgrade `pages.students()` (status tabs, conflict badges, lifecycle inspector modal, transfer/withdrawal actions), add `Cohort Progression & Graduation` Admin view, verify responsiveness (`1440px`→`360px`) and zero console errors via interactive Chrome CDP QA. | Round 4C complete + UI review. |
| **Separate Workstreams (Unchanged Schedule)** | (1) Server-side directory pagination (`GET /api/users/public` refactor beyond `.limit(500)`); (2) `AcademicStore` decomposition out of monolithic document. | Independent tracks per `SCALABILITY_POLICY`. |

---

## 15. Exact Files Requiring Changes in Later Implementation Rounds

| Round | Target Files | Purpose |
| :--- | :--- | :--- |
| **Round 4B** | `models/User.js`, new `models/StudentLifecycleLedger.js`, new `models/CohortProgressionBatch.js`, `server.js`, new `scripts/migrate-official-placement.js`, `scripts/test-*.js` | Official vs. editable placement schema/reconciliation, audit ledger models, startup `User.syncIndexes()`, backfill migration & tests. |
| **Round 4C** | `server.js`, new `services/cohortProgressionService.js`, `services/fileSyncService.js`, `scripts/test-*.js` | Transaction-safe semester advancement, promotion, transfer, withdrawal, graduation, and batch rollback endpoints + replica-set integration/security tests. |
| **Round 4D** | `public/index.html`, `public/script.js`, `public/style.css`, `scripts/test-*.js` | Admin lifecycle status filter bar, Student Lifecycle Inspector modal, Placement Conflict triage, Cohort Progression & Graduation UI panels, and interactive browser verification. |

---

## 16. Read-Only Compliance Confirmation

This Round 4A audit was executed strictly as a **read-only architectural inspection and design round**:
- Zero edits were made to `models/`, `services/`, `server.js`, `public/`, `scripts/`, or `data/`.
- Zero MongoDB Atlas connections, migrations, schema updates, or student status mutations were performed.
- Zero temporary scripts or scratch artifacts were created inside the project tree; the sole file created is this deliverable (`round-4a-student-cohort-progression-architecture-audit.md`).
