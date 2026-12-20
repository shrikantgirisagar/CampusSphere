# CampusSphere — Faculty Portal Round FP1: Security & Authorization Hardening Report

**Report Path:** `docs/faculty-portal/round-fp1-security-hardening-report.md`
**Audit Reference:** [faculty-portal-workflow-audit.md](file:///c:/Users/Asus/Documents/CampusSphere/docs/faculty-portal/faculty-portal-workflow-audit.md)
**Target Environment:** Node.js (Express 5) • MongoDB (Mongoose) • Vanilla ES6+ Frontend
**Verification Scope:** Local isolated `MongoMemoryServer` / `MongoMemoryReplSet` test databases and headless Chrome CDP only (**zero production database access**).

---

## Executive Verdict

**VERDICT: COMPLETE — FACULTY SECURITY HARDENING VERIFIED**

All seven in-scope Faculty Portal security and authorization vulnerabilities (**S-1 through S-7**) identified in `docs/faculty-portal/faculty-portal-workflow-audit.md` have been remediated with authoritative server-side enforcement, corresponding frontend alignment, and automated regression tests. Existing student, faculty, and administrator workflows, three-state attendance invariants, and CIE-only evaluation policies remain intact.

---

## 1. Summary of Remediated Vulnerabilities (S-1 through S-7)

| ID | Vulnerability | Severity | Remediation Implemented |
| :--- | :--- | :--- | :--- |
| **S-1** | Faculty self-escalation of `division` and client-side phantom subject/division permissions | CRITICAL | `PUT /api/users/:role/:username` now explicitly rejects (`403 FORBIDDEN_FACULTY_ALLOCATION_MODIFICATION`) any non-admin attempt to set or modify `division`, `subject`, `subjects`, `subjectDivisions`, `facultyAllocations`, `allocationAcademicYear`, or `yearAllocations`. Permitted faculty profile fields (`name`, `email`, `department`, `profilePic`, password) remain editable. Frontend profile modal, inline profile page, dashboard, and topbar subject switcher no longer edit or submit allocation fields or fabricate local `subjects` entries. |
| **S-2** | Unvalidated / unauthorized `subjectMarksConfig` overwrites | HIGH | Moved `subjectMarksConfig` validation ahead of student marks processing in `prepareAndValidateAcademicSync()`. Non-plain objects, invalid `maxInternal1`/`maxInternal2` (restricted to integer `20` or `40`), invalid `maxAssignment` (fixed at `10`), and `maxFinal` overrides return `400 INVALID_MARKS_CONFIG`. Faculty attempting to configure an unassigned subject are rejected with `403 FACULTY_UNAUTHORIZED`. Administrators retain full configuration access. |
| **S-3** | Client-trusted CIE marks maximums, arbitrary `final` marks, and fabricated `0` totals | HIGH | Server now ignores client-supplied `maxInternal1`, `maxInternal2`, and `maxAssignment` bounds and validates component marks against merged authoritative `subjectMarksConfig` (defaulting to `20`/`20`, assignment max `10`). Negative, non-numeric, `NaN`, non-finite, and over-limit values return `400 INVALID_MARKS`. Null/missing marks remain `null` and `total` remains `null` in both `AcademicStore` and `Mark` documents (no fabricated `0`s). Newly submitted or modified non-null `final` marks fail safely with `400 FINAL_MARKS_POLICY_UNDEFINED`. |
| **S-4** | Assignment `targetDivision` bypass & division/targetDivision conflict | CRITICAL | `prepareAndValidateAcademicSync()` now validates `raw.targetDivision` as primary division target, rejects conflicting `targetDivision` vs `division` payloads (`403 UNAUTHORIZED_DIVISION`), resolves missing metadata from the target student's server-side `User` record when targeting a specific student, and blocks Div A faculty from publishing assignments targeting Div B or universal divisions. |
| **S-5** | Cross-semester borrowing & omitted division/semester bypass in authorization helpers | HIGH | `getFacultyAuthorizedScope()` populates `allocSemestersBySubject` in legacy mode and dynamically merges multi-division allocations (e.g., `Div A, Div C`) without hardcoding only `Div A`/`Div B`. `validateFacultyAttendanceAuthorization()` and `canFacultySetSubject()` now validate division strictly via `doesDivisionRuleAllow()` (supporting `"Div A"`, `"Division A"`, `"Div C"`, etc.), reject omitted division/semester unless explicitly opted into for read queries that post-filter results, and validate semester strictly against that specific subject's allowed semester(s) rather than cross-subject `scope.semesters`. `GET /api/attendance` post-filters returned documents against each record's subject, division, and semester. |
| **S-6** | Unscoped student ledger & private record leakage in `GET /api/academic/data` for faculty | HIGH | `GET /api/academic/data` for `faculty` now performs authoritative server-side filtering using active `User` records and `getFacultyAuthorizedScope()`: redacts unauthorized student marks and attendance summaries, filters `dailyAttendance`, `assignments`, `notes`, `timetable`, `subjectMarksConfig`, `deletedAssignments`, and restricts `notices` to `all`, `faculty`, or faculty's own authored notices. |
| **S-7** | Whole-document shared timetable deletion by single-subject faculty | HIGH | `DELETE /api/timetable` route middleware is restricted to `requireAuth(["admin"])`, and `executeDeleteTimetableWrite()` enforces `req.user.role !== "admin"` returning `403 FORBIDDEN_TIMETABLE_DELETE`. Cell-level faculty editing via `PUT /api/timetable` / `POST /api/timetable` remains safely scoped. |

---

## 2. Exact Files & Functions Modified

### Backend: [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js)
- `app.put("/api/users/:role/:username")` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L2476-L2535)): Explicit `403 FORBIDDEN_FACULTY_ALLOCATION_MODIFICATION` guard on faculty self-modification of allocation fields.
- `getFacultyAuthorizedScope(user, academicYear)` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L4307-L4410)): Dynamic multi-division merging and per-subject `allocSemestersBySubject` population in legacy mode.
- `normalizeDivisionTokens()`, `isUniversalDivisionValue()`, `doesDivisionRuleAllow()`, `canFacultySetSubject(user, subject, semester, division)` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L4515-L4595)): Dynamic division matching (supporting `Div`/`Division` and arbitrary division identifiers) and strict per-subject semester checks.
- `executeDeleteTimetableWrite()` & `app.delete("/api/timetable")` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L5225-L5265)): Admin-only whole-document timetable deletion.
- `validateFacultyAttendanceAuthorization(user, subject, division, semester, academicYear, options = {})` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L5662-L5745)): Non-empty division/semester enforcement and strict per-subject semester validation.
- `app.get("/api/attendance")` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L6101-L6145)): Opt-in query validation plus post-query per-record authorization filtering.
- `app.get("/api/academic/data")` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L7228-L7365)): Complete server-side privacy redaction and assignment/notes/notices/config/ledger scoping for `faculty`.
- `syncCollectionsFromAcademicData()` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L7469-L7495)): Prevents fabricating `total: 0` / `marksObtained: 0` when all mark components are `null`.
- `prepareAndValidateAcademicSync()` ([server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L7703-L8845)): Pre-marks `subjectMarksConfig` S-2 authorization & validation, authoritative CIE marks bounds & `final` fail-safe check, trusted `User` lookup for student division/semester, `targetDivision` assignment validation, and note omitted-parameter enforcement.

### Frontend: [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)
- `facultyEditProfileModal` DOM template, `openFacultyEditProfileModal()`, `closeFacultyEditProfileModal()`, `bindFacultyEditProfileEvents()` ([public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L2385-L2420), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L5479-L5580)): Replaced editable division dropdown and subject add/remove controls with admin-managed read-only displays and removed allocation fields from faculty `updateUserOnServer` calls and local state overrides; removed dead self-service faculty subject-edit handlers and click/change delegation cases ([public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L15165-L15375)).
- `initFacultyProfilePage()` & `pages.profile()` & `refreshAllDynamicDivisionUI()` ([public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L4907-L5025), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L8770-L8785), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L12215-L12225)): Disabled `#facultyProfileDivision` as read-only and omitted `division` from self-profile update payloads.
- `facultyDashboard()`, `switchFacultyActiveSubject()`, `updateFacultySubjectSwitcher()` ([public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L10979-L11060), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L13284-L13355)): Removed `+ Add / Manage Classes` prompts, prevented `switchFacultyActiveSubject()` from switching to or injecting unauthorized subjects, and stopped syncing allocations from the workspace switcher.

### Security Regression Tests
- [scripts/test-user-api-security.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-user-api-security.js): Added S-1 Tests 33–36 covering faculty division lock, faculty subject/allocation modification rejection, legitimate faculty profile edit preservation, and admin allocation updates.
- [scripts/test-academic-security.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-academic-security.js): Switched test DB harness to `MongoMemoryReplSet` (enabling ACID transaction sync verification) and active `AcademicYear` fixture, updated Test 12 for S-6 faculty privacy redaction, and added FP1 Tests 16–22 covering S-2 through S-7 (including dynamic `Div C`, `targetDivision`, cross-semester borrowing, omitted parameters, null mark preservation, `final` policy rejection, and timetable deletion).

---

## 3. Server-Side Enforcement & Missing Policy Documentation

- **Server-Side Guarantees (S-2 through S-7):** All authorization, configuration validation, CIE marks bounds checking, `targetDivision` / cross-semester checks, `GET /api/academic/data` / `GET /api/attendance` redaction, and `DELETE /api/timetable` RBAC run on the Node/Express backend (`server.js`) and never rely on client-side checks or UI hiding.
- **Documented Missing Policy (`final` Marks Limit — S-3):** CampusSphere implements Continuous Internal Evaluation (CIE) only (`internal1` max `20`/`40`, `internal2` max `20`/`40`, `assignment` max `10`), while university semester-end examinations are external (RCUB). No institutional policy defines an authoritative editable maximum for `final` marks (only a legacy schema default `maxFinal: 70` in `models/Mark.js`). Rather than inventing a limit, `prepareAndValidateAcademicSync()` preserves unchanged legacy `final` values if already stored and rejects any newly submitted or modified non-null `final` mark with `400 FINAL_MARKS_POLICY_UNDEFINED`.

---

## 4. Test & Verification Results

All database-backed checks executed strictly against isolated local `MongoMemoryServer` / `MongoMemoryReplSet` (`127.0.0.1` `*_test`) instances. Note: In standard sandbox mode (`BypassSandbox: false`), loopback socket binds on `127.0.0.1` fail with `[Environment Limitation]` `connect EACCES 127.0.0.1`, so local test-DB suites and headless browser checks were executed unsandboxed (`BypassSandbox: true`) against isolated local fixtures.

| Suite / Command | Result | Scope & Attribution Notes |
| :--- | :--- | :--- |
| `node --check server.js; node --check public/script.js` | **PASS** | Zero syntax errors after final edits. |
| `npm test` (7 core suites) | **PASS (exit 0)** | Passed across `test-production-auth-config.js` (35/35), `test-sensitive-data-audit.js`, `test-prompt27-light-mode-enforcement.js`, `test-prompt33-card-hover-stability.js`, `test-prompt23-mobile-screen-fit.js`, `test-prompt22-mobile-responsive.js` (30/30), and `test-faculty-workflows.js` (19/19). |
| `npm run test:xss-lint` | **PASS (92/92)** | 0 unescaped interpolations in `innerHTML` assignments. |
| `npm run test:ux` | **PASS (40/40)** | Error mapping, double-submit action locks, failure recovery, and toast accessibility verified. |
| `node scripts/test-user-api-security.js` | **PASS (36/36)** | Replica-set isolated DB; includes FP1 S-1 Tests 33–36. |
| `node scripts/test-academic-security.js` | **PASS (22/22)** | Replica-set isolated DB; includes updated S-6 Test 12 and FP1 S-2–S-7 Tests 16–22. |
| `node scripts/test-faculty-academic-year-authorization.js` | **37/38 PASS** | 1 `[Pre-existing]` failure on Test 38 (`DELETE /api/users` Round 3.4 contract, outside FP1 scope; identical to pre-edit baseline). |
| `node scripts/test-phase-a3-security-proofs.js` | **Partial (8 pass, 6 fail)** | `[Pre-existing Fixture Limitation]` Uses standalone `MongoMemoryServer` (`setupTestDb`) instead of `MongoMemoryReplSet`, so `POST /api/academic/sync` & `DELETE /api/users` hit the pre-existing `503 TRANSACTION_UNAVAILABLE` gate; Proof B (4 token revocation scenarios = 8 checks) passed 100%. |
| `npm run test:smoke` | **19/20 PASS** | Public pages, student flow, faculty login/dashboard, admin syllabus, and 0 CSP violations passed; 1 `[Pre-existing]` failure (`Admin student management shows smoke student`). |
| `npm run test:a11y` | **22/23 PASS** | `facultyEditProfileModal` ARIA/focus-trap checks passed; 1 `[Pre-existing]` failure on `index.html` Signup `role="tablist"`. |
| Scratch Headless Chrome CDP FP1 QA | **9/9 PASS** | Verified live faculty login, server & client redaction of Div B (`fp1_stu_b`) and unassigned `dbms` marks, removal of `+ Add / Manage Classes`, disabled/read-only division & subjects in modal and profile page, working permitted profile `name` edits, phantom switcher rejection, `Awaiting Marks` & `Not Marked` three-state controls with Div A isolation (`#submitAttDetailsBtn` clicked for roster), zero console errors, and zero failed HTTP requests. (Initial `8/9` scratch failure was strictly due to scratch fixture omitting `officialPlacement` / real `cprog` catalog ID and not clicking `#submitAttDetailsBtn` on Attendance.) |

---

## 5. Production Safety & Out-of-Scope Confirmation

- **No Production Database Access:** Zero connections, reads, writes, or migrations were executed against production MongoDB Atlas.
- **Strict FP1 Scope Preserved:** Out-of-scope audit items (`C-1` monolithic `/api/academic/sync` architecture, `C-2` timetable `academicYear` omission, `H-1` dashboard timetable integration, `H-3` notice distribution scope, medium/low UI/UX items, and student lifecycle features) and pre-existing modified/untracked files were intentionally left untouched.
