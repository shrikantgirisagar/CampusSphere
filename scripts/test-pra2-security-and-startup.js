// scripts/test-pra2-security-and-startup.js
// PRA-2 Regression Suite:
// - PRA-2-A (C-1): Admin Login Migration Vulnerability & No Default Password Removal
// - PRA-2-B (C-2): Non-Destructive Startup, Production autoIndex=false, Honest Index Readiness & DBA Review
// - PRA-2-C (C-4): Test DB Isolation & Refusal of .env Fallback
// - PRA-2-D (H-1): HTTP 503/200 Health & Readiness State Transitions + Reconnect Recovery
// - PRA-2-E (H-2): Graceful Shutdown, Flush, Bounded Timeout & Fatal Exception Exit

process.env.NODE_ENV = "test";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/CampusSphere_PRA2_bootstrap_test";
process.env.SESSION_SECRET = "pra2_isolated_test_secret_key_min_32_characters_long";
process.env.HEAD_ADMIN_USERNAMES = "pra2_head_admin";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const testDb = require("./lib/test-db");

let passed = 0;
let failed = 0;

function check(condition, label, details = "") {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${details ? " :: " + details : ""}`);
  }
}

function hashPassword(pwd) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(pwd, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$16384$8$1$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`);
    });
  });
}

function httpRequest(baseUrl, method, reqPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const headers = {};
    let payload = null;
    if (body !== null) {
      payload = typeof body === "string" ? body : JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(payload);
    }
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const req = http.request(url, { method, headers }, (res) => {
      let data = "";
      res.on("data", c => (data += c));
      res.on("end", () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, json, raw: data });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE PRA-2: CRITICAL SECURITY, STARTUP & TEST SAFETY SUITE");
  console.log("======================================================================\n");

  const rootDir = path.resolve(__dirname, "..");
  const serverSrc = fs.readFileSync(path.join(rootDir, "server.js"), "utf8");
  const scriptSrc = fs.readFileSync(path.join(rootDir, "public", "script.js"), "utf8");

  // ---------------------------------------------------------------------------
  // 1. PRA-2-C: Test Isolation & .env Fallback Prevention
  // ---------------------------------------------------------------------------
  console.log("--- 1. PRA-2-C: Test Isolation & Zero .env Fallback ---");

  // Verify no active test script loads dotenv directly
  const testFiles = fs.readdirSync(__dirname).filter(f => f.startsWith("test-") && f.endsWith(".js"));
  const dotenvViolators = [];
  for (const tf of testFiles) {
    const content = fs.readFileSync(path.join(__dirname, tf), "utf8");
    const lines = content.split("\n").filter(l => !l.trim().startsWith("*") && !l.trim().startsWith("//"));
    if (lines.some(l => /require\(["']dotenv["']\)\.config/.test(l))) {
      dotenvViolators.push(tf);
    }
  }
  check(
    dotenvViolators.length === 0,
    "PRA-2-C.1: Zero scripts/test-*.js files call dotenv.config()",
    `violators=${JSON.stringify(dotenvViolators)}`
  );

  // Prove setupTestDb refuses external/production MONGODB_URI even if MMS startup fails
  const origMmsCreate = MongoMemoryServer.create;
  const origEnvUri = process.env.MONGODB_URI;
  let blockedExternalFallback = false;
  try {
    process.env.MONGODB_URI = "mongodb+srv://test_prod_user:prodPass@cluster0.example.mongodb.net/CampusSphere";
    MongoMemoryServer.create = async () => {
      throw new Error("Simulated MMS failure");
    };
    await testDb.setupTestDb("CampusSphere_FailClosed_test");
  } catch (err) {
    blockedExternalFallback = /CRITICAL TEST SAFETY VIOLATION/i.test(err.message || "");
  } finally {
    MongoMemoryServer.create = origMmsCreate;
    process.env.MONGODB_URI = origEnvUri;
  }
  check(
    blockedExternalFallback,
    "PRA-2-C.2: Test DB harness fails closed and never falls back to external/Atlas .env MONGODB_URI when MMS fails"
  );

  // ---------------------------------------------------------------------------
  // 2. PRA-2-A: Client Login Migration Removal & Default Admin Prohibition
  // ---------------------------------------------------------------------------
  console.log("\n--- 2. PRA-2-A: Admin Login Migration Vulnerability Removed ---");

  check(
    !serverSrc.includes("student@123") &&
    /const DEFAULT_USERS[\s\S]{0,120}admin:\s*\[\s*\]/.test(scriptSrc) &&
    !scriptSrc.includes('"/api/users/migrate"') &&
    !/hydrated?UsersFromServer[\s\S]*?saveUsers\(\)/.test(scriptSrc.slice(scriptSrc.indexOf("loginOnServer(currentRole"), scriptSrc.indexOf("openPortal()"))),
    "PRA-2-A.1: Client DEFAULT_USERS.admin is [], student@123 fallback deleted, and login no longer invokes POST /api/users/migrate"
  );

  // Start isolated MMS DB for live server verification
  const mms = await MongoMemoryServer.create({
    instance: { dbName: "CampusSphere_PRA2_test" }
  });
  const baseUri = mms.getUri();
  const parsed = new URL(baseUri);
  parsed.pathname = "/CampusSphere_PRA2_test";
  const mongoUri = parsed.toString();
  testDb.validateTestUri(mongoUri);
  process.env.MONGODB_URI = mongoUri;

  const app = require("../server");
  const User = require("../models/User");
  const AcademicYear = require("../models/AcademicYear");
  const AuthSession = require("../models/AuthSession");
  const Timetable = require("../models/Timetable");
  const Mark = require("../models/Mark");
  const Attendance = require("../models/Attendance");
  const StudentAdvancementRequest = require("../models/StudentAdvancementRequest");
  const ProgressionBatch = require("../models/ProgressionBatch");
  const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
  const PushSubscription = require("../models/PushSubscription");
  const Syllabus = require("../models/Syllabus");
  const AcademicStore = require("../models/AcademicStore");

  const tmpServer = http.createServer(app);
  await new Promise(resolve => tmpServer.listen(0, "127.0.0.1", resolve));
  const testPort = tmpServer.address().port;
  const baseUrl = `http://127.0.0.1:${testPort}`;

  try {
    // Seed a single non-"admin" Head Admin user (before initDatabase so bootstrap admin isn't needed)
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    const headPass = "HeadAdminSecure@2026";
    const headHash = await hashPassword(headPass);

    // Explicitly create schema indexes first on empty test DB using non-destructive createIndexes,
    // plus an out-of-schema legacy index on timetables to verify PRA-2-B preservation!
    const allCriticalModels = [
      User, AcademicYear, AuthSession, Attendance, Timetable, Mark,
      StudentAdvancementRequest, ProgressionBatch, Syllabus,
      StudentLifecycleLedger, PushSubscription, AcademicStore
    ];
    for (const M of allCriticalModels) {
      await M.createIndexes();
    }
    await Timetable.collection.createIndex(
      { division: 1, semester: 1, day: 1, time: 1 },
      { name: "legacy_unscoped_tt_review_idx" }
    );

    await User.create({
      id: "pra2-head-admin",
      role: "admin",
      name: "BCCA Head Admin",
      username: "pra2_head_admin",
      usernameLower: "pra2_head_admin",
      email: "head@bcca.local",
      passwordHash: headHash,
      tokenVersion: 0
    });
    await AcademicYear.create({
      yearCode: "2026–27",
      title: "Academic Year 2026-27",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-06-30"),
      status: "active"
    });

    // -------------------------------------------------------------------------
    // 3. PRA-2-B: Non-Destructive Startup & Index Readiness Policy
    // -------------------------------------------------------------------------
    console.log("\n--- 3. PRA-2-B: Non-Destructive Index Verification & Readiness ---");

    // Verify zero syncIndexes() in server.js startup
    const serverStartupCallsSync = /\.syncIndexes\s*\(/.test(serverSrc);
    const serverDisablesProdAutoIndex = /autoIndex:\s*!disableAutoIndex/.test(serverSrc) && /isProdEnv\s*\|\|\s*process\.env\.CAMPUSSPHERE_DISABLE_AUTO_INDEX/.test(serverSrc);
    check(
      !serverStartupCallsSync && serverDisablesProdAutoIndex,
      "PRA-2-B.1: server.js removes all syncIndexes() calls and enforces autoIndex: false in production"
    );

    // Run startup initDatabase() in verify-only mode (simulates production no-index-mutation boot)
    process.env.CAMPUSSPHERE_VERIFY_INDEXES_ONLY = "1";
    process.env.CAMPUSSPHERE_SKIP_STARTUP = "0";
    app._resetLifecycleStateForTest();
    await app.initDatabase();

    const ttIndexesAfterInit = await Timetable.collection.indexes();
    const legacyIdxPreserved = ttIndexesAfterInit.some(i => i.name === "legacy_unscoped_tt_review_idx");
    const snapReady = app.getReadinessSnapshot();
    check(
      legacyIdxPreserved && snapReady.ready === true && snapReady.status === "ready",
      "PRA-2-B.2: initDatabase() preserves out-of-schema legacy indexes without dropping and verifies critical indexes read-only"
    );

    // Offline DBA index review script verification (read-only mode)
    const { runReadOnlyIndexReview } = require("./review-database-indexes");
    const reviewReport = await runReadOnlyIndexReview(mongoose.connection);
    const ttReviewCol = reviewReport.collections.find(c => c.name === "Timetable");
    check(
      reviewReport.mode === "read_only_inspection" &&
      reviewReport.missingCriticalCount === 0 &&
      ttReviewCol && ttReviewCol.outOfSchemaIndexes.some(i => i.name === "legacy_unscoped_tt_review_idx"),
      "PRA-2-B.3: Offline DBA index review tool detects out-of-schema indexes cleanly with zero mutations"
    );

    // Verify Round 4B/4C critical partial/unique index declarations remain intact
    const userIdxs = User.schema.indexes();
    const ayIdxs = AcademicYear.schema.indexes();
    const reqIdxs = StudentAdvancementRequest.schema.indexes();
    check(
      userIdxs.some(([k, o]) => k.usernameLower === 1 && o.unique) &&
      ayIdxs.some(([k, o]) => k.status === 1 && o.unique && o.partialFilterExpression?.status === "active") &&
      reqIdxs.some(([k, o]) => k.studentId === 1 && k.status === 1 && o.unique && o.partialFilterExpression?.status === "pending"),
      "PRA-2-B.4: Round 4B/4C unique and partial index declarations remain intact across models"
    );

    // Drop a required unique index ONLY on disposable test DB to prove unverified detection
    await User.collection.dropIndex("usernameLower_1");
    app._resetLifecycleStateForTest();
    await app.initDatabase();
    const unverifiedRes = await httpRequest(baseUrl, "GET", "/api/health");
    const unverifiedStatusRes = await httpRequest(baseUrl, "GET", "/api/status");
    const unverifiedIdxRebuilt = (await User.collection.indexes()).some(i => i.name === "usernameLower_1");
    check(
      unverifiedRes.status === 503 && unverifiedRes.json?.ready === false && unverifiedRes.json?.status === "failed" &&
      unverifiedStatusRes.status === 503 && !unverifiedIdxRebuilt,
      "PRA-2-B.5: Missing critical index reports HTTP 503 failed/unverified without silently recreating indexes"
    );

    // Restore index in test DB cleanly via explicit test helper and re-verify recovery
    await User.createIndexes();
    app._resetLifecycleStateForTest();
    await app.initDatabase();

    // PRA-2-B.6: Legacy Syllabus yearLevel_1 unique index compatibility (exact Atlas conflict scenario)
    const sylIdxs = Syllabus.schema.indexes();
    const sylPathYearLevel = Syllabus.schema.path("yearLevel");
    const sylHasSingleYearLevel = Boolean(
      (sylPathYearLevel && sylPathYearLevel.options && sylPathYearLevel.options.index) ||
      sylIdxs.some(([k]) => k && k.yearLevel === 1 && Object.keys(k).length === 1)
    );
    const sylHasCompoundUnique = sylIdxs.some(
      ([k, o]) => k && k.academicYear === 1 && k.yearLevel === 1 && o && o.unique === true
    );
    const prevVerifyOnly = process.env.CAMPUSSPHERE_VERIFY_INDEXES_ONLY;
    const prevDisableAuto = process.env.CAMPUSSPHERE_DISABLE_AUTO_INDEX;
    let sylCompatOk = false;
    let sylCompatDetails = "";
    try {
      await Syllabus.collection.createIndex(
        { yearLevel: 1 },
        { name: "yearLevel_1", unique: true }
      );
      process.env.CAMPUSSPHERE_VERIFY_INDEXES_ONLY = "0";
      process.env.CAMPUSSPHERE_DISABLE_AUTO_INDEX = "0";
      // First startup (non-destructive Syllabus.init() + read-only verification)
      app._resetLifecycleStateForTest();
      await app.initDatabase();
      const sylFirstSnap = app.getReadinessSnapshot();
      const sylFirstHealth = await httpRequest(baseUrl, "GET", "/api/health");
      // Second startup (idempotency check)
      app._resetLifecycleStateForTest();
      await app.initDatabase();
      const sylSecondSnap = app.getReadinessSnapshot();
      const sylSecondDiagReport = await app.verifyDatabaseIndexesReadOnly();
      const liveSylIndexes = await Syllabus.collection.indexes();
      const legacySylUniquePreserved = liveSylIndexes.some(
        i => i.name === "yearLevel_1" && i.key && i.key.yearLevel === 1 && i.unique === true
      );
      const compoundSylPresent = liveSylIndexes.some(
        i => i.key && i.key.academicYear === 1 && i.key.yearLevel === 1 && i.unique === true
      );
      const sylWarningMentionsUnique = sylSecondDiagReport.warnings.some(
        w => w.includes("yearLevel_1") && w.includes("unique") && w.includes("preserved without automatic drop")
      );
      // Confirm legacy unique constraint remains enforced while present (never weakened/dropped)
      await Syllabus.create({
        yearLevel: 1,
        academicYear: "2026–27",
        originalFilename: "syl_26.pdf",
        storedFilename: "syl_26_stored.pdf",
        storagePath: path.join(os.tmpdir(), "syl_26_stored.pdf"),
        fileSize: 128,
        uploadedBy: "pra2_head_admin"
      });
      let sameYearDupBlocked = false;
      try {
        await Syllabus.create({
          yearLevel: 1,
          academicYear: "2026–27",
          originalFilename: "syl_26_dup.pdf",
          storedFilename: "syl_26_dup_stored.pdf",
          storagePath: path.join(os.tmpdir(), "syl_26_dup_stored.pdf"),
          fileSize: 128,
          uploadedBy: "pra2_head_admin"
        });
      } catch (dupErr) {
        sameYearDupBlocked = dupErr && dupErr.code === 11000;
      }
      let crossYearBlockedByLegacyUnique = false;
      try {
        await Syllabus.create({
          yearLevel: 1,
          academicYear: "2025–26",
          originalFilename: "syl_25.pdf",
          storedFilename: "syl_25_stored.pdf",
          storagePath: path.join(os.tmpdir(), "syl_25_stored.pdf"),
          fileSize: 128,
          uploadedBy: "pra2_head_admin"
        });
      } catch (dupErr) {
        crossYearBlockedByLegacyUnique = dupErr && dupErr.code === 11000;
      }
      sylCompatOk =
        !sylHasSingleYearLevel &&
        sylHasCompoundUnique &&
        sylFirstSnap.ready === true &&
        sylFirstHealth.status === 200 &&
        sylSecondSnap.ready === true &&
        legacySylUniquePreserved &&
        compoundSylPresent &&
        sylWarningMentionsUnique &&
        sameYearDupBlocked &&
        crossYearBlockedByLegacyUnique;
      sylCompatDetails = JSON.stringify({
        sylHasSingleYearLevel,
        sylHasCompoundUnique,
        sylFirstSnap,
        sylFirstHealthStatus: sylFirstHealth.status,
        sylSecondSnap,
        legacySylUniquePreserved,
        compoundSylPresent,
        sylWarningMentionsUnique,
        sameYearDupBlocked,
        crossYearBlockedByLegacyUnique
      });
    } finally {
      await Syllabus.deleteMany({});
      try {
        await Syllabus.collection.dropIndex("yearLevel_1");
      } catch (_) {}
      process.env.CAMPUSSPHERE_VERIFY_INDEXES_ONLY = prevVerifyOnly;
      process.env.CAMPUSSPHERE_DISABLE_AUTO_INDEX = prevDisableAuto;
    }
    check(
      sylCompatOk,
      "PRA-2-B.6: Syllabus removes conflicting yearLevel_1 declaration, keeps compound unique, preserves legacy unique index, and boots 200 idempotently",
      sylCompatDetails
    );
    app._resetLifecycleStateForTest();
    await app.initDatabase();

    // -------------------------------------------------------------------------
    // 4. PRA-2-A Live API Checks: Admin Login & POST /api/users/migrate Hardening
    // -------------------------------------------------------------------------
    const loginRes = await httpRequest(baseUrl, "POST", "/api/auth/login", {
      role: "admin",
      username: "pra2_head_admin",
      password: headPass
    });
    const headToken = loginRes.json?.token;
    const publicUsersAfterLogin = await httpRequest(baseUrl, "GET", "/api/users/public", null, headToken);
    const defaultAdminCreated = await User.findOne({ username: "admin" }).lean();
    check(
      loginRes.status === 200 && Boolean(headToken) &&
      publicUsersAfterLogin.status === 200 &&
      defaultAdminCreated === null,
      "PRA-2-A.2: Admin login & user hydration never create a default 'admin' account"
    );

    // Attempt admin migration & admin overwrite via /api/users/migrate -> 403
    const migAdminCreate = await httpRequest(baseUrl, "POST", "/api/users/migrate", {
      users: { admin: [{ username: "admin", name: "Administrator", email: "" }] }
    }, headToken);
    const migRoleEscalation = await httpRequest(baseUrl, "POST", "/api/users/migrate", {
      users: { student: [{ username: "pra2_escalate", name: "Escalate", role: "admin" }] }
    }, headToken);
    const migStudentNoPwd = await httpRequest(baseUrl, "POST", "/api/users/migrate", {
      users: { student: [{ username: "pra2_mig_stu", name: "Migrated Student", division: "Div A" }] }
    }, headToken);
    const migStuDoc = await User.findOne({ username: "pra2_mig_stu" }).lean();
    const defaultPwdLogin = await httpRequest(baseUrl, "POST", "/api/auth/login", {
      role: "student",
      username: "pra2_mig_stu",
      password: "student@123"
    });
    const legitimateCreateRes = await httpRequest(baseUrl, "POST", "/api/users", {
      name: "Pra2 Valid Student",
      username: "pra2_valid_stu",
      password: "ValidStuPass@2026",
      email: "pra2_valid_stu@bcca.local",
      role: "student",
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    }, headToken);

    const headAdminUnchanged = await User.findOne({ username: "pra2_head_admin" }).lean();
    check(
      migAdminCreate.status === 403 && migAdminCreate.json?.code === "ADMIN_MIGRATION_PROHIBITED" &&
      migRoleEscalation.status === 403 && migRoleEscalation.json?.code === "ROLE_ESCALATION_PROHIBITED" &&
      migStudentNoPwd.status === 200 &&
      migStuDoc && String(migStuDoc.passwordHash).startsWith("!LOCKED_") &&
      defaultPwdLogin.status === 401 &&
      legitimateCreateRes.status === 201 &&
      headAdminUnchanged.name === "BCCA Head Admin" && headAdminUnchanged.email === "head@bcca.local",
      "PRA-2-A.3: /api/users/migrate blocks admin creation/escalation (403), locks uncredentialed students without 'student@123', preserves admins, and keeps valid provisioning working",
      `migAdm=${migAdminCreate.status} esc=${migRoleEscalation.status} migStu=${migStudentNoPwd.status}:${migStudentNoPwd.json?.message} locked=${String(migStuDoc?.passwordHash || "").slice(0, 8)} defLogin=${defaultPwdLogin.status} create=${legitimateCreateRes.status}:${legitimateCreateRes.json?.message}`
    );

    // -------------------------------------------------------------------------
    // 5. PRA-2-D: Health & Readiness Probes Across All 7 Lifecycle States
    // -------------------------------------------------------------------------
    console.log("\n--- 4. PRA-2-D: Health & Readiness Probes ---");

    // 5a. Healthy ready -> 200
    const hReady = await httpRequest(baseUrl, "GET", "/api/health");
    const sReady = await httpRequest(baseUrl, "GET", "/api/status");
    const diagRes = await httpRequest(baseUrl, "GET", "/api/admin/diagnostics/database", null, headToken);
    const noSecretsLeaked = !hReady.raw.includes("mongodb") && !sReady.raw.includes("mongodb") && !hReady.raw.includes("SESSION_SECRET");

    // 5b. Disconnect after successful startup -> 503 failed
    await mongoose.disconnect();
    const hDisconnected = await httpRequest(baseUrl, "GET", "/api/health");
    const sDisconnected = await httpRequest(baseUrl, "GET", "/api/status");

    // 5c. Connecting state (readyState=2 + initializing) -> 503 initializing
    const origReadyDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    app._resetLifecycleStateForTest();
    Object.defineProperty(mongoose.connection, "readyState", { configurable: true, get: () => 2 });
    const hConnecting = await httpRequest(baseUrl, "GET", "/api/health");
    if (origReadyDesc) {
      Object.defineProperty(mongoose.connection, "readyState", origReadyDesc);
    } else {
      delete mongoose.connection.readyState;
    }

    // 5d. Failed state while connected (readyState=1 but uninitialized) -> 503 failed
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    // After reconnect listener runs, wait briefly for recovery -> 200 ready
    await new Promise(resolve => setTimeout(resolve, 400));
    const hRecovered = await httpRequest(baseUrl, "GET", "/api/health");

    // Verify manual failed state
    app._resetLifecycleStateForTest();
    const hUninitWhileConnected = await httpRequest(baseUrl, "GET", "/api/health");

    // Restore ready state cleanly
    await app.initDatabase();

    check(
      hReady.status === 200 && hReady.json?.ready === true && hReady.json?.status === "ready" &&
      sReady.status === 200 && sReady.json?.ready === true &&
      diagRes.status === 200 && diagRes.json?.indexStatus === "verified" &&
      noSecretsLeaked &&
      hDisconnected.status === 503 && hDisconnected.json?.status === "failed" && hDisconnected.json?.ready === false &&
      sDisconnected.status === 503 && sDisconnected.json?.ready === false &&
      hConnecting.status === 503 && hConnecting.json?.status === "initializing" && hConnecting.json?.ready === false &&
      hRecovered.status === 200 && hRecovered.json?.status === "ready" && hRecovered.json?.ready === true &&
      hUninitWhileConnected.status === 503 && hUninitWhileConnected.json?.ready === false,
      "PRA-2-D: /api/health and /api/status report 503 on disconnected/connecting/unverified/failed and recover to 200 on reconnection without leaking secrets",
      `ready=${hReady.status} disc=${hDisconnected.status}:${hDisconnected.json?.status} conn=${hConnecting.status}:${hConnecting.json?.status} rec=${hRecovered.status}:${hRecovered.json?.status} uninit=${hUninitWhileConnected.status}`
    );

    // -------------------------------------------------------------------------
    // 6. PRA-2-E: Graceful Shutdown, Single-Flight Guard & Fatal Exception Exit
    // -------------------------------------------------------------------------
    console.log("\n--- 5. PRA-2-E: Graceful Shutdown & Fatal Exception Recovery ---");

    // Isolated unit test of gracefulShutdown deduplication + drain + timeout + exit codes
    let exitCodes = [];
    let disconnectCount = 0;
    const mockHttpServer = {
      listening: true,
      close(cb) { setTimeout(cb, 20); },
      closeIdleConnections() {}
    };
    const p1 = app.gracefulShutdown("SIGTERM", 0, {
      server: mockHttpServer,
      disconnect: async () => { disconnectCount++; },
      exit: (c) => { exitCodes.push(c); },
      timeoutMs: 1000,
      syncTimeoutMs: 200
    });
    const p2 = app.gracefulShutdown("SIGINT", 0, {
      server: mockHttpServer,
      disconnect: async () => { disconnectCount++; },
      exit: (c) => { exitCodes.push(c); }
    });
    await p1;
    check(
      p1 === p2 && disconnectCount === 1 && exitCodes.length === 1 && exitCodes[0] === 0,
      "PRA-2-E.1: gracefulShutdown deduplicates concurrent signals, drains server/DB cleanly, and calls exit once"
    );

    // Spawn real isolated child process to verify uncaughtException triggers non-zero exit(1) after drain
    const childExit = await new Promise((resolve) => {
      const code = `
        process.env.NODE_ENV = "test";
        process.env.PORT = "0";
        process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
        process.env.MONGODB_URI = ${JSON.stringify(mongoUri)};
        process.env.SESSION_SECRET = "pra2_child_process_test_secret_32_characters_long";
        const app = require("./server.js");
        const http = require("http");
        const srv = http.createServer(app);
        srv.listen(0, "127.0.0.1", () => {
          setTimeout(() => {
            process.on("uncaughtException", (err) => {
              app.gracefulShutdown("uncaughtException", 1, { server: srv, timeoutMs: 1500 });
            });
            process.emit("uncaughtException", new Error("PRA2_SIMULATED_FATAL"));
          }, 50);
        });
      `;
      const child = spawn("node", ["-e", code], { cwd: rootDir, stdio: "pipe" });
      let stderr = "";
      child.stderr.on("data", d => (stderr += d.toString()));
      const timer = setTimeout(() => { try { child.kill(); } catch (_) {} resolve({ code: -1, stderr }); }, 5000);
      child.on("close", (exitCode) => {
        clearTimeout(timer);
        resolve({ code: exitCode, stderr });
      });
    });

    // Also verify bounded timeout forces exit when server.close stalls
    app._resetLifecycleStateForTest();
    let forcedExitCode = null;
    const stalledServer = { listening: true, close() {}, closeIdleConnections() {} };
    await app.gracefulShutdown("uncaughtException", 1, {
      server: stalledServer,
      disconnect: async () => {},
      exit: (c) => { forcedExitCode = c; },
      timeoutMs: 120
    });

    check(
      childExit.code === 1 && forcedExitCode === 1,
      "PRA-2-E.2: Uncaught fatal exception exits child process with code 1 and stalled drain obeys bounded timeout",
      `childExit=${childExit.code} forcedExit=${forcedExitCode}`
    );
  } finally {
    await new Promise(resolve => tmpServer.close(resolve));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mms.stop();
  }

  console.log("\n======================================================================");
  console.log(`PRA-2 SECURITY & STARTUP RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log("======================================================================");
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error("PRA-2 suite fatal error:", err);
  process.exit(1);
});
