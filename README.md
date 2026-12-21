# CampusSphere — Academic Management System

**CampusSphere** is a role-based institutional academic management portal for **Bharatesh College of Computer Applications, Belagavi** (affiliated with Rani Channamma University, Belagavi — RCUB). Built with HTML5, CSS3, Vanilla ES6+ JavaScript, Node.js, Express 5, and MongoDB / Mongoose 9, it supports students, faculty, administrators, and designated head administrators with MongoDB persistence, Web Push notifications, and Progressive Web App (PWA) support.

---

## Repository Structure

```text
CampusSphere/
├── public/                         # Dedicated web root for static client assets
│   ├── index.html                  # Public homepage & Single Page Application (SPA) entry
│   ├── courses.html                # Course catalogue & syllabus viewer
│   ├── about.html                  # About CampusSphere & institutional profile
│   ├── admin-courses-syllabus.html # Administrator courses & syllabus management page
│   ├── students.html               # Legacy page (/students redirects to /#students-faculty-count)
│   ├── script.js                   # Main SPA controller & state management
│   ├── style.css                   # Enforced light-mode Blue SaaS stylesheet & design tokens
│   ├── bgcode.js                   # Ambient background canvas/component script
│   ├── service-worker.js           # PWA service worker (static asset caching + Web Push)
│   ├── manifest.json               # Web App Manifest (uses CampusSpheree.png & CampusSphere.png)
│   ├── CampusSphere-logo.png       # Institutional header branding logo
│   ├── CampusSpheree.png           # PWA icon (192x192) & push notification badge
│   ├── CampusSphere.png            # PWA icon (512x512)
│   ├── favicon.ico                 # Browser shortcut favicon
│   ├── assets/images/              # Dashboard preview image assets
│   ├── vendor/
│   │   └── chart.umd.min.js        # Locally vendored Chart.js 4.4.7
│   └── js/
│       ├── api.js                  # Authenticated fetch wrapper & sliding token refresh
│       ├── auth.js                 # Login, signup, session persistence & logout lifecycle
│       ├── charts.js               # Attendance & CIE marks chart rendering (Chart.js)
│       ├── dashboard.js            # Student, faculty & admin dashboard view helpers
│       ├── home-stats.js           # Live overview counts & curriculum stats loader
│       ├── icons.js                # Central Lucide-style SVG icon registry
│       ├── utils.js                # Pure sanitization, escaping, validation & format helpers
│       ├── about.js                # About page client script
│       ├── courses.js              # Courses & syllabus page client script
│       ├── students.js             # Students page client script
│       └── admin-courses-syllabus.js # Admin syllabus management client script
├── models/                         # Mongoose 9 database schemas and models
│   ├── AcademicStore.js            # Consolidated academic store (__v optimistic concurrency)
│   ├── AcademicYear.js             # Dynamic academic year & semester configuration model
│   ├── Assignment.js               # Assignments and student submissions schema
│   ├── Attendance.js               # Subject/division attendance logs schema
│   ├── Mark.js                     # Continuous Internal Evaluation (CIE) marks schema
│   ├── Note.js                     # Study notes schema
│   ├── Notice.js                   # Institutional announcements & notices schema
│   ├── ProgressionBatch.js         # Head Admin bulk progression & graduation batch log
│   ├── PushSubscription.js         # Web Push subscription records per user/role
│   ├── StudentAdvancementRequest.js # Student semester advancement requests
│   ├── StudentLifecycleLedger.js   # Append-only lifecycle & official placement audit ledger
│   ├── Syllabus.js                 # Year-level BCA syllabus metadata model
│   ├── Timetable.js                # Class schedule and timetable model
│   └── User.js                     # User accounts (status, tokenVersion, usernameLower)
├── services/                       # Backend domain services
│   ├── academicYearService.js      # Academic year lifecycle & active-year coordination
│   ├── fileSyncService.js          # MongoDB-to-JSON sync & sanitized demo snapshot writer
│   ├── placementService.js         # Official placement, ledger & Head Admin authorization
│   ├── progressionService.js       # Semester advancement, bulk approval & graduation runs
│   └── pushNotificationService.js  # VAPID Web Push dispatcher & idempotency cache
├── scripts/                        # Migrations, audits, packaging & test suites
│   ├── adapters/
│   │   └── atlas-readonly-adapter.js # Read-only Atlas audit adapter
│   ├── lib/
│   │   └── test-db.js              # Shared test database helper
│   ├── check-secrets.js            # Tracked-file secret/hash leakage audit
│   ├── make-clean-zip.js           # Distributable archive builder (CampusSphere-clean.zip)
│   ├── list-admins.js              # Read-only admin account inventory utility
│   ├── prune-admins.js             # Dry-run-by-default excess admin pruning utility
│   ├── review-database-indexes.js  # Read-only index & duplicate-key precheck tool
│   ├── audit-academic-store-atlas.js       # Operator CLI wrapper for read-only audits
│   ├── audit-academic-store-consistency.js # Read-only AcademicStore reconciliation engine
│   ├── migrate-usernamelower.js    # Populate usernameLower & detect collisions
│   ├── migrate-academic-years.js   # Historical academic-year classification & migration
│   ├── migrate-official-placement.js       # Legacy student placement backfill engine
│   ├── migrate-user-lifecycle-status.js    # Idempotent User lifecycle status migration
│   └── test-*.js                   # Unit, security, RBAC, UI, mobile & integration suites
├── data/                           # Local runtime JSON sync (gitignored except sanitized/)
│   └── sanitized/                  # Sanitized demo dataset (users.json, database.json)
├── docs/                           # Audit, architecture & phase implementation reports
├── assets-source/                  # Source logo assets
├── uploads/                        # Local upload storage (gitignored; blocked from HTTP static)
│   ├── syllabi/                    # first-year/, second-year/, third-year/ PDFs
│   └── attachments/                # Assignment/note attachments (PDF, PNG, JPEG, WEBP)
├── server.js                       # Express 5 application, API routes & security middleware
├── package.json                    # Manifest, dependencies & npm scripts
├── package-lock.json               # Locked dependency tree
├── .env.example                    # Environment variable configuration template
├── .gitignore                      # Git exclusions (secrets, runtime data, backups, uploads)
├── Start.bat                       # Windows 1-click launcher (starts server + opens browser)
├── Stop.bat                        # Windows 1-click stopper (stops process on port 3000)
└── README.md                       # Project documentation and operational guide
```

> Local-only, gitignored paths such as `.env`, `.dev-secret`, `backups/`, `scratch/`, and `AGENTS.md` may also be present in development workspaces.

---

## Design & UI Architecture

CampusSphere enforces a **light-mode-only Blue SaaS institutional theme** (`color-scheme: light !important`; no dark-mode toggle):

- **Palette** (`public/style.css`): Ice-blue canvas (`#F1F6FD`), white primary surfaces (`#FFFFFF`), soft blue secondary surfaces (`#EFF6FF`), deep navy branding (`#102A56`), royal blue accent (`#2563EB`), and sky blue highlights (`#60A5FA`), with primary/secondary/muted text tokens (`#172B4D`, `#526685`, `#71829D`).
- **Semantic & Service Tokens**: Restrained green (`#15803D`), amber (`#B45309`), and red (`#B91C1C`) status tokens alongside color-coded academic service cards (blue, teal, royal blue, sky, emerald, and deep navy).
- **Typography**: `Inter` for UI and reading, paired with `Playfair Display`, `Ga Maamli`, `Cookie`, `Passion One`, `Manrope`, `DM Sans`, and `Aclonica` via Google Fonts.
- **Accessibility & Responsiveness**: Responsive layout across desktop, tablet, and mobile viewports with keyboard focus styles, ARIA attributes, and light-mode enforcement verified by automated suites.

---

## Key Features

- **Institutional Scope (RCUB NEP BCA):** Covers all 6 BCA semesters across 3 academic years. University semester-end results and SGPA/CGPA calculations are intentionally excluded because those examinations are conducted externally by Rani Channamma University.
- **Role-Based Access Control (RBAC):** Isolated experiences and server-side scoping for **Student**, **Faculty**, **Administrator**, and server-configured **Head Administrator** (`HEAD_ADMIN_USERNAMES`) accounts.
- **Authentication & Session Security:**
  - Passwords hashed with Node.js native `crypto.scrypt` (`N=16384`, `r=8`, `p=1`, 16-byte salt, 64-byte derived key) and verified via `crypto.timingSafeEqual`.
  - Custom HMAC SHA-256 signed session tokens (12-hour validity) with sliding refresh via the `X-Refreshed-Token` response header when less than 6 hours remain.
  - Database-backed `tokenVersion` revocation on logout, password change, admin reset, or status changes.
  - Dual brute-force throttling: IP-based rate limiting plus per-account exponential backoff (5 failures per IP+username; 15 failures per username across IPs, capped at 15 minutes) with dummy `scrypt` equalization against username enumeration.
- **Academic Workflows:**
  - **Student:** Read-only personal attendance tracking, CIE marks ledger, timetable, downloadable study notes/assignments, division-scoped notices, Chart.js analytics, and semester advancement requests.
  - **Faculty:** Self-registration with admin approval (and push notification upon approval), daily three-state attendance (`Present`, `Absent`, `Not Marked`), CIE marks entry, assignments, study notes, notices, and timetable views scoped to assigned subjects/divisions.
  - **Admin:** Account provisioning and lifecycle status management, academic year and semester configuration, division cascading, timetable management, syllabus PDF uploads/deletions, faculty registration approvals, and database diagnostics.
  - **Head Admin (`HEAD_ADMIN_USERNAMES`):** Official student placement reconciliation, append-only lifecycle ledger governance, bulk semester-wise progression approvals, automatic post-Semester-6 graduation batches, and graduation corrections (fails closed if unset).
- **MongoDB & Mongoose 9 Persistence:** Dedicated collections with `AcademicStore` optimistic concurrency (`__v`), transactional mutations where supported, and non-destructive index verification on startup. In non-production/non-test environments, `services/fileSyncService.js` also synchronizes MongoDB snapshots to gitignored `data/*.json` and writes redacted demo exports to `data/sanitized/`.
- **Web Push Notifications & PWA:** VAPID Web Push notifications via `web-push`, static asset caching (`service-worker.js` never caches `/api/`), and safe same-origin relative URL validation on notification clicks.

---


## Quick Start (Local Development)

### 1. Prerequisites
- [Node.js](https://nodejs.org/) `>= 20.19.0` (per `package.json` `engines`).
- [MongoDB](https://www.mongodb.com/) running locally on `127.0.0.1:27017` or a MongoDB Atlas URI.

### 2. Installation
```powershell
npm install
```

### 3. Environment Setup
```powershell
Copy-Item .env.example .env
```
In local development, if `SESSION_SECRET` is omitted or shorter than 32 characters, the server generates and reuses a random key in gitignored `.dev-secret`.

### 4. Run the Application
- **Terminal**:
  ```powershell
  npm start
  ```
  Or watch mode:
  ```powershell
  npm run dev
  ```
- **Windows 1-Click Batch Scripts**:
  - `Start.bat` — checks Node.js, installs packages if missing, creates a development `.env` if absent, restarts any existing CampusSphere process listening on port `3000`, waits for `/api/health`, and opens `http://127.0.0.1:3000/#publicHome`.
  - `Stop.bat` — terminates the running CampusSphere backend process listening on port `3000`.

---

## Starter Demo Accounts (Development Mode Only)

When the database has **no administrator account** and `NODE_ENV` is explicitly set to `"development"`, startup seeds a temporary local administrator account:

| Role | Username | Default Password | Environment |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@123` | Development Mode Only |

> [!WARNING]
> Default administrator creation and automatic `data/database.json` seeding are **strictly disabled in production** (`NODE_ENV=production`) and whenever `NODE_ENV` is not explicitly `"development"`. For production initialization on an empty database, set `SESSION_SECRET` (min 32 characters) and `ADMIN_BOOTSTRAP_PASSWORD` (min 12 characters), then remove `ADMIN_BOOTSTRAP_PASSWORD` after verifying login.

---

## Test Suites & Verification

### Default Test Runner
```powershell
npm test
```
*(Alias: `npm run test:unit`.)* Executes:
1. `scripts/test-production-auth-config.js`
2. `scripts/test-sensitive-data-audit.js`
3. `scripts/test-xss-lint.js`
4. `scripts/test-prompt23-mobile-screen-fit.js`
5. `scripts/test-prompt22-mobile-responsive.js`
6. `scripts/test-faculty-workflows.js`

### Selected `package.json` Scripts

| Command | Description |
| :--- | :--- |
| `npm run test:auth-config` | Production secret guards, placeholder checks, and bootstrap rules |
| `npm run test:sensitive-audit` | Sensitive file isolation and credential exposure audit |
| `npm run test:xss-lint` | Static XSS hygiene scan across client code |
| `npm run test:xss` | DOM sanitization, escaping, and stored XSS checks |
| `npm run test:static` | Static assets and route integrity checks |
| `npm run test:smoke` | Headless smoke verification |
| `npm run test:faculty` | Faculty workflows and scoping checks |
| `npm run test:integration` | Phase A3 proofs, academic security, login rate limits, user API security & sync safety |
| `npm run test:pra2` | PRA-2 security and startup remediation checks |
| `npm run test:syllabus` | Syllabus upload, download, and traversal defenses |
| `npm run test:divisions` | Division synchronization and consistency tests |
| `npm run test:file-sync` | Atomic file writes and temporary file cleanup tests |
| `npm run test:login-ratelimit` | Login IP limiter and per-account exponential backoff tests |
| `npm run test:phase1a` | Phase 1A regression suite |
| `npm run test:phase1b` | Phase 1B account deletion consistency suite |
| `npm run test:e2e` | End-to-end workflow suite |
| `npm run test:performance` | Performance and reliability suite |
| `npm run test:timetable-workflow` | Timetable management workflow checks |
| `npm run test:attendance` | Attendance workflow and invariant checks |
| `npm run test:mobile-responsive` | Mobile responsive layout verification |
| `npm run test:mobile-screen-fit` | Mobile screen-fit verification |
| `npm run test:auth-nav` | Auth page navigation checks |
| `npm run test:a11y` | Accessibility browser checks |
| `npm run test:light-mode` | Enforced light-mode stylesheet checks |
| `npm run test:ux` | Loading and error-state UX checks |
| `npm run test:push` | Web Push notification suite |
| `npm run test:predeployment-audit` | Pre-deployment audit suite |
| `npm run test:card-hover` | Card hover stability checks |
| `npm run test:all` | Combined 18-suite security, UI, MongoDB, API, and workflow run |

Additional domain scripts (such as `test-round4b-official-placement-foundation.js`, `test-round4c-semester-progression.js`, and `test-academic-year-*.js`) can be executed directly with `node scripts/<name>.js`.

---

## Security Architecture & Practices

1. **Content Security Policy (CSP):**
   ```text
   default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self';
   ```
   All client scripts are served from `'self'`, including Chart.js 4.4.7 vendored at `public/vendor/chart.umd.min.js`, with delegated event listeners (`data-action`, `data-navigate`, `data-onchange`) and no inline `onclick=`/`onchange=`/`onsubmit=` handlers.
2. **Additional HTTP Security Headers:** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 0`, `Permissions-Policy: geolocation=(), camera=(), microphone=()`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, disables `X-Powered-By`, and sends `Strict-Transport-Security` when served over HTTPS (`req.secure` or `x-forwarded-proto: https`).
3. **Static & Upload Isolation:** Express serves static assets strictly from `public/`. Direct requests to `/uploads` return HTTP `403`. Syllabi and attachments are served only through authenticated endpoints (`/api/syllabus/:yearLevel/download`, `/api/academic/attachments/:filename`) with magic-byte validation (`%PDF-`, PNG, JPEG, WEBP) and resolved-path containment checks (`startsWith(baseDirWithSep)`). Attachment payloads are capped at 10 MB (14 MB encoded data URL).
4. **Request Body Limits:** Standard JSON/form payloads are capped at `1mb`; `/api/academic/sync` allows `15mb`.
5. **Token Revocation & Authorization:** Signed HMAC tokens embed `tokenVersion`; mismatches return HTTP `401`. Inactive/pending/rejected accounts are rejected, and privileged placement/progression actions additionally require `HEAD_ADMIN_USERNAMES` membership.
6. **Input Sanitization:** Dynamic client HTML uses `escapeHtml()` and `escapeAttr()` (`public/js/utils.js`), backend text fields strip HTML tags, and MongoDB operators are rejected in auth/request checks.
7. **Rate Limiter Storage Note:** Rate limiters, login backoff counters, and the push idempotency cache use in-memory `Map` stores by default. They reset on restart and are not shared across multiple worker processes or instances.

---

## Production Deployment Guide

### Step 1: System Provisioning
- Provision a server with Node.js `>= 20.19.0` and process supervision (e.g., `pm2`, `systemd`, or container orchestration).
- Mount a persistent volume for `UPLOAD_DIR` (e.g., `/var/data/campussphere/uploads`).

### Step 2: Environment Configuration
Create `.env` in production:
```env
NODE_ENV=production
PORT=3000
SESSION_SECRET=<cryptographically-random-32+-char-secret>
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/CampusSphere?retryWrites=true&w=majority
CORS_ORIGINS=https://campussphere.yourinstitution.edu
TRUST_PROXY=1
UPLOAD_DIR=/var/data/campussphere/uploads
SYLLABUS_MAX_FILE_SIZE_MB=100
HEAD_ADMIN_USERNAMES=<admin_username>
GRADUATED_ARCHIVE_ACCESS=read_only
ADMIN_BOOTSTRAP_PASSWORD=<strong-12+-char-initial-admin-password>
VAPID_PUBLIC_KEY=<vapid-public-key>
VAPID_PRIVATE_KEY=<vapid-private-key>
VAPID_SUBJECT=mailto:admin@campussphere.edu
```
Generate `SESSION_SECRET` and VAPID keys:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npx web-push generate-vapid-keys
```

### Step 3: Index Check & Admin Bootstrap
Because Mongoose `autoIndex` is automatically disabled in `NODE_ENV=production`:
1. Verify required database indexes before launch: `npm run review:indexes`.
2. Start once with `ADMIN_BOOTSTRAP_PASSWORD` configured (if no admin exists in MongoDB).
3. Verify login, then remove or unset `ADMIN_BOOTSTRAP_PASSWORD` from `.env`.

### Step 4: Reverse Proxy & TLS (Nginx Example)
Set `client_max_body_size` to match `SYLLABUS_MAX_FILE_SIZE_MB` (default `100M`):
```nginx
server {
    listen 443 ssl http2;
    server_name campussphere.yourinstitution.edu;

    ssl_certificate /etc/letsencrypt/live/campussphere.yourinstitution.edu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/campussphere.yourinstitution.edu/privkey.pem;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Step 5: Process Supervision
Because the built-in rate limiters, login backoff tracking, and push idempotency cache are in-memory, run a single process unless you attach a shared store (e.g., Redis):
```bash
pm2 start server.js --name "campussphere"
pm2 save
pm2 startup
```

---

## Operational Workflows & Administrative Tools

### 1. Backup, Then Migrate, Then Start
1. **Backup** database collections and local files before any schema migration:
   ```powershell
   $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
   mongodump --uri="$env:MONGODB_URI" --out="backups/db_backup_$stamp"
   ```
2. **Review / Migrate** (all migration scripts default to read-only dry-run):
   - `npm run review:indexes` — read-only index and duplicate-key review
   - `node scripts/migrate-usernamelower.js` (pass `--apply` to commit)
   - `node scripts/migrate-user-lifecycle-status.js` (pass `--apply` to commit)
   - `node scripts/migrate-academic-years.js`
   - `node scripts/migrate-official-placement.js` (pass `--apply` with explicit URI to commit)
3. **Start**: `npm start`

### 2. Administrator Inventory & Pruning
- **List admins (read-only):** `node scripts/list-admins.js`
- **Prune extra admins (dry-run default):**
  ```powershell
  node scripts/prune-admins.js --keep "admin"
  ```
- **Apply pruning (requires explicit confirmation phrase and preserves at least one admin):**
  ```powershell
  node scripts/prune-admins.js --keep "admin" --apply --confirm "DELETE EXTRA ADMINS"
  ```

### 3. Packaging & Pre-Commit Checks
- **Create clean distributable archive:** `npm run package`
  Outputs `CampusSphere-clean.zip` using `tar`, excluding `node_modules`, `.env*`, `.dev-secret`, `data`, `backups`, `scratch`, `uploads`, `.git`, `*.tmp*`, `*.tmp`, `*.log`, and any prior `CampusSphere-clean.zip`.
- **Check for leaked secrets:** `npm run check:secrets`
  Audits tracked Git files (or workspace files outside Git) for exposed `mongodb+srv://` credentials and real `scrypt$` password hashes.

---

## License & Maintainers

Private project (`"private": true` in `package.json`) maintained for **Bharatesh College of Computer Applications, Belagavi**. All rights reserved.
