/**
 * scripts/test-attendance-fallback-isolation.js
 *
 * CampusSphere — Phase 8, Section 3.3.3.19 (Round 3.18.2)
 * Side-Effect-Free Synthetic Regression Suite: Academic-Year Attendance Fallback Isolation
 *
 * Side-effect & network safety:
 * - Sets CAMPUSSPHERE_SKIP_STARTUP=1 before importing server.js so no HTTP listener,
 *   initDatabase(), syncIndexes(), setInterval(), dotenv file load, or file sync runs.
 * - Installs runtime traps on net/dgram/setInterval/mongoose.connect/syncIndexes/fileSync
 *   to prove zero sockets, zero timers, and zero DB connections occur during execution.
 * - Dispatches requests in-memory through Express app.handle with PassThrough streams.
 */

process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.NODE_ENV = "development";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/campussphere_synthetic_disabled";
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  process.env.SESSION_SECRET = "synthetic_test_secret_key_for_round_3_18_2_isolation_checks";
}

const assert = require("assert");
const crypto = require("crypto");
const dgram = require("dgram");
const http = require("http");
const net = require("net");
const { PassThrough } = require("stream");
const mongoose = require("mongoose");

const Attendance = require("../models/Attendance");
const AcademicStore = require("../models/AcademicStore");
const AcademicYear = require("../models/AcademicYear");
const Timetable = require("../models/Timetable");
const Mark = require("../models/Mark");
const User = require("../models/User");
const academicYearService = require("../services/academicYearService");
const fileSyncService = require("../services/fileSyncService");

const sideEffectCounters = {
  netListen: 0,
  netConnect: 0,
  dgramCreate: 0,
  setIntervalCalls: 0,
  mongooseConnectCalls: 0,
  syncIndexesCalls: 0,
  fileSyncCalls: 0
};

const origSideEffects = {
  netListen: net.Server.prototype.listen,
  netConnect: net.Socket.prototype.connect,
  dgramCreateSocket: dgram.createSocket,
  setInterval: global.setInterval,
  mongooseConnect: mongoose.connect,
  attSync: Attendance.syncIndexes,
  aySync: AcademicYear.syncIndexes,
  ttSync: Timetable.syncIndexes,
  markSync: Mark.syncIndexes,
  userSync: User.syncIndexes,
  fileSyncRun: fileSyncService.syncFromMongoToFiles
};

net.Server.prototype.listen = function () {
  sideEffectCounters.netListen++;
  throw new Error("Unexpected net.Server.listen() call during side-effect-free test");
};
net.Socket.prototype.connect = function () {
  sideEffectCounters.netConnect++;
  throw new Error("Unexpected net.Socket.connect() call during side-effect-free test");
};
dgram.createSocket = function () {
  sideEffectCounters.dgramCreate++;
  throw new Error("Unexpected dgram.createSocket() call during side-effect-free test");
};
global.setInterval = function () {
  sideEffectCounters.setIntervalCalls++;
  throw new Error("Unexpected setInterval() call during side-effect-free test");
};
mongoose.connect = async () => {
  sideEffectCounters.mongooseConnectCalls++;
  throw new Error("Unexpected mongoose.connect() call during side-effect-free test");
};
let mockReadyState = 0;
Object.defineProperty(mongoose.connection, "readyState", {
  configurable: true,
  get: () => mockReadyState
});
Attendance.syncIndexes = async () => { sideEffectCounters.syncIndexesCalls++; throw new Error("Unexpected Attendance.syncIndexes"); };
AcademicYear.syncIndexes = async () => { sideEffectCounters.syncIndexesCalls++; throw new Error("Unexpected AcademicYear.syncIndexes"); };
Timetable.syncIndexes = async () => { sideEffectCounters.syncIndexesCalls++; throw new Error("Unexpected Timetable.syncIndexes"); };
Mark.syncIndexes = async () => { sideEffectCounters.syncIndexesCalls++; throw new Error("Unexpected Mark.syncIndexes"); };
User.syncIndexes = async () => { sideEffectCounters.syncIndexesCalls++; throw new Error("Unexpected User.syncIndexes"); };
fileSyncService.syncFromMongoToFiles = async () => { sideEffectCounters.fileSyncCalls++; throw new Error("Unexpected fileSyncService.syncFromMongoToFiles"); };

const app = require("../server");
// Enable API middleware readiness check after models are compiled without a live DB socket
mockReadyState = 1;

let passed = 0;
let failed = 0;

function pass(name) {
  passed++;
  console.log(`  [PASS] ${passed}. ${name}`);
}

function fail(name, err) {
  failed++;
  console.error(`  [FAIL] ${name}: ${err && err.stack ? err.stack : err}`);
}

function runSync(name, fn) {
  try {
    fn();
    pass(name);
  } catch (err) {
    fail(name, err);
  }
}

async function runAsync(name, fn) {
  try {
    await fn();
    pass(name);
  } catch (err) {
    fail(name, err);
  }
}

function signSyntheticToken(user) {
  const data = JSON.stringify({
    id: String(user.id || ""),
    role: String(user.role || ""),
    username: String(user.username || ""),
    tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
    exp: Date.now() + 60 * 60 * 1000
  });
  const payload = Buffer.from(data).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function makeChainableQuery(resolver) {
  const q = {
    sort() { return q; },
    select() { return q; },
    limit() { return q; },
    setOptions() { return q; },
    lean() { return Promise.resolve().then(resolver); },
    exec() { return Promise.resolve().then(resolver); },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolver).then(onFulfilled, onRejected);
    }
  };
  return q;
}

function dispatchGet(reqPath, token) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";
    socket.destroy = () => {};

    const req = new http.IncomingMessage(socket);
    req.method = "GET";
    req.url = reqPath;
    req.headers = {
      host: "127.0.0.1",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    };
    req.connection = socket;
    req.socket = socket;

    const chunks = [];
    const origWrite = socket.write.bind(socket);
    const res = new http.ServerResponse(req);
    res.assignSocket(socket);

    socket.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.on("finish", () => {
      const rawOutput = Buffer.concat(chunks).toString("utf8");
      const headerSep = rawOutput.indexOf("\r\n\r\n");
      const bodyStr = headerSep >= 0 ? rawOutput.slice(headerSep + 4) : rawOutput;
      let body = bodyStr;
      try { body = JSON.parse(bodyStr); } catch (_) {}
      resolve({ status: res.statusCode, body });
    });

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
    req.push(null);
  });
}

async function runSuite() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND 3.18.2: ATTENDANCE ISOLATION & HARNESS SAFETY SUITE");
  console.log("======================================================================\n");

  const orig = {
    attFind: Attendance.find,
    storeFindOne: AcademicStore.findOne,
    storeCreate: AcademicStore.create,
    storeUpdateOne: AcademicStore.updateOne,
    userFindOne: User.findOne,
    getActiveYearCode: academicYearService.getActiveYearCode,
    getAcademicYearByIdOrCode: academicYearService.getAcademicYearByIdOrCode
  };

  const validOid2026 = new mongoose.Types.ObjectId("660000000000000000002627");
  const validOid2025 = new mongoose.Types.ObjectId("660000000000000000002526");

  const usersByKey = {
    "student:stu_alice": {
      id: "u_stu_alice",
      role: "student",
      username: "stu_alice",
      usernameLower: "stu_alice",
      name: "Alice BCA",
      courseYear: "2nd Year",
      semester: "3rd Semester",
      division: "Div A",
      admissionYear: "2025–26",
      academicYear: "2026–27",
      placementState: "aligned",
      officialPlacement: {
        courseYear: "2nd Year",
        semester: "3rd Semester",
        division: "Div A",
        academicYear: "2026–27",
        source: "admin_verified"
      },
      tokenVersion: 0
    },
    "faculty:fac_dbms": {
      id: "u_fac_dbms",
      role: "faculty",
      username: "fac_dbms",
      usernameLower: "fac_dbms",
      name: "Prof. DBMS",
      semester: "3rd Semester",
      tokenVersion: 0,
      facultyAllocations: [
        {
          academicYear: "2026–27",
          subject: "dbms",
          semester: "3rd Semester",
          division: "Div A",
          status: "active"
        },
        {
          academicYear: "2026–27",
          subject: "maths",
          semester: "3rd Semester",
          division: "Div B",
          status: "active"
        }
      ]
    },
    "faculty:fac_versioned_only": {
      id: "u_fac_ver_only",
      role: "faculty",
      username: "fac_versioned_only",
      usernameLower: "fac_versioned_only",
      name: "Prof. Versioned",
      tokenVersion: 0,
      facultyAllocations: [
        {
          academicYear: "2026–27",
          subject: "dbms",
          semester: "3rd Semester",
          division: "Div A",
          status: "active"
        }
      ]
    },
    "admin:sys_admin": {
      id: "u_sys_admin",
      role: "admin",
      username: "sys_admin",
      usernameLower: "sys_admin",
      name: "System Admin",
      tokenVersion: 0
    },
    "guest:bad_role": {
      id: "u_guest",
      role: "guest",
      username: "bad_role",
      usernameLower: "bad_role",
      name: "Invalid Role User",
      tokenVersion: 0
    }
  };

  const aliceToken = signSyntheticToken(usersByKey["student:stu_alice"]);
  const facToken = signSyntheticToken(usersByKey["faculty:fac_dbms"]);
  const facVersionedOnlyToken = signSyntheticToken(usersByKey["faculty:fac_versioned_only"]);
  const adminToken = signSyntheticToken(usersByKey["admin:sys_admin"]);
  const badRoleToken = signSyntheticToken(usersByKey["guest:bad_role"]);

  const mixedDailyAttendance = [
    {
      id: "att_2026_dbms_valid",
      attendanceId: "att_2026_dbms_valid",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      date: "14-08-26",
      isoDate: "2026-08-14",
      records: { stu_alice: "P", stu_bob: "A" }
    },
    {
      id: "att_2026_oid_match",
      attendanceId: "att_2026_oid_match",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: validOid2026,
      date: "15-08-26",
      isoDate: "2026-08-15",
      records: { stu_alice: "A", stu_bob: "P" }
    },
    {
      id: "att_2026_populated_match",
      attendanceId: "att_2026_populated_match",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: { _id: validOid2026, yearCode: "2026–27" },
      date: "16-08-26",
      isoDate: "2026-08-16",
      studentUsername: "stu_alice",
      records: { stu_alice: "P" }
    },
    {
      id: "att_2025_dbms_hist",
      attendanceId: "att_2025_dbms_hist",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2025–26",
      date: "14-08-25",
      isoDate: "2025-08-14",
      records: { stu_alice: "A", stu_bob: "P" }
    },
    {
      id: "att_missing_year",
      attendanceId: "att_missing_year",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      date: "14-08-26",
      isoDate: "2026-08-14",
      records: { stu_alice: "P", stu_bob: "P" }
    },
    {
      id: "att_null_year",
      attendanceId: "att_null_year",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: null,
      date: "15-08-26",
      isoDate: "2026-08-15",
      records: { stu_alice: "A" }
    },
    {
      id: "att_empty_year",
      attendanceId: "att_empty_year",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "",
      date: "16-08-26",
      isoDate: "2026-08-16",
      records: { stu_alice: "P" }
    },
    {
      id: "att_ws_year",
      attendanceId: "att_ws_year",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "   ",
      date: "17-08-26",
      isoDate: "2026-08-17",
      records: { stu_alice: "P" }
    },
    {
      id: "att_malformed_num",
      attendanceId: "att_malformed_num",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: 2026,
      isoDate: "2026-08-18",
      records: { stu_alice: "P" }
    },
    {
      id: "att_malformed_str",
      attendanceId: "att_malformed_str",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026/27-bad",
      isoDate: "2026-08-19",
      records: { stu_alice: "P" }
    },
    {
      id: "att_malformed_arr",
      attendanceId: "att_malformed_arr",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: ["2026–27"],
      isoDate: "2026-08-20",
      records: { stu_alice: "P" }
    },
    {
      id: "att_conflict_alias",
      attendanceId: "att_conflict_alias",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      yearCode: "2025–26",
      isoDate: "2026-08-21",
      records: { stu_alice: "P" }
    },
    {
      id: "att_conflict_id",
      attendanceId: "att_conflict_id",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: validOid2025,
      isoDate: "2026-08-22",
      records: { stu_alice: "P" }
    },
    {
      id: "att_malformed_id_empty",
      attendanceId: "att_malformed_id_empty",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: "",
      isoDate: "2026-08-23",
      records: { stu_alice: "P" }
    },
    {
      id: "att_malformed_id_obj",
      attendanceId: "att_malformed_id_obj",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: { yearCode: "2026–27" },
      isoDate: "2026-08-24",
      records: { stu_alice: "P" }
    },
    {
      id: "att_populated_conflict_code",
      attendanceId: "att_populated_conflict_code",
      subject: "dbms",
      division: "Div A",
      semester: "3rd Semester",
      academicYear: "2026–27",
      academicYearId: { _id: validOid2026, yearCode: "2025–26" },
      isoDate: "2026-08-25",
      records: { stu_alice: "P" }
    },
    {
      id: "att_2026_other_div",
      attendanceId: "att_2026_other_div",
      subject: "dbms",
      division: "Div B",
      semester: "3rd Semester",
      academicYear: "2026–27",
      isoDate: "2026-08-14",
      records: { stu_bob: "P" }
    }
  ];
  const initialStoreSnapshot = JSON.stringify(mixedDailyAttendance);
  const byId = Object.fromEntries(mixedDailyAttendance.map(r => [r.id, r]));

  let writeAttempted = false;
  AcademicStore.create = async () => { writeAttempted = true; throw new Error("Unexpected write"); };
  AcademicStore.updateOne = async () => { writeAttempted = true; throw new Error("Unexpected write"); };
  User.findOne = (q) => makeChainableQuery(() => {
    const role = q && q.role;
    const uname = q && q.$or && q.$or[0] && q.$or[0].usernameLower;
    return usersByKey[`${role}:${uname}`] || null;
  });
  academicYearService.getAcademicYearByIdOrCode = async (code) => {
    if (code === "2026–27") return { _id: validOid2026, yearCode: "2026–27", status: "active" };
    if (code === "2025–26") return { _id: validOid2025, yearCode: "2025–26", status: "completed" };
    return null;
  };

  try {
    // -------------------------------------------------------------------------
    // PART A: Startup Side-Effect & Export Surface Verification
    // -------------------------------------------------------------------------
    console.log("--- PART A: Startup Side-Effect & Export Verification ---");

    runSync("1. Requiring server.js with CAMPUSSPHERE_SKIP_STARTUP=1 starts zero sockets, timers, DB connections, index syncs, or file syncs", () => {
      assert.deepStrictEqual(sideEffectCounters, {
        netListen: 0,
        netConnect: 0,
        dgramCreate: 0,
        setIntervalCalls: 0,
        mongooseConnectCalls: 0,
        syncIndexesCalls: 0,
        fileSyncCalls: 0
      });
      assert.strictEqual(app.generateAuthToken, undefined, "app.generateAuthToken must not be exported");
      assert.strictEqual(app.server, undefined, "app.server must not be exported");
    });

    // -------------------------------------------------------------------------
    // PART B: Strict academicYear & academicYearId Helper Verification
    // -------------------------------------------------------------------------
    console.log("\n--- PART B: AcademicYear & AcademicYearId Reference Verification ---");

    runSync("2. Matching/mismatching years and records without academicYearId behave strictly", () => {
      assert.strictEqual(app.isRecordStrictAcademicYearMatch(byId.att_2026_dbms_valid, "2026–27"), true);
      assert.strictEqual(app.isRecordStrictAcademicYearMatch(byId.att_2025_dbms_hist, "2026–27"), false);
      assert.strictEqual(app.isRecordStrictAcademicYearMatch(byId.att_2025_dbms_hist, "2025–26"), true);
      assert.strictEqual(app.isRecordStrictAcademicYearMatch({ ...byId.att_2026_dbms_valid, academicYearId: null }, "2026–27"), true);
    });

    runSync("3. Missing, null, empty, whitespace, malformed, and alias-conflicting academicYear are rejected", () => {
      for (const badId of [
        "att_missing_year",
        "att_null_year",
        "att_empty_year",
        "att_ws_year",
        "att_malformed_num",
        "att_malformed_str",
        "att_malformed_arr",
        "att_conflict_alias"
      ]) {
        assert.strictEqual(
          app.isRecordStrictAcademicYearMatch(byId[badId], "2026–27", { expectedYearId: validOid2026 }),
          false,
          `Must reject ${badId}`
        );
      }
    });

    runSync("4. Fail-closed academicYearId: rejects when expectedYearId is null/unresolvable, malformed, or conflicting; supports valid ObjectId & populated ref", () => {
      // Valid ObjectId & populated ref pass ONLY when expectedYearId matches
      assert.strictEqual(
        app.isRecordStrictAcademicYearMatch(byId.att_2026_oid_match, "2026–27", { expectedYearId: validOid2026 }),
        true
      );
      assert.strictEqual(
        app.isRecordStrictAcademicYearMatch(byId.att_2026_oid_match, "2026–27", { expectedYearId: String(validOid2026) }),
        true
      );
      assert.strictEqual(
        app.isRecordStrictAcademicYearMatch(byId.att_2026_populated_match, "2026–27", { expectedYearId: validOid2026 }),
        true
      );

      // CRITICAL FAIL-CLOSED CASE: expectedYearId is null/missing => records with academicYearId MUST NOT pass
      assert.strictEqual(
        app.isRecordStrictAcademicYearMatch(byId.att_2026_oid_match, "2026–27", { expectedYearId: null }),
        false,
        "Record with academicYearId must be rejected if expected AcademicYear ID cannot be resolved"
      );
      assert.strictEqual(
        app.isRecordStrictAcademicYearMatch(byId.att_2026_populated_match, "2026–27"),
        false,
        "Record with populated academicYearId must be rejected if expectedYearId is absent"
      );

      // Conflicting and malformed academicYearId values reject even when academicYear string matches
      for (const badRefId of [
        "att_conflict_id",
        "att_malformed_id_empty",
        "att_malformed_id_obj",
        "att_populated_conflict_code"
      ]) {
        assert.strictEqual(
          app.isRecordStrictAcademicYearMatch(byId[badRefId], "2026–27", { expectedYearId: validOid2026 }),
          false,
          `Must reject ${badRefId}`
        );
      }
    });

    await runAsync("5. HTTP fallback rejects records with academicYearId when AcademicYear doc cannot be resolved (never fabricates ObjectId)", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      academicYearService.getAcademicYearByIdOrCode = async () => null;
      Attendance.find = () => makeChainableQuery(() => []);
      AcademicStore.findOne = () => makeChainableQuery(() => ({
        storeKey: "default_academic_store",
        dailyAttendance: mixedDailyAttendance
      }));

      const res = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", adminToken);
      assert.strictEqual(res.status, 200);
      const ids = res.body.attendance.map(r => r.id).sort();
      // Only unreferenced 2026–27 records pass; att_2026_oid_match & att_2026_populated_match fail closed
      assert.deepStrictEqual(ids, ["att_2026_dbms_valid", "att_2026_other_div"]);

      // Restore normal resolver
      academicYearService.getAcademicYearByIdOrCode = async (code) => {
        if (code === "2026–27") return { _id: validOid2026, yearCode: "2026–27", status: "active" };
        if (code === "2025–26") return { _id: validOid2025, yearCode: "2025–26", status: "completed" };
        return null;
      };
    });

    // -------------------------------------------------------------------------
    // PART C: Auth, RBAC, IDOR & Primary/Fallback Route Coverage
    // -------------------------------------------------------------------------
    console.log("\n--- PART C: Route Auth, RBAC, Filters & Error Semantics ---");

    await runAsync("6. Unauthenticated and disallowed role requests fail closed (401 / 403)", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      const noAuth = await dispatchGet("/api/attendance");
      assert.strictEqual(noAuth.status, 401);

      const badTok = await dispatchGet("/api/attendance", "invalid.jwt.token");
      assert.strictEqual(badTok.status, 401);

      const badRole = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", badRoleToken);
      assert.strictEqual(badRole.status, 403);
    });

    await runAsync("7. Primary query success returns intact shape, redacts student peers, and skips AcademicStore", async () => {
      let storeLookupCount = 0;
      academicYearService.getActiveYearCode = async () => "2026–27";
      Attendance.find = () => makeChainableQuery(() => [
        {
          attendanceId: "prim_2026_1",
          subject: "dbms",
          division: "Div A",
          semester: "3rd Semester",
          academicYear: "2026–27",
          date: "14-08-26",
          isoDate: "2026-08-14",
          records: { stu_alice: "P", stu_bob: "A" }
        }
      ]);
      AcademicStore.findOne = () => {
        storeLookupCount++;
        return makeChainableQuery(() => ({ storeKey: "default_academic_store", dailyAttendance: mixedDailyAttendance }));
      };

      const adminRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", adminToken);
      assert.strictEqual(adminRes.status, 200);
      assert.strictEqual(adminRes.body.success, true);
      assert.strictEqual(adminRes.body.attendance.length, 1);
      assert.deepStrictEqual(adminRes.body.attendance[0].records, { stu_alice: "P", stu_bob: "A" });
      assert.strictEqual(storeLookupCount, 0);

      const stuRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", aliceToken);
      assert.strictEqual(stuRes.status, 200);
      assert.strictEqual(stuRes.body.attendance[0].studentUsername, "stu_alice");
      assert.deepStrictEqual(stuRes.body.attendance[0].records, { stu_alice: "P" });
      assert.strictEqual(storeLookupCount, 0);
    });

    await runAsync("8. Student fallback enforces strict year, IDOR block (?studentUsername=stu_bob), date/isoDate filtering, and peer redaction", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      let capturedStuQuery = null;
      Attendance.find = (q) => {
        capturedStuQuery = q;
        return makeChainableQuery(() => []);
      };
      AcademicStore.findOne = () => makeChainableQuery(() => ({
        storeKey: "default_academic_store",
        dailyAttendance: mixedDailyAttendance
      }));

      // Student IDOR attempt cannot read stu_bob
      const idorRes = await dispatchGet("/api/attendance?studentUsername=stu_bob&division=Div%20B&academicYear=2026%E2%80%9327", aliceToken);
      assert.strictEqual(idorRes.status, 200);
      const ids = idorRes.body.attendance.map(r => r.id).sort();
      assert.deepStrictEqual(ids, ["att_2026_dbms_valid", "att_2026_oid_match", "att_2026_populated_match"]);
      for (const item of idorRes.body.attendance) {
        assert.strictEqual(item.studentUsername, "stu_alice");
        assert.deepStrictEqual(Object.keys(item.records), ["stu_alice"]);
      }

      // Student date (DD-MM-YY) and isoDate filtering
      const stuIsoRes = await dispatchGet("/api/attendance?isoDate=2026-08-15", aliceToken);
      assert.strictEqual(stuIsoRes.status, 200);
      assert.ok(Array.isArray(capturedStuQuery.$and), "Student primary query preserves $and with date filter");
      assert.deepStrictEqual(capturedStuQuery.academicYear, { $in: ["2026-27", "2026\u201327"] });
      assert.deepStrictEqual(stuIsoRes.body.attendance.map(r => r.id), ["att_2026_oid_match"]);

      const stuDispDateRes = await dispatchGet("/api/attendance?date=14-08-26", aliceToken);
      assert.strictEqual(stuDispDateRes.status, 200);
      assert.deepStrictEqual(stuDispDateRes.body.attendance.map(r => r.id), ["att_2026_dbms_valid"]);
    });

    await runAsync("9. Faculty assigned/unassigned subject, division (including mixed-division primary scoping), semester & historical year checks", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      let capturedFacQuery = null;
      Attendance.find = (q) => {
        capturedFacQuery = q;
        return makeChainableQuery(() => []);
      };
      AcademicStore.findOne = () => makeChainableQuery(() => ({
        storeKey: "default_academic_store",
        dailyAttendance: mixedDailyAttendance
      }));

      const okRes = await dispatchGet("/api/attendance?subject=dbms&division=Div%20A&semester=3rd%20Semester&academicYear=2026%E2%80%9327", facToken);
      assert.strictEqual(okRes.status, 200);
      assert.deepStrictEqual(
        okRes.body.attendance.map(r => r.id).sort(),
        ["att_2026_dbms_valid", "att_2026_oid_match", "att_2026_populated_match"]
      );

      // Division-only query narrows primary query subjects only to subjects authorized for Div A (excludes maths which is Div B)
      const divARes = await dispatchGet("/api/attendance?division=Div%20A&academicYear=2026%E2%80%9327", facToken);
      assert.strictEqual(divARes.status, 200);
      assert.deepStrictEqual(capturedFacQuery.subject, { $in: ["dbms"] });

      // Unassigned subject -> 403
      const unauthSub = await dispatchGet("/api/attendance?subject=physics&academicYear=2026%E2%80%9327", facToken);
      assert.strictEqual(unauthSub.status, 403);

      // Wrong division for dbms -> 403
      const wrongDiv = await dispatchGet("/api/attendance?subject=dbms&division=Div%20B&academicYear=2026%E2%80%9327", facToken);
      assert.strictEqual(wrongDiv.status, 403);

      // Wrong semester for dbms (catalog: 1st Semester, allocation: 3rd Semester) -> 403
      const wrongSem = await dispatchGet("/api/attendance?subject=dbms&division=Div%20A&semester=2nd%20Semester&academicYear=2026%E2%80%9327", facToken);
      assert.strictEqual(wrongSem.status, 403);

      // Historical year without allocation -> 403
      const histFac = await dispatchGet("/api/attendance?academicYear=2025%E2%80%9326", facToken);
      assert.strictEqual(histFac.status, 403);

      // Versioned-only faculty without user.semester still excludes wrong-semester store entries in fallback
      AcademicStore.findOne = () => makeChainableQuery(() => ({
        storeKey: "default_academic_store",
        dailyAttendance: [
          ...mixedDailyAttendance,
          {
            id: "att_2026_sem1_wrong",
            attendanceId: "att_2026_sem1_wrong",
            subject: "dbms",
            division: "Div A",
            semester: "1st Semester",
            academicYear: "2026–27",
            isoDate: "2026-08-26",
            records: { stu_alice: "P" }
          }
        ]
      }));
      const verOnlyRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", facVersionedOnlyToken);
      assert.strictEqual(verOnlyRes.status, 200);
      assert.ok(!verOnlyRes.body.attendance.some(r => r.id === "att_2026_sem1_wrong"), "Fallback canFacultySetSubject must exclude wrong-semester allocation");
    });

    await runAsync("10. Admin combined studentUsername + date/isoDate filters preserve $and in primary and intersect in fallback", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      let capturedAdminQuery = null;
      Attendance.find = (q) => {
        capturedAdminQuery = q;
        return makeChainableQuery(() => []);
      };
      AcademicStore.findOne = () => makeChainableQuery(() => ({
        storeKey: "default_academic_store",
        dailyAttendance: mixedDailyAttendance
      }));

      const res1 = await dispatchGet("/api/attendance?studentUsername=STU_ALICE&isoDate=2026-08-14&division=Div%20A&semester=3rd%20Semester", adminToken);
      assert.strictEqual(res1.status, 200);
      assert.deepStrictEqual(capturedAdminQuery.academicYear, { $in: ["2026-27", "2026\u201327"] });
      assert.ok(Array.isArray(capturedAdminQuery.$and) && capturedAdminQuery.$and.length === 2, "Combined admin filters must use $and without overwriting $or");
      assert.deepStrictEqual(res1.body.attendance.map(r => r.id), ["att_2026_dbms_valid"]);

      // Historical query while 2026–27 is active returns only 2025–26 without active-year inference
      const histRes = await dispatchGet("/api/attendance?academicYear=2025%E2%80%9326", adminToken);
      assert.strictEqual(histRes.status, 200);
      assert.deepStrictEqual(histRes.body.attendance.map(r => r.id), ["att_2025_dbms_hist"]);
    });

    await runAsync("11. Missing or invalid active academic year and invalid/repeated query params fail closed (400 / 500)", async () => {
      let attQueried = false;
      let storeQueried = false;
      Attendance.find = () => { attQueried = true; return makeChainableQuery(() => []); };
      AcademicStore.findOne = () => { storeQueried = true; return makeChainableQuery(() => ({ dailyAttendance: mixedDailyAttendance })); };

      // Missing active year -> 400 ACADEMIC_YEAR_REQUIRED across all roles
      for (const activeVal of [null, ""]) {
        academicYearService.getActiveYearCode = async () => activeVal;
        for (const tok of [aliceToken, facToken, adminToken]) {
          const r = await dispatchGet("/api/attendance", tok);
          assert.strictEqual(r.status, 400);
          assert.strictEqual(r.body.code, "ACADEMIC_YEAR_REQUIRED");
        }
      }
      assert.strictEqual(attQueried, false);
      assert.strictEqual(storeQueried, false);

      // Invalid / repeated academicYear & operator query params -> 400
      academicYearService.getActiveYearCode = async () => "2026–27";
      for (const badPath of [
        "/api/attendance?academicYear=",
        "/api/attendance?academicYear=%20%20%20",
        "/api/attendance?academicYear[$ne]=",
        "/api/attendance?academicYear=malformed-year",
        "/api/attendance?academicYear=%3Cscript%3E",
        "/api/attendance?academicYear=2025%E2%80%9326&academicYear=2026%E2%80%9327"
      ]) {
        const r = await dispatchGet(badPath, adminToken);
        assert.strictEqual(r.status, 400, `Expected 400 for ${badPath}`);
        assert.strictEqual(r.body.code, "INVALID_ACADEMIC_YEAR");
      }

      const opParamRes = await dispatchGet("/api/attendance?subject[$ne]=dbms", adminToken);
      assert.strictEqual(opParamRes.status, 400);
      assert.strictEqual(opParamRes.body.code, "INVALID_QUERY_PARAMETER");

      // Active-year resolution throwing integrity error -> 500
      academicYearService.getActiveYearCode = async () => {
        const err = new Error("Multiple active academic years detected");
        err.code = "MULTIPLE_ACTIVE_YEARS";
        throw err;
      };
      const multiErrRes = await dispatchGet("/api/attendance", adminToken);
      assert.strictEqual(multiErrRes.status, 500);
      assert.strictEqual(storeQueried, false);
    });

    await runAsync("12. Primary Attendance errors and AcademicStore errors fail closed (500), whereas null store returns empty 200", async () => {
      academicYearService.getActiveYearCode = async () => "2026–27";
      let storeQueried = false;

      Attendance.find = () => makeChainableQuery(() => { throw new Error("Simulated primary DB read failure"); });
      AcademicStore.findOne = () => {
        storeQueried = true;
        return makeChainableQuery(() => ({ dailyAttendance: mixedDailyAttendance }));
      };

      for (const tok of [aliceToken, facToken, adminToken]) {
        const errRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", tok);
        assert.strictEqual(errRes.status, 500);
        assert.strictEqual(errRes.body.success, false);
      }
      assert.strictEqual(storeQueried, false, "Primary error must never trigger AcademicStore fallback");

      Attendance.find = () => makeChainableQuery(() => []);
      AcademicStore.findOne = () => makeChainableQuery(() => null);
      const emptyStoreRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", adminToken);
      assert.strictEqual(emptyStoreRes.status, 200);
      assert.deepStrictEqual(emptyStoreRes.body.attendance, []);

      AcademicStore.findOne = () => makeChainableQuery(() => { throw new Error("Simulated AcademicStore read failure"); });
      const storeErrRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", adminToken);
      assert.strictEqual(storeErrRes.status, 500);
      assert.strictEqual(storeErrRes.body.success, false);

      // Failure while resolving AcademicYear ID during fallback also fails closed (500)
      AcademicStore.findOne = () => makeChainableQuery(() => ({ storeKey: "default_academic_store", dailyAttendance: mixedDailyAttendance }));
      academicYearService.getAcademicYearByIdOrCode = async () => { throw new Error("Simulated AcademicYear lookup error"); };
      const refLookupErrRes = await dispatchGet("/api/attendance?academicYear=2026%E2%80%9327", adminToken);
      assert.strictEqual(refLookupErrRes.status, 500);
      assert.strictEqual(refLookupErrRes.body.success, false);
    });

    runSync("13. Non-destructive invariant & clean runtime footprint: historical records unchanged with zero writes, sockets, or timers", () => {
      assert.strictEqual(writeAttempted, false);
      assert.strictEqual(JSON.stringify(mixedDailyAttendance), initialStoreSnapshot);
      assert.deepStrictEqual(sideEffectCounters, {
        netListen: 0,
        netConnect: 0,
        dgramCreate: 0,
        setIntervalCalls: 0,
        mongooseConnectCalls: 0,
        syncIndexesCalls: 0,
        fileSyncCalls: 0
      });
    });
  } finally {
    Attendance.find = orig.attFind;
    AcademicStore.findOne = orig.storeFindOne;
    AcademicStore.create = orig.storeCreate;
    AcademicStore.updateOne = orig.storeUpdateOne;
    User.findOne = orig.userFindOne;
    academicYearService.getActiveYearCode = orig.getActiveYearCode;
    academicYearService.getAcademicYearByIdOrCode = orig.getAcademicYearByIdOrCode;

    net.Server.prototype.listen = origSideEffects.netListen;
    net.Socket.prototype.connect = origSideEffects.netConnect;
    dgram.createSocket = origSideEffects.dgramCreateSocket;
    global.setInterval = origSideEffects.setInterval;
    mongoose.connect = origSideEffects.mongooseConnect;
    Attendance.syncIndexes = origSideEffects.attSync;
    AcademicYear.syncIndexes = origSideEffects.aySync;
    Timetable.syncIndexes = origSideEffects.ttSync;
    Mark.syncIndexes = origSideEffects.markSync;
    User.syncIndexes = origSideEffects.userSync;
    fileSyncService.syncFromMongoToFiles = origSideEffects.fileSyncRun;
  }

  console.log("\n======================================================================");
  console.log(`ROUND 3.18.2 SUITE RESULT: ${passed} Passed, ${failed} Failed`);
  console.log("======================================================================\n");
  process.exit(failed > 0 ? 1 : 0);
}

runSuite().catch(err => {
  console.error("Fatal suite error:", err);
  process.exit(1);
});
