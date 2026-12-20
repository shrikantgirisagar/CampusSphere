# CampusSphere — Faculty Portal Workflow Audit

**Audit Type:** Comprehensive Read-Only Code, Security, Architecture, and UI/UX Audit
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Audit Date:** 2026-12-01
**Scope:** Faculty Dashboard, Attendance, CIE Marks, Assignments & Notes, Timetable & Notices, Multi-Division Isolation, Backend Security/Reliability, and Responsive UI/Browser QA

---

## 1. Executive Verdict

**Final Verdict:** `PARTIAL — DOCUMENTED LIMITATIONS`

The Faculty Portal has solid foundational invariants in place — notably the strict 3-state attendance model (`Present` / `Absent` / `Not Marked` with zero auto-present and zero "Mark All Present"), incomplete-attendance save protection, CIE marks `"Awaiting Marks"` representation without fabricated zeros, absence of prohibited SGPA/CGPA/Results modules, client-side XSS escaping (`91/91` audited `innerHTML` interpolations), and strong backend transaction/immutability guards in `server.js`.

However, the audit identified **critical architectural mismatches and security/workflow defects** between the legacy monolithic frontend sync (`syncAcademicDataToBackend()` -> `POST /api/academic/sync`) and the hardened backend RBAC/academic-year endpoints, alongside **multi-division/year isolation gaps, timetable save failures, notice over-broadcasting, and live browser QA environment constraints** (sandbox loopback socket `EACCES 127.0.0.1` prevented live Chrome CDP and `mongodb-memory-server` execution during this round).

### Summary of Findings by Severity

| Severity | Count | Highlights |
| :--- | :---: | :--- |
| **CRITICAL** | 2 | Monolithic `POST /api/academic/sync` fails for faculty whenever other faculty/admin data or unversioned history exists (and returns `503` on standalone MongoDB); `saveTimetableDoc()` omits required `academicYear` causing every UI timetable save to fail with `400 ACADEMIC_YEAR_REQUIRED`. |
| **HIGH** | 8 | Faculty self-escalation of `user.division` via `PUT /api/users/:role/:username`; `subjectMarksConfig` writable/unvalidated by any faculty in `POST /api/academic/sync`; assignment sync checks `raw.division` instead of `raw.targetDivision`; `validateFacultyAttendanceAuthorization` skips division/semester checks when omitted and checks cross-subject `scope.semesters`; faculty notices omit `targetDivision`/`targetSemester` and push-notify all college students; `GET /api/academic/data` leaks all students' marks/other faculty data to faculty; `DELETE /api/timetable` lets a single-subject faculty delete an entire division timetable; `facultyDashboard()` reads legacy `ACADEMIC.timetable` instead of `Timetable` collection. |
| **MEDIUM** | 11 | `facultyEditProfileModal` misleads faculty by showing editable subjects/divisions that backend silently ignores while overwriting local `currentUser`; duplicate `POST /api/academic/sync` calls (2x–3x per save) and unawaited silent-fail deletes; `Mark` collection stores `total: 0` and triggers `"New Marks Available"` pushes for all-`null` ungraded students; attachment MIME mismatch (`.doc`/`.docx`/`.ppt`/`.txt`/`.zip` silently dropped); `#btnClearAllAssignments` double `confirm()` handler; `switch-timetable-semester` writes `window.activeTimetableSemester` instead of `let activeTimetableSemester`; `/api/timetable/faculty-view` substring matching (`java` matches `javalab`/`advjava`); hardcoded `Div A`/`Div B` in Marks & Assignments filters; `getFacultyEligibleSubjects()` ignores versioned `facultyAllocations`; `canDeleteNotice()` shows delete button on all faculty notices; `attendance()` history `courseYear` mismatch on delete/edit. |
| **LOW** | 5 | Mobile UI overflow on `360px`–`390px` viewports (`minmax(320px, 1fr)` in Faculty Subject View, `minmax(280px, 1fr)` in `#facultyProfileForm`, `.topbar-class-switcher` breakpoint only `<= 360px`); inline `font-size: 12px`/`13px` on selects bypassing iOS `16px` zoom rule; missing `for="..."` labels on faculty form fields; clickable dashboard `.stat` cards lack keyboard `role="button"`/`tabindex="0"`; dead `studentOptions` variable in `marks()` and missing `#notesDivision` element referenced in `initNotesPage()`. |
| **INFORMATIONAL** | 3 | `npm test` (7 static/unit suites) and `test:xss-lint` / `test:ux` pass; `test:a11y` has 1 pre-existing static HTML failure on `#signupPage` `role="tablist"`; live CDP/MongoDB tests blocked by sandbox loopback `EACCES`. |

---

## 2. Existing Faculty Features

Inspection of `public/index.html`, `public/script.js`, `public/style.css`, `server.js`, `models/*`, and `services/*` confirms the following implemented Faculty Portal capabilities:

1. **Navigation & Topbar Switcher (`public/script.js`, `public/index.html`)**
   - Sidebar navigation (`buildNav()`, line 4328): `Dashboard`, `Profile`, `Attendance`, `Marks`, `Assignments`, `Notes`, `Timetable`, `Notices`.
   - Persistent topbar Active Class switcher (`updateFacultySubjectSwitcher()`, lines 13372–13410) for switching between assigned subjects (`currentUser.subjects`).
2. **Faculty Dashboard (`facultyDashboard()`, lines 10893–11226)**
   - Summary stat tiles: Assigned Classes, Total Enrolled Students, Lectures Today, Total Assignments, Subject Notes, Notices.
   - Today's Teaching Schedule panel with direct `Take Attendance` (`switch-and-attend`) shortcut cards.
   - All Managed Classes & Subjects grid with active class card, per-class counts, and quick switch buttons.
   - Active Class overview and Faculty Information summary panel.
3. **Faculty Profile & Credentials (`pages.profile()`, lines 8688–8891; `initFacultyProfilePage()`, lines 4811–5071; `openFacultyEditProfileModal()`, lines 5575–5714)**
   - View faculty metadata, edit name/username/email/department/division/profile picture/password, and modal-based subject/division editor.
4. **Daily Attendance (`pages.attendance()`, lines 9091–9375; `initAttendancePage()`, lines 6152–6531)**
   - Filter bar (locked Course Year & Semester for active subject, Division selector, Date picker capped at today).
   - Live 4-counter summary bar (`Total Enrolled`, `Present`, `Absent`, `Not Marked`).
   - Individual 3-state toggles (`P`, `A`, Clear/`""`), incomplete-save guard with row warning pulse (`.att-row-unmarked-warning`), read-only historical view (`Load`), editable historical view (`Edit`), delete log, and Clear All logs.
5. **CIE Marks (`pages.marks()`, lines 9582–9781; `initMarksPage()`, lines 6533–6766)**
   - Per-subject internal max marks config (`20` or `40` for 1st/2nd Internal; fixed `10` for Assignment).
   - Multi-division filter (`#marksDivisionFilter`), batch marks table with live total recalculation, `"Awaiting Marks"` / `Incomplete` / `Completed` status pills, unsaved changes alert bar, and component bounds validation.
6. **Assignments & Study Notes (`pages.assignments()`, `initAssignmentsPage()`; `pages.notes()`, `initNotesPage()`)**
   - Publish subject assignments with optional attachment and due date; search/filter student submission status sheet; toggle `Pending` / `Submitted`; delete individual or clear all records.
   - Upload and share study notes with optional attachment; view shared notes history; delete notes.
7. **Timetable & Notices (`pages.timetable()`, `initTimetablePage()`; `pages.notices()`, `initNoticesPage()`)**
   - Timetable Grid View (with inline edit toolbar: merge cells, bold, font family, font size, add/delete time slots, PDF export) and aggregated `Faculty Subject View` (`GET /api/timetable/faculty-view`).
   - Notice publishing form with category selector, optional attachment, recipient scope preview banner, and delete control.

---

## 3. Verified Working Workflows

The following invariants and sub-workflows were verified as correctly implemented in source inspection and static test suites:

1. **Attendance 3-State & Zero Auto-Present Invariants (`public/script.js` lines 6243–6361, 9129–9315):**
   - All students in a new session initialize to `""` (`Not Marked`).
   - Zero "Mark All Present" or automatic Present mechanism exists in `public/script.js`, `public/index.html`, or `server.js`.
   - Incomplete attendance saves are blocked on the client with exact unmarked student count, `.att-row-unmarked-warning` highlight, and scroll-to-first-unmarked behavior.
   - Double-submission on save is guarded by `withActionLock(saveBtn, ...)`.
2. **CIE Marks Display & Prohibited Modules Invariant (`public/script.js` lines 6559–6705, 9610–9681, 9787–9848):**
   - Unentered student marks remain `null` / `""` with placeholder `"--"` and display `"Awaiting Marks"` (faculty view) or `"Not posted"` / `"Awaiting Marks"` (student view) without converting missing marks to `0` in the UI.
   - Zero Results module, SGPA, or CGPA calculations exist in the codebase.
   - Live client-side bounds validation flags negative or over-max entries with `.is-invalid`, displays `#marksUnsavedWarning`, and blocks batch submit.
3. **XSS Sanitization & Attachment Magic-Byte Verification (`public/script.js`, `server.js` lines 167–261, 694–701, 8919–9061):**
   - All 91 audited `innerHTML` interpolations in `public/script.js` pass XSS lint (`test:xss-lint`).
   - Backend strips HTML tags via `stripHtmlTags()`, enforces magic-byte verification on `/api/academic/attachments/:filename`, sets `X-Content-Type-Options: nosniff`, and scopes student attachment downloads by `academicYear`, division, and semester.
4. **Dedicated Attendance REST Endpoints & Academic-Year Lifecycle Fencing (`server.js` lines 5931–6938, 6124–6208):**
   - `GET/POST/PUT/DELETE /api/attendance` enforce `requireAuth`, `validateAcademicYearOperationalForWrite()` (blocking writes to completed/archived years), unversioned-record immutability (`409 IMMUTABLE_RECORD`), and `validateFacultyAttendanceAuthorization()`.
   - `AcademicYear` mutation fencing (`mutationEpoch` increment inside replica-set transactions) and standalone compensation rollback are implemented on `/api/attendance`.
5. **75% Attendance Margin Math (`public/script.js` lines 1540–1548):**
   - Verified formula: deficit `< 75%` computes `Math.ceil(3 * classesTaken - 4 * classesAttended)`; buffer `>= 75%` computes `Math.floor((4 * classesAttended - 3 * classesTaken) / 3)`.

---

## 4. Incomplete or Defective Workflows

### [CRITICAL] C-1: Monolithic `syncAcademicDataToBackend()` Breaks Faculty Writes Against Hardened `POST /api/academic/sync`
- **Locations:** `public/script.js` (`syncAcademicDataToBackend` lines 11666–11690; `saveAcademicData` lines 1479–1486; `initAttendancePage` lines 6394–6400; `initMarksPage` lines 6735–6740; `initAssignmentsPage` lines 6836–6839; `initNotesPage` lines 7013–7016; `initNoticesPage` lines 7142–7147) and `server.js` (`GET /api/academic/data` lines 7133–7160; `prepareAndValidateAcademicSync` lines 7523–8635; `POST /api/academic/sync` lines 8707–8813).
- **Mechanism:**
  1. `GET /api/academic/data` returns the entire `store.students` (all subjects' marks), `store.notices` (admin + other faculty notices), `store.assignments`, `store.notes`, and `store.timetable` to the faculty client, which stores them in `ACADEMIC`.
  2. Every faculty save (Attendance, Marks, Assignments, Notes, Notices) calls `syncAcademicDataToBackend()`, which sends the **entire `ACADEMIC` object** to `POST /api/academic/sync`.
  3. `prepareAndValidateAcademicSync()` validates **every** item in `payload.students`, `payload.notices`, `payload.assignments`, `payload.notes`, and `payload.timetable` for faculty authorization and active-year immutability. Consequently, the presence of **any** admin notice, another faculty member's marks/assignment/note, legacy timetable entry, or unversioned historical record in `AcademicStore` causes **all** faculty saves to fail with `403 FACULTY_UNAUTHORIZED` or `409 IMMUTABLE_RECORD`.
  4. Furthermore, on standalone MongoDB (non-replica-set), `POST /api/academic/sync` fails closed with `503 TRANSACTIONS_REQUIRED` (lines 8801–8812), whereas the frontend never calls the standalone-capable `POST /api/attendance` endpoint.

### [CRITICAL] C-2: Every Faculty (and Admin) Timetable Save Fails with `400 ACADEMIC_YEAR_REQUIRED`
- **Locations:** `public/script.js` (`saveTimetableDoc` lines 8020–8049) vs `server.js` (`handleSaveTimetable` lines 5090–5097).
- **Mechanism:** `handleSaveTimetable` strictly requires `req.body.academicYear` as a non-empty string (`400 ACADEMIC_YEAR_REQUIRED`), but `saveTimetableDoc()` constructs `payload` with `{ semester, division, days, timeSlots, cells }` and omits `academicYear`.

### [HIGH] H-1: Faculty Dashboard Today's Schedule Reads Stale Legacy `ACADEMIC.timetable` Instead of `Timetable` Collection
- **Locations:** `public/script.js` (`facultyDashboard` lines 10939–10945; `initFacultyDashboardPage` lines 4472–4483) and `server.js` (`handleSaveTimetable` lines 5070–5127).
- **Mechanism:** Grid timetables created via `/api/timetable` are stored in MongoDB's `Timetable` collection and served via `/api/timetable` and `/api/timetable/faculty-view`. `handleSaveTimetable` does not update `AcademicStore.timetable`, and `initFacultyDashboardPage` never fetches `/api/timetable/faculty-view`. Consequently, `facultyDashboard()` filters `ACADEMIC.timetable` (legacy/empty array) and shows "No Lectures Scheduled for Today" even when lectures are scheduled in the grid timetable.

### [HIGH] H-2: `facultyEditProfileModal` Allows Local Subject/Division Editing That Backend Silently Discards
- **Locations:** `public/script.js` (`openFacultyEditProfileModal` lines 5575–5710; `facultyDashboard` lines 11032, 11042, 11106) and `server.js` (`PUT /api/users/:role/:username` lines 2480–2522).
- **Mechanism:** Faculty UI exposes `+ Add / Manage Classes` and lets faculty add/remove subjects and edit `subjectDivisions`. `PUT /api/users/:role/:username` ignores `subject`, `subjects`, and `subjectDivisions` for non-admins (`if (isAdmin)`), returning `200 OK` without updating them. The client then overwrites `currentUser.subjects`, `currentUser.subject`, and `currentUser.subjectDivisions` with the rejected local arrays (lines 5683–5685), creating phantom class access in the UI that fails with `403` on backend API calls and disappears on next login. Similarly, `switchFacultyActiveSubject()` (lines 13356–13362) calls `updateUserOnServer` to persist active subject selection, which the backend silently ignores.

### [HIGH] H-3: Faculty Notices Over-Broadcast to All Students Across All Semesters & Divisions
- **Locations:** `public/script.js` (`initNoticesPage` lines 7127–7138; `pages.notices` lines 10658–10665; `getRelevantNoticesForUser` lines 3799–3814) and `services/pushNotificationService.js` (`notifyNotice` lines 498–519).
- **Mechanism:** The UI displays a "Notice Distribution Scope" banner promising the notice goes to *"Students enrolled in your assigned classes"*, yet `newNotice` omits `targetDivision` and `targetSemester`. On the backend, `targetDivision` and `targetSemester` default to `"all"`, so `GET /api/academic/data` serves the notice to every student in every semester/division, and `pushNotificationService.notifyNotice()` queries `User.find({ role: "student", ... })` without semester/division scoping, pushing the notification to all active students college-wide.

### [MEDIUM] M-1: Duplicate/Triplicate Concurrent `POST /api/academic/sync` Requests & Silent-Fail Deletes
- **Locations:** `public/script.js` (`saveAcademicData` lines 1479–1486; `updateStudentOverallAttendance` lines 1452–1477; `initAttendancePage` lines 6394–6400, 6465–6530; `initMarksPage` lines 6544, 6735–6740; `initAssignmentsPage` lines 6836–6839, 6967; `initNotesPage` lines 7013–7016, 7049–7067; `initNoticesPage` lines 7142–7147, 7175–7203; global click handler lines 11867, 11904, 11965).
- **Mechanism:**
  - `saveAcademicData()` triggers `syncAcademicDataToBackend()` asynchronously without returning its Promise or handling failures. Callers such as Attendance Save (`updateStudentOverallAttendance()` -> `saveAcademicData()` -> `saveAcademicData()` -> `await syncAcademicDataToBackend()`) fire **3** concurrent `POST /api/academic/sync` requests; Marks, Assignments, Notes, and Notices saves fire **2** requests.
  - All delete and status-toggle flows (`delete-log-btn`, `deleteAllLogsBtn`, `btn-delete-assignment`, `btnClearAllAssignments`, `btn-faculty-set-status`, `btn-delete-note`, `delete-notice-btn`) remove DOM elements and mutate `ACADEMIC` immediately without `withActionLock`, without awaiting `syncAcademicDataToBackend()`, and without rollback on `403`/`409`/`500`/`503` failure.

### [MEDIUM] M-2: `Timetable` Quick Semester Switch Pills Broken (`window.activeTimetableSemester` vs `let activeTimetableSemester`) & Initial `"Both Divisions"` Default
- **Locations:** `public/script.js` (line 1334; `pages.timetable` lines 10224–10231, 10371–10386, 10414–10423; `handleClick` line 15371; `initTimetablePage` lines 8100–8104).
- **Mechanism:**
  - `activeTimetableSemester` is declared with `let` at line 1334, so `case "switch-timetable-semester"` setting `window.activeTimetableSemester = sem` (line 15371) does not update the `let` binding; clicking quick semester switch pills has no effect.
  - `pages.timetable()` line 10229 reads `currentUser.subjectDivisions[0]` (object keyed by subject ID, so `[0]` is always `undefined`) and falls back to `currentUser.division`, which for multi-division faculty is `"Both Divisions"` — an invalid division option that loads an empty grid instead of `"Div A"`.
  - `#timetableSemesterSelect` shows all 6 semesters even when the faculty only teaches one semester; selecting an unassigned semester triggers a `403` from `GET /api/timetable` that `loadTimetableDoc()` silently replaces with an empty default grid without surfacing the authorization error.

### [MEDIUM] M-3: Attachment File Type Mismatch & Silent Attachment Loss
- **Locations:** `public/script.js` (lines 9952, 10119, 10646) vs `server.js` (`inspectAttachmentBuffer` lines 186–206; `prepareAttachmentDataUrl` lines 234–248; `prepareAndValidateAcademicSync` lines 8262–8271, 8482–8491).
- **Mechanism:** Assignment, Notes, and Notice file inputs advertise `accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,...,.zip"`, but `prepareAttachmentDataUrl()` only accepts PDF, PNG, JPEG, and WEBP. Uploading `.doc`, `.docx`, `.ppt`, `.pptx`, `.txt`, or `.zip` in Assignments or Notes causes the backend to silently `delete cleanEntry.fileData` while retaining `fileName` and returning `200 OK`. Meanwhile, Notices bypass `prepareAttachmentDataUrl()` entirely and store raw base64 `fileData` inside MongoDB `AcademicStore`/`Notice`.

### [MEDIUM] M-4: `Assignments` & `Notes` Division Targeting Gaps and `#btnClearAllAssignments` Double Confirmation
- **Locations:** `public/script.js` (`initAssignmentsPage` lines 6786, 6925–6971, 9978–9982, 11909–11968; `initNotesPage` lines 6983, 6989; `syncAssignmentsForStudents` lines 5961–6016).
- **Mechanism:**
  - Neither Assignments nor Notes upload forms have a division selector (line 6983 queries non-existent `$("notesDivision")`), and both check `currentUser.division` instead of `getFacultySubjectDivision(currentUser, targetSubject)`. A faculty assigned to `"Both Divisions"` globally but `"Div A"` for a specific subject sends `"All Divisions"`.
  - `#btnClearAllAssignments` has two separate click listeners (line 6926 and delegated line 11909 without `stopPropagation`), triggering two consecutive `confirm()` dialogs.
  - Hardcoded `"Div A"` / `"Div B"` options in `#marksDivisionFilter` (lines 9730–9733) and `#assignmentDivisionFilter` (lines 9979–9981) ignore dynamic divisions added by Admin (`getAvailableDivisions()`).

### [MEDIUM] M-5: MongoDB `Mark` Collection & Push Notifications Fabricate `0` Total for Ungraded Students
- **Locations:** `public/script.js` (`initMarksPage` lines 6708–6733) and `server.js` (`syncCollectionsFromAcademicData` lines 7374–7399, `notifyMarks` lines 8848–8864; `services/pushNotificationService.js` lines 288–329).
- **Mechanism:** Submitting the Marks batch form writes `{ internal1: null, internal2: null, assignment: null, ... }` into `ACADEMIC.students[u].marks[sub]` for every student in the table, even ungraded rows. On sync, `server.js` computes `totalVal = 0 + 0 + 0 = 0` and stores `total: 0, marksObtained: 0` in the `Mark` collection, and `pushNotificationService.notifyMarks` sees `!prevMark` and dispatches `"New Marks Available"` notifications to students whose marks are all `null`.

### [MEDIUM] M-6: Frontend `getFacultyEligibleSubjects()` Ignores Versioned `facultyAllocations` & `attendance()` History Delete Mismatch
- **Locations:** `public/script.js` (`getFacultyEligibleSubjects` lines 13316–13337; `getFacultySubjectDivision` lines 208–218; `pages.attendance` lines 9146–9186; `initAttendancePage` lines 6479–6485; `facultyDashboard` line 10930).
- **Mechanism:**
  - Frontend helpers ignore `currentUser.facultyAllocations` (used by backend `getFacultyAuthorizedScope` when present), risking academic-year allocation drift between UI and API.
  - `attendance()` renders `data-year="${escapeHtml(log.courseYear)}"` without fallback, so records missing `courseYear` render `data-year="undefined"`, causing strict `entry.courseYear === dYear` matching in delete/edit handlers to fail.
  - `facultyDashboard()` `Total Assignments` counts per-student assignment rows (`ACADEMIC.assignments.length`) rather than distinct assignments, and `recalculateOverallAttendance()` (`server.js` lines 5665–5712) / `updateStudentOverallAttendance()` (`public/script.js` lines 1452–1477) aggregate across all academic years rather than scoping to the active academic year.

### [MEDIUM] M-7: `/api/timetable/faculty-view` Substring Matching Mixes Distinct Subjects
- **Locations:** `server.js` (`GET /api/timetable/faculty-view`, lines 4817–4818).
- **Mechanism:** Matching uses `normCellSub.includes(normSub) || normSub.includes(normCellSub)` instead of canonical `isSameSubject()`. Consequently, `"java"` matches `"javalab"`, `"advjava"`, and `"advjavalab"`; `"python"` matches `"pythonlab"`; `"os"` matches `"oslab"` and `"ost"`.

---

## 5. Security Findings

### [HIGH] S-1: Faculty Can Self-Escalate `user.division` via `PUT /api/users/:role/:username`
- **Location:** `server.js` lines 2476–2523 (`PUT /api/users/:role/:username`), interacting with `getFacultyAuthorizedScope()` lines 4289 & 4358.
- **Details:** While `subjects`, `subject`, `subjectDivisions`, and `facultyAllocations` are gated by `if (isAdmin)`, line 2478 executes `if (division !== undefined) user.division = stripHtmlTags(String(division).trim());` for self-updating faculty. For legacy faculty accounts without `subjectDivisions[sub]` (or versioned allocations lacking `alloc.division`), `getFacultyAuthorizedScope` falls back to `user.division`. A faculty member restricted to `"Div A"` can call `PUT /api/users/faculty/<self>` with `{ division: "Both Divisions" }` and gain access to `"Div B"`.

### [HIGH] S-2: Unscoped & Unvalidated `subjectMarksConfig` Mutation by Faculty in `POST /api/academic/sync`
- **Location:** `server.js` lines 8549–8551 (`prepareAndValidateAcademicSync`).
- **Details:** `payload.subjectMarksConfig` is merged into `update.subjectMarksConfig` outside `if (req.user.role === "admin")`, without checking `validateFacultyAttendanceAuthorization` for the target subject IDs, without validating allowed max mark values (`20` or `40`), and without `stripHtmlTags`/type validation on nested fields. Any faculty member can alter max marks configuration for another faculty member's subject.

### [HIGH] S-3: Marks Bounds Validation Relies on Client-Supplied Maximums & Omits Server Upper Bound for `final`
- **Location:** `server.js` lines 7656–7670 (`prepareAndValidateAcademicSync`).
- **Details:** The backend validates `markVal.internal1 <= markVal.maxInternal1` using `markVal.maxInternal1` from the request payload rather than enforcing `{20, 40}` for internals and `10` for assignment (or checking `store.subjectMarksConfig`). A tampered request omitting `maxInternal1` or setting `maxInternal1: 999` bypasses max bounds; `final` only checks `>= 0` with no upper bound.

### [HIGH] S-4: Assignment Sync Checks `raw.division` Instead of `raw.targetDivision` (Division Isolation Bypass)
- **Location:** `server.js` line 8235 vs lines 7433 & 9263.
- **Details:** Assignment targeting uses `raw.targetDivision` (stored as `targetDivision` in both `AcademicStore` and `Assignment`), yet line 8235 passes `raw.division` to `validateFacultyAttendanceAuthorization(req.user, raw.subject, raw.division, raw.semester, ...)`. When `raw.division` is omitted (as in `initAssignmentsPage` lines 6822–6834), `if (division)` in `validateFacultyAttendanceAuthorization` is skipped completely, allowing a `Div A`-only faculty member to publish assignments with `targetDivision: "Div B"` or `"All Divisions"`.

### [HIGH] S-5: `validateFacultyAttendanceAuthorization()` Skips Division/Semester Checks on Empty Input and Checks Cross-Subject `scope.semesters`
- **Location:** `server.js` lines 5624–5660, called from `prepareAndValidateAcademicSync` lines 7673, 8075, 8235, 8455.
- **Details:**
  1. `if (division)` (line 5624) and `if (semester)` (line 5644) skip validation if empty/omitted. In `POST /api/academic/sync`, marks sync trusts client-supplied `studentData.division`/`semester` when `store.students[studentKey]` lacks them (without cross-checking the `User` document's `division`/`semester`), and attendance/notes/assignments sync can omit `division`/`semester`.
  2. Line 5648 checks `scope.semesters.find(...)` across **all** subjects taught by the faculty rather than the specific `matchedSubject`'s semester (unlike `canFacultySetSubject` at lines 4509–4518). A faculty teaching Sem 1 Subject X and Sem 3 Subject Y can authorize Subject X with `semester: "3rd Semester"`.

### [HIGH] S-6: `GET /api/academic/data` Leaks Full Student Marks Ledger & Other Faculty Records to Faculty Clients
- **Location:** `server.js` lines 7133–7160 (`GET /api/academic/data`).
- **Details:** While `dailyAttendance` is filtered by `canFacultySetSubject`, `GET /api/academic/data` returns the entire unredacted `store.students` (containing all students' CIE marks across all subjects, semesters, and divisions), `store.assignments`, `store.notes`, and `store.notices` to any authenticated faculty user. (Also `GET /api/users/public` lines 1534–1550 returns up to 500 active students across all semesters/divisions to any faculty user, though sensitive fields like email are redacted.)

### [HIGH] S-7: `DELETE /api/timetable` Permits Single-Subject Faculty to Delete Entire Division Timetable
- **Location:** `server.js` lines 5208–5222 (`executeDeleteTimetableWrite`).
- **Details:** For `req.user.role === "faculty"`, `DELETE /api/timetable` only checks `isFacultyAuthorizedForTimetable(req.user, semester, division, year)`, which returns `true` if the faculty teaches **at least one** subject in that semester and division. Executing `DELETE /api/timetable` deletes the entire shared `Timetable` document, wiping out all other faculty members' scheduled slots for that class.

### [MEDIUM] S-8: `POST /api/attendance` Allows Incomplete/Empty `records` Map & `canDeleteNotice()` Frontend/Backend Mismatch
- **Locations:** `server.js` (`handleSaveAttendance` lines 6623–6630) and `public/script.js` (`canDeleteNotice` lines 3781–3792).
- **Details:**
  - `POST /api/attendance` accepts `records: {}` or partial student subsets without verifying roster completeness server-side (incomplete-attendance guard is client-only).
  - `canDeleteNotice()` on the frontend returns `true` for any faculty on any notice with `authorRole === "faculty"`, exposing delete buttons for peer faculty notices that the backend correctly rejects with `403` (causing silent UI-state divergence).

---

## 6. UI/UX Findings

### [LOW] U-1: Mobile Viewport Overflow on `360px`–`390px` Screens in Faculty Views
- **Locations:** `public/script.js` (lines 8773, 8798, 10299, 10362) and `public/style.css` (lines 4818–4860).
- **Details:**
  - `pages.timetable()` Faculty Subject View (line 10299) uses inline `grid-template-columns: repeat(auto-fit, minmax(320px, 1fr))` without a mobile `@media` override, exceeding the inner panel width on `360px` and `375px` viewports.
  - `pages.profile()` `#facultyProfileForm` (line 8773) uses inline `grid-template-columns: repeat(auto-fit, minmax(280px, 1fr))`, which overflows inside `.panel` padding on `360px` viewports.
  - `.topbar-class-switcher` full-width stacking rules in `public/style.css` (lines 4818–4860) apply only at `@media (max-width: 360px)`, leaving `361px`–`540px` devices (e.g., `375px`, `390px`) prone to topbar crowding when subject names are long.

### [LOW] U-2: Inline `font-size: 12px`/`13px` on Mobile `<select>` Controls Bypass iOS Auto-Zoom Protection
- **Locations:** `public/script.js` (`#marksDivisionFilter` line 9729, `#assignmentDivisionFilter` line 9978, `#noticeCategory` line 10633, `#timetableSemesterSelect` line 10371, `#timetableDivisionSelect` line 10383) vs `public/style.css` (line 4748).
- **Details:** Inline `style="... font-size: 12px;"` overrides `@media(max-width: 540px) { select { font-size: 16px; } }` (no `!important`), allowing iOS Safari auto-zoom on focus.

### [LOW] U-3: Missing Accessibility Attributes & Keyboard Support in Faculty Templates
- **Locations:** `public/script.js` (lines 9941–9957, 10110–10120, 10629–10646, 9696–9711, 10370–10385, 10955–10974) and `public/index.html` (Signup `.role-tabs`).
- **Details:**
  - Form inputs in `assignments()`, `notes()`, `notices()`, `marks()` max-marks config, and `timetable()` selects lack `for="..."` / `id` label associations or `aria-label`.
  - Clickable dashboard `.stat` tiles (`data-action`, `data-navigate`) use `<div>` without `role="button"`, `tabindex="0"`, or `keydown` Enter/Space handlers.
  - Pre-existing `test:a11y` failure: Signup `.role-tabs` container in `public/index.html` is missing `role="tablist"`.

### [LOW] U-4: Minor Dead UI Code & Confusing Controls
- **Locations:** `public/script.js` (lines 6983, 9602–9604, 10510).
- **Details:**
  - Unused `studentOptions` variable computed in `pages.marks()` (lines 9602–9604).
  - `initNotesPage()` queries `$("notesDivision")` (line 6983), which does not exist in `pages.notes()`.
  - `pages.timetable()` uses `.timetable-matrix-wrap` (which has `overflow-x: auto` but omits `-webkit-overflow-scrolling: touch`, unlike `.timetable-matrix-table-wrap`).

---

## 7. Test Results

All tests were executed in read-only mode without modifying repository files or accessing production MongoDB Atlas.

| Command / Suite | Result | Pass / Fail | Attribution & Notes |
| :--- | :---: | :---: | :--- |
| `npm test` (`test:unit`) | **PASS** | 7 / 7 scripts | All 7 scripts exited `0`: `test-production-auth-config.js` (35/35), `test-sensitive-data-audit.js` (62/62), `test-prompt27-light-mode-enforcement.js` (19/19), `test-prompt33-card-hover-stability.js` (29/29), `test-prompt23-mobile-screen-fit.js` (25/25), `test-prompt22-mobile-responsive.js` (30/30), `test-faculty-workflows.js` (19/19). CDP portions of Prompt 27/33 skipped due to sandbox socket restriction. |
| `npm run test:xss-lint` | **PASS** | 91 / 91 | Verified 91 `innerHTML` template interpolations in `public/script.js`; 0 unescaped user interpolations. |
| `npm run test:ux` (`test-prompt28`) | **PASS** | 40 / 40 | Static API error mapping, `withActionLock`, failure recovery, toast ARIA, and light-mode CSS passed; Chrome CDP step skipped (`[Environment Limitation]`). |
| `npm run test:a11y` (`test-prompt26`) | **PARTIAL** | 22 / 23 | 1 failure: `[Pre-existing]` `index.html Signup role-tabs container has role="tablist"`; Chrome CDP step skipped (`[Environment Limitation]`). |
| `npm run test:static` | **PARTIAL** | Static PASS / HTTP blocked | Sections 1–2 (170+ static asset checks) passed; Section 3 HTTP loopback test failed with `EACCES 127.0.0.1:52503` (`[Environment Limitation]`). |
| `npm run test:xss` | **PARTIAL** | Unit 34 / Backend 1 | All 34 client sanitization & fixed-spot unit checks passed; Section 2 backend `setupTestDb` failed with `EACCES 127.0.0.1:52505` (`[Environment Limitation]`). |
| `npm run test:smoke` | **BLOCKED** | 0 (Env) | Chrome binary found (`C:\Program Files\Google\Chrome\Application\chrome.exe`), but `mongodb-memory-server` failed on `connect EACCES 127.0.0.1:52483` (`[Environment Limitation]`). |

---

## 8. Prioritized Recommendations

### P0 — Critical Blockers (Fix First)
1. **Replace Monolithic `POST /api/academic/sync` Usage in Faculty Flows (C-1):**
   - Route faculty Attendance saves/updates/deletes through the dedicated, year-scoped `/api/attendance` REST endpoints (which support both replica-set transactions and standalone MongoDB compensation).
   - Introduce dedicated, scoped REST endpoints (or scoped delta payloads) for **CIE Marks**, **Assignments**, **Notes**, and **Notices** so a faculty member only transmits and validates their own delta rather than re-submitting other faculty/admin/historical `AcademicStore` records.
2. **Fix Timetable Save `academicYear` Payload (C-2) & Dashboard Schedule Source (H-1):**
   - Include active `academicYear` (`window.activeInstitutionalAcademicYear`) in `saveTimetableDoc()` (`PUT /api/timetable` payload) and surface server error responses on `loadTimetableDoc()`.
   - Hydrate `facultyDashboard()` "Today's Teaching Schedule" from `GET /api/timetable/faculty-view` instead of legacy `ACADEMIC.timetable`, and replace substring subject matching in `/api/timetable/faculty-view` with `isSameSubject()` (M-7).

### P1 — High-Priority Security & Isolation Fixes
3. **Lock Down Faculty `division` Self-Modification & Modal Class Editor (S-1, H-2):**
   - Remove `user.division` from the faculty self-update allowlist in `PUT /api/users/:role/:username` (require `isAdmin`).
   - Replace the misleading `+ Add / Manage Classes` self-editing UI (`facultyEditProfileModal`) with a read-only assigned classes view for faculty (or admin-only edit), and stop overwriting `currentUser.subjects`/`subjectDivisions` client-side with rejected inputs. Add a dedicated `activeSubject` preference or keep it client-session-only without calling `PUT /api/users`.
4. **Harden Backend Authorization & Validation in `server.js` (S-2, S-3, S-4, S-5, S-6, S-7):**
   - Restrict `subjectMarksConfig` updates to authorized subject faculty (and validate `maxInternal1`/`maxInternal2` strictly in `{20, 40}`).
   - Enforce server-side CIE bounds against `store.subjectMarksConfig[subId]` (default `20/20`, `assignment <= 10`, and bounded `final`).
   - Validate `raw.targetDivision || raw.division` in assignment sync (S-4), require non-empty `division`/`semester` or resolve them from the `User` record on the server, and check per-subject `allocSemestersBySubject`/`getSubjectSemester(matchedSubject)` instead of `scope.semesters` in `validateFacultyAttendanceAuthorization()` (S-5).
   - Redact other subjects' marks and non-relevant records from `GET /api/academic/data` for faculty (S-6).
   - Restrict `DELETE /api/timetable` to `admin` (or only allow faculty to clear their own cells via `PUT /api/timetable`) so one faculty cannot wipe an entire division's timetable (S-7).
5. **Fix Faculty Notice Division/Semester Targeting & Push Scoping (H-3):**
   - Populate `targetDivision` and `targetSemester` (with explicit selector when multi-division/multi-subject) on faculty notices, and enforce semester/division/subject filtering in `pushNotificationService.notifyNotice()` for faculty-authored notices.

### P2 — Medium-Priority Workflow & Data Integrity Fixes
6. **Eliminate Duplicate Sync Calls & Silent-Fail Deletes (M-1):**
   - Remove the redundant `syncAcademicDataToBackend()` call inside `saveAcademicData()` when callers explicitly `await` dedicated API calls; add `withActionLock` and failure rollback to all delete/toggle handlers.
7. **Fix Multi-Division Assignment/Note Targeting, Attachment Alignment & Marks Null-Total Bug (M-3, M-4, M-5):**
   - Add per-subject division selectors to Assignments and Notes forms using `getFacultySubjectDivision()` and `getAvailableDivisions()`.
   - Remove the duplicate `#btnClearAllAssignments` click listener.
   - Align frontend `accept="..."` attributes with backend `prepareAttachmentDataUrl()` allowed MIME types (or extend backend support safely) and validate notice attachments consistently.
   - Preserve `total: null` / `marksObtained: null` in `Mark` collection when all CIE components are `null`, and skip `notifyMarks` when no numeric mark was entered.
8. **Fix Timetable Quick Semester Switch & Faculty Allocations Parity (M-2, M-6):**
   - Change `window.activeTimetableSemester = sem` to `activeTimetableSemester = sem` in `switch-timetable-semester`.
   - Fix `pages.timetable()` initial `displayDivision` lookup (`getFacultySubjectDivision` + valid division fallback) and filter `#timetableSemesterSelect` to faculty-authorized semesters.
   - Align `getFacultyEligibleSubjects()` and `getFacultySubjectDivision()` with `facultyAllocations` for the active academic year, and scope `recalculateOverallAttendance()` / `updateStudentOverallAttendance()` by `academicYear`.

### P3 — Low-Priority UI/UX & Accessibility Polish
9. **Responsive & Accessibility Fixes (U-1, U-2, U-3, U-4):**
   - Replace inline `minmax(320px, 1fr)` / `minmax(280px, 1fr)` grids with responsive CSS classes that collapse to `1fr` below `540px`; extend `.topbar-class-switcher` stacking rules to `<= 540px`; add `!important` or remove inline `font-size: 12px/13px` on `<select>` controls so mobile uses `16px`.
   - Add `for="..."` attributes to all faculty form labels, add `role="button"` + `tabindex="0"` + keyboard handlers to `.stat` cards, add `role="tablist"` to Signup `.role-tabs` in `public/index.html`, and add `-webkit-overflow-scrolling: touch` to `.timetable-matrix-wrap`.

---

## 9. Exact Files That Would Require Changes in Future Implementation

1. `server.js` — Faculty RBAC helpers (`getFacultyAuthorizedScope`, `validateFacultyAttendanceAuthorization`, `canFacultySetSubject`), `PUT /api/users/:role/:username`, `GET /api/timetable/faculty-view`, `DELETE /api/timetable`, `GET /api/academic/data`, `POST /api/academic/sync` (`prepareAndValidateAcademicSync`, `syncCollectionsFromAcademicData`), `POST /api/attendance` completeness validation, `recalculateOverallAttendance` year scoping, and dedicated scoped marks/assignments/notes/notices endpoints.
2. `public/script.js` — `facultyDashboard()`, `initFacultyDashboardPage()`, `openFacultyEditProfileModal()`, `switchFacultyActiveSubject()`, `getFacultyEligibleSubjects()`, `getFacultySubjectDivision()`, `saveAcademicData()`, `syncAcademicDataToBackend()`, `initAttendancePage()`, `pages.attendance()`, `initMarksPage()`, `pages.marks()`, `initAssignmentsPage()`, `pages.assignments()`, `initNotesPage()`, `pages.notes()`, `initNoticesPage()`, `pages.notices()`, `canDeleteNotice()`, `pages.timetable()`, `initTimetablePage()`, `saveTimetableDoc()`, `handleClick()` (`switch-timetable-semester`, `#btnClearAllAssignments`).
3. `services/pushNotificationService.js` — `notifyNotice()` semester/division scoping for faculty-authored notices, and `notifyMarks()` guard against all-`null` marks.
4. `public/style.css` — Mobile responsive rules (`<= 540px`) for `.topbar-class-switcher`, Faculty Subject View grid, `#facultyProfileForm`, inline `font-size` overrides on `<select>`, and `.timetable-matrix-wrap` touch scrolling.
5. `public/index.html` — Add `role="tablist"` to the signup role-tabs container (pre-existing `test:a11y` fix) and update `#facultyEditProfileModal` if converted to read-only assignment display.
6. `scripts/test-faculty-workflows.js` (and/or `scripts/test-academic-security.js`) — Add regression tests covering the newly remediated faculty APIs, multi-division scoping, timetable `academicYear` persistence, and notice recipient targeting.

---

## 10. Confirmation of Database & Environment Safety

- **No production MongoDB Atlas database was accessed, queried, modified, or migrated during this audit.**
- All findings were derived strictly from read-only static inspection of repository files and local non-destructive test scripts.
- Tests attempting to spin up local `mongodb-memory-server` or Chrome CDP sockets on `127.0.0.1` were blocked by the sandbox's `EACCES 127.0.0.1` socket restriction and did not connect to any external or production database.
- Pre-existing modified and untracked files in the workspace were preserved untouched; only the single requested report `docs/faculty-portal/faculty-portal-workflow-audit.md` was created.
