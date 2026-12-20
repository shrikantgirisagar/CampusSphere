# CampusSphere — Final Cross-Portal Functional & Security Regression Audit

**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Institution:** Bharatesh College of Computer Applications, Belagavi
**Audit Date:** 2026-12-05
**Mode:** Strictly Read-Only Comprehensive Audit (Zero source, test, config, or production database modifications)

---

## 1. Executive Verdict

**VERDICT: `PARTIAL` (Functional & Security Core Solid; High-Impact Cross-Portal Gaps Remain Before Unqualified Production Sign-Off)**

CampusSphere’s Phase 8 student lifecycle engine (`Rounds 4A–4F`), Head-Admin progression & manual exclusion safeguards, Faculty Portal scoped APIs (`Rounds FP1–FP5`), token-version revocation mechanism, and static XSS sanitization (`91/91` checks) are largely cohesive and verified by isolated replica-set integration suites (`36/36` user security, `39/39` academic security, `37/37` semester progression, `17/17` official placement, `28/28` lifecycle foundation, `22/22` admission/registration, `49/49` push notifications, `43/43` real-database integration).

However, direct read-only inspection of the active codebase identified **two Critical/High functional bugs** and **multiple High/Medium cross-portal placement-truthfulness, year-scoping, and session-lifecycle inconsistencies**:
1. **`POST /api/syllabus` throws `500 ReferenceError: config is not defined`** at [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L12388) after writing the MongoDB `Syllabus` document (and deleting the newly uploaded file inside the `catch` block).
2. **Unverified Student `division` / `semester` Splits Student Views from Faculty/Official Rosters:** Student self-edits via `PUT /api/users/student/:username` update mutable `division` and `semester` without `validateDivisionForCourseYear` (`server.js:2619-2645`), keep `officialPlacement` unchanged (`placementState = "student_modified_pending_review"`), and immediately drive `GET /api/academic/data` (`server.js:7514-7515`), `GET /api/timetable` (`server.js:4800-4804`), `GET /api/academic/attachments/:filename` (`server.js:9810-9811`), Student Portal pages (`dashboard`, `profile`, `attendance`, `marks`, `notes`, `timetable`, `notices`), faculty-side `GET /api/academic/data` / `PUT /api/academic/marks` / `POST /api/academic/assignments` fallbacks, and push-notification targeting (`services/pushNotificationService.js:402-407, 464-469, 564-576`).
3. **Syllabus & Legacy Academic-Year Leaks:** `GET/DELETE /api/syllabus/:yearLevel` omit `academicYear` in database queries (`server.js:12212, 12235, 12560`), `GET /api/academic/data` leaks unyear-filtered `dailyAttendance`, `facultyNotices`, legacy `timetable`, and active-year notices to graduated students when called without `?academicYear=`, and `PATCH /api/users/:role/:username/status` (`server.js:3391-3560`) lets any Regular Admin set `graduated` without `StudentLifecycleLedger` recording.
4. **Frontend Session & UX Desyncs:** `logout()` (`public/script.js:12231`) does not call `POST /api/auth/logout` to revoke the JWT on the server, `switchFacultyActiveSubject()` (`public/script.js:14083-14102`) is overwritten every 12s by `executeUniversalAutoSync()`, and the Student Dashboard always renders `--` for object-based CIE scores (`public/script.js:8984`) and `"Active Enrollment"` even for graduated accounts (`public/script.js:8853-8856`).

---

## 2. Audit Scope and Tested Environment

- **Audit Boundaries Enforced:**
  - Read-only inspection of backend (`server.js`, `models/*`, `services/*`), frontend (`public/index.html`, `public/script.js`, `public/js/*`), and existing test scripts (`scripts/*`).
  - Zero edits to application source files, test scripts, configuration files, or `.env`.
  - Zero connections or queries executed against production MongoDB Atlas (`.env` production URIs were avoided; suites requiring `dotenv` that target `MONGODB_URI` directly such as `test-courses-syllabus.js` and `test:static` Section 3 against live sockets were **not** run unsandboxed).
  - All integration suites were executed against isolated disposable `MongoMemoryServer` / `MongoMemoryReplSet` instances cleanly torn down at completion.
- **Documentation & Baseline Reviewed:**
  - Root `AGENTS.md`, `docs/round-2-account-lifecycle-foundation-implementation-report.md`, `docs/round-3-student-admission-registration-implementation-report.md`, `docs/phase8/round-4b` through `round-4f` implementation/verification reports, and `docs/faculty-portal/` (`faculty-portal-workflow-audit.md` and `round-fp1` through `round-fp5`).
- **Git Workspace Note:** Pre-existing modified/untracked files were preserved throughout; running `npm test` executed `test-sensitive-data-audit.js`, which updates `data/sanitized/database.json` and `data/sanitized/users.json` (both already modified in the baseline workspace).

---

## 3. Portal-by-Portal Functional Summary

### A. Public Portal (`#publicHome`, `#loginPage`, `#signupPage`)
- **Verified Working:**
  - Student-only self-registration is enforced on both client (`#pageSignupRole` hidden input at `public/index.html:1047`, `setPageSignupRole()` at `public/script.js:14452-14468`, hardcoded `const role = "student"` at `public/script.js:14744`) and server (`POST /api/users` returns `403` for non-student creation without admin auth, verified by `test-student-admission-registration.js`).
  - Active academic-year lookup (`GET /api/academic-years/active`), cohort admission stamping (`admissionYear`), and initial `officialPlacement` provisioning (`registration_verified`) work as designed.
  - Duplicate username/email enforcement returns `409 Conflict` from `POST /api/users` and surfaces cleanly in `#pageSignupMessage` via `createUserOnServer()` (`public/script.js:1026-1028`), even though unauthenticated `GET /api/users/public` returns `[]` (`test-user-api-security.js` passes `36/36`).
  - Login brute-force rate limiting (`skipSuccessfulRequests`, dedicated limiter, HTTP `429` + `Retry-After`) passes `23/23` (`test-login-rate-limit.js`).
- **Gaps / Observations:**
  - `#pageSignupForm` (`public/script.js:14806-14807`) still calls `saveAcademicData()` and `saveUsers()` immediately after student registration, firing an unnecessary no-op `saveUsers()` and a client-side `403` promise return from `syncAcademicDataToBackend()` (`public/script.js:12350-12357`) prior to hydration.
  - Legacy accessibility test `test-prompt26-accessibility-browser.js` fails 1 static assertion (`Signup role-tabs container has role="tablist"`) because Round 3 converted signup to student-only without updating the test (`[Pre-existing]`).

### B. Student Portal (`public/script.js`, `server.js`)
- **Verified Working:**
  - `pages.advancement()` (`renderStudentAdvancementBody`) accurately distinguishes `officialPlacement` from `editablePlacement`, renders placement divergence warnings (`student_modified_pending_review`), submits/cancels advancement requests, fetches ledger history (`/api/users/student/:username/ledger`), and respects read-only graduated archive locks.
  - `pages.marks()` properly computes CIE component scores (`internal1`, `internal2`, `assignment`) without fabricating zeros (`Not posted` / `Awaiting Marks` / `Pending Evaluation`).
  - Graduated accounts display the read-only Alumni Archive banner on `pages.profile()` (`public/script.js:9015-9070`), hide profile edit buttons, and block assignment status toggling on click (`public/script.js:12427-12430`).
- **Gaps / Defects:**
  - **Editable vs Official Placement Split:** `getSubjectsForStudent(currentUser)` without `{ useOfficial: true }` and all Student Portal views (`dashboard`, `profile`, `attendance`, `marks`, `notes`, `timetable`, `notices`) use `currentUser.semester` and `currentUser.division` rather than `officialPlacement`. Server `GET /api/academic/data` (`server.js:7514-7515`) and `GET /api/timetable` (`server.js:4800-4804`) do the same.
  - **Student Dashboard CIE & Status Bugs:** `pages.dashboard()` checks `typeof record.marks[s.id] === "number"` (`public/script.js:8984`), causing modern object-shaped CIE records to always show `--`; it also hardcodes `"Active Enrollment"` (`public/script.js:8853-8856`) even when `status === "graduated"`.
  - **Cross-Year / Synthetic Attendance Bleed:** `GET /api/academic/data` (`server.js:7588-7598`) returns all `dailyAttendance` entries matching the student's division/semester (including sessions where the student has no record entry and across academic years), and `getSubjectClassesSummary()` (`public/script.js:1715-1743`) aggregates without filtering by `academicYear`/`semester` and fabricates `classesTaken = 20` when only a legacy numeric percentage exists.
  - **Graduated Student UI & Notice Bleed:** `pages.assignments()` (`public/script.js:10654`) still renders `.btn-student-toggle-status` buttons for graduated students (blocking only on click), and `GET /api/academic/data` (`server.js:7538-7560`) grants active-year notices to graduated students when `requestedYear` is omitted.

### C. Faculty Portal (`FP1–FP5` Verification Summary)
- **Verified Working:**
  - `test-faculty-workflows.js` (`19/19`), `test-user-api-security.js` (`36/36`), and `test-academic-security.js` (`39/39`) verify FP1–FP5 hardening: self-escalation blocks on `division`/`subjects`/`subjectDivisions`/`facultyAllocations`, scoped `/api/attendance`, `/api/academic/marks`, `/api/academic/assignments`, `/api/academic/notes`, `/api/notices`, authoritative `Timetable` persistence (`FP3`), and UI/UX responsive/accessibility fixes (`FP5`).
- **Gaps / Defects:**
  - **Active Subject Switcher Overwritten Every 12s:** `switchFacultyActiveSubject(subjectId)` (`public/script.js:14083-14102`) mutates `currentUser.subject` locally and calls `saveUsers()` (which silently no-ops for faculty at `public/script.js:917`); the next `executeUniversalAutoSync()` -> `hydrateUsersFromServer()` (`public/script.js:947`) resets `currentUser.subject` back to the server profile value.
  - **Legacy Faculty Without `user.academicYear`:** `getFacultyAuthorizedScope()` (`server.js:4401-4416`) skips its legacy year check if `!user.academicYear`, permitting cross-year access when `facultyAllocations` is absent and `user.academicYear` is empty.
  - **`GET /api/academic/data` Faculty Notices Unfiltered by Year:** `facultyNotices` (`server.js:7734-7740`) does not filter notices by `academicYear`.
  - **Faculty Scoped Endpoints Reading Student Mutable Fields:** `server.js:7663-7664`, `10475-10481`, and `10766` read `dbStu.division`/`dbStu.semester` rather than `officialPlacement` for faculty data scoping and marks/assignment checks (though `getStudentsForSubject` on the client at `public/script.js:199-205` uses `getAuthoritativeStudentPlacement()`).

### D. Admin Portal (`public/script.js`, `server.js`, `services/*`)
- **Verified Working:**
  - Dynamic user counts (`adminDashboard()` at `public/script.js:11932-11933`), Head-Admin-only semester progression batch preview/execute (`X-Idempotency-Key`, stale-preview detection, `excludedStudentIds` manual exclusions from Round 4F, Sem-6 auto-graduation), batch history inspection, graduation correction, placement reconciliation modal, division cascade sync, and faculty allocation editing are wired and pass `test-round4b` (`17/17`) and `test-round4c` (`37/37`).
- **Gaps / Defects:**
  - **Syllabus Upload `500` & Year Scoping Bugs:** `POST /api/syllabus` (`server.js:12388`) references undefined `config.yearTitle` instead of `courseMeta.yearTitle`, throwing a `ReferenceError` after persisting the DB record and deleting the uploaded PDF on catch; `GET/DELETE /api/syllabus/:yearLevel` (`server.js:12212, 12235, 12560`) omit `academicYear` in MongoDB queries/deletes.
  - **Regular Admin Graduation Bypass:** `PATCH /api/users/:role/:username/status` (`server.js:3391-3560`) uses `requireAuth(["admin"])` instead of `requireHeadAdmin()`, allowing any Regular Admin to set `graduated`/`active` without updating `StudentLifecycleLedger` or `officialPlacement`.
  - **Username Rename Ledger Orphan Risk:** `GET /api/users/student/:username/ledger` (`server.js:2880`) queries by `studentUsername` rather than `studentId`, and `PUT /api/users/:role/:username` username-rename sync (`server.js:2360-2514`) does not update `StudentLifecycleLedger`, `StudentAdvancementRequest`, or `ProgressionBatch`.

---

## 4. End-to-End Cross-Portal Workflow Verification

| # | Workflow | Status | Verified Behavior & Evidence |
|---|----------|--------|------------------------------|
| 1 | Public Registration -> Cohort & `officialPlacement` -> Login -> Student Portal | **PASS (with minor redundancy)** | `POST /api/users` enforces student-only role (`server.js:1798`), sets `admissionYear`, initial `officialPlacement`, and JWT (`test-student-admission-registration.js` `22/22`); post-signup client fires redundant no-op `saveUsers()` / `403` sync call (`public/script.js:14806`). |
| 2 | Student Profile Edit -> Divergence (`student_modified_pending_review`) -> Head Admin Reconciliation -> Sync | **PARTIAL** | Server preserves `officialPlacement` (`server.js:2661-2666`), and `placementService` reconciles + logs ledger (`test-round4b` `17/17`). However, `PUT /api/users/student/:username` skips `validateDivisionForCourseYear` (`server.js:2632`), and Student Portal + `GET /api/academic/data` render the unverified editable `semester`/`division`. |
| 3 | Faculty Attendance -> Student Dashboard/Attendance & 75% Margin | **PARTIAL** | Dedicated `/api/attendance` writes & auth (`FP2`) pass `39/39` (`test-academic-security.js`); 3-state & 75% formulas verified (`public/script.js:1745-1753`). Cross-year `dailyAttendance` leak in `GET /api/academic/data` (`server.js:7588-7598`) and `getSubjectClassesSummary` (`public/script.js:1715-1743`) remains. |
| 4 | Faculty Marks -> Student Marks Statement & Dashboard | **PARTIAL** | `/api/academic/marks` validation & auth pass (`test-academic-security.js`); `pages.marks()` displays components cleanly. `pages.dashboard()` shows `--` for object-shaped CIE marks (`public/script.js:8984`), and backend mark auth reads `dbStudent.division`/`semester` (`server.js:10475-10481`). |
| 5 | Faculty Notice/Assignment/Note -> Student View & Push Filtering | **PARTIAL** | Push eligibility tests pass `49/49` (`test-prompt29`), and FP4 notice targeting passes (`test-academic-security.js`). Remaining gaps: `facultyNotices` lacks year filter (`server.js:7734`), attachment/push checks read mutable `division`/`semester` (`server.js:9810-9811`; `pushNotificationService.js:405-406, 467-468, 565-572`). |
| 6 | Faculty/Admin Timetable -> Faculty Dashboard & Student Timetable | **PASS (with student placement caveat)** | `FP3` timetable academic-year save & Faculty Dashboard schedule hydration pass (`test-faculty-workflows.js` `19/19`). Student `GET /api/timetable` reads editable `req.user.semester`/`division` and allows `?academicYear=` without checking historical entitlement (`server.js:4800-4804`). |
| 7 | Student Advancement Request -> Head Admin Preview/Exclusions/Execute -> Ledger & UI Refresh | **PASS (with open-tab refresh caveat)** | Batch preview, exclusions (`excludedStudentIds`), idempotency, Sem advancement, and ledger events pass (`test-round4c` `37/37`). An already-open `advancement` tab skips re-render during background auto-sync (`public/script.js:4674-4676`) until manually refreshed. |
| 8 | Sem 6 Batch Graduation -> Token Revocation -> Read-Only Alumni Archive -> Head Admin Correction | **PARTIAL** | Batch Sem-6 graduation increments `tokenVersion` (`progressionService.js:1133`), triggering `401 -> handleSessionExpired()` (`public/script.js:677-740`), and `graduation-correction` passes (`test-round4c`). Caveats: Student Dashboard still shows `"Active Enrollment"` (`public/script.js:8853`), `GET /api/academic/data` leaks active notices when `?academicYear=` is omitted (`server.js:7538-7560`), and `PATCH /status` bypasses Head Admin/Ledger (`server.js:3391`). |
| 9 | Admin Division / Subject / Syllabus Management -> Cross-Portal Reflection | **PARTIAL** | Division cascade updates `ACADEMIC`, `USERS`, and backend collections cleanly (`test-academic-store-consistency.js` `34/34`); **however, `POST /api/syllabus` fails with `500` (`server.js:12388`)**, and `GET/DELETE /api/syllabus/:yearLevel` omit `academicYear` (`server.js:12212, 12235, 12560`). |

---

## 5. Security and RBAC Isolation Verification

- **Passed Controls:**
  - `requireAuth(roles)` + `tokenVersion` check (`test-user-api-security.js` `36/36`, `test-academic-security.js` `39/39`, `test-phase-a3-security-proofs.js` Proof B `8/8`).
  - Faculty self-escalation rejection on `PUT /api/users/faculty/:username` (`division`, `subjects`, `subjectDivisions`, `facultyAllocations`) (`test-user-api-security.js`).
  - Dynamic XSS escaping (`test-xss-lint.js` `91/91` pass, 0 unescaped `innerHTML` regressions).
  - Production `SESSION_SECRET` / secret hygiene (`test-production-auth-config.js`, `test-sensitive-data-audit.js` pass inside `npm test`).
  - Login brute-force protection (`test-login-rate-limit.js` `23/23`).
- **Security Findings:**
  1. **Client `logout()` (`public/script.js:12231-12285`) Does Not Call `POST /api/auth/logout`:** Clicking Logout clears `sessionStorage` in the browser but leaves the bearer JWT valid on the server until expiration (`public/js/auth.js:61` implements `logoutUser()` with `POST /api/auth/logout`, but `#logoutBtn` is bound to `script.js`'s `logout()` at lines `2964, 4593`).
  2. **Regular Admin Graduation / Status Bypass (`server.js:3391-3560`):** Regular Admins (non-Head-Admin) can mark a student `graduated` or revert `graduated -> active` via `PATCH /api/users/:role/:username/status`, bypassing `requireHeadAdmin()`, `ProgressionBatch`, and `StudentLifecycleLedger`.
  3. **Unvalidated Student `division` on `PUT /api/users/student/:username` (`server.js:2619-2645`):** Validates `(courseYear, semester)` via `User.validateBcaPlacement`, omitting `placementService.validateDivisionForCourseYear` validation for `nextDivision`.
  4. **Legacy Faculty Empty `academicYear` Scope Bypass (`server.js:4401-4416`):** When a legacy faculty account lacks `facultyAllocations` and has empty `user.academicYear`, `if (targetYear && user.academicYear)` does not trigger year restriction.
  5. **`GET /api/academic/attachments/:filename` & `GET /api/timetable` & `GET /api/academic/data` Student Scoping:** Rely on editable `req.user.division`/`semester` instead of verified `officialPlacement`; `GET /api/timetable` (`server.js:4804`) also accepts `?academicYear=` without verifying historical enrollment entitlement, and `GET /api/academic/data` includes division/semester `dailyAttendance` rows even if a student was absent from `att.records` (`server.js:7595-7597`).

---

## 6. Student Lifecycle, Progression, Graduation & Archive Verification

- **Core Pipeline Verified (`test-round4b` `17/17`, `test-round4c` `37/37`):**
  - Head-Admin batch preview, eligibility checking, manual exclusion (`excludedStudentIds`), CAS `__v` concurrency guards, `X-Idempotency-Key` replay safety, immutable `StudentLifecycleLedger` recording, Sem-6 automatic graduation (`status: "graduated"`, `tokenVersion++`), and Head-Admin `graduation-correction` work cleanly in replica-set MongoDB.
- **Lifecycle Gaps Found:**
  1. `GET /api/users/student/:username/ledger` (`server.js:2880`) queries `{ studentUsername: targetUser.username.toLowerCase() }` rather than `studentId: targetUser.id`, and username rename (`server.js:2360-2514`) does not update `StudentLifecycleLedger`, `StudentAdvancementRequest`, or `ProgressionBatch`.
  2. `PATCH /api/users/:role/:username/status` (`server.js:3496-3560`) transitions `status` without recording a `StudentLifecycleLedger` event.
  3. Graduated archive leak on `GET /api/academic/data`: when a graduated student calls `GET /api/academic/data` without `?academicYear=`, `scopedNotices` uses active year (`server.js:7538-7557`) prior to checking `isGraduatedStudent` (`7559`).

---

## 7. Academic Year & Database Integrity Verification

- **Verified Working:**
  - Read-safety (`test-academic-year-read-safety.js` `22/22`), historical classification (`test-historical-classification.js` `51/51`), admission cohorts (`test-student-admission-cohort.js` `10/10`), lifecycle privacy (`test-academic-year-lifecycle-privacy.js` `19/19`), academic store consistency (`test-academic-store-consistency.js` `34/34`), and timetable/fallback isolation (`test-attendance-fallback-isolation.js` `13/13`, `test-attendance-fallback-integration.js` `12/12`) all pass.
  - `services/academicYearService.js:115-140` (`ensureBaselineYears` no-op, `getActiveAcademicYear` read-only strict check) guarantees zero silent fallback academic-year writes.
- **Data Integrity Gaps Found:**
  1. `POST /api/syllabus` (`server.js:12388`) crashes with `ReferenceError: config is not defined` after `Syllabus.create`/`save` (`12340-12370`), while `catch` deletes the uploaded PDF on disk (`12392-12394`), leaving an orphaned `Syllabus` DB record pointing to a missing file.
  2. `GET /api/syllabus/:yearLevel`, `GET /api/syllabus/:yearLevel/download`, and `DELETE /api/syllabus/:yearLevel` (`server.js:12212, 12235, 12560`) query/delete `Syllabus` without `academicYear`. Notably `DELETE` reads `{ yearLevel, academicYear }` (`12540`) and then executes `Syllabus.deleteOne({ yearLevel })` (`12560`).
  3. `GET /api/academic/data` returns `store.dailyAttendance` unfiltered by `targetStudentYear`, returns legacy `store.timetable` unfiltered (`server.js:7622`), and returns `facultyNotices` unfiltered by `academicYear` (`server.js:7734-7740`).

---

## 8. Institutional Invariant Check

| Invariant | Status | Notes |
|-----------|--------|-------|
| 55-subject NEP curriculum integrity & year mapping | **PASS** | Verified via `test-academic-store-consistency.js` (`34/34`) and `test-faculty-workflows.js` (`19/19`). |
| 3-state attendance (`P`/`A`/Unmarked), no Mark-All-Present, 75% margin formula | **PASS (with summary fallback caveat)** | `getSubjectClassesSummary()` implements exact 75% deficit/buffer formulas (`public/script.js:1748-1752`), verified by `test-attendance-fallback-isolation.js` (`13/13`); legacy numeric fallback synthesizes `classesTaken = 20` (`1741`). |
| CIE Marks (1st/2nd Internal `20`/`40`, Assignment `10`, no fabricated zeros) | **PASS** | Server bounds & null preservation verified by `test-academic-security.js` (`39/39`) and `pages.marks()` (`public/script.js:10354-10397`). |
| No Results Module / No SGPA or CGPA calculations | **PASS** | Zero university exam results or SGPA/CGPA modules added; CIE disclaimer preserved (`public/script.js:10435`). |
| Light-Mode Only (`color-scheme: light !important`), No Hero Images | **PASS** | Verified by `test-prompt27-light-mode-enforcement.js` (`npm test`) and homepage layout. |

---

## 9. Responsive UI, Accessibility & Frontend Verification

- **Automated Checks Passed:**
  - `test-prompt22-mobile-responsive.js`: `30/30` pass (`360px`–`1440px`).
  - `test-prompt23-mobile-screen-fit.js`: `25/25` pass (viewport overflow, touch targets, modal constraints).
  - `test-prompt28-error-loading-ux.js`: `40/40` pass (Suite 6 CDP skipped without running debug Chrome).
  - `test-prompt33-card-hover-stability.js`: Pass (static CSS/JS checks; CDP skipped).
  - `test-headless-smoke.js`: Page loads, student/faculty/admin logins, and `0 CSP violations` passed (`19/20`, 1 pre-existing admin-table smoke assertion failure).
- **Pre-Existing A11y Test Drift:**
  - `test-prompt26-accessibility-browser.js` (`22/23`): fails `Signup role-tabs container has role="tablist"` because `#signupPage` became student-only in Round 3.

---

## 10. Summary Table of Executed Test Suites

| Suite | Command / Mode | Result | Attribution & Notes |
|-------|----------------|--------|---------------------|
| Default Core Suite (`npm test` — 7 scripts) | `npm test` (sandboxed) | **ALL 7 PASS** | `test-production-auth-config`, `test-sensitive-data-audit`, `test-prompt27` (CDP skipped), `test-prompt33` (CDP skipped), `test-prompt23` (`25/25`), `test-prompt22` (`30/30`), `test-faculty-workflows` (`19/19`). |
| XSS Static Lint | `npm run test:xss-lint` (sandboxed) | **91 / 91 PASS** | Zero unescaped `innerHTML` interpolations. |
| Error & Loading UX | `npm run test:ux` (sandboxed) | **40 / 40 PASS** | Suite 6 CDP skipped. |
| Accessibility | `npm run test:a11y` (sandboxed) | **22 PASS, 1 FAIL** | `[Pre-existing]` stale signup `role="tablist"` check; Suite 5 CDP skipped. |
| Static Asset Integrity | `npm run test:static` (sandboxed) | **Sec 1–2 PASS, Sec 3 FAIL** | `[Environment Limitation]` sandbox `EACCES 127.0.0.1:53462` on Sec 3. |
| Admission Cohort | `node scripts/test-student-admission-cohort.js` | **10 / 10 PASS** | Verified. |
| AY Lifecycle Privacy | `node scripts/test-academic-year-lifecycle-privacy.js` | **19 / 19 PASS** | Verified. |
| Attendance Fallback Isolation | `node scripts/test-attendance-fallback-isolation.js` | **13 / 13 PASS** | Verified. |
| Historical Classification | `node scripts/test-historical-classification.js` | **51 / 51 PASS** | Verified. |
| AY Architecture | `node scripts/test-academic-year-architecture.js` | **23 / 23 PASS** | Verified. |
| AY Read Safety | `node scripts/test-academic-year-read-safety.js` | **22 / 22 PASS** | Verified. |
| AcademicStore Consistency | `node scripts/test-academic-store-consistency.js` | **34 / 34 PASS** | Verified. |
| Dynamic AY Configuration | `node scripts/test-academic-year-dynamic-configuration.js` | **23 PASS, 2 FAIL** | `[Pre-existing]` #22 expects `17` read-safety tests (now `22`); #23 runs `test-data-integrity-remediation.js` failing #16 literal string check. |
| Cross-Portal Fallback Removal | `node scripts/test-cross-portal-academic-fallbacks.js` | **10 PASS, 2 FAIL** | `[Test Drift]` Tests #1–2 regex didn't anticipate FP3's `getActiveOperationalAcademicYear() \|\| window.activeInstitutionalAcademicYear`. |
| Account Lifecycle Foundation | `node scripts/test-account-lifecycle-foundation.js` (isolated DB) | **28 / 28 PASS** | Verified. |
| Admission & Registration | `node scripts/test-student-admission-registration.js` (isolated DB) | **22 / 22 PASS** | Verified. |
| Official Placement & Ledger | `node scripts/test-round4b-official-placement-foundation.js` (isolated RS) | **17 / 17 PASS** | Verified. |
| Semester Progression & Graduation | `node scripts/test-round4c-semester-progression.js` (isolated RS) | **37 / 37 PASS** | Verified. |
| Attendance Fallback Integration | `node scripts/test-attendance-fallback-integration.js` (isolated RS) | **12 / 12 PASS** | Verified. |
| User API Security | `node scripts/test-user-api-security.js` (isolated DB) | **36 / 36 PASS** | Verified. |
| Academic API Security | `node scripts/test-academic-security.js` (isolated RS + Standalone) | **39 / 39 PASS** | Verified (`35/35` RS + `4/4` Standalone). |
| Push Notifications | `node scripts/test-prompt29-push-notifications.js` (isolated DB) | **49 / 49 PASS** | Verified. |
| Real Database Integration | `node scripts/test-real-database-integration.js` (isolated DB) | **43 / 43 PASS** | Verified. |
| Login Rate Limiter | `node scripts/test-login-rate-limit.js` (isolated DB) | **23 / 23 PASS** | Verified. |
| Faculty AY Authorization | `node scripts/test-faculty-academic-year-authorization.js` (isolated DB) | **37 PASS, 1 FAIL** | `[Pre-existing]` Round 3.4 `DELETE /api/users` standalone assertion. |
| XSS Security Suite | `node scripts/test-xss-security.js` (isolated DB) | **41 PASS, 12 FAIL** | `[Pre-existing]` Section 2 expects legacy sync/standalone behavior without `academicYear`. |
| Phase A3 Security Proofs | `node scripts/test-phase-a3-security-proofs.js` (isolated DB) | **Proof B 8/8 PASS; Proof A & C FAIL** | `[Pre-existing]` Proof A uses legacy `/api/academic/sync` schema; Proof C stops on `remainingAdmins` `2 !== 1`. |
| MongoDB Sync Safety | `node scripts/test-sync-safety.js` (isolated DB) | **FAIL (4 + TypeError)** | `[Pre-existing]` sends timetable sync without active `AcademicYear` or valid faculty allocations. |
| Headless Browser Smoke | `npm run test:smoke` (isolated DB) | **19 PASS, 1 FAIL** | `[Pre-existing]` Admin student table smoke check fails; logins + `0 CSP violations` pass. |

---

## 11. Prioritized Issue Register

### Critical
- **CRIT-01: `POST /api/syllabus` Deterministic `500 ReferenceError` & Orphaned DB State**
  - **Location:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L12313-L12396) (specifically line `12388`)
  - **Defect:** `courseMeta` is declared at line `12313`, but line `12388` evaluates `${config.yearTitle}`. `config` is undefined, throwing `ReferenceError` **after** `Syllabus.create`/`save` has already persisted the document (`12340-12370`), while `catch` deletes the uploaded PDF from disk (`12392-12394`) and returns HTTP `500`.

### High
- **HIGH-01: Student Self-Editable `division`/`semester` Used Instead of Verified `officialPlacement` Across Student Portal & APIs**
  - **Location:** `server.js` (`2619-2666`, `4800-4804`, `7514-7515`, `7663-7664`, `9810-9811`, `10475-10481`, `10766`), `services/pushNotificationService.js` (`402-407`, `464-469`, `564-576`), `public/script.js` (`160-191`, `8842-8851`, `9004-9027`, `9951`, `10352-10428`, `10825-10829`)
  - **Defect:** Students can self-edit `division`/`semester` via `PUT /api/users/student/:username` (without `validateDivisionForCourseYear` checking `division`). While `officialPlacement` correctly stays locked (`student_modified_pending_review`), nearly all student-facing views/endpoints and push notifications read the unverified editable fields, creating cross-portal divergence from faculty rosters (`getStudentsForSubject` uses `useOfficial: true`).
- **HIGH-02: Regular Admin Can Mutate `graduated` Status Outside Head-Admin Workflow & Ledger**
  - **Location:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L3391-L3560) (`PATCH /api/users/:role/:username/status`)
  - **Defect:** Route is protected by `requireAuth(["admin"])` instead of `placementService.requireHeadAdmin()`, and performs zero writes to `StudentLifecycleLedger` or `officialPlacement`.
- **HIGH-03: Syllabus `GET` / `Download` / `DELETE` Endpoints Omit `academicYear` Scoping**
  - **Location:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L12212), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L12235), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L12535-L12560)
  - **Defect:** `GET` queries `{ yearLevel }` without `academicYear`; `DELETE` fetches `{ yearLevel, academicYear }` (`12540`) and then executes `Syllabus.deleteOne({ yearLevel })` (`12560`), risking cross-year reads or deletion of another year’s syllabus.
- **HIGH-04: `GET /api/academic/data` & `GET /api/timetable` Cross-Year / Graduated / Unmarked Data Leaks**
  - **Location:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L4800-L4804), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L7502-L7600), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L7734-L7740)
  - **Defect:** Student `GET /api/academic/data` leaks active-year notices to graduated students when `?academicYear=` is omitted (`7538-7560`), omits `targetStudentYear` filtering on `store.dailyAttendance` and includes sessions where the student has no entry in `att.records` (`7588-7598`), returns legacy `store.timetable` (`7622`), and faculty `facultyNotices` (`7734-7740`) lacks `academicYear` filtering. `GET /api/timetable` (`4804`) accepts `?academicYear=` without checking historical entitlement.

### Medium
- **MED-01: Frontend `logout()` Does Not Revoke Bearer JWT on Server or Clear Global Caches**
  - **Location:** [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L12231-L12285) vs [public/js/auth.js](file:///c:/Users/Asus/Documents/CampusSphere/public/js/auth.js#L61-L86)
  - **Defect:** `#logoutBtn` calls `script.js`'s `logout()`, which drops `sessionStorage` locally without calling `POST /api/auth/logout` (`tokenVersion++`) and leaves `USERS`/`ACADEMIC`/year caches in memory.
- **MED-02: Student Dashboard Always Displays `--` for Object CIE Marks & `"Active Enrollment"` for Graduated Students**
  - **Location:** [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L8853-L8856), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L8984)
  - **Defect:** Line `8984` checks `typeof record.marks[s.id] === "number"` instead of computing totals from object CIE components; lines `8853-8856` hardcode `"Active Enrollment"`.
- **MED-03: Faculty Active Subject Switcher Overwritten by 12s Auto-Sync**
  - **Location:** [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L947), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L14083-L14102)
  - **Defect:** `switchFacultyActiveSubject()` saves locally and calls `saveUsers()` (no-op for faculty), so `hydrateUsersFromServer()` overwrites `currentUser.subject` every 12 seconds.
- **MED-04: Username Rename Desynchronizes Lifecycle Ledger/Batch Records & Legacy Faculty Year Fallback**
  - **Location:** [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L2360-L2514), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L2880), [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js#L4401-L4416)
  - **Defect:** `GET /api/users/student/:username/ledger` queries by mutable `studentUsername` instead of `studentId`, and rename does not sync `StudentLifecycleLedger` / `StudentAdvancementRequest` / `ProgressionBatch`. Additionally, `getFacultyAuthorizedScope()` grants cross-year access to legacy faculty without `facultyAllocations` if `user.academicYear` is empty.
- **MED-05: Student Open `Advancement` Tab Skips Auto-Sync Refresh & `getSubjectClassesSummary` Synthesizes `20` Classes**
  - **Location:** [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L1715-L1743), [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L4674-L4676)
  - **Defect:** `render()` early-returns on `advancement`/`progression` during `isUniversalSyncInProgress`, keeping `r4dStudentState` stale until manual refresh; `getSubjectClassesSummary()` omits year/semester filters and falls back to `classesTaken = 20` for legacy percentage numbers.

### Low
- **LOW-01:** `pages.assignments()` renders `.btn-student-toggle-status` in DOM for graduated accounts even though the click handler blocks action (`public/script.js:10654, 12427-12430`).
- **LOW-02:** `#pageSignupForm` invokes `saveAcademicData()` / `saveUsers()` unnecessarily after student signup (`public/script.js:14806-14807`).
- **LOW-03:** `closeSignupModal()` (`public/script.js:2627-2668`) does not clear `signupFacultySubjectDivisions` (mitigated by re-init in `openSignup()`).

---

## 12. Confirmed Pre-Existing Test Drift & Environment Limitations

- **`[Environment Limitation]` `npm run test:static` Section 3:** Fails with `connect EACCES 127.0.0.1:53462` inside the restricted terminal sandbox (Sections 1–2 `170+` asset checks pass).
- **`[Test Drift / FP3 Change]` `scripts/test-cross-portal-academic-fallbacks.js` (10/12):** Checks #1–#2 match literal `Faculty Portal • Academic Year: ${escapeHtml(window.activeInstitutionalAcademicYear...` and do not account for FP3’s `getActiveOperationalAcademicYear() || window.activeInstitutionalAcademicYear || "Not active"` (`public/script.js:11607`).
- **`[Pre-existing Stale Tests]`:**
  - `scripts/test-prompt26-accessibility-browser.js` (`22/23`): checks removed signup `role="tablist"`.
  - `scripts/test-academic-year-dynamic-configuration.js` (`23/25`): Check #22 hardcodes `17` read-safety tests (now `22/22`), and Check #23 spawns `test-data-integrity-remediation.js` failing Check #16 on refactored `executeDeleteTimetableWrite` literal regex.
  - `scripts/test-xss-security.js` (`41/53`), `scripts/test-phase-a3-security-proofs.js` (Proofs A & C), `scripts/test-sync-safety.js`, `scripts/test-faculty-academic-year-authorization.js` (`37/38`), and `scripts/test-headless-smoke.js` (`19/20` Admin table smoke student check): pre-existing failures predating this audit, driven by legacy payloads lacking `academicYear` / `facultyAllocations` / standalone vs replica-set behavior.

---

## 13. Go / No-Go Assessment

**Status: `CONDITIONAL NO-GO` for Production Release (Ready After Targeted Remediation)**

Core institutional progression, faculty authorization (`FP1–FP4`), UI/UX responsiveness (`FP5`), admission cohorts, and rate-limiting pass their modern verification suites cleanly. However, shipping with **CRIT-01** (`POST /api/syllabus` guaranteed `500`), **HIGH-01** (Student views/notifications diverging from `officialPlacement`), **HIGH-02** (Regular Admin `PATCH /status` graduation bypass), **HIGH-03** (cross-year syllabus delete/read), and **HIGH-04** (`GET /api/academic/data` year/graduated leaks) creates unacceptable academic correctness and data-integrity exposure.

---

## 14. Recommended Next Workstream (Based on Actual Findings)

**Recommended Round: `Round R5 — Cross-Portal Canonical Alignment, Syllabus Repair & Regression Stabilization`**
1. **Fix `POST /api/syllabus` (`server.js:12388`) & Syllabus Year Scoping (`server.js:12212, 12235, 12560`):** Replace `config.yearTitle` with `courseMeta.yearTitle`, add `academicYear` to all `Syllabus` reads/deletes, and validate with an isolated local `MongoMemoryServer` syllabus suite.
2. **Unify Canonical `officialPlacement` Enforcement Across Student/Faculty APIs & UI:** Validate student `division` (`validateDivisionForCourseYear`) on `PUT /api/users/student/:username`, switch student-side `GET /api/academic/data`, `GET /api/timetable`, `GET /api/academic/attachments/:filename`, `pushNotificationService.js`, and Student Portal UI pages (`dashboard`, `profile`, `attendance`, `marks`, `notes`, `timetable`, `notices`) to derive enrolled scope from verified `officialPlacement` (showing an explicit pending-reconciliation indicator when `placementState === "student_modified_pending_review"`).
3. **Close Academic-Year, Lifecycle & Session Gaps:** Scope `GET /api/academic/data` (`dailyAttendance` requiring student record + `academicYear`, graduated notice block even without `?academicYear=`, `facultyNotices` by `academicYear`), restrict `graduated` transitions in `PATCH /api/users/:role/:username/status` to Head Admin + record `StudentLifecycleLedger`, query ledger by `studentId`, wire `logout()` (`public/script.js:12231`) to `POST /api/auth/logout`, fix `pages.dashboard()` CIE score rendering & graduated status pill, and prevent `hydrateUsersFromServer()` from clobbering `switchFacultyActiveSubject()`.
4. **Update Stale Static Regex / Legacy Test Expectations:** Reconcile `test-cross-portal-academic-fallbacks.js` (#1–#2), `test-prompt26-accessibility-browser.js` (#signup tablist), `test-academic-year-dynamic-configuration.js` (#22–#23), and legacy fixtures (`test-phase-a3`, `test-sync-safety`, `test-xss-security`).
