# CampusSphere — Round 3.2: Registration Browser QA Defect Remediation Report

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** Dynamic User Population & Account Lifecycle
**Round:** 3.2 — Registration Browser QA Defect Remediation
**Mode:** CONTROLLED IMPLEMENTATION AND REGRESSION VERIFICATION
**Date:** 28 November 2026

---

## 1. Executive Verdict

All four findings (`QA-R3.1-01` through `QA-R3.1-04`) identified during Round 3.1 interactive browser QA have been remediated cleanly with minimal, targeted edits while preserving all accepted Round 2 / Round 3 functionality and the five institutional policy decisions.

Every required automated suite (`npm test` covering 7 suites / **219 assertions**, plus 5 targeted Phase 8 / Round 2 / Round 3 / Security suites covering **111 assertions** — **330 total automated assertions**) and interactive headless Chrome CDP verification (**8 / 8 checks**) passed with **zero failures**, **zero runtime exceptions**, and **zero console errors**.

**Final Round 3.2 Status:** **PASS — All Completion Criteria Met**

---

## 2. Four Original Findings & Remediation Status

| ID | Severity | Defect Summary | Location | Remediation Applied | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-R3.1-01** | **Medium** | `setPageSignupDivisionValue()` dispatched `"change"` into an unconditional `"change"` listener, throwing `RangeError: Maximum call stack size exceeded` and aborting `.active` / `aria-checked` updates on `.div-pill-btn`. | `public/script.js` (`L13670-13722`, `L13795-13799`) | Separated DOM pill sync (`syncPageDivisionPillUI()`) from value assignment (`setPageSignupDivisionValue()`), removed recursive `dispatchEvent` inside the setter, consolidated duplicate click listeners onto a single delegated container handler + keyboard arrow navigation, and updated the `"change"` listener to call `syncPageDivisionPillUI()`. Added automated VM execution regression test `#21`. | **REMEDIATED & VERIFIED** |
| **QA-R3.1-02** | **Low** | Public `#signupPage` showcase panel still rendered a static `"Faculty Registration"` feature card contradicting the student-only policy subtitle on the right. | `public/index.html` (`L1002-1008`) | Updated card heading to `"Student-Only Public Portal"` with copy: `"Public signup is for BCA students only; faculty accounts are provisioned by college administration."`, preserving existing layout, typography, colors, and `cs-icon` design. | **REMEDIATED & VERIFIED** |
| **QA-R3.1-03** | **Low** | Initial `"Select Course Year first"` Semester placeholder occupied column 1 of `.semester-segmented-toggle`'s 2-column grid, wrapping across two lines and clipping vertically inside the `40px` pill bar. | `public/script.js` (`L13629`), `public/style.css` (`L2013-2025`) | Replaced inline styles with `.sem-placeholder` span and styled `.signup-card .semester-segmented-toggle .sem-placeholder` with `grid-column: 1 / -1 !important`, `height: 100% !important`, `display: flex !important; align-items: center !important`, and `white-space: nowrap !important`. | **REMEDIATED & VERIFIED** |
| **QA-R3.1-04** | **Low** | Repeated login/logout transitions could stack multiple `"Enable Real-Time Notifications?"` toast banners along the bottom-right viewport edge. | `public/script.js` (`L4204-4274`, `L11446-11450`) | Added module-scoped `notifPromptTimer` tracking + `clearPendingNotificationPrompt()`, guarded against existing `.notif-permission-toast` DOM nodes both before scheduling and inside the timeout callback (after verifying active `currentUser`), and invoked `clearPendingNotificationPrompt()` inside `logout()`. | **REMEDIATED & VERIFIED** |

---

## 3. Exact Files Modified

Only the minimal targeted frontend files and the Round 3 admission regression suite were edited:
1. [`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js) — Broke division selection recursion (`syncPageDivisionPillUI`, `setPageSignupDivisionValue`, `wirePageDivisionPillEvents`, `"change"` listener), switched empty semester placeholder to `.sem-placeholder`, and deduplicated `"Enable Real-Time Notifications?"` timers/prompts across `checkPromptDesktopNotifications()` and `logout()`.
2. [`public/index.html`](file:///c:/Users/Asus/Documents/CampusSphere/public/index.html#L1002-L1008) — Updated left showcase feature card copy on `#signupPage` to accurately communicate student-only public signup and admin-provisioned faculty accounts.
3. [`public/style.css`](file:///c:/Users/Asus/Documents/CampusSphere/public/style.css#L2013-L2025) — Added full-width flex styling for `.signup-card .semester-segmented-toggle .sem-placeholder`.
4. [`scripts/test-student-admission-registration.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-student-admission-registration.js#L440-L558) — Added automated VM division-selection recursion & active/ARIA regression check (`Test 21`) and UI remediation structural checks (`Test 22`).

Zero backend routes, Mongoose schemas, auth middleware, database records, or build configurations were changed.

---

## 4. Technical Explanation of the Recursion Fix (`QA-R3.1-01`)

### Root Cause
1. In `public/script.js`, clicking a division pill invoked `setPageSignupDivisionValue(divVal)`, which assigned `pageSignupDivision.value = divVal || ""` and immediately called `pageSignupDivision.dispatchEvent(new Event("change"))`.
2. A `"change"` event listener attached to `#pageSignupDivision` unconditionally called `setPageSignupDivisionValue(pageSignupDivision.value)`.
3. That synthetic `"change"` event synchronously re-entered `setPageSignupDivisionValue`, which dispatched `"change"` again in an infinite loop until V8 threw `RangeError: Maximum call stack size exceeded` before lines toggling `.active` and `aria-checked` on `.div-pill-btn` could execute. Additionally, `wirePageDivisionPillEvents()` previously bound both a delegated container `click` listener and per-button `onclick` handlers, firing selection twice per click.

### Fix Architecture
- Extracted pure visual synchronization into `syncPageDivisionPillUI(divVal)`, which updates only `.active` and `aria-checked` attributes on `.div-pill-btn` buttons without mutating input value or dispatching events.
- Updated `setPageSignupDivisionValue(divVal)` to assign `pageSignupDivision.value = divVal || ""` and call `syncPageDivisionPillUI(nextVal)` without re-dispatching `"change"`.
- Consolidated division selection onto one delegated `click` listener (plus `keydown` `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown` radio navigation) in `wirePageDivisionPillEvents()`, which assigns the division via `setPageSignupDivisionValue(divVal)` and emits `"change"` once.
- Updated `pageSignupDivision`'s `"change"` listener to invoke `syncPageDivisionPillUI(pageSignupDivision.value)`, allowing external programmatic changes (`pageSignupDivision.value = "Div B"; dispatchEvent(new Event("change"))`) to sync pill state in depth 1 with zero recursion.

---

## 5. Automated Regression Verification Commands & Actual Results

Executed **after** the final Round 3.2 edit cleanly against isolated local test environments:

| Suite | Command | Environment / Sandbox Note | Actual Result |
| :--- | :--- | :--- | :--- |
| Canonical `npm test` (7 suites) | `npm test` | Sandboxed (`BypassSandbox: false`) | **Command exited 0**: Prompt 10 Auth Config (`35/35`), Non-Destructive Audit (`62/62`), Prompt 27 Light Mode (`19/19`), Prompt 33 Card Hover (`29/29`), Prompt 23 Mobile Screen Fit (`25/25`), Prompt 22 Mobile Responsive (`30/30`), Faculty Workflows (`19/19`) — **219 / 219 Passed (0 Failed)** |
| Student Admission Cohort | `node scripts/test-student-admission-cohort.js` | Sandboxed (`BypassSandbox: false`) | **10 / 10 Passed (0 Failed)** |
| Academic-Year Lifecycle & Privacy | `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed (`BypassSandbox: false`) | **19 / 19 Passed (0 Failed)** |
| Round 3 Student Admission & Registration | `node scripts/test-student-admission-registration.js` | `MongoMemoryReplSet` (`BypassSandbox: true` required for local replica-set socket binding after sandbox `EACCES 127.0.0.1`) | **22 / 22 Passed (0 Failed)** *(includes new Tests 21 & 22)* |
| Round 2 Account Lifecycle Foundation | `node scripts/test-account-lifecycle-foundation.js` | `MongoMemoryReplSet` (`BypassSandbox: true`) | **28 / 28 Passed (0 Failed)** |
| User API Security & Privacy | `node scripts/test-user-api-security.js` | `MongoMemoryReplSet` + HTTP port 3099 (`BypassSandbox: true`) | **32 / 32 Passed (0 Failed)** |

*(Total across all executed regression suites: **330 assertions passed, 0 failed**).*

---

## 6. Interactive Chrome CDP Verification Results

Executed interactively via headless Chrome + CDP on an isolated ephemeral Express + `MongoMemoryReplSet` server (`http://127.0.0.1:3198`, disposable test users, active academic year `2026–27`; temporary scratch runner deleted immediately after verification):

| Check | Verification Outcome | Observed Metrics / Details |
| :--- | :--- | :--- |
| **Showcase Copy (`R32-showcase-copy`)** | **PASS** | `#signupPage .auth-showcase-panel` no longer contains `"Faculty Registration"`; renders features `["Student Registration", "Student-Only Public Portal", "Instant Activation"]` explicitly stating faculty accounts are provisioned by college administration. |
| **Semester Placeholder (`R32-semester-placeholder-fit`)** | **PASS** | Measured across desktop and mobile viewports: single line (`whiteSpace: "nowrap"`), zero horizontal/vertical clipping (`clip = false`). |
| **Division Selection — Div A (`R32-division-select-A`)** | **PASS** | `pageSignupDivision.value === "Div A"`, `Div A` button `.active === true` & `aria-checked === "true"`, `Div B` inactive & `aria-checked === "false"`, `0` runtime exceptions. |
| **Division Selection — Div B (`R32-division-select-B`)** | **PASS** | `pageSignupDivision.value === "Div B"`, `Div B` button `.active === true` & `aria-checked === "true"`, `Div A` inactive & `aria-checked === "false"`, `0` runtime exceptions. |
| **Public Signup Submission (`R32-student-signup-divB-portal`)** | **PASS** | Submitted registration with `Div B`; landed immediately in Student Portal with `division: "Div B"`, `academicYear: "2026–27"`, and `admissionYear: "2026–27"` persisted server-side. |
| **Notification Prompt Deduplication (`R32-notification-dedup`)** | **PASS** | With `Notification.permission === "default"`, 4 rapid cleared-flag calls rendered strictly `1` `.notif-permission-toast`, `logout()` cleared it cleanly (`0`), student re-login rendered `1`, and subsequent admin login rendered `1` without stacking. |
| **Admin Modal Provisioning (`R32-admin-student-modal`)** | **PASS** | Navigated to Students module and confirmed `#signupModal` opened cleanly after multi-session transitions. |
| **Runtime Error & Network Hygiene (`R32-zero-console-exceptions`)** | **PASS** | `exceptions = 0`, `consoleErrors = 0`, `netFails = 0`, `5xx = 0`. |

---

## 7. Desktop & Mobile Viewport Observations

Measured in Chrome DevTools and visually confirmed in rendered screenshots (`qa_screenshots/r32_01_desktop_signup_placeholder.png`, `r32_02_mobile_360_signup.png`, `r32_03_division_b_active_before_submit.png`, `r32_04_admin_portal_dedup_notif.png`):

| Viewport | Semester Placeholder Box (`.sem-placeholder`) | Clipped? | Single Line? | Visual Layout Observation |
| :--- | :--- | :--- | :--- | :--- |
| Desktop `1440×900` | `263px × 32px` | `false` | Yes | Centered vertically in full-width container; updated showcase card & masked passwords look balanced in light mode. |
| Desktop `1366×768` | `263px × 32px` | `false` | Yes | Clean fit without wrapping or truncation. |
| Mobile `390×844` | `280px × 32px` | `false` | Yes | Collapses cleanly to 1-column form layout with `≥16px` mobile inputs preserved. |
| Mobile `360×800` | `270px × 32px` | `false` | Yes | Zero horizontal overflow (`360px` card width fits cleanly). |

---

## 8. Console & Network Findings

- **Uncaught Exceptions:** `0` (`RangeError` completely eliminated)
- **Console Errors:** `0`
- **Failed Network Requests:** `0`
- **Unexpected HTTP `>= 500` Responses:** `0`
- Note on local QA harness port (`3198`): `CORS_ORIGINS=http://127.0.0.1:3198,http://localhost:3198` was set in the isolated harness environment because `server.js` `defaultAllowedOrigins` only pre-authorizes ports `3000`, `5173`, and `3099`.

---

## 9. Confirmation: Zero Production Database Access

All database operations during automated tests and headless Chrome QA executed strictly against ephemeral in-memory `MongoMemoryReplSet` instances (`CampusSphere_admission_test`, `CampusSphere_r32_qa`, etc.). No connection was opened to MongoDB Atlas, zero migrations were run, and zero production user or academic records were accessed or modified.

---

## 10. Confirmation: Pre-Existing Changes Preserved

`git status --short` confirms all pre-existing uncommitted Round 2 and Round 3 files (`models/User.js`, `server.js`, `services/*`, `scripts/*`, `docs/`) remain intact; only the targeted edits listed in Section 3 plus this deliverable report (`round-3.2-registration-browser-qa-remediation-report.md`) were added/updated, with zero destructive Git commands used and zero temporary scripts left inside the repository.

---

## 11. Remaining Defects or Limitations

- **None (Critical / Medium / Low)** in the tested public student registration, administrator student/faculty provisioning, or notification prompt deduplication workflows.
- Mobile responsive verification covers the `#signupPage` container, showcase copy, and `.sem-placeholder` metrics at `360px` and `390px`; existing `Prompt 22` and `Prompt 23` suites additionally pass (`30/30` and `25/25`) across viewports.

---

## 12. Round 4 Readiness Recommendation

**RECOMMENDED TO PROCEED TO ROUND 4.**
All Round 2 account lifecycle foundations, Round 3 student admission/registration workflows, Round 3.1 browser QA checks, and Round 3.2 remediations are verified working end-to-end across UI, API, RBAC, and isolated replica-set persistence with zero open defects.
