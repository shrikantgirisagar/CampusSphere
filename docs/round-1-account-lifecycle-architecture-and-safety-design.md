# CampusSphere — Dynamic User Population & Account Lifecycle Remediation
## Round 1: Account Lifecycle Architecture & Safety Design

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Database:** MongoDB / Mongoose 9
**Document Type:** Architecture & Safety Design Specification (Strictly Read-Only Design Round)
**Date:** 2026-11-27

> **Classification Key Used in Verification & Readiness Statements:**
> - **`VERIFIED`** — Directly observed in active CampusSphere source files (`models/`, `server.js`, `services/`, `public/`, `scripts/`) during read-only inspection.
> - **`NOT VERIFIED`** — Not verified against live MongoDB Atlas / production runtime state, live index cardinality, or executed migration runs (prohibited in this strictly read-only design round).

---

## 1. Executive Verdict

**Verdict: READY FOR PHASED IMPLEMENTATION (Subject to 5 Explicit Institutional & Policy Sign-Offs in Section 16).**

The proposed account lifecycle architecture is **architecturally sound, backward-compatible with existing tests and schemas, and safe for phased implementation** on CampusSphere's MongoDB/Express 5 stack.

Specifically, inspecting the live codebase confirms that:
1. **Zero Schema-Level Population Caps (`VERIFIED`):** `models/User.js` has no hardcoded user limits, and `POST /api/users` / `GET /api/stats/counts` already operate on dynamic `User` documents.
2. **Existing Token Revocation Hooks Are Ready (`VERIFIED`):** Because `authenticateRequest` (`server.js:973-1043`) performs a live `User.findOne(...)` lookup and validates `tokenVersion` on every authenticated API request, adding lifecycle status enforcement and incrementing `tokenVersion` on deactivation will immediately revoke existing tokens across all clients without changing the token format.
3. **Historical Record String-Keying Enables Safe Archival (`VERIFIED`):** Academic collections (`Attendance`, `Mark`, `Assignment`, `Note`, `Notice`, `Syllabus`) reference users by `username` string keys rather than cascading MongoDB `ObjectId` deletions. Transitioning `User.status` instead of hard-deleting accounts preserves complete historical attribution and profile metadata without requiring multi-collection deletes on standalone MongoDB.
4. **Targeted Refactoring Required Before Rollout (`VERIFIED`):** Five areas require coordinated remediation in future implementation rounds: (a) adding `status` and audit fields to `models/User.js`, (b) updating all last-admin guards to count **active** admins only, (c) filtering all active rosters (`getStudentsForSubject`, `GET /api/users/public`, `pushNotificationService`, `getCachedUserCounts`) by active status, (d) replacing `.limit(500)`/`.limit(100)` truncation in `GET /api/users/public` with pagination, and (e) adding explicit admin promotion/graduation/transfer/deactivation workflows decoupled from `AcademicYear` transitions.

---

## 2. Existing Architecture Assessment

### 2.1 User Identity & Persistence Layer (`VERIFIED`)
- **`models/User.js` (`L3-L173`):** Defines `strict: true`, `timestamps: true`, `id` (unique), `role` (`["student", "faculty", "admin"]`), `username` (unique, 4–30 chars), `usernameLower` (partial unique index for case-insensitive uniqueness), `email` (partial unique index for non-empty emails), `tokenVersion` (`Number`, default `0`), `passwordHash` (`scrypt`), student fields (`division`, `semester`, `courseYear`, `academicYear`, `admissionYear`, `course`, `languageChoice`, `mathChoice`), and faculty fields (`subject`, `subjects`, `subjectDivisions`, `department`, `facultyAllocations`).
- **Critical Gap:** No `status`, `isActive`, `statusChangedAt`, `statusReason`, or `exitAcademicYear` fields exist. Because `strict: true` is enabled, lifecycle state cannot be persisted until the schema is updated.

### 2.2 Authentication, RBAC & Session Revocation (`VERIFIED`)
- **`POST /api/auth/login` (`server.js:2642-2736`):** Validates `{ role, username, password }`, applies dual IP+username and username-only exponential backoff throttling, executes `verifyPassword()` (or `DUMMY_SCRYPT_STRING` timing equalization when absent), and issues a 12-hour HMAC-SHA256 token containing `{ id, role, username, tokenVersion, exp }`.
- **`authenticateRequest` (`server.js:973-1043`):** Verifies signature/expiry, queries `User.findOne({ id, role, $or: [{ usernameLower }, { username: regex }] }).lean()`, compares `dbUser.tokenVersion === result.tokenVersion`, sends `X-Refreshed-Token` sliding refresh when `< 6h` remain, and sets `req.user = sanitizeUser(dbUser)`.
- **`requireAuth(roles)` (`server.js:1045-1055`):** Enforces authentication and role membership.
- **`POST /api/auth/logout` (`server.js:2738-2749`):** Increments `tokenVersion` by `1` in MongoDB.

### 2.3 Provisioning, Mutation, Deletion & Directory APIs (`VERIFIED`)
- **`POST /api/users` (`server.js:1615-1727`):** Unauthenticated self-registration permitted strictly for `role === "student"`; `faculty` and `admin` creation requires `req.user.role === "admin"`. However, the public `#signupPage` (`public/index.html:1044-1046`) still renders a Faculty registration tab that fails with `403` on submission.
- **`PUT /api/users/:role/:username` (`server.js:1729-2299`):** Supports admin role changes (with last-admin guard and `tokenVersion` increment), password resets (`tokenVersion` increment), username renames (blocked with `409 IMMUTABLE_RECORD` if historical/unversioned academic records exist), and student academic setup edits. Note: students can currently self-edit `semester` and `courseYear` (`server.js:2254-2255`), whereas `admissionYear` and `academicYear` are admin-restricted (`L2261-2268`). Does **not** call `invalidateUserCountsCache()` on role changes.
- **`DELETE /api/users/:role/:username` (`server.js:2301-2621`):** Admin-only; blocks self-deletion and last-admin deletion; requires replica-set/sharded transactions (`503 TRANSACTIONS_REQUIRED` on standalone); deletes active-year student attendance/marks/assignments while preserving historical records, deletes `PushSubscription`, and permanently deletes the `User` document.
- **`GET /api/users/public` (`server.js:1418-1466`):** Returns `[]` unauthenticated, self-only for `student`, up to `500` students + self + up to `100` peer faculty for `faculty`, and up to `500` users across all roles for `admin` (no pagination, no `sort()`, no total count).
- **Counting Endpoints (`server.js:1360-1416`):** `getCachedUserCounts` queries `User.countDocuments({ role: "student" })`, `User.countDocuments({ role: "faculty" })`, and `User.countDocuments({})` with a 30s TTL cache. `public/index.html` (`L101, 112, 118, 131`) still embeds static initial placeholders `3` and `4` prior to JS fetch.

### 2.4 Live Runtime Posture (`NOT VERIFIED`)
- Actual document counts, `AcademicStore` byte sizes, replica-set vs. standalone topology, and index build execution in the production MongoDB Atlas environment are **`NOT VERIFIED`** in this strictly read-only design round.

---

## 3. Proposed Lifecycle Status Model

### 3.1 Single Shared `status` Field vs. Separate Role-Specific Fields (Architectural Decision)

**Recommendation: Use a single shared canonical `status` field on `User` with role-specific enum validation, paired with minimal audit metadata.**

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Option A: Single `status` field + role-scoped validation (Recommended)** | Eliminates contradictory combinations (e.g., `isActive: true` + `enrollmentStatus: "graduated"`); single `{ role: 1, status: 1 }` compound index powers login, counts, and rosters; clean `sanitizeUser` & `fileSyncService` DTOs. | Requires role-aware validation hook on `User` schema and transition service. | **SELECTED** |
| **Option B: Separate `isActive`, `studentStatus`, `staffStatus` fields** | Each role has its own narrow enum. | Introduces overlapping/conflicting states, bloated indexes, and branching across auth, counts, and UI rendering. | **REJECTED** |

### 3.2 Schema Fields Proposed for `models/User.js`

Minimal, non-overlapping additions (all backward-compatible via defaults):

```js
status: {
  type: String,
  required: true,
  enum: [
    "active",
    "graduated",
    "transferred",
    "withdrawn",
    "inactive",
    "resigned",
    "retired",
    "suspended"
  ],
  default: "active",
  index: true
},
statusChangedAt: {
  type: Date,
  default: null
},
statusChangedBy: {
  type: String,
  default: "",
  trim: true,
  maxlength: 50
},
statusReason: {
  type: String,
  default: "",
  trim: true,
  maxlength: 300
},
exitAcademicYear: {
  type: String,
  default: "",
  trim: true,
  maxlength: 50
},
statusHistory: {
  type: [
    new mongoose.Schema(
      {
        fromStatus: { type: String, required: true, trim: true },
        toStatus: { type: String, required: true, trim: true },
        changedAt: { type: Date, required: true, default: Date.now },
        changedBy: { type: String, required: true, trim: true, maxlength: 50 },
        reason: { type: String, default: "", trim: true, maxlength: 300 },
        academicYear: { type: String, default: "", trim: true, maxlength: 50 }
      },
      { _id: false }
    )
  ],
  default: []
}
```

### 3.3 Role-Specific Allowed Statuses & Schema Validation

Enforced in a `userSchema.pre("validate")` hook AND in the backend lifecycle service:
- **`student`:** `["active", "graduated", "transferred", "withdrawn", "suspended"]`
- **`faculty`:** `["active", "inactive", "resigned", "retired", "suspended"]`
- **`admin`:** `["active", "inactive", "suspended"]`

Any cross-role invalid status (e.g., setting `role: "faculty"` with `status: "graduated"`, or `role: "student"` with `status: "retired"`) MUST fail Mongoose validation and return `400 Bad Request` (`INVALID_ACCOUNT_STATUS_FOR_ROLE`).

### 3.4 Audit & Bounded History Rules
- Every status transition MUST record: `fromStatus`, `toStatus`, `changedAt` (UTC server timestamp), `changedBy` (`req.user.username`), `reason` (sanitized via `stripHtmlTags`, mandatory for non-active transitions and reactivations), and `academicYear` (explicit or active operational year where applicable).
- `statusHistory` MUST be capped (e.g., `$slice: -25` on push) to prevent unbounded BSON growth on `User`, complemented by structured server-side `[AUDIT]` logs.
- **Role-Change Rule:** When an administrator changes a user's `role` via `PUT /api/users/:role/:username`, the user MUST either already be in a status valid for the target role (typically `"active"`) or be explicitly transitioned to `"active"`/`"inactive"` valid for the target role; changing role of a `"graduated"`/`"transferred"`/`"withdrawn"`/`"resigned"`/`"retired"` user directly without explicit reactivation MUST be rejected (`409 LIFECYCLE_CONFLICT`) so departed accounts cannot be silently reactivated via role change.

---

## 4. Student Lifecycle Transition Matrix

Allowed `student` statuses: **`active`**, **`graduated`**, **`transferred`**, **`withdrawn`**, **`suspended`**.

| From Status | To Status | Trigger / Workflow | Authorization | Required Metadata | Side Effects & Token / Roster Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(New)* | `active` | Self-registration (`POST /api/users`) or Admin admission | Public (student only) or Admin | Valid student fields; `admissionYear` & `academicYear` recorded | Included in active rosters, counts, notifications; login permitted. |
| `active` | `graduated` | Cohort graduation (individual or authorized batch) | **Admin only** | `exitAcademicYear` (e.g. `2027–28`), `reason` | `tokenVersion++`; `PushSubscription` removed; excluded from active rosters/counts; retains read-only archive access (Section 7.2). |
| `active` | `transferred` | Outward institutional transfer (TC issued) | **Admin only** | `reason` (mandatory), `exitAcademicYear` | `tokenVersion++`; `PushSubscription` removed; login blocked (`403`); excluded from active rosters/counts; historical data preserved. |
| `active` | `withdrawn` | Dropout / admission cancellation | **Admin only** | `reason` (mandatory), `exitAcademicYear` | `tokenVersion++`; `PushSubscription` removed; login blocked (`403`); excluded from active rosters/counts; historical data preserved. |
| `active` | `suspended` | Disciplinary / fee / administrative hold | **Admin only** | `reason` (mandatory) | `tokenVersion++`; `PushSubscription` removed; login blocked (`403`); excluded from active rosters/counts. |
| `suspended` | `active` | Suspension lifted | **Admin only** | `reason` (mandatory) | Restores login and active roster inclusion (if `semester`/`academicYear` valid). |
| `withdrawn` | `active` | Re-admission / cancellation reversal | **Admin only** | `reason` (mandatory), confirmed `semester`/`courseYear`/`academicYear` | Restores login and active roster inclusion; `exitAcademicYear` cleared or archived in `statusHistory`. |
| `transferred` | `active` | Exceptional re-admission / erroneous transfer correction | **Admin only** (explicit confirmation flag) | `reason` (mandatory) + `confirmReactivation: true` | Requires explicit confirmation; restores login and active placement. |
| `graduated` | `active` | Erroneous batch graduation rollback only | **Admin only** (explicit confirmation flag) | `reason` (mandatory) + `confirmReactivation: true` | Requires explicit confirmation; restores active placement (`exitAcademicYear` cleared). |
| `graduated` / `transferred` / `withdrawn` | `transferred` / `withdrawn` / `graduated` | Direct lateral terminal transitions | **DISALLOWED** | N/A | Reject `409 INVALID_STATUS_TRANSITION` (must explicitly correct to `active` with audit reason if entered in error). |

**Self-transition (`X -> X`):** Idempotent no-op returning `200` (or `400` if explicit transition endpoint requires change) without inflating `statusHistory` or `tokenVersion`.

---

## 5. Faculty Lifecycle Transition Matrix

Allowed `faculty` statuses: **`active`**, **`inactive`**, **`resigned`**, **`retired`**, **`suspended`**.

| From Status | To Status | Trigger / Workflow | Authorization | Required Metadata | Side Effects & Token / Scope Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(New)* | `active` | Admin staff onboarding (`POST /api/users`) | **Admin only** | Department, initial subjects / `facultyAllocations` | Included in active faculty counts and assignment views; login permitted. |
| `active` | `inactive` | Sabbatical, medical leave, temporary deputation | **Admin only** | `reason` (mandatory) | `tokenVersion++`; `PushSubscription` removed; login blocked; excluded from active faculty counts. Past-year `facultyAllocations` preserved; active-year allocations optionally marked `inactive` or paused. |
| `active` | `resigned` | Voluntary departure | **Admin only** | `reason` (mandatory), `exitAcademicYear` | `tokenVersion++`; `PushSubscription` removed; login blocked; active-year `facultyAllocations` marked `revoked`/`inactive` (historical year allocations kept intact for audit). |
| `active` | `retired` | Superannuation / retirement | **Admin only** | `reason` (mandatory), `exitAcademicYear` | `tokenVersion++`; `PushSubscription` removed; login blocked; active-year `facultyAllocations` marked `inactive`; historical records & attribution preserved. |
| `active` | `suspended` | Administrative suspension | **Admin only** | `reason` (mandatory) | `tokenVersion++`; `PushSubscription` removed; login blocked; active-year allocations suspended (`status: "inactive"`). |
| `inactive` / `suspended` | `active` | Return from leave / suspension lifted | **Admin only** | `reason` (mandatory) | Login restored; admin must verify/assign active-year `facultyAllocations` before faculty can take attendance or enter marks. |
| `resigned` / `retired` | `active` | Re-appointment / emeritus contract | **Admin only** (explicit confirmation flag) | `reason` (mandatory) + `confirmReactivation: true` | Requires explicit confirmation; login restored; allocations must be explicitly configured for the current academic year. |
| `resigned` / `retired` | `inactive` / `suspended` | Lateral terminal transitions | **DISALLOWED** | N/A | Reject `409 INVALID_STATUS_TRANSITION`. |

---

## 6. Administrator Lifecycle Transition Matrix

Allowed `admin` statuses: **`active`**, **`inactive`**, **`suspended`**.

| From Status | To Status | Trigger / Workflow | Authorization | Guardrails & Side Effects |
| :--- | :--- | :--- | :--- | :--- |
| *(New)* | `active` | Admin provisioning (`POST /api/users`) or promotion via `PUT` | **Admin only** | Logged with `[AUDIT]`; counted in active admins. |
| `active` | `inactive` | Administrative handover / role step-down | **Admin only** (Non-Self) | **MUST FAIL** if `target === req.user` (`400 SELF_DEACTIVATION_FORBIDDEN`) OR if active admin count `<= 1` (`400 LAST_ACTIVE_ADMIN_REQUIRED`). Increments `tokenVersion++`; deletes `PushSubscription`. |
| `active` | `suspended` | Security / administrative lock | **Admin only** (Non-Self) | **MUST FAIL** if `target === req.user` OR active admin count `<= 1`. Increments `tokenVersion++`; deletes `PushSubscription`; blocks login. |
| `inactive` / `suspended` | `active` | Admin reactivation by another active admin | **Admin only** | Requires `reason`; logged with `[AUDIT]`; restores admin access (subject to current password validity). |

**Critical Last-Admin Safety Invariant:**
Every guard protecting administrator availability—in `DELETE /api/users/:role/:username`, role demotion in `PUT /api/users/:role/:username`, and status deactivation/suspension—MUST count **only active administrators**:
```js
const activeAdminCount = await User.countDocuments({
  role: "admin",
  $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }, { status: "" }]
});
```
And inside replica-set transactions, pass `.session(session)` to prevent two concurrent admin deactivations from racing and leaving `0` active admins.

---

## 7. Authentication & Token-Revocation Design

### 7.1 `POST /api/auth/login` (`server.js:2642-2736`)
1. Preserve existing input validation, Mongo operator rejection, and dual IP/username brute-force throttling.
2. Perform `User.findOne(...)` and password verification (`verifyPassword` or `DUMMY_SCRYPT_STRING`) **before** evaluating `user.status` so attackers with invalid passwords never learn whether a username is suspended, transferred, or nonexistent (zero enumeration leak).
3. Once credentials are verified:
   - Determine `const effectiveStatus = user.status || "active"`.
   - If `effectiveStatus === "active"`: issue token and reset failure counters as today.
   - If `effectiveStatus` is `suspended | inactive | transferred | withdrawn | resigned | retired`: return `403 Forbidden` with `{ success: false, code: "ACCOUNT_DISABLED", status: effectiveStatus, message: "Your account is currently <status> and cannot sign in. Contact the college administration." }`. Do **not** issue a token.
   - If `effectiveStatus === "graduated"`: evaluate the **Graduated Archive Access Policy** (Section 7.2).

### 7.2 Graduated Student Archive-Access Policy
To satisfy the requirement *"Do not automatically disable graduated students' historical academic record access without defining an authorized archive-access policy"*:

- **Recommended Policy (`ARCHIVE_READ_ONLY`, controlled via config `GRADUATED_ARCHIVE_ACCESS=read_only`, default `read_only`):**
  1. Graduated students with valid credentials **may sign in** (`POST /api/auth/login` returns `200` with token and `user.status: "graduated"`).
  2. Their session is **strictly read-only and historical-scoped**:
     - **Allowed:** `GET /api/academic/data?academicYear=<historical>`, `GET /api/attendance?academicYear=<historical>`, `GET /api/academic/attachments/:filename?academicYear=<historical>`, `GET /api/academic-years`, `GET /api/users/student/:username` (self only), `GET /api/syllabus` (metadata/download), `POST /api/auth/logout`.
     - **Blocked (`403 ARCHIVE_READ_ONLY`):** All account mutations (`PUT /api/users/student/:username` including password/profile/semester changes—except optionally password self-service if policy allows, though strict read-only should block profile/academic changes and allow only password change or require admin reset), `POST /api/academic/assignment-status`, `POST /api/push/subscribe`.
     - **Frontend Banner:** Student dashboard/profile displays a clear `"Graduated — Alumni Archive (Read-Only)"` badge, hides `"Edit Academic Setup"` and active-semester submission actions, and defaults academic-year selectors to the student's historical years.
- **Configurable Strict Alternative (`GRADUATED_ARCHIVE_ACCESS=disabled`):** If Bharatesh College administration later decides alumni should lose portal login access entirely after graduation (e.g., official transcripts handled externally), flipping this environment policy blocks `graduated` logins with `403 ACCOUNT_GRADUATED` without changing database schemas.

### 7.3 `authenticateRequest` & `requireAuth` (`server.js:973-1055`)
1. Existing signature, expiry, `User.findOne(...)`, and `tokenVersion` checks remain intact.
2. Immediately after `tokenVersion` validation passes:
   - Compute `const effectiveStatus = dbUser.status || "active"`.
   - If `effectiveStatus` is in `["inactive", "suspended", "transferred", "withdrawn", "resigned", "retired"]`:
     - Return `401 Unauthorized` (`{ success: false, code: "ACCOUNT_INACTIVE", message: "Your account is no longer active. Please contact an administrator." }`).
     - Do **not** emit `X-Refreshed-Token`.
   - If `effectiveStatus === "graduated"`:
     - If `GRADUATED_ARCHIVE_ACCESS === "disabled"`, return `401 Unauthorized`.
     - Otherwise attach `req.user` (`status: "graduated"`).
3. Add a dedicated middleware helper `requireActiveAccount()` (or enforce inside `requireAuth(roles, { allowGraduatedReadOnly: false })`) so any write endpoint (`POST`, `PUT`, `PATCH`, `DELETE` except `/api/auth/logout`) rejects `graduated` accounts with `403 ARCHIVE_READ_ONLY`, and `graduated` students attempting `GET /api/academic/data` without `?academicYear=` do not see active-year operational notices unless historically entitled.

### 7.4 Token Revocation Guarantees
- Every transition from `active` to any non-active status (`graduated`, `transferred`, `withdrawn`, `inactive`, `resigned`, `retired`, `suspended`) MUST atomically execute `$inc: { tokenVersion: 1 }`.
- Consequently, all previously issued tokens (including sliding-refreshed tokens) fail **both** `tokenVersion !== dbUser.tokenVersion` AND the live `status` check on the very next request—with zero grace window.

---

## 8. Historical Academic Record Preservation Strategy

### 8.1 Reference Audit Across All Collections (`VERIFIED`)

| Collection / Store | User Reference Fields | Impact When Account Status Changes | Preservation Guarantee |
| :--- | :--- | :--- | :--- |
| **`User`** | `id`, `username`, `usernameLower` | Document retained with updated `status` | Identity, `name`, `admissionYear`, `department` preserved for audit & historical display. |
| **`Attendance`** | `studentUsername`, `records.<username>`, `facultyUsername` | Untouched | Historical attendance sessions and percentages remain 100% intact. |
| **`Mark`** | `studentUsername`, `facultyUsername` | Untouched | Year-scoped CIE marks (`<academicYear>_<username>_<subId>`) remain immutable and queryable. |
| **`Assignment`** | `student`, `facultyUsername`, `submissions[].studentUsername` | Untouched | Historical submissions and grades preserved. |
| **`Note`** | `uploadedBy`, `uploadedByName` | Untouched | Uploaded study notes retain faculty authorship attribution. |
| **`Notice`** | `postedBy`, `authorUsername`, `authorName` | Untouched | Historical circulars retain institutional authorship. |
| **`Timetable`** | `faculty` (legacy text) | Untouched | Past timetables remain intact. |
| **`Syllabus`** | `uploadedBy` | Untouched | Syllabus upload audit trail preserved. |
| **`AcademicStore`** | `students[username]`, `dailyAttendance`, `assignments`, `notes`, `notices` | Untouched | Historical student marks/attendance snapshots inside `AcademicStore` remain intact. |
| **`PushSubscription`** | `userId`, `username`, `role` | **Deleted** on non-active transition | Prevents departed/suspended users from receiving active-year Web Push notifications. |

### 8.2 Preserving `User` Documents vs. Permanent Deletion (`DELETE`)
- **Primary Strategy:** Replace routine administrative `"Remove"` of students and faculty with **Lifecycle Deactivation / Archival** (`transferred`, `withdrawn`, `graduated`, `resigned`, `retired`, `inactive`).
  - Preserves referential clarity for historical transcripts, attendance audits, and faculty authorship.
  - Works reliably on **standalone MongoDB** as well as replica sets (no multi-collection `AcademicStore` + `Attendance` + `Mark` + `Assignment` rewrite required).
  - Completely reversible by an authorized administrator if an error occurs.
- **Scoped Role of `DELETE /api/users/:role/:username`:**
  - Retain `DELETE` strictly for **clean shell / erroneous test accounts** that have **zero** historical or active academic records across `Attendance`, `Mark`, `Assignment`, `Note`, `Notice`, `Syllabus`, and `AcademicStore`.
  - If any academic record references the user (active or historical), `DELETE` should fail with `409 HISTORICAL_RECORDS_EXIST` and instruct the administrator to deactivate/transfer/withdraw the account instead. *(Note: existing test expectations in `test-phase1b-deletion.js` and `test-user-api-security.js` must be reconciled during implementation—see Section 10.4.)*

---

## 9. Active Roster Isolation Strategy

To guarantee that `graduated`, `transferred`, `withdrawn`, `inactive`, `resigned`, `retired`, and `suspended` users never leak into active operations while preserving historical visibility:

| Surface | Current Behavior (`VERIFIED`) | Target Isolation Rule |
| :--- | :--- | :--- |
| **`getStudentsForSubject(subId, div)`** (`public/script.js:163-175`) | Filters `USERS.student` only by `semester`, `division`, `languageChoice`, `mathChoice`. | Must require `(s.status || "active") === "active"` AND (when `window.activeInstitutionalAcademicYear` is set and `s.academicYear` is present) `s.academicYear === window.activeInstitutionalAcademicYear` (with explicit legacy-blank handling documented in Section 10). |
| **Attendance Marking & Marks Batch UI** (`public/script.js:6179, 6485, 9402`) | Uses `getStudentsForSubject()`. | Automatically excludes non-active students from daily attendance marking and new CIE mark entry. |
| **Assignment Distribution** (`public/script.js:6638-6654`) | Uses `getStudentsForSubject()`, with fallback `targetStudents = USERS.student`. | Both primary and fallback filters MUST filter `(s.status || "active") === "active"`. |
| **Faculty Dashboard Counts** (`public/script.js:10682-10699`) | Aggregates `getStudentsForSubject()`. | Counts active enrolled students only. |
| **Web Push Notifications** (`services/pushNotificationService.js:351, 420`) | Queries `User.find({ role: "student" })`. | Query `{ role: "student", ...activeStatusFilter }` AND delete `PushSubscription` docs when leaving `active`. |
| **`GET /api/users/public`** (`server.js:1418-1466`) | Returns all students/faculty up to `.limit(500)`/`.limit(100)` regardless of status. | **Faculty:** return **only `active` students** and **only `active` faculty peers**. **Admin:** accept `?status=` filter (e.g., `active`, `archived`, `all`) and return paginated results with explicit `status` field. **Student:** return self (even if `graduated` in read-only mode). |
| **Public & Dashboard Stats** (`server.js:1369-1416`, `public/script.js:11029-11030`) | Counts all `User` docs by role (`User.countDocuments({ role })`). | Public `/api/stats/counts` and `/api/students/count` count **active** users (`{ role: "student", ...activeStatusFilter }`, `{ role: "faculty", ...activeStatusFilter }`). Admin directory shows active count + optional status tab counts (`Graduated`, `Transferred/Withdrawn`, `Inactive/Departed`). |
| **Division Cascade** (`server.js:8431-8443`) | Updates all `student` users matching `academicYear: cleanYear`. | Restrict `User.updateMany` to active students (`...activeStatusFilter`) in `cleanYear` so graduated/transferred students keep their historical division snapshot. |
| **Historical Viewing (Marks / Attendance / Attachments)** | `GET /api/attendance?academicYear=...`, `GET /api/academic/data?academicYear=...`. | Continues returning historical records for past academic years **regardless** of whether the student is now `graduated`/`transferred` or the faculty member is now `retired`/`resigned`. |

---

## 10. Backward Compatibility Assessment

### 10.1 Existing Accounts Without a `status` Field
- **Compatibility Rule:** Define a centralized helper `getEffectiveAccountStatus(user)` returning `String(user?.status || "active").trim().toLowerCase() || "active"`, and a MongoDB query helper `ACTIVE_STATUS_FILTER = { $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }, { status: "" }] }`.
- Until every legacy document in MongoDB is backfilled with `status: "active"`, all auth checks, active counts, push queries, and active roster queries MUST use `ACTIVE_STATUS_FILTER` / `getEffectiveAccountStatus()`.

### 10.2 Legacy JSON Snapshots & `fileSyncService.js`
- `services/fileSyncService.js` (`sanitizeUserForExport`, `L61-L120`) uses a strict allowlist. Adding `status` (defaulting to `"active"`) and `exitAcademicYear` (non-PII institutional fields) to the allowlist keeps `data/users.json` and `data/sanitized/users.json` accurate while preserving zero-PII guarantees.
- `initDatabase()` startup migration (`server.js:1118-1135`) from `data/database.json` relies on Mongoose schema defaults—existing JSON dumps lacking `status` will seamlessly receive `status: "active"` upon `User.updateOne(..., { $set: u })` only if `setDefaultsOnInsert: true` is used or `status` is defaulted in migration; otherwise `ACTIVE_STATUS_FILTER` covers missing fields safely.

### 10.3 Existing Authentication Tokens
- Existing tokens (`{ id, role, username, tokenVersion, exp }`) do not embed `status`.
- Because `authenticateRequest` (`server.js:1003-1040`) loads `dbUser` from MongoDB on every request, legacy tokens continue working seamlessly for `active` users and are immediately rejected if the user is deactivated. No breaking token schema change is required.

### 10.4 Existing Admin/Faculty Interfaces, Scripts & Automated Tests
- **`public/script.js`:**
  - `sanitizeClientUser()` (`L219-L256`) should default `safe.status = safe.status || "active"`.
  - `pages.students()` and `pages.faculty()` currently hardcode `<span class="status good">Active</span>` (`L10570, L10608`); they should render dynamic status badges (`Active`, `Graduated`, `Transferred`, `Withdrawn`, `Suspended`, `Inactive`, `Resigned`, `Retired`).
- **Existing CLI Scripts:**
  - `scripts/list-admins.js` (`L31-L34`) and `scripts/prune-admins.js` (`L95-L98`) select specific fields without `status`; they should include `status` in `.select(...)` and `prune-admins.js` MUST verify at least one **active** admin remains in `--keep`.
- **Existing Test Suites (`scripts/test-*.js`):**
  - Tests creating `User` docs without `status` (`test-user-api-security.js`, `test-mongodb-integrity.js`, `test-academic-security.js`, `test-courses-syllabus.js`, `test-division-sync.js`, `test-phase-a3-security-proofs.js`) remain 100% compatible via Mongoose `default: "active"`.
  - `test-attendance-fallback-integration.js` (`L1071-L1090`) mocks `User.findOne` returning `{ role: "guest" }` without `status` — `getEffectiveAccountStatus()` prevents breaking this mock.
  - `test-phase-a3-security-proofs.js` Proof C checks last-admin deletion/demotion (`400`/`403`) — counting active admins preserves this contract.
  - `test-user-api-security.js` Test 24 tests `DELETE /api/users/student/:username` on a student with **no** academic records — preserving `DELETE` for zero-record shell accounts keeps Test 24 passing while protecting accounts with academic records!
  - `test-faculty-academic-year-authorization.js` (`L606-L619`) asserts `sanitizeUser` redacts `facultyAllocations` when `redactSensitive: true` — any new `statusHistory` / `statusReason` fields MUST likewise be redacted when `redactSensitive: true` (e.g., faculty viewing student or peer faculty) to avoid PII/disciplinary leakage!

### 10.5 Existing MongoDB Indexes
- Existing indexes in `models/User.js` (`id`, `role`, `username`, `{ role: 1, usernameLower: 1 }`, `{ role: 1, username: 1 }`, partial unique `usernameLower`, partial unique `email`) remain completely valid and unconflicted.
- **Proposed New Indexes (Additive Only):**
  - `userSchema.index({ role: 1, status: 1 })` — accelerates active counts, push queries, and role+status directory filters.
  - `userSchema.index({ role: 1, status: 1, academicYear: 1, courseYear: 1, semester: 1, division: 1 })` — accelerates paginated student rosters and division cascades.

---

## 11. Database Migration Strategy

*(Design only — NO migrations executed in Round 1.)*

1. **Zero-Downtime Two-Phase Rollout:**
   - **Step 1 (Deploy Backward-Compatible Code + Schema):** Deploy `models/User.js` with `status` (`default: "active"`) and `ACTIVE_STATUS_FILTER` in all queries. Existing documents without `status` continue functioning identically.
   - **Step 2 (Dry-Run Audit Script):** Run a read-only diagnostic script (`migrate-user-lifecycle-status.js` in default `--dry-run` mode) reporting total users missing `status`, role breakdown, and any anomalous records.
   - **Step 3 (Idempotent Backfill Execution):** With `--apply --confirm`, backfill ONLY documents matching `{ $or: [{ status: { $exists: false } }, { status: null }, { status: "" }] }` using bulk `updateMany` setting `{ $set: { status: "active" } }` (leaving `statusChangedAt: null` and `statusHistory: []` to distinguish baseline backfill from deliberate transitions).
   - **Step 4 (Index Synchronization):** Run `User.syncIndexes()` to build `{ role: 1, status: 1 }` and roster indexes after verifying no index conflicts in Atlas/local MongoDB.
   - **Step 5 (Optional `academicYear` Remediation):** Separately audit and confirm `academicYear` / `admissionYear` values for existing students whose `academicYear` is currently `""` (never auto-guessed from `admissionYear` or `semester`).
2. **Rollback Plan:** Because backfill only adds `status: "active"` and additive non-unique indexes, rollback is non-destructive (revert application code; no data loss occurs).

---

## 12. API & Frontend Impact Analysis

### 12.1 Backend API Changes (`server.js`)

| Endpoint / Module | Planned Change |
| :--- | :--- |
| **`POST /api/auth/login`** | Enforce status gate after password verification (`403 ACCOUNT_DISABLED` for non-active; read-only archive token or `403` for `graduated` per policy). |
| **`authenticateRequest` & `requireAuth`** | Reject non-active non-graduated accounts (`401 ACCOUNT_INACTIVE`); enforce read-only write guard for `graduated` accounts. |
| **`GET /api/stats/counts`, `/api/students/count`** | Count active users only (`ACTIVE_STATUS_FILTER`); invalidate cache on `PUT /api/users/:role/:username` role or status changes. |
| **`GET /api/users/public` & new `GET /api/users`** | Add pagination (`page`, `limit`, `sort`, `total`, `hasMore`), server-side search, `role`, `status`, `academicYear`, `semester`, `division` filters; restrict faculty view to active students/faculty; redact `statusReason` / `statusHistory` / `email` when `redactSensitive: true`. |
| **`POST /api/users`** | Accept optional `admissionYear` and `academicYear` cleanly; force initial `status: "active"` (ignore client-injected non-active status on self-signup). |
| **`PUT /api/users/:role/:username`** | Remove direct unguarded status override from generic profile self-edits (admin-only status changes via dedicated lifecycle endpoint or guarded admin handler); restrict student self-edit of `semester`/`courseYear` if policy dictates; call `invalidateUserCountsCache()` on role/status change. |
| **New `PATCH /api/users/:role/:username/status`** | Dedicated, rate-limited, admin-only endpoint for single-account transitions (`toStatus`, `reason`, `exitAcademicYear`, `confirmReactivation`). Enforces transition matrix, last-active-admin & self-lockout guards, `tokenVersion++`, `PushSubscription` cleanup, and audit logging. |
| **New `POST /api/users/students/cohort-transition`** | Dedicated, rate-limited, admin-only batch workflow for **explicit** student promotion (e.g. `1st Year` -> `2nd Year`, `academicYear` update) or cohort graduation (`status: "graduated"`), supporting `dryRun: true` preview and transactional/chunked execution. Strictly decoupled from `activateAcademicYear`. |
| **`DELETE /api/users/:role/:username`** | Restrict to zero-record shell accounts (`409 HISTORICAL_RECORDS_EXIST` otherwise), steering admins to status transitions. |

### 12.2 Frontend UI Changes (`public/index.html`, `public/script.js`)

| UI Surface | Planned Change |
| :--- | :--- |
| **Homepage Stats (`public/index.html:101-133`)** | Replace static `3` and `4` placeholders with `…` and `is-loading` class (matching `public/students.html`). |
| **Public Signup Page (`#signupPage`)** | Remove or clearly hide unauthenticated Faculty signup tab (`#tabSignupFaculty`) to match backend `403`; collect/bind `admissionYear` & active `academicYear` for students; align HTML `minlength="10"`. |
| **Admin Dashboard (`adminDashboard()`)** | Fetch totals from `/api/stats/counts` (active totals) instead of `USERS.<role>.length` so counts remain accurate above 500 users. |
| **Admin Student Management (`pages.students()`)** | Add status filter tabs (`Active`, `Graduated`, `Transferred / Withdrawn`, `Suspended`), pagination controls, dynamic status badges, and action buttons (`Promote / Graduate Cohort`, `Change Status`, plus `Remove` only when eligible). |
| **Admin Faculty Management (`pages.faculty()`)** | Add status filter tabs (`Active`, `Inactive / Suspended`, `Resigned / Retired`), pagination, `Change Status` modal, and full `facultyAllocations` year-scoped management UI; fix `facultyEditProfileForm` optimistic subject overwrite. |
| **Admin Accounts Management (New/Profile Extension)** | Provide admin-only UI to list/provision/deactivate/reactivate `admin` accounts safely (enforcing non-self & active-admin count visibility). |
| **Student Archive Mode UI** | Display read-only archive banner for `graduated` students and hide mutation controls (`Edit Academic Setup`, assignment status toggles). |

---

## 13. Required Automated Tests

Before any production rollout of the lifecycle implementation, the following automated test suites must be added and integrated into `package.json`:

1. **Schema & Role-Status Matrix Unit Tests:**
   - Rejects invalid `status` values and cross-role mismatches (e.g., `faculty` + `graduated`, `student` + `retired`).
   - Verifies legal vs. illegal transitions (`transferred -> graduated` rejected `409`; `graduated -> active` rejected without `confirmReactivation: true`).
2. **Authentication, Revocation & Archive Policy Tests:**
   - Verifies `inactive`, `suspended`, `transferred`, `withdrawn`, `resigned`, `retired` accounts receive `403` on login (after password verification only — preserving timing equalization and zero status enumeration on bad passwords).
   - Verifies pre-existing active tokens immediately fail with `401` upon deactivation (`tokenVersion++` + live `status` check).
   - Verifies `graduated` accounts receive read-only historical access under `read_only` policy and `403 ARCHIVE_READ_ONLY` on all write endpoints (and `403` login when policy is `disabled`).
3. **Last-Active-Admin & Self-Lockout Proofs:**
   - Setup `1 active admin + 2 inactive admins`: verify deactivating, suspending, demoting, or deleting the sole active admin is blocked (`400`).
   - Verify active admin cannot deactivate/suspend themselves.
4. **Active Roster Isolation & Counting Tests:**
   - Seed `active`, `graduated`, `transferred`, `withdrawn`, `suspended` students in same semester/division: verify `GET /api/users/public` (faculty), `getStudentsForSubject`, `/api/stats/counts`, `pushNotificationService`, and `divisions/cascade` include ONLY `active` students while `GET /api/attendance?academicYear=<past>` and `GET /api/academic/data?academicYear=<past>` still expose historical data.
   - Verify `PUT /api/users/:role/:username` role change immediately invalidates `userCountsCache`.
5. **Pagination & Scale (>500 Users) Tests:**
   - Seed `>600` students across multiple statuses/years and verify paginated API returns all pages accurately without 500-record silent truncation.
6. **Cohort Promotion & Graduation Transactional Tests:**
   - Verify `activateAcademicYear` leaves student semesters untouched, while explicit `POST /api/users/students/cohort-transition` (`dryRun` + commit) promotes selected students or graduates 6th-semester cohorts atomically.
7. **Legacy Backward-Compatibility Tests:**
   - Insert raw MongoDB `users` documents **omitting** `status` completely and verify login, token validation, counts, roster inclusion, and migration backfill all succeed cleanly.

---

## 14. Security & Recovery Considerations

1. **Account Status Enumeration Prevention:** `POST /api/auth/login` MUST verify the password (or dummy scrypt hash) **before** checking `status`, returning generic `"Invalid username or password."` (`401`) on wrong passwords regardless of status.
2. **Audit Metadata Privacy:** `statusReason` (e.g., disciplinary suspension notes) and `statusHistory` MUST be stripped by `sanitizeUser(..., { redactSensitive: true })` and excluded from `services/fileSyncService.js` public/demo exports (`data/sanitized/*.json`).
3. **Authorization Fencing:** Only `admin` may invoke status transitions (`PATCH /api/users/:role/:username/status`) or cohort transitions. Self-updates (`PUT` by student/faculty) MUST silently reject or ignore `status`, `statusHistory`, `exitAcademicYear`, `admissionYear`, and `academicYear`.
4. **Emergency Break-Glass Recovery:** If all active admin credentials are lost or locked out operationally, documented CLI recovery (`scripts/list-admins.js` + a dedicated admin recovery/reactivation procedure gated by direct DB access and explicit confirmation flags) ensures recovery without bypassing RBAC at the HTTP layer.
5. **Rate Limiting & Concurrency:** Status transition and batch cohort-transition endpoints MUST use `rateLimitExpensive` and `academicYearService.runWithYearMutationGuard` (when modifying academic-year-scoped records/allocations) to avoid races with year lifecycle transitions.

---

## 15. Ordered Future Implementation Plan

| Step | Work Package | Scope | Dependencies |
| :--- | :--- | :--- | :--- |
| **Step 1** | **Schema & Legacy Compatibility Foundation** | Update `models/User.js` (`status`, audit fields, role-status validation, additive indexes), `getEffectiveAccountStatus()`, `ACTIVE_STATUS_FILTER`, `sanitizeUser` redaction, `fileSyncService` allowlist. | Policy sign-off on statuses & `graduated` archive access. |
| **Step 2** | **Auth, Revocation & Last-Active-Admin Guards** | Update `POST /api/auth/login`, `authenticateRequest`, `requireAuth` (`ARCHIVE_READ_ONLY`), `PUT` & `DELETE` last-active-admin guards, and `invalidateUserCountsCache()` on role/status edits. | Step 1. |
| **Step 3** | **Lifecycle Transition API & Audit Logging** | Implement `PATCH /api/users/:role/:username/status` (with transition matrix, `tokenVersion++`, `PushSubscription` cleanup, `facultyAllocations` pause/revoke) and guard `DELETE` to zero-record shells. | Steps 1–2. |
| **Step 4** | **Active Roster Isolation & Paginated Directory API** | Update `GET /api/users/public` (pagination + active scoping for faculty), `GET /api/stats/counts`, `pushNotificationService`, and `divisions/cascade` active-student filter. | Step 1. |
| **Step 5** | **Cohort Promotion & Graduation Workflow** | Implement `POST /api/users/students/cohort-transition` (`dryRun` + explicit admin batch promotion / 6th-sem graduation), keeping `AcademicYear` transitions strictly decoupled. | Steps 1, 3. |
| **Step 6** | **Frontend UI Remediation** | Fix `public/index.html` static `3`/`4` placeholders, gate public Faculty signup tab, add `admissionYear`/`academicYear` admission capture, add status badges/filters/pagination, add `facultyAllocations` & admin-management UIs, and add student read-only archive banner. | Steps 3–5. |
| **Step 7** | **Idempotent DB Migration & Automated Test Verification** | Run `migrate-user-lifecycle-status.js` (`--dry-run` then `--apply` in staging/local), run full `npm test`, `test:integration`, and new Round 2–3 lifecycle suites. | Steps 1–6. |

---

## 16. Risks & Unresolved Decisions

### Unresolved Institutional / Product Decisions Requiring Sign-Off
1. **Graduated Student Login Policy:** Confirm whether `graduated` students should retain **read-only historical archive login** (`GRADUATED_ARCHIVE_ACCESS=read_only`, recommended) or have portal logins disabled upon graduation (`disabled`).
2. **Student Self-Editing of Semester / Course Year:** Confirm whether students should lose self-service permission to change `semester` and `courseYear` in `PUT /api/users/:role/:username` (`#editProfileModal`), restricting academic progression strictly to administrators.
3. **Automatic `academicYear` & `admissionYear` Stamping at Signup:** Confirm whether public/admin student registration should automatically bind `academicYear` to the current active `AcademicYear` (and whether `admissionYear` should default to the active year on initial admission or be an explicit required dropdown).
4. **Compatibility of `DELETE /api/users/:role/:username`:** Confirm whether existing `DELETE` behavior (deleting active-year records while preserving historical ones, `test-phase1b-deletion.js`) should remain for active-year mistakes or be narrowed to zero-record accounts once soft-deactivation is live.
5. **`AcademicStore` Decommissioning Timeline:** Confirm whether pagination of `GET /api/users/public` will be paired with moving student/attendance/marks reads off the monolithic `16 MB`-capped `AcademicStore` document in the same phase or a subsequent scaling phase.

### Key Technical Risks
- **Standalone MongoDB Deployment Risk (`VERIFIED`):** Currently `DELETE /api/users/:role/:username` and `POST /api/academic/sync` fail closed (`503`) without a replica set. Designing status transitions (`PATCH .../status`) as atomic single-`User` updates + idempotent `PushSubscription` cleanup avoids blocking account deactivation on standalone dev instances, though batch cohort promotions still benefit from replica-set transactions.
- **Unmigrated Students with Blank `academicYear` (`VERIFIED`):** Because UI-registered students currently have `academicYear: ""`, filtering `getStudentsForSubject()` solely by `s.academicYear === activeYear` would immediately hide all existing UI-registered students unless missing `academicYear` records are either explicitly audited/backfilled first or handled via explicit transition rules.
- **Live Atlas State (`NOT VERIFIED`):** Current live user statuses, `AcademicStore` size, and Atlas tier constraints (e.g., M0 index/transaction behavior) remain `NOT VERIFIED` until an authorized read-only Atlas inspection is permitted.
