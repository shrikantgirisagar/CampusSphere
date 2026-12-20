// scripts/test-account-lifecycle-foundation.js
// Comprehensive verification suite for Round 2: Account Lifecycle Foundation
// Covers Student, Faculty, Administrator, Active Roster Isolation, Historical Record Preservation,
// Strict Deletion Guards, Graduated Archive Access, Placement Validation, Server Academic-Year Rules,
// and Legacy Backfill Migration (--dry-run / --apply).

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_round2_lifecycle_secret_key_32_characters_long";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.HEAD_ADMIN_USERNAMES = "life_admin_1";

const assert = require("assert");
const http = require("http");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AcademicStore = require("../models/AcademicStore");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark");
const Assignment = require("../models/Assignment");
const Note = require("../models/Note");
const Notice = require("../models/Notice");
const PushSubscription = require("../models/PushSubscription");
const { runLifecycleMigration } = require("./migrate-user-lifecycle-status");

const TEST_PORT = 3194;
let passed = 0;
let failed = 0;

function check(condition, label, details = "") {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${label}${details ? ` (${details})` : ""}`);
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

function request(method, reqPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, `http://127.0.0.1:${TEST_PORT}`);
    const headers = {};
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
        resolve({ status: res.statusCode, headers: res.headers, json, raw });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND 2: ACCOUNT LIFECYCLE FOUNDATION TEST SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_lifecycle_test", storageEngine: "wiredTiger" }
  });
  const baseUri = replSet.getUri();
  const parsed = new URL(baseUri);
  parsed.pathname = "/CampusSphere_lifecycle_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  try {
    const defaultPwd = "Password@123!";
    const pwdHash = await hashPassword(defaultPwd);

    // Seed baseline admins + faculty (zero AcademicYear initially to verify Decision 3 fail-closed)
    await User.create([
      {
        id: "adm-life-1",
        role: "admin",
        name: "Primary Admin",
        username: "life_admin_1",
        email: "life_admin_1@bcca.edu",
        passwordHash: pwdHash
      },
      {
        id: "adm-life-2",
        role: "admin",
        name: "Secondary Admin",
        username: "life_admin_2",
        email: "life_admin_2@bcca.edu",
        passwordHash: pwdHash
      },
      {
        id: "fac-life-1",
        role: "faculty",
        name: "Prof. Lifecycle One",
        username: "life_faculty_1",
        email: "life_faculty_1@bcca.edu",
        passwordHash: pwdHash,
        subject: "cprog",
        subjects: ["cprog"],
        division: "Both Divisions"
      },
      {
        id: "fac-life-2",
        role: "faculty",
        name: "Prof. Lifecycle Two",
        username: "life_faculty_2",
        email: "life_faculty_2@bcca.edu",
        passwordHash: pwdHash,
        subject: "dbms",
        subjects: ["dbms"],
        division: "Div A"
      }
    ]);

    const adm1Login = await request("POST", "/api/auth/login", { role: "admin", username: "life_admin_1", password: defaultPwd });
    const adm2Login = await request("POST", "/api/auth/login", { role: "admin", username: "life_admin_2", password: defaultPwd });
    const fac1Login = await request("POST", "/api/auth/login", { role: "faculty", username: "life_faculty_1", password: defaultPwd });
    const fac2Login = await request("POST", "/api/auth/login", { role: "faculty", username: "life_faculty_2", password: defaultPwd });
    const adm1Token = adm1Login.json?.token;
    const adm2Token = adm2Login.json?.token;
    const fac1Token = fac1Login.json?.token;
    let fac2Token = fac2Login.json?.token;

    // =========================================================================
    // GROUP 1: Schema Validation & Academic-Year Server-Controlled Registration
    // =========================================================================
    console.log("--- GROUP 1: Schema Rules & Decision 3 Registration ---");

    // 1. Cross-role status validation fails closed on schema
    let invalidRoleStatusCaught = false;
    try {
      await User.create({
        id: "bad-role-stat",
        role: "faculty",
        status: "graduated",
        name: "Invalid Status Fac",
        username: "bad_fac_stat",
        passwordHash: pwdHash
      });
    } catch (e) {
      invalidRoleStatusCaught = String(e.message || "").includes("INVALID_ACCOUNT_STATUS_FOR_ROLE");
    }
    check(invalidRoleStatusCaught, "User schema rejects cross-role invalid status (faculty + graduated)");

    // 2. Missing active AcademicYear causes POST /api/users student registration to fail safely
    const noYearReg = await request("POST", "/api/users", {
      role: "student",
      name: "No Year Student",
      username: "noyear_stu_01",
      email: "noyear_stu_01@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    check(
      noYearReg.status === 400 && noYearReg.json?.code === "ACTIVE_ACADEMIC_YEAR_REQUIRED",
      "Student registration fails safely when no active AcademicYear is configured (400 ACTIVE_ACADEMIC_YEAR_REQUIRED)"
    );

    // Seed active AcademicYear "2026–27" and historical AcademicYear "2025–26"
    await AcademicYear.create([
      {
        yearCode: "2025–26",
        title: "Academic Year 2025-26",
        startDate: new Date("2025-07-01"),
        endDate: new Date("2026-06-30"),
        status: "completed"
      },
      {
        yearCode: "2026–27",
        title: "Academic Year 2026-27",
        startDate: new Date("2026-07-01"),
        endDate: new Date("2027-06-30"),
        status: "active"
      }
    ]);

    // 3. Valid 1st Year student registration ignores spoofed academicYear/admissionYear/status
    const regStu1 = await request("POST", "/api/users", {
      role: "student",
      name: "Active Student One",
      username: "life_stu_01",
      email: "life_stu_01@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      academicYear: "1999-00",
      admissionYear: "1995-96",
      status: "graduated"
    });
    check(
      regStu1.status === 201 &&
      regStu1.json?.user?.status === "active" &&
      regStu1.json?.user?.academicYear === "2026–27" &&
      regStu1.json?.user?.admissionYear === "2026–27",
      "1st Year registration assigns status='active', server academicYear='2026–27', admissionYear='2026–27' (ignores client tampering)"
    );

    // 4. 2nd Year student registration assigns server academicYear but does NOT fabricate admissionYear from academicYear
    const regStu2 = await request("POST", "/api/users", {
      role: "student",
      name: "Second Year Student",
      username: "life_stu_02",
      email: "life_stu_02@bcca.edu",
      password: defaultPwd,
      courseYear: "2nd Year",
      semester: "3rd Semester",
      division: "Div A",
      admissionYear: "2020-21"
    });
    check(
      regStu2.status === 201 &&
      regStu2.json?.user?.academicYear === "2026–27" &&
      regStu2.json?.user?.admissionYear === "",
      "2nd Year registration sets server academicYear='2026–27' without fabricating admissionYear from academicYear"
    );

    // 5. Invalid placement combination rejected at signup
    const badRegPlace = await request("POST", "/api/users", {
      role: "student",
      name: "Bad Combo Student",
      username: "bad_combo_stu",
      email: "bad_combo_stu@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "5th Semester",
      division: "Div A"
    });
    check(
      badRegPlace.status === 400 && badRegPlace.json?.code === "INVALID_STUDENT_PLACEMENT",
      "Registration rejects mismatched BCA courseYear/semester combination (1st Year + 5th Semester)"
    );

    // Register extra students for roster/lifecycle checks
    const regStu3 = await request("POST", "/api/users", {
      role: "student",
      name: "Transferred Student",
      username: "life_stu_03",
      email: "life_stu_03@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    const regStu4 = await request("POST", "/api/users", {
      role: "student",
      name: "Withdrawn Student",
      username: "life_stu_04",
      email: "life_stu_04@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    const regStu5 = await request("POST", "/api/users", {
      role: "student",
      name: "Suspended Student",
      username: "life_stu_05",
      email: "life_stu_05@bcca.edu",
      password: defaultPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    assert.strictEqual(regStu3.status, 201);
    assert.strictEqual(regStu4.status, 201);
    assert.strictEqual(regStu5.status, 201);

    // =========================================================================
    // GROUP 2: Decision 2 — Student Academic Placement Self-Edit Rules
    // =========================================================================
    console.log("\n--- GROUP 2: Student Placement Self-Edit (Decision 2) ---");

    let stu1Token = (await request("POST", "/api/auth/login", { role: "student", username: "life_stu_01", password: defaultPwd })).json?.token;
    const stu3Login = await request("POST", "/api/auth/login", { role: "student", username: "life_stu_03", password: defaultPwd });
    const stu3Token = stu3Login.json?.token;

    // 6. Active student can self-edit valid semester/courseYear
    const validSelfEdit = await request("PUT", "/api/users/student/life_stu_01", {
      courseYear: "1st Year",
      semester: "2nd Semester"
    }, stu1Token);
    check(
      validSelfEdit.status === 200 && validSelfEdit.json?.user?.semester === "2nd Semester",
      "Active student self-edit allows valid BCA pair (1st Year -> 2nd Semester)"
    );

    // 7. Student self-edit rejects invalid year/semester combination
    const invalidPairEdit = await request("PUT", "/api/users/student/life_stu_01", {
      courseYear: "1st Year",
      semester: "5th Semester"
    }, stu1Token);
    check(
      invalidPairEdit.status === 400 && invalidPairEdit.json?.code === "INVALID_STUDENT_PLACEMENT",
      "Student self-edit rejects invalid BCA placement combination (1st Year + 5th Semester)"
    );

    // 8. Student cannot edit admissionYear, academicYear, role, status, or another student
    const editAdmissionAttempt = await request("PUT", "/api/users/student/life_stu_01", { admissionYear: "2020–21" }, stu1Token);
    const editAcademicYrAttempt = await request("PUT", "/api/users/student/life_stu_01", { academicYear: "2029–30" }, stu1Token);
    const editStatusAttempt = await request("PUT", "/api/users/student/life_stu_01", { status: "graduated" }, stu1Token);
    const editRoleAttempt = await request("PUT", "/api/users/student/life_stu_01", { role: "admin" }, stu1Token);
    const editOtherAttempt = await request("PUT", "/api/users/student/life_stu_02", { name: "Hijack" }, stu1Token);
    check(
      editAdmissionAttempt.status === 403 &&
      editAcademicYrAttempt.status === 403 &&
      editStatusAttempt.status === 403 &&
      editRoleAttempt.status === 403 &&
      editOtherAttempt.status === 403,
      "Student blocked (403) from editing admissionYear, academicYear, status, role, or another student"
    );

    // Align pending self-edit via Head Admin before Group 3 graduation lifecycle checks (Round 4B+ / R5-C placement invariant)
    await request("POST", "/api/users/student/life_stu_01/official-placement/reconcile", {
      action: "approve_student_change",
      reason: "Head Admin approves pending placement before graduation check"
    }, adm1Token);

    // =========================================================================
    // GROUP 3: Historical Records Setup + Transitions + Decision 1 Archive Mode
    // =========================================================================
    console.log("\n--- GROUP 3: Student Transitions, Historical Preservation & Read-Only Archive ---");

    // Seed historical academic data (Attendance, Mark, Assignment, AcademicStore, PushSubscription) for life_stu_01
    await AcademicStore.create({
      storeKey: "default_academic_store",
      activeAcademicYear: "2026–27",
      students: {
        life_stu_01: {
          marks: { cprog: { internal1: 18, internal2: 19, assignment: 9, total: 46, academicYear: "2025–26" } },
          attendance: { cprog: 90 }
        }
      },
      notices: [
        {
          id: "n-hist-1",
          noticeId: "n-hist-1",
          title: "2025 Exam Notice",
          target: "student",
          targetRole: "student",
          targetDivision: "all",
          targetSemester: "all",
          academicYear: "2025–26"
        },
        {
          id: "n-curr-1",
          noticeId: "n-curr-1",
          title: "2026 Active Class Notice",
          target: "student",
          targetRole: "student",
          targetDivision: "all",
          targetSemester: "all",
          academicYear: "2026–27"
        }
      ],
      assignments: [
        {
          id: "asgn-hist-1",
          title: "C Lab Record",
          subject: "cprog",
          student: "life_stu_01",
          academicYear: "2025–26",
          due: "2026-04-01",
          status: "Pending"
        }
      ],
      dailyAttendance: []
    });

    await Attendance.create({
      id: "att-hist-life-1",
      attendanceId: "att-hist-life-1",
      academicYear: "2025–26",
      date: "15-03-2026",
      isoDate: "2026-03-15",
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      facultyUsername: "life_faculty_1",
      studentUsername: "life_stu_01",
      records: { life_stu_01: "P" }
    });
    await Mark.create({
      markId: "2025–26_life_stu_01_cprog",
      academicYear: "2025–26",
      studentUsername: "life_stu_01",
      facultyUsername: "life_faculty_1",
      subject: "cprog",
      internal1: 18,
      internal2: 19,
      assignment: 9,
      total: 46
    });
    await Assignment.create({
      id: "asgn-hist-1",
      assignmentId: "asgn-hist-1",
      title: "C Lab Record",
      subject: "cprog",
      student: "life_stu_01",
      facultyUsername: "life_faculty_1",
      academicYear: "2025–26",
      targetDivision: "Div A",
      due: "2026-04-01",
      status: "Pending"
    });
    await PushSubscription.create([
      { userId: regStu1.json.user.id, username: "life_stu_01", role: "student", endpoint: "https://push.local/stu1", keys: { p256dh: "k1", auth: "a1" } },
      { userId: regStu3.json.user.id, username: "life_stu_03", role: "student", endpoint: "https://push.local/stu3", keys: { p256dh: "k3", auth: "a3" } },
      { userId: "fac-life-2", username: "life_faculty_2", role: "faculty", endpoint: "https://push.local/fac2", keys: { p256dh: "kf", auth: "af" } }
    ]);

    // 9. Transition life_stu_01 -> graduated; life_stu_03 -> transferred; life_stu_04 -> withdrawn; life_stu_05 -> suspended
    const tGrad = await request("PATCH", "/api/users/student/life_stu_01/status", {
      toStatus: "graduated",
      reason: "Completed 2025-26 BCA graduating batch",
      exitAcademicYear: "2025–26"
    }, adm1Token);
    const tTrans = await request("PATCH", "/api/users/student/life_stu_03/status", {
      toStatus: "transferred",
      reason: "Transferred to external university"
    }, adm1Token);
    const tWith = await request("PATCH", "/api/users/student/life_stu_04/status", {
      toStatus: "withdrawn",
      reason: "Voluntary withdrawal"
    }, adm1Token);
    const tSusp = await request("PATCH", "/api/users/student/life_stu_05/status", {
      toStatus: "suspended",
      reason: "Temporary disciplinary hold"
    }, adm1Token);

    check(
      tGrad.status === 200 && tGrad.json?.user?.status === "graduated" && tGrad.json?.user?.exitAcademicYear === "2025–26" &&
      tTrans.status === 200 && tWith.status === 200 && tSusp.status === 200,
      "Student lifecycle transitions succeed for graduated, transferred, withdrawn, suspended"
    );

    // 10. Active push subscriptions deleted on transition; old tokens revoked (401)
    const subCountStu1 = await PushSubscription.countDocuments({ username: "life_stu_01" });
    const subCountStu3 = await PushSubscription.countDocuments({ username: "life_stu_03" });
    const oldTokenStu1Check = await request("GET", "/api/users/student/life_stu_01", null, stu1Token);
    const oldTokenStu3Check = await request("GET", "/api/users/student/life_stu_03", null, stu3Token);
    check(
      subCountStu1 === 0 && subCountStu3 === 0 &&
      oldTokenStu1Check.status === 401 && oldTokenStu3Check.status === 401,
      "Lifecycle deactivation deletes PushSubscriptions and revokes pre-transition tokens (401)"
    );

    // 11. Non-active non-graduated student login blocked (403); Graduated student login succeeds (200 read-only archive)
    const loginTrans = await request("POST", "/api/auth/login", { role: "student", username: "life_stu_03", password: defaultPwd });
    const loginWith = await request("POST", "/api/auth/login", { role: "student", username: "life_stu_04", password: defaultPwd });
    const loginSusp = await request("POST", "/api/auth/login", { role: "student", username: "life_stu_05", password: defaultPwd });
    const loginGrad = await request("POST", "/api/auth/login", { role: "student", username: "life_stu_01", password: defaultPwd });
    const gradToken = loginGrad.json?.token;

    check(
      loginTrans.status === 403 && loginWith.status === 403 && loginSusp.status === 403 &&
      loginGrad.status === 200 && loginGrad.json?.archiveReadOnly === true && loginGrad.json?.user?.status === "graduated",
      "Non-active logins rejected (403); graduated student authenticates with archiveReadOnly=true (200)"
    );

    // 12. Graduated student permitted historical read-only archive access (Decision 1)
    const gradAttRes = await request("GET", "/api/attendance?academicYear=2025%E2%80%9326", null, gradToken);
    const gradDataRes = await request("GET", "/api/academic/data?academicYear=2025%E2%80%9326", null, gradToken);
    const gradProfileRes = await request("GET", "/api/users/student/life_stu_01", null, gradToken);
    const gradSyllabusRes = await request("GET", "/api/syllabus", null, gradToken);
    check(
      gradAttRes.status === 200 && gradAttRes.json?.attendance?.length === 1 &&
      gradDataRes.status === 200 && gradDataRes.json?.data?.students?.life_stu_01?.marks?.cprog?.total === 46 &&
      gradProfileRes.status === 200 && gradSyllabusRes.status === 200,
      "Graduated student can read own historical attendance, marks, profile, and syllabi"
    );

    // 13. Graduated student blocked from ALL mutations & active-only ops (403 ARCHIVE_READ_ONLY), but logout allowed
    const gradWriteProfile = await request("PUT", "/api/users/student/life_stu_01", { semester: "3rd Semester", courseYear: "2nd Year" }, gradToken);
    const gradSubmitAssign = await request("POST", "/api/academic/assignment-status", {
      studentUsername: "life_stu_01",
      title: "C Lab Record",
      academicYear: "2026–27",
      status: "Submitted"
    }, gradToken);
    const gradPushSub = await request("POST", "/api/push/subscribe", {
      subscription: { endpoint: "https://push.local/new", keys: { p256dh: "k", auth: "a" } }
    }, gradToken);
    check(
      gradWriteProfile.status === 403 && gradWriteProfile.json?.code === "ARCHIVE_READ_ONLY" &&
      gradSubmitAssign.status === 403 && gradSubmitAssign.json?.code === "ARCHIVE_READ_ONLY" &&
      gradPushSub.status === 403 && gradPushSub.json?.code === "ARCHIVE_READ_ONLY",
      "Graduated student rejected with 403 ARCHIVE_READ_ONLY on profile edit, assignment submission, and push subscribe"
    );

    const gradLogout = await request("POST", "/api/auth/logout", {}, gradToken);
    const postLogoutGrad = await request("GET", "/api/users/student/life_stu_01", null, gradToken);
    check(gradLogout.status === 200 && postLogoutGrad.status === 401, "Graduated student can log out (200) and token is revoked (401)");

    // 14. Illegal terminal transitions and reactivation confirmation checks
    const badLateral = await request("PATCH", "/api/users/student/life_stu_03/status", {
      toStatus: "graduated",
      reason: "Invalid lateral terminal transition"
    }, adm1Token);
    const noConfirmReactivate = await request("PATCH", "/api/users/student/life_stu_01/status", {
      toStatus: "active",
      reason: "Rollback test without confirm"
    }, adm1Token);
    const missingReason = await request("PATCH", "/api/users/student/life_stu_02/status", {
      toStatus: "suspended",
      reason: "   "
    }, adm1Token);
    check(
      badLateral.status === 409 && badLateral.json?.code === "INVALID_STATUS_TRANSITION" &&
      noConfirmReactivate.status === 400 && noConfirmReactivate.json?.code === "REACTIVATION_CONFIRMATION_REQUIRED" &&
      missingReason.status === 400 && missingReason.json?.code === "STATUS_REASON_REQUIRED",
      "Lifecycle API rejects illegal lateral transitions (409), unconfirmed terminal reactivation (400), and blank reason (400)"
    );

    // =========================================================================
    // GROUP 4: Active Roster Isolation & Stats Counts
    // =========================================================================
    console.log("\n--- GROUP 4: Active Roster Isolation & Historical Preservation ---");

    // 15. Faculty directory & counts exclude non-active students; preserve active students
    const facRosterRes = await request("GET", "/api/users/public", null, fac1Token);
    const facRosterUsernames = (facRosterRes.json?.users || []).filter(u => u.role === "student").map(u => u.username);
    const countsRes = await request("GET", "/api/stats/counts?fresh=1");
    check(
      facRosterRes.status === 200 &&
      facRosterUsernames.includes("life_stu_02") &&
      !facRosterUsernames.includes("life_stu_01") &&
      !facRosterUsernames.includes("life_stu_03") &&
      !facRosterUsernames.includes("life_stu_04") &&
      !facRosterUsernames.includes("life_stu_05") &&
      countsRes.json?.students === 1 &&
      countsRes.json?.totalStudents === 5,
      "Faculty roster and active student counts exclude graduated/transferred/withdrawn/suspended (active=1, totalStudents=5)"
    );

    // 16. Faculty directory redacts statusReason & statusHistory from sensitive output
    const facDirEntry = (facRosterRes.json?.users || []).find(u => u.username === "life_stu_02");
    check(
      facDirEntry && facDirEntry.email === undefined && facDirEntry.statusReason === undefined && facDirEntry.statusHistory === undefined,
      "Directory response with redactSensitive strips email, statusReason, statusHistory"
    );

    // 17. Division cascade only updates active students (non-active keep historical division snapshot)
    const cascadeRes = await request("POST", "/api/academic/divisions/cascade", {
      action: "rename",
      courseYear: "1st Year",
      oldDivision: "Div A",
      newDivision: "Div Alpha",
      academicYear: "2026–27"
    }, adm1Token);
    const transferredAfterCascade = await User.findOne({ username: "life_stu_03" }).lean();
    check(
      cascadeRes.status === 200 && transferredAfterCascade.division === "Div A",
      "Division cascade excludes non-active students (transferred student preserves historical division 'Div A')"
    );

    // =========================================================================
    // GROUP 5: Faculty & Administrator Lifecycle Controls
    // =========================================================================
    console.log("\n--- GROUP 5: Faculty & Administrator Lifecycle + Guardrails ---");

    // 18. Faculty status transitions & session/push cleanup
    const facResign = await request("PATCH", "/api/users/faculty/life_faculty_2/status", {
      toStatus: "resigned",
      reason: "Faculty resigned at end of term"
    }, adm1Token);
    const facSubLeft = await PushSubscription.countDocuments({ username: "life_faculty_2" });
    const facOldTokenCheck = await request("GET", "/api/users/faculty/life_faculty_2", null, fac2Token);
    const facLoginBlocked = await request("POST", "/api/auth/login", { role: "faculty", username: "life_faculty_2", password: defaultPwd });
    const facIllegalLateral = await request("PATCH", "/api/users/faculty/life_faculty_2/status", {
      toStatus: "retired",
      reason: "Cannot change resigned directly to retired"
    }, adm1Token);
    check(
      facResign.status === 200 && facResign.json?.user?.status === "resigned" &&
      facSubLeft === 0 && facOldTokenCheck.status === 401 && facLoginBlocked.status === 403 &&
      facIllegalLateral.status === 409,
      "Faculty resignation revokes tokens (401), blocks login (403), cleans PushSubscriptions, blocks resigned->retired (409)"
    );

    // 19. Reactivate faculty cleanly
    const facReactivate = await request("PATCH", "/api/users/faculty/life_faculty_2/status", {
      toStatus: "active",
      reason: "Reappointed as visiting lecturer",
      confirmReactivation: true
    }, adm1Token);
    const facRelogin = await request("POST", "/api/auth/login", { role: "faculty", username: "life_faculty_2", password: defaultPwd });
    check(
      facReactivate.status === 200 && facReactivate.json?.user?.status === "active" && facRelogin.status === 200,
      "Confirmed faculty reactivation restores active login access"
    );

    // 20. Self-deactivation & last active admin protection
    const selfDeactivate = await request("PATCH", "/api/users/admin/life_admin_1/status", {
      toStatus: "inactive",
      reason: "Self lockout check"
    }, adm1Token);
    const deactivateAdm2 = await request("PATCH", "/api/users/admin/life_admin_2/status", {
      toStatus: "inactive",
      reason: "Secondary admin offboarding"
    }, adm1Token);
    const adm2RevokedCheck = await request("GET", "/api/users/admin/life_admin_2", null, adm2Token);
    const adm2BlockedLogin = await request("POST", "/api/auth/login", { role: "admin", username: "life_admin_2", password: defaultPwd });
    // Note: now life_admin_1 is the LAST active admin; even if life_admin_2 tried to deactivate life_admin_1 (cannot log in), or admin1 attempts role demotion:
    const demoteLastActiveAdmin = await request("PUT", "/api/users/admin/life_admin_1", { role: "faculty" }, adm1Token);
    check(
      selfDeactivate.status === 400 && selfDeactivate.json?.code === "SELF_DEACTIVATION_PROHIBITED" &&
      deactivateAdm2.status === 200 && adm2RevokedCheck.status === 401 && adm2BlockedLogin.status === 403 &&
      demoteLastActiveAdmin.status === 400,
      "Admin self-deactivation blocked, secondary admin deactivation revokes token & blocks login, last active admin demotion blocked"
    );

    // =========================================================================
    // GROUP 6: Decision 4 — Strict Permanent Deletion Guards
    // =========================================================================
    console.log("\n--- GROUP 6: Decision 4 Strict Deletion & Historical Preservation ---");

    // 21. Graduated student deletion strictly rejected (409 GRADUATED_DELETION_PROHIBITED)
    const delGraduated = await request("DELETE", "/api/users/student/life_stu_01", null, adm1Token);
    check(
      delGraduated.status === 409 && delGraduated.json?.code === "GRADUATED_DELETION_PROHIBITED",
      "Graduated student permanent deletion rejected with 409 GRADUATED_DELETION_PROHIBITED"
    );

    // 22. Student/faculty with historical academic records or push subscriptions rejected (409 PERMANENT_DELETION_BLOCKED)
    await request("PATCH", "/api/users/student/life_stu_01/status", {
      toStatus: "active",
      reason: "Reactivate to verify dependency deletion block independently of graduated guard",
      confirmReactivation: true
    }, adm1Token);
    const delWithRecords = await request("DELETE", "/api/users/student/life_stu_01", null, adm1Token);
    const delFacultyWithRefs = await request("DELETE", "/api/users/faculty/life_faculty_1", null, adm1Token);
    check(
      delWithRecords.status === 409 && delWithRecords.json?.code === "PERMANENT_DELETION_BLOCKED" &&
      delWithRecords.json?.dependencies?.attendance === true &&
      delWithRecords.json?.dependencies?.marks === true &&
      delWithRecords.json?.dependencies?.assignments === true &&
      delFacultyWithRefs.status === 409 && delFacultyWithRefs.json?.code === "PERMANENT_DELETION_BLOCKED",
      "DELETE rejects accounts with historical attendance/marks/assignments (409 PERMANENT_DELETION_BLOCKED) and preserves records"
    );

    // Verify historical records & original admission cohort remained completely intact
    const stu1AfterLifecycle = await User.findOne({ username: "life_stu_01" }).lean();
    const markCount = await Mark.countDocuments({ studentUsername: "life_stu_01" });
    const attCount = await Attendance.countDocuments({ studentUsername: "life_stu_01" });
    check(
      stu1AfterLifecycle && stu1AfterLifecycle.admissionYear === "2026–27" && markCount === 1 && attCount === 1,
      "Original admissionYear and historical Attendance/Mark records preserved across lifecycle transitions and rejected deletes"
    );

    // 23. Unreferenced empty shell account with zero records/subscriptions CAN be permanently deleted
    const cleanShellDel = await request("DELETE", "/api/users/student/life_stu_02", null, adm1Token);
    const cleanShellInDb = await User.findOne({ username: "life_stu_02" });
    check(
      cleanShellDel.status === 200 && cleanShellInDb === null,
      "Account with zero academic records, zero dependencies, and zero subscriptions can be permanently deleted (200)"
    );

    // =========================================================================
    // GROUP 7: Legacy Compatibility & Idempotent Backfill Migration
    // =========================================================================
    console.log("\n--- GROUP 7: Legacy Users Without Status & Migration Script ---");

    // Insert raw legacy user doc directly via collection without 'status' field
    await User.collection.insertOne({
      id: "legacy-stu-99",
      role: "student",
      name: "Legacy Unmigrated Student",
      username: "legacy_stu_99",
      usernameLower: "legacy_stu_99",
      email: "legacy_stu_99@bcca.edu",
      passwordHash: pwdHash,
      division: "Div A",
      semester: "1st Semester",
      courseYear: "1st Year",
      academicYear: "2026–27",
      tokenVersion: 0
    });

    // 24. Legacy account without status behaves safely as active at login & roster
    const legacyLogin = await request("POST", "/api/auth/login", { role: "student", username: "legacy_stu_99", password: defaultPwd });
    const legacyRosterRes = await request("GET", "/api/users/public", null, fac1Token);
    const hasLegacyInRoster = (legacyRosterRes.json?.users || []).some(u => u.username === "legacy_stu_99");
    check(
      legacyLogin.status === 200 && legacyLogin.json?.user?.status === "active" && hasLegacyInRoster,
      "Legacy User document without 'status' field authenticates cleanly and joins active rosters"
    );

    // 25. Migration --dry-run detects missing status and modifies zero documents
    const dryRunRes = await runLifecycleMigration({ apply: false, silent: true });
    const legacyStillMissing = await User.collection.findOne({ username: "legacy_stu_99" });
    check(
      dryRunRes.mode === "dry-run" &&
      dryRunRes.modifiedCount === 0 &&
      dryRunRes.summary.missingStatusCount === 1 &&
      legacyStillMissing.status === undefined,
      "Migration --dry-run accurately counts 1 missing-status user and makes zero mutations"
    );

    // 26. Migration --apply backfills missing status to 'active' and second run is idempotent
    const applyRes1 = await runLifecycleMigration({ apply: true, confirm: true, silent: true });
    const legacyAfterApply = await User.collection.findOne({ username: "legacy_stu_99" });
    const applyRes2 = await runLifecycleMigration({ apply: true, confirm: true, silent: true });
    check(
      applyRes1.applied === true &&
      applyRes1.modifiedCount === 1 &&
      legacyAfterApply.status === "active" &&
      applyRes1.postSummary.missingStatusCount === 0 &&
      applyRes2.modifiedCount === 0,
      "Migration --apply backfills legacy missing status to 'active' and second run is idempotent (modifiedCount=0)"
    );

    console.log("\n======================================================================");
    console.log(`ROUND 2 LIFECYCLE TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("======================================================================\n");
    process.exitCode = failed > 0 ? 1 : 0;
  } finally {
    await new Promise(resolve => serverInstance.close(resolve));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await replSet.stop();
  }
}

main().catch((err) => {
  console.error("Fatal lifecycle test suite error:", err);
  process.exit(1);
});
