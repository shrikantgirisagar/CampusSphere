# CampusSphere — Round 3.1: Interactive Registration Browser QA Report

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** Dynamic User Population & Account Lifecycle
**Round:** 3.1 — Interactive Registration Browser QA
**Mode:** STRICT QA / VERIFICATION ONLY (Zero application source files, schemas, or live databases modified)
**Date:** 28 November 2026

---

## 1. Executive Summary

Interactive headless Chrome browser verification (via Chrome DevTools Protocol) and backend/security regression re-verification were executed against an isolated local `MongoMemoryReplSet` environment (zero connection to MongoDB Atlas or production records).

All **21 interactive browser assertions across Tests A–E** passed their functional workflow checks (missing/duplicate academic-year error states, public student-only registration, BCA placement synchronization, 10+ char password validation, immediate post-signup authenticated portal session, RBAC/duplicate rejection, Admin student provisioning without session displacement, and Admin faculty provisioning + public faculty 403 block), and all **5 automated regression suites (109 total assertions)** passed with zero failures.

However, interactive browser DevTools monitoring uncovered **1 real client-side JavaScript runtime defect (`RangeError: Maximum call stack size exceeded`)** triggered on public student division selection (`public/script.js:13646-13650`, `13761-13765`), plus **3 minor UI/copy polish findings** observed visually in the captured screenshots.

| Verdict Category | Outcome | Summary |
| :--- | :--- | :--- |
| Functional Registration & RBAC Workflows (Browser Tests A–E) | **PASS (21 / 21 checks)** | Core Round 3 public student, academic-year guard, and admin student/faculty provisioning flows function cleanly end-to-end. |
| Console / Runtime Exception Hygiene | **DEFECT FOUND (1 Bug)** | `setPageSignupDivisionValue()` (`public/script.js:13649`) dispatches `"change"` into an unconditional `"change"` listener (`public/script.js:13761-13765`), throwing `RangeError: Maximum call stack size exceeded`. |
| Visual / Copy Consistency | **3 MINOR OBSERVATIONS** | Legacy `"Faculty Registration"` showcase card copy in `public/index.html:1005-1006`, initial `"Select Course Year first"` two-line wrapping/clipping, and stacking `"Enable Real-Time Notifications?"` banners (`public/script.js:4225`) across re-logins. |
| Automated Regression Suites | **PASS (109 / 109 assertions)** | All 5 automated suites passed cleanly after browser QA completion. |

---

## 2. Environment & Safety Verification

### Safety Guardrails Compliance
- **Zero Source Code Mutations:** Confirmed via `git status --short` before and after QA — identical working tree with zero edits to application source code, models, styles, or test files.
- **Zero Production Database Access:** All tests executed strictly against a temporary in-memory replica set (`MongoMemoryReplSet`) with disposable test credentials only.
- **Zero Secret Leakage:** No passwords, JWT session tokens, or `SESSION_SECRET` values were written into logs, reports, or screenshots; password fields remained visually masked in all rendered captures.
- **Clean Workspace:** Temporary Chrome CDP QA runner (`qa-round3-browser.js`) was executed from the external brain scratch directory and deleted immediately after verification (`AGENTS.md` Rule 1.2). Screenshots remain stored outside the repository in `<appDataDir>/brain/2192fd99-68b6-48c1-abd4-b147a3dc1db6/qa_screenshots/`.

### Test Environment Configuration Note
- Dedicated ephemeral Express + `MongoMemoryReplSet` instance bound on `http://127.0.0.1:3197`.
- **Environment Observation (`CORS_ORIGINS`):** Running `server.js` on a custom local port (`3197`) requires setting `CORS_ORIGINS=http://127.0.0.1:3197,http://localhost:3197` because `defaultAllowedOrigins` (`server.js:293-305`) restricts browser `POST` origins to ports `3000`, `5173`, and `3099`.

---

## 3. Test-by-Test Browser Execution Results

### Browser Test B — Academic-Year Error Handling (`3 / 3 PASS`)
| Check | Action & Observation | Result |
| :--- | :--- | :--- |
| **B1 — Missing Active Year Banner** | Loaded `#signupPage` with zero active `AcademicYear` documents (`GET /api/academic-years/active -> 404`). Banner rendered: `"Registration Unavailable: No active academic year configured."` No hardcoded fallback year rendered. | **PASS** |
| **B2 — Missing Active Year Submit Rejection** | Submitted student registration (`POST /api/users -> 400`). UI displayed clear error: `"Student registration unavailable: Active institutional academic year configuration is missing or invalid."` | **PASS** |
| **B3 — Multiple Active Years Integrity Guard** | Seeded two active `AcademicYear` documents (`GET /api/academic-years/active -> 500`). Banner rendered: `"Registration Unavailable: Data integrity error: Multiple academic years are marked active. Please contact administrator."` | **PASS** |

### Browser Test A — Public Student Registration (`6 / 6 PASS`)
| Check | Action & Observation | Result |
| :--- | :--- | :--- |
| **A1 — Public Homepage** | Opened public CampusSphere landing page at `http://127.0.0.1:3197`. | **PASS** |
| **A2 — Student-Only Signup UI** | Navigated to `#signupPage`. Verified zero faculty tabs or faculty role/department/subject inputs; subtitle showed `"Register as a BCA student to access your portal. Faculty accounts are provisioned by college administration."` | **PASS** |
| **A3 — Server Academic-Year Banner** | Seeded active academic year `2026–27`. Banner rendered `"Active Academic Year: 2026–27"` with server assignment notice. | **PASS** |
| **A4 — Course Year ↔ Semester Sync** | Clicking `1st Year`, `2nd Year`, and `3rd Year` pill controls updated semester choices dynamically to `1st Semester, 2nd Semester`, `3rd Semester, 4th Semester`, and `5th Semester, 6th Semester`. | **PASS** |
| **A5 — Password Policy Enforcement** | Verified `minlength=10` attribute, short password error `"Password must contain at least 10 characters."`, and letter+digit rule error `"Password must contain at least one letter and one number."` | **PASS** |
| **A6 — Immediate Portal Entry** | Submitted valid 1st Year student form (`POST /api/users -> 201`). Entered Student Dashboard immediately without manual login prompt; verified `GET /api/academic/data -> 200`, `Academic Year: 2026–27`, and `admissionYear: 2026–27` persisted server-side. | **PASS** |

### Browser Test C — Administrator Student Provisioning (`4 / 4 PASS`)
| Check | Action & Observation | Result |
| :--- | :--- | :--- |
| **C1 — Admin Sign-In** | Authenticated via `#loginModal` with disposable admin test account and landed on Admin Dashboard. | **PASS** |
| **C2 — Admin Student Modal Banner & Semesters** | Navigated via `.nav-item[data-page="students"]`, opened `#signupModal` for Student role, selected `2nd Year`. Verified semesters filtered to `3rd Semester, 4th Semester` and banner rendered: `"Active Academic Year: 2026–27 — 2nd Year admission assigns Operational Academic Year to 2026–27; Admission Cohort is verified separately without auto-fabrication."` | **PASS** |
| **C3 — Student Provisioned & Session Intact** | Created 2nd Year student inside modal. Verified `#signupModal` closed, admin session stayed active (`sessionStorage` token unchanged), and new student record received `academicYear: "2026–27"` with `admissionYear: ""` (not fabricated). | **PASS** |
| **C4 — Multi-Create Session Preservation** | Provisioned another student in `#signupModal` and verified administrator session remained active without displacement. | **PASS** |

### Browser Test D — Administrator Faculty Provisioning (`3 / 3 PASS`)
| Check | Action & Observation | Result |
| :--- | :--- | :--- |
| **D1 — Faculty Modal Fields Visible** | Navigated via `.nav-item[data-page="faculty"]`, opened `#signupModal` (`data-role="faculty"`). Confirmed `#facultyDeptField` and `#facultySubjectField` rendered; filtered subjects (`#btnSearchFacultySubject`) and assigned a subject via `#signupDirectSubjectsList [data-action="add-faculty-subject-direct"]`. | **PASS** |
| **D2 — Faculty Created & Admin Session Preserved** | Submitted faculty creation, verified authorized directory record (`status: 200`), and confirmed administrator session remained active. | **PASS** |
| **D3 — Public Faculty Creation Blocked** | Attempted unauthenticated `POST /api/users` with `role: "faculty"`; verified server rejected with `HTTP 403`. | **PASS** |

### Browser Test E — Session, Duplicate & Authorization Checks (`5 / 5 PASS`)
| Check | Action & Observation | Result |
| :--- | :--- | :--- |
| **E1 — Student vs Admin RBAC** | Logged-in newly registered student accessed own profile (`HTTP 200`) and received `HTTP 403` on `/api/admin/diagnostics/database`. | **PASS** |
| **E2 — Duplicate Username Rejection** | Re-registering existing username rejected cleanly with `"That username is already in use."` | **PASS** |
| **E3 — Duplicate Email Rejection** | Re-registering existing email rejected cleanly with `"That email address is already registered."` | **PASS** |
| **E4 — Existing Student Re-Login** | Existing registered student signed back in cleanly through `#loginModal`. | **PASS** |
| **E5 — Secret Hygiene Check** | Confirmed zero JWT tokens or plaintext passwords appeared in console logs, page DOM screenshots, or URL parameters. | **PASS** |

---

## 4. Console, Exception & Network Findings

### Observed Network Responses (`>= 400`)
All `>= 400` responses observed during Tests B and E were expected negative-test assertions:
- `GET /api/academic-years/active -> 404` (2x during Test B1 missing active year check)
- `POST /api/users -> 400` (1x during Test B2 missing active year submission check)
- `GET /api/academic-years/active -> 500` (1x during Test B3 multiple active years integrity check)
- `GET /api/admin/diagnostics/database -> 403` (1x during Test E1 student RBAC check)
- Zero unexpected network failures (`Network failures: []`).

### Console Log Findings
- **1 handled error log (expected negative test B2):**
  `Signup error: Error: Student registration unavailable: Active institutional academic year configuration is missing or invalid.` (`public/script.js:862`) logged while displaying UI error notice in Test B2.

### Uncaught Page Exception Discovered (**Real Runtime Defect**)
- **6 occurrences during public student signup interaction:**
  ```text
  RangeError: Maximum call stack size exceeded.
      at setPageSignupDivisionValue (http://127.0.0.1:3197/script.js?v=20261105_05:13649:26)
      at HTMLInputElement.<anonymous> (http://127.0.0.1:3197/script.js?v=20261105_05:13763:7)
  ```
  - **Exact Code Defect (`public/script.js:13646-13659` & `13761-13765`):**
    1. `setPageSignupDivisionValue(divVal)` updates `pageSignupDivision.value = divVal || ""` (`L13648`) and dispatches `pageSignupDivision.dispatchEvent(new Event("change"))` (`L13649`).
    2. `pageSignupDivision.addEventListener("change", () => { setPageSignupDivisionValue(pageSignupDivision.value); })` (`L13761-13765`) catches that synthetic `"change"` event and calls `setPageSignupDivisionValue(...)` again, causing unbounded synchronous recursion until Chrome throws `RangeError`.
    3. **User-Facing Impact:** Because `pageSignupDivision.value` is assigned right before `dispatchEvent("change")` throws, form submission still picks up the selected division value, **but** lines `13651-13658` inside `setPageSignupDivisionValue` (which toggle `.active` and `aria-checked="true"` on `.div-pill-btn`) are aborted before executing — leaving the clicked division pill unhighlighted! Notice this also correlates with `setPageSignupDivisionValue` failing to visually mark `Div A` active in screenshot `02_course_year_semester_and_banner.png`.

---

## 5. Visual & UI Inspection Summary

Captured PNG screenshots (stored in `<appDataDir>/brain/2192fd99-68b6-48c1-abd4-b147a3dc1db6/qa_screenshots/`, masked password fields, light theme verified):
1. **`01_public_student_registration_page.png`**: Clean two-column split card, light mode preserved, active academic year banner (`2026–27`) cleanly styled, zero faculty tab/inputs. Minor visual defect: Semester placeholder text `"Select Course Year first"` wraps onto two lines and clips near the bottom border of the pill container. Showcase left panel (`public/index.html:1005-1006`) still includes a static `"Faculty Registration"` feature card contradicting the student-only subtitle on the right.
2. **`02_course_year_semester_and_banner.png`**: Clicking `1st Year` highlights the year pill cleanly, updates banner copy to `"1st Year intake assigns Admission Cohort and Operational Academic Year to 2026–27."`, and populates `1st Semester` / `2nd Semester`.
3. **`03_student_registration_portal_landing.png`**: Student Dashboard renders immediately upon registration displaying `"QA Student One • Bachelor of Computer Applications (BCA) • 1st Semester • Div A • Academic Year: 2026–27"`, `9 Enrolled Subjects`, `Active Enrollment` chip, and clean light-mode navigation.
4. **`04_admin_student_creation_modal.png`**: Admin `#signupModal` renders student mode, `2nd Year` semester sync, academic-year cohort notice (`admissionYear` verified separately without auto-fabrication), and light theme over blurred backdrop. Visual defect noted: three identical `"Enable Real-Time Notifications?"` prompt toasts (`public/script.js:4225`) stacked along the right viewport edge across consecutive logins in the same browser session.
5. **`05_admin_faculty_creation_modal.png`**: Admin `#signupModal` (`Faculty Signup`) renders Faculty Department, Assigned Subjects picker, subject chip (`C Prog • 1st Semester • Primary • Both Div A & Div B`), subject search/Filter results (`✓ Added`), and masked password input.
6. **`07a_ay_missing_error.png` & `07b_ay_multiple_error.png`**: Clear red alert banners display exact server-integrity / missing-configuration messages with zero fallback year fabrication.
7. **`07c_password_validation_error.png`**: Password complexity validation renders clear inline field error below masked password input (`"Password must contain at least 10 characters."`).

---

## 6. Post-QA Automated Regression Suite Results

Re-executed after completion of browser QA against clean code (`git status` unchanged):

| Suite | Command | Scope & Environment | Result |
| :--- | :--- | :--- | :--- |
| Round 3 Admission & Registration | `node scripts/test-student-admission-registration.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true` required for local replica-set socket binding; initial sandbox attempt hit `connect EACCES 127.0.0.1`) | **20 / 20 Passed (0 Failed)** |
| Round 2 Account Lifecycle Foundation | `node scripts/test-account-lifecycle-foundation.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true`) | **28 / 28 Passed (0 Failed)** |
| User API Security & Privacy | `node scripts/test-user-api-security.js` | Isolated `MongoMemoryReplSet` + HTTP port 3099 (`BypassSandbox: true`) | **32 / 32 Passed (0 Failed)** |
| Student Admission Cohort | `node scripts/test-student-admission-cohort.js` | Sandboxed (`BypassSandbox: false`) | **10 / 10 Passed (0 Failed)** |
| Academic-Year Lifecycle & Privacy | `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed (`BypassSandbox: false`) | **19 / 19 Passed (0 Failed)** |

---

## 7. Security & Policy Compliance Assessment

- **Graduated Archive Policy (`read_only`)**: Verified intact via `test-account-lifecycle-foundation.js`.
- **Student Placement Self-Edit (`self_edit`)**: Verified intact via `test-account-lifecycle-foundation.js` and `test-student-admission-cohort.js`.
- **Server-Controlled Academic Year (`server_controlled`)**: Verified interactively in Browser Tests A, B, and C — client cannot spoof `academicYear` or `admissionYear`, and 2nd/3rd year admissions never fabricate `admissionYear`.
- **Public Faculty Registration Prevention**: Verified interactively (UI removed on `#signupPage` and unauthenticated `POST /api/users` with `role: "faculty"` rejected with `403`).
- **RBAC & Directory Privacy**: Verified interactively (`403` on admin diagnostics for students) and via `test-user-api-security.js` (`32/32`).

---

## 8. Defects & Remediation Proposals (Approval Required — Not Applied)

Because Round 3.1 is **STRICT QA / VERIFICATION ONLY**, none of the following defects were modified. Approval is requested before applying fixes in a follow-up patch:

| ID | Severity | Location | Finding | Recommended Remediation |
| :--- | :--- | :--- | :--- | :--- |
| **QA-R3.1-01** | **Medium (Functional JS Bug)** | `public/script.js:13646-13659`, `13761-13765` | `setPageSignupDivisionValue` dispatches `"change"` while the `"change"` listener calls `setPageSignupDivisionValue`, throwing `RangeError: Maximum call stack size exceeded` and aborting pill active-state updates (`.active`, `aria-checked`). | Guard against re-entry or stop dispatching `"change"` from inside `setPageSignupDivisionValue` (sync pill classes/ARIA directly without re-triggering the same listener, mirroring `setPageSignupLanguageValue` at `L13767-13777`). |
| **QA-R3.1-02** | **Low (Copy Consistency)** | `public/index.html:1002-1008` | Showcase left panel on `#signupPage` still displays a `"Faculty Registration"` feature card (`Configure department and assign your specialized teaching subjects & classes.`), while right panel states faculty accounts are admin-provisioned. | Replace or update the showcase card copy on `#signupPage` to reflect Student Onboarding / Administration-Provisioned Faculty Roles. |
| **QA-R3.1-03** | **Low (Visual Layout)** | `#signupPage` Semester pill placeholder | Initial `"Select Course Year first"` placeholder text wraps onto 2 lines and clips slightly near bottom of container before Course Year is clicked. | Adjust height/line-height or concise placeholder text so it stays vertically centered on a single line. |
| **QA-R3.1-04** | **Low (UI Overlay)** | `public/script.js:4225` | Multiple `"Enable Real-Time Notifications?"` prompt cards stack vertically during repeated login transitions within one browser session. | Deduplicate or replace any open notification prompt container before appending a new prompt banner. |

---

## 9. Files Verified (Read-Only Inspection Scope)

- `c:\Users\Asus\Documents\CampusSphere\public\index.html` (`L100-280`, `L955-1070`)
- `c:\Users\Asus\Documents\CampusSphere\public\script.js` (`L1680-1965`, `L2370-2465`, `L4225`, `L4257-4368`, `L10575-10675`, `L13630-13790`)
- `c:\Users\Asus\Documents\CampusSphere\server.js` (`L293-305`, `L9735-9740`)
- Regression test suites: `scripts/test-student-admission-registration.js`, `scripts/test-account-lifecycle-foundation.js`, `scripts/test-user-api-security.js`, `scripts/test-student-admission-cohort.js`, `scripts/test-academic-year-lifecycle-privacy.js`

---

## 10. Clean Working-Tree Confirmation

`git status --short` confirms no repository source, configuration, data, or script files were modified or added by Round 3.1 QA aside from this report (`round-3.1-interactive-registration-browser-qa-report.md`). All pre-existing uncommitted Round 2 / Round 3 files remain untouched.

---

## 11. Sign-Off Checklist

- [x] Interactive browser workflows tested across `#signupPage`, `#loginModal`, and `#signupModal` (Student & Faculty)
- [x] Missing and duplicate `AcademicYear` configurations tested interactively in browser
- [x] Real client-side JS recursion bug (`QA-R3.1-01`) isolated to exact lines via Chrome DevTools Console inspection
- [x] Visual screenshots captured & reviewed for light mode, layout, banners, and password masking
- [x] All 5 automated regression suites (109 checks) re-executed cleanly with 0 failures
- [x] Ephemeral scratch runner removed; application source code and production database untouched
