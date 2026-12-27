# CampusSphere — Production Readiness Audit Report (PRA-1)

**Date:** 2026-12-14
**Institution:** Bharatesh College of Computer Applications, Belagavi
**Project Root:** `c:\Users\Asus\Documents\CampusSphere`
**Audit Scope:** Full read-only technical production-readiness assessment after Phase 8 (Rounds 4A–4F), Faculty Portal (FP1–FP5), and Cross-Portal Stabilization (R5/R5.1).
**Production Database Access:** **NONE** (Zero production Atlas connections, queries, writes, migrations, or index operations performed).

---

## 1. Executive Verdict

### **Verdict: `NOT READY`**

While core authentication cryptography (`scrypt`, timing-safe HMAC tokens, `tokenVersion` revocation), official student placement enforcement (`R5/R5.1`), faculty authorization scoping (`FP1–FP4`), and institutional light-mode/curriculum invariants are strong, **CampusSphere is NOT READY for production deployment** due to **4 Critical** and **9 High** technical blockers across admin login migration, database index lifecycle, backup/disaster recovery, health/process resilience, attachment handling, and test-runner safety.

---

## 2. Production Deployment Blockers Summary

1. **[CRITICAL] Automatic UI Admin Login Backdoor / Overwrite (`DEFAULT_USERS` -> `POST /api/users/migrate`):** Logging into the UI as any admin sends `DEFAULT_USERS.admin` (`username: "admin"`, no password) to `POST /api/users/migrate` before hydrating real users, provisioning `"admin"` with fallback password `"student@123"` (if the bootstrap admin uses another username) or overwriting `"admin"`'s `name` and `email`.
2. **[CRITICAL] Destructive/Crash-Prone `syncIndexes()` on Every Startup:** `initDatabase()` executes `syncIndexes()` on 7 models every boot, automatically dropping out-of-schema/DBA indexes (including the legacy `timetables` index pending DBA review in `round-3.38`) and calling `process.exit(1)` on index collisions or missing DDL permissions.
3. **[CRITICAL] Incomplete Production Backup & Disaster-Recovery Posture:** No automated backup script, BSON checksum verification, coordinated `uploads/` filesystem backup, RTO/RPO SLA, or production rollback runbook exists; Atlas M0 lacks Cloud Backup and PITR, and prior local restore evidence (`round-3.37`) predates Round 4B/4C lifecycle/progression collections.
4. **[CRITICAL] Production Database Mutation Risk in `package.json` Test Scripts:** Seven `scripts/test-*.js` files—including `test-production-auth-config.js` inside default `npm test` and `test:syllabus` / `test:divisions` / `test:file-sync` / `test:static` / `test:push`—load `.env` and connect to `process.env.MONGODB_URI`, overwriting/deleting DB records and `data/*.json` if `.env` targets production Atlas.

---

## 3. Critical, High, Medium & Low Findings Register

### CRITICAL Findings

| ID | Category | Finding & Exact References |
| :--- | :--- | :--- |
| **C-1** | Auth / Provisioning | **Silent `"admin" / "student@123"` Creation or Account Overwrite on Admin Login:** `public/script.js:411-415` seeds `DEFAULT_USERS.admin` (`{ username: "admin", name: "Administrator", role: "admin", email: "" }`). Inside the login flow (`public/script.js:3046-3056`), `saveUsers()` (`L3052` -> `L716-718` -> `syncUsersToServer` `L961-969`) runs **before** `hydrateUsersFromServer()` (`L3056`), posting `USERS` to `POST /api/users/migrate` (`server.js:1670-1770`). On `server.js:1759`, missing users—including `role: "admin"`—are created with fallback `await hashPassword("student@123")`; existing `"admin"` has `name` and `email` overwritten (`L1704-1705`). `POST /api/users/migrate` also omits `validateUserFields()`, `stripHtmlTags()`, and `isValidImageUrl()`. |
| **C-2** | MongoDB / Indexes | **Startup `syncIndexes()` Drops Out-of-Schema Indexes & Crashes Boot:** `server.js:1222-1238, 1312` runs `syncIndexes()` on `Attendance`, `AcademicYear`, `Timetable`, `Mark`, `StudentAdvancementRequest`, `ProgressionBatch`, and `User` at boot, and exits (`process.exit(1)`) in production on any index error (`L1389-1398`). Mongoose `syncIndexes()` drops any DB index absent from schema (bypassing the `round-3.38:86-91` DBA gate on the legacy `timetables` `{ division, semester, day, time }` index) and crashes startup if historical duplicates fail unique index creation (`E11000`) or the DB user lacks DDL privileges. |
| **C-3** | Backup & DR | **No Automated MongoDB + `uploads/` Backup, Checksum, or Production Recovery Runbook:** Zero backup/restore scripts exist in `scripts/` or `package.json`. `backups/` contains only 3 manual Oct-2026 partial code/`data/` snapshots (no BSON dumps, no `uploads/`, no Round 4B/4C collections). `docs/phase8/round-3.37` & `round-3.38` document that Atlas M0 has no managed Cloud Backup or PITR, `0.41 MB` local restore (`127.0.0.1:27019`) lacks checksums, RTO/RPO, and `uploads/` coverage, and omits `studentlifecycleledgers`, `studentadvancementrequests`, and `progressionbatches`. Meanwhile `services/fileSyncService.js:308-365` writes sanitized passwordless users to `data/database.json` on live mutations, which `server.js:1244-1257` auto-imports if `User.countDocuments() === 0`, while writing unredacted `AcademicStore` to `data/academic.json` and modifying Git-tracked `data/sanitized/*.json`. |
| **C-4** | Testing Safety | **Test Suites Connect Directly to `.env` `MONGODB_URI`:** `scripts/test-courses-syllabus.js:4,123-124`, `test-division-sync.js:4,100-101`, `test-file-sync.js:7,97-111` connect directly to `.env` `MONGODB_URI` (`CampusSphere`) and mutate/delete data. `test-production-auth-config.js:30` (in `npm test`), `test-faculty-academic-year-authorization.js:21`, and `test-static-assets-integrity.js:86` require `server.js` without `CAMPUSSPHERE_SKIP_STARTUP=1` or an isolated URI, triggering `dotenv.config()`, `initDatabase()`, `fileSyncService`, and port binding against `.env`. `test-prompt29-push-notifications.js:8,170-183` falls back to `.env` `MONGODB_URI` if `MongoMemoryServer` fails. |

### HIGH Findings

| ID | Category | Finding & Exact References |
| :--- | :--- | :--- |
| **H-1** | Monitoring / Probes | **`/api/health` & `/api/status` Return HTTP `200` When Unhealthy & Never Recover:** `server.js:1441-1463` return HTTP `200` with `{ success: true, ready: false, status: "failed" | "initializing" }` when DB/indexes fail, causing load balancers/orchestrators checking HTTP status codes to route traffic to broken instances. In addition, `mongoose.connection.on("connected")` (`L1179`) does not re-run `initDatabase()` if initial startup failed. |
| **H-2** | Process Reliability | **`uncaughtException` & `unhandledRejection` Swallowed Without Process Exit:** `server.js:13240-13247` logs `uncaughtException` without draining or exiting (`process.exit(1)`), leaving Node in potentially undefined state instead of allowing the process supervisor to restart cleanly. `initDatabase()` (`L1419`) also executes asynchronously alongside `app.listen()` (`L13209`), returning `503` until boot initialization finishes. |
| **H-3** | File Uploads / Security | **Attachment JSON Limit Contradiction, Arbitrary Cross-Author Refs & Missing Cleanup:** Global `express.json({ limit: "1mb" })` (`server.js:401`) rejects dedicated `POST /api/academic/{notices,assignments,notes}` payloads above `~740 KB` binary (`413`), contradicting client `2 MB` (`public/script.js:258`) and server `10 MB` (`server.js:188`) limits (while `README.md:248` Nginx `15M` blocks 100 MB syllabi). `validateIncomingAttachmentField()` (`server.js:267-273`) accepts arbitrary `/api/academic/attachments/<name>` references without existence/ownership verification, and deleting/replacing records never unlinks `uploads/attachments/att-*`. |
| **H-4** | Authorization / Privacy | **Any Faculty Can Download Any Stored Attachment:** `GET /api/academic/attachments/:filename` (`server.js:10221, 10351-10353`) enforces year/division/semester isolation for students, but permits **any** authenticated `faculty` user to fetch any attachment regardless of subject, division, or year. For students, note/assignment checks (`L10311, 10329`) require `allNotices.length === 0`. |
| **H-5** | DB Scaling & Topology | **Missing Pool/Socket Timeouts, Multi-Worker PM2 Conflict & Non-Atomic Status Change:** `mongoose.connect()` (`server.js:1212-1215`) leaves `maxPoolSize: 100`, `socketTimeoutMS: 0`, and `autoIndex: true`. `README.md:267` prescribes `pm2 start server.js -i max`, which multiplies connection pools against Atlas caps and breaks process-local `academicYearService` mutexes, `academicSyncQueue`, `fileSyncService.isSyncing`, `createRateLimiter` `Map`s, `userCountsCache`, and `recentDispatchedEvents`. Separately, `PATCH /api/users/:role/:username/status` (`server.js:3556-3640`) updates `User`, deletes `PushSubscription`, and writes `StudentLifecycleLedger` outside a transaction even on replica sets. |
| **H-6** | DB Queries & Hooks | **Unbounded Queries, Full-Collection Scan Inside Transaction & `bulkWrite` Hook Bypass:** `DELETE /api/users/:role/:username` runs unbounded `Attendance.find({})` inside an active transaction (`server.js:3727`). Unbounded `.find()` scans also run in `GET /api/attendance` (`L6547, 6632, 6674`), `GET /api/academic/data` (`L7821, 8051`), `GET /api/timetable/faculty-view` (`L5145`), `POST /api/users/migrate` (`L1775`), `fileSyncService` (`L309-313`), and `pushNotificationService` (`L418, 484, 578`). `Mark.bulkWrite` (`L8462, 11044`) and `User.updateOne`/`findOneAndUpdate` bypass Mongoose schema hooks/validators. |
| **H-7** | Auth / Availability | **Targeted Account Lockout DoS & Unbounded In-Memory Limiter Maps:** `accountLoginFailures` (`server.js:3898-3998`) applies a per-username lockout across all IPs after `15` failed attempts, enabling unauthenticated DoS against known student/faculty/admin usernames via IP rotation. Both `accountLoginFailures` and `createRateLimiter` (`L434-454`) store unbounded `Map` entries in memory between `60s` sweeps. |
| **H-8** | Config / Secrets | **Weak Non-Prod Secret Acceptance & `HEAD_ADMIN_USERNAMES` Missing From Validation/Docs:** `validateAuthConfig()` (`server.js:880-882`) silently accepts short/placeholder `SESSION_SECRET` values if `NODE_ENV=development` or unset. `validateStartupConfig()` (`L903-984`) does not report `HEAD_ADMIN_USERNAMES` configuration status, and `README.md:218-227` omits `HEAD_ADMIN_USERNAMES` and VAPID keys from the production `.env` example (risking unintended fail-closed Head Admin lockouts after deploy). Current workspace `.env` lacks `NODE_ENV`, `SESSION_SECRET`, `HEAD_ADMIN_USERNAMES`, `CORS_ORIGINS`, `TRUST_PROXY`, `UPLOAD_DIR`. |
| **H-9** | Error Leakage & `profilePic` | **Raw `error.message` Returned on Several Routes & Unbounded/SVG `profilePic`:** `POST /api/push/subscribe` (`server.js:4090`), `academic-years` catch blocks (`L4211, 4226, 4242, 4285, 4306, 4323`), and `POST /api/users/student/advancement-requests` (`L3053`) return raw `error.message` even when `NODE_ENV=production`. Additionally, `models/User.js:388-391` and `server.js:731-739` place no byte cap on `User.profilePic` and permit `data:image/svg+xml;base64,...` (not matched by `/<[^>]*>/`), while `public/script.js:603` accepts `20 MB` selections that fail `1 MB` JSON limits. |

### MEDIUM Findings

| ID | Category | Finding & Exact References |
| :--- | :--- | :--- |
| **M-1** | Deployment / Git | **Uncommitted Workspace & Untracked Files + Pre-Commit Secret Scanner False Positive:** Repository has 18 modified tracked files and 20 untracked paths (`docs/`, models, services, scripts). `npm run check:secrets` exited `1` due to a synthetic `mongodb+srv://<redacted_test_user>:<redacted_test_pass>@cluster.example/db` test string in `scripts/test-historical-classification.js:1172`. |
| **M-2** | Auth / Session | **`logout` Swallows DB Errors & Leaves Device Push Subscriptions Active:** `POST /api/auth/logout` (`server.js:4040-4051`) ignores DB update failures and returns `200` without revoking `tokenVersion` on DB error, and does not prune device `PushSubscription`; client `logout()` (`public/script.js:12358-12464`) does not call `pushManager` unsubscribe or clear `localStorage` `seenNoticeCount_*`, `seenNotesCount_*`, `campussphere_stats_counts`. `POST /api/users` (`server.js:1993-1994`) also returns a live auth `token` even when an admin creates a faculty/admin account. |
| **M-3** | Academic Data / Scoping | **Unversioned Assignment/Note Leak Fallback & Student Mark Map Without Year Filter:** In `GET /api/academic/data` (`server.js:7914-7916, 7950, 7956, 7967`), `studentRec` returns full `sVal.marks` without filtering entries by `targetStudentYear`, and `assignments`/`notes` bypass year filtering when their stored `academicYear` is `""`. Meanwhile `GET /api/users/public` (`L1579, 1589`) silently truncates at `.limit(500)` with no pagination indicator. |
| **M-4** | Upload Validation | **Permissive Syllabus PDF Check & Multipart Field-Ordering Hazard:** `verifyPdfMagicBytes()` (`server.js:160`) checks `.includes("%PDF-")` anywhere in the first 1024 bytes (permitting non-PDF prefixes), and `syllabusStorage.destination`/`filename` (`L110-125`) read `req.body` before Multer parses trailing text fields (files sent before `yearLevel` land in `syllabus-yearx-`). |
| **M-5** | DB Schema / Indexes | **7 Models Unchecked by Startup `databaseIndexReady` & `Attendance` Date Sort:** `AcademicStore`, `Notice`, `Assignment`, `Note`, `Syllabus`, `PushSubscription`, and `StudentLifecycleLedger` rely on background `autoIndex: true` without contributing to `databaseIndexReady`. `Attendance` indexes `date: -1` (`"DD-MM-YY"`, non-chronological across months/years) rather than `isoDate`. `User`, `Attendance`, `StudentAdvancementRequest`, `ProgressionBatch`, and `PushSubscription` contain redundant prefix indexes, and `AcademicStore.pre("save")` (`models/AcademicStore.js:87-100`) swallows non-413 JSON errors. |
| **M-6** | Security Headers | **HSTS Header Trusts Client-Supplied `X-Forwarded-Proto` When `TRUST_PROXY=0`:** `server.js:344` inspects `req.headers["x-forwarded-proto"] === "https"` directly rather than only `req.secure`. |
| **M-7** | Frontend / SW / Polling | **Broken DOM IDs, Cache-Buster Drift, Service-Worker Misses & Unthrottled 12s Polling:** `public/about.html:323` (`aboutCurrentYear`) mismatches `public/js/about.js:6` (`aboutCopyrightYear`). `public/courses.html:89-98` vs `public/js/courses.js:16-37` + `.hidden` (`style.css:579`) keeps `#coursesAdminBanner` permanently hidden and queries missing `#coursesAdminName`/`#coursesManageLink`. `courses.html` & `admin-courses-syllabus.html` load stale `?v=20260916_24` assets while `index.html` loads `?v=20261105_05`. `public/service-worker.js:7-21` omits `?v=` query strings and 11 `/js/*.js` + `/vendor/chart.umd.min.js` files. `public/script.js:14449-14451` polls every `12000ms` even when `document.hidden` is true (and runs on `admin-courses-syllabus.html`), risking 300 req/15m `rateLimitApi` exhaustion behind shared NAT IPs. `script.js` also redefines helpers already loaded from `utils.js`/`api.js`/`auth.js`. |
| **M-8** | QA Suites | **Stale Pre-Refactor Paths & Silent CDP `[WARN]` Skips:** `test-phase1a-regression.js`, `test-prompt25/26/27` still point at root paths instead of `public/`; 6 CDP tests exit `0` with `[WARN]` when headless Chrome is absent; 5 legacy static regex tests (`phase1a`, `phase1b`, `cross-portal-fallbacks`, `data-integrity-remediation`, `student-admission-cohort`) fail against modernized Phase 8 / R5.1 source. |

### LOW Findings

| ID | Category | Finding & Exact References |
| :--- | :--- | :--- |
| **L-1** | Security / Operational | **Hardcoded Pre-Hydration Hero Counts & Native Blocking Dialogs:** `public/index.html:101,112,118,131` initializes DOM counts to `3` and `4` prior to hydration; `~20` native `alert()`/`confirm()`/`prompt()` calls remain in `public/script.js` (`L604, 4365, 8431, 12761`, etc.). |
| **L-2** | Accessibility / UI | **Dynamic Syllabus Modals Excluded From Focus Trap & 38px Mobile Buttons:** `setupPrompt26Accessibility` (`public/script.js:15206-15218`) omits `#syllabusUploadModalBackdrop` (`L15791`) and `#syllabusDeleteModalBackdrop` (`L15813`); `.signup-card .eye-btn` and `.social-icon-btn` remain `38px` at `<=540px` (`public/style.css:4747-4755`); 2 inline emojis (`ℹ️`, `⚠️`) remain in `public/index.html:1497,1600`. |
| **L-3** | Storage Hygiene | **Unused `uploads/academic_attachments` & Dev `att-*.png` Files:** `uploads/academic_attachments` is empty/unreferenced, `uploads/attachments` holds 16 test PNGs (68–70 bytes each), and `mkdirSync`/`writeFileSync` for uploads use default umask rather than explicit restrictive file modes. |
| **L-4** | Audit Logging | **Admin Role/Deletion/Syllabus Audits Console-Only:** Unlike `StudentLifecycleLedger`, non-student mutations (admin account changes, syllabus upload/delete, failed login spikes) only emit `console.log`/`warn`/`error` to stdout without persistent structured audit storage or log aggregation hooks. |

---

## 4. Category-by-Category Technical Assessment

### A. Deployment Configuration & Environment (`package.json`, `server.js`, `.env.example`, `README.md`)
- **Runtime Engines:** Node `v24.19.0` and npm `11.17.0` satisfy `package.json:43-45` (`"node": ">=20.19.0"`). Production dependencies (`cors`, `dotenv`, `express`, `mongoose`, `multer`, `web-push`) are minimal; `mongodb-memory-server` is scoped to `devDependencies`.
- **Production vs. Development Guards (`server.js:846-990, 1335-1376`):**
  - When `NODE_ENV=production`: `validateAuthConfig()` strictly rejects missing, `<32` char, or placeholder `SESSION_SECRET` (`process.exit(1)`), and `initDatabase()` never creates default `admin / admin@123` (`isExplicitDev` requires `NODE_ENV === "development"`). Optional one-time `ADMIN_BOOTSTRAP_PASSWORD` enforces `>= 12` chars (`L1356`).
  - **Gaps:** `NODE_ENV` unset/empty defaults to non-production (`L880-901`), creating `.dev-secret` on disk or accepting weak `SESSION_SECRET`s. `validateStartupConfig()` (`L903-984`) neither checks `HEAD_ADMIN_USERNAMES` nor warns when `CORS_ORIGINS` uses `localhost` defaults (`L350-357`). Local `.env` currently defines `PORT`, `MONGODB_URI`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (all populated; exact values uninspected), while `NODE_ENV`, `SESSION_SECRET`, `HEAD_ADMIN_USERNAMES`, `CORS_ORIGINS`, `TRUST_PROXY`, and `UPLOAD_DIR` are unset. `README.md:218-267` mismatches code defaults (`15M` Nginx body limit vs `100 MB` syllabus config; `pm2 -i max` vs single-process locks/maps; omits `HEAD_ADMIN_USERNAMES` and VAPID keys).
- **Static Serving & Proxy (`server.js:325, 395, 553-625, 13148-13155`):** `express.static(PUBLIC_DIR, { index: false })` cleanly isolates `.env`, `server.js`, `package.json`, `data/`, `backups/`, and `uploads/`. `app.set("trust proxy", Number(process.env.TRUST_PROXY || 0))` supports reverse proxies, though HSTS (`L344`) should rely on Express `req.secure` instead of raw `x-forwarded-proto`.

### B. Authentication & Authorization Readiness
- **Strengths:** Async `crypto.scrypt` (`N=16384, r=8, p=1`, 16B salt, 64B key) with dummy password check preventing user enumeration (`L770-812, 3977-3983`); custom HMAC-SHA256 tokens (`12h` expiry, `<6h` sliding refresh via `X-Refreshed-Token`) verified with `crypto.timingSafeEqual` (`L1000-1147`); `tokenVersion` + account `status` verified on every API call (`L1079-1131`); strict 10-char alphanumeric password policy; isolated `student` / `faculty` / `admin` RBAC + fail-closed `HEAD_ADMIN_USERNAMES` (`placementService.isDesignatedHeadAdmin`); graduated `archiveReadOnly` enforcement; public faculty registration disabled.
- **Blockers / Gaps:** Critical **C-1** (`DEFAULT_USERS` + `POST /api/users/migrate` creating `"admin" / "student@123"`), **H-4** (any faculty can read any `/api/academic/attachments/:filename`), **H-7** (`accountLoginFailures` cross-IP targeted username DoS + unbounded Maps), and **M-2** (`logout` ignoring DB revocation errors and leaving device push subscriptions active).

### C. MongoDB & Database Readiness (`models/`, `server.js`, `services/`)
- **Schemas & Hooks:** All 14 collections (`User`, `AcademicYear`, `AcademicStore`, `Attendance`, `Timetable`, `Mark`, `StudentAdvancementRequest`, `ProgressionBatch`, `StudentLifecycleLedger`, `Syllabus`, `PushSubscription`, `Assignment`, `Note`, `Notice`) have Mongoose schemas. `AcademicYear` enforces one active year (`{ status: "active" }` partial unique); `Mark`, `Timetable`, `Syllabus`, `StudentAdvancementRequest` (`pending`), `User` (`usernameLower`, `email`) enforce partial/compound uniqueness; `StudentLifecycleLedger` blocks Mongoose save/update/delete mutations via pre-hooks.
- **Readiness Blockers:** Critical **C-2** (7-model `syncIndexes()` dropping out-of-schema/legacy `timetables` indexes and crashing prod startup; other 7 models unverified at boot), **H-5** (missing `maxPoolSize`/`socketTimeoutMS`, `autoIndex: true`, PM2 multi-worker conflict, non-atomic `PATCH /status`), and **H-6** (unbounded `.find()` calls including `Attendance.find({})` inside `DELETE /api/users` transaction, `Mark.bulkWrite` / `User.updateOne` hook bypass, `AcademicStore` 16 MB BSON risk + `updateOne` CAS bypass).

### D. Backup, Restore & Disaster Recovery
- **Assessment:** **Insufficient for Production.** Local evidence (`round-3.37`) restored a `0.41 MB` pre-Phase-8 `mongodump` (14 collections, 621 docs, 0 failed) onto local `MongoDB 8.2.6` (`127.0.0.1:27019`), which only verified dump readability—not Atlas M0 recovery, BSON integrity checksums, `uploads/` binary synchronization (`syllabi/` + `attachments/`), or the newer Round 4B/4C collections (`studentlifecycleledgers`, `studentadvancementrequests`, `progressionbatches`).
- Atlas M0 lacks automated Cloud Backups and PITR (`round-3.37`, `round-3.38`). Zero automated backup/restore scripts or production rollback runbooks exist, and `fileSyncService.js` syncs only 5 collections partially into `data/` (creating an empty-`passwordHash` overwrite trap if `data/database.json` is auto-imported on an empty DB).

### E. Academic Data & Institutional Integrity Verification
Directly verified intact across backend and client:
- **Dynamic Academic Years & `admissionYear` Separation:** Hardcoded year fallbacks removed (`test-academic-year-read-safety.js` 22/22 PASS, `test-round4b` 17/17 PASS, `test-round4c` 37/37 PASS); zero read-time `AcademicStore` auto-creation (`test-real-database-integration.js` Scenario P3 PASS).
- **Placement, Progression & Graduation:** Public signup creates `registration_verified` initial `officialPlacement`; student self-edits create `student_modified_pending_review` without mutating `officialPlacement`; `R5/R5.1` enforces fail-closed `officialPlacement` across academic reads/writes, dedicated attendance, notes, attachments, syllabus year isolation, and push notifications (`test-round-r5-cross-portal-remediation.js` 19/19 PASS); semester advancement requires Head Admin bulk batch approval with manual exclusions (`test-round4c` 37/37 PASS); Semester 6 auto-graduates into read-only alumni access (`test-account-lifecycle-foundation.js` 28/28 PASS).
- **Attendance, CIE Marks, Curriculum & Counts:** Three-state attendance (`P`/`A`/`""`), zero `"Mark All Present"`, incomplete-save guard, CIE missing-mark `null` preservation (`Awaiting Marks`, zero fabricated zeros), zero Results/SGPA/CGPA sections (`test-faculty-workflows.js` 19/19 PASS), and live DB-driven counts (`getCachedUserCounts()`). *Minor residual gap:* **M-3** (`GET /api/academic/data` student `marks` map and unversioned assignments/notes).

### F. File Uploads & Filesystem Security
- Syllabus PDFs use `multer.diskStorage` (`server.js:110-148`) with random hex filenames and post-upload rollback (`saveOrReplaceSyllabusDoc` L12669-12759) plus shared `storagePath` reference counting (`isSyllabusStoragePathReferenced` L12639-12667) and download path-containment (`L12902-12906`).
- Attachments validate base64 magic bytes (`%PDF-`, PNG, JPEG, WEBP) at offset 0 and write randomized files under `uploads/attachments` (direct `/uploads` HTTP requests return `403`, `L613-615`).
- **Blockers / Gaps:** **H-3** (`1 MB` `express.json` breaking `~740 KB–2 MB` attachments on dedicated REST endpoints, arbitrary attachment reference linking, missing disk cleanup on delete/replace), **H-4** (any faculty can read any attachment), **M-4** (`.includes("%PDF-")` in syllabus check + Multer `req.body` field order dependency), and **L-3** (`uploads/academic_attachments` dead directory + missing coordinated backup).

### G. Operational Monitoring & Reliability
- **Health & Readiness:** `/api/status` & `/api/health` (`L1441-1463`) redact internals while `/api/admin/diagnostics/database` (`L1466-1481`) exposes DB/index diagnostics to admins. However, HTTP `200` on unhealthy state (**H-1**), non-exiting `uncaughtException` (**H-2**), missing reconnect re-init, non-durable console-only admin/security audit logs (**L-4**), and unawaited `fileSyncService` on `SIGTERM`/`SIGINT` (`L13215-13234`) impair production reliability.
- **Resource & Memory Risks:** Unbounded in-memory rate-limit/lockout Maps, `AcademicStore` `<=16 MB` ceiling, `User.profilePic` unbounded strings, and full-roster JS loops in push dispatch.

### H. Frontend & Browser Production Readiness
- **Preserved Invariants:** Sora & DM Sans typography (`public/index.html:12`, `public/style.css:128-131`), light-mode enforcement (`color-scheme: light !important`), `sessionStorage` auth storage (`portalAuthToken`), XSS escaping (`91/91` audited `innerHTML` interpolations in `test-xss-lint.js`), `16px` mobile inputs (`style.css:13635-13647, 15995`), and 360px/375px/390px responsive grid/table containment (`test-prompt22` 30/30, `test-prompt23` 25/25) are intact.
- **Gaps:** Critical **C-1** (`DEFAULT_USERS` migration on login), **M-7** (broken `#aboutCurrentYear` & `#coursesAdminBanner`, `?v=` cache-buster drift, `service-worker.js` cache gaps, 12s unconditional background polling even in background tabs, duplicate helper modules), **L-1** (pre-hydration counts `3`/`4`, native `alert`/`confirm`/`prompt`), and **L-2** (dynamic syllabus modals outside Escape/Tab focus trap, `38px` mobile eye/social buttons).

---

## 5. Testing & Verification Evidence (Safe Local Execution Only)

Only zero-`.env` offline tests and isolated in-memory `MongoMemoryServer` / `MongoMemoryReplSet` suites were executed during PRA-1. **Zero `.env`-coupled / Atlas-risky scripts were run.**

### A. Executed During PRA-1 (Observed Results)

| Script / Command | Result | Exact Observed Outcome & Attribution |
| :--- | :---: | :--- |
| `node scripts/test-round-r5-cross-portal-remediation.js` | **PASS** | `19 Passed, 0 Failed` (`MongoMemoryReplSet`, full R5 + R5.1 live API, push, attendance, syllabus) |
| `node scripts/test-academic-store-consistency.js` | **PASS** | `34 PASSED, 0 FAILED` (pure consistency reconciliation engine) |
| `node scripts/test-atlas-readonly-adapter.js` | **PASS** | `43 PASSED, 0 FAILED` (offline + local authenticated `MongoMemoryReplSet`) |
| `node scripts/test-real-database-integration.js` | **PASS** | `43 Passed, 0 Failed` (`MongoMemoryServer`) |
| `node scripts/test-attendance-fallback-integration.js` | **PASS** | `12 Passed, 0 Failed` (`MongoMemoryServer`) |
| `node scripts/test-attendance-fallback-isolation.js` | **PASS** | `13 Passed, 0 Failed` (`CAMPUSSPHERE_SKIP_STARTUP=1` + isolated harness) |
| `node scripts/test-round4b-official-placement-foundation.js` | **PASS** | `17 Passed, 0 Failed` (`MongoMemoryReplSet`) |
| `node scripts/test-round4c-semester-progression.js` | **PASS** | `37 Passed, 0 Failed` (`MongoMemoryReplSet`) |
| `node scripts/test-account-lifecycle-foundation.js` | **PASS** | `28 Passed, 0 Failed` (`MongoMemoryReplSet`) |
| `node scripts/test-student-admission-registration.js` | **PASS** | `22 Passed, 0 Failed` (`MongoMemoryReplSet`) |
| `node scripts/test-faculty-workflows.js` | **PASS** | `19 Passed, 0 Failed` (static workflow & invariant checks) |
| `node scripts/test-xss-lint.js` | **PASS** | `91` audited `innerHTML` interpolations, `0` unescaped |
| `node scripts/test-prompt22-mobile-responsive.js` | **PASS** | `30 / 30 PASSED` (static CSS/HTML/backend preservation) |
| `node scripts/test-prompt23-mobile-screen-fit.js` | **PASS** | `25 / 25 PASSED` (static screen-fit rules) |
| `node scripts/test-prompt27-light-mode-enforcement.js` | **PASS (Partial Coverage)** | `19 / 19 PASSED` (static checks pass; **Suite 4 Chrome CDP skipped with `[WARN]`**; CDP server also references `rootDir` instead of `public/`) |
| `node scripts/test-prompt28-error-loading-ux.js` | **PASS (Partial Coverage)** | `40 / 40 PASSED` (static UX/error checks pass; **Suite 6 Chrome CDP skipped with `[WARN]`**) |
| `node scripts/test-prompt33-card-hover-stability.js` | **PASS (Partial Coverage)** | `29 / 29 PASSED` (static CSS/data checks pass; **Suite 2 Chrome CDP skipped with `[WARN]`**) |
| `node scripts/test-academic-year-architecture.js` | **PASS** | `23 Passed, 0 Failed` (schema/static architecture) |
| `node scripts/test-academic-year-lifecycle-privacy.js` | **PASS** | `19 Passed, 0 Failed` (academic-year lifecycle & privacy) |
| `node scripts/test-academic-year-read-safety.js` | **PASS** | `22 Passed, 0 Failed` (read-safety & zero-seeding) |
| `node scripts/test-historical-classification.js` | **PASS** | `51 PASSED, 0 FAILED` (offline historical audit classification) |
| `npm run check:secrets` (`scripts/check-secrets.js`) | **FAIL (False Positive)** | Exit `1`: flagged synthetic URI `"mongodb+srv://<redacted_test_user>:<redacted_test_pass>@cluster.example/db"` in `scripts/test-historical-classification.js:1172`. |
| `node scripts/test-cross-portal-academic-fallbacks.js` | **FAIL (Stale Static)** | `10 PASSED, 2 FAILED` — static regexes expect earlier `activeInstitutionalAcademicYear` template expressions in `public/script.js` after FP3/R5 updates. |
| `node scripts/test-data-integrity-remediation.js` | **FAIL (Stale Static)** | `16 Passed, 1 Failed` — static regex expects older `DELETE /api/timetable` scoping pattern after FP1/R5 hardening. |
| `node scripts/test-phase1a-regression.js` | **FAIL (Stale Path)** | `ENOENT` opening `<root>/admin-courses-syllabus.html` (moved to `public/admin-courses-syllabus.html`). |
| `node scripts/test-phase1b-deletion.js` | **FAIL (Stale Static)** | `61 Passed, 4 Failed` — static regexes assert pre-Round-2 inline delete queries in `server.js`. |
| `node scripts/test-student-admission-cohort.js` | **FAIL (Stale Static)** | `9 Passed, 1 Failed` — static regex asserts older `GET /api/timetable` query pattern. |

### B. Intentionally NOT RUN During PRA-1 (`.env` / External DB / Port-Collision Risks)

| Classification | Scripts Not Executed in PRA-1 | Reason Excluded |
| :--- | :--- | :--- |
| **Direct `.env` / Production DB Risk `(b)` (7 scripts)** | `test-courses-syllabus.js` (`test:syllabus`), `test-division-sync.js` (`test:divisions`), `test-file-sync.js` (`test:file-sync`), `test-production-auth-config.js` (first in `npm test`), `test-faculty-academic-year-authorization.js`, `test-static-assets-integrity.js` (`test:static`), `test-prompt29-push-notifications.js` (`test:push`) | Directly connect to `.env` `MONGODB_URI` (`CampusSphere`) or `require("../server.js")` without `CAMPUSSPHERE_SKIP_STARTUP=1` / URI override (triggering `initDatabase()`, `fileSyncService`, and port binding). |
| **In-Memory Suites with `dotenv` + Startup/Port Side Effects `(a+d)` (15 scripts)** | `test-academic-security.js`, `test-academic-year-dynamic-configuration.js` (runs `npm test`), `test-api-hardening.js`, `test-login-rate-limit.js`, `test-mongodb-integrity.js`, `test-phase-a3-security-proofs.js` (double-binds `3096`), `test-prompt14-e2e-workflows.js`, `test-prompt15-performance-reliability.js`, `test-prompt19-timetable-workflow.js`, `test-prompt21-attendance.js`, `test-prompt32-final-predeployment-audit.js`, `test-sensitive-data-audit.js` (requires `data/` & `backups/`), `test-sync-safety.js`, `test-user-api-security.js`, `test-xss-security.js` | Load `require("dotenv").config()` before test DB setup or launch `server.js` without `CAMPUSSPHERE_SKIP_STARTUP=1` (`test-phase-a3`, `prompt14`, `prompt15` bind default `PORT`). *(Note: prior R5.1 verification showed `test-academic-security` 39/39 and `test-user-api-security` 36/36 pass under MMS isolation, omitted from PRA-1 execution to avoid loading `.env` during read-only audit.)* |
| **Chrome CDP Browser Suites `(c+d)`** | `test-headless-smoke.js` (`test:smoke`), `test-prompt25-auth-page-navigation.js` (`test:auth-nav`), `test-prompt26-accessibility-browser.js` (`test:a11y`) | Blocked by missing headless Chrome CDP (`127.0.0.1:9222`); `test-prompt25` & `test-prompt26` also serve `rootDir` instead of `public/`. |

---

## 6. Git & Change Preservation State

- **Branch & HEAD:** `main` at `9b88d11 [origin/main] Initial commit` (ahead/behind clean relative to `9b88d11`; 7 prior commits `72d9003`..`d65a81e`).
- **Working Tree Status:** **Dirty / Uncommitted** — **18 tracked modified files** (`M`: `.env.example`, `data/sanitized/database.json`, `data/sanitized/users.json`, `models/User.js`, `public/index.html`, `public/js/auth.js`, `public/js/utils.js`, `public/script.js`, `public/style.css`, `scripts/migrate-academic-years.js`, `scripts/test-academic-security.js`, `scripts/test-historical-classification.js`, `scripts/test-real-database-integration.js`, `scripts/test-student-admission-cohort.js`, `scripts/test-user-api-security.js`, `server.js`, `services/fileSyncService.js`, `services/pushNotificationService.js`) and **20 untracked items** (`??`: `docs/`, `models/{ProgressionBatch,StudentAdvancementRequest,StudentLifecycleLedger}.js`, `services/{placementService,progressionService}.js`, `scripts/adapters/`, `scripts/{audit-*,migrate-official-placement,migrate-user-lifecycle-status,test-*}.js`).
- **Release Suitability:** **Not suitable to deploy or tag directly without a controlled commit** — all accepted Phase 8, FP1–FP5, and R5/R5.1 work lives only in uncommitted working-tree edits/untracked files. Note that `fileSyncService` overwrites tracked `data/sanitized/*.json` during dev runs, creating unintended noise on release commits.

---

## 7. Prioritized Remediation Roadmap (Before Production Deployment)

1. **Priority 0 — Immediate Security & Startup Fixes (Must Fix Before Go-Live):**
   - **Fix C-1:** Remove `DEFAULT_USERS`-driven `saveUsers()` -> `syncUsersToServer()` call on admin login in `public/script.js:3048-3052`, remove `"student@123"` fallback provisioning in `POST /api/users/migrate` (`server.js:1759`), and restrict/disable legacy client migration routes in production.
   - **Fix C-2:** Gate `syncIndexes()` behind an explicit offline DBA/CLI migration step (never drop unknown indexes automatically on app boot) and set `autoIndex: false` in production `mongoose.connect()`.
   - **Fix H-1 & H-2:** Return HTTP `503` (not `200`) from `/api/health` and `/api/status` when `!effectiveReady`; re-verify readiness on Mongoose reconnect; exit/drain cleanly on `uncaughtException`.
   - **Fix C-4:** Isolate all `package.json` test scripts (especially `test-production-auth-config.js`, `test:static`, `test:push`, `test:syllabus`, `test:divisions`, `test:file-sync`) so none can touch `.env` `MONGODB_URI`.
2. **Priority 1 — Backup, Storage, Pool & RBAC Hardening:**
   - **Fix C-3:** Upgrade/verify Atlas backup tier or implement scheduled automated `mongodump` (all 14 collections) + `UPLOAD_DIR` archive with SHA-256 verification, off-host encrypted storage, tested production-scale restore drill, defined RTO/RPO, and deployment rollback runbook; disable `data/*.json` auto-sync/auto-import in `NODE_ENV=production`.
   - **Fix H-3 & H-4:** Align JSON upload limits across dedicated attachment endpoints, client UI (2 MB), Nginx (`README.md`), and syllabus routes; enforce server-side ownership/existence on attachment references and unlink orphaned attachment files safely; enforce faculty subject/division/year scoping on `GET /api/academic/attachments/:filename`; require offset-0 `%PDF-` magic bytes for syllabi.
   - **Fix H-5, H-6, H-7, H-8, H-9:** Configure explicit Mongoose `maxPoolSize`/`socketTimeoutMS`; remove `pm2 -i max` cluster guidance until locks/rate-limiters/caches use Redis/Mongo stores; replace cross-IP username lockout DoS with IP+username throttling + CAPTCHA/admin unlock; add `.limit()`/pagination on unbounded `.find()` scans and fix `PATCH /status` transaction atomicity; sanitize `error.message` on `catch` routes; cap `User.profilePic` size and block base64 SVG; include `HEAD_ADMIN_USERNAMES` and VAPID vars in startup checks/docs.
3. **Priority 2 — Frontend, Health & QA Hygiene:**
   - Fix **M-2, M-3, M-6, M-7, M-8, L-1..L-4** (`aboutCurrentYear`, `coursesAdminBanner`, `?v=` + `service-worker.js` precache sync, pause 12s poller when `document.hidden`, year-filter student marks & unversioned fallback records in `GET /api/academic/data`, require `req.secure` for HSTS, fix stale test paths + `check:secrets` rule, trap focus on syllabus modals).

---

## 8. Facts vs. Inferred Risks vs. Deployment-Environment Confirmations

- **Verified Facts (Directly Observed in Code/Docs/Output):** All exact file paths, function/route names, line citations, schemas, index definitions, `server.js` runtime hooks, `public/` DOM/script behaviors, `README.md` deployment settings, `docs/phase8/round-3.37` & `round-3.38` restore records, Git working-tree state, `.env` key names (values unread), and PRA-1 test execution outputs in Sections 3–6.
- **Inferred Risks (Derived Engineering Consequences):** Impact of `syncIndexes()` dropping live Atlas/legacy indexes or failing boot; M0 connection exhaustion under PM2 `-i max` + default `maxPoolSize: 100`; HTTP `413` rejection of `740 KB–2 MB` attachments on `1 MB` JSON limit; data-loss exposure without Atlas Cloud Backup/PITR or automated `mongodump` + `uploads/` backup; silent misrouting by HTTP-200 health probes; and lockout DoS via distributed login failures.
- **Items Requiring Deployment-Environment Confirmation (Cannot Be Determined Locally):**
  1. Target MongoDB Atlas cluster tier (M0 vs M10+), Cloud Backup/PITR status, live index catalog across all 14 collections (specifically `timetables` legacy index and `users`/`marks` duplicates), and runtime DB user's index DDL permissions.
  2. Exact production `.env` configuration on the target host (`NODE_ENV=production`, strong >=32-char `SESSION_SECRET`, `HEAD_ADMIN_USERNAMES`, `CORS_ORIGINS`, `TRUST_PROXY`, persistent `UPLOAD_DIR`, VAPID keys, and removal of `ADMIN_BOOTSTRAP_PASSWORD` after setup).
  3. Hosting architecture (single-process vs multi-instance PM2/containers, persistent volume mount & backup schedule for `UPLOAD_DIR`, external log retention/alerting, TLS reverse-proxy `client_max_body_size` and forwarded headers).

---

## 9. Audit Attestation

- **Production Atlas:** Not accessed (zero Atlas connections, queries, or migrations).
- **Production Database Writes:** Zero writes occurred anywhere outside ephemeral in-memory test databases.
- **Source Integrity:** Zero application source, test, config, or `.env` files were modified during PRA-1 (only this audit report was created).
- **Working Tree Preservation:** All pre-existing modified and untracked files across Phase 8, FP1–FP5, and R5/R5.1 remain intact and untouched.
