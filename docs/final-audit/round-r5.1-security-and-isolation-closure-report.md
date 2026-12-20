# CampusSphere — Round R5.1 Security & Isolation Closure Report

**Date:** 2026-12-14
**Scope:** Round R5.1 — Authoritative Placement Fail-Closed Enforcement, Dedicated Attendance Security & Syllabus Shared-File Deletion Safety
**Predecessor:** Round R5 (`docs/final-audit/round-r5-cross-portal-remediation-report.md`)
**Verdict:** **COMPLETE — ALL R5.1 TARGETS IMPLEMENTED AND VERIFIED**

---

## 1. Findings & Exact Remediations

| Area | Finding Remediated | Exact Remediation Implemented |
| :--- | :--- | :--- |
| **R5.1-A** | `resolveAuthoritativeStudentScope()` and downstream endpoints/push dispatchers fell back to editable `division`/`semester`/`courseYear` (or `"Div A"`/`"1st Semester"`) when a student lacked verified `officialPlacement` (e.g., `legacy_verification_required` or missing placement), and faculty rosters/academic reads could expose unverified students. | Hardened `resolveAuthoritativeStudentScope()` in `services/placementService.js` to return `{ isVerifiedOfficial: false, courseYear: "", semester: "", division: "", academicYear: "" }` whenever `hasVerifiedOfficialPlacement(studentDoc)` is false. Updated `GET /api/academic/data`, `GET /api/timetable`, `GET /api/academic/attachments/:filename`, `notifyAssignment`, `notifyNote`, `notifyNotice`, and `notifyAttendance` to fail closed on `!stuScope.isVerifiedOfficial` while preserving prior verified `officialPlacement` for `student_modified_pending_review` accounts. |
| **R5.1-B** | Mutable placement reads remained in `DELETE /api/academic/assignments/subject/:subject`, `DELETE /api/academic/assignments/:id`, `PUT /api/academic/marks`, and `prepareAndValidateAcademicSync()` (`POST /api/academic/sync`). | Updated every student placement lookup across those paths to resolve strictly through `resolveAuthoritativeStudentScope()`, fail closed with `403 OFFICIAL_PLACEMENT_REQUIRED` (or `404 STUDENT_NOT_FOUND` where applicable) on unverified/missing students, and evaluate faculty division/semester authorization against verified `stuScope.division` / `stuScope.semester` rather than mutable fields. |
| **R5.1-C** | Dedicated attendance read/write routes (`GET /api/attendance`, `POST /api/attendance`, `PUT /api/attendance`, `PUT /api/attendance/:id`) needed strict `officialPlacement` verification, graduated historical-year entitlement, and per-student-key write validation against active status + official placement. | Hardened `hasStudentHistoricalYearEntitlement()` and `GET /api/attendance` so unverified students fail closed (`403 OFFICIAL_PLACEMENT_REQUIRED`), graduated students only query entitled historical years (`403 HISTORICAL_YEAR_FORBIDDEN` otherwise), and active student queries scope strictly by `stuScope.division` and `stuScope.semester`. Hardened `executeSaveAttendanceWrite()` / `handleSaveAttendance` so every student key in `records` and `studentUsername` is verified against MongoDB `User` (`404 STUDENT_NOT_FOUND`, `403 INACTIVE_STUDENT`, `403 OFFICIAL_PLACEMENT_REQUIRED`, `403 UNAUTHORIZED_DIVISION`, `403 UNAUTHORIZED_SEMESTER`, `403 STUDENT_PLACEMENT_MISMATCH`), while forwarding explicit `division`, `semester`, and `academicYear` to `pushService.notifyAttendance`. |
| **R5.1-D** | Syllabus upload/update/delete handlers needed reference-safe cleanup (never unlinking a `storagePath` referenced by another `Syllabus` document), concurrency protection against stale requests, post-commit unlink error clarity without false rollback claims, and academic-year isolation across all routes including `PUT /api/syllabus/:yearLevel`. | Added `isSyllabusStoragePathReferenced()`, `safelyUnlinkSyllabusIfUnreferenced()`, and shared `saveOrReplaceSyllabusDoc()` in `server.js` using normalized path containment inside `SYLLABUS_BASE_DIR`, conditional `findOneAndUpdate`/`deleteOne` concurrency guards returning `409 CONCURRENT_SYLLABUS_CONFLICT`, `11000` race handling, failed-upload preservation of prior valid DB/file state, and `fileCleanupWarning` reporting when post-commit unlink fails rather than claiming DB rollback. |

---

## 2. Modified Files & Key Symbols / Routes

| File | Relevant Functions / Routes Updated |
| :--- | :--- |
| `services/placementService.js` | `resolveAuthoritativeStudentScope()` (`hasVerifiedOfficialPlacement` fail-closed guard) |
| `services/pushNotificationService.js` | `notifyAttendance()`, `notifyAssignment()`, `notifyNote()`, `notifyNotice()` |
| `server.js` | `hasStudentHistoricalYearEntitlement()`, `GET /api/timetable`, `GET /api/attendance`, `executeSaveAttendanceWrite()`, `handleSaveAttendance()` (`POST`/`PUT /api/attendance`, `PUT /api/attendance/:id`), `GET /api/academic/data` (student & faculty paths), `GET /api/academic/attachments/:filename`, `prepareAndValidateAcademicSync()` (`POST /api/academic/sync`), `PUT /api/academic/marks`, `DELETE /api/academic/assignments/subject/:subject`, `DELETE /api/academic/assignments/:id`, `isSyllabusStoragePathReferenced()`, `safelyUnlinkSyllabusIfUnreferenced()`, `saveOrReplaceSyllabusDoc()` (`POST /api/syllabus`, `PUT /api/syllabus/:yearLevel`, `DELETE /api/syllabus/:yearLevel`) |
| `scripts/test-round-r5-cross-portal-remediation.js` | Added R5.1 regression assertions covering all 15 R5.1-E scenarios (`r51_stu_missing`, `r51_stu_legacy`, push delivery, sync/assignment clear, dedicated attendance, notes/attachments, and syllabus `PUT`/shared-file cleanup); updated `R5.1-A` push test setup after `R5-C` suspension purge of `r5_stu_diva` subscription. |
| `scripts/test-academic-security.js`, `scripts/test-real-database-integration.js`, `scripts/test-attendance-fallback-integration.js`, `scripts/test-attendance-fallback-isolation.js` | Updated legacy pre-Round-4B enrolled test student fixtures to include verified `officialPlacement` (`admin_verified` / `aligned`) matching each fixture's existing division/semester/year so fail-closed placement enforcement rejects genuinely unverified accounts without breaking baseline regression tests (zero assertions weakened or removed). |

---

## 3. Before / After Authorization Behavior

- **Unverified / Missing Student Placement (`legacy_verification_required`, `missing`, malformed `officialPlacement`):**
  - *Before:* `resolveAuthoritativeStudentScope()` could fall back to mutable user fields (`division`, `semester`, `courseYear`) or defaults, allowing unverified accounts or mutated rosters to participate in academic reads, pushes, or writes.
  - *After:* `resolveAuthoritativeStudentScope()` returns `isVerifiedOfficial: false` with empty placement fields.
    - `GET /api/timetable`, `GET /api/attendance`, and `GET /api/academic/attachments/:filename` return `403 OFFICIAL_PLACEMENT_REQUIRED`.
    - `GET /api/academic/data` returns `{ success: true, placementVerificationRequired: true }` with empty `students`, `notices`, `timetable`, `assignments`, `notes`, `dailyAttendance`, and `deletedAssignments`.
    - Faculty `GET /api/academic/data` excludes unverified/missing students from `students`, `facultyAssignments`, and `facultyDeletedAssignments`.
    - `notifyAssignment`, `notifyNote`, `notifyNotice`, and `notifyAttendance` skip all students with `!stuScope.isVerifiedOfficial` and prevent empty placement fields from matching universal division/semester filters.
    - `POST`/`PUT /api/attendance`, `PUT /api/academic/marks`, `DELETE /api/academic/assignments/subject/:subject`, `DELETE /api/academic/assignments/:id`, and `POST /api/academic/sync` reject or fail closed (`403 OFFICIAL_PLACEMENT_REQUIRED`) when targeting unverified students.
- **`student_modified_pending_review` Accounts:**
  - Pending self-edits (`division: "Div B"`, `semester: "3rd Semester"`) remain isolated from academic delivery, attachment downloads, marks, assignment bulk-clear, attendance writes, and push notifications; verified prior `officialPlacement` (`Div A` / `1st Semester`) remains strictly authoritative until Head Admin reconciliation.
- **Graduated Student Entitlement (`GET /api/attendance`, `GET /api/timetable`):**
  - Historical-year access requires verified entitlement (`exitAcademicYear`, placement historical year, or primary/`AcademicStore` participation); arbitrary `?academicYear=` requests outside entitlement (including another historical year or the active year) return `403 HISTORICAL_YEAR_FORBIDDEN`.
- **Dedicated Attendance Write Key Validation (`POST`/`PUT /api/attendance`, `PUT /api/attendance/:id`):**
  - Every key in `records` (and `studentUsername`) is validated against active account status and `officialPlacement` (`404 STUDENT_NOT_FOUND`, `403 INACTIVE_STUDENT`, `403 OFFICIAL_PLACEMENT_REQUIRED`, `403 UNAUTHORIZED_DIVISION`, `403 UNAUTHORIZED_SEMESTER`, `403 STUDENT_PLACEMENT_MISMATCH`).
  - Three-state (`Present` / `Absent` / `Not Marked`) and incomplete-attendance protection remain intact with zero auto-present behavior.

---

## 4. Syllabus File-Reference Safety Behavior

Across `POST /api/syllabus`, `PUT /api/syllabus/:yearLevel`, and `DELETE /api/syllabus/:yearLevel`:
1. All syllabus queries, creates, updates, downloads, and deletes resolve `academicYear` server-side and scope queries by `{ yearLevel, academicYear }`.
2. Target paths are resolved and validated inside `SYLLABUS_BASE_DIR` before any unlink.
3. Database updates/deletes use conditional state checks (`findOneAndUpdate` / `deleteOne` matching prior metadata) and `11000` conflict detection, returning `409 CONCURRENT_SYLLABUS_CONFLICT` on concurrent modification races rather than overwriting or unlinking active files.
4. Before deleting an old or removed file on disk, `safelyUnlinkSyllabusIfUnreferenced()` calls `isSyllabusStoragePathReferenced()` to confirm no other `Syllabus` record references the same `storagePath`; shared files remain untouched on disk.
5. Failed validation or upload errors (e.g., `415` invalid PDF magic bytes) preserve the previously committed valid database record and file on disk, and post-commit filesystem unlink errors emit `fileCleanupWarning` rather than misreporting a database rollback.

---

## 5. Exact New Regression Assertions Added (`scripts/test-round-r5-cross-portal-remediation.js`)

The Section `5B` R5.1 test group executes live HTTP requests and service calls against an isolated `MongoMemoryReplSet`:
1. **`R5.1-A` Placement Fail-Closed Across Endpoints & Faculty Roster:** Verifies `r51_stu_missing` (no `officialPlacement`) and `r51_stu_legacy` (`legacy_verification_required`) receive `403 OFFICIAL_PLACEMENT_REQUIRED` on `GET /api/timetable` and `403` on `GET /api/attendance`, receive `200` with `placementVerificationRequired: true` and 0 records/notices on `GET /api/academic/data`, and are redacted from faculty `GET /api/academic/data` `students` map — while `r5_stu_diva` (`student_modified_pending_review`) stays scoped to verified official Div A.
2. **`R5.1-A` Scoped Push Notifications:** Creates `PushSubscription` entries for `r5_stu_diva` (active verified Div A), `r51_stu_missing`, and `r51_stu_legacy`, invokes `notifyAssignment`, `notifyNote`, `notifyNotice`, and `notifyAttendance` with mocked `webpush.sendNotification`, and asserts `unverified=0` hits and `verified=4` hits exclusively to `/r5-stua`.
3. **`R5.1-B` Assignment Bulk Delete & Monolithic Sync:** Verifies `DELETE /api/academic/assignments/subject/cprog?division=Div%20B` by Div B faculty leaves the pending-Div-B student's official Div A assignment untouched (`deletedCount=0`), cross-division clear by Div A faculty returns `403`, legitimate Div A clear deletes it (`200`), and `POST /api/academic/sync` returns `403` against both pending self-edit Div B bypasses and unverified legacy marks (`403 OFFICIAL_PLACEMENT_REQUIRED`).
4. **`R5.1-C` Dedicated Attendance Write Validation & Graduated Historical Entitlement:** Verifies `POST /api/attendance` rejects wrong-division pending student (`403`), legacy unverified student (`403 OFFICIAL_PLACEMENT_REQUIRED`), and graduated student (`403 INACTIVE_STUDENT`); `PUT /api/attendance/:id` rejects out-of-scope missing-placement student (`403 OFFICIAL_PLACEMENT_REQUIRED`); and graduated student `GET /api/attendance` and `GET /api/timetable` succeed for entitled `2025–26` (explicit or omitted) and reject unentitled `2024–25` and `2026–27` (`403`).
5. **`R5.1-A` Notes & Note Attachments:** Verifies Div A / Div B note creation, student `GET /api/academic/data` visibility restricted to official Div A under pending Div B self-edit, `200` for Div A attachment fetch vs `403` for Div B attachment fetch, and `403` for legacy unverified student attachment fetch.
6. **`R5.1-D` Syllabus `PUT` Isolation, Shared `storagePath` Safety & Failed Update Preservation:** Verifies `PUT /api/syllabus/1` with `academicYear: "2025–26"` updates only `2025–26` while preserving `2026–27`; deleting `Year 1, 2025–26` while `Year 2, 2025–26` shares its `storagePath` leaves the shared file intact on disk; and failing `PUT /api/syllabus/1` on `2026–27` with invalid PDF magic bytes (`415`) preserves the existing `2026–27` DB record and exact PDF contents on disk.

---

## 6. Validation Results (Isolated Local Databases Only)

All suites below were executed after final source changes on disposable local `MongoMemoryServer` / `MongoMemoryReplSet` instances or static/unit runners:

| Suite / Command | Outcome | Observed Result | Notes / Blockers |
| :--- | :---: | :--- | :--- |
| `node scripts/test-round-r5-cross-portal-remediation.js` | **PASS** | `19 Passed, 0 Failed` | Full R5 + all R5.1 live API, push, DB, and helper checks (`BypassSandbox: true` for local MMS socket binding) |
| `npm test` | **PASS** | All 7 constituent suites exit `0`: Auth Config (`35/35`), Sensitive Data Audit (`62/62`), Prompt 27 Light Mode (`19/19`), Prompt 33 Hover (`29/29`), Prompt 23 Mobile Screen-Fit (`25/25`), Prompt 22 Mobile Responsive (`30/30`), Faculty Workflows (`19/19`) | Sandboxed (`BypassSandbox: false`); Chrome CDP checks in Prompt 27 / 33 skipped cleanly (`[WARN]`) |
| `node scripts/test-user-api-security.js` | **PASS** | `36 / 36 tests passed` | Isolated replica-set MMS (`BypassSandbox: true`) |
| `node scripts/test-academic-security.js` | **PASS** | `39 / 39 tests passed` | Replica-set (`35/35`) + Standalone (`4/4`) MMS (`BypassSandbox: true`) |
| `node scripts/test-real-database-integration.js` | **PASS** | `43 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-academic-store-consistency.js` | **PASS** | `34 Passed, 0 Failed` | Isolated unit/consistency verification (`BypassSandbox: true`) |
| `node scripts/test-attendance-fallback-integration.js` | **PASS** | `12 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-attendance-fallback-isolation.js` | **PASS** | `13 Passed, 0 Failed` | Isolated MMS + skip-startup guard (`BypassSandbox: true`) |
| `node scripts/test-prompt29-push-notifications.js` | **PASS** | `49 / 49 PASSED (0 FAILED)` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-round4b-official-placement-foundation.js` | **PASS** | `17 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-round4c-semester-progression.js` | **PASS** | `37 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-account-lifecycle-foundation.js` | **PASS** | `28 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `node scripts/test-student-admission-registration.js` | **PASS** | `22 Passed, 0 Failed` | Isolated MMS (`BypassSandbox: true`) |
| `npm run test:xss-lint` | **PASS** | `91` interpolations audited, `0` unescaped | Sandboxed (`BypassSandbox: false`) |
| `npm run test:ux` | **PASS** | `40 / 40 PASSED (0 FAILED)` | Sandboxed; Chrome CDP live browser step skipped with `[WARN]` |
| `node scripts/test-courses-syllabus.js` (`npm run test:syllabus`) | **NOT RUN** | Intentionally omitted | Reads `.env` `MONGODB_URI` directly (Atlas risk); syllabus CRUD/isolation/shared-file safety verified instead against isolated replica-set MMS in `test-round-r5-cross-portal-remediation.js`. |
| Interactive Chrome CDP UI E2E steps | **BLOCKED (ENV)** | `[WARN] Could not connect to Chrome CDP` inside unit test harnesses | Frontend was not modified in R5.1; all static UX, light-mode, responsive, and XSS checks passed. |

---

## 7. Production MongoDB Atlas Safety Confirmation

- **Production Atlas Untouched:** Confirmed. Zero connections, reads, writes, or migrations were executed against production MongoDB Atlas or `.env` Atlas credentials (`cluster0.efvgmdl.mongodb.net`). All database-backed test suites ran strictly against disposable in-memory `MongoMemoryServer` / `MongoMemoryReplSet` databases.
- **Preservation:** Accepted R5 changes and all pre-existing modified/untracked files were preserved; no `git reset --hard`, `git clean`, or broad checkout was executed; no temporary/scratch files remain in the workspace.

---

## 8. Remaining Known Limitations

1. **Direct `.env` Syllabus Script Coupling:** `scripts/test-courses-syllabus.js` connects to `.env` `MONGODB_URI` if invoked without overrides; live API syllabus verification in R5/R5.1 ran safely inside `scripts/test-round-r5-cross-portal-remediation.js` against `MongoMemoryReplSet`.
2. **Headless Chrome CDP Unavailable in Terminal Runners:** Built-in optional Chrome CDP checks inside `test-prompt27-light-mode-enforcement.js`, `test-prompt28-error-loading-ux.js`, and `test-prompt33-card-hover-stability.js` skipped live browser attachment cleanly because no CDP browser instance was running (R5.1 modified backend services/routes only).
3. **Unverified Legacy Students:** Accounts in `legacy_verification_required` or missing `officialPlacement` remain intentionally blocked (`OFFICIAL_PLACEMENT_REQUIRED`) from scoped academic access, attendance entry, timetable retrieval, and scoped push notifications until reconciled by Head Admin via `POST /api/users/student/:username/official-placement/reconcile` or `scripts/migrate-official-placement.js --apply`.
