# CampusSphere — Round R5: Cross-Portal Canonical Alignment, Syllabus Repair & Regression Stabilization Report

**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Institution:** Bharatesh College of Computer Applications, Belagavi
**Target Audit Remediated:** [`cross-portal-functional-security-regression-audit.md`](file:///c:/Users/Asus/Documents/CampusSphere/docs/final-audit/cross-portal-functional-security-regression-audit.md)

---

## 1. Executive Verdict

**VERDICT: `COMPLETE`**

All Round R5 remediation targets (`R5-A` through `R5-J`—covering the critical `POST /api/syllabus` `500` crash & year-isolation defects, authoritative `officialPlacement` enforcement across Student/Faculty/Push/Attachment/Timetable APIs, Head-Admin status/graduation & `StudentLifecycleLedger` protections, graduated/academic-year isolation, server-side `POST /api/auth/logout` token revocation + UI cache cleanup, Student Dashboard CIE & Alumni rendering, Faculty subject switcher sync persistence, canonical `studentId` ledger continuity & fail-closed legacy faculty scoping, live advancement refresh & honest attendance summaries without `classesTaken = 20` synthesis, and low-priority signup/graduated UI cleanup) have been implemented, regression-tested on isolated disposable local MongoDB databases (`MongoMemoryServer` / `MongoMemoryReplSet`), and verified end-to-end in headless Chrome CDP browser QA with **0 uncaught JS runtime errors** and **0 HTTP 5xx responses**.

*(Pre-existing stale/superseded test caveats in legacy suites are itemized transparently in Section 5 without modifying/weakening those tests.)*

---

## 2. Original Findings Addressed & Resolution Summary

### R5-A (Critical) — Syllabus Upload Repair & Academic-Year Isolation
- **Root Causes:**
  1. `POST /api/syllabus` referenced undefined `config.yearTitle`, crashing with `500 ReferenceError` after persisting the `Syllabus` document and deleting the uploaded PDF on `catch`, leaving an orphaned DB record.
  2. `GET /api/syllabus/:yearLevel`, `GET /api/syllabus/:yearLevel/download`, `PUT /api/syllabus/:yearLevel`, and `DELETE /api/syllabus/:yearLevel` queried or deleted without `academicYear` scoping (`Syllabus.deleteOne({ yearLevel })` risked deleting other years' records).
  3. Frontend `public/script.js` checked `doc.storedFilename` (intentionally stripped by server `formatSyllabus` DTO) and `yearGroup.academicYear` (undefined on `SYLLABUS_COURSE_LEVELS`), causing uploaded cards to show `Not Uploaded` / `undefined` in browser rendering.
- **Resolutions ([`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js), [`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Replaced `config.yearTitle` with `courseMeta.yearTitle` in `POST /api/syllabus`.
  - Added `resolveSyllabusAcademicYear()` and `unlinkSafeSyllabusFile()`, resolving the requested or active institutional academic year on the server (`AcademicYear` service, zero hardcoded defaults), cleaning up newly written files if persistence fails, rolling back new DB inserts when post-write verification fails, and scoping `DELETE` strictly to `deleteOne({ _id: doc._id, yearLevel, academicYear: targetAcademicYear })`.
  - Updated frontend syllabus preview/download/delete requests to pass resolved `?academicYear=` via `resolveSyllabusRequestAcademicYear()` and fixed `renderSyllabusCards()` / `renderAdminModalContent()` to evaluate `doc.isUploaded` and `cardYear` accurately.

### R5-B (High) — Verify & Enforce Authoritative `officialPlacement` Cross-Portal
- **Resolutions ([`services/placementService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/placementService.js), [`services/pushNotificationService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/pushNotificationService.js), [`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js), [`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Exported `placementService.resolveAuthoritativeStudentScope(studentDoc)`, which resolves verified `officialPlacement` (`academicYear`, `courseYear`, `semester`, `division`) whenever `hasVerifiedOfficialPlacement(studentDoc)` is true and fails closed for `student_modified_pending_review` lacking a verified baseline.
  - Added `placementService.validateDivisionForCourseYear()` validation on `PUT /api/users/student/:username` (`400 INVALID_DIVISION`), blocking unconfigured divisions while preserving `officialPlacement` untouched until Head Admin reconciliation.
  - Switched `GET /api/academic/data` (student scope & faculty-side student scoping), `GET /api/timetable`, `GET /api/academic/attachments/:filename`, `PUT /api/academic/marks`, `POST /api/academic/assignments`, and `services/pushNotificationService.js` (`notifyAssignment`, `notifyNote`, `notifyNotice`) to resolve student placement via `placementService.resolveAuthoritativeStudentScope(...)`.
  - Updated Student Portal UI (`getEffectiveStudentDisplayPlacement()`, `getSubjectsForStudent()`, `pages.*`) to derive academic scope from `officialPlacement` while displaying an explicit `"Pending Placement Reconciliation"` amber banner via `getStudentPlacementPendingBannerMarkup(currentUser)` when `placementState === "student_modified_pending_review"`.

### R5-C (High) — Restrict Graduation & Lifecycle Transitions on Status Endpoint
- **Resolutions ([`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js), [`models/StudentLifecycleLedger.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentLifecycleLedger.js)):**
  - Enforced `isDesignatedHeadAdmin(req.user)` (`403 HEAD_ADMIN_REQUIRED`) on `PATCH /api/users/:role/:username/status` whenever transitioning into or out of `graduated`.
  - Blocked graduating students with unresolved placement self-edits (`409 PLACEMENT_RECONCILIATION_REQUIRED`).
  - Preserved `tokenVersion++` revocation, last-admin guard, and `StudentLifecycleLedger` append-only audit recording (extending `LEDGER_EVENT_TYPES` with `"suspension"`).

### R5-D (High) — Academic-Year & Graduated-Student Data Isolation
- **Resolutions ([`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js)):**
  - Enforced active institutional operational year resolution for active students omitting `?academicYear=` on `GET /api/academic/data`, `GET /api/timetable`, and `GET /api/academic/attachments/:filename`, and defaulted graduated students omitting `?academicYear=` to `exitAcademicYear || officialPlacement.academicYear`.
  - Added `hasStudentHistoricalYearEntitlement()` to validate explicit `?academicYear=` queries against student admission/placement/exit/attendance/mark history (`403 HISTORICAL_YEAR_FORBIDDEN`).
  - Suppressed active-year `notices` for graduated students on `GET /api/academic/data` when `?academicYear=` is omitted; filtered `facultyNotices` and student `dailyAttendance` strictly by `academicYear` and explicit presence of the student's username/ID in `att.records` (never synthesizing absent sessions).
  - Scoped legacy `store.timetable` entries by resolved academic year/semester/division rather than returning unfiltered entries.

### R5-E (Medium) — Server-Side Logout & Session Cache Cleanup
- **Resolutions ([`public/js/auth.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/js/auth.js), [`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Added `{ skipNavigate = false }` support to `window.logoutUser()` (`POST /api/auth/logout` with bearer token, triggering server-side `tokenVersion` revocation).
  - Wired `public/script.js`'s `logout()` (invoked by `#logoutBtn`) to await `window.logoutUser({ skipNavigate: true })` and wipe in-memory `USERS`, `ACADEMIC`, `cachedAcademicYears`, `activeAcademicYearCache`, `window.activeInstitutionalAcademicYear`, `window.__cachedSyllabi`, stored UI subject keys, and `r4dResetSessionStates()`.

### R5-F (Medium) — Student Dashboard CIE & Graduated Archive Status Correctness
- **Resolutions ([`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Added shared `computeCieMarkSummary()` so `pages.dashboard()` evaluates modern object CIE records identically to `pages.marks()` (`"Awaiting Marks"` when all components are `null`, computed `tot/totMax` when any component is posted, zero fabricated `0`s).
  - Updated `pages.dashboard()` enrollment badge to display `"Alumni Archive (Read-Only)"` when `currentUser.status === "graduated"`.

### R5-G (Medium) — Faculty Active Subject UI Persistence Across Sync
- **Resolutions ([`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Isolated UI-selected active subject from server-authoritative `USERS.faculty` / `facultyAllocations` via per-username `sessionStorage` helpers (`getFacultyUiSubjectStorageKey`, `getStoredFacultyUiSubject`, `setStoredFacultyUiSubject`, `clearStoredFacultyUiSubject`).
  - `switchFacultyActiveSubject()` stores authorized UI subject locally without spoofing server allocations, and `hydrateUsersFromServer()` / `executeUniversalAutoSync()` restores the validated UI selection cleanly.

### R5-H (Medium) — Canonical Ledger Continuity & Fail-Closed Legacy Faculty Auth
- **Resolutions ([`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js)):**
  - Updated `GET /api/users/student/:username/ledger` to query primarily by canonical immutable `studentId: targetUser.id` (falling back to `studentUsername` only for legacy empty-`studentId` rows).
  - Synced `StudentAdvancementRequest.studentUsername` (with standalone rollback) on student username renames.
  - Hardened `getFacultyAuthorizedScope()` to fail closed (`403 FACULTY_YEAR_REQUIRED`) when a legacy faculty account has neither versioned `facultyAllocations` nor an explicit `user.academicYear`.

### R5-I (Medium) — Live Advancement Refresh & Honest Attendance Summary
- **Resolutions ([`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Updated `executeUniversalAutoSync()` to trigger `loadStudentAdvancementData({ silent: true })` when the `advancement` tab is currently open, keeping eligibility/pending request state fresh without duplicate submission side effects.
  - Updated `getSubjectClassesSummary()` to filter daily attendance by resolved academic year and semester, and removed the synthetic `classesTaken = 20` fallback when only legacy aggregate percentages exist (`classesTaken: null, hasSessionCount: false`, rendering `"Unavailable"` / `"Session count unavailable"` honestly).

### R5-J (Low) — Scoped Cleanup
- **Resolutions ([`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js)):**
  - Omitted `.btn-student-toggle-status` buttons for graduated students on `pages.assignments()`.
  - Removed redundant `saveAcademicData(); saveUsers();` calls in `#pageSignupForm` post-registration handler.
  - Reset `signupFacultySubjectDivisions = {}` in `closeSignupModal()`.

---

## 3. Exact Files Created & Modified in Round R5

| File | Role of Change | Link |
|------|----------------|------|
| `services/placementService.js` | Added `resolveAuthoritativeStudentScope()` canonical helper | [placementService.js](file:///c:/Users/Asus/Documents/CampusSphere/services/placementService.js) |
| `models/StudentLifecycleLedger.js` | Added `"suspension"` to `LEDGER_EVENT_TYPES` | [StudentLifecycleLedger.js](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentLifecycleLedger.js) |
| `services/pushNotificationService.js` | Resolved push targets via `placementService.resolveAuthoritativeStudentScope()` | [pushNotificationService.js](file:///c:/Users/Asus/Documents/CampusSphere/services/pushNotificationService.js) |
| `server.js` | R5-A syllabus repair/year isolation, R5-B authoritative placement, R5-C Head Admin status/ledger gate, R5-D year/graduated scoping, R5-H `studentId` ledger lookup & legacy faculty fail-closed auth | [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js) |
| `public/js/auth.js` | Added `{ skipNavigate }` option to `logoutUser()` for unified logout wiring | [auth.js](file:///c:/Users/Asus/Documents/CampusSphere/public/js/auth.js) |
| `public/script.js` | R5-A syllabus year/DTO fix, R5-B student official placement & pending banner, R5-E server logout + cache clear, R5-F dashboard CIE & alumni badge, R5-G subject switcher persistence, R5-I live advancement refresh & honest attendance summary, R5-J graduated assignment controls & signup cleanup | [script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) |
| `scripts/test-round-r5-cross-portal-remediation.js` | *(New)* Dedicated 13-test Round R5 cross-portal, security & UI logic regression suite | [test-round-r5-cross-portal-remediation.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-round-r5-cross-portal-remediation.js) |
| `scripts/test-account-lifecycle-foundation.js` | Fixture update (`HEAD_ADMIN_USERNAMES` + Head-Admin reconciliation before Group 3 graduation) | [test-account-lifecycle-foundation.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-account-lifecycle-foundation.js) |
| `scripts/test-academic-security.js` | Fixture update (explicit `academicYear` binding on `Carol Faculty` under R5-H policy) | [test-academic-security.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-academic-security.js) |

---

## 4. Tests Added / Extended & Exact Verification Results (Post-Final-Edit)

All commands below were executed **after the final source edit** (`public/script.js` & `server.js`) using sandboxed checks or isolated disposable `MongoMemoryServer` / `MongoMemoryReplSet` instances (`NODE_ENV=test`), never touching production Atlas.

### A. Core, Security, Lifecycle & Cross-Portal Suites (All Passing)

| Command | Result | Coverage & Notes |
|---------|--------|------------------|
| `node scripts/test-round-r5-cross-portal-remediation.js` | **13 Passed, 0 Failed** | R5-A..R5-J end-to-end verification (Replica Set + VM/static frontend checks) |
| `npm test` | **219 Passed, 0 Failed** (Exit 0) | 7 suites: Prompt 10 auth config (`35/35`), sensitive data audit (`62/62`), Prompt 27 light-mode (`19/19`), Prompt 33 card stability (`29/29`), Prompt 23 mobile fit (`25/25`), Prompt 22 mobile responsive (`30/30`), Faculty workflows (`19/19`) |
| `npm run test:xss-lint` | **91 Passed, 0 Failed** | All `innerHTML` interpolations verified escaped |
| `npm run test:ux` | **40 Passed, 0 Failed** | Error UX, action locks, toast aria-live, failure preservation |
| `node scripts/test-user-api-security.js` | **36 / 36 Passed** | RBAC, IDOR, mass assignment, password hash redaction, FP1 S-1 |
| `node scripts/test-academic-security.js` | **39 / 39 Passed** | `35/35` Replica Set + `4/4` Standalone (`FP1`–`FP4` marks/attendance/notices/attachments/timetable) |
| `node scripts/test-round4b-official-placement-foundation.js` | **17 Passed, 0 Failed** | Placement reconciliation, ledger logging, CAS & backfill idempotency |
| `node scripts/test-round4c-semester-progression.js` | **37 Passed, 0 Failed** | Requests, previews, manual exclusions (`excludedStudentIds`), Sem-6 auto-graduation, correction |
| `node scripts/test-account-lifecycle-foundation.js` | **28 Passed, 0 Failed** | Lifecycle statuses, read-only archive, migration & session revocation |
| `node scripts/test-student-admission-registration.js` | **22 Passed, 0 Failed** | Student-only public registration, admission cohort, active AY fencing |
| `node scripts/test-real-database-integration.js` | **43 Passed, 0 Failed** | Cross-portal real MongoDB integration & historical year immutability (including `Scenario L3`) |
| `node scripts/test-attendance-fallback-isolation.js` | **13 Passed, 0 Failed** | Fail-closed fallback read isolation & redaction |
| `node scripts/test-attendance-fallback-integration.js` | **12 Passed, 0 Failed** | Real-DB fallback integration |
| `node scripts/test-academic-store-consistency.js` | **34 Passed, 0 Failed** | AcademicStore primary-collection consistency reconciler |
| `node scripts/test-prompt29-push-notifications.js` | **49 / 49 Passed** | VAPID, subscription isolation, present/marks/notice targeting |
| `node scripts/test-login-rate-limit.js` | **23 Passed, 0 Failed** | Login brute-force `429` & general API decoupling |

### B. Suites with Documented Pre-Existing / Baseline / Policy-Superseded Failures

| Command | Result | Classification & Exact Failure Details |
|---------|--------|--------------------------------------|
| `npm run test:a11y` (`test-prompt26-accessibility-browser.js`) | **22 / 23 Passed (1 Failed)** | **`[Pre-existing]`**: `index.html Signup role-tabs container has role="tablist"` (signup converted to student-only in Round 3). |
| `node scripts/test-cross-portal-academic-fallbacks.js` | **10 Passed, 2 Failed** | **`[Test Drift]`**: Tests 1 & 2 expect an older faculty-portal year string pattern updated in FP3 (`getActiveOperationalAcademicYear()`). |
| `node scripts/test-faculty-academic-year-authorization.js` | **36 Passed, 2 Failed** | **1 `[Superseded by R5-H]`**: `Grants authorization for legacy faculty profiles with no versioned allocations` intentionally fails closed now (`403 FACULTY_YEAR_REQUIRED`). **1 `[Pre-existing]`**: Round 3.4 standalone `DELETE /api/users` fixture expectation. |
| `node scripts/test-xss-security.js` | **41 Passed, 12 Failed** | **`[Pre-existing]`**: Section 2 legacy fixture setup predates mandatory active `AcademicYear`/versioned sync requirements (`[Test Drift]` / pre-existing). |
| `npm run test:smoke` (`test-headless-smoke.js`) | **19 Passed, 1 Failed** | **`[Pre-existing]`**: `Admin student management shows smoke student`; all CSP checks passed (`0` CSP violations across public/student/faculty/admin views). |

---

## 5. Interactive Cross-Portal Headless Chrome CDP Browser QA

Executed against an ephemeral local `MongoMemoryReplSet` + `server.js` HTTP server using Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) over CDP (`r5-browser-qa.js` in external scratch directory, deleted immediately after execution per `AGENTS.md`):

- **Summary:** **12 Passed, 0 Failed** (**0 uncaught JS runtime/console errors**, **0 HTTP 5xx responses**)
- **Verified Live Flows:**
  1. **Active Student:** Dashboard displays computed object CIE mark (`27/50`) and `"Awaiting Marks"` (no `--`); `Div B` profile self-edit triggers `"Pending Placement Reconciliation"` amber banner while Assignments remain confined to verified official `Div A`; clicking `#logoutBtn` invokes server logout, clears `sessionStorage`/token, and revokes the prior JWT (`401` on subsequent `/api/academic/data`).
  2. **Graduated Student:** Dashboard displays `"Alumni Archive (Read-Only)"`; Assignments hides `.btn-student-toggle-status` while rendering `2025 Alumni Capstone`; Notices suppresses active `2026–27` notices when `?academicYear=` is omitted.
  3. **Multi-Subject Faculty:** `switchFacultyActiveSubject("dbms")` persists `"dbms"` across `executeUniversalAutoSync()` -> `hydrateUsersFromServer()`.
  4. **Head Admin Syllabus:** Portal Syllabus upload (`POST /api/syllabus`) returns `200 OK`, cards render `qa_y1_syllabus.pdf` cleanly with zero `"Not Uploaded"` / `"undefined"` UI defects, and scoped cleanup (`DELETE /api/syllabus/1?academicYear=2026–27`) succeeds cleanly.

---

## 6. Remaining Limitations & Environment Notes

1. **Legacy Test Debt Outside Target Scope:** The 5 pre-existing / test-drift suite failures listed in Section 4B (`test-prompt26`, `test-cross-portal-academic-fallbacks`, Round 3.4 in `test-faculty-academic-year-authorization`, `test-xss-security` Section 2, `test-headless-smoke` student table check) remain untouched in accordance with the no-test-weakening instruction.
2. **Standalone `admin-courses-syllabus.html`:** Direct navigation to the legacy secondary HTML page `admin-courses-syllabus.html` hits a pre-existing null-element guard issue in `public/script.js:1970` (`$("togglePassword").addEventListener(...)` where `#togglePassword` is absent outside `index.html`). The canonical Admin Portal syllabus view (`index.html` -> `navigate("syllabus")`) executes with zero errors.
3. **Intentionally Excluded Live Atlas Script:** `scripts/test-courses-syllabus.js` loads `.env` (`MONGODB_URI` pointing to Atlas) without an isolated `MongoMemoryServer` harness and was intentionally excluded to honor the zero-Atlas safety policy. Syllabus endpoints were verified directly via `test-round-r5-cross-portal-remediation.js` and headless Chrome CDP QA.

---

## 7. Institutional & Safety Confirmations

- **Preservation Confirmation:** All accepted FP1–FP5 Faculty Portal safeguards and Phase 8 Round 4A–4F lifecycle/progression/exclusion invariants remain intact; zero Results/SGPA/CGPA modules exist; missing CIE marks remain `null` / `"Awaiting Marks"`; 3-state attendance with incomplete-save guard remains intact.
- **Production MongoDB Atlas Confirmation:** **Untouched.** Zero connections, queries, writes, or migrations were executed against production MongoDB Atlas; `.env` was unmodified.
- **Workspace Cleanliness:** Ephemeral scratch browser QA script deleted immediately after run; no temporary files remain in the repository.
