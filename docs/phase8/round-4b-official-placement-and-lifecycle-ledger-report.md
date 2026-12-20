# CampusSphere — Phase 8
## Round 4B: Official Student Placement, Lifecycle Ledger & Legacy Data Backfill Report

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Canonical Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** 8 — Account Lifecycle and Student Cohort Progression
**Round:** 4B — Official Placement, Reconciliation Foundation, Append-Only Ledger & Legacy Backfill
**Execution Mode:** Controlled Implementation with Strict Scope Boundaries
**Date:** 29 November 2026

---

## 1. Executive Verdict

**Verdict: PASS — ROUND 4B DATA FOUNDATION, LEDGER, HEAD ADMIN GUARD, ROSTER ISOLATION & LEGACY BACKFILL IMPLEMENTED AND VERIFIED (`372 / 372` ASSERTIONS PASSED, `0` FAILED).**

Round 4B establishes the complete server-controlled data and security foundation separating authoritative **Official Student Placement** (`User.officialPlacement`, `User.placementState`) from student-editable placement fields (`courseYear`, `semester`, `division`), records immutable lifecycle audit milestones in an append-only **`StudentLifecycleLedger`** collection, gates official placement approval exclusively behind a fail-closed server-configured **Head Admin** guard (`HEAD_ADMIN_USERNAMES`), routes active faculty attendance/CIE/assignment rosters strictly through verified `officialPlacement` (failing closed on unverified legacy records), and provides a default read-only `--dry-run` legacy backfill tool ([scripts/migrate-official-placement.js](file:///c:/Users/Asus/Documents/CampusSphere/scripts/migrate-official-placement.js)).

All Round 4B scope exclusions were strictly respected: zero semester advancement request APIs, bulk promotion UI, graduation execution, division transfer workflows, withdrawal workflows, pagination, or `AcademicStore` changes were added, and production MongoDB Atlas remained completely untouched.

---

## 2. Pre-Implementation Inspection Findings

Before editing any file, the active repository was inspected at `main` (`9b80b1139a21eb027aefe63eae95dec7581a78a7`):

1. **Existing Placement Usage (`models/User.js`, `server.js`, `public/script.js`):**
   - `User` previously exposed only mutable `courseYear`, `semester`, and `division` alongside immutable-to-student `admissionYear` and `academicYear`.
   - Active student `self_edit` (`PUT /api/users/student/:username`, `server.js:2431-2495`) directly modified `courseYear`/`semester`/`division`, and faculty rosters (`getStudentsForSubject`, `public/script.js:163-176`; `initAssignmentsPage`, `public/script.js:6737`) read those self-editable fields directly.
2. **Head Admin Role / Permission Mechanism:**
   - Inspection across `server.js`, `models/User.js`, `.env.example`, and `public/script.js` confirmed **no prior Head Admin mechanism existed** — all administrators shared flat `role: "admin"`.
3. **Existing Lifecycle & Concurrency Protections:**
   - `User` status enum (`active`, `graduated`, `transferred`, `withdrawn`, `suspended`, `inactive`, `resigned`, `retired`), CAS `PATCH /api/users/:role/:username/status`, replica-set transaction support checks (`academicYearService.isTransactionSupported()`), and bounded `statusHistory` (`$slice: -25`) were already active.
4. **Database Indexes & Initialization:**
   - `server.js` (`initDatabase()`, `L1155-1249`) ran collision checks prior to `User.syncIndexes()`, alongside `Attendance.syncIndexes()`, `AcademicYear.syncIndexes()`, `Timetable.syncIndexes()`, and `Mark.syncIndexes()`.
5. **Local Legacy Snapshot Inspection (`data/database.json`):**
   - Inspected all 30 student records in offline `data/database.json`: all 30 carry editable placement fields (`1st Year` in `2025–26` and `2nd Year` in `2026–27`), empty `status`, and zero prior official institutional placement verification metadata.

---

## 3. Files Created and Modified

### Created Files
1. [`models/StudentLifecycleLedger.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/StudentLifecycleLedger.js) — Append-only `StudentLifecycleLedger` schema, immutability hooks (`APPEND_ONLY_LEDGER`), metadata size/secret safety validator, and query indexes.
2. [`services/placementService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/placementService.js) — Server-configured fail-closed Head Admin authorization (`isDesignatedHeadAdmin`, `requireHeadAdmin`), 4-field placement comparison (`compareStudentPlacement`), dynamic `AcademicYear` & division catalog validation, CAS/transactional reconciliation (`reconcileStudentPlacement`), and sanitized ledger writer (`recordLifecycleLedgerEvent`).
3. [`scripts/migrate-official-placement.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/migrate-official-placement.js) — Read-only default `--dry-run` / explicit `--apply` legacy placement classification and backfill CLI with CAS protection and strict non-fabrication guarantees.
4. [`scripts/test-round4b-official-placement-foundation.js`](file:///c:/Users/Asus/Documents/CampusSphere/scripts/test-round4b-official-placement-foundation.js) — Isolated replica-set integration suite covering 17 assertions across official placement, Head Admin authorization, reconciliation, VM faculty roster isolation, append-only ledger, and legacy backfill.
5. [`docs/phase8/round-4b-official-placement-and-lifecycle-ledger-report.md`](file:///c:/Users/Asus/Documents/CampusSphere/docs/phase8/round-4b-official-placement-and-lifecycle-ledger-report.md) — This Phase 8 Round 4B report.

### Modified Files
1. [`models/User.js`](file:///c:/Users/Asus/Documents/CampusSphere/models/User.js) — Added `officialPlacement` bounded subdocument (`courseYear`, `semester`, `division`, `academicYear`, `updatedAt`, `updatedBy`, `source`), `placementState` (`aligned | student_modified_pending_review | legacy_verification_required`), strict validation for verified placements, `toPublicJSON()` normalization, and additive indexes.
2. [`server.js`](file:///c:/Users/Asus/Documents/CampusSphere/server.js) — Wired `StudentLifecycleLedger` and `placementService`; blocked mass assignment of `officialPlacement`/`placementState` (`403`) in `POST /api/users` and `PUT /api/users/:role/:username`; set initial `officialPlacement` (`admin_verified`) exclusively when created by designated Head Admin (`student_modified_pending_review` otherwise); preserved `officialPlacement` & recomputed `placementState` on student `self_edit`; exposed `GET /api/users/:role/:username/placement`, `POST /api/users/student/:username/official-placement/reconcile` (`requireHeadAdmin()`), and paginated read-only `GET /api/users/student/:username/ledger`.
3. [`services/fileSyncService.js`](file:///c:/Users/Asus/Documents/CampusSphere/services/fileSyncService.js#L104-L119) — Preserved `placementState` and non-PII `officialPlacement` placement tuple/source in `sanitizeUserForExport()` while excluding `updatedBy`.
4. [`public/script.js`](file:///c:/Users/Asus/Documents/CampusSphere/public/script.js#L135-L205) — Added `getAuthoritativeStudentPlacement()`, updated `getSubjectsForStudent(..., { useOfficial })`, and locked `getStudentsForSubject()`, attendance division filtering (`L6316`, `L9072`), and assignment active pool (`L6781`) to verified `officialPlacement` (fail-closed on unverified legacy records).
5. [`.env.example`](file:///c:/Users/Asus/Documents/CampusSphere/.env.example#L30-L33) — Documented `HEAD_ADMIN_USERNAMES` server configuration variable.

---

## 4. Official Placement Schema (`models/User.js`)

- **Allowed Sources (`OFFICIAL_PLACEMENT_SOURCES`):** `["admin_verified", "admin_approved_student_change", "legacy_backfill_verified", "legacy_unverified"]` (plus empty string `""` before verification).
- **Placement States (`PLACEMENT_STATES`):** `["aligned", "student_modified_pending_review", "legacy_verification_required"]`.
- **Bounded Subdocument (`officialPlacement`, `_id: false`):** `courseYear`, `semester`, `division`, `academicYear` (maxlength `50`), `updatedAt` (`Date`), `updatedBy` (maxlength `50`), `source`.
- **Validation Rules (`pre("validate")`):** Whenever `source` is verified (`admin_verified`, `admin_approved_student_change`, `legacy_backfill_verified`), `User.validateBcaPlacement(courseYear, semester)`, non-empty `division`, and non-empty `academicYear` are strictly enforced.

---

## 5. Placement Reconciliation Behavior (`services/placementService.js`)

- **Comparison (`compareStudentPlacement`):** Compares student-editable vs. `officialPlacement` across `courseYear`, `semester`, `division`, and `academicYear`. If `!hasVerifiedOfficialPlacement(doc)`, preserves `"student_modified_pending_review"` for newly pending self-signups or defaults to `"legacy_verification_required"`.
- **Student Self-Edit Protection (`PUT /api/users/student/:username`):**
  - Sending `officialPlacement` or `placementState` directly returns `403 FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION`.
  - Editing `courseYear`/`semester`/`division` preserves `STUDENT_PLACEMENT_POLICY = self_edit`, keeps `officialPlacement` untouched, and updates `placementState` to `"student_modified_pending_review"` when divergent (never upgrading `"legacy_verification_required"`).
- **Head Admin Reconciliation Actions (`POST /api/users/student/:username/official-placement/reconcile`):**
  - **`approve_student_change`:** Validates student's current editable BCA placement, division against `AcademicStore.divisions[courseYear]`, and dynamic active/non-archived `AcademicYear`; updates `officialPlacement` (`source: "admin_approved_student_change"`) and `placementState: "aligned"`.
  - **`verify_official_placement` / `set_official_placement`:** Head Admin provides validated `{ courseYear, semester, division, academicYear }`, assigns `source: "admin_verified"`, syncs editable fields (by default), and sets `placementState: "aligned"`.
  - **`enforce_official_to_editable`:** Resets unapproved student self-edits back to existing verified `officialPlacement` (`409 UNVERIFIED_OFFICIAL_PLACEMENT` if none exists).
  - Protected via `academicYearService.isTransactionSupported()` (MongoDB transaction), CAS predicate `{ _id, role: "student", __v }` + optional `expectedPlacementState` (`409 CONCURRENT_PLACEMENT_CONFLICT`), and atomic `StudentLifecycleLedger` entry.

---

## 6. Lifecycle Ledger Schema & Indexes (`models/StudentLifecycleLedger.js`)

- **Event Types (`12` validated enum values):** `admission`, `official_placement_verified`, `semester_advancement`, `cohort_promotion`, `transfer_in`, `transfer_out`, `withdrawal`, `graduation`, `graduation_correction`, `reactivation`, `placement_reconciliation`, `legacy_verification`.
- **Audit Fields:** `eventId` (unique), `studentId`, `studentUsername`, `eventType`, `previousPlacement`, `newPlacement`, `previousStatus`, `newStatus`, `actorUsername`, `actorRole`, `eventAt`, `operationRef`, `reason` (**optional** — `graduation_correction` works without a mandatory reason while recording who & when), `metadata` (strictly `<= 2048` bytes, nesting `<= 5`, rejects `$`/`.` keys and forbidden credential keys such as `passwordHash`, `token`, `secret`).
- **Immutability & API Isolation:** Schema pre-hooks reject `updateOne`, `updateMany`, `findOneAndUpdate`, `findByIdAndUpdate`, `replaceOne`, `findOneAndReplace`, `deleteOne`, `deleteMany`, `findOneAndDelete`, `findByIdAndDelete`, and non-new `.save()` with `APPEND_ONLY_LEDGER`. No mutation/delete endpoints exist; `GET /api/users/student/:username/ledger` enforces student IDOR lockdown (`403` across students) and paginated reads (`max limit=100`).
- **Indexes (`4` additive indexes + unique `eventId`):** `{ studentId: 1, eventAt: -1 }`, `{ studentUsername: 1, eventAt: -1 }`, `{ eventType: 1, eventAt: -1 }`, `{ operationRef: 1, studentId: 1 }`.

---

## 7. Legacy Backfill Classification Rules (`scripts/migrate-official-placement.js`)

| Category | Detection Rule | Behavior Under `--dry-run` & `--apply` |
| :--- | :--- | :--- |
| **`already_verified`** | Valid verified `officialPlacement.source` matching editable placement. | Untouched (`0` writes; idempotent). |
| **`verified_backfill`** | Complete valid editable fields + explicit corroborating `verifiedEvidenceMap`. | `--apply` sets `officialPlacement` (`source: "legacy_backfill_verified"`, `aligned`) + ledger event. |
| **`unverified_legacy`** | Syntactically valid editable fields without institutional verification evidence. | Never promoted silently; set to `placementState: "legacy_verification_required"`, `source: "legacy_unverified"`. |
| **`conflicting`** | Existing verified `officialPlacement` != editable, partial `officialPlacement`, duplicate username, or 1st Year `admissionYear !== academicYear`. | Never overwrites verified placements; flags conflict / `legacy_verification_required`. |
| **`missing_placement`** | Missing any of `courseYear`, `semester`, `division`, `academicYear`. | Never fabricates fields; sets `legacy_verification_required` (`legacy_unverified`). |
| **`invalid_placement`** | Fails BCA year/semester pairing, consecutive year syntax, or division check. | Marks `legacy_verification_required` (`legacy_unverified`) for manual review. |

**Manual Verification Procedure for Unresolved (`legacy_verification_required`) Records:**
Regular Admins inspect pending rosters via `GET /api/users/:role/:username/placement`; a designated **Head Admin** verifies official college admission/register sheets against student records and calls `POST /api/users/student/:username/official-placement/reconcile` (`verify_official_placement` or `approve_student_change`) with written reason, which promotes `placementState` to `aligned` and records `official_placement_verified` in `StudentLifecycleLedger`.

---

## 8. Migration Dry-Run Evidence

Command executed:
```powershell
node scripts/migrate-official-placement.js --dry-run --file data/database.json
```
Actual output observed:
```text
MODE: DRY-RUN (default, read-only)
Loaded 30 student record(s) from snapshot file: C:\Users\Asus\Documents\CampusSphere\data\database.json

Total students inspected              : 30
Already verified (untouched)          : 0
Verified backfill candidates          : 0
Unverified legacy (review required)   : 30
Missing placement fields              : 0
Invalid placement data                : 0
Conflicting placement/cohort data     : 0
Pending state writes on --apply       : 30

[DRY-RUN COMPLETE] Zero database documents modified.
```
Confirmed safety guards: `--apply` on a snapshot file rejects execution, and any `mongodb+srv://` URI is refused without explicit `--allow-atlas` authorization.

---

## 9. Head Admin Authorization Findings

- **Missing Foundation Documented:** Prior to Round 4B, CampusSphere had zero Head Admin tier (`models/User.js` supported only flat `role: "student" | "faculty" | "admin"`).
- **Minimal Secure Implementation Applied (Zero Weak Booleans):** Implemented server-side allowlist `HEAD_ADMIN_USERNAMES` (`services/placementService.js`) checked via `requireHeadAdmin()` and `isDesignatedHeadAdmin(user)`, requiring both `role === "admin"`, `status === "active"`, and membership in server-only `process.env.HEAD_ADMIN_USERNAMES`. When unset, the guard **fails closed (`403 HEAD_ADMIN_NOT_CONFIGURED`)**, preventing Regular Admins from approving official placement changes while retaining `GET /placement` and `GET /ledger` inspection rights. No user-editable DB boolean or client payload flag is trusted.
- **Recommended Long-Term Enhancement:** Once institutional Head Admin governance rules settle, an out-of-band CLI/bootstrap-signed designation record or hardware-backed admin claim can complement `HEAD_ADMIN_USERNAMES` without exposing self-escalation on `POST/PUT /api/users`.

---

## 10. Academic Roster Compatibility Findings (`public/script.js` & Server Routes)

| Query / Code Path | Location | Finding & Round 4B Action |
| :--- | :--- | :--- |
| `getSubjectsForStudent()` & `getStudentsForSubject()` | `public/script.js:135-205` | **Updated:** Added `getAuthoritativeStudentPlacement()` + `{ useOfficial: true }`. Faculty attendance, CIE marks, and subject roster views now strictly use verified `officialPlacement.semester`/`division` and **fail closed (`false`)** for unresolved `legacy_verification_required` students or pending `self_edit` changes. Student personal view retains `self_edit` convenience safely. |
| `saveDailyAttendanceBtn` & `initAttendancePage` division checks | `public/script.js:6316, 9072` | **Updated:** Read `getAuthoritativeStudentPlacement(s).division` instead of editable `s.division`. |
| `initAssignmentsPage` active student pool | `public/script.js:6781-6789` | **Updated:** Excludes students lacking verified `getAuthoritativeStudentPlacement(s)`. |
| `GET /api/attendance` & `GET /api/academic/data` | `server.js:5212+, 6264+` | **Audit Finding (Preserved):** Student self-queries scope by `studentUsername` + `academicYear` (`Attendance` / `Mark`), so historical records remain intact and unrewritten when official placement is introduced. Broadcast notes/notices/timetable views filter by student active profile attributes (future progression rounds will keep official placement synced upon Head Admin approval). |

---

## 11. Index and Initialization Safety Review

- **`models/User.js` Additive Indexes:** Added `{ role: 1, status: 1, placementState: 1 }` and `{ role: 1, status: 1, "officialPlacement.academicYear": 1, "officialPlacement.courseYear": 1, "officialPlacement.semester": 1, "officialPlacement.division": 1 }`. Existing unique (`id`, `username`, `usernameLower`, partial `email`) and lifecycle indexes remain untouched.
- **`models/StudentLifecycleLedger.js` Indexes:** 4 additive compound indexes + unique `eventId`.
- **`initDatabase()` Review (`server.js:1155-1249`):** Preserved existing initialization untouched (did **not** add `StudentLifecycleLedger.syncIndexes()` to startup or alter existing index sync rules). *Production DBA Caution:* `initDatabase()` currently runs `User.syncIndexes()` (`server.js:1243`) after collision checks; prior to any future production deploy of `User` schema updates, the DBA should review existing Atlas `users` indexes and pre-create the two new additive `User` indexes + `StudentLifecycleLedger` indexes cleanly with `createIndexes` to avoid unintended index drops (`Round 3.38` policy).

---

## 12. Test Results (All Executed After Final Code Edit)

| Suite | Exact Command | Environment / Sandbox Attribution | Result |
| :--- | :--- | :--- | :--- |
| **Round 4B Foundation Suite** | `node scripts/test-round4b-official-placement-foundation.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true` required for replica-set localhost socket binding; sandboxed attempt failed `EACCES 127.0.0.1:53974`) | **17 / 17 Passed (0 Failed)** |
| **Round 2 Account Lifecycle** | `node scripts/test-account-lifecycle-foundation.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true`) | **28 / 28 Passed (0 Failed)** |
| **Round 3 Admission & Reg.** | `node scripts/test-student-admission-registration.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true`) | **22 / 22 Passed (0 Failed)** |
| **User API Security & IDOR** | `node scripts/test-user-api-security.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true`) | **32 / 32 Passed (0 Failed)** |
| **Attendance Fallback Integ.** | `node scripts/test-attendance-fallback-integration.js` | Isolated `MongoMemoryReplSet` (`BypassSandbox: true`) | **12 / 12 Passed (0 Failed)** |
| **Canonical `npm test` (7 suites)** | `npm test` | Sandboxed (`BypassSandbox: false`): Auth (`35/35`), Audit (`62/62`), Light Mode (`19/19`), Card Hover (`29/29`), Mobile Fit (`25/25`), Mobile Responsive (`30/30`), Faculty Workflows (`19/19`) | **219 / 219 Passed (0 Failed)** |
| **Admission Cohort Suite** | `node scripts/test-student-admission-cohort.js` | Sandboxed (`BypassSandbox: false`) | **10 / 10 Passed (0 Failed)** |
| **AY Lifecycle & Privacy** | `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed (`BypassSandbox: false`) | **19 / 19 Passed (0 Failed)** |
| **Attendance Isolation Suite** | `node scripts/test-attendance-fallback-isolation.js` | Sandboxed (`BypassSandbox: false`) | **13 / 13 Passed (0 Failed)** |

**Combined Post-Edit Total:** **372 Passed, 0 Failed**.

---

## 13. Git Change Summary

- **Pre-Implementation State:** Branch `main`, `HEAD` `9b80b1139a21eb027aefe63eae95dec7581a78a7`. All pre-existing modified (`M`) and untracked (`??`) files were preserved without `git reset` or `git clean`.
- **Post-Implementation Added (`??`):** `models/StudentLifecycleLedger.js`, `services/placementService.js`, `scripts/migrate-official-placement.js`, `scripts/test-round4b-official-placement-foundation.js`, `docs/phase8/round-4b-official-placement-and-lifecycle-ledger-report.md`.
- **Post-Implementation Modified (`M`, scoped to Round 4B):** `.env.example`, `models/User.js`, `server.js`, `services/fileSyncService.js`, `public/script.js` (zero temporary scripts or throwaway files remaining).

---

## 14. Production Database Safety Confirmation

Zero production MongoDB Atlas connections, zero production schema updates or index drops, zero production user writes, and zero production backups or migrations were executed during Round 4B. Every database verification ran against isolated disposable `MongoMemoryReplSet` databases (`CampusSphere_round4b_test`, etc.) or static file snapshots (`data/database.json --dry-run`).

---

## 15. Remaining Limitations

1. **Out-of-Scope Progression & Admin Workflows (Deferred Intentionally):** Semester advancement requests, Head Admin bulk semester approval (`1→2`..`5→6`), automatic post-Sem-6 graduation execution, graduation reversal UI, transfer-in/out/withdrawal UI, and directory pagination remain unimplemented by Round 4B scope design.
2. **Newly Registered Self-Signup Students Require Initial Verification:** Because public student self-registration does not hold Head Admin authority, newly registered students start with `placementState: "student_modified_pending_review"` and do not appear in Head-Admin-gated faculty rosters until a Head Admin verifies/approves placement via `/official-placement/reconcile` (or registers the student directly as Head Admin).
3. **`User.syncIndexes()` at Startup:** Should be coordinated with DBA additive index creation in production Atlas before deploying new schema versions.

---

## 16. Exact Recommended Next Round

**Proceed to Round 4C: Head-Admin-Approved Semester Advancement & Post-Sem-6 Graduation Backend Workflows (API, Batch Ledger & Concurrency Tests).**
Round 4C should build atop Round 4B's `officialPlacement`, `StudentLifecycleLedger`, and `requireHeadAdmin()` to implement:
1. Student semester advancement request submission (`active` student, backlog-tolerant per institutional policy).
2. Head Admin batch semester preview + one-click bulk approval per semester batch (`Sem 1→2`..`5→6`, transaction-safe + idempotency ledger).
3. Automatic post-Sem-6 progression graduation (`active → graduated`, retaining `read_only` archive) plus Head Admin graduation correction without mandatory reason (`graduation_correction` ledger recording who & when).
4. Strictly preserving division-transfer prohibition for current/upcoming semesters.
