/**
 * CampusSphere — Permanent Head Admin Login & Portal Regression Test Suite (HAP-6)
 *
 * Covers:
 *   A. Dedicated Head Admin login route & portal authentication gate
 *   B. Protected portal routes (/head-admin, /head-admin/, CSS, JS, unknown 404s)
 *   C. Server-side authorization boundaries & client-spoofing rejection
 *   D. Frontend security invariants [STATIC]
 *   E. Existing module API integration & safety invariants (all 7 modules)
 *   F. Session & HTTP error handling (400/401/403/404/409/429/500/503 + [STATIC] network)
 *
 * Uses strictly isolated synthetic accounts and an ephemeral MongoDB replica set
 * on a dynamically allocated local port. Never touches development/production DBs.
 */

const fs = require("fs");
const path = require("path");
const net = require("net");
const http = require("http");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { promisify } = require("util");
const scryptAsync = promisify(crypto.scrypt);

const REPO_ROOT = path.resolve(__dirname, "..");

process.env.NODE_ENV = "test";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/HeadAdminPortal_bootstrap_test";

const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const User = require("../models/User");
const AuthSession = require("../models/AuthSession");
const AcademicYear = require("../models/AcademicYear");
const StudentAdvancementRequest = require("../models/StudentAdvancementRequest");
const ProgressionBatch = require("../models/ProgressionBatch");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");

let passed = 0;
let total = 0;

function check(condition, label) {
  total += 1;
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    console.error(`  [FAIL] ${label}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${Buffer.from(derived).toString("base64url")}`;
}

function extractSessionCookie(headers) {
  const setCookie = headers && headers["set-cookie"];
  if (!setCookie) return null;
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  for (const raw of list) {
    const match = String(raw).match(/^(cs_session=([^;]+))/);
    if (match) {
      return { raw: String(raw), pair: match[1], value: match[2] };
    }
  }
  return null;
}

function request(baseUrl, method, reqPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = body === null || body === undefined
      ? null
      : (typeof body === "string" ? body : JSON.stringify(body));
    const reqHeaders = { ...headers };
    if (payload !== null && !reqHeaders["Content-Type"]) {
      reqHeaders["Content-Type"] = "application/json";
    }
    if (payload !== null && !reqHeaders["Content-Length"]) {
      reqHeaders["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = JSON.parse(text);
          } catch (_) {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on("error", reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function waitForServer(baseUrl, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await request(baseUrl, "GET", "/head-admin/login");
      if (res.status === 200) return;
    } catch (_) {}
    await sleep(250);
  }
  throw new Error("Isolated test server did not become ready in time.");
}

function hasNoStoreHeaders(headers) {
  const cc = String(headers["cache-control"] || "").toLowerCase();
  const nosniff = String(headers["x-content-type-options"] || "").toLowerCase();
  const vary = String(headers["vary"] || "").toLowerCase();
  return (
    cc.includes("no-store") &&
    cc.includes("private") &&
    nosniff === "nosniff" &&
    vary.includes("cookie") &&
    vary.includes("authorization")
  );
}

async function countPortalCollections() {
  const [users, reqs, batches, ledger] = await Promise.all([
    User.countDocuments({}),
    StudentAdvancementRequest.countDocuments({}),
    ProgressionBatch.countDocuments({}),
    StudentLifecycleLedger.countDocuments({})
  ]);
  return { users, reqs, batches, ledger };
}

async function run() {
  console.log("=== CampusSphere Stage HAP-6: Permanent Head Admin Regression Suite ===\n");

  let replSet = null;
  let serverProc = null;
  let inProcServer = null;
  let app = null;

  const prevEnv = {
    HEAD_ADMIN_USERNAMES: process.env.HEAD_ADMIN_USERNAMES,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CAMPUSSPHERE_SKIP_STARTUP: process.env.CAMPUSSPHERE_SKIP_STARTUP,
    MONGODB_URI: process.env.MONGODB_URI,
    CORS_ORIGINS: process.env.CORS_ORIGINS
  };

  const origUserFindOne = User.findOne;
  const origAuthSessionFindOne = AuthSession.findOne;

  const tag = `${Date.now()}`;
  const headUser = `ha_ok_${tag}`.slice(0, 30);
  const headInactiveUser = `ha_inact_${tag}`.slice(0, 30);
  const regAdminUser = `ad_reg_${tag}`.slice(0, 30);
  const newAdminUser = `ad_new_${tag}`.slice(0, 30);
  const facUser = `fa_ha_${tag}`.slice(0, 30);
  const stuEligibleUser = `st_el_${tag}`.slice(0, 30);
  const stuConflictUser = `st_cf_${tag}`.slice(0, 30);
  const stuGradUser = `st_gr_${tag}`.slice(0, 30);
  const throttleUser = `ha_thr_${tag}`.slice(0, 30);

  const syntheticPwd = `SynthHa!${crypto.randomBytes(6).toString("hex")}`;
  const wrongPwd = `WrongHa!${crypto.randomBytes(6).toString("hex")}`;
  const sessionSecret = crypto.randomBytes(32).toString("hex");

  try {
    // 1. Start isolated MongoDB replica set (enables transaction tests)
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, dbName: "HeadAdminPortal_test", storageEngine: "wiredTiger" }
    });
    const parsedUri = new URL(replSet.getUri());
    if (parsedUri.hostname !== "127.0.0.1" && parsedUri.hostname !== "localhost") {
      throw new Error("Refusing non-local test MongoDB URI.");
    }
    parsedUri.pathname = "/HeadAdminPortal_test";
    const mongoUri = parsedUri.toString();

    process.env.MONGODB_URI = mongoUri;
    process.env.SESSION_SECRET = sessionSecret;
    process.env.HEAD_ADMIN_USERNAMES = `${headUser}, ${headInactiveUser.toUpperCase()}`;

    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });

    const pwdHash = await hashPassword(syntheticPwd);

    await AcademicYear.create([
      {
        yearCode: "2026–27",
        title: "Synthetic Active Year 2026–27",
        startDate: new Date("2026-06-01"),
        endDate: new Date("2027-05-31"),
        status: "active",
        activeCycle: "both",
        semesterConfiguration: [
          { semester: "1st Semester", cycle: "odd", courseYear: "1st Year", isOperational: true, status: "active" },
          { semester: "2nd Semester", cycle: "even", courseYear: "1st Year", isOperational: true, status: "active" },
          { semester: "3rd Semester", cycle: "odd", courseYear: "2nd Year", isOperational: true, status: "active" },
          { semester: "4th Semester", cycle: "even", courseYear: "2nd Year", isOperational: false, status: "upcoming" },
          { semester: "5th Semester", cycle: "odd", courseYear: "3rd Year", isOperational: true, status: "active" },
          { semester: "6th Semester", cycle: "even", courseYear: "3rd Year", isOperational: false, status: "upcoming" }
        ]
      },
      {
        yearCode: "2025–26",
        title: "Synthetic Completed Year 2025–26",
        startDate: new Date("2025-06-01"),
        endDate: new Date("2026-05-31"),
        status: "completed",
        activeCycle: "even"
      },
      {
        yearCode: "2027–28",
        title: "Synthetic Upcoming Year 2027–28",
        startDate: new Date("2027-06-01"),
        endDate: new Date("2028-05-31"),
        status: "upcoming",
        activeCycle: "odd"
      }
    ]);

    const stuEligibleId = `id_el_${tag}`;
    const stuConflictId = `id_cf_${tag}`;
    const stuGradId = `id_gr_${tag}`;

    await User.create([
      { id: `id_ha_${tag}`, username: headUser, name: "Synthetic Head Admin", email: `${headUser}@example.invalid`, role: "admin", status: "active", passwordHash: pwdHash },
      { id: `id_hi_${tag}`, username: headInactiveUser, name: "Synthetic Inactive Head Admin", email: `${headInactiveUser}@example.invalid`, role: "admin", status: "suspended", passwordHash: pwdHash },
      { id: `id_ad_${tag}`, username: regAdminUser, name: "Synthetic Regular Admin", email: `${regAdminUser}@example.invalid`, role: "admin", status: "active", passwordHash: pwdHash },
      { id: `id_th_${tag}`, username: throttleUser, name: "Synthetic Throttle Admin", email: `${throttleUser}@example.invalid`, role: "admin", status: "active", passwordHash: pwdHash },
      { id: `id_fa_${tag}`, username: facUser, name: "Synthetic Faculty", email: `${facUser}@example.invalid`, role: "faculty", status: "active", passwordHash: pwdHash, academicYear: "2026–27" },
      {
        id: stuEligibleId, username: stuEligibleUser, name: "Synthetic Eligible Student", email: `${stuEligibleUser}@example.invalid`, role: "student", status: "active", passwordHash: pwdHash,
        courseYear: "1st Year", semester: "1st Semester", division: "Div A", academicYear: "2026–27", admissionYear: "2026",
        placementState: "aligned",
        officialPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div A", academicYear: "2026–27", updatedAt: new Date(), updatedBy: headUser, source: "admin_verified" }
      },
      {
        id: stuConflictId, username: stuConflictUser, name: "Synthetic Conflict Student", email: `${stuConflictUser}@example.invalid`, role: "student", status: "active", passwordHash: pwdHash,
        courseYear: "1st Year", semester: "2nd Semester", division: "Div B", academicYear: "2026–27", admissionYear: "2026",
        placementState: "student_modified_pending_review",
        officialPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div B", academicYear: "2026–27", updatedAt: new Date(), updatedBy: headUser, source: "admin_verified" }
      },
      {
        id: stuGradId, username: stuGradUser, name: "Synthetic Graduated Student", email: `${stuGradUser}@example.invalid`, role: "student", status: "graduated", passwordHash: pwdHash,
        courseYear: "3rd Year", semester: "6th Semester", division: "Div A", academicYear: "2025–26", admissionYear: "2023", exitAcademicYear: "2025–26",
        placementState: "aligned",
        officialPlacement: { courseYear: "3rd Year", semester: "6th Semester", division: "Div A", academicYear: "2025–26", updatedAt: new Date(), updatedBy: headUser, source: "admin_verified" }
      }
    ]);

    await StudentAdvancementRequest.create([
      {
        requestId: `advreq_el_${tag}`, studentId: stuEligibleId, studentUsername: stuEligibleUser,
        currentCourseYear: "1st Year", currentSemester: "1st Semester", currentDivision: "Div A", currentAcademicYear: "2026–27",
        requestedCourseYear: "1st Year", requestedNextSemester: "2nd Semester", targetAcademicYear: "2026–27",
        officialPlacementSource: "admin_verified", status: "pending"
      },
      {
        requestId: `advreq_cf_${tag}`, studentId: stuConflictId, studentUsername: stuConflictUser,
        currentCourseYear: "1st Year", currentSemester: "1st Semester", currentDivision: "Div B", currentAcademicYear: "2026–27",
        requestedCourseYear: "1st Year", requestedNextSemester: "2nd Semester", targetAcademicYear: "2026–27",
        officialPlacementSource: "admin_verified", status: "pending"
      }
    ]);

    // 2. Spawn isolated server.js on dynamic free port
    const port = await getFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    process.env.CORS_ORIGINS = baseUrl;

    serverProc = spawn(process.execPath, ["server.js"], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        NODE_ENV: "test",
        PORT: String(port),
        MONGODB_URI: mongoUri,
        CAMPUSSPHERE_SKIP_STARTUP: "0",
        SESSION_SECRET: sessionSecret,
        CORS_ORIGINS: baseUrl,
        HEAD_ADMIN_USERNAMES: process.env.HEAD_ADMIN_USERNAMES
      },
      stdio: "pipe"
    });
    await waitForServer(baseUrl);

    // =========================================================================
    // Suite A: Dedicated Head Admin Login
    // =========================================================================
    console.log("--- Suite A: Dedicated Head Admin Login ---");

    const loginPage = await request(baseUrl, "GET", "/head-admin/login");
    const loginHtmlPage = await request(baseUrl, "GET", "/head-admin/login.html");
    check(
      loginPage.status === 200 &&
        loginHtmlPage.status === 200 &&
        String(loginPage.headers["cache-control"] || "").includes("no-store") &&
        loginPage.text.includes("haLoginForm"),
      "A1: /head-admin/login and /head-admin/login.html return 200 with no-store cache headers"
    );

    const sharedAdminLogin = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: regAdminUser,
      password: syntheticPwd
    });
    const regAdminCookie = extractSessionCookie(sharedAdminLogin.headers);
    const regAdminToken = sharedAdminLogin.json && sharedAdminLogin.json.token;
    check(
      sharedAdminLogin.status === 200 &&
        sharedAdminLogin.json &&
        sharedAdminLogin.json.success === true &&
        sharedAdminLogin.json.user &&
        sharedAdminLogin.json.user.isHeadAdmin === false &&
        Boolean(regAdminCookie),
      "A2: Shared login without portal flag stays compatible for Regular Admin"
    );

    const sessionsBeforeDenied = await AuthSession.countDocuments({});

    const regAsHa = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: regAdminUser,
      password: syntheticPwd,
      portal: "head_admin"
    });
    check(
      regAsHa.status === 403 &&
        regAsHa.json &&
        regAsHa.json.code === "HEAD_ADMIN_REQUIRED" &&
        !extractSessionCookie(regAsHa.headers) &&
        !(regAsHa.json && regAsHa.json.token),
      "A3: Regular Admin with portal='head_admin' rejected with 403 HEAD_ADMIN_REQUIRED and no cookie/token"
    );

    const inactiveAsHa = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: headInactiveUser,
      password: syntheticPwd,
      portal: "head_admin"
    });
    check(
      inactiveAsHa.status === 403 &&
        inactiveAsHa.json &&
        inactiveAsHa.json.code === "ACCOUNT_INACTIVE" &&
        !extractSessionCookie(inactiveAsHa.headers),
      "A4: Inactive designated Head Admin rejected with 403 ACCOUNT_INACTIVE and no cookie"
    );

    const studentAsHa = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "student",
      username: stuEligibleUser,
      password: syntheticPwd,
      portal: "head_admin"
    });
    const facultyAsHa = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "faculty",
      username: facUser,
      password: syntheticPwd,
      portal: "head_admin"
    });
    check(
      studentAsHa.status === 403 &&
        studentAsHa.json.code === "HEAD_ADMIN_REQUIRED" &&
        !extractSessionCookie(studentAsHa.headers) &&
        facultyAsHa.status === 403 &&
        facultyAsHa.json.code === "HEAD_ADMIN_REQUIRED" &&
        !extractSessionCookie(facultyAsHa.headers),
      "A5: Non-admin roles (student/faculty) with portal='head_admin' rejected 403 HEAD_ADMIN_REQUIRED"
    );

    const badUserRes = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: `nonexistent_${tag}`,
      password: wrongPwd,
      portal: "head_admin"
    });
    const badPwdRes = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: headUser,
      password: wrongPwd,
      portal: "head_admin"
    });
    check(
      badUserRes.status === 401 &&
        badPwdRes.status === 401 &&
        badUserRes.json.message === badPwdRes.json.message &&
        !extractSessionCookie(badUserRes.headers) &&
        !extractSessionCookie(badPwdRes.headers),
      "A6: Invalid username and wrong password return identical 401 response (no account enumeration)"
    );

    const nonStringPortal = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: headUser,
      password: syntheticPwd,
      portal: 123
    });
    const operatorPortal = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: { $ne: "" },
      password: syntheticPwd,
      portal: "head_admin"
    });
    check(
      nonStringPortal.status === 400 && operatorPortal.status === 400,
      "A7: Non-string portal and MongoDB operator injection rejected with 400"
    );

    const sessionsAfterDenied = await AuthSession.countDocuments({});
    check(
      sessionsAfterDenied === sessionsBeforeDenied,
      "A8: All rejected Head Admin login attempts created zero AuthSession records"
    );

    const headLogin = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin",
      username: headUser,
      password: syntheticPwd,
      portal: "head_admin"
    });
    const headCookie = extractSessionCookie(headLogin.headers);
    const headCookieHash = headCookie
      ? crypto.createHash("sha256").update(headCookie.value).digest("hex")
      : "";
    const storedHeadSession = headCookieHash
      ? await AuthSession.findOne({ sessionIdHash: headCookieHash }).lean()
      : null;
    check(
      headLogin.status === 200 &&
        headLogin.json &&
        headLogin.json.success === true &&
        headLogin.json.user.isHeadAdmin === true &&
        Boolean(headCookie) &&
        headCookie.raw.toLowerCase().includes("httponly") &&
        headCookie.raw.toLowerCase().includes("samesite=lax") &&
        Boolean(storedHeadSession) &&
        storedHeadSession.username === headUser &&
        !JSON.stringify(storedHeadSession).includes(headCookie.value),
      "A9: Valid Head Admin login issues existing HttpOnly SameSite=Lax cs_session hashed in AuthSession"
    );

    // =========================================================================
    // Suite B: Protected Portal Routes
    // =========================================================================
    console.log("\n--- Suite B: Protected Portal Routes ---");

    const htmlNoAuth = await request(baseUrl, "GET", "/head-admin");
    const htmlSlashNoAuth = await request(baseUrl, "GET", "/head-admin/");
    check(
      htmlNoAuth.status === 302 &&
        htmlNoAuth.headers.location === "/head-admin/login" &&
        htmlSlashNoAuth.status === 302 &&
        htmlSlashNoAuth.headers.location === "/head-admin/login" &&
        hasNoStoreHeaders(htmlNoAuth.headers),
      "B1: Unauthenticated GET /head-admin and /head-admin/ redirect 302 to /head-admin/login with no-store"
    );

    const cssNoAuth = await request(baseUrl, "GET", "/head-admin/head-admin.css");
    const jsNoAuth = await request(baseUrl, "GET", "/head-admin/head-admin.js");
    check(
      cssNoAuth.status === 401 &&
        jsNoAuth.status === 401 &&
        hasNoStoreHeaders(cssNoAuth.headers) &&
        hasNoStoreHeaders(jsNoAuth.headers),
      "B2: Unauthenticated protected CSS/JS assets rejected with 401 and no-store"
    );

    const regHtml = await request(baseUrl, "GET", "/head-admin", { Cookie: regAdminCookie.pair });
    const regHtmlSlash = await request(baseUrl, "GET", "/head-admin/", { Cookie: regAdminCookie.pair });
    const regCss = await request(baseUrl, "GET", "/head-admin/head-admin.css", { Cookie: regAdminCookie.pair });
    const regJs = await request(baseUrl, "GET", "/head-admin/head-admin.js", { Cookie: regAdminCookie.pair });
    check(
      regHtml.status === 403 &&
        regHtmlSlash.status === 403 &&
        regCss.status === 403 &&
        regJs.status === 403 &&
        regCss.json &&
        regCss.json.code === "HEAD_ADMIN_REQUIRED" &&
        regJs.json &&
        regJs.json.code === "HEAD_ADMIN_REQUIRED" &&
        !regHtml.text.includes("haModuleMount"),
      "B3: Regular Admin session denied 403 across all 4 protected portal routes"
    );

    const headHtml = await request(baseUrl, "GET", "/head-admin", { Cookie: headCookie.pair });
    const headHtmlSlash = await request(baseUrl, "GET", "/head-admin/", { Cookie: headCookie.pair });
    const headCss = await request(baseUrl, "GET", "/head-admin/head-admin.css", { Cookie: headCookie.pair });
    const headJs = await request(baseUrl, "GET", "/head-admin/head-admin.js", { Cookie: headCookie.pair });
    check(
      headHtml.status === 200 &&
        headHtmlSlash.status === 200 &&
        headCss.status === 200 &&
        headJs.status === 200 &&
        String(headHtml.headers["content-type"] || "").includes("text/html") &&
        String(headCss.headers["content-type"] || "").includes("text/css") &&
        String(headJs.headers["content-type"] || "").includes("javascript") &&
        hasNoStoreHeaders(headHtml.headers) &&
        hasNoStoreHeaders(headHtmlSlash.headers) &&
        hasNoStoreHeaders(headCss.headers) &&
        hasNoStoreHeaders(headJs.headers) &&
        headHtml.text.includes("haModuleMount") &&
        headCss.text.includes(".hap-shell") &&
        headJs.text.includes("verifySession"),
      "B4: Active Head Admin session receives 200 + strict Content-Type + no-store headers on all 4 routes"
    );

    // Inactive Head Admin session (create direct AuthSession for suspended designated Head Admin)
    const inactiveRawTok = crypto.randomBytes(32).toString("base64url");
    await AuthSession.create({
      sessionIdHash: crypto.createHash("sha256").update(inactiveRawTok).digest("hex"),
      userId: `id_hi_${tag}`,
      username: headInactiveUser,
      role: "admin",
      tokenVersion: 0,
      expiresAt: new Date(Date.now() + 3600 * 1000)
    });
    const inactiveHtml = await request(baseUrl, "GET", "/head-admin", { Cookie: `cs_session=${inactiveRawTok}` });
    const inactiveJs = await request(baseUrl, "GET", "/head-admin/head-admin.js", { Cookie: `cs_session=${inactiveRawTok}` });
    check(
      (inactiveHtml.status === 401 || inactiveHtml.status === 403) &&
        (inactiveJs.status === 401 || inactiveJs.status === 403) &&
        !inactiveHtml.text.includes("haModuleMount"),
      "B5: Inactive designated Head Admin session is blocked from protected HTML and JS"
    );

    // Invalid cookie
    const invalidCookieRes = await request(baseUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: `cs_session=${crypto.randomBytes(32).toString("base64url")}`
    });
    // Expired AuthSession
    const expiredRawTok = crypto.randomBytes(32).toString("base64url");
    await AuthSession.create({
      sessionIdHash: crypto.createHash("sha256").update(expiredRawTok).digest("hex"),
      userId: `id_ha_${tag}`,
      username: headUser,
      role: "admin",
      tokenVersion: 0,
      expiresAt: new Date(Date.now() - 60 * 1000)
    });
    const expiredRes = await request(baseUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: `cs_session=${expiredRawTok}`
    });
    // Revoked session via logout
    const revLogin = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin", username: headUser, password: syntheticPwd, portal: "head_admin"
    });
    const revCookie = extractSessionCookie(revLogin.headers);
    await request(baseUrl, "POST", "/api/auth/logout", { Cookie: revCookie.pair, Origin: baseUrl });
    const revokedRes = await request(baseUrl, "GET", "/head-admin/head-admin.js", { Cookie: revCookie.pair });
    check(
      invalidCookieRes.status === 401 &&
        expiredRes.status === 401 &&
        revokedRes.status === 401,
      "B6: Invalid, expired, and logged-out/revoked sessions are rejected 401 on protected assets"
    );

    // Unknown /head-admin/* paths return 404 JSON (never public SPA)
    const unk1 = await request(baseUrl, "GET", "/head-admin/nonexistent", { Cookie: headCookie.pair });
    const unk2 = await request(baseUrl, "GET", "/head-admin/secret.txt");
    const unk3 = await request(baseUrl, "GET", "/head-admin/nested/route");
    check(
      unk1.status === 404 &&
        unk2.status === 404 &&
        unk3.status === 404 &&
        hasNoStoreHeaders(unk1.headers) &&
        !unk1.text.includes("publicHome") &&
        !unk2.text.includes("<!DOCTYPE html>"),
      "B7: Unknown /head-admin/* paths return 404 JSON with no-store (never SPA fallback)"
    );

    // =========================================================================
    // Suite C: Server-Side Authorization Boundaries
    // =========================================================================
    console.log("\n--- Suite C: Server-Side Authorization Boundaries ---");

    const stuLogin = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "student", username: stuEligibleUser, password: syntheticPwd
    });
    const stuCookie = extractSessionCookie(stuLogin.headers);
    const facLogin = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "faculty", username: facUser, password: syntheticPwd
    });
    const facCookie = extractSessionCookie(facLogin.headers);

    const spoofedRegAdmin = await request(baseUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: regAdminCookie.pair,
      "X-Head-Admin": "true",
      "X-Role": "admin"
    });
    const spoofedStudent = await request(baseUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: stuCookie.pair,
      "X-Head-Admin": "true"
    });
    const spoofedFaculty = await request(baseUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: facCookie.pair
    });
    check(
      spoofedRegAdmin.status === 403 &&
        spoofedStudent.status === 403 &&
        spoofedFaculty.status === 403,
      "C1: Client-supplied headers cannot bypass Head Admin authorization for regular admin/student/faculty"
    );

    const regPendingApi = await request(baseUrl, "GET", "/api/admin/progression/requests/pending", {
      Authorization: `Bearer ${regAdminToken}`
    });
    const regPreviewApi = await request(baseUrl, "POST", "/api/admin/progression/batches/preview", {
      Authorization: `Bearer ${regAdminToken}`,
      Origin: baseUrl
    }, { sourceSemester: "1st Semester" });
    check(
      regPendingApi.status === 403 && regPreviewApi.status === 403,
      "C2: Regular Admin Bearer token blocked 403 on Head Admin progression APIs"
    );

    const stuSessionRes = await request(baseUrl, "GET", "/api/auth/session", { Cookie: stuCookie.pair });
    const facSessionRes = await request(baseUrl, "GET", "/api/auth/session", { Cookie: facCookie.pair });
    const regSessionRes = await request(baseUrl, "GET", "/api/auth/session", { Cookie: regAdminCookie.pair });
    const headSessionRes = await request(baseUrl, "GET", "/api/auth/session", { Cookie: headCookie.pair });
    check(
      stuSessionRes.json.isHeadAdmin === false &&
        facSessionRes.json.isHeadAdmin === false &&
        regSessionRes.json.isHeadAdmin === false &&
        headSessionRes.json.isHeadAdmin === true &&
        headSessionRes.json.authenticated === true,
      "C3: /api/auth/session authoritatively reports isHeadAdmin=true strictly for designated active Head Admin"
    );

    // =========================================================================
    // Suite D: Frontend Security Invariants [STATIC]
    // =========================================================================
    console.log("\n--- Suite D: Frontend Security Invariants [STATIC] ---");

    const haHtmlFile = fs.readFileSync(path.join(REPO_ROOT, "protected/head-admin/index.html"), "utf8");
    const haJsFile = fs.readFileSync(path.join(REPO_ROOT, "protected/head-admin/head-admin.js"), "utf8");
    const loginHtmlFile = fs.readFileSync(path.join(REPO_ROOT, "public/head-admin-login.html"), "utf8");
    const loginJsFile = fs.readFileSync(path.join(REPO_ROOT, "public/js/head-admin-login.js"), "utf8");
    const swFile = fs.readFileSync(path.join(REPO_ROOT, "public/service-worker.js"), "utf8");

    check(
      !/<script[^>]+script\.js/i.test(haHtmlFile) && !/<script[^>]+script\.js/i.test(loginHtmlFile),
      "D1 [STATIC]: Neither Head Admin portal nor login loads public/script.js"
    );
    check(
      !/\b(?:localStorage|sessionStorage)\.setItem\b/.test(haJsFile) &&
        !/\b(?:localStorage|sessionStorage)\.setItem\b/.test(loginJsFile),
      "D2 [STATIC]: Zero tokens or session IDs written to localStorage/sessionStorage"
    );
    check(
      !/(?:\.innerHTML|\.outerHTML)\s*=|insertAdjacentHTML/i.test(haJsFile) &&
        !/(?:\.innerHTML|\.outerHTML)\s*=|insertAdjacentHTML/i.test(loginJsFile),
      "D3 [STATIC]: Zero innerHTML/outerHTML/insertAdjacentHTML sinks in Head Admin scripts"
    );
    check(
      haJsFile.includes("document.createElement") && haJsFile.includes("textContent"),
      "D4 [STATIC]: Head Admin portal renders dynamic data via safe DOM APIs and textContent"
    );
    const inlineScriptMatches = loginHtmlFile.match(/<script\b(?![^>]*\bsrc=)[^>]*>/gi) || [];
    check(
      inlineScriptMatches.length === 0 &&
        !loginHtmlFile.includes(headUser) &&
        !loginJsFile.includes("HEAD_ADMIN_USERNAMES"),
      "D5 [STATIC]: Head Admin login page has zero inline scripts and never exposes Head Admin allowlist"
    );
    check(
      haJsFile.includes("/api/auth/session") &&
        loginJsFile.includes("/api/auth/session") &&
        haJsFile.includes('credentials: "include"') &&
        loginJsFile.includes('credentials: "include"'),
      "D6 [STATIC]: Both portal and login preserve server-verified /api/auth/session restoration with cookies"
    );
    check(
      fs.existsSync(path.join(REPO_ROOT, "protected/head-admin/index.html")) &&
        !fs.existsSync(path.join(REPO_ROOT, "public/head-admin")) &&
        swFile.includes("/head-admin"),
      "D7 [STATIC]: Protected portal resides outside public/ and Service Worker excludes /head-admin"
    );

    // =========================================================================
    // Suite E: Existing Module API Integration & Safety Invariants (All 7)
    // =========================================================================
    console.log("\n--- Suite E: Existing Module API Integration & Safety Invariants ---");

    const headAuthHeaders = { Cookie: headCookie.pair, Origin: baseUrl };

    // Module 1: Overview endpoints
    const [ovPend, ovBatch, ovYears, ovUsers, ovGrad, ovDiag] = await Promise.all([
      request(baseUrl, "GET", "/api/admin/progression/requests/pending", headAuthHeaders),
      request(baseUrl, "GET", "/api/admin/progression/batches?limit=5", headAuthHeaders),
      request(baseUrl, "GET", "/api/academic-years", headAuthHeaders),
      request(baseUrl, "GET", "/api/users/public?status=all", headAuthHeaders),
      request(baseUrl, "GET", "/api/users/public?status=graduated", headAuthHeaders),
      request(baseUrl, "GET", "/api/admin/diagnostics/database", headAuthHeaders)
    ]);
    check(
      ovPend.status === 200 &&
        ovBatch.status === 200 &&
        ovYears.status === 200 &&
        ovUsers.status === 200 &&
        ovGrad.status === 200 &&
        ovDiag.status === 200 &&
        !JSON.stringify(ovUsers.json).includes("passwordHash"),
      "E1: Overview composes all 6 live verified endpoints (200) without leaking passwordHash"
    );

    // Module 2: Advancement preview must execute ZERO DB writes
    const countsBeforePreview = await countPortalCollections();
    const previewRes = await request(baseUrl, "POST", "/api/admin/progression/batches/preview", headAuthHeaders, {
      sourceSemester: "1st Semester",
      targetAcademicYear: "2026–27"
    });
    const countsAfterPreview = await countPortalCollections();
    check(
      previewRes.status === 200 &&
        previewRes.json &&
        previewRes.json.preview &&
        previewRes.json.preview.transitionReady === true &&
        previewRes.json.preview.eligibleStudents.length === 1 &&
        previewRes.json.preview.excludedStudents.length === 1 &&
        JSON.stringify(countsBeforePreview) === JSON.stringify(countsAfterPreview),
      "E2: Advancement batch preview succeeds with strictly zero DB writes"
    );

    // Module 2 & 3: Batch execute + idempotency replay + batch history
    const opId = `hap6_exec_${tag}`;
    const execPayload = {
      sourceSemester: "1st Semester",
      targetAcademicYear: "2026–27",
      operationId: opId,
      excludedStudentIds: [],
      expectedEligibleStudentIds: [stuEligibleId]
    };
    const execRes = await request(
      baseUrl,
      "POST",
      "/api/admin/progression/batches/execute",
      { ...headAuthHeaders, "X-Idempotency-Key": opId },
      execPayload
    );
    const batchCountAfterFirst = await ProgressionBatch.countDocuments({ operationId: opId });
    const execReplay = await request(
      baseUrl,
      "POST",
      "/api/admin/progression/batches/execute",
      { ...headAuthHeaders, "X-Idempotency-Key": opId },
      execPayload
    );
    const batchCountAfterReplay = await ProgressionBatch.countDocuments({ operationId: opId });
    const historyRes = await request(baseUrl, "GET", "/api/admin/progression/batches?limit=50", headAuthHeaders);
    check(
      (execRes.status === 200 || execRes.status === 201) &&
        execReplay.status === 200 &&
        execReplay.json.idempotentReplay === true &&
        batchCountAfterFirst === 1 &&
        batchCountAfterReplay === 1 &&
        historyRes.status === 200 &&
        Array.isArray(historyRes.json.items) &&
        historyRes.json.items.length >= 1,
      `E3: Batch execution preserves X-Idempotency-Key / operationId deduplication and appears in history (exec=${execRes.status}:${execRes.json && execRes.json.code}, replay=${execReplay.status}:${execReplay.json && execReplay.json.idempotentReplay}, count=${batchCountAfterFirst}/${batchCountAfterReplay})`
    );

    // Module 4: Placement reconciliation (403 for Regular Admin, 409 CAS mismatch, 200 for Head Admin)
    const regReconcile = await request(
      baseUrl,
      "POST",
      `/api/users/student/${encodeURIComponent(stuConflictUser)}/official-placement/reconcile`,
      { Authorization: `Bearer ${regAdminToken}`, Origin: baseUrl },
      { action: "approve_student_change", reason: "Unauthorized attempt", expectedPlacementState: "student_modified_pending_review" }
    );
    const staleReconcile = await request(
      baseUrl,
      "POST",
      `/api/users/student/${encodeURIComponent(stuConflictUser)}/official-placement/reconcile`,
      headAuthHeaders,
      { action: "approve_student_change", reason: "Stale CAS check", expectedPlacementState: "aligned" }
    );
    const okReconcile = await request(
      baseUrl,
      "POST",
      `/api/users/student/${encodeURIComponent(stuConflictUser)}/official-placement/reconcile`,
      headAuthHeaders,
      { action: "approve_student_change", reason: "HAP-6 verified reconciliation", expectedPlacementState: "student_modified_pending_review" }
    );
    const ledgerAfterReconcile = await StudentLifecycleLedger.countDocuments({ studentUsername: stuConflictUser });
    check(
      regReconcile.status === 403 &&
        staleReconcile.status === 409 &&
        okReconcile.status === 200 &&
        ledgerAfterReconcile >= 1,
      "E4: Placement reconciliation blocks Regular Admin (403), enforces CAS state (409), and logs ledger (200)"
    );

    // Module 5: Graduation correction (403 Regular Admin, 200 Head Admin)
    const regGradCorr = await request(
      baseUrl,
      "POST",
      `/api/users/student/${encodeURIComponent(stuGradUser)}/graduation-correction`,
      { Authorization: `Bearer ${regAdminToken}`, Origin: baseUrl },
      { confirmCorrection: true, reason: "Unauthorized correction" }
    );
    const okGradCorr = await request(
      baseUrl,
      "POST",
      `/api/users/student/${encodeURIComponent(stuGradUser)}/graduation-correction`,
      headAuthHeaders,
      { confirmCorrection: true, reason: "HAP-6 graduation correction check" }
    );
    const restoredStudent = await User.findOne({ username: stuGradUser }).lean();
    check(
      regGradCorr.status === 403 &&
        okGradCorr.status === 200 &&
        restoredStudent &&
        restoredStudent.status === "active",
      `E5: Graduation correction blocks Regular Admin (403) and restores student to active for Head Admin (200) (reg=${regGradCorr.status}, ok=${okGradCorr.status}:${okGradCorr.json && okGradCorr.json.code}:${okGradCorr.json && okGradCorr.json.message}, status=${restoredStudent && restoredStudent.status})`
    );

    // Module 6: Admin account creation must NOT grant Head Admin promotion from client payload
    const createAdmRes = await request(baseUrl, "POST", "/api/users", headAuthHeaders, {
      role: "admin",
      name: "Synthetic Created Admin",
      username: newAdminUser,
      email: `${newAdminUser}@example.invalid`,
      password: syntheticPwd,
      isHeadAdmin: true
    });
    const createdAdmDoc = await User.findOne({ username: newAdminUser }).lean();
    const newAdmLoginHa = await request(baseUrl, "POST", "/api/auth/login", {}, {
      role: "admin", username: newAdminUser, password: syntheticPwd, portal: "head_admin"
    });
    check(
      (createAdmRes.status === 200 || createAdmRes.status === 201) &&
        Boolean(createdAdmDoc) &&
        newAdmLoginHa.status === 403 &&
        newAdmLoginHa.json.code === "HEAD_ADMIN_REQUIRED",
      "E6: Creating an admin with client-supplied isHeadAdmin=true never grants Head Admin privilege"
    );

    // Module 7: Academic Years existing authorized APIs
    const yrDoc = await AcademicYear.findOne({ yearCode: "2027–28" }).lean();
    const yrNoAuth = await request(baseUrl, "PATCH", `/api/academic-years/${yrDoc._id}/activate`, {}, {});
    const yrStuForbidden = await request(
      baseUrl,
      "PATCH",
      `/api/academic-years/${yrDoc._id}/activate`,
      { Cookie: stuCookie.pair, Origin: baseUrl },
      {}
    );
    const yrHeadOk = await request(
      baseUrl,
      "PATCH",
      `/api/academic-years/${yrDoc._id}/activate`,
      headAuthHeaders,
      {}
    );
    check(
      yrNoAuth.status === 401 && yrStuForbidden.status === 403 && yrHeadOk.status === 200,
      "E7: Academic year activation enforces auth (401/403) and succeeds for active Head Admin (200)"
    );

    // [STATIC] Frontend references all 7 modules' existing API paths
    const requiredFrontendPaths = [
      "/api/admin/progression/requests/pending",
      "/api/admin/progression/batches/preview",
      "/api/admin/progression/batches/execute",
      "/api/admin/progression/batches?limit=50",
      "/official-placement/reconcile",
      "/graduation-correction",
      "/api/users",
      "/api/academic-years",
      "/api/admin/diagnostics/database",
      "X-Idempotency-Key",
      "expectedPlacementState"
    ];
    check(
      requiredFrontendPaths.every((p) => haJsFile.includes(p)),
      "E8 [STATIC]: head-admin.js integrates all 7 modules using verified APIs, idempotency key, and CAS state"
    );

    // =========================================================================
    // Suite F: Session & Error Handling (404, 429, 500, 503, [STATIC] Network)
    // =========================================================================
    console.log("\n--- Suite F: Session & Error Handling ---");

    const missingBatch = await request(
      baseUrl,
      "GET",
      `/api/admin/progression/batches/missing_batch_${tag}`,
      headAuthHeaders
    );
    check(missingBatch.status === 404, "F1: Unknown progression batch ID returns HTTP 404");

    // 429 throttle check (5 failures -> 6th throttled with Retry-After)
    let throttledRes = null;
    for (let i = 0; i < 6; i++) {
      throttledRes = await request(baseUrl, "POST", "/api/auth/login", {}, {
        role: "admin", username: throttleUser, password: wrongPwd, portal: "head_admin"
      });
    }
    check(
      throttledRes && throttledRes.status === 429 && Boolean(throttledRes.headers["retry-after"]),
      "F2: Repeated failed Head Admin login attempts trigger HTTP 429 with Retry-After header"
    );

    // In-process server for deterministic 500, mid-request 503, disconnected 503, and empty allowlist
    process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
    process.env.HEAD_ADMIN_USERNAMES = "";
    app = require("../server");
    inProcServer = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const inProcPort = inProcServer.address().port;
    const inProcUrl = `http://127.0.0.1:${inProcPort}`;

    // Empty allowlist fail-closed check (note: placementService reads env dynamically)
    const emptyAllowRes = await request(inProcUrl, "GET", "/head-admin/head-admin.js", {
      Cookie: headCookie.pair
    });
    check(
      emptyAllowRes.status === 403 && emptyAllowRes.json && emptyAllowRes.json.code === "HEAD_ADMIN_REQUIRED",
      "F3: Empty HEAD_ADMIN_USERNAMES allowlist fails closed (403) even for active admin session"
    );
    process.env.HEAD_ADMIN_USERNAMES = `${headUser}, ${headInactiveUser.toUpperCase()}`;

    // HTTP 500 generic error (no stack trace or internal error leak)
    User.findOne = async () => {
      throw new Error("synthetic_internal_secret_boom");
    };
    const err500Res = await request(inProcUrl, "POST", "/api/auth/login", {}, {
      role: "admin", username: headUser, password: syntheticPwd, portal: "head_admin"
    });
    User.findOne = origUserFindOne;
    check(
      err500Res.status === 500 &&
        !err500Res.text.includes("synthetic_internal_secret_boom") &&
        !err500Res.text.includes("at ") &&
        !extractSessionCookie(err500Res.headers),
      "F4: Unexpected login error returns generic 500 without leaking internal error text, stack, or cookie"
    );

    // Mid-request MongoNetworkError 503 (readyState === 1) must preserve cookie
    AuthSession.findOne = () => ({
      lean: async () => {
        const err = new Error("synthetic socket reset");
        err.name = "MongoNetworkError";
        throw err;
      }
    });
    const mid503Html = await request(inProcUrl, "GET", "/head-admin", { Cookie: headCookie.pair });
    const mid503Js = await request(inProcUrl, "GET", "/head-admin/head-admin.js", { Cookie: headCookie.pair });
    const mid503Sess = await request(inProcUrl, "GET", "/api/auth/session", { Cookie: headCookie.pair });
    AuthSession.findOne = origAuthSessionFindOne;
    check(
      mid503Html.status === 503 &&
        mid503Js.status === 503 &&
        mid503Sess.status === 503 &&
        !mid503Html.headers["set-cookie"] &&
        !mid503Js.headers["set-cookie"] &&
        !mid503Sess.headers["set-cookie"] &&
        !mid503Js.text.includes("synthetic socket reset"),
      "F5: Mid-request MongoNetworkError returns 503 on protected routes and /api/auth/session without clearing cookie"
    );

    // Disconnected MongoDB 503 across all 4 protected routes + /api/auth/session
    await mongoose.disconnect();
    const dHtml = await request(inProcUrl, "GET", "/head-admin", { Cookie: headCookie.pair });
    const dHtmlSlash = await request(inProcUrl, "GET", "/head-admin/", { Cookie: headCookie.pair });
    const dCss = await request(inProcUrl, "GET", "/head-admin/head-admin.css", { Cookie: headCookie.pair });
    const dJs = await request(inProcUrl, "GET", "/head-admin/head-admin.js", { Cookie: headCookie.pair });
    const dSess = await request(inProcUrl, "GET", "/api/auth/session", { Cookie: headCookie.pair });
    check(
      dHtml.status === 503 &&
        dHtmlSlash.status === 503 &&
        dCss.status === 503 &&
        dJs.status === 503 &&
        dSess.status === 503 &&
        hasNoStoreHeaders(dHtml.headers) &&
        hasNoStoreHeaders(dJs.headers) &&
        !dHtml.headers["set-cookie"] &&
        !dHtmlSlash.headers["set-cookie"] &&
        !dCss.headers["set-cookie"] &&
        !dJs.headers["set-cookie"] &&
        !dSess.headers["set-cookie"],
      "F6: Disconnected DB fails closed with 503 + no-store across all 4 protected routes and session API without clearing cookie"
    );

    // [STATIC] Frontend network error & 503 preservation checks
    check(
      haJsFile.includes("catch (_)") &&
        haJsFile.includes("networkError: true") &&
        haJsFile.includes("res.status === 503") &&
        haJsFile.includes("Your session has not been cleared") &&
        loginJsFile.includes("response.status === 503"),
      "F7 [STATIC]: Portal and login frontend handle network failures and HTTP 503 without clearing sessions"
    );

    console.log("\n=================================================================");
    console.log(`HAP-6 HEAD ADMIN PORTAL RESULTS: ${passed} / ${total} passed.`);
    console.log("=================================================================\n");

    if (passed !== total) {
      process.exitCode = 1;
    }
  } finally {
    User.findOne = origUserFindOne;
    AuthSession.findOne = origAuthSessionFindOne;

    if (inProcServer) {
      await new Promise((resolve) => inProcServer.close(resolve));
    }
    if (serverProc) {
      try {
        serverProc.kill();
      } catch (_) {}
      await sleep(250);
    }
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    } catch (_) {}
    if (replSet) {
      try {
        await replSet.stop();
      } catch (_) {}
    }

    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

run().catch((err) => {
  console.error("FATAL HAP-6 TEST ERROR:", err);
  process.exit(1);
});
