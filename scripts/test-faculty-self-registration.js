// scripts/test-faculty-self-registration.js
// Comprehensive verification suite for Public Faculty Self-Registration
// with mandatory Admin Approval Workflow, RBAC enforcement, dynamic counts, and regression safety.

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_faculty_self_reg_secret_key_at_least_32_chars";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.HEAD_ADMIN_USERNAMES = "facreg_head_admin";

const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AcademicStore = require("../models/AcademicStore");

const TEST_PORT = 3198;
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

function mintToken(user) {
  const payloadData = JSON.stringify({
    id: String(user.id),
    role: String(user.role),
    username: String(user.username),
    tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
    exp: Date.now() + 60 * 60 * 1000
  });
  const payload = Buffer.from(payloadData).toString("base64url");
  const sig = crypto
    .createHmac("sha256", process.env.SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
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
  console.log("CAMPUSSPHERE: FACULTY SELF-REGISTRATION & ADMIN APPROVAL TEST SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_facreg_test", storageEngine: "wiredTiger" }
  });
  const baseUri = replSet.getUri();
  const parsed = new URL(baseUri);
  parsed.pathname = "/CampusSphere_facreg_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  try {
    const pwd = "SecurePassword@2026";
    const pwdHash = await hashPassword(pwd);

    await AcademicYear.create({
      yearCode: "2026–27",
      title: "Academic Year 2026–27",
      status: "active",
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      activeCycle: "odd",
      configuredSemesters: ["1st Semester", "3rd Semester", "5th Semester"]
    });

    await AcademicStore.create({
      storeKey: "default_academic_store",
      divisions: {
        "1st Year": ["Div A", "Div B"],
        "2nd Year": ["Div A", "Div B"],
        "3rd Year": ["Div A", "Div B"]
      },
      subjects: [
        { id: "cprog", name: "C Programming", short: "C Prog", semester: "1st Semester" },
        { id: "java", name: "Object Oriented Programming with Java", short: "Java", semester: "3rd Semester" },
        { id: "dbms", name: "Database Management Systems", short: "DBMS", semester: "4th Semester" }
      ],
      students: {},
      dailyAttendance: [],
      assignments: [],
      notes: [],
      notices: [],
      timetable: []
    });

    // Seed Head Admin, regular Admin, existing active faculty (no explicit status field = legacy approved), and active student
    await User.create([
      {
        id: "adm-facreg-head",
        role: "admin",
        name: "Head Admin",
        username: "facreg_head_admin",
        email: "facreg_head@bcca.edu",
        passwordHash: pwdHash
      },
      {
        id: "adm-facreg-std",
        role: "admin",
        name: "Standard Admin",
        username: "facreg_std_admin",
        email: "facreg_std@bcca.edu",
        passwordHash: pwdHash
      },
      {
        id: "fac-existing-1",
        role: "faculty",
        name: "Prof. Legacy Active",
        username: "legacy_fac_ok",
        email: "legacy_fac_ok@bcca.edu",
        subject: "cprog",
        subjects: ["cprog"],
        subjectDivisions: { cprog: "Div A" },
        department: "Department of Computer Science & Applications",
        division: "Div A",
        passwordHash: pwdHash
      }
    ]);

    // Remove status field on legacy_fac_ok to simulate pre-existing approved faculty record
    await User.collection.updateOne(
      { username: "legacy_fac_ok" },
      { $unset: { status: "" } }
    );

    const adminLogin = await request("POST", "/api/auth/login", {
      role: "admin",
      username: "facreg_std_admin",
      password: pwd
    });
    const adminToken = adminLogin.json?.token;

    const legacyFacLogin = await request("POST", "/api/auth/login", {
      role: "faculty",
      username: "legacy_fac_ok",
      password: pwd
    });
    const legacyFacToken = legacyFacLogin.json?.token;

    const baselineCounts = await request("GET", "/api/stats/counts?fresh=1");
    check(
      baselineCounts.status === 200 && baselineCounts.json?.faculty === 1 && baselineCounts.json?.activeFaculty === 1,
      "0. Baseline active faculty count equals 1 (existing legacy faculty)",
      JSON.stringify(baselineCounts.json)
    );

    // 1. Public faculty registration succeeds (no session token issued, no passwordHash leaked)
    const regFacRes = await request("POST", "/api/auth/register-faculty", {
      name: "Dr. Anita Kulkarni",
      username: "fac_anita_01",
      email: "Anita.Kulkarni@BCCA.EDU",
      password: pwd,
      department: "Department of Computer Science & Applications",
      subjects: ["java", "dbms"],
      subjectDivisions: { java: "Div A", dbms: "Both Divisions" }
    });
    check(
      regFacRes.status === 201 &&
      regFacRes.json?.success === true &&
      regFacRes.json?.pendingApproval === true &&
      !regFacRes.json?.token &&
      !regFacRes.json?.user?.passwordHash &&
      regFacRes.json?.user?.role === "faculty" &&
      regFacRes.json?.user?.email === "anita.kulkarni@bcca.edu" &&
      Array.isArray(regFacRes.json?.user?.subjects) &&
      regFacRes.json.user.subjects.length === 2,
      "1. Public faculty registration succeeds (201, pendingApproval=true, no token, no passwordHash)",
      JSON.stringify(regFacRes.json)
    );

    // 2. New faculty registration defaults to pending (even when tampered fields are sent)
    const tamperedRegRes = await request("POST", "/api/auth/register-faculty", {
      name: "Prof. Tamper Attempt",
      username: "fac_tamper_02",
      email: "fac_tamper_02@bcca.edu",
      password: pwd,
      subjects: ["cprog"],
      role: "admin",
      status: "active",
      approvalStatus: "approved",
      approved: true,
      isHeadAdmin: true,
      isAdmin: true,
      permissions: ["*"],
      tokenVersion: 99
    });
    const tamperedDb = await User.findOne({ username: "fac_tamper_02" }).lean();
    check(
      tamperedRegRes.status === 201 &&
      tamperedDb &&
      tamperedDb.role === "faculty" &&
      tamperedDb.status === "pending" &&
      tamperedDb.registrationSource === "self_registration" &&
      tamperedDb.tokenVersion === 0 &&
      !tamperedDb.isHeadAdmin &&
      tamperedRegRes.json?.user?.status === "pending" &&
      tamperedRegRes.json?.user?.role === "faculty" &&
      !tamperedRegRes.json?.token,
      "2. New faculty registration strictly defaults to role=faculty and status=pending despite tampered payload",
      JSON.stringify({ status: tamperedRegRes.status, dbRole: tamperedDb?.role, dbStatus: tamperedDb?.status })
    );

    // 3. Pending faculty cannot log in or access any protected API (even with a validly signed token)
    const pendingLogin = await request("POST", "/api/auth/login", {
      role: "faculty",
      username: "fac_anita_01",
      password: pwd
    });
    const pendingDoc = await User.findOne({ username: "fac_anita_01" }).lean();
    const pendingSignedToken = mintToken(pendingDoc);
    const pendingApiChecks = await Promise.all([
      request("GET", "/api/users/public", null, pendingSignedToken),
      request("GET", "/api/attendance", null, pendingSignedToken),
      request("GET", "/api/academic/data", null, pendingSignedToken),
      request("GET", "/api/timetable/faculty-view", null, pendingSignedToken),
      request("POST", "/api/academic/notes", { title: "Blocked", subject: "java", division: "Div A" }, pendingSignedToken),
      request("POST", "/api/academic/notices", { title: "Blocked", text: "No" }, pendingSignedToken),
      request("POST", "/api/attendance", { subject: "java", division: "Div A", date: "2026-12-19", records: {} }, pendingSignedToken)
    ]);
    const retiredNoticeChecks = await Promise.all([
      request("GET", "/api/academic/notices", null, null),
      request("POST", "/api/academic/notices", { title: "Retired", text: "No" }, null),
      request("PUT", "/api/academic/notices/retired-id", { title: "Retired" }, null),
      request("PATCH", "/api/academic/notices/retired-id", { title: "Retired" }, null),
      request("DELETE", "/api/academic/notices/retired-id", null, null)
    ]);
    check(
      pendingLogin.status === 403 &&
      pendingLogin.json?.code === "FACULTY_PENDING_APPROVAL" &&
      !pendingLogin.json?.token &&
      pendingApiChecks.every(r => r.status === 401 && r.json?.code === "FACULTY_PENDING_APPROVAL"),
      "3. Pending faculty blocked from login (403) and all protected APIs including retired notices (401)",
      JSON.stringify({ login: pendingLogin.status, apiStatuses: pendingApiChecks.map(r => r.status) })
    );
    check(
      retiredNoticeChecks.every(r => r.status === 410 && r.json?.success === false && r.json?.code === "FEATURE_RETIRED"),
      "3b. Retired /api/academic/notices endpoints return 410 FEATURE_RETIRED for GET/POST/PUT/PATCH/DELETE without pending-token guard",
      JSON.stringify({ statuses: retiredNoticeChecks.map(r => ({ s: r.status, c: r.json?.code })) })
    );

    // 4. Pending faculty cannot access the faculty dashboard (UI guard + HTML/JS contract)
    const indexHtml = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
    const scriptJs = fs.readFileSync(path.join(__dirname, "../public/script.js"), "utf8");
    check(
      indexHtml.includes('id="tabSignupFaculty"') &&
      indexHtml.includes('id="pageFacultyFields"') &&
      indexHtml.includes('id="facultyApprovalDecisionModal"') &&
      scriptJs.includes("registerFacultyOnServer") &&
      scriptJs.includes("if (currentUser && currentUser.role === \"faculty\" && !isActiveFaculty(currentUser))") &&
      pendingLogin.status === 403,
      "4. Pending faculty cannot enter faculty dashboard (client openPortal guard + server login/API block)"
    );

    // 13. Student registration remains unchanged (needed early for RBAC checks below)
    const studentRegRes = await request("POST", "/api/users", {
      name: "Student Unchanged",
      username: "stu_facreg_01",
      email: "stu_facreg_01@bcca.edu",
      password: pwd,
      role: "student",
      course: "Bachelor of Computer Applications (BCA)",
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      languageChoice: "Kannada",
      mathChoice: "Mathematics"
    });
    const studentToken = studentRegRes.json?.token;
    check(
      studentRegRes.status === 201 &&
      studentRegRes.json?.user?.role === "student" &&
      studentRegRes.json?.user?.status === "active" &&
      Boolean(studentToken) &&
      studentRegRes.json?.user?.officialPlacement?.source === "registration_verified",
      "13. Student public registration remains unchanged (201, active, token issued, verified placement)",
      JSON.stringify({ status: studentRegRes.status, role: studentRegRes.json?.user?.role })
    );

    // 5. Unauthorized approval/rejection/list attempts are rejected
    const unauthList = await request("GET", "/api/admin/faculty-registrations");
    const stuList = await request("GET", "/api/admin/faculty-registrations", null, studentToken);
    const facList = await request("GET", "/api/admin/faculty-registrations", null, legacyFacToken);
    const unauthApprove = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/approve", {});
    const stuApprove = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/approve", {}, studentToken);
    const facApprove = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/approve", {}, legacyFacToken);
    const stuReject = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/reject", {}, studentToken);
    const facReject = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/reject", {}, legacyFacToken);
    const pendingSelfStatusPatch = await request("PATCH", "/api/users/faculty/fac_anita_01/status", { toStatus: "active", reason: "Self approve" }, pendingSignedToken);
    const stuStatusPatch = await request("PATCH", "/api/users/faculty/fac_anita_01/status", { toStatus: "active", reason: "Student approve" }, studentToken);
    check(
      unauthList.status === 401 && stuList.status === 403 && facList.status === 403 &&
      unauthApprove.status === 401 && stuApprove.status === 403 && facApprove.status === 403 &&
      stuReject.status === 403 && facReject.status === 403 &&
      pendingSelfStatusPatch.status === 401 && stuStatusPatch.status === 403,
      "5. Unauthorized list/approve/reject/status attempts rejected (401 guest/pending, 403 student/faculty)"
    );

    // 14 (pre-approval). Dynamic faculty counts exclude pending registrations
    const countsBeforeDecision = await request("GET", "/api/stats/counts?fresh=1");
    const countRoleFacBefore = await request("GET", "/api/users/count?role=faculty&fresh=1");
    const facPeerDirectoryBefore = await request("GET", "/api/users/public", null, legacyFacToken);
    const peerUsernamesBefore = (facPeerDirectoryBefore.json?.users || []).map(u => u.username);
    check(
      countsBeforeDecision.json?.faculty === 1 &&
      countsBeforeDecision.json?.activeFaculty === 1 &&
      countRoleFacBefore.json?.count === 1 &&
      !peerUsernamesBefore.includes("fac_anita_01") &&
      !peerUsernamesBefore.includes("fac_tamper_02"),
      "14a. Dynamic faculty counts & peer rosters exclude pending registrations",
      JSON.stringify({ counts: countsBeforeDecision.json, peerUsernamesBefore })
    );

    // Admin list returns pending registrations without passwordHash
    const adminListPending = await request("GET", "/api/admin/faculty-registrations?status=pending", null, adminToken);
    const listedUsernames = (adminListPending.json?.registrations || []).map(r => r.username);
    const leakedHash = (adminListPending.json?.registrations || []).some(r => Object.prototype.hasOwnProperty.call(r, "passwordHash"));
    check(
      adminListPending.status === 200 &&
      listedUsernames.includes("fac_anita_01") &&
      listedUsernames.includes("fac_tamper_02") &&
      !leakedHash &&
      adminListPending.json?.counts?.pending === 2 &&
      adminListPending.json?.counts?.activeFaculty === 1,
      "Admin GET /api/admin/faculty-registrations returns pending applicants cleanly without passwordHash"
    );

    // 6. Authorized Admin can approve faculty; identity preserved; repeated approve/reject blocked (409)
    const approveRes = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/approve", {
      reason: "Verified appointment letter"
    }, adminToken);
    const repeatApprove = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/approve", {}, adminToken);
    const rejectAfterApprove = await request("POST", "/api/admin/faculty-registrations/fac_anita_01/reject", {}, adminToken);
    check(
      approveRes.status === 200 &&
      approveRes.json?.user?.id === pendingDoc.id &&
      approveRes.json?.user?.username === "fac_anita_01" &&
      approveRes.json?.user?.role === "faculty" &&
      approveRes.json?.user?.status === "active" &&
      !approveRes.json?.user?.isHeadAdmin &&
      !approveRes.json?.user?.passwordHash &&
      approveRes.json?.user?.subjects?.includes("java") &&
      approveRes.json?.user?.subjects?.includes("dbms") &&
      repeatApprove.status === 409 &&
      repeatApprove.json?.code === "ALREADY_APPROVED" &&
      rejectAfterApprove.status === 409 &&
      rejectAfterApprove.json?.code === "ALREADY_APPROVED",
      "6. Authorized Admin approves faculty cleanly; identity/subjects preserved; repeated approve/reject blocked (409)"
    );

    // 7. Approved faculty can log in and access authorized functionality
    const approvedLogin = await request("POST", "/api/auth/login", {
      role: "faculty",
      username: "fac_anita_01",
      password: pwd
    });
    const approvedToken = approvedLogin.json?.token;
    const approvedPublic = await request("GET", "/api/users/public", null, approvedToken);
    const approvedAcademic = await request("GET", "/api/academic/data", null, approvedToken);
    const approvedTimetable = await request("GET", "/api/timetable/faculty-view", null, approvedToken);
    check(
      approvedLogin.status === 200 &&
      Boolean(approvedToken) &&
      approvedPublic.status === 200 &&
      approvedAcademic.status === 200 &&
      approvedTimetable.status === 200,
      "7. Approved faculty logs in (200) and accesses authorized faculty APIs"
    );

    // 8. Authorized Admin can reject faculty; account is NOT deleted; repeated reject/approve blocked (409)
    const tamperedBeforeReject = await User.findOne({ username: "fac_tamper_02" }).lean();
    const tamperedStaleToken = mintToken(tamperedBeforeReject);
    const rejectRes = await request("POST", "/api/admin/faculty-registrations/fac_tamper_02/reject", {
      reason: "Could not verify department affiliation"
    }, adminToken);
    const rejectedInDb = await User.findOne({ username: "fac_tamper_02" }).lean();
    const repeatReject = await request("POST", "/api/admin/faculty-registrations/fac_tamper_02/reject", {}, adminToken);
    const approveAfterReject = await request("POST", "/api/admin/faculty-registrations/fac_tamper_02/approve", {}, adminToken);
    const patchApproveAfterReject = await request("PATCH", "/api/users/faculty/fac_tamper_02/status", {
      toStatus: "active",
      reason: "Bypass attempt"
    }, adminToken);
    check(
      rejectRes.status === 200 &&
      rejectedInDb !== null &&
      rejectedInDb.status === "rejected" &&
      rejectedInDb.statusChangedBy === "facreg_std_admin" &&
      repeatReject.status === 409 &&
      repeatReject.json?.code === "ALREADY_REJECTED" &&
      approveAfterReject.status === 409 &&
      approveAfterReject.json?.code === "ALREADY_REJECTED" &&
      patchApproveAfterReject.status === 409,
      "8. Authorized Admin rejects faculty without deleting record; repeated reject/approve blocked (409)"
    );

    // 9. Rejected faculty cannot log in or access protected functionality
    const rejectedLogin = await request("POST", "/api/auth/login", {
      role: "faculty",
      username: "fac_tamper_02",
      password: pwd
    });
    const rejectedSignedAfter = mintToken(rejectedInDb);
    const rejectedStaleCheck = await request("GET", "/api/users/public", null, tamperedStaleToken);
    const rejectedApiCheck = await request("GET", "/api/timetable/faculty-view", null, rejectedSignedAfter);
    check(
      rejectedLogin.status === 403 &&
      rejectedLogin.json?.code === "FACULTY_REGISTRATION_REJECTED" &&
      !rejectedLogin.json?.token &&
      rejectedStaleCheck.status === 401 &&
      rejectedApiCheck.status === 401 &&
      rejectedApiCheck.json?.code === "FACULTY_REGISTRATION_REJECTED",
      "9. Rejected faculty blocked from login (403) and protected APIs (401)"
    );

    // 10. Duplicate registrations rejected (case-insensitive username, email, cross-role)
    const dupUser = await request("POST", "/api/auth/register-faculty", {
      name: "Duplicate User",
      username: "FAC_ANITA_01",
      email: "unique_dup1@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    const dupEmail = await request("POST", "/api/auth/register-faculty", {
      name: "Duplicate Email",
      username: "fac_unique_03",
      email: "ANITA.KULKARNI@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    const dupRejectedEmail = await request("POST", "/api/auth/register-faculty", {
      name: "Duplicate Rejected Email",
      username: "fac_unique_04",
      email: "fac_tamper_02@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    const dupStudentCrossRole = await request("POST", "/api/auth/register-faculty", {
      name: "Cross Role Collision",
      username: "stu_facreg_01",
      email: "unique_cross@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    check(
      dupUser.status === 409 &&
      dupEmail.status === 409 &&
      dupRejectedEmail.status === 409 &&
      dupStudentCrossRole.status === 409,
      "10. Duplicate username, email, rejected-applicant email, and cross-role collisions rejected (409)"
    );

    // 11. Public users cannot create Admin or Head Admin accounts
    const directAdminAttempt = await request("POST", "/api/users", {
      name: "Fake Admin",
      username: "fake_admin_01",
      email: "fake_admin_01@bcca.edu",
      password: pwd,
      role: "admin"
    });
    const directHeadAdminAttempt = await request("POST", "/api/users", {
      name: "Fake Head Admin",
      username: "fake_head_01",
      email: "fake_head_01@bcca.edu",
      password: pwd,
      role: "head_admin"
    });
    const directFacultyAttempt = await request("POST", "/api/users", {
      name: "Direct Public Faculty",
      username: "direct_fac_01",
      email: "direct_fac_01@bcca.edu",
      password: pwd,
      role: "faculty",
      subject: "cprog"
    });
    const studentEscalationAttempt = await request("POST", "/api/users", {
      name: "Student To Admin",
      username: "stu_to_adm_01",
      email: "stu_to_adm_01@bcca.edu",
      password: pwd,
      role: "admin"
    }, studentToken);
    const tamperedAdminLogin = await request("POST", "/api/auth/login", {
      role: "admin",
      username: "fac_tamper_02",
      password: pwd
    });
    check(
      directAdminAttempt.status === 403 &&
      directHeadAdminAttempt.status === 403 &&
      directFacultyAttempt.status === 403 &&
      studentEscalationAttempt.status === 403 &&
      tamperedAdminLogin.status === 401,
      "11. Public & student privilege escalation to Admin/Head Admin/Faculty blocked (403/401)"
    );

    // 12. Existing approved faculty accounts remain functional and status untouched
    const legacyFacAfter = await User.findOne({ username: "legacy_fac_ok" }).lean();
    const legacyFacApi = await request("GET", "/api/users/public", null, legacyFacToken);
    check(
      legacyFacLogin.status === 200 &&
      Boolean(legacyFacToken) &&
      legacyFacApi.status === 200 &&
      User.getEffectiveAccountStatus(legacyFacAfter) === "active" &&
      !legacyFacAfter.status,
      "12. Existing approved legacy faculty remains fully functional with untouched status"
    );

    // 14 (post-approval & rejection). Dynamic faculty counts include approved and exclude rejected
    const countsAfter = await request("GET", "/api/stats/counts?fresh=1");
    const countRoleFacAfter = await request("GET", "/api/users/count?role=faculty&fresh=1");
    const peerUsernamesAfter = (legacyFacApi.json?.users || []).map(u => u.username);
    check(
      countsAfter.json?.faculty === 2 &&
      countsAfter.json?.activeFaculty === 2 &&
      countRoleFacAfter.json?.count === 2 &&
      peerUsernamesAfter.includes("fac_anita_01") &&
      !peerUsernamesAfter.includes("fac_tamper_02"),
      "14b. Dynamic faculty counts & peer rosters include approved faculty (2) and exclude rejected faculty",
      JSON.stringify({ countsAfter: countsAfter.json, peerUsernamesAfter })
    );

    // Validation & injection hardening checks
    const pubSubjectsRes = await request("GET", "/api/academic/subjects");
    const pubSubIds = (pubSubjectsRes.json?.subjects || []).map(s => s.id);
    const badSubject = await request("POST", "/api/auth/register-faculty", {
      name: "Bad Subject",
      username: "fac_bad_sub",
      email: "fac_bad_sub@bcca.edu",
      password: pwd,
      subjects: ["nonexistent_subject_999"]
    });
    const caseDupSubject = await request("POST", "/api/auth/register-faculty", {
      name: "Case Dup Subject",
      username: "fac_casedup_sub",
      email: "fac_casedup_sub@bcca.edu",
      password: pwd,
      subjects: ["JAVA", "java", "dbms"],
      subjectDivisions: { JAVA: "Div A" }
    });
    check(
      pubSubjectsRes.status === 200 &&
      pubSubjectsRes.json?.success === true &&
      pubSubIds.includes("cprog") &&
      pubSubIds.includes("java") &&
      pubSubIds.includes("dbms") &&
      new Set(pubSubIds.map(id => id.toLowerCase())).size === pubSubIds.length &&
      badSubject.status === 400 &&
      badSubject.json?.code === "INVALID_SUBJECT" &&
      caseDupSubject.status === 201 &&
      caseDupSubject.json?.user?.subjects?.length === 2 &&
      caseDupSubject.json?.user?.subjects?.includes("java") &&
      caseDupSubject.json?.user?.subjectDivisions?.java === "Div A" &&
      !caseDupSubject.json?.token,
      "Authoritative subject catalog API returns deduplicated subjects; invalid subject rejected (400); duplicates/casing normalized",
      JSON.stringify({ pubCount: pubSubIds.length, badSub: badSubject.status, caseDup: caseDupSubject.json?.user?.subjects })
    );

    const weakPwd = await request("POST", "/api/auth/register-faculty", {
      name: "Weak Pwd",
      username: "fac_weak_pwd",
      email: "fac_weak_pwd@bcca.edu",
      password: "short",
      subjects: ["cprog"]
    });
    const noSubject = await request("POST", "/api/auth/register-faculty", {
      name: "No Sub",
      username: "fac_no_sub",
      email: "fac_no_sub@bcca.edu",
      password: pwd,
      subjects: []
    });
    const htmlInject = await request("POST", "/api/auth/register-faculty", {
      name: "<script>alert(1)</script>",
      username: "fac_xss_01",
      email: "fac_xss_01@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    const mongoOp = await request("POST", "/api/auth/register-faculty", {
      name: "Mongo Op",
      username: { "$ne": "" },
      email: "fac_mongo@bcca.edu",
      password: pwd,
      subjects: ["cprog"]
    });
    const badDiv = await request("POST", "/api/auth/register-faculty", {
      name: "Bad Div",
      username: "fac_bad_div",
      email: "fac_bad_div@bcca.edu",
      password: pwd,
      subjects: ["cprog"],
      subjectDivisions: { cprog: "Div Z Invalid" }
    });
    check(
      weakPwd.status === 400 &&
      noSubject.status === 400 &&
      htmlInject.status === 400 &&
      mongoOp.status === 400 &&
      badDiv.status === 400,
      "Validation hardening: weak password, missing subject, HTML injection, Mongo operator, invalid division rejected (400)"
    );
  } finally {
    await new Promise(resolve => serverInstance.close(resolve));
    await mongoose.disconnect();
    await replSet.stop();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch(err => {
  console.error("Test suite fatal error:", err);
  process.exit(1);
});
