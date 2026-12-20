# CampusSphere — Phase 8, Round 4B.1 Report
## Public Registration: Automatic Initial Official Placement Verification

**Institution:** Bharatesh College of Computer Applications, Belagavi
**Canonical Project Root:** `C:\Users\Asus\Documents\CampusSphere`
**Phase:** 8 — Account Lifecycle and Student Cohort Progression
**Round:** 4B.1 (Focused Remediation)
**Git Baseline:** Branch `main` at commit `9b80b1139a21eb027aefe63eae95dec7581a78a7`
**Mode:** Controlled remediation with zero schema weakening or scope expansion

---

## 1. Executive Summary & Confirmed Institutional Policy

Round 4B established the split between student-editable placement (`courseYear`, `semester`, `division`) and institutional `officialPlacement`, gating faculty attendance, CIE/marks, and assignment rosters through `getAuthoritativeStudentPlacement()`. Under initial Round 4B behavior, publicly self-registered students (`POST /api/users`) did not receive verified `officialPlacement`, leaving newly admitted students excluded from faculty rosters until a Head Admin reconciled them.

Round 4B.1 implements the confirmed institutional policy:

- **Public Student Registration (`POST /api/users`):** When server-side validation passes (`courseYear` + BCA `semester`, configured `division` catalog for `courseYear`, and server-resolved active `AcademicYear`), public student registration automatically establishes verified initial `officialPlacement` matching the validated editable placement, with:
  - `officialPlacement.source = "registration_verified"`
  - `officialPlacement.updatedBy = "system:registration"`
  - `placementState = "aligned"`
  - Client-supplied `academicYear`, `admissionYear`, `officialPlacement`, and `placementState` ignored (or `403` blocked for direct `officialPlacement` mass-assignment).
- **Designated Head Admin Student Intake (`POST /api/users`):** When created by a configured `HEAD_ADMIN_USERNAMES` user, `officialPlacement.source` continues to be `"admin_verified"` with `updatedBy = req.user.username` and `placementState = "aligned"`. Non-Head Admin intakes (`role: "admin"` outside `HEAD_ADMIN_USERNAMES`) assign `"registration_verified"` (`"system:registration"`) rather than claiming `"admin_verified"`.
- **Fail-Closed Registration Validation:** Missing/ambiguous active `AcademicYear`, invalid BCA `courseYear`/`semester` combinations, or invalid/unconfigured `division` fail closed (`400` / `409`) with zero partial `User` or `StudentLifecycleLedger` documents persisted.
- **Immediate Faculty Roster Inclusion:** Faculty Attendance, CIE/Marks, and Assignment views immediately recognize `"registration_verified"` students via `getAuthoritativeStudentPlacement()` while keeping subsequent unapproved student `self_edit` changes (`placementState: "student_modified_pending_review"`) and unverified legacy students (`legacy_verification_required`) excluded.

---

## 2. Git Baseline & File Inventory

- **Branch:** `main`
- **Commit:** `9b80b1139a21eb027aefe63eae95dec7581a78a7`
- **Pre-existing uncommitted changes preserved:** All pre-existing modified and untracked files in the working tree were left intact; zero `git reset`, `git clean`, or live Atlas commands were run.

### Files Modified in Round 4B.1
| File | Role of Change | Verified Scope |
|---|---|---|
| `models/User.js` | Schema constants (`L65-79`) | Added `"registration_verified"` to `OFFICIAL_PLACEMENT_SOURCES` and `VERIFIED_OFFICIAL_PLACEMENT_SOURCES`. |
| `services/placementService.js` | Division validation helper (`L174-225`, `L240-243`, exports `L563`) | Added and exported `validateDivisionForCourseYear(rawDivision, courseYear, session)` with `LEGACY_DIVISION_ALIASES` resolution against configured `AcademicStore.divisions[courseYear]`, reused inside `validatePlacementCandidate()`. |
| `server.js` | Student creation intake (`L1828-1895`) | Enforced `placementService.validateDivisionForCourseYear()`, failed closed on missing active `AcademicYear` or invalid placement/division, populated verified `officialPlacement` (`"registration_verified"` / `"system:registration"` for public & non-Head Admin; `"admin_verified"` for Head Admin), set `placementState: "aligned"`, and recorded `"admission"` in `StudentLifecycleLedger`. |
| `public/script.js` | Frontend authoritative placement (`L135-140`) | Added `"registration_verified"` to `VERIFIED_OFFICIAL_PLACEMENT_SOURCES` inside `getAuthoritativeStudentPlacement()`. |
| `scripts/test-round4b-official-placement-foundation.js` | Round 4B/4B.1 automated test suite (`L199-465`) | Updated and expanded Checks 2, 4, 6, and 8 across all 17 assertions covering public signup auto-verification, spoof resistance, fail-closed guards, faculty roster inclusion, `self_edit` isolation, legacy exclusion, and Head Admin vs Regular Admin authorization. |

### Deliverable Added
- `docs/phase8/round-4b.1-public-registration-official-placement-report.md` (this report).

---

## 3. Root Cause & Alias Compatibility Analysis

1. **Unverified Public Signup Root Cause:** In Round 4B, `POST /api/users` only assigned verified `officialPlacement` (`"admin_verified"`) when an authenticated admin created the student, leaving public self-signups without verified official placement. Because faculty roster selection filters strictly through `getAuthoritativeStudentPlacement()`, publicly registered students could log in but did not appear in faculty rosters.
2. **Legacy Division Synonym Compatibility:** Cross-checking existing regression suites revealed `scripts/test-prompt14-e2e-workflows.js` sends `"Division A"` / `"Division B"` while `AcademicStore.divisions` configures canonical institutional codes (`["Div A", "Div B"]`). Rather than permitting arbitrary strings or altering historical suites, `LEGACY_DIVISION_ALIASES` (`"division a" -> "Div A"`, `"section a" -> "Div A"`, `"division b" -> "Div B"`, `"section b" -> "Div B"`) resolves recognized display synonyms strictly against the configured `AcademicStore.divisions[courseYear]` catalog while failing closed (`400 INVALID_DIVISION`) for empty or unconfigured values (e.g., `"Div Z"`).

---

## 4. Placement Schema & Source Enum Updates

In `models/User.js` (`L65-79`):
- Added `"registration_verified"` to `OFFICIAL_PLACEMENT_SOURCES` and `VERIFIED_OFFICIAL_PLACEMENT_SOURCES`.
- Preserved `pre("validate")` integrity checks so any `User` document claiming a verified `officialPlacement` source must provide valid `courseYear`, `semester`, `division`, `academicYear`, `verifiedAt`, and `updatedBy`.
- Preserved additive Round 4B indexes and status enums without removing or altering any existing user lifecycle fields.

---

## 5. Division Validation & Placement Service Remediation

In `services/placementService.js` (`L174-243`, exported at `L563`):
- Implemented `validateDivisionForCourseYear(rawDivision, courseYear, session = null)`:
  1. Strips HTML tags (`stripHtmlTags`) and trims whitespace; rejects empty values with `{ valid: false, status: 400, code: "INVALID_DIVISION" }`.
  2. Queries `AcademicStore` (`storeKey: "default_academic_store"`, `.select("divisions")`) via `getPermittedDivisionsForYear(courseYear, session)` with canonical defaults `DEFAULT_YEAR_DIVISIONS`.
  3. Matches case-insensitively against configured divisions first, then checks `LEGACY_DIVISION_ALIASES` only if the canonical target exists in `allowedDivisions`.
  4. Rejects unconfigured divisions with `400 INVALID_DIVISION`.
- Reused `validateDivisionForCourseYear()` inside `validatePlacementCandidate()`, eliminating duplicated validation logic between registration intake and Head Admin reconciliation.

---

## 6. Public Registration vs Head Admin Intake Flow

In `server.js` (`POST /api/users`, `L1828-1895`):
1. Normalizes and validates `courseYear` and `semester` via `User.validateBcaPlacement()`.
2. Validates `division` against `AcademicStore.divisions[courseYear]` via `placementService.validateDivisionForCourseYear()`.
3. Resolves server-controlled active `AcademicYear` via `academicYearService.getActiveAcademicYear()` and fails closed if missing/invalid/ambiguous.
4. Enforces `403` rejection on direct `officialPlacement` mass-assignment on both `POST` and `PUT`.
5. Assigns server-controlled `academicYear` (and `admissionYear` for 1st Year intake only; never fabricates `admissionYear` for 2nd/3rd Year transfers).
6. Establishes verified initial official placement on the newly created student document:
   - **Designated Head Admin intake (`placementService.isDesignatedHeadAdmin(req.user)`):** `officialPlacement.source = "admin_verified"`, `updatedBy = req.user.username`, `placementState = "aligned"`.
   - **Public student registration & non-Head Admin creation:** `officialPlacement.source = "registration_verified"`, `updatedBy = "system:registration"`, `placementState = "aligned"`.
7. Records an append-only `"admission"` event in `StudentLifecycleLedger` referencing actor and placement context.

---

## 7. Faculty Roster & Authoritative Placement Resolution

In `public/script.js` (`L135-140`):
- Updated `VERIFIED_OFFICIAL_PLACEMENT_SOURCES` inside `getAuthoritativeStudentPlacement()` to include `"registration_verified"` alongside `"admin_verified"`, `"admin_approved_student_change"`, and `"legacy_backfill_verified"`.
- Verified end-to-end across Attendance, CIE/Marks, and Assignment views (`getStudentsForSubject` / `getSubjectsForStudent(..., { useOfficial: true })`):
  - Newly registered public students (`"registration_verified"`, `"aligned"`) immediately appear in faculty rosters for their official `(courseYear, semester, division, academicYear)`.
  - Unapproved student `self_edit` changes do **not** move students into other semesters/divisions in faculty rosters.
  - Unverified legacy students (`placementState: "legacy_verification_required"` or `"legacy_unverified"`) remain excluded from faculty rosters.

---

## 8. Self-Edit Isolation, Legacy Protection & Head Admin Authorization

- **Student `self_edit` (`PUT /api/users/student/:username`):** Active students may update editable `courseYear`, `semester`, and `division` (validated against BCA rules and configured divisions), leaving `officialPlacement` untouched and setting `placementState = "student_modified_pending_review"`.
- **Head Admin Authorization (`POST /api/users/student/:username/official-placement/reconcile`):** Unchanged and fail-closed. Requires `req.user` in `HEAD_ADMIN_USERNAMES`; Regular Admins receive `403 HEAD_ADMIN_REQUIRED` on reconciliation approvals while retaining read-only visibility (`GET /api/users/student/:username/placement`). Unconfigured `HEAD_ADMIN_USERNAMES` also fails closed.
- **Ledger Auditability:** `StudentLifecycleLedger` remains append-only (blocking `updateOne`, `deleteOne`, and re-save with `APPEND_ONLY_LEDGER`, forbidding secrets, and enforcing IDOR isolation).

---

## 9. Legacy Backfill Dry-Run Verification

Executed read-only against the local snapshot:
```powershell
node scripts/migrate-official-placement.js --dry-run --file data/database.json
```
Observed output:
- `Total students inspected              : 30`
- `Already verified (untouched)          : 0`
- `Verified backfill candidates          : 0`
- `Unverified legacy (review required)   : 30`
- `Missing placement fields              : 0`
- `Invalid placement data                : 0`
- `Conflicting placement/cohort data     : 0`
- `Pending state writes on --apply       : 30`
- `[DRY-RUN COMPLETE] Zero database documents modified.`

Confirms Round 4B legacy classification remains completely intact with zero unintended backfill promotions and zero database writes.

---

## 10. Regression Verification & Test Matrix

All suites below ran **after** the final code edit:

| Suite / Command | Execution Mode | Result | Attribution / Notes |
|---|---|---|---|
| `npm test` (Auth Config `35/35`, Non-Destructive Audit `62/62`, Light Mode `19/19`, Card Hover `29/29`, Mobile Screen Fit `25/25`, Mobile Responsive `30/30`, Faculty Workflows `19/19`) | Sandboxed | **219 / 219 Passed (0 Failed)** | All 7 suites green. |
| `node scripts/test-round4b-official-placement-foundation.js` | Unsandboxed (local `MongoMemoryReplSet` port binding) | **17 / 17 Passed (0 Failed)** | Full Round 4B & 4B.1 matrix (public `"registration_verified"`, spoof protection, fail-closed guards, roster inclusion, `self_edit`, legacy exclusion, Head Admin vs Regular Admin, ledger immutability, backfill). |
| `node scripts/test-account-lifecycle-foundation.js` | Unsandboxed (local `MongoMemoryReplSet`) | **28 / 28 Passed (0 Failed)** | Round 2 lifecycle rules, graduation archive, reactivations, strict deletion. |
| `node scripts/test-student-admission-registration.js` | Unsandboxed (local `MongoMemoryServer`) | **22 / 22 Passed (0 Failed)** | Round 3 student admission & registration contracts. |
| `node scripts/test-user-api-security.js` | Unsandboxed (local `MongoMemoryReplSet`) | **32 / 32 Passed (0 Failed)** | IDOR, privilege escalation, password hash stripping, migration safety. |
| `node scripts/test-attendance-fallback-integration.js` | Unsandboxed (local `MongoMemoryServer`) | **12 / 12 Passed (0 Failed)** | Real-DB fallback scoping & fail-closed checks. |
| `node scripts/test-attendance-fallback-isolation.js` | Sandboxed | **13 / 13 Passed (0 Failed)** | Unit isolation for fallback logic. |
| `node scripts/test-student-admission-cohort.js` | Sandboxed | **10 / 10 Passed (0 Failed)** | Cohort year resolution & intake safeguards. |
| `node scripts/test-academic-year-lifecycle-privacy.js` | Sandboxed | **19 / 19 Passed (0 Failed)** | Academic year lifecycle privacy isolation. |
| `node scripts/migrate-official-placement.js --dry-run --file data/database.json` | Sandboxed | **Exit 0 (30/30 classified, 0 writes)** | Snapshot dry-run verified. |
| `node scripts/test-prompt14-e2e-workflows.js` | Unsandboxed (`MongoMemoryServer`) | **Part 1: 6 / 6 Passed; Part 2: 7 Failed + uncaught `TypeError` (Exit 1)** | **`[Pre-existing]`** `test-prompt14-e2e-workflows.js` initializes an empty `Prompt14_test` DB without seeding an active `AcademicYear` document (verified zero matches for `AcademicYear`/`academicYear` in script source). Since Round 3's `ACTIVE_ACADEMIC_YEAR_REQUIRED` guard on `POST /api/users`, student registration fails closed on an empty DB without `AcademicYear`. Legacy file left unmodified per scope rules. |

*Note on environment mode:* Suites using `MongoMemoryServer` / `MongoMemoryReplSet` require localhost loopback port binding (`127.0.0.1`), which fails with `EACCES` inside the default restricted sandbox and passes normally outside the sandbox (`BypassSandbox: true`).

---

## 11. Strict Boundary Compliance & Residual Operational Notes

- **Scope Boundaries Respected:** No semester advancement request workflow or bulk UI, no graduation/transfer/withdrawal workflow changes, no Admin UI changes, no pagination changes, no `AcademicStore` schema restructuring, no live Atlas connections or `--apply` database mutations, and zero throwaway scripts left in the repository.
- **Operational Readiness Note:** When deploying in any environment, ensure at least one active `AcademicYear` (`isActive: true`) and configured `AcademicStore` divisions exist before opening student self-registration, and configure `HEAD_ADMIN_USERNAMES` explicitly so reconciliation approvals remain enabled for designated Head Admins.
