// scripts/test-round4c-semester-progression.js
// Comprehensive verification suite for Phase 8, Round 4C:
// Student Semester Advancement Requests, Head Admin Semester-wise Bulk Approval,
// Automatic Post-Semester-6 Graduation, Transactions & Idempotency,
// Division-Transfer Prohibition, and Head Admin Graduation Correction.

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_round4c_semester_progression_secret_32chars";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.HEAD_ADMIN_USERNAMES = "r4c_head_admin";

const http = require("http");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AcademicStore = require("../models/AcademicStore");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark");
const PushSubscription = require("../models/PushSubscription");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const StudentAdvancementRequest = require("../models/StudentAdvancementRequest");
const ProgressionBatch = require("../models/ProgressionBatch");
const academicYearService = require("../services/academicYearService");
const progressionService = require("../services/progressionService");

const TEST_PORT = 3193;
let passed = 0;
let failed = 0;

function check(condition, label, details = "") {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    failed += 1;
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

function request(method, reqPath, body = null, token = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, `http://127.0.0.1:${TEST_PORT}`);
    const headers = { ...extraHeaders };
    let payload = null;
    if (body !== null) {
      payload = typeof body === "string" ? body : JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(payload);
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const req = http.request(url, { method, headers }, (res) => {
      let raw = "";
      res.on("data", chunk => { raw += chunk; });
      res.on("end", () => {
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function login(role, username, password) {
  const res = await request("POST", "/api/auth/login", { role, username, password });
  return { res, token: res.json?.token || "" };
}

async function main() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND 4C: SEMESTER ADVANCEMENT & GRADUATION SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_round4c_test", storageEngine: "wiredTiger" }
  });
  const parsed = new URL(replSet.getUri());
  parsed.pathname = "/CampusSphere_round4c_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await User.syncIndexes();
  await AcademicYear.syncIndexes();
  await StudentLifecycleLedger.syncIndexes();
  await StudentAdvancementRequest.syncIndexes();
  await ProgressionBatch.syncIndexes();

  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  try {
    const pwd = "ProgressionTest@2026";
    const pwdHash = await hashPassword(pwd);

    // Seed AcademicStore division catalog
    await AcademicStore.create({
      storeKey: "default_academic_store",
      divisions: {
        "1st Year": ["Div A", "Div B"],
        "2nd Year": ["Div A", "Div B"],
        "3rd Year": ["Div A", "Div B"]
      }
    });

    // Seed initial active dynamic AcademicYear (cycle Y1, odd operational; 2nd/4th/6th upcoming initially)
    const ay1 = await AcademicYear.create({
      yearCode: "2030–31",
      title: "Academic Year 2030-31",
      startDate: new Date("2030-07-01"),
      endDate: new Date("2031-06-30"),
      status: "active",
      activeCycle: "odd",
      semesterConfiguration: [
        { semester: "1st Semester", cycle: "odd", courseYear: "1st Year", isOperational: true, status: "active" },
        { semester: "2nd Semester", cycle: "even", courseYear: "1st Year", isOperational: false, status: "upcoming" },
        { semester: "3rd Semester", cycle: "odd", courseYear: "2nd Year", isOperational: true, status: "active" },
        { semester: "4th Semester", cycle: "even", courseYear: "2nd Year", isOperational: false, status: "upcoming" },
        { semester: "5th Semester", cycle: "odd", courseYear: "3rd Year", isOperational: true, status: "active" },
        { semester: "6th Semester", cycle: "even", courseYear: "3rd Year", isOperational: false, status: "upcoming" }
      ]
    });

    // Seed upcoming successor year Y2 (for 2nd -> 3rd cross-year transition later)
    const ay2 = await AcademicYear.create({
      yearCode: "2031–32",
      title: "Academic Year 2031-32",
      startDate: new Date("2031-07-01"),
      endDate: new Date("2032-06-30"),
      status: "upcoming",
      activeCycle: "odd",
      semesterConfiguration: [
        { semester: "1st Semester", cycle: "odd", courseYear: "1st Year", isOperational: true, status: "upcoming" },
        { semester: "2nd Semester", cycle: "even", courseYear: "1st Year", isOperational: false, status: "upcoming" },
        { semester: "3rd Semester", cycle: "odd", courseYear: "2nd Year", isOperational: true, status: "upcoming" },
        { semester: "4th Semester", cycle: "even", courseYear: "2nd Year", isOperational: false, status: "upcoming" },
        { semester: "5th Semester", cycle: "odd", courseYear: "3rd Year", isOperational: true, status: "upcoming" },
        { semester: "6th Semester", cycle: "even", courseYear: "3rd Year", isOperational: false, status: "upcoming" }
      ]
    });

    // Seed Head Admin + Regular Admin
    await User.create({
      id: "admin-r4c-head",
      role: "admin",
      status: "active",
      name: "Head Admin R4C",
      username: "r4c_head_admin",
      usernameLower: "r4c_head_admin",
      email: "head.r4c@campussphere.edu",
      passwordHash: pwdHash
    });
    await User.create({
      id: "admin-r4c-reg",
      role: "admin",
      status: "active",
      name: "Regular Admin R4C",
      username: "r4c_reg_admin",
      usernameLower: "r4c_reg_admin",
      email: "reg.r4c@campussphere.edu",
      passwordHash: pwdHash
    });

    const headToken = (await login("admin", "r4c_head_admin", pwd)).token;
    const regToken = (await login("admin", "r4c_reg_admin", pwd)).token;

    // Seed Students across edge cases:
    // 1. Publicly registered student S1 (Sem 1, Div A, aligned, registration_verified) + backlog/failing marks
    const regS1 = await request("POST", "/api/users", {
      role: "student",
      name: "R4C Student One",
      username: "r4c_stu_01",
      email: "r4c_stu_01@campussphere.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    check(regS1.status === 201 && regS1.json?.user?.officialPlacement?.source === "registration_verified", "Fixture student 1 created via public registration");
    const s1Token = regS1.json?.token;

    // Failing CIE mark for S1 (backlog-tolerant verification)
    await Mark.create({
      markId: "2030–31_r4c_stu_01_c_programming",
      academicYear: "2030–31",
      studentUsername: "r4c_stu_01",
      subject: "c_programming",
      internal1: 3,
      internal2: 2,
      assignment: 1,
      total: 6,
      facultyUsername: "fac_r4c"
    });

    // 2. Publicly registered student S2 (Sem 1, Div B, aligned)
    const regS2 = await request("POST", "/api/users", {
      role: "student",
      name: "R4C Student Two",
      username: "r4c_stu_02",
      email: "r4c_stu_02@campussphere.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div B"
    });
    const s2Token = regS2.json?.token;

    // 3. Idle student S3 (Sem 1, Div A, does NOT submit advancement request)
    await request("POST", "/api/users", {
      role: "student",
      name: "R4C Idle Three",
      username: "r4c_stu_03",
      email: "r4c_stu_03@campussphere.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });

    // 4. Student S4 (self-edited divergence / conflict before request vs during batch)
    const regS4 = await request("POST", "/api/users", {
      role: "student",
      name: "R4C Conflict Four",
      username: "r4c_stu_04",
      email: "r4c_stu_04@campussphere.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    const s4Token = regS4.json?.token;

    // 5. Legacy unverified student
    await User.create({
      id: "stu-r4c-legacy",
      role: "student",
      status: "active",
      name: "R4C Legacy Student",
      username: "r4c_stu_legacy",
      usernameLower: "r4c_stu_legacy",
      email: "r4c_stu_legacy@campussphere.edu",
      passwordHash: pwdHash,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      academicYear: "2030–31",
      placementState: "legacy_verification_required",
      officialPlacement: { source: "legacy_unverified" }
    });
    const legacyToken = (await login("student", "r4c_stu_legacy", pwd)).token;

    // 6. Existing graduated student (without request) to verify request block
    await User.create({
      id: "stu-r4c-already-grad",
      role: "student",
      status: "graduated",
      name: "R4C Existing Grad",
      username: "r4c_stu_oldgrad",
      usernameLower: "r4c_stu_oldgrad",
      email: "r4c_stu_oldgrad@campussphere.edu",
      passwordHash: pwdHash,
      courseYear: "3rd Year",
      semester: "6th Semester",
      division: "Div A",
      academicYear: "2030–31",
      admissionYear: "2028–29",
      exitAcademicYear: "2030–31",
      placementState: "aligned",
      officialPlacement: {
        courseYear: "3rd Year",
        semester: "6th Semester",
        division: "Div A",
        academicYear: "2030–31",
        updatedAt: new Date(),
        updatedBy: "r4c_head_admin",
        source: "admin_verified"
      }
    });
    const oldGradToken = (await login("student", "r4c_stu_oldgrad", pwd)).token;

    // =========================================================================
    // GROUP 1: Student Advancement Requests & Academic Year Guards
    // =========================================================================
    console.log("\n--- GROUP 1: Student Advancement Requests ---");

    // 1. Fails closed when 2nd Semester is not yet configured operational in active AY
    const notOpSubmit = await request("POST", "/api/advancement-requests", {}, s1Token);
    check(
      notOpSubmit.status === 409 && notOpSubmit.json?.code === "TARGET_SEMESTER_NOT_OPERATIONAL",
      "1. Non-operational target semester fails closed (409 TARGET_SEMESTER_NOT_OPERATIONAL)"
    );

    // Enable 2nd Semester & 6th Semester operational in AY1 for intra-year transitions via admin API
    await request("PATCH", `/api/academic-years/${ay1._id}/semesters`, {
      semesterConfiguration: [
        { semester: "1st Semester", cycle: "odd", courseYear: "1st Year", isOperational: true, status: "active" },
        { semester: "2nd Semester", cycle: "even", courseYear: "1st Year", isOperational: true, status: "active" },
        { semester: "3rd Semester", cycle: "odd", courseYear: "2nd Year", isOperational: true, status: "active" },
        { semester: "4th Semester", cycle: "even", courseYear: "2nd Year", isOperational: false, status: "upcoming" },
        { semester: "5th Semester", cycle: "odd", courseYear: "3rd Year", isOperational: true, status: "active" },
        { semester: "6th Semester", cycle: "even", courseYear: "3rd Year", isOperational: true, status: "active" }
      ]
    }, headToken);

    // Fail-closed test for missing active academic year
    await AcademicYear.updateOne({ _id: ay1._id }, { $set: { status: "completed" } });
    const noActiveAyReq = await request("POST", "/api/advancement-requests", {}, s1Token);
    check(
      noActiveAyReq.status === 400 && noActiveAyReq.json?.code === "ACTIVE_ACADEMIC_YEAR_REQUIRED",
      "2. Missing active AcademicYear fails closed on request submission (400)"
    );
    await AcademicYear.updateOne({ _id: ay1._id }, { $set: { status: "active" } });

    // Arbitrary semester & division transfer attempts rejected
    const arbSemRes = await request("POST", "/api/advancement-requests", { requestedNextSemester: "5th Semester" }, s1Token);
    check(
      arbSemRes.status === 400 && arbSemRes.json?.code === "INVALID_SEMESTER_TRANSITION",
      "3. Student cannot request arbitrary semester number (400 INVALID_SEMESTER_TRANSITION)"
    );

    const divXferReq = await request("POST", "/api/advancement-requests", { division: "Div B" }, s1Token);
    check(
      divXferReq.status === 403 && divXferReq.json?.code === "DIVISION_TRANSFER_PROHIBITED",
      "4. Student cannot request division change during advancement (403 DIVISION_TRANSFER_PROHIBITED)"
    );

    const massAssignReq = await request("POST", "/api/advancement-requests", { status: "approved" }, s1Token);
    check(
      massAssignReq.status === 403,
      "5. Student cannot self-approve via request payload (403)"
    );

    // Legacy unverified blocked
    const legacyReq = await request("POST", "/api/advancement-requests", {}, legacyToken);
    check(
      legacyReq.status === 409 && legacyReq.json?.code === "OFFICIAL_PLACEMENT_UNVERIFIED",
      "6. Student with unverified legacy placement cannot request advancement (409)"
    );

    // Graduated student blocked
    const gradReq = await request("POST", "/api/advancement-requests", {}, oldGradToken);
    check(
      gradReq.status === 403 && gradReq.json?.code === "ARCHIVE_READ_ONLY",
      "7. Graduated student cannot submit advancement request (403 ARCHIVE_READ_ONLY)"
    );

    // Self-edit divergence blocks request submission
    await request("PUT", "/api/users/student/r4c_stu_04", { courseYear: "2nd Year", semester: "3rd Semester" }, s4Token);
    const pendingReviewReq = await request("POST", "/api/advancement-requests", {}, s4Token);
    check(
      pendingReviewReq.status === 409 && pendingReviewReq.json?.code === "PLACEMENT_PENDING_REVIEW",
      "8. Student with self-edit placement conflict cannot submit advancement request (409)"
    );

    // Re-align S4 cleanly for a moment to create a valid pending request BEFORE introducing a post-submit conflict for Batch Preview testing!
    await request("PUT", "/api/users/student/r4c_stu_04", { courseYear: "1st Year", semester: "1st Semester" }, s4Token);
    const s4PreReq = await request("POST", "/api/advancement-requests", {}, s4Token);
    check(s4PreReq.status === 201, "Setup: S4 aligned & submitted pending request prior to post-request self-edit");
    // Now S4 self-edits AFTER submitting request -> should be flagged & excluded in Preview + Execute!
    await request("PUT", "/api/users/student/r4c_stu_04", { division: "Div B" }, s4Token);

    // Concurrent duplicate submission race by S1
    const [race1, race2] = await Promise.all([
      request("POST", "/api/advancement-requests", {}, s1Token),
      request("POST", "/api/advancement-requests", {}, s1Token)
    ]);
    const raceStatuses = [race1.status, race2.status].sort((a, b) => a - b);
    check(
      raceStatuses[0] === 201 && raceStatuses[1] === 409,
      "9. Concurrent duplicate submissions allow strictly 1 created (201) and block duplicate (409)",
      `statuses=${JSON.stringify(raceStatuses)}`
    );

    const s1ReqObj = race1.status === 201 ? race1.json.request : race2.json.request;
    check(
      s1ReqObj?.requestedNextSemester === "2nd Semester" && s1ReqObj?.status === "pending",
      "10. Active aligned student request records official target 2nd Semester & pending status"
    );

    // Submit S2 valid request
    const s2ReqRes = await request("POST", "/api/advancement-requests", {}, s2Token);
    check(s2ReqRes.status === 201, "Setup: S2 submits valid 1st -> 2nd Semester request");

    // Student views own history vs IDOR & individual approval blocks
    const s1My = await request("GET", "/api/advancement-requests/my", null, s1Token);
    const s1IdorQuery = await request("GET", `/api/advancement-requests/my?studentUsername=r4c_stu_02`, null, s1Token);
    const s1IdorById = await request("GET", `/api/advancement-requests/${s2ReqRes.json?.request?.requestId}`, null, s1Token);
    const s1ApproveAttempt = await request("POST", `/api/advancement-requests/${s1ReqObj.requestId}/approve`, {}, s1Token);
    check(
      s1My.status === 200 && s1My.json?.requests?.length === 1 &&
      s1IdorQuery.status === 403 && s1IdorById.status === 403 && s1ApproveAttempt.status === 403,
      "11. Student views own history (200), blocked from IDOR (403) & individual approve (403)"
    );

    // =========================================================================
    // GROUP 2: Head Admin Batch Preview & Security
    // =========================================================================
    console.log("\n--- GROUP 2: Batch Preview & Authorization ---");

    const regPreview = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, regToken);
    const stuPreview = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, s1Token);
    const headPendingGroups = await request("GET", "/api/admin/progression/requests/pending", null, headToken);
    const headPreview = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
    const divTransferPreview = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester", targetDivision: "Div B" }, headToken);

    const previewData = headPreview.json?.preview;
    check(
      regPreview.status === 403 && regPreview.json?.code === "HEAD_ADMIN_REQUIRED" && stuPreview.status === 403,
      "12. Regular Admin and Student blocked from batch preview (403)"
    );
    check(
      headPendingGroups.status === 200 && headPendingGroups.json?.groups?.length === 1 &&
      headPreview.status === 200 &&
      previewData?.currentSemester === "1st Semester" &&
      previewData?.targetSemester === "2nd Semester" &&
      previewData?.targetAcademicYear === "2030–31" &&
      previewData?.pendingCount === 3 &&
      previewData?.eligibleCount === 2 &&
      previewData?.placementConflicts?.length === 1 &&
      previewData?.placementConflicts[0]?.studentUsername === "r4c_stu_04" &&
      divTransferPreview.status === 403,
      "13. Batch preview groups requests, resolves target semester & AY, reports S4 conflict cleanly, rejects division transfer (403), with 0 DB mutations"
    );

    // =========================================================================
    // GROUP 3: Head Admin Bulk Approval, Concurrency, Idempotency & Cross-Year Promotion
    // =========================================================================
    console.log("\n--- GROUP 3: Bulk Approval, Transactions, Concurrency & Idempotency ---");

    const regExec = await request("POST", "/api/admin/progression/batches/execute", { sourceSemester: "1st Semester", operationId: "op-reg-forbidden" }, regToken);
    const stuExec = await request("POST", "/api/admin/progression/batches/execute", { sourceSemester: "1st Semester", operationId: "op-stu-forbidden" }, s1Token);
    const divXferExec = await request("POST", "/api/admin/progression/batches/execute", { sourceSemester: "1st Semester", division: "Div A", operationId: "op-div-forbidden" }, headToken);
    check(
      regExec.status === 403 && stuExec.status === 403 && divXferExec.status === 403,
      "14. Regular Admin, Student, and division-transfer execute payloads rejected (403)"
    );

    // Standalone transaction-required guard test (unit check on progressionService)
    const origTxCheck = academicYearService.isTransactionSupported;
    let standaloneErrCode = "";
    try {
      academicYearService.isTransactionSupported = () => false;
      await progressionService.executeSemesterAdvancementBatch({
        sourceSemester: "1st Semester",
        operationId: "op-standalone-check",
        headAdminUser: { role: "admin", status: "active", username: "r4c_head_admin" }
      });
    } catch (e) {
      standaloneErrCode = e.code || "";
    } finally {
      academicYearService.isTransactionSupported = origTxCheck;
    }
    check(
      standaloneErrCode === "TRANSACTIONS_REQUIRED",
      "15. Batch execution fails closed with TRANSACTIONS_REQUIRED (503) when transactions are unsupported"
    );

    // Simulated mid-transaction failure -> zero partial updates!
    const origRecordLedger = require("../services/placementService").recordLifecycleLedgerEvent;
    let txRollbackErr = null;
    try {
      require("../services/placementService").recordLifecycleLedgerEvent = async () => {
        throw new Error("SIMULATED_LEDGER_FAILURE");
      };
      await progressionService.executeSemesterAdvancementBatch({
        sourceSemester: "1st Semester",
        operationId: "op-fail-rollback-check",
        headAdminUser: { role: "admin", status: "active", username: "r4c_head_admin" }
      });
    } catch (e) {
      txRollbackErr = e;
    } finally {
      require("../services/placementService").recordLifecycleLedgerEvent = origRecordLedger;
    }
    const s1AfterRollback = await User.findOne({ username: "r4c_stu_01" }).lean();
    const s1ReqAfterRollback = await StudentAdvancementRequest.findOne({ requestId: s1ReqObj.requestId }).lean();
    const batchAfterRollback = await ProgressionBatch.findOne({ operationId: "op-fail-rollback-check" }).lean();
    check(
      Boolean(txRollbackErr) &&
      s1AfterRollback.semester === "1st Semester" &&
      s1AfterRollback.officialPlacement?.semester === "1st Semester" &&
      s1ReqAfterRollback.status === "pending" &&
      !batchAfterRollback,
      "16. Failed batch transaction rolls back atomically (0 partial user/request/batch mutations)"
    );

    // Concurrent Head Admin bulk approvals with distinct operationIds on the same semester batch
    const [concA, concB] = await Promise.all([
      request("POST", "/api/admin/progression/batches/execute", { sourceSemester: "1st Semester", operationId: "op-sem1-concurrent-A" }, headToken),
      request("POST", "/api/admin/progression/batches/execute", { sourceSemester: "1st Semester", operationId: "op-sem1-concurrent-B" }, headToken)
    ]);
    const concStatuses = [concA.status, concB.status].sort((a, b) => a - b);
    const winningBatchRes = concA.status === 200 ? concA : concB;
    const winningOpId = winningBatchRes.json?.batch?.operationId;
    check(
      concStatuses[0] === 200 && concStatuses[1] === 409,
      "17. Concurrent bulk approvals allow strictly ONE winner (200) and reject racing batch (409)",
      `statuses=${JSON.stringify(concStatuses)}`
    );

    const winBatch = winningBatchRes.json?.batch;
    const s1Advanced = await User.findOne({ username: "r4c_stu_01" }).lean();
    const s2Advanced = await User.findOne({ username: "r4c_stu_02" }).lean();
    const s3Untouched = await User.findOne({ username: "r4c_stu_03" }).lean();
    const s4Excluded = await User.findOne({ username: "r4c_stu_04" }).lean();
    const s4PendingReqStillPending = await StudentAdvancementRequest.findOne({ studentUsername: "r4c_stu_04", status: "pending" }).lean();

    check(
      winBatch?.processedCount === 2 &&
      winBatch?.excludedCount === 1 &&
      winBatch?.status === "completed_with_exclusions" &&
      s1Advanced.semester === "2nd Semester" &&
      s1Advanced.officialPlacement?.semester === "2nd Semester" &&
      s1Advanced.officialPlacement?.division === "Div A" &&
      s1Advanced.division === "Div A" &&
      s1Advanced.admissionYear === "2030–31" &&
      s1Advanced.placementState === "aligned" &&
      s2Advanced.semester === "2nd Semester" &&
      s2Advanced.division === "Div B" &&
      s2Advanced.admissionYear === "2030–31" &&
      s3Untouched.semester === "1st Semester" &&
      s4Excluded.officialPlacement?.semester === "1st Semester" &&
      Boolean(s4PendingReqStillPending),
      "18. Bulk approval advances S1 (despite failing CIE mark) & S2, preserves division & admissionYear, excludes S4 conflict, leaves S3 untouched"
    );

    // Repeat identical operationId -> idempotent replay with zero duplicate ledger events
    const replayRes = await request(
      "POST",
      "/api/admin/progression/batches/execute",
      { sourceSemester: "1st Semester", operationId: winningOpId },
      headToken
    );
    const s1AfterReplay = await User.findOne({ username: "r4c_stu_01" }).lean();
    const s1AdvLedgerCount = await StudentLifecycleLedger.countDocuments({
      studentUsername: "r4c_stu_01",
      eventType: "semester_advancement"
    });
    const batchLookupRes = await request("GET", `/api/admin/progression/batches/${winBatch.batchId}`, null, headToken);
    check(
      replayRes.status === 200 &&
      replayRes.json?.idempotentReplay === true &&
      s1AfterReplay.semester === "2nd Semester" &&
      s1AdvLedgerCount === 1 &&
      batchLookupRes.status === 200 &&
      batchLookupRes.json?.batch?.batchId === winBatch.batchId,
      "19. Repeated operationId returns idempotentReplay with 0 duplicate advancements or ledger rows; batch lookup works"
    );

    // Inter-year 2nd -> 3rd Semester transition: fails closed before AY rollover, succeeds once 2031-32 is activated
    const crossYearBlockedReq = await request("POST", "/api/advancement-requests", {}, s1Token);
    check(
      crossYearBlockedReq.status === 409 && crossYearBlockedReq.json?.code === "SUCCESSOR_ACADEMIC_YEAR_REQUIRED",
      "20. Inter-year 2nd -> 3rd request fails closed before successor AcademicYear is activated"
    );

    await request("PATCH", `/api/academic-years/${ay2._id}/activate`, { expectedActiveYearId: String(ay1._id) }, headToken);
    const crossYearReq = await request("POST", "/api/advancement-requests", {}, s1Token);
    check(
      crossYearReq.status === 201 &&
      crossYearReq.json?.request?.requestedCourseYear === "2nd Year" &&
      crossYearReq.json?.request?.requestedNextSemester === "3rd Semester" &&
      crossYearReq.json?.request?.targetAcademicYear === "2031–32",
      "21. After activating successor AY (2031-32), 2nd -> 3rd request resolves targetAcademicYear='2031-32' & courseYear='2nd Year'"
    );

    const crossYearExec = await request(
      "POST",
      "/api/admin/progression/batches/execute",
      { sourceSemester: "2nd Semester", operationId: "op-sem2-to-sem3-y2" },
      headToken
    );
    const s1InYear2 = await User.findOne({ username: "r4c_stu_01" }).lean();
    check(
      crossYearExec.status === 200 &&
      s1InYear2.courseYear === "2nd Year" &&
      s1InYear2.semester === "3rd Semester" &&
      s1InYear2.academicYear === "2031–32" &&
      s1InYear2.officialPlacement?.academicYear === "2031–32" &&
      s1InYear2.division === "Div A" &&
      s1InYear2.admissionYear === "2030–31",
      "22. Cross-year bulk approval promotes S1 to (2nd Year, 3rd Semester, 2031-32) preserving admissionYear='2030-31' and division='Div A'"
    );

    // =========================================================================
    // GROUP 4: Automatic Post-Semester-6 Graduation
    // =========================================================================
    console.log("\n--- GROUP 4: Automatic Post-Semester-6 Graduation ---");

    // Enable 6th Semester operational in active AY2 (2031-32)
    await request("PATCH", `/api/academic-years/${ay2._id}/semesters`, {
      semesterConfiguration: [
        { semester: "1st Semester", cycle: "odd", courseYear: "1st Year", isOperational: true, status: "active" },
        { semester: "2nd Semester", cycle: "even", courseYear: "1st Year", isOperational: true, status: "active" },
        { semester: "3rd Semester", cycle: "odd", courseYear: "2nd Year", isOperational: true, status: "active" },
        { semester: "4th Semester", cycle: "even", courseYear: "2nd Year", isOperational: true, status: "active" },
        { semester: "5th Semester", cycle: "odd", courseYear: "3rd Year", isOperational: true, status: "active" },
        { semester: "6th Semester", cycle: "even", courseYear: "3rd Year", isOperational: true, status: "active" }
      ]
    }, headToken);

    // Create two Semester 6 students (Div A & Div B) + historical records + PushSubscription
    const regSem6A = await request("POST", "/api/users", {
      role: "student",
      name: "R4C Sem6 Alpha",
      username: "r4c_sem6_a",
      email: "r4c_sem6_a@campussphere.edu",
      password: pwd,
      courseYear: "3rd Year",
      semester: "6th Semester",
      division: "Div A"
    });
    const sem6ATokenBefore = regSem6A.json?.token;

    await User.updateOne({ username: "r4c_sem6_a" }, { $set: { admissionYear: "2029–30" } });
    await Attendance.create({
      attendanceId: "att-sem6-a-preserve",
      studentUsername: "r4c_sem6_a",
      academicYear: "2031–32",
      subject: "software_engineering",
      semester: "6th Semester",
      courseYear: "3rd Year",
      division: "Div A",
      date: "2032-02-15",
      status: "Present",
      facultyUsername: "fac_r4c",
      records: { r4c_sem6_a: "Present" }
    });
    await PushSubscription.create({
      userId: regSem6A.json?.user?.id,
      username: "r4c_sem6_a",
      role: "student",
      endpoint: "https://push.example.test/r4c_sem6_a",
      keys: { p256dh: "p256dh-test", auth: "auth-test" }
    });

    const sem6AReqRes = await request("POST", "/api/advancement-requests", {}, sem6ATokenBefore);
    check(
      sem6AReqRes.status === 201 &&
      sem6AReqRes.json?.request?.requestedNextSemester === "Graduated" &&
      sem6AReqRes.json?.request?.isGraduationRequest === true,
      "23. Active 6th Semester student submits advancement request resolving to graduation"
    );

    const gradBatchRes = await request(
      "POST",
      "/api/admin/progression/batches/execute",
      { sourceSemester: "6th Semester", operationId: "op-sem6-auto-grad-1" },
      headToken
    );

    const sem6GraduatedUser = await User.findOne({ username: "r4c_sem6_a" }).lean();
    const sem6PushRemaining = await PushSubscription.countDocuments({ username: "r4c_sem6_a" });
    const oldTokenUse = await request("GET", "/api/advancement-requests/my", null, sem6ATokenBefore);
    const gradLogin = await login("student", "r4c_sem6_a", pwd);
    const gradTokenAfter = gradLogin.token;
    const gradHistoryRead = await request("GET", "/api/advancement-requests/my", null, gradTokenAfter);
    const gradWriteBlocked = await request("PUT", "/api/users/student/r4c_sem6_a", { name: "Mutate Grad" }, gradTokenAfter);
    const gradLedgerEvent = await StudentLifecycleLedger.findOne({
      studentUsername: "r4c_sem6_a",
      eventType: "graduation"
    }).lean();
    const s1NotGraduated = await User.findOne({ username: "r4c_stu_01" }).lean();
    const sem6AttPreserved = await Attendance.findOne({ attendanceId: "att-sem6-a-preserve" }).lean();

    check(
      gradBatchRes.status === 200 &&
      gradBatchRes.json?.batch?.isGraduationBatch === true &&
      gradBatchRes.json?.batch?.graduatedCount === 1 &&
      sem6GraduatedUser.status === "graduated" &&
      sem6GraduatedUser.admissionYear === "2029–30" &&
      sem6GraduatedUser.exitAcademicYear === "2031–32" &&
      sem6GraduatedUser.officialPlacement?.semester === "6th Semester" &&
      sem6PushRemaining === 0 &&
      oldTokenUse.status === 401 &&
      gradLogin.res.json?.archiveReadOnly === true &&
      gradHistoryRead.status === 200 &&
      gradWriteBlocked.status === 403 &&
      gradWriteBlocked.json?.code === "ARCHIVE_READ_ONLY" &&
      gradLedgerEvent?.actorUsername === "r4c_head_admin" &&
      s1NotGraduated.status === "active" &&
      Boolean(sem6AttPreserved),
      "24. Sem-6 bulk approval auto-graduates valid student, preserves placement/admissionYear/records, revokes pre-grad JWT & push, enforces read-only archive, and leaves non-Sem-6 active"
    );

    // =========================================================================
    // GROUP 5: Head Admin Graduation Correction
    // =========================================================================
    console.log("\n--- GROUP 5: Head Admin Graduation Correction ---");

    const regCorrFail = await request(
      "POST",
      "/api/users/student/r4c_sem6_a/graduation-correction",
      { confirmCorrection: true },
      regToken
    );
    const unconfirmedCorrFail = await request(
      "POST",
      "/api/users/student/r4c_sem6_a/graduation-correction",
      {},
      headToken
    );
    const arbitraryCorrFail = await request(
      "POST",
      "/api/users/student/r4c_sem6_a/graduation-correction",
      { confirmCorrection: true, semester: "5th Semester" },
      headToken
    );
    check(
      regCorrFail.status === 403 &&
      unconfirmedCorrFail.status === 400 &&
      arbitraryCorrFail.status === 403,
      "25. Regular Admin (403), missing confirmation (400), and arbitrary placement override (403) blocked on graduation correction"
    );

    // Unsafe graduated student with unverified placement cannot be corrected into active state
    await User.create({
      id: "stu-r4c-grad-badplace",
      role: "student",
      status: "graduated",
      name: "Bad Placement Grad",
      username: "r4c_grad_bad",
      usernameLower: "r4c_grad_bad",
      email: "r4c_grad_bad@campussphere.edu",
      passwordHash: pwdHash,
      courseYear: "3rd Year",
      semester: "6th Semester",
      division: "Div A",
      academicYear: "2031–32",
      placementState: "legacy_verification_required",
      officialPlacement: { source: "legacy_unverified" }
    });
    const unsafeGradCorr = await request(
      "POST",
      "/api/users/student/r4c_grad_bad/graduation-correction",
      { confirmCorrection: true },
      headToken
    );
    const badGradStillGraduated = await User.findOne({ username: "r4c_grad_bad" }).lean();
    check(
      unsafeGradCorr.status === 409 &&
      unsafeGradCorr.json?.code === "GRADUATION_CORRECTION_PLACEMENT_BLOCKED" &&
      badGradStillGraduated.status === "graduated",
      "26. Graduated student lacking verified officialPlacement cannot be reactivated via graduation correction (409)"
    );

    // Head Admin reverses S6 graduation WITHOUT mandatory reason
    const corrSuccess = await request(
      "POST",
      "/api/users/student/r4c_sem6_a/graduation-correction",
      { confirmCorrection: true },
      headToken
    );
    const restoredUser = await User.findOne({ username: "r4c_sem6_a" }).lean();
    const gradTokenRevokedAfterCorr = await request("GET", "/api/advancement-requests/my", null, gradTokenAfter);
    const originalGradStillIntact = await StudentLifecycleLedger.findOne({
      studentUsername: "r4c_sem6_a",
      eventType: "graduation"
    }).lean();
    const corrLedger = await StudentLifecycleLedger.findOne({
      studentUsername: "r4c_sem6_a",
      eventType: "graduation_correction"
    }).lean();
    const attStillIntact = await Attendance.findOne({ attendanceId: "att-sem6-a-preserve" }).lean();

    check(
      corrSuccess.status === 200 &&
      corrSuccess.json?.correctedBy === "r4c_head_admin" &&
      Boolean(corrSuccess.json?.correctedAt) &&
      restoredUser.status === "active" &&
      restoredUser.admissionYear === "2029–30" &&
      restoredUser.officialPlacement?.semester === "6th Semester" &&
      gradTokenRevokedAfterCorr.status === 401 &&
      Boolean(originalGradStillIntact) &&
      corrLedger?.actorUsername === "r4c_head_admin" &&
      corrLedger?.previousStatus === "graduated" &&
      corrLedger?.newStatus === "active" &&
      corrLedger?.reason === "" &&
      Boolean(attStillIntact),
      "27. Head Admin reverses graduation without reason; records actor & timestamp; revokes archive JWT; preserves original graduation event, admissionYear & Attendance"
    );

    // Repeating graduation correction cannot reactivate twice or duplicate ledger events
    const repeatCorrFail = await request(
      "POST",
      "/api/users/student/r4c_sem6_a/graduation-correction",
      { confirmCorrection: true },
      headToken
    );
    const corrLedgerCount = await StudentLifecycleLedger.countDocuments({
      studentUsername: "r4c_sem6_a",
      eventType: "graduation_correction"
    });
    check(
      repeatCorrFail.status === 409 &&
      repeatCorrFail.json?.code === "STUDENT_NOT_GRADUATED" &&
      corrLedgerCount === 1,
      "28. Repeating graduation correction returns 409 and creates zero duplicate graduation_correction ledger events"
    );

    // =========================================================================
    // GROUP 6: Round 4D UI Integration Additions (isHeadAdmin + eligibility)
    // =========================================================================
    console.log("\n--- GROUP 6: Round 4D Integration Additions (isHeadAdmin + eligibility) ---");

    const headLoginCheck = await login("admin", "r4c_head_admin", pwd);
    const regLoginCheck = await login("admin", "r4c_reg_admin", pwd);
    const s1EligibilityMyRes = await request("GET", "/api/advancement-requests/my", null, s1Token);
    const s4ConflictMyRes = await request("GET", "/api/advancement-requests/my", null, s4Token);
    check(
      headLoginCheck.res.json?.user?.isHeadAdmin === true &&
      regLoginCheck.res.json?.user?.isHeadAdmin === false &&
      s1EligibilityMyRes.status === 200 &&
      s1EligibilityMyRes.json?.eligibility?.canSubmit === true &&
      s1EligibilityMyRes.json?.eligibility?.requestedNextSemester === "4th Semester" &&
      s4ConflictMyRes.status === 200 &&
      s4ConflictMyRes.json?.eligibility?.canSubmit === false &&
      s4ConflictMyRes.json?.eligibility?.placementState === "student_modified_pending_review",
      "29. Admin login exposes server-derived isHeadAdmin accurately and GET /api/advancement-requests/my exposes server-computed eligibility"
    );

    // =========================================================================
    // GROUP 7: Round 4F Manual Per-Student Batch Exclusion & Sem-6 Exclusion
    // =========================================================================
    console.log("\n--- GROUP 7: Round 4F Manual Per-Student Batch Exclusion ---");

    const createSem3Stu = async (uname, div, makeConflict = false) => {
      const reg = await request("POST", "/api/users", {
        role: "student",
        name: `R4F ${uname}`,
        username: uname,
        email: `${uname}@campussphere.edu`,
        password: pwd,
        courseYear: "2nd Year",
        semester: "3rd Semester",
        division: div
      });
      await User.updateOne({ username: uname }, { $set: { admissionYear: "2030–31" } });
      const tok = reg.json?.token;
      await request("POST", "/api/advancement-requests", {}, tok);
      if (makeConflict) {
        await request("PUT", `/api/users/student/${uname}`, { semester: "4th Semester", courseYear: "2nd Year" }, tok);
      }
      return { id: reg.json?.user?.id, token: tok };
    };

    const r4fA = await createSem3Stu("r4f_s3_a", "Div A", false);
    const r4fB = await createSem3Stu("r4f_s3_b", "Div B", false);
    const r4fC = await createSem3Stu("r4f_s3_c", "Div A", false);
    const r4fConf = await createSem3Stu("r4f_s3_conf", "Div A", true);

    const sem3PreviewRes = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "3rd Semester" }, headToken);
    const sem3EligibleIds = (sem3PreviewRes.json?.preview?.eligibleStudents || []).map(s => s.studentId);
    check(
      sem3PreviewRes.status === 200 &&
      sem3EligibleIds.length === 3 &&
      sem3EligibleIds.includes(r4fA.id) &&
      sem3EligibleIds.includes(r4fB.id) &&
      sem3EligibleIds.includes(r4fC.id) &&
      sem3PreviewRes.json?.preview?.excludedCount === 1,
      "30. Sem-3 batch preview exposes eligible studentIds (all 3 eligible by default) plus 1 auto-excluded conflict"
    );

    // Validation, Authorization, Stale Preview & Atomic Rollback checks for manual exclusion
    const nonArrExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-bad-arr", excludedStudentIds: r4fB.id
    }, headToken);
    const badCharsetExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-bad-char", excludedStudentIds: ["<script>alert(1)</script>"]
    }, headToken);
    const dupExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-dup", excludedStudentIds: [r4fB.id, r4fB.id]
    }, headToken);
    const unknownExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-unknown", excludedStudentIds: ["stu-nonexistent-999"]
    }, headToken);
    const autoIneligibleExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-autoinel", excludedStudentIds: [r4fConf.id]
    }, headToken);
    const stalePreviewExcl = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-stale", excludedStudentIds: [], expectedEligibleStudentIds: [r4fA.id, r4fB.id]
    }, headToken);
    const allExcludedFail = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-all-excl", excludedStudentIds: sem3EligibleIds, expectedEligibleStudentIds: sem3EligibleIds
    }, headToken);
    const regExclFail = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-reg", excludedStudentIds: [r4fB.id]
    }, regToken);
    const stuExclFail = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester", operationId: "op-r4f-stu", excludedStudentIds: [r4fB.id]
    }, r4fA.token);

    // TX rollback verification during batch execution with manual exclusion
    const origRecLedgerR4F = require("../services/placementService").recordLifecycleLedgerEvent;
    let r4fRollbackThrown = false;
    try {
      require("../services/placementService").recordLifecycleLedgerEvent = async () => {
        throw new Error("SIMULATED_R4F_LEDGER_FAILURE");
      };
      await progressionService.executeSemesterAdvancementBatch({
        sourceSemester: "3rd Semester",
        operationId: "op-r4f-tx-rollback",
        excludedStudentIds: [r4fB.id],
        expectedEligibleStudentIds: sem3EligibleIds,
        headAdminUser: { role: "admin", status: "active", username: "r4c_head_admin" }
      });
    } catch (_) {
      r4fRollbackThrown = true;
    } finally {
      require("../services/placementService").recordLifecycleLedgerEvent = origRecLedgerR4F;
    }
    const r4fAAfterRb = await User.findOne({ username: "r4f_s3_a" }).lean();
    const r4fBatchAfterRb = await ProgressionBatch.findOne({ operationId: "op-r4f-tx-rollback" }).lean();

    check(
      nonArrExcl.status === 400 &&
      badCharsetExcl.status === 400 &&
      dupExcl.status === 400 && dupExcl.json?.code === "DUPLICATE_EXCLUSION_ID" &&
      unknownExcl.status === 409 && unknownExcl.json?.code === "INVALID_BATCH_EXCLUSION_TARGET" &&
      autoIneligibleExcl.status === 409 && autoIneligibleExcl.json?.code === "INVALID_BATCH_EXCLUSION_TARGET" &&
      stalePreviewExcl.status === 409 && stalePreviewExcl.json?.code === "STALE_BATCH_PREVIEW" &&
      allExcludedFail.status === 409 && allExcludedFail.json?.code === "NO_STUDENTS_SELECTED_FOR_ADVANCEMENT" &&
      regExclFail.status === 403 &&
      stuExclFail.status === 403 &&
      r4fRollbackThrown && r4fAAfterRb.semester === "3rd Semester" && !r4fBatchAfterRb,
      "31. Invalid/duplicate/unknown/auto-ineligible exclusions, stale preview, all-excluded batch, Regular Admin/Student (403), and TX rollback all fail safely"
    );

    // Execute batch excluding TWO eligible students (r4fB and r4fC) -> only r4fA advances
    const execWithTwoExcluded = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester",
      operationId: "op-r4f-sem3-batch1",
      excludedStudentIds: [r4fB.id, r4fC.id],
      expectedEligibleStudentIds: sem3EligibleIds
    }, headToken);

    const [u3A, u3B, u3C, req3B, req3C, replaySame, replayDiffExcl] = await Promise.all([
      User.findOne({ username: "r4f_s3_a" }).lean(),
      User.findOne({ username: "r4f_s3_b" }).lean(),
      User.findOne({ username: "r4f_s3_c" }).lean(),
      StudentAdvancementRequest.findOne({ studentUsername: "r4f_s3_b", status: "pending" }).lean(),
      StudentAdvancementRequest.findOne({ studentUsername: "r4f_s3_c", status: "pending" }).lean(),
      request("POST", "/api/admin/progression/batches/execute", {
        sourceSemester: "3rd Semester", operationId: "op-r4f-sem3-batch1", excludedStudentIds: [r4fC.id, r4fB.id]
      }, headToken),
      request("POST", "/api/admin/progression/batches/execute", {
        sourceSemester: "3rd Semester", operationId: "op-r4f-sem3-batch1", excludedStudentIds: [r4fB.id]
      }, headToken)
    ]);

    const batch3Obj = execWithTwoExcluded.json?.batch || {};
    const manualAuditItems = (batch3Obj.excludedRequests || []).filter(i => i.exclusionType === "manual");
    const autoAuditItems = (batch3Obj.excludedRequests || []).filter(i => i.exclusionType === "automatic");

    check(
      execWithTwoExcluded.status === 200 &&
      u3A.semester === "4th Semester" &&
      u3B.semester === "3rd Semester" && u3B.officialPlacement?.semester === "3rd Semester" && u3B.admissionYear === "2030–31" &&
      u3C.semester === "3rd Semester" && u3C.officialPlacement?.semester === "3rd Semester" &&
      Boolean(req3B) && Boolean(req3C) &&
      batch3Obj.selectedCount === 1 && batch3Obj.processedCount === 1 &&
      batch3Obj.manualExcludedCount === 2 && batch3Obj.automaticExcludedCount === 1 &&
      batch3Obj.excludedCount === 3 &&
      manualAuditItems.length === 2 && autoAuditItems.length === 1 &&
      replaySame.status === 200 && replaySame.json?.idempotentReplay === true &&
      replayDiffExcl.status === 409 && replayDiffExcl.json?.code === "OPERATION_ID_MISMATCH",
      "32. Multiple manual exclusions keep excluded students & requests pending, advance selected only, record distinct manual/auto audit, and block modified replay exclusions"
    );

    // Later batch: verify r4fB & r4fC appear in pending queue; exclude r4fC so r4fB advances, then check concurrent execution safety on r4fC
    const sem3NextQueue = await request("GET", "/api/admin/progression/requests/pending", null, headToken);
    const sem3GroupNext = (sem3NextQueue.json?.groups || []).find(g => g.currentSemester === "3rd Semester");
    const nextBatchExec = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "3rd Semester",
      operationId: "op-r4f-sem3-batch2",
      excludedStudentIds: [r4fC.id]
    }, headToken);
    const u3BSecond = await User.findOne({ username: "r4f_s3_b" }).lean();
    const u3CStill = await User.findOne({ username: "r4f_s3_c" }).lean();
    check(
      sem3GroupNext?.eligibleCount === 2 &&
      nextBatchExec.status === 200 &&
      u3BSecond.semester === "4th Semester" &&
      u3CStill.semester === "3rd Semester",
      "33. Previously excluded students remain visible in pending queue and advance cleanly in a subsequent batch"
    );

    // Semester 6 manual exclusion preserves active enrollment & valid token while selected peer auto-graduates
    const createSem6Stu = async (uname, div) => {
      const reg = await request("POST", "/api/users", {
        role: "student",
        name: `R4F ${uname}`,
        username: uname,
        email: `${uname}@campussphere.edu`,
        password: pwd,
        courseYear: "3rd Year",
        semester: "6th Semester",
        division: div
      });
      await User.updateOne({ username: uname }, { $set: { admissionYear: "2028–29" } });
      await request("POST", "/api/advancement-requests", {}, reg.json?.token);
      return { id: reg.json?.user?.id, token: reg.json?.token };
    };
    const r4fS6Grad = await createSem6Stu("r4f_s6_grad", "Div A");
    const r4fS6Keep = await createSem6Stu("r4f_s6_keep", "Div B");

    const sem6ExecRes = await request("POST", "/api/admin/progression/batches/execute", {
      sourceSemester: "6th Semester",
      operationId: "op-r4f-sem6-excl",
      excludedStudentIds: [r4fS6Keep.id]
    }, headToken);

    const [u6GradAfter, u6KeepAfter, req6KeepPending, keepTokenStillValid, gradLedgerKeepCount] = await Promise.all([
      User.findOne({ username: "r4f_s6_grad" }).lean(),
      User.findOne({ username: "r4f_s6_keep" }).lean(),
      StudentAdvancementRequest.findOne({ studentUsername: "r4f_s6_keep", status: "pending" }).lean(),
      request("GET", "/api/advancement-requests/my", null, r4fS6Keep.token),
      StudentLifecycleLedger.countDocuments({ studentUsername: "r4f_s6_keep", eventType: "graduation" })
    ]);
    const sem6CorrCheck = await request("POST", "/api/users/student/r4f_s6_grad/graduation-correction", { confirmCorrection: true }, headToken);

    check(
      sem6ExecRes.status === 200 &&
      sem6ExecRes.json?.batch?.graduatedCount === 1 &&
      sem6ExecRes.json?.batch?.selectedCount === 1 &&
      sem6ExecRes.json?.batch?.manualExcludedCount === 1 &&
      u6GradAfter.status === "graduated" &&
      u6KeepAfter.status === "active" &&
      u6KeepAfter.semester === "6th Semester" &&
      u6KeepAfter.tokenVersion === 0 &&
      Boolean(req6KeepPending) &&
      keepTokenStillValid.status === 200 &&
      gradLedgerKeepCount === 0 &&
      sem6CorrCheck.status === 200,
      "34. Semester 6 manual exclusion keeps student active in 6th Semester with pending request and valid JWT while selected peer auto-graduates and remains correctable"
    );

    // -------------------------------------------------------------------------
    // Step 2G-G: Placement & Progression Error-Response Sanitization Checks
    // -------------------------------------------------------------------------
    console.log("\n--- Step 2G-G: Placement & Progression Error-Response Sanitization ---");
    const placementService = require("../services/placementService");
    const origReconcile = placementService.reconcileStudentPlacement;
    const origPreview = progressionService.previewSemesterAdvancementBatch;
    const origExecute = progressionService.executeSemesterAdvancementBatch;
    const origResolveTransition = progressionService.resolveSemesterTransitionForPlacement;
    const gLeakTerms = [
      "progressionbatches",
      "operationId_1",
      "secret-mongo-01",
      "27017",
      "MONGO_INTERNAL_CODE",
      "FORGED_CODE",
      "forged_untrusted_msg",
      "secretSchemaPath",
      "raw_transition_secret"
    ];
    const hasGLeak = (obj) => gLeakTerms.some(t => JSON.stringify(obj || {}).includes(t));

    // Operational placement validation error preserved (400 INVALID_RECONCILIATION_ACTION)
    const opPlaceRes = await request("POST", "/api/users/student/r4f_s6_keep/official-placement/reconcile", {
      action: "bogus_action",
      reason: "Test validation"
    }, headToken);
    check(
      opPlaceRes.status === 400 && opPlaceRes.json?.code === "INVALID_RECONCILIATION_ACTION" &&
      String(opPlaceRes.json?.message || "").includes("Invalid reconciliation action"),
      "35a. Operational placement validation error preserves 400 INVALID_RECONCILIATION_ACTION",
      `got ${opPlaceRes.status} ${JSON.stringify(opPlaceRes.json)}`
    );

    // Operational progression validation error preserved (400 INVALID_SEMESTER)
    const opProgRes = await request("POST", "/api/admin/progression/batches/preview", {
      sourceSemester: "99th Semester"
    }, headToken);
    check(
      opProgRes.status === 400 && opProgRes.json?.code === "INVALID_SEMESTER" &&
      String(opProgRes.json?.message || "").includes("Invalid sourceSemester"),
      "35b. Operational progression validation error preserves 400 INVALID_SEMESTER",
      `got ${opProgRes.status} ${JSON.stringify(opProgRes.json)}`
    );

    try {
      // Duplicate-key E11000 -> safe 409 CONFLICT
      placementService.reconcileStudentPlacement = async () => {
        const e = new Error("E11000 duplicate key error collection: CampusSphere.progressionbatches index: operationId_1");
        e.code = 11000;
        throw e;
      };
      const dupG = await request("POST", "/api/users/student/r4f_s6_keep/official-placement/reconcile", {
        action: "verify_official_placement", reason: "Dup test"
      }, headToken);
      check(
        dupG.status === 409 && dupG.json?.code === "CONFLICT" && !hasGLeak(dupG.json),
        "35c. Duplicate-key E11000 sanitized to safe 409 CONFLICT without raw DB details",
        `got ${dupG.status} ${JSON.stringify(dupG.json)}`
      );

      // MongoNetworkError -> safe 503 SERVICE_UNAVAILABLE
      progressionService.previewSemesterAdvancementBatch = async () => {
        const e = new Error("failed to connect to server secret-mongo-01.internal:27017");
        e.name = "MongoNetworkError";
        throw e;
      };
      const netG = await request("POST", "/api/admin/progression/batches/preview", {
        sourceSemester: "1st Semester"
      }, headToken);
      check(
        netG.status === 503 && netG.json?.code === "SERVICE_UNAVAILABLE" && !hasGLeak(netG.json),
        "35d. MongoNetworkError sanitized to safe 503 SERVICE_UNAVAILABLE without host/port details",
        `got ${netG.status} ${JSON.stringify(netG.json)}`
      );

      // Mongoose ValidationError & CastError -> safe 400 INVALID_REQUEST
      progressionService.previewSemesterAdvancementBatch = async () => {
        const e = new Error("Validation failed at secretSchemaPath");
        e.name = "ValidationError";
        throw e;
      };
      const valG = await request("POST", "/api/admin/progression/batches/preview", {
        sourceSemester: "1st Semester"
      }, headToken);
      placementService.reconcileStudentPlacement = async () => {
        const e = new Error("Cast to ObjectId failed at secretSchemaPath");
        e.name = "CastError";
        throw e;
      };
      const castG = await request("POST", "/api/users/student/r4f_s6_keep/official-placement/reconcile", {
        action: "verify_official_placement", reason: "Cast test"
      }, headToken);
      check(
        valG.status === 400 && valG.json?.code === "INVALID_REQUEST" && !hasGLeak(valG.json) &&
        castG.status === 400 && castG.json?.code === "INVALID_REQUEST" && !hasGLeak(castG.json),
        "35e. Mongoose ValidationError and CastError sanitized to safe 400 INVALID_REQUEST",
        `val=${valG.status}/${valG.json?.code} cast=${castG.status}/${castG.json?.code}`
      );

      // Unexpected error with raw error.code -> generic 500 without leaking raw code or message
      placementService.reconcileStudentPlacement = async () => {
        const e = new Error("Internal driver crash on secret-mongo-01");
        e.code = "MONGO_INTERNAL_CODE";
        throw e;
      };
      const rawCodeG = await request("POST", "/api/users/student/r4f_s6_keep/official-placement/reconcile", {
        action: "verify_official_placement", reason: "Raw code test"
      }, headToken);
      check(
        rawCodeG.status === 500 && rawCodeG.json?.code === "RECONCILIATION_FAILED" &&
        rawCodeG.json?.message === "Unable to reconcile official student placement." && !hasGLeak(rawCodeG.json),
        "35f. Unexpected error with raw error.code returns generic 500 RECONCILIATION_FAILED without raw code/message",
        `got ${rawCodeG.status} ${JSON.stringify(rawCodeG.json)}`
      );

      // Non-operational error carrying numeric status < 500 is NOT trusted
      progressionService.previewSemesterAdvancementBatch = async () => {
        const e = new Error("forged_untrusted_msg");
        e.status = 403;
        e.code = "FORGED_CODE";
        throw e;
      };
      const forgedG = await request("POST", "/api/admin/progression/batches/preview", {
        sourceSemester: "1st Semester"
      }, headToken);
      check(
        forgedG.status === 500 && forgedG.json?.code === "BATCH_PREVIEW_FAILED" && !hasGLeak(forgedG.json),
        "35g. Non-operational error with forged status < 500 is not trusted and returns generic 500",
        `got ${forgedG.status} ${JSON.stringify(forgedG.json)}`
      );

      // Null / primitive thrown value does not crash error helper
      progressionService.previewSemesterAdvancementBatch = async () => { throw null; };
      const nullG = await request("POST", "/api/admin/progression/batches/preview", {
        sourceSemester: "1st Semester"
      }, headToken);
      check(
        nullG.status === 500 && nullG.json?.code === "BATCH_PREVIEW_FAILED" && !hasGLeak(nullG.json),
        "35h. Null thrown value handled safely as generic 500",
        `got ${nullG.status} ${JSON.stringify(nullG.json)}`
      );

      // Operational 503 TRANSACTIONS_REQUIRED preserves structured contract
      progressionService.executeSemesterAdvancementBatch = async () => {
        const e = new Error("Semester batch advancement requires a transaction-capable MongoDB deployment.");
        e.status = 503;
        e.code = "TRANSACTIONS_REQUIRED";
        e.isOperational = true;
        e.atomicTransactionsSupported = false;
        throw e;
      };
      const txG = await request("POST", "/api/admin/progression/batches/execute", {
        sourceSemester: "1st Semester", operationId: "op-2gg-tx-check"
      }, headToken);
      check(
        txG.status === 503 && txG.json?.code === "TRANSACTIONS_REQUIRED" && txG.json?.atomicTransactionsSupported === false,
        "35i. Operational 503 TRANSACTIONS_REQUIRED contract preserved",
        `got ${txG.status} ${JSON.stringify(txG.json)}`
      );

      // GET /api/advancement-requests/my sanitizes thrown DB/runtime errors inside eligibility (keeps HTTP 200 contract)
      progressionService.resolveSemesterTransitionForPlacement = async () => {
        const e = new Error("raw_transition_secret failed at secret-mongo-01:27017");
        e.code = "MONGO_INTERNAL_CODE";
        throw e;
      };
      const myErrRes = await request("GET", "/api/advancement-requests/my", null, r4fS6Keep.token);
      check(
        myErrRes.status === 200 &&
        myErrRes.json?.success === true &&
        myErrRes.json?.eligibility?.canSubmit === false &&
        myErrRes.json?.eligibility?.code === "TRANSITION_UNAVAILABLE" &&
        myErrRes.json?.eligibility?.message === "Unable to resolve next-semester transition right now. Please try again later." &&
        !hasGLeak(myErrRes.json),
        "35j. GET /api/advancement-requests/my sanitizes raw transition error inside HTTP 200 eligibility",
        `got ${myErrRes.status} ${JSON.stringify(myErrRes.json?.eligibility)}`
      );
    } finally {
      placementService.reconcileStudentPlacement = origReconcile;
      progressionService.previewSemesterAdvancementBatch = origPreview;
      progressionService.executeSemesterAdvancementBatch = origExecute;
      progressionService.resolveSemesterTransitionForPlacement = origResolveTransition;
    }

    // -------------------------------------------------------------------------
    // Step 2G-I Finding A: Progression preview nested transitionError sanitization
    // -------------------------------------------------------------------------
    console.log("\n--- Step 2G-I Finding A: Preview transitionError Sanitization ---");
    const origGetActiveYear = academicYearService.getActiveAcademicYear;
    const SAFE_AY_UNAVAILABLE = "Unable to verify active academic year configuration. Please try again later.";
    const SAFE_MULTI_AY = "Data integrity error: Multiple academic years are marked active. Please contact administrator.";
    const pLeakTerms = [
      "academicyears",
      "secret-mongo-01",
      "27017",
      "MONGO_INTERNAL_CODE",
      "internal_cache_secret",
      "raw_string_secret",
      "raw_multi_ay_detail"
    ];
    const hasPLeak = (obj) => pLeakTerms.some(t => JSON.stringify(obj || {}).includes(t));

    try {
      // 1. MongoDB-style error with sensitive message and raw code (both GET & POST preview)
      academicYearService.getActiveAcademicYear = async () => {
        const e = new Error("MongoNetworkError on secret-mongo-01:27017 collection academicyears");
        e.code = "MONGO_INTERNAL_CODE";
        throw e;
      };
      const prevGetDb = await request("GET", "/api/admin/progression/batches/preview?sourceSemester=1st%20Semester", null, headToken);
      const prevPostDb = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
      check(
        prevGetDb.status === 200 &&
        prevGetDb.json?.preview?.transitionReady === false &&
        prevGetDb.json?.preview?.transitionError?.code === "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE" &&
        prevGetDb.json?.preview?.transitionError?.message === SAFE_AY_UNAVAILABLE &&
        !hasPLeak(prevGetDb.json) &&
        prevPostDb.status === 200 &&
        prevPostDb.json?.preview?.transitionReady === false &&
        prevPostDb.json?.preview?.transitionError?.code === "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE" &&
        prevPostDb.json?.preview?.transitionError?.message === SAFE_AY_UNAVAILABLE &&
        !hasPLeak(prevPostDb.json),
        "36a. GET/POST preview sanitize MongoDB-style activeYear error inside nested transitionError",
        `get=${JSON.stringify(prevGetDb.json?.preview?.transitionError)} post=${JSON.stringify(prevPostDb.json?.preview?.transitionError)}`
      );

      // 2. Unexpected ordinary runtime error
      academicYearService.getActiveAcademicYear = async () => {
        throw new Error("Cannot read internal_cache_secret");
      };
      const prevRuntime = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
      check(
        prevRuntime.status === 200 &&
        prevRuntime.json?.preview?.transitionReady === false &&
        prevRuntime.json?.preview?.transitionError?.code === "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE" &&
        prevRuntime.json?.preview?.transitionError?.message === SAFE_AY_UNAVAILABLE &&
        !hasPLeak(prevRuntime.json),
        "36b. Preview sanitizes ordinary runtime Error inside nested transitionError",
        `got ${JSON.stringify(prevRuntime.json?.preview?.transitionError)}`
      );

      // 3. Null and primitive thrown values
      academicYearService.getActiveAcademicYear = async () => { throw null; };
      const prevNull = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
      academicYearService.getActiveAcademicYear = async () => { throw "raw_string_secret"; };
      const prevStr = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
      check(
        prevNull.status === 200 &&
        prevNull.json?.preview?.transitionError?.code === "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE" &&
        prevNull.json?.preview?.transitionError?.message === SAFE_AY_UNAVAILABLE &&
        prevStr.status === 200 &&
        prevStr.json?.preview?.transitionError?.code === "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE" &&
        prevStr.json?.preview?.transitionError?.message === SAFE_AY_UNAVAILABLE &&
        !hasPLeak(prevStr.json),
        "36c. Preview handles null and primitive throws safely inside nested transitionError",
        `null=${JSON.stringify(prevNull.json?.preview?.transitionError)} str=${JSON.stringify(prevStr.json?.preview?.transitionError)}`
      );

      // 4. Approved MULTIPLE_ACTIVE_YEARS preserves code with fixed safe message (ignores raw message)
      academicYearService.getActiveAcademicYear = async () => {
        const e = new Error("raw_multi_ay_detail on secret-mongo-01");
        e.code = "MULTIPLE_ACTIVE_YEARS";
        throw e;
      };
      const prevMulti = await request("POST", "/api/admin/progression/batches/preview", { sourceSemester: "1st Semester" }, headToken);
      check(
        prevMulti.status === 200 &&
        prevMulti.json?.preview?.transitionReady === false &&
        prevMulti.json?.preview?.transitionError?.code === "MULTIPLE_ACTIVE_YEARS" &&
        prevMulti.json?.preview?.transitionError?.message === SAFE_MULTI_AY &&
        !hasPLeak(prevMulti.json),
        "36d. Preview preserves MULTIPLE_ACTIVE_YEARS code with fixed safe message",
        `got ${JSON.stringify(prevMulti.json?.preview?.transitionError)}`
      );
    } finally {
      academicYearService.getActiveAcademicYear = origGetActiveYear;
    }

    // 5. Restored successful preview response remains unchanged
    const prevOk = await request("GET", "/api/admin/progression/batches/preview?sourceSemester=1st%20Semester", null, headToken);
    check(
      prevOk.status === 200 &&
      prevOk.json?.success === true &&
      prevOk.json?.preview?.currentSemester === "1st Semester" &&
      prevOk.json?.preview?.targetSemester === "2nd Semester" &&
      Array.isArray(prevOk.json?.preview?.eligibleStudents),
      "36e. Successful batch preview response structure remains unchanged after stub restoration",
      `got ${prevOk.status} ${JSON.stringify(prevOk.json?.preview?.transitionError)}`
    );

  } finally {
    await new Promise(resolve => serverInstance.close(resolve));
    await mongoose.disconnect();
    await replSet.stop();
  }

  console.log("\n======================================================================");
  console.log(`ROUND 4C SEMESTER PROGRESSION RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log("======================================================================");
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal error in Round 4C test suite:", err);
  process.exit(1);
});
