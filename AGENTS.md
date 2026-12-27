# CampusSphere — Permanent Agent & Developer Guidelines
**Canonical Project Root:** `c:\Users\Asus\Documents\CampusSphere`  
**Application:** Academic Management & Institutional Portal — Bharatesh College of Computer Applications, Belagavi  
**Target Environment:** Node.js (Express 5) • MongoDB (Mongoose) • Vanilla ES6+ Frontend • Light Mode Institutional System  
**Applicability:** Mandatory for all AI agents, software engineers, and automated workflows modifying this repository.

---

## 1. Zero-Unnecessary-Files & Zero-Bloat Policy (STRICT)

1. **No Throwaway / Unwanted Files:** Never create temporary diagnostic scripts, scratch files, throwaway test scripts, logs, backups, or dumps inside the project tree (`scripts/`, `public/`, root, etc.).
2. **Clean Workspace Rule:** If an ephemeral script is genuinely required for diagnostic execution during an active task, it must be stored exclusively in external scratch directories (or immediate memory) and **deleted immediately upon execution**. The workspace must remain pristine at the end of every turn.
3. **No Redundant Documentation:** Do not generate unsolicited markdown files, architectural proposals, notes, or redundant summaries in the repository. The only permitted project documentation is existing canonical documentation and this `AGENTS.md`.
4. **No Clutter in `scripts/`:** Do not create ad-hoc `test-promptXX.js` files. Automated checks must be added only when explicitly requested and consolidated into existing canonical test runners.
5. **No Unused Components or Dead Code:** Never scaffold placeholder modules, uncalled helper functions, commented-out dead code blocks, or unused CSS rules.

---

## 2. File Preservation & Explicit User Approval Guard (MANDATORY)

1. **No Unauthorized File Mutations:** Never delete, rename, move, archive, or rewrite existing project files (including scripts, database models, templates, styles, utilities, or configuration) without inspecting dependencies and obtaining explicit user approval.
2. **Dependency & Caller Impact Analysis:** Before proposing or executing any file removal, renaming, or archival:
   - Search the entire repository for references in `package.json` scripts.
   - Verify all `require()`, dynamic imports, HTML `<script>` tags, CSS `@import` statements, and DOM event dispatchers.
   - Provide an explicit impact report to the user and wait for unambiguous approval before taking any action.

---

## 3. Architecture Inspection Before Modification

1. **Inspect Before Changing:** Always thoroughly inspect the existing codebase, file structure, schemas, endpoints, and CSS tokens before proposing or making changes. Never assume an implementation exists or works in a particular way without inspecting the source.
2. **Trace the Data Flow:** Understand the full end-to-end integration:
   - Client UI (`public/script.js`, `public/style.css`, HTML entry points)
   - REST API & Middleware (`server.js`, `services/`)
   - MongoDB Collections & Local Storage (`models/`, `data/academic.json`, `data/database.json`)
3. **Preserve Architectural Patterns:** Respect existing Vanilla JS component lifecycles, event delegation patterns (`data-action`, `data-navigate`), synchronous/asynchronous state persistence (`saveAcademicData`, `syncAcademicDataToBackend`), and CSS variable design tokens.

---

## 4. Code Reuse, Helper Verification & Minimality Principles

1. **Helper Function Existence Verification (MANDATORY):**
   - Always verify that listed helper functions **actually exist** in the target file or runtime scope before using, invoking, or recommending them.
   - Never assume a helper exists based on historical memory, past conversations, or general conventions without verifying its line-level definition in the active codebase.
2. **Reuse Existing Utilities (Once Verified):**
   - **Frontend UI & Academic Helpers:** `subjectById(id)`, `getStudentRecord(username)`, `getStudentsForSubject(subjectId, division)`, `getSubjectMarksConfig(subjectId)`, `renderIcon(name, size)`, `escapeHtml(str)`, `escapeAttr(str)`, `showToast(msg, type)`, `withActionLock(button, fn)`.
   - **Backend Security & Scoping:** `requireAuth(roles)`, `rateLimitExpensive`, `verifyAuthToken(token)`, `validateFacultyAttendanceAuthorization(user, subject, division, semester)`, `canFacultySetSubject(user, subject, semester, division)`, `stripHtmlTags(str)`.
   - **CSS System:** Existing design tokens (`--cs-primary`, `--cs-surface`, etc.), `.panel`, `.panel-head`, `.badge`, `.badge-p`, `.badge-a`, `.badge-unmarked`, `.btn-sm`, `.primary-btn`, `.secondary-btn`, `.table-wrap`, `.chip-sm`.
3. **Minimal Contiguous Edits:** Make surgical, high-precision edits rather than rewriting large sections of code.
4. **Create Files Only When Architecturally Essential:** New files are permitted ONLY when architecturally required (e.g., a completely new institutional feature requested by the user). Otherwise, extend existing modules cleanly.

---

## 5. Preservation of Security, Database & RBAC Integrity

1. **Role-Based Access Control (RBAC):**
   - Strictly maintain three isolated user roles: `student`, `faculty`, `admin`.
   - Admin capabilities (user provisioning, division cascading, syllabus updates, database migration) must **never** be accessible to faculty or students.
   - Faculty capabilities are strictly scoped to assigned subjects, semesters, and divisions (`Div A`, `Div B`, or `Both Divisions`).
   - Student access is strictly read-only for academic data and limited to their own personal attendance, CIE marks ledger, and division-specific notices.
2. **Data Isolation & Backend Redaction:**
   - Server endpoints (`GET /api/attendance`, `GET /api/academic/data`) must redact other students' records before transmitting responses to student clients.
   - Frontend views must never inject or render other students' private marks or attendance into the student DOM.
3. **Injection Prevention:**
   - Always sanitize dynamic HTML interpolations using `escapeHtml()` and `escapeAttr()` in `public/script.js`.
   - Use `stripHtmlTags()` on the backend for user-submitted text (notices, titles, notes).
   - Zero unsanitized `innerHTML` interpolations.
4. **Token & Secret Safety:**
   - Never log, commit, or expose plaintext passwords, JWTs, or `SESSION_SECRET` values.
   - Production startup guard in `server.js` must remain intact (fatal error if `SESSION_SECRET` is missing or insecure).

---

## 6. Academic Data Integrity & Institutional Invariants

1. **Authoritative Subject Catalog (`AcademicStore.subjects`):**
   - MongoDB `AcademicStore.subjects` is the single authoritative runtime catalog for active institutional subjects (currently **36** configured subjects).
   - Operational mirrors (`data/academic.json`, `data/database.json` `academic.subjects`) reflect `AcademicStore.subjects` via `fileSyncService.js`, and the `SUBJECTS` array in `public/script.js` mirrors the same **36** active subjects strictly as a fallback when `ACADEMIC.subjects` is empty.
   - Active Distribution (template fallback credits; academic years are configured dynamically via `AcademicYear` and must not be hardcoded onto subjects):
     - **1st Year BCA** (Semesters 1 & 2): 20 subjects (11 + 9), 53 credits
     - **2nd Year BCA** (Semesters 3 & 4): 14 subjects (11 + 3 languages), 37 credits
     - **3rd Year BCA** (Semesters 5 & 6): 2 subjects (1 + 1 English), 6 credits
   - No duplicate subject IDs, no invalid credit allocations, no corrupted semester bindings. Preserve historical ID mappings (e.g., inside `getSemesterForSubject()`) so existing academic records continue resolving safely.
2. **Attendance Model Invariants:**
   - **Three-State Model:** Students must explicitly transition between `Present` (`P`), `Absent` (`A`), and `Not Marked` (`""`).
   - **Zero Auto-Present:** There must **never** be a "Mark All Present" or automatic bulk present marking mechanism.
   - **Incomplete Attendance Guard:** Attendance saving must be blocked if any student remains in the `Not Marked` state, with an explicit count and row highlight.
   - **75% Mandatory Attendance Margin:** Deficits ($<75\%$) must show consecutive classes needed ($\lceil 3\text{Taken} - 4\text{Attended} \rceil$). Buffers ($\ge 75\%$) must show permissible misses ($\lfloor \frac{4\text{Attended} - 3\text{Taken}}{3} \rfloor$).
3. **Continuous Internal Evaluation (CIE) Marks Invariants:**
   - Flexible component configuration: 1st Internal (out of 20 or 40), 2nd Internal (out of 20 or 40), Assignment (fixed out of 10).
   - Component bounds validation ($0 \le \text{mark} \le \text{max}$) must be enforced on both client and server. Negative marks are prohibited.
   - **Zero Fabricated Zeros:** Unentered marks must remain `null` and display as `Awaiting Marks` or `Not posted` with placeholder `--`. They must never be converted to `0`.
4. **Strict Prohibited Modules:**
   - **NO Results Module:** Semester-end university examinations and degree results are conducted externally by Rani Channamma University (RCUB). CampusSphere must not contain a university Results module.
   - **NO SGPA / CGPA Calculations:** Internal evaluation does not calculate official university SGPA/CGPA.
   - **NO Hero Images / Heavy Graphics:** Preserve the clean institutional typography and professional academic header.
   - **Light Mode Only:** Enforce `color-scheme: light !important`. No dark mode switcher or dark themes.

---

## 7. Testing Discipline & Error Attribution (MANDATORY)

1. **Distinguish New Errors from Pre-Existing Errors:**
   - When running tests or analyzing command output, explicitly distinguish newly introduced errors from pre-existing legacy test failures, environment-specific restrictions (e.g. sandbox socket binding for in-memory MongoDB), or benign development warnings.
   - Never report a pre-existing condition or historical baseline failure as a regression caused by the current turn's changes without establishing a prior baseline.
2. **Baseline Verification Before Diagnosis:**
   - If a test fails, verify whether that exact test was already failing or passing prior to your edits.
   - Report test results with clear attribution: `[Pre-existing]`, `[Environment Limitation]`, or `[New Regression]`.

---

## 8. Dependency Discipline & Maintainability

1. **Zero Unnecessary Packages:** Do not install new npm dependencies without explicit justification and user approval. CampusSphere relies on standard Node.js built-ins and core packages (`express`, `mongoose`, `jsonwebtoken`).
2. **Responsive Verification:** All user interfaces must adapt smoothly across viewports:
   - Desktop: `1440px`, `1366px`
   - Tablet: `768px`
   - Mobile: `390px`, `375px`, and `360px` (standard minimum width)
3. **Touch Targets & Form Usability:** Mobile touch targets must be at least 40px; form inputs on mobile must have font-size $\ge 16\text{px}$ to prevent iOS auto-zoom; modals must remain contained within viewport (`max-height: 92vh`).
4. **Production Readiness:** Ensure every change runs cleanly without breaking existing tests (`npm test`), throws zero uncaught exceptions, and produces zero console errors.
