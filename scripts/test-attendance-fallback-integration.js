/**
 * scripts/test-attendance-fallback-integration.js
 *
 * CampusSphere — Phase 8, Section 3.3.3.19 (Round 3.21)
 * Real MongoMemoryServer & Live HTTP Integration Suite: GET /api/attendance Fallback Isolation
 *
 * Isolation & safety guarantees:
 * - Provisions a disposable local MongoMemoryServer DB (`campussphere_att_fallback_integ_test`) on 127.0.0.1.
 * - Rejects any non-loopback, Atlas, mongodb.net, or mismatched DB URI before requiring server.js.
 * - Pre-seeds a baseline guard admin before requiring server.js to prevent database.json auto-migration.
 * - Provisions and validates an owned temporary UPLOAD_DIR strictly inside os.tmpdir().
 * - Sets NODE_ENV='test', test-only SESSION_SECRET (>= 32 chars), and PORT='0' on 127.0.0.1.
 * - Executes single-flight bounded cleanup in try/finally + 60s watchdog.
 * - Covers approved scenarios S1–S12 without modifying server.js or existing files.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const assert = require("assert");
const { promisify } = require("util");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const TEST_HOST = "127.0.0.1";
const TEST_DB_NAME = "campussphere_att_fallback_integ_test";
const TEST_SESSION_SECRET = "campussphere_round3_21_att_fallback_integ_secret_32ch!";
const WATCHDOG_TIMEOUT_MS = 60000;
const scryptAsync = promisify(crypto.scrypt);

// Apply defensive test-only environment overrides strictly BEFORE requiring server.js.
// Existing caller MONGOMS_* binary/cache vars remain preserved.
process.env.NODE_ENV = "test";
process.env.PORT = "0";
process.env.SESSION_SECRET = TEST_SESSION_SECRET;
process.env.TRUST_PROXY = "0";
process.env.CORS_ORIGINS = "http://127.0.0.1,http://localhost";
process.env.SYLLABUS_MAX_FILE_SIZE_MB = "100";
process.env.RATE_LIMIT_LOGIN_MAX = "100";
process.env.RATE_LIMIT_REGISTER_MAX = "100";
process.env.RATE_LIMIT_EXPENSIVE_MAX = "200";
process.env.RATE_LIMIT_MAX = "2000";
process.env.RATE_LIMIT_WINDOW_MS = "900000";
process.env.VAPID_PUBLIC_KEY = "";
process.env.VAPID_PRIVATE_KEY = "";
process.env.VAPID_SUBJECT = "";
process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "";
process.env.ADMIN_BOOTSTRAP_USERNAME = "";
process.env.ADMIN_BOOTSTRAP_EMAIL = "";

let mongodInstance = null;
let capturedHttpServer = null;
let boundPort = 0;
let createdUploadDir = null;
let verifiedUploadDir = null;
let shutdownPromise = null;
let isShuttingDown = false;
let abortRequested = false;
let abortReason = null;
let watchdogTimer = null;
let harnessError = null;
const originalListen = http.Server.prototype.listen;
const scenarioResults = [];

function validateOwnedTempDir(targetPath) {
  if (!targetPath || typeof targetPath !== "string") {
    throw new Error("Temporary upload directory path is missing.");
  }
  const lstat = fs.lstatSync(targetPath);
  if (lstat.isSymbolicLink()) {
    throw new Error("Refusing symlinked temporary upload directory.");
  }
  if (!lstat.isDirectory()) {
    throw new Error("Temporary upload path is not a directory.");
  }
  const resolvedTarget = fs.realpathSync(targetPath);
  const resolvedTmpRoot = fs.realpathSync(os.tmpdir());
  const resolvedProjectRoot = fs.realpathSync(PROJECT_ROOT);
  const resolvedProjectUploads = path.join(resolvedProjectRoot, "uploads");

  const tmpRootPrefix = resolvedTmpRoot.endsWith(path.sep) ? resolvedTmpRoot : `${resolvedTmpRoot}${path.sep}`;
  const projectPrefix = resolvedProjectRoot.endsWith(path.sep) ? resolvedProjectRoot : `${resolvedProjectRoot}${path.sep}`;

  if (resolvedTarget === resolvedTmpRoot || !resolvedTarget.startsWith(tmpRootPrefix)) {
    throw new Error("Temporary upload directory must reside strictly inside os.tmpdir().");
  }
  if (
    resolvedTarget === resolvedProjectRoot ||
    resolvedTarget.startsWith(projectPrefix) ||
    resolvedTarget === resolvedProjectUploads ||
    resolvedTarget.startsWith(`${resolvedProjectUploads}${path.sep}`)
  ) {
    throw new Error("Temporary upload directory must remain strictly outside PROJECT_ROOT.");
  }
  return resolvedTarget;
}

// Capture the Express HTTP listener and enforce loopback 127.0.0.1 binding
http.Server.prototype.listen = function (...args) {
  capturedHttpServer = this;
  if (typeof args[0] === "number" || (typeof args[0] === "string" && /^\d+$/.test(args[0]))) {
    const requestedPort = Number(args[0]);
    let cb = null;
    for (let i = 1; i < args.length; i++) {
      if (typeof args[i] === "function") {
        cb = args[i];
        break;
      }
    }
    return originalListen.call(this, requestedPort, TEST_HOST, cb);
  }
  return originalListen.apply(this, args);
};

function checkAbort() {
  if (abortRequested || isShuttingDown) {
    throw new Error(abortReason || "Integration suite aborted by shutdown controller.");
  }
}

function recordScenario(id, description, fn) {
  return Promise.resolve()
    .then(() => {
      checkAbort();
      return fn();
    })
    .then(() => {
      scenarioResults.push({ id, description, passed: true, error: null });
      console.log(`  [PASS] [${id}] ${description}`);
    })
    .catch((err) => {
      const msg = err && err.message ? err.message : String(err);
      scenarioResults.push({ id, description, passed: false, error: msg });
      console.error(`  [FAIL] [${id}] ${description} -> ${msg}`);
    });
}

function request(method, reqPath, body = null, token = null) {
  if (isShuttingDown || abortRequested) {
    return Promise.reject(new Error("Request blocked: Shutdown in progress."));
  }
  if (!boundPort) {
    return Promise.reject(new Error("HTTP listener port not bound."));
  }

  return new Promise((resolve, reject) => {
    const payload = body !== null && body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: TEST_HOST,
        port: boundPort,
        path: reqPath,
        method,
        headers: {
          ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        timeout: 5000
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => { raw += chunk; });
        res.on("end", () => {
          let parsed = raw;
          try { parsed = raw ? JSON.parse(raw) : {}; } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`HTTP timeout (5000ms) on ${method} ${reqPath}`));
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function createScryptHash(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${Buffer.from(derived).toString("base64url")}`;
}

async function closeWithBoundedTimeout(operationFn, timeoutMs) {
  let timer;
  let settled = false;
  const opPromise = Promise.resolve().then(operationFn).then(
    () => { settled = true; return "confirmed"; },
    (err) => { settled = true; throw err; }
  );
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => {
      if (!settled) resolve("shutdown_unconfirmed");
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([opPromise, timeoutPromise]);
    clearTimeout(timer);
    return result;
  } catch (err) {
    clearTimeout(timer);
    return `error: ${err.message}`;
  }
}

async function executeShutdown(triggerSource = "normal") {
  if (shutdownPromise) return shutdownPromise;
  isShuttingDown = true;
  abortRequested = true;
  abortReason = abortReason || `Shutdown triggered by ${triggerSource}`;

  shutdownPromise = (async () => {
    console.log(`\n[Shutdown Controller] Cleaning up (trigger: ${triggerSource})...`);
    const report = {
      server: "not_started",
      mongoose: "not_connected",
      mms: "not_started",
      uploads: "not_created",
      allConfirmed: false,
      error: null
    };
    const cleanupErrors = [];

    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }

    if (http.Server.prototype.listen !== originalListen) {
      http.Server.prototype.listen = originalListen;
    }

    // 1. Close only this test's HTTP listener
    if (capturedHttpServer) {
      report.server = "pending";
      try {
        const closePromise = new Promise((resolve) => capturedHttpServer.close(resolve));
        if (typeof capturedHttpServer.closeAllConnections === "function") {
          capturedHttpServer.closeAllConnections();
        }
        const outcome = await closeWithBoundedTimeout(() => closePromise, 4000);
        report.server = outcome === "confirmed" ? "closed" : "failed";
        if (outcome !== "confirmed") cleanupErrors.push(`HTTP server close: ${outcome}`);
      } catch (err) {
        report.server = "failed";
        cleanupErrors.push(`HTTP server close error: ${err.message}`);
      }
      capturedHttpServer = null;
      boundPort = 0;
    }

    // 2. Disconnect only this test's Mongoose connection
    if (mongoose.connection && mongoose.connection.readyState !== 0) {
      report.mongoose = "pending";
      try {
        const outcome = await closeWithBoundedTimeout(() => mongoose.disconnect(), 4000);
        report.mongoose = outcome === "confirmed" ? "disconnected" : "failed";
        if (outcome !== "confirmed") cleanupErrors.push(`Mongoose disconnect: ${outcome}`);
      } catch (err) {
        report.mongoose = "failed";
        cleanupErrors.push(`Mongoose disconnect error: ${err.message}`);
      }
    }

    // 3. Stop only this test's MongoMemoryServer instance
    if (mongodInstance) {
      report.mms = "pending";
      try {
        const outcome = await closeWithBoundedTimeout(() => mongodInstance.stop(), 5000);
        report.mms = outcome === "confirmed" ? "stopped" : "failed";
        if (outcome !== "confirmed") cleanupErrors.push(`MongoMemoryServer stop: ${outcome}`);
      } catch (err) {
        report.mms = "failed";
        cleanupErrors.push(`MongoMemoryServer stop error: ${err.message}`);
      }
      mongodInstance = null;
    }

    // 4. Remove only this test's validated temporary upload directory
    if (createdUploadDir) {
      report.uploads = "pending";
      try {
        if (verifiedUploadDir && createdUploadDir !== verifiedUploadDir) {
          throw new Error("Owned upload directory reference mismatch.");
        }
        const safeDir = validateOwnedTempDir(createdUploadDir);
        const outcome = await closeWithBoundedTimeout(
          () => fs.promises.rm(safeDir, { recursive: true, force: false }),
          4000
        );
        if (outcome === "confirmed" && !fs.existsSync(safeDir)) {
          report.uploads = "cleaned";
        } else {
          report.uploads = "failed";
          cleanupErrors.push(`Temp upload dir cleanup: ${outcome}`);
        }
      } catch (err) {
        report.uploads = "failed";
        cleanupErrors.push(`Temp upload dir cleanup error: ${err.message}`);
      }
      createdUploadDir = null;
      verifiedUploadDir = null;
    }

    report.allConfirmed =
      (report.server === "closed" || report.server === "not_started") &&
      (report.mongoose === "disconnected" || report.mongoose === "not_connected") &&
      (report.mms === "stopped" || report.mms === "not_started") &&
      (report.uploads === "cleaned" || report.uploads === "not_created");

    if (!report.allConfirmed) {
      report.error = cleanupErrors.join("; ");
      if (!harnessError) harnessError = new Error(`Shutdown cleanup failed: ${report.error}`);
      process.exitCode = 1;
    }

    console.log("[Shutdown Controller] Summary:", JSON.stringify(report));
    return report;
  })();

  return shutdownPromise;
}

process.on("SIGINT", async () => {
  harnessError = harnessError || new Error("Interrupted by SIGINT");
  await executeShutdown("SIGINT");
});
process.on("SIGTERM", async () => {
  harnessError = harnessError || new Error("Interrupted by SIGTERM");
  await executeShutdown("SIGTERM");
});
process.on("unhandledRejection", async (err) => {
  console.error("[UnhandledRejection]:", err);
  if (!harnessError) harnessError = err;
  await executeShutdown("unhandledRejection");
});

function validateIsolatedTestUri(uri, expectedPort) {
  if (!uri || typeof uri !== "string") {
    throw new Error("CRITICAL TEST SAFETY VIOLATION: Empty MongoDB URI.");
  }
  if (uri.includes("mongodb.net") || uri.startsWith("mongodb+srv:")) {
    throw new Error("CRITICAL TEST SAFETY VIOLATION: Atlas / SRV URI is forbidden.");
  }
  const parsed = new URL(uri);
  if (parsed.protocol !== "mongodb:") {
    throw new Error(`CRITICAL TEST SAFETY VIOLATION: Unexpected protocol '${parsed.protocol}'.`);
  }
  if (parsed.hostname !== "127.0.0.1") {
    throw new Error(`CRITICAL TEST SAFETY VIOLATION: Host '${parsed.hostname}' must be 127.0.0.1.`);
  }
  if (!expectedPort || parsed.port !== String(expectedPort)) {
    throw new Error(`CRITICAL TEST SAFETY VIOLATION: Port '${parsed.port}' does not match owned instance port '${expectedPort}'.`);
  }
  if (parsed.pathname !== `/${TEST_DB_NAME}`) {
    throw new Error(`CRITICAL TEST SAFETY VIOLATION: Database path '${parsed.pathname}' must equal '/${TEST_DB_NAME}'.`);
  }
}

async function runIntegrationSuite() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND 3.21: REAL-DB ATTENDANCE FALLBACK INTEGRATION SUITE");
  console.log("======================================================================\n");

  // 1. Provision isolated temporary UPLOAD_DIR strictly outside PROJECT_ROOT
  const rawTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "campussphere-att-integ-"));
  createdUploadDir = rawTempDir;
  verifiedUploadDir = validateOwnedTempDir(rawTempDir);
  createdUploadDir = verifiedUploadDir;
  process.env.UPLOAD_DIR = verifiedUploadDir;

  watchdogTimer = setTimeout(async () => {
    console.error("\n[FATAL] Watchdog timeout (60s) reached. Initiating cleanup...");
    harnessError = new Error("Watchdog timeout reached");
    await executeShutdown("watchdog");
  }, WATCHDOG_TIMEOUT_MS);
  if (watchdogTimer.unref) watchdogTimer.unref();

  // 2. Start disposable MongoMemoryServer bound strictly to 127.0.0.1
  const startedInstance = await MongoMemoryServer.create({
    instance: {
      dbName: TEST_DB_NAME,
      ip: TEST_HOST
    }
  });
  if (abortRequested || isShuttingDown) {
    await closeWithBoundedTimeout(() => startedInstance.stop(), 5000);
    checkAbort();
  }
  mongodInstance = startedInstance;

  const ownedPort = mongodInstance.instanceInfo?.port;
  const uri = mongodInstance.getUri(TEST_DB_NAME);
  validateIsolatedTestUri(uri, ownedPort);
  process.env.MONGODB_URI = uri;

  // 3. Connect Mongoose explicitly to disposable DB and verify exact name
  await mongoose.connect(uri, { dbName: TEST_DB_NAME, serverSelectionTimeoutMS: 5000 });
  assert.strictEqual(mongoose.connection.readyState, 1, "Mongoose must be connected");
  assert.strictEqual(mongoose.connection.name, TEST_DB_NAME, "Connected database name must match isolated test DB");
  checkAbort();

  const User = require(path.join(PROJECT_ROOT, "models", "User.js"));
  const AcademicYear = require(path.join(PROJECT_ROOT, "models", "AcademicYear.js"));
  const Attendance = require(path.join(PROJECT_ROOT, "models", "Attendance.js"));
  const AcademicStore = require(path.join(PROJECT_ROOT, "models", "AcademicStore.js"));
  const academicYearService = require(path.join(PROJECT_ROOT, "services", "academicYearService.js"));

  // 4. Pre-seed guard admin user BEFORE requiring server.js so database.json migration does not trigger
  const adminHash = await createScryptHash("AdminInteg@12345");
  await User.create({
    id: "admin_att_integ_01",
    role: "admin",
    name: "Attendance Integration Admin",
    username: "admin_att_integ",
    usernameLower: "admin_att_integ",
    email: "admin_att_integ@campussphere.edu",
    passwordHash: adminHash,
    tokenVersion: 0
  });
  assert.strictEqual(await User.countDocuments(), 1, "Guard admin user count must be 1");

  // Seed AcademicYears (2025–26 completed, 2026–27 active)
  const yr2025 = await AcademicYear.create({
    yearCode: "2025–26",
    title: "Academic Year 2025–26",
    startDate: new Date("2025-06-01T00:00:00Z"),
    endDate: new Date("2026-05-31T23:59:59Z"),
    status: "completed"
  });
  const yr2026 = await AcademicYear.create({
    yearCode: "2026–27",
    title: "Academic Year 2026–27",
    startDate: new Date("2026-06-01T00:00:00Z"),
    endDate: new Date("2027-05-31T23:59:59Z"),
    status: "active"
  });

  // Seed test faculty and students
  const facHash = await createScryptHash("FacultyInteg@123");
  const stuHash = await createScryptHash("StudentInteg@123");

  await User.create([
    {
      id: "fac_att_integ_2026",
      role: "faculty",
      name: "Prof. DBMS 2026",
      username: "fac_2026",
      usernameLower: "fac_2026",
      email: "fac_2026@campussphere.edu",
      passwordHash: facHash,
      tokenVersion: 0,
      facultyAllocations: [
        { academicYear: "2026–27", subject: "dbms", semester: "1st Semester", division: "Div A", status: "active", isActive: true },
        { academicYear: "2026–27", subject: "C Programming", semester: "1st Semester", division: "Div A", status: "active", isActive: true },
        { academicYear: "2026–27", subject: "Python Programming", semester: "3rd Semester", division: "Div B", status: "active", isActive: true }
      ]
    },
    {
      id: "fac_att_integ_2025",
      role: "faculty",
      name: "Prof. DBMS 2025",
      username: "fac_2025",
      usernameLower: "fac_2025",
      email: "fac_2025@campussphere.edu",
      passwordHash: facHash,
      tokenVersion: 0,
      facultyAllocations: [
        { academicYear: "2025–26", subject: "dbms", semester: "1st Semester", division: "Div A", status: "active", isActive: true }
      ]
    },
    {
      id: "stu_att_integ_alice",
      role: "student",
      name: "Alice BCA",
      username: "stu_alice",
      usernameLower: "stu_alice",
      email: "stu_alice@campussphere.edu",
      passwordHash: stuHash,
      tokenVersion: 0,
      courseYear: "1st Year",
      division: "Div A",
      semester: "1st Semester",
      admissionYear: "2025–26",
      academicYear: "2026–27",
      placementState: "aligned",
      officialPlacement: {
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27",
        source: "admin_verified"
      }
    },
    {
      id: "stu_att_integ_bob",
      role: "student",
      name: "Bob BCA",
      username: "stu_bob",
      usernameLower: "stu_bob",
      email: "stu_bob@campussphere.edu",
      passwordHash: stuHash,
      tokenVersion: 0,
      courseYear: "2nd Year",
      division: "Div B",
      semester: "3rd Semester",
      admissionYear: "2025–26",
      academicYear: "2026–27",
      placementState: "aligned",
      officialPlacement: {
        courseYear: "2nd Year",
        semester: "3rd Semester",
        division: "Div B",
        academicYear: "2026–27",
        source: "admin_verified"
      }
    }
  ]);

  // 5. Require server.js and wait for Express readiness on 127.0.0.1:<ephemeral>
  require(path.join(PROJECT_ROOT, "server.js"));
  if (http.Server.prototype.listen !== originalListen) {
    http.Server.prototype.listen = originalListen;
  }
  assert.ok(capturedHttpServer, "server.js must bind an HTTP server");

  await new Promise((resolve, reject) => {
    if (capturedHttpServer.listening) return resolve();
    capturedHttpServer.once("listening", resolve);
    capturedHttpServer.once("error", reject);
  });
  boundPort = capturedHttpServer.address()?.port || 0;
  assert.ok(boundPort > 0, "Captured loopback port must be valid");
  assert.strictEqual(capturedHttpServer.address()?.address, TEST_HOST, "HTTP server must bind strictly to 127.0.0.1");

  let serverReady = false;
  for (let i = 0; i < 40; i++) {
    checkAbort();
    await new Promise((r) => setTimeout(r, 200));
    try {
      const ping = await request("GET", "/api/status");
      if (ping.status === 200 && ping.body?.status === "failed") {
        throw new Error(`Server startup failed: ${JSON.stringify(ping.body)}`);
      }
      if (ping.status === 200 && ping.body?.status === "ready" && ping.body?.ready === true) {
        serverReady = true;
        break;
      }
    } catch (pollErr) {
      if (pollErr.message && pollErr.message.startsWith("Server startup failed:")) throw pollErr;
    }
  }
  assert.strictEqual(serverReady, true, "Express app must report ready on 127.0.0.1");

  // 6. Negotiate genuine auth tokens via /api/auth/login
  async function loginUser(role, username, password) {
    const res = await request("POST", "/api/auth/login", { role, username, password });
    assert.strictEqual(res.status, 200, `Login failed for ${username}: ${JSON.stringify(res.body)}`);
    assert.ok(res.body?.token, `Missing token for ${username}`);
    return res.body.token;
  }

  const adminToken = await loginUser("admin", "admin_att_integ", "AdminInteg@12345");
  const fac2026Token = await loginUser("faculty", "fac_2026", "FacultyInteg@123");
  const fac2025Token = await loginUser("faculty", "fac_2025", "FacultyInteg@123");
  const aliceToken = await loginUser("student", "stu_alice", "StudentInteg@123");

  // Build valid HMAC token format for disallowed guest role test (not permitted through /api/auth/login role gate)
  const guestPayload = Buffer.from(JSON.stringify({
    id: "usr_att_integ_guest",
    role: "guest",
    username: "guest_user",
    tokenVersion: 0,
    exp: Date.now() + 3600000
  })).toString("base64url");
  const guestSig = crypto.createHmac("sha256", TEST_SESSION_SECRET).update(guestPayload).digest("base64url");
  const guestToken = `${guestPayload}.${guestSig}`;

  // Seed rich heterogeneous AcademicStore.dailyAttendance entries inside disposable MongoDB
  const unresolvableOid = new mongoose.Types.ObjectId();
  const dailyAttendanceFixture = [
    {
      id: "store_2026_dbms_valid",
      attendanceId: "store_2026_dbms_valid",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      date: "14-08-26",
      isoDate: "2026-08-14",
      records: { stu_alice: "P", stu_bob: "A" }
    },
    {
      id: "store_2026_oid_match",
      attendanceId: "store_2026_oid_match",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: yr2026._id,
      date: "15-08-26",
      isoDate: "2026-08-15",
      records: { stu_alice: "A", stu_bob: "P" }
    },
    {
      id: "store_2026_populated_match",
      attendanceId: "store_2026_populated_match",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: { _id: yr2026._id, yearCode: "2026–27" },
      date: "16-08-26",
      isoDate: "2026-08-16",
      studentUsername: "stu_alice",
      records: { stu_alice: "P" }
    },
    {
      id: "store_2026_py_divb",
      attendanceId: "store_2026_py_divb",
      subject: "Python Programming",
      division: "Div B",
      semester: "3rd Semester",
      academicYear: "2026–27",
      date: "14-08-26",
      isoDate: "2026-08-14",
      records: { stu_bob: "P" }
    },
    {
      id: "store_2025_dbms_hist",
      attendanceId: "store_2025_dbms_hist",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2025–26",
      academicYearId: yr2025._id,
      date: "14-08-25",
      isoDate: "2025-08-14",
      records: { stu_alice: "A", stu_bob: "P" }
    },
    {
      id: "store_missing_yr",
      attendanceId: "store_missing_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      date: "14-08-26",
      isoDate: "2026-08-14",
      records: { stu_alice: "P", stu_bob: "P" }
    },
    {
      id: "store_null_yr",
      attendanceId: "store_null_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: null,
      date: "15-08-26",
      isoDate: "2026-08-15",
      records: { stu_alice: "A" }
    },
    {
      id: "store_empty_yr",
      attendanceId: "store_empty_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "",
      date: "16-08-26",
      isoDate: "2026-08-16",
      records: { stu_alice: "P" }
    },
    {
      id: "store_ws_yr",
      attendanceId: "store_ws_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "   ",
      date: "17-08-26",
      isoDate: "2026-08-17",
      records: { stu_alice: "P" }
    },
    {
      id: "store_num_yr",
      attendanceId: "store_num_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: 2026,
      isoDate: "2026-08-18",
      records: { stu_alice: "P" }
    },
    {
      id: "store_arr_yr",
      attendanceId: "store_arr_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: ["2026–27"],
      isoDate: "2026-08-19",
      records: { stu_alice: "P" }
    },
    {
      id: "store_bad_fmt_yr",
      attendanceId: "store_bad_fmt_yr",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026/27-bad",
      isoDate: "2026-08-20",
      records: { stu_alice: "P" }
    },
    {
      id: "store_conflict_alias",
      attendanceId: "store_conflict_alias",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      yearCode: "2025–26",
      isoDate: "2026-08-21",
      records: { stu_alice: "P" }
    },
    {
      id: "store_conflict_oid",
      attendanceId: "store_conflict_oid",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: yr2025._id,
      isoDate: "2026-08-22",
      records: { stu_alice: "P" }
    },
    {
      id: "store_empty_id",
      attendanceId: "store_empty_id",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: "",
      isoDate: "2026-08-23",
      records: { stu_alice: "P" }
    },
    {
      id: "store_obj_id_missing",
      attendanceId: "store_obj_id_missing",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: { yearCode: "2026–27" },
      isoDate: "2026-08-24",
      records: { stu_alice: "P" }
    },
    {
      id: "store_populated_conflict_code",
      attendanceId: "store_populated_conflict_code",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      academicYearId: { _id: yr2026._id, yearCode: "2025–26" },
      isoDate: "2026-08-25",
      records: { stu_alice: "P" }
    },
    {
      id: "store_2027_unresolvable_oid",
      attendanceId: "store_2027_unresolvable_oid",
      subject: "dbms",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2027–28",
      academicYearId: unresolvableOid,
      isoDate: "2027-08-14",
      records: { stu_alice: "P" }
    }
  ];

  await AcademicStore.create({
    storeKey: "default_academic_store",
    activeAcademicYear: "2026–27",
    dailyAttendance: dailyAttendanceFixture
  });

  // =========================================================================
  // S1: Primary Attendance Success Without AcademicStore Fallback
  // =========================================================================
  await recordScenario("S1", "Primary Attendance docs return directly without invoking AcademicStore fallback", async () => {
    await Attendance.create([
      {
        attendanceId: "prim_cprog_2026_1",
        subject: "C Programming",
        division: "Div A",
        semester: "1st Semester",
        academicYear: "2026–27",
        academicYearId: yr2026._id,
        date: "10-08-26",
        isoDate: "2026-08-10",
        records: { stu_alice: "P", stu_bob: "A" }
      },
      {
        attendanceId: "prim_cprog_2025_hist",
        subject: "C Programming",
        division: "Div A",
        semester: "1st Semester",
        academicYear: "2025–26",
        academicYearId: yr2025._id,
        date: "10-08-25",
        isoDate: "2025-08-10",
        records: { stu_alice: "A", stu_bob: "P" }
      }
    ]);

    const origStoreFindOne = AcademicStore.findOne.bind(AcademicStore);
    let storeCallCount = 0;
    AcademicStore.findOne = (...args) => {
      storeCallCount++;
      return origStoreFindOne(...args);
    };

    try {
      const adminPrimRes = await request("GET", "/api/attendance?subject=C%20Programming&academicYear=2026%E2%80%9327", null, adminToken);
      assert.strictEqual(adminPrimRes.status, 200);
      assert.strictEqual(adminPrimRes.body?.success, true);
      assert.deepStrictEqual(adminPrimRes.body.attendance.map((d) => d.attendanceId), ["prim_cprog_2026_1"]);

      const facPrimRes = await request("GET", "/api/attendance?subject=C%20Programming&division=Div%20A&academicYear=2026%E2%80%9327", null, fac2026Token);
      assert.strictEqual(facPrimRes.status, 200);
      assert.deepStrictEqual(facPrimRes.body.attendance.map((d) => d.attendanceId), ["prim_cprog_2026_1"]);

      const stuPrimRes = await request("GET", "/api/attendance?subject=C%20Programming&isoDate=2026-08-10&academicYear=2026%E2%80%9327", null, aliceToken);
      assert.strictEqual(stuPrimRes.status, 200);
      assert.strictEqual(stuPrimRes.body.attendance.length, 1);
      assert.strictEqual(stuPrimRes.body.attendance[0].studentUsername, "stu_alice");
      assert.deepStrictEqual(stuPrimRes.body.attendance[0].records, { stu_alice: "P" });
      assert.strictEqual(stuPrimRes.body.attendance[0].records.stu_bob, undefined);

      // Admin combined primary query ($and of canonical lowercase studentUsername + isoDate) before clearing S1 primary fixtures
      const adminCombPrimRes = await request("GET", "/api/attendance?studentUsername=stu_alice&isoDate=2026-08-10&academicYear=2026%E2%80%9327", null, adminToken);
      assert.strictEqual(adminCombPrimRes.status, 200);
      assert.deepStrictEqual(adminCombPrimRes.body.attendance.map((d) => d.attendanceId), ["prim_cprog_2026_1"]);

      assert.strictEqual(storeCallCount, 0, "AcademicStore.findOne must not be called when primary Attendance has matches");
    } finally {
      AcademicStore.findOne = origStoreFindOne;
      await Attendance.deleteMany({});
    }
  });

  // Capture authoritative pre-GET snapshots across all collections (after primary collection cleared for fallback tests)
  const preGetSnapshots = {
    attendance: JSON.stringify(await Attendance.find({}).lean()),
    store: JSON.stringify(await AcademicStore.find({}).lean()),
    years: JSON.stringify(await AcademicYear.find({}).lean()),
    users: JSON.stringify(await User.find({}).lean())
  };

  // Instrument Mongoose write methods across Attendance, AcademicStore, AcademicYear, User & Model.prototype.save
  let getPhaseWriteCalls = 0;
  let allowIntentionalAcademicYearSetupWrite = false;
  const INSTRUMENTED_WRITE_METHODS = [
    "create",
    "insertMany",
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "findOneAndReplace",
    "findOneAndDelete",
    "findByIdAndUpdate",
    "findByIdAndDelete",
    "deleteOne",
    "deleteMany",
    "replaceOne",
    "bulkWrite"
  ];
  const instrumentedModels = [
    ["Attendance", Attendance],
    ["AcademicStore", AcademicStore],
    ["AcademicYear", AcademicYear],
    ["User", User]
  ];
  const origWriteMethods = {};
  for (const [modelName, ModelRef] of instrumentedModels) {
    origWriteMethods[modelName] = {};
    for (const methodName of INSTRUMENTED_WRITE_METHODS) {
      if (typeof ModelRef[methodName] !== "function") continue;
      const origFn = ModelRef[methodName];
      origWriteMethods[modelName][methodName] = origFn;
      ModelRef[methodName] = function (...args) {
        const isIntentionalS9Transition =
          modelName === "AcademicYear" &&
          methodName === "updateOne" &&
          allowIntentionalAcademicYearSetupWrite;
        if (!isIntentionalS9Transition) {
          getPhaseWriteCalls++;
        }
        return origFn.apply(this, args);
      };
    }
  }
  const origDocSave = mongoose.Model.prototype.save;
  mongoose.Model.prototype.save = function (...args) {
    getPhaseWriteCalls++;
    return origDocSave.apply(this, args);
  };

  try {
    // =========================================================================
    // S2 & S3: Fallback Returns Only Explicit 2026–27 Records & Excludes Invalid
    // =========================================================================
    await recordScenario("S2", "Primary 0 results triggers AcademicStore fallback returning only explicit 2026–27 records", async () => {
      const res = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, adminToken);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body?.success, true);
      const ids = res.body.attendance.map((r) => r.id).sort();
      assert.deepStrictEqual(ids, [
        "store_2026_dbms_valid",
        "store_2026_oid_match",
        "store_2026_populated_match",
        "store_2026_py_divb"
      ]);
    });

    await recordScenario("S3", "Missing, null, empty, whitespace, number, array, malformed & alias-conflicting academicYear excluded", async () => {
      const omittedActiveRes = await request("GET", "/api/attendance", null, adminToken);
      assert.strictEqual(omittedActiveRes.status, 200);
      const returnedIds = new Set(omittedActiveRes.body.attendance.map((r) => r.id));
      for (const badId of [
        "store_2025_dbms_hist",
        "store_missing_yr",
        "store_null_yr",
        "store_empty_yr",
        "store_ws_yr",
        "store_num_yr",
        "store_arr_yr",
        "store_bad_fmt_yr",
        "store_conflict_alias"
      ]) {
        assert.strictEqual(returnedIds.has(badId), false, `Must exclude ${badId} from 2026–27 response`);
      }
    });

    // =========================================================================
    // S4: Real BSON ObjectId & Populated academicYearId Verification
    // =========================================================================
    await recordScenario("S4", "Valid ObjectId/populated refs pass when AcademicYear verified; unresolvable/malformed/mismatching refs fail closed", async () => {
      const res2026 = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, adminToken);
      assert.strictEqual(res2026.status, 200);
      const ids2026 = new Set(res2026.body.attendance.map((r) => r.id));

      // Valid matches & unreferenced pass
      assert.ok(ids2026.has("store_2026_dbms_valid"), "Unreferenced (absent academicYearId) record must pass");
      assert.ok(ids2026.has("store_2026_oid_match"), "Matching BSON ObjectId academicYearId must pass");
      assert.ok(ids2026.has("store_2026_populated_match"), "Matching populated { _id, yearCode } academicYearId must pass");

      // Mismatching / malformed / conflicting refs fail closed
      for (const badRefId of [
        "store_conflict_oid",
        "store_empty_id",
        "store_obj_id_missing",
        "store_populated_conflict_code"
      ]) {
        assert.strictEqual(ids2026.has(badRefId), false, `Invalid academicYearId '${badRefId}' must be excluded`);
      }

      // Requesting 2027–28 (not present in AcademicYear collection) MUST fail closed on store_2027_unresolvable_oid
      const res2027 = await request("GET", "/api/attendance?academicYear=2027%E2%80%9328", null, adminToken);
      assert.strictEqual(res2027.status, 200);
      assert.deepStrictEqual(res2027.body.attendance, [], "Unresolvable academicYearId for missing AcademicYear doc must fail closed");
    });

    // =========================================================================
    // S5: Historical-Year Isolation While 2026–27 Is Active
    // =========================================================================
    await recordScenario("S5", "Historical request (?academicYear=2025–26) while 2026–27 is active returns only 2025–26 records", async () => {
      const adminHist = await request("GET", "/api/attendance?academicYear=2025%E2%80%9326", null, adminToken);
      assert.strictEqual(adminHist.status, 200);
      assert.deepStrictEqual(adminHist.body.attendance.map((r) => r.id), ["store_2025_dbms_hist"]);

      const facHist = await request("GET", "/api/attendance?subject=dbms&division=Div%20A&academicYear=2025%E2%80%9326", null, fac2025Token);
      assert.strictEqual(facHist.status, 200);
      assert.deepStrictEqual(facHist.body.attendance.map((r) => r.id), ["store_2025_dbms_hist"]);
    });

    // =========================================================================
    // S6: Student Fallback Identity, IDOR Protection & Peer Redaction
    // =========================================================================
    await recordScenario("S6", "Student fallback enforces identity, blocks IDOR (?studentUsername=stu_bob), filters dates & redacts peers", async () => {
      const idorRes = await request(
        "GET",
        "/api/attendance?studentUsername=stu_bob&division=Div%20B&academicYear=2026%E2%80%9327",
        null,
        aliceToken
      );
      assert.strictEqual(idorRes.status, 200);
      const ids = idorRes.body.attendance.map((r) => r.id).sort();
      assert.deepStrictEqual(ids, ["store_2026_dbms_valid", "store_2026_oid_match", "store_2026_populated_match"]);
      for (const item of idorRes.body.attendance) {
        assert.strictEqual(item.studentUsername, "stu_alice");
        assert.deepStrictEqual(Object.keys(item.records), ["stu_alice"]);
        assert.strictEqual(item.records.stu_bob, undefined);
      }

      // Date & isoDate filtering on student fallback
      const stuIsoRes = await request("GET", "/api/attendance?isoDate=2026-08-15", null, aliceToken);
      assert.strictEqual(stuIsoRes.status, 200);
      assert.deepStrictEqual(stuIsoRes.body.attendance.map((r) => r.id), ["store_2026_oid_match"]);

      const stuDispRes = await request("GET", "/api/attendance?date=14-08-26", null, aliceToken);
      assert.strictEqual(stuDispRes.status, 200);
      assert.deepStrictEqual(stuDispRes.body.attendance.map((r) => r.id), ["store_2026_dbms_valid"]);
    });

    // =========================================================================
    // S7: Faculty Fallback Subject, Division, Semester & Year Authorization
    // =========================================================================
    await recordScenario("S7", "Faculty fallback enforces subject, division, semester & allocation year scope", async () => {
      const dbmsRes = await request(
        "GET",
        "/api/attendance?subject=dbms&division=Div%20A&semester=1st%20Semester&academicYear=2026%E2%80%9327",
        null,
        fac2026Token
      );
      assert.strictEqual(dbmsRes.status, 200);
      assert.deepStrictEqual(
        dbmsRes.body.attendance.map((r) => r.id).sort(),
        ["store_2026_dbms_valid", "store_2026_oid_match", "store_2026_populated_match"]
      );

      // Division-only Div A query must include dbms (Div A) and exclude Python Programming (Div B)
      const divARes = await request("GET", "/api/attendance?division=Div%20A&academicYear=2026%E2%80%9327", null, fac2026Token);
      assert.strictEqual(divARes.status, 200);
      assert.ok(!divARes.body.attendance.some((r) => r.id === "store_2026_py_divb"));

      // Python Programming in Div B 3rd Semester authorized
      const pyRes = await request("GET", "/api/attendance?subject=Python%20Programming&division=Div%20B&semester=3rd%20Semester", null, fac2026Token);
      assert.strictEqual(pyRes.status, 200);
      assert.deepStrictEqual(pyRes.body.attendance.map((r) => r.id), ["store_2026_py_divb"]);

      // Unauthorized subject, wrong division, wrong semester, unallocated historical year -> 403
      assert.strictEqual((await request("GET", "/api/attendance?subject=Java%20Programming", null, fac2026Token)).status, 403);
      assert.strictEqual((await request("GET", "/api/attendance?subject=dbms&division=Div%20B", null, fac2026Token)).status, 403);
      assert.strictEqual((await request("GET", "/api/attendance?subject=dbms&division=Div%20A&semester=2nd%20Semester", null, fac2026Token)).status, 403);
      assert.strictEqual((await request("GET", "/api/attendance?academicYear=2025%E2%80%9326", null, fac2026Token)).status, 403);
    });

    // =========================================================================
    // S8: Admin Combined studentUsername + date/isoDate Fallback Filtering
    // =========================================================================
    await recordScenario("S8", "Admin fallback combines case-insensitive studentUsername and date/isoDate filters", async () => {
      const combIso = await request(
        "GET",
        "/api/attendance?studentUsername=STU_ALICE&isoDate=2026-08-14&division=Div%20A&semester=1st%20Semester",
        null,
        adminToken
      );
      assert.strictEqual(combIso.status, 200);
      assert.deepStrictEqual(combIso.body.attendance.map((r) => r.id), ["store_2026_dbms_valid"]);

      const combDisp = await request(
        "GET",
        "/api/attendance?studentUsername=stu_bob&date=14-08-26&subject=Python%20Programming",
        null,
        adminToken
      );
      assert.strictEqual(combDisp.status, 200);
      assert.deepStrictEqual(combDisp.body.attendance.map((r) => r.id), ["store_2026_py_divb"]);
    });

    // =========================================================================
    // S10: Unauthenticated, Disallowed Role & Invalid/Repeated Query Params
    // =========================================================================
    await recordScenario("S10", "Unauthenticated (401), disallowed role (403) & invalid/repeated query params (400) fail closed", async () => {
      assert.strictEqual((await request("GET", "/api/attendance")).status, 401);
      assert.strictEqual((await request("GET", "/api/attendance", null, "invalid.jwt.token")).status, 401);
      // Signed token referencing a non-existent/tampered role account fails authentication (401)
      assert.strictEqual((await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, guestToken)).status, 401);

      // In-process User.findOne intercept simulates a corrupt/legacy unsupported role record without violating User schema persistence
      const origUserFindOne = User.findOne;
      User.findOne = function (q, ...rest) {
        if (q && q.role === "guest") {
          return {
            lean: async () => ({
              id: "usr_att_integ_guest",
              role: "guest",
              username: "guest_user",
              usernameLower: "guest_user",
              tokenVersion: 0
            })
          };
        }
        return origUserFindOne.apply(this, [q, ...rest]);
      };
      try {
        assert.strictEqual((await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, guestToken)).status, 403);
      } finally {
        User.findOne = origUserFindOne;
      }

      for (const badPath of [
        "/api/attendance?academicYear=",
        "/api/attendance?academicYear=%20%20%20",
        "/api/attendance?academicYear[$ne]=",
        "/api/attendance?academicYear=malformed-year",
        "/api/attendance?academicYear=%3Cscript%3E",
        "/api/attendance?academicYear=2025%E2%80%9326&academicYear=2026%E2%80%9327"
      ]) {
        const res = await request("GET", badPath, null, adminToken);
        assert.strictEqual(res.status, 400, `Expected 400 for ${badPath}`);
        assert.strictEqual(res.body?.code, "INVALID_ACADEMIC_YEAR");
      }

      const opRes = await request("GET", "/api/attendance?subject[$ne]=dbms", null, adminToken);
      assert.strictEqual(opRes.status, 400);
      assert.strictEqual(opRes.body?.code, "INVALID_QUERY_PARAMETER");
    });

    // =========================================================================
    // S11: Primary, AcademicStore & AcademicYear Lookup Database Failures
    // =========================================================================
    await recordScenario("S11", "Primary Attendance, AcademicStore & AcademicYear lookup errors fail closed (500); missing store returns 200 []", async () => {
      const origAttFind = Attendance.find;
      const origStoreFindOne = AcademicStore.findOne;
      const origGetByIdOrCode = academicYearService.getAcademicYearByIdOrCode;

      try {
        // 1. Primary Attendance query failure -> 500 across all roles, never touches AcademicStore
        let storeTouchedOnPrimaryErr = false;
        Attendance.find = () => ({
          sort() { return this; },
          lean() { return Promise.reject(new Error("Simulated primary Attendance read error")); }
        });
        AcademicStore.findOne = () => {
          storeTouchedOnPrimaryErr = true;
          return { lean() { return Promise.resolve({ dailyAttendance: dailyAttendanceFixture }); } };
        };
        for (const tok of [aliceToken, fac2026Token, adminToken]) {
          const errRes = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, tok);
          assert.strictEqual(errRes.status, 500);
          assert.strictEqual(errRes.body?.success, false);
        }
        assert.strictEqual(storeTouchedOnPrimaryErr, false, "AcademicStore must NEVER be queried when Attendance.find rejects");

        // 2. Restore Attendance.find; missing AcademicStore (null) -> clean 200 []
        Attendance.find = origAttFind;
        AcademicStore.findOne = () => ({ lean() { return Promise.resolve(null); } });
        const missingStoreRes = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, adminToken);
        assert.strictEqual(missingStoreRes.status, 200);
        assert.deepStrictEqual(missingStoreRes.body?.attendance, []);

        // 3. AcademicStore.findOne failure -> 500
        AcademicStore.findOne = () => ({ lean() { return Promise.reject(new Error("Simulated AcademicStore read error")); } });
        const storeErrRes = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, adminToken);
        assert.strictEqual(storeErrRes.status, 500);
        assert.strictEqual(storeErrRes.body?.success, false);

        // 4. AcademicYear lookup error while verifying academicYearId -> 500
        AcademicStore.findOne = origStoreFindOne;
        academicYearService.getAcademicYearByIdOrCode = async () => {
          throw new Error("Simulated AcademicYear lookup failure");
        };
        const yrLookupErrRes = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, adminToken);
        assert.strictEqual(yrLookupErrRes.status, 500);
        assert.strictEqual(yrLookupErrRes.body?.success, false);
      } finally {
        Attendance.find = origAttFind;
        AcademicStore.findOne = origStoreFindOne;
        academicYearService.getAcademicYearByIdOrCode = origGetByIdOrCode;
      }
    });

    // =========================================================================
    // S12: Zero-Write & Non-Mutation Verification (Read-Only GET Window)
    // =========================================================================
    await recordScenario("S12", "Zero database writes occurred and all persisted collections/historical records remain identical", async () => {
      assert.strictEqual(getPhaseWriteCalls, 0, `Expected 0 Mongoose write calls during GET scenarios, observed ${getPhaseWriteCalls}`);
      assert.strictEqual(JSON.stringify(await Attendance.find({}).lean()), preGetSnapshots.attendance, "Attendance collection changed");
      assert.strictEqual(JSON.stringify(await AcademicStore.find({}).lean()), preGetSnapshots.store, "AcademicStore changed");
      assert.strictEqual(JSON.stringify(await AcademicYear.find({}).lean()), preGetSnapshots.years, "AcademicYear collection changed");
      assert.strictEqual(JSON.stringify(await User.find({}).lean()), preGetSnapshots.users, "User collection changed");
    });

    // =========================================================================
    // S9: Missing Active Academic Year Fails Closed When Omitted
    // Executed intentionally AFTER S12 so its deliberate AcademicYear status
    // transition (which updates AcademicYear.updatedAt) runs outside the strict
    // S12 zero-write GET verification window.
    // =========================================================================
    await recordScenario("S9", "Missing active academic year fails closed (400 ACADEMIC_YEAR_REQUIRED) across all roles", async () => {
      allowIntentionalAcademicYearSetupWrite = true;
      try {
        await AcademicYear.updateOne({ _id: yr2026._id }, { $set: { status: "completed" } });
      } finally {
        allowIntentionalAcademicYearSetupWrite = false;
      }

      try {
        for (const tok of [aliceToken, fac2026Token, adminToken]) {
          const res = await request("GET", "/api/attendance", null, tok);
          assert.strictEqual(res.status, 400);
          assert.strictEqual(res.body?.code, "ACADEMIC_YEAR_REQUIRED");
        }
      } finally {
        allowIntentionalAcademicYearSetupWrite = true;
        try {
          await AcademicYear.updateOne({ _id: yr2026._id }, { $set: { status: "active" } });
        } finally {
          allowIntentionalAcademicYearSetupWrite = false;
        }
      }

      assert.strictEqual(getPhaseWriteCalls, 0, `Expected 0 unexpected Mongoose writes during S9, observed ${getPhaseWriteCalls}`);
      assert.strictEqual(JSON.stringify(await Attendance.find({}).lean()), preGetSnapshots.attendance, "Attendance collection changed during S9");
      assert.strictEqual(JSON.stringify(await AcademicStore.find({}).lean()), preGetSnapshots.store, "AcademicStore changed during S9");
      assert.strictEqual(JSON.stringify(await User.find({}).lean()), preGetSnapshots.users, "User collection changed during S9");
    });
  } finally {
    allowIntentionalAcademicYearSetupWrite = false;
    mongoose.Model.prototype.save = origDocSave;
    for (const [modelName, ModelRef] of instrumentedModels) {
      for (const [methodName, origFn] of Object.entries(origWriteMethods[modelName])) {
        ModelRef[methodName] = origFn;
      }
    }
  }
}

(async () => {
  try {
    await runIntegrationSuite();
  } catch (err) {
    harnessError = err;
    console.error("\n[FATAL INTEGRATION HARNESS ERROR]:", err && err.stack ? err.stack : err);
  } finally {
    try {
      const cleanup = await executeShutdown("normal");
      if (cleanup && !cleanup.allConfirmed) {
        if (!harnessError) harnessError = new Error(cleanup.error || "Unconfirmed resource cleanup");
        process.exitCode = 1;
      }
    } catch (cleanupErr) {
      if (!harnessError) harnessError = cleanupErr;
      process.exitCode = 1;
    }

    const failedCount = scenarioResults.filter((r) => !r.passed).length;
    const passedCount = scenarioResults.filter((r) => r.passed).length;
    console.log("\n======================================================================");
    console.log(`ROUND 3.21 REAL-DB ATTENDANCE FALLBACK SUITE: ${passedCount} Passed, ${failedCount} Failed`);
    console.log("======================================================================");
    if (harnessError || failedCount > 0 || passedCount !== 12) {
      process.exitCode = 1;
    } else {
      process.exitCode = 0;
    }
  }
})();
