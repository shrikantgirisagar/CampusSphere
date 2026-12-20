# CampusSphere — Round FP2: Faculty Academic Data Synchronization Repair Report

**Report Path:** `docs/faculty-portal/round-fp2-academic-sync-repair-report.md`
**Audit Reference:** [faculty-portal-workflow-audit.md](file:///c:/Users/Asus/Documents/CampusSphere/docs/faculty-portal/faculty-portal-workflow-audit.md)
**Prior Round Reference:** [round-fp1-security-hardening-report.md](file:///c:/Users/Asus/Documents/CampusSphere/docs/faculty-portal/round-fp1-security-hardening-report.md)
**Verification Scope:** Isolated local `MongoMemoryReplSet` and standalone `MongoMemoryServer` instances plus headless Chrome CDP (**zero production MongoDB Atlas access**).

---

## 1. Executive Verdict

**VERDICT: `COMPLETE`**

All Faculty Portal write and attendance workflows identified under Critical finding **C-1** (Monolithic Academic Synchronization) now transmit narrowly scoped payloads through dedicated, independently validated REST APIs instead of calling `syncAcademicDataToBackend()` (`POST /api/academic/sync`). Zero faculty actions depend on monolithic synchronization, administrator `POST /api/academic/sync` compatibility is preserved, and all Round FP1 security guarantees (`S-1` through `S-7`) remain enforced on the server.

---

## 2. Original Synchronization Failure & Root Cause

1. **Monolithic Client Submission (`public/script.js`):** Every faculty save and delete operation (Attendance, CIE Marks, Marks Config, Assignments, Study Notes, Notices) invoked `saveAcademicData()` and/or `syncAcademicDataToBackend()`, transmitting the entire in-memory `ACADEMIC` state object (`students`, `notices`, `assignments`, `notes`, `dailyAttendance`, `subjectMarksConfig`, `timetable`) to `POST /api/academic/sync`.
2. **Coupled Validation Failures (`server.js`):** `prepareAndValidateAcademicSync()` validates every item in the submitted `ACADEMIC` payload for active-year operational status, immutability, and role authorization. As a result, unrelated administrator notices, peer faculty records, or unversioned historical entries stored in `AcademicStore` caused legitimate faculty writes to fail with `403 FACULTY_UNAUTHORIZED` or `409 IMMUTABLE_RECORD`.
3. **Standalone MongoDB `503` Rejection & Duplicate Writes:** Because `POST /api/academic/sync` fails closed with `503 TRANSACTIONS_REQUIRED` on standalone MongoDB, routing faculty Attendance and single-domain saves through it blocked standalone deployments unnecessarily. Additionally, fire-and-forget calls inside `saveAcademicData()` + `updateStudentOverallAttendance()` + handler `await syncAcademicDataToBackend()` produced 2–3 concurrent `POST /api/academic/sync` requests per action, while `#btnClearAllAssignments` had duplicate click bindings and delete buttons mutated local state/DOM without awaiting server confirmation.

---

## 3. Old vs. New Faculty Synchronization Architecture

| Aspect | Old Architecture (Pre-FP2) | New Architecture (Round FP2) |
| :--- | :--- | :--- |
| **Faculty Write Transport** | `saveAcademicData()` + `syncAcademicDataToBackend()` -> `POST /api/academic/sync` (entire `ACADEMIC` object) | Dedicated scoped endpoints (`/api/attendance*`, `/api/academic/marks-config`, `/api/academic/marks`, `/api/academic/assignments*`, `/api/academic/assignment-status`, `/api/academic/notes*`, `/api/academic/notices*`) |
| **Attendance Read/Write** | Read from `ACADEMIC` dump; saved/deleted via `POST /api/academic/sync` | Loaded via `GET /api/attendance`; created/updated via `POST /api/attendance` & `PUT /api/attendance/:id`; deleted via `DELETE /api/attendance/:id` & `DELETE /api/attendance/subject/:subject` |
| **Validation Blast Radius** | Global across all store collections, peers, and historical entries | Strictly scoped to the submitted subject, operational academic year, target records, and authenticated faculty allocations |
| **Requests per Action** | 2x–3x parallel `POST /api/academic/sync` calls; unawaited deletes; double `confirm()` on Clear Assignments | Single `withActionLock`-guarded request per user action; DOM & local cache updated only after server confirmation |
| **Failure Recovery** | Fire-and-forget deletes removed UI rows silently on `403`/`409`/`5xx` | Failed/offline responses preserve all entered form inputs, selections, and existing UI rows with explicit error feedback |
| **Admin Sync Path** | `POST /api/academic/sync` | Preserved intact for administrators; blocked cleanly on faculty UI (`saveAcademicData` skips backend sync when `role === "faculty"`, `syncAcademicDataToBackend` guards faculty) |

---

## 4. Dedicated Endpoints Reused or Created

| Operation Group | Method & Endpoint | Status | Request Scope |
| :--- | :--- | :--- | :--- |
| **Attendance Read** | `GET /api/attendance` | Reused | `?subject=...&division=...&semester=...&isoDate=...&academicYear=...` |
| **Attendance Create / Update** | `POST /api/attendance`, `PUT /api/attendance/:id` | Reused | `{ subject, division, semester, courseYear, date, isoDate, records, academicYear? }` |
| **Attendance Single Delete** | `DELETE /api/attendance/:id` | Reused | Path ID + optional `academicYear` |
| **Attendance Subject Clear** | `DELETE /api/attendance/subject/:subject` | **Created** | Path `subject` + optional `academicYear`, `division`, `semester` |
| **CIE Marks Config** | `PUT /api/academic/marks-config` | **Created** | `{ subject, maxInternal1, maxInternal2, maxAssignment?, academicYear? }` |
| **CIE Marks Batch Update** | `PUT /api/academic/marks` | **Created** | `{ subject, division?, semester?, academicYear?, entries: [{ studentUsername, internal1, internal2, assignment, final? }] }` |
| **Assignments Publish** | `POST /api/academic/assignments` | **Created** | `{ id?, title, description?, subject, targetDivision?, division?, semester?, due, fileName?, fileData?, status?, students \| entries \| student, academicYear? }` |
| **Assignments Status Toggle** | `POST /api/academic/assignment-status` | Reused | `{ academicYear, assignmentId?, studentUsername, title, due, status }` |
| **Assignments Delete / Clear** | `DELETE /api/academic/assignments/:id`, `DELETE /api/academic/assignments/subject/:subject` | **Created** | Targeted assignment ID (with optional `student`/`academicYear`) or subject clear with optional `division`/`academicYear` |
| **Study Notes Create / Delete** | `POST /api/academic/notes`, `DELETE /api/academic/notes/:id` | **Created** | `{ id?, subject, title, division, semester?, fileName?, fileData?, date?, academicYear? }` / path `id` |
| **Notices Create / Delete** | `POST /api/academic/notices`, `DELETE /api/academic/notices/:id` | **Created** | `{ id?, title, text, date?, category?, target?, fileName?, fileData?, isImportant?, academicYear? }` / path `id` |

---

## 5. Authorization & Data-Isolation Guarantees

Every new and reused endpoint enforces server-authoritative checks in [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js):
1. **Authentication & RBAC:** All write routes use `rateLimitExpensive` + `requireAuth(["faculty", "admin"])` (`student` on `/api/academic/assignment-status` for self-updates only).
2. **Strict Payload Allowlists:** `rejectUnexpectedKeys()` rejects unexpected attributes on all new endpoints (`400 MASS_ASSIGNMENT_REJECTED`).
3. **Dynamic Academic Year Fencing:** `resolveScopedOperationalYear()` resolves active operational `AcademicYear` and invokes `validateAcademicYearOperationalForWrite()` (blocking completed, archived, or non-active years and incrementing `mutationEpoch` inside replica-set transactions).
4. **Faculty Allocation Scoping:** Reuses `getFacultyAuthorizedScope()`, `validateFacultyAttendanceAuthorization()`, `doesDivisionRuleAllow()`, and server-side `User` lookups (students' `division` and `semester` cannot be spoofed from the client; cross-division, cross-semester, and dynamic-division checks match FP1 rules).
5. **Authorship & Immutability Guards:** Overwrites and deletions reject unversioned/cross-year records (`409 IMMUTABLE_RECORD`) and reject peer faculty / admin record modifications (`403 FACULTY_UNAUTHORIZED`).
6. **CIE Marks & Null Preservation:** Ignores client `maxInternal*`/`maxAssignment` bounds, validates against server `store.subjectMarksConfig` (`20`/`40` internals, `10` assignment), preserves `null` components and `total: null` in both `AcademicStore` and `Mark` documents, and rejects modified/submitted non-null `final` marks (`400 FINAL_MARKS_POLICY_UNDEFINED`).
7. **Unrelated Historical Record Immunity:** Dedicated endpoints operate strictly on targeted in-year documents/keys rather than re-validating untouched `AcademicStore` arrays, so unrelated legacy unversioned records or peer records never block valid faculty actions.

---

## 6. Attendance Standalone-vs-Replica-Set Behavior

- **Replica-Set / MongoDB Atlas (`isTransactionSupported() === true`):** `POST/PUT/DELETE /api/attendance`, `DELETE /api/attendance/subject/:subject`, and all scoped academic endpoints (`/api/academic/marks-config`, `/api/academic/marks`, `/api/academic/assignments*`, `/api/academic/notes*`, `/api/academic/notices*`) execute inside `session.withTransaction(...)` with `AcademicYear.mutationEpoch` fencing.
- **Standalone MongoDB (`isTransactionSupported() === false`):**
  - Dedicated `/api/attendance*` endpoints and the new single-operation scoped endpoints execute with explicit **standalone compensation rollback** (capturing prior collection snapshots and restoring/reverting collection mutations if `AcademicStore.save()` fails). Verified directly in `scripts/test-academic-security.js` Tests 29–30 against standalone `MongoMemoryServer`.
  - Monolithic `POST /api/academic/sync` continues failing closed with **`503 TRANSACTIONS_REQUIRED`** (`atomicTransactionsSupported: false`) on standalone MongoDB (verified in Test 31), because multi-collection batch sync requires true multi-document transactions.

---

## 7. Frontend Changes

Updated [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js):
- **Sync Helpers:** Added `getActiveOperationalAcademicYear()`, `formatScopedApiError()`, and `syncSubjectAttendanceFromServer()`. Updated `saveAcademicData(options)` and `updateStudentOverallAttendance(subjectId, options)` to skip automatic monolithic backend sync when `currentUser.role === "faculty"` or `skipBackendSync: true`, and guarded `syncAcademicDataToBackend()` against faculty invocation.
- **Attendance (`initAttendancePage`):** Hydrates active subject logs via `GET /api/attendance`, fetches live session records on `#submitAttDetailsBtn`, saves via `POST /api/attendance` / `PUT /api/attendance/:id`, deletes single logs via `DELETE /api/attendance/:id`, and clears subject logs via `DELETE /api/attendance/subject/:subject` — all wrapped in `withActionLock`, updating local state only after server confirmation and preserving unsaved selections on error.
- **CIE Marks (`initMarksPage`):** Routes `maxMarksConfigForm` to `PUT /api/academic/marks-config` and `marksBatchForm` to `PUT /api/academic/marks` (submitting only `filteredStudents` CIE entries), preserving entered inputs and `#marksUnsavedWarning` on server/network failure.
- **Assignments (`initAssignmentsPage` & global click delegation):** Routes creation to `POST /api/academic/assignments` (using `getFacultySubjectDivision()`), faculty status toggles to `POST /api/academic/assignment-status`, single deletes to `DELETE /api/academic/assignments/:id`, and bulk clear to `DELETE /api/academic/assignments/subject/:subject` (removing duplicate `#btnClearAllAssignments` listener so clear triggers one `confirm()` and one API call).
- **Notes & Notices (`initNotesPage`, `initNoticesPage`):** Routes note upload/delete to `POST /api/academic/notes` & `DELETE /api/academic/notes/:id` (using `getFacultySubjectDivision()`), and notice publish/delete to `POST /api/academic/notices` & `DELETE /api/academic/notices/:id` while preserving existing notice audience/push targeting (`H-3` out of scope).

---

## 8. Exact Files Created and Modified

- **Modified:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js) — Added `DELETE /api/attendance/subject/:subject`, `runScopedYearWrite()`, `rejectUnexpectedKeys()`, `resolveScopedOperationalYear()`, and dedicated endpoints `/api/academic/marks-config`, `/api/academic/marks`, `/api/academic/assignments*`, `/api/academic/notes*`, `/api/academic/notices*`.
- **Modified:** [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) — Migrated all faculty Attendance, Marks, Marks Config, Assignments, Notes, and Notices operations away from `syncAcademicDataToBackend()`.
- **Modified:** [scripts/test-academic-security.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-academic-security.js) — Added FP2 Replica-Set Tests 23–28 and Standalone `MongoMemoryServer` Phase Tests 29–31.
- **Created:** [docs/faculty-portal/round-fp2-academic-sync-repair-report.md](file:///c:/Users/Asus/Documents/CampusSphere/docs/faculty-portal/round-fp2-academic-sync-repair-report.md) — This Round FP2 report.

*(Zero temporary files remain in workspace or scratch storage; all pre-existing modified/untracked files were preserved untouched.)*

---

## 9. Test Commands & Actual Results

| Command | Result | Scope & Notes |
| :--- | :--- | :--- |
| `node --check server.js; node --check public/script.js` | **PASS** | Zero syntax errors. |
| `npm run test:xss-lint` | **PASS (90/90)** | 0 unescaped interpolations in `innerHTML`. |
| `npm run test:ux` | **PASS (40/40)** | Action locks, error recovery, and accessible feedback checks passed. |
| `npm test` (7 core suites) | **PASS (exit 0)** | `test-production-auth-config.js` (35/35), `test-sensitive-data-audit.js`, `test-prompt27-light-mode-enforcement.js`, `test-prompt33-card-hover-stability.js`, `test-prompt23-mobile-screen-fit.js`, `test-prompt22-mobile-responsive.js` (30/30), `test-faculty-workflows.js` (19/19). |
| `node scripts/test-user-api-security.js` | **PASS (36/36)** | Replica-set isolated DB (`MongoMemoryReplSet`); includes FP1 S-1 checks. |
| `node scripts/test-academic-security.js` | **PASS (31/31)** | Replica-set Phase (Tests 1–28, including FP1 S-2–S-7 & FP2 Tests 23–28) + Standalone `MongoMemoryServer` Phase (Tests 29–31). |

*(Note: Loopback socket binding for `MongoMemoryServer`/`MongoMemoryReplSet` and Chrome CDP in Windows sandbox requires `BypassSandbox: true`; isolated local `127.0.0.1` `*_test` DBs were used exclusively.)*

---

## 10. Browser QA Results

Verified live in headless Chrome CDP against an isolated local `MongoMemoryReplSet` server with an unrelated unversioned historical notice seeded in `AcademicStore` (`5 / 5` assertions passed, `0` console errors, `0` HTTP `5xx` responses):
1. **Marks QA:** Missing marks rendered `"Awaiting Marks"`; `PUT /api/academic/marks` saved authorized marks while preserving `internal2: null`; rapid double-click sent only locked scoped request(s); simulated network failure preserved entered input (`19`); **0 calls** to `/api/academic/sync`.
2. **Assignments, Notes & Notices QA:** Published assignment via `POST /api/academic/assignments`, toggled status via `POST /api/academic/assignment-status`, cleared subject assignments via `DELETE /api/academic/assignments/subject/:subject` with a **single `confirm()`** prompt, uploaded study notes via `POST /api/academic/notes`, published notice via `POST /api/academic/notices` — **0 calls** to `/api/academic/sync`.
3. **Attendance QA:** Loaded roster via `GET /api/attendance`; students initialized to `Not Marked` with no `Mark All Present`; incomplete save blocked; rapid double-click on Save fired exactly **1** `POST /api/attendance`; reloading the date restored the saved session and updated via **1** `PUT /api/attendance/:id`; **0 calls** to `/api/academic/sync`.
4. **Admin QA:** Administrator login and `POST /api/academic/sync` succeeded (`200 OK`) when operating on clean versioned admin store state.

---

## 11. Remaining Limitations

1. **Administrator Monolithic Sync (`POST /api/academic/sync`):** Preserved per FP2-E for administrator workflows; continues to require a replica-set deployment (`503 TRANSACTIONS_REQUIRED` on standalone) and rejects unversioned historical records (`409 IMMUTABLE_RECORD`) if present in the payload.
2. **Excluded Audit Items (Reserved for Subsequent Rounds):** `C-2` (timetable save `academicYear` omission in `saveTimetableDoc`), `H-1` (dashboard timetable source), `H-3` (notice recipient division/semester targeting & push scoping), and medium/low UI/UX items remain intentionally untouched in Round FP2.
3. **Standalone Multi-Collection Transactions:** While standalone compensation rollback covers dedicated `/api/attendance*` and scoped `/api/academic/*` routes cleanly, true ACID multi-document isolation remains exclusive to replica-set/sharded MongoDB deployments.

---

## 12. Production Atlas Safety Confirmation

- **Confirmed:** Zero connections, reads, writes, or migrations were attempted against production MongoDB Atlas during Round FP2 implementation or verification.
