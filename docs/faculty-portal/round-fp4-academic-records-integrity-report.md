# CampusSphere — Round FP4 Implementation Report: Faculty Academic Records & Notice Integrity

**Project:** CampusSphere (`c:\Users\Asus\Documents\CampusSphere`)
**Institution:** Bharatesh College of Computer Applications, Belagavi
**Scope:** Round FP4 (Audit Items **H-3**, **M-3**, **M-4**, **M-5**, **M-6**)

---

## 1. Executive Summary

Round FP4 resolved the remaining Faculty Portal audit findings covering notice recipient targeting, attachment validation and storage integrity, dynamic division targeting in assignments/notes/marks, null CIE marks notification integrity, and academic-year-scoped faculty allocations and attendance calculations:

- **FP4-A / H-3 (Faculty Notice Recipient Targeting & Push Notification Parity):** Faculty-authored notices now require explicit server-validated subject, semester, and division targeting via `resolveAndValidateNoticeTargeting()` in [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js) and cannot default to or create institution-wide broadcasts. UI controls (`#noticeTargetSubject`, `#noticeTargetDivision`, `#noticeTargetSemester`, `#noticeScopePreviewText`) in [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) mirror the exact authorized allocation, while `GET /api/academic/data`, `GET /api/academic/attachments/:filename`, `getRelevantNoticesForUser()`, and `notifyNotice()` in [services/pushNotificationService.js](file:///c:/Users/Asus/Documents/CampusSphere/services/pushNotificationService.js) enforce matching student semester/division/year isolation. Admin/Head Admin broadcast notices (`"all"`, `"student"`, `"faculty"`) remain intact.
- **FP4-B / M-3 (Attachment Type & Storage Integrity):** Unified client (`CLIENT_SUPPORTED_ATTACHMENT_ACCEPT`, `validateClientAttachmentFile()`) and backend (`validateIncomingAttachmentField()`) validation on PDF, PNG, JPG/JPEG, and WEBP (2 MB cap). Unsupported, malformed, or spoofed attachments are rejected explicitly before submission in UI and with `400 INVALID_ATTACHMENT` on notice, assignment, and note endpoints instead of silent `200 OK` attachment loss. Notice attachments now persist through `ATTACHMENT_BASE_DIR` disk storage (`/api/academic/attachments/...`) with rollback cleanup rather than storing unbounded base64 payloads directly inside MongoDB notice records.
- **FP4-C / M-4 (Assignment, Notes & Marks Dynamic Division Targeting):** Added dynamic division selectors (`#notesDivision`, `#assignmentTargetDivision`, `#assignmentDivisionFilter`, `#marksDivisionFilter`) backed by `getFacultyAllowedDivisionsForSubject()` and configured `ACADEMIC.divisions` (supporting dynamic divisions such as `Div C`, rather than hardcoding `Div A` / `Div B`). Confirmed `#btnClearAllAssignments` triggers a single confirmation prompt and removes only server-returned `res.deletedIds` / owner-scoped active assignments.
- **FP4-D / M-5 (Null CIE Marks & Notification Integrity):** Added `hasAnyNumericCieMark()` / `areNumericMarksEqual()` in [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js) and `hasNumericMarkComponent()` / `normMarkComponentValue()` in [services/pushNotificationService.js](file:///c:/Users/Asus/Documents/CampusSphere/services/pushNotificationService.js). All-null marks do not trigger `"New Marks Available"` notifications and preserve `"Awaiting Marks"` in the UI without fabricated zeros; mixed null + numeric saves calculate totals accurately, and identical retries/re-saves do not emit duplicate push notifications.
- **FP4-E / M-6 (Faculty Allocation & Academic-Year Consistency):** Updated `getActiveFacultyAllocationsForYear()`, `getFacultySubjectDivision()`, and `getFacultyEligibleSubjects()` in [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) to read active-year versioned `facultyAllocations` consistently with backend rules while preserving legacy fallback when no versioned allocations exist. Scoped `recalculateOverallAttendance()`, `executeSaveAttendanceWrite()` (passing `cleanAcademicYear`), `updateStudentOverallAttendance()`, and dashboard `countDistinctAssignments()` strictly to the active `academicYear`, and removed hardcoded `"2nd Year" • "3rd Sem" • "Sec A"` attendance roster/history fallbacks.

---

## 2. Files Changed

| File | Purpose |
| --- | --- |
| [server.js](file:///c:/Users/Asus/Documents/CampusSphere/server.js) | Added `validateIncomingAttachmentField()`, `hasAnyNumericCieMark()`, `areNumericMarksEqual()`, `isUniversalSemesterValue()`, and `resolveAndValidateNoticeTargeting()`. Fixed `recalculateOverallAttendance()` year scoping and `executeSaveAttendanceWrite()` passing `cleanAcademicYear`. Enforced strict faculty notice targeting, notice disk attachment storage + visibility (`GET /api/academic/data`, `GET /api/academic/attachments/:filename`), attachment `400 INVALID_ATTACHMENT` enforcement across notices/assignments/notes, scoped `DELETE /api/academic/assignments/subject/:subject` `deletedIds` response, and deduplicated numeric-only `PUT /api/academic/marks` push triggers. |
| [services/pushNotificationService.js](file:///c:/Users/Asus/Documents/CampusSphere/services/pushNotificationService.js) | Added `hasNumericMarkComponent()`, `normMarkComponentValue()`, `doesNormalizedDivisionMatch()`, `isUniversalDivPush()`, and `normSemPush()`. Hardened `notifyMarks()` to ignore all-null payloads and duplicate retries, and scoped `notifyNotice()`, `notifyAssignment()`, and `notifyNote()` recipients to authorized `(academicYear, targetSemester, targetDivision)` rules while preserving Admin broadcast notifications. |
| [public/script.js](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) | Added `CLIENT_SUPPORTED_ATTACHMENT_ACCEPT`, `validateClientAttachmentFile()`, `getActiveFacultyAllocationsForYear()`, `isUniversalClientDivision()`, `combineAllocationDivisions()`, `getFacultyAllowedDivisionsForSubject()`, and `countDistinctAssignments()`. Updated `getFacultySubjectDivision()`, `getFacultyEligibleSubjects()`, `updateStudentOverallAttendance()`, `canDeleteNotice()`, `getRelevantNoticesForUser()`, `initNoticesPage()`, `pages.notices`, `initAssignmentsPage()`, `pages.assignments`, `initNotesPage()`, `pages.notes`, `pages.marks` (`#marksDivisionFilter`), `pages.attendance` / attendance roster & history labels, `facultyDashboard()`, and `#btnClearAllAssignments` cache sync. |
| [scripts/test-academic-security.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-academic-security.js) | Updated legacy faculty notice fixture targeting (Tests 15, 27, 30, 31) and added FP4 Tests 31–35 (Replica Set) + 4 Standalone checks covering H-3 notice API & push recipient targeting, M-3 magic-byte/attachment `400` rejections & Div A vs Div B download isolation, M-4 dynamic `Div C` assignment/notes & scoped clear-all, M-5 all-null/mixed marks & zero duplicate pushes, and M-6 year-scoped attendance percentages & client helper parity. |
| [docs/faculty-portal/round-fp4-academic-records-integrity-report.md](file:///c:/Users/Asus/Documents/CampusSphere/docs/faculty-portal/round-fp4-academic-records-integrity-report.md) | This implementation report. |

---

## 3. Architecture & Behavioral Details

### 3.1 Notice Targeting & Isolation (H-3)
- **Faculty Creation:** `POST /api/academic/notices` routes faculty submissions through `resolveAndValidateNoticeTargeting()`, rejecting missing, universal (`"all"`), or unauthorized subject/semester/division combinations before persistence.
- **Admin Creation:** Administrators retain broadcast capabilities (`target`: `"all"`, `"student"`, `"faculty"`), preserved in both notice feeds and `notifyNotice()`.
- **Visibility & Downloads:** Student `GET /api/academic/data` responses, `getRelevantNoticesForUser()`, and `GET /api/academic/attachments/:filename` uniformly require a matching `academicYear`, semester, and division for faculty notices and deny out-of-scope students with `403`.

### 3.2 Attachment Security & Storage (M-3)
- Frontend inputs (`#noticeFile`, `#assignmentDocFile`, `#notesFile`) restrict selection via `CLIENT_SUPPORTED_ATTACHMENT_ACCEPT` and validate files pre-submission with `validateClientAttachmentFile()`.
- Backend `validateIncomingAttachmentField()` verifies MIME/data URL bounds prior to decoding and rejects malformed or unsupported files with `400 INVALID_ATTACHMENT` instead of silently clearing `fileData` on `200 OK`.
- Notice attachments reuse disk storage under `ATTACHMENT_BASE_DIR` and return `/api/academic/attachments/...` URLs with rollback cleanup on failure.

### 3.3 Dynamic Divisions & Assignments/Notes/Marks Scopes (M-4)
- `#marksDivisionFilter`, `#notesDivision`, `#assignmentTargetDivision`, and `#assignmentDivisionFilter` dynamically derive options from configured `ACADEMIC.divisions` intersected with faculty assignment scope (`getFacultyAllowedDivisionsForSubject()`).
- `#btnClearAllAssignments` prompts once and evicts only active-year, current-faculty, matching-subject entries using backend `res.deletedIds`, preserving peer faculty and historical year assignments.

### 3.4 Null CIE Marks & Year-Scoped Attendance/Allocations (M-5, M-6)
- Unentered CIE components remain `null` and render `Awaiting Marks` without `0` coercion. `PUT /api/academic/marks` and `notifyMarks()` trigger notifications only when numeric values exist (`hasAnyNumericCieMark` / `hasNumericMarkComponent`) and differ from previous values (`!areNumericMarksEqual`).
- `getFacultyEligibleSubjects()` and `getFacultySubjectDivision()` scope strictly to active-year `facultyAllocations` when present.
- `recalculateOverallAttendance()`, `executeSaveAttendanceWrite()`, `updateStudentOverallAttendance()`, and `countDistinctAssignments()` filter strictly by `academicYear`, clearing stale subject percentages when all logs in a subject/year are removed.

---

## 4. Verification & Test Attribution

All syntax, core unit, security, push notification, integration, UX, XSS, and real headless Chrome CDP QA suites passed against isolated local test databases (`MongoMemoryReplSet` / `MongoMemoryServer`, zero production Atlas access):

| Suite / Command | Result | Attribution / Scope Notes |
| --- | --- | --- |
| `node --check server.js; node --check services/pushNotificationService.js; node --check public/script.js` | **PASS** (exit 0) | Clean syntax across all modified runtime modules after final edits. |
| `npm test` | **PASS** (exit 0) | All 7 suites passed after final edits: `test-production-auth-config.js` (35/35), `test-sensitive-data-audit.js` (62/62), `test-prompt27-light-mode-enforcement.js`, `test-prompt33-card-hover-stability.js`, `test-prompt23-mobile-screen-fit.js`, `test-prompt22-mobile-responsive.js`, and `test-faculty-workflows.js` (19/19). |
| `npm run test:xss-lint` | **PASS** (91/91) | Audited 91 `innerHTML` interpolations after final edits; 0 unescaped interpolations. |
| `npm run test:ux` | **PASS** (40/40) | Static/UX audit passed (`Suite 6` skipped cleanly when CDP was not pre-bound). |
| `node scripts/test-academic-security.js` | **PASS** (39/39) | 35/35 Replica-Set + 4/4 Standalone `MongoMemoryServer` tests passed after the final code edit, including FP1–FP4 Tests 31–35. |
| `node scripts/test-user-api-security.js` | **PASS** (36/36) | Verified after final edits (`MongoMemoryReplSet`). |
| `node scripts/test-prompt29-push-notifications.js` | **PASS** (49/49) | Verified H-3 notice push targeting, M-5 all-null suppression & duplicate push prevention, and existing push suites (`MongoMemoryReplSet`). |
| `node scripts/test-real-database-integration.js` | **PASS** (exit 0) | Passed against isolated `MongoMemoryServer`. |
| `node scripts/test-attendance-fallback-isolation.js` | **PASS** (13/13) | Verified non-destructive attendance fallback isolation (`MongoMemoryServer` / harness). |
| `node scripts/test-attendance-fallback-integration.js` | **PASS** (12/12) | Verified real-DB attendance fallback integration (`MongoMemoryServer`). |
| Interactive Headless Chrome CDP FP4 Browser QA | **PASS** (25/25) | Executed after final edits against isolated `MongoMemoryReplSet` on port `3097` (`2026–27` active, `2024–25` historical, configured `["Div A", "Div B", "Div C"]`). Verified: versioned `facultyAllocations` hiding historical `2024–25` `dbms`; Faculty scoped `Div A / 2nd Semester` notice + PNG attachment URL + `.txt` client block + `400 INVALID_ATTACHMENT` spoof reject; `stu_divA_sem2` visibility/`200` download vs `stu_divC_sem1`, `stu_divB_sem2`, and `stu_divA_sem3` isolation/`403` download; Admin broadcast notice visibility across divisions; Attendance `1st Year • 2nd Semester • Div A` roster chip, initial `Not Marked`, zero `Mark All Present`, incomplete-save guard, and `1st Year` history save; dynamic `Div C` in `#marksDivisionFilter`, `#notesDivision`, `#assignmentTargetDivision`, `#assignmentDivisionFilter`; CIE `Awaiting Marks` & mixed-mark save (`23`); Dashboard distinct `Total Assignments` count excluding `2024–25`; single-confirm `#btnClearAllAssignments` preserving `hist-asg-1` and `peer-asg-1`; zero runtime JS/console errors and zero HTTP `5xx`. Temporary scratch script deleted immediately after run. |
| `node scripts/test-faculty-academic-year-authorization.js` | 37 Passed, 1 Failed | `[Pre-existing]` Test 38 (`DELETE /api/users` Round 3.4 standalone transaction check) failed identically prior to FP4; user deletion routes were untouched in FP4. |
| `node scripts/test-division-sync.js` | Interrupted (Atlas lookup) | `[Environment Limitation]` Standalone suite reads `.env` Atlas SRV hostname (`querySrv ETIMEOUT` in sandbox); killed cleanly without Atlas access. |

---

## 5. Institutional Invariants & Scope Boundaries

- **Preserved Invariants:** Zero `Mark All Present` mechanisms, intact 3-state (`P` / `A` / `Not Marked`) incomplete-attendance save protection, zero fabricated `0` CIE marks, 55-subject NEP catalog untouched, light-mode-only UI, and zero university Results / SGPA / CGPA modules.
- **Deferred Outside FP4:** Broad portal accessibility/responsive polish and any unrelated progression/lifecycle work remain out of scope for Round FP4 (FP5 not started).
