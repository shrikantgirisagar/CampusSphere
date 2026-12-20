// scripts/test-round4b-official-placement-foundation.js
// Comprehensive verification suite for Round 4B:
// Official Student Placement, Reconciliation, Append-Only Lifecycle Ledger,
// Head Admin Authorization, Roster Compatibility, and Legacy Placement Backfill.

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_round4b_official_placement_secret_32chars";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.HEAD_ADMIN_USERNAMES = "r4b_head_admin";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const vm = require("vm");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AcademicStore = require("../models/AcademicStore");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const { runOfficialPlacementBackfill } = require("./migrate-official-placement");

const TEST_PORT = 3194;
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
        resolve({ status: res.statusCode, json, raw });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND 4B: OFFICIAL PLACEMENT & LEDGER TEST SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_round4b_test", storageEngine: "wiredTiger" }
  });
  const parsed = new URL(replSet.getUri());
  parsed.pathname = "/CampusSphere_round4b_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await User.syncIndexes();
  await StudentLifecycleLedger.syncIndexes();

  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  try {
    const pwd = "PlacementTest@2026";
    const pwdHash = await hashPassword(pwd);

    // Seed dynamic years (arbitrary cycles without hardcoded dependency)
    await AcademicYear.create({
      yearCode: "2028–29",
      title: "Academic Year 2028-29",
      startDate: new Date("2028-07-01"),
      endDate: new Date("2029-06-30"),
      status: "active"
    });
    await AcademicYear.create({
      yearCode: "2027–28",
      title: "Academic Year 2027-28",
      startDate: new Date("2027-07-01"),
      endDate: new Date("2028-06-30"),
      status: "completed"
    });
    await AcademicYear.create({
      yearCode: "2024–25",
      title: "Academic Year 2024-25 (Archived)",
      startDate: new Date("2024-07-01"),
      endDate: new Date("2025-06-30"),
      status: "archived"
    });
    await AcademicStore.create({
      storeKey: "default_academic_store",
      activeAcademicYear: "2028–29",
      divisions: {
        "1st Year": ["Div A", "Div B"],
        "2nd Year": ["Div A", "Div B"],
        "3rd Year": ["Div A", "Div B"]
      },
      students: {},
      notices: [],
      timetable: [],
      assignments: [],
      notes: [],
      dailyAttendance: []
    });

    await User.create([
      {
        id: "adm-r4b-head",
        role: "admin",
        name: "Head Admin",
        username: "r4b_head_admin",
        email: "r4b_head@bcca.local",
        passwordHash: pwdHash
      },
      {
        id: "adm-r4b-reg",
        role: "admin",
        name: "Regular Admin",
        username: "r4b_reg_admin",
        email: "r4b_reg@bcca.local",
        passwordHash: pwdHash
      },
      {
        id: "fac-r4b-1",
        role: "faculty",
        name: "Prof R4B",
        username: "r4b_faculty",
        email: "r4b_fac@bcca.local",
        passwordHash: pwdHash,
        subject: "cprog",
        subjects: ["cprog"]
      }
    ]);

    const headToken = (await request("POST", "/api/auth/login", { role: "admin", username: "r4b_head_admin", password: pwd })).json?.token;
    const regAdminToken = (await request("POST", "/api/auth/login", { role: "admin", username: "r4b_reg_admin", password: pwd })).json?.token;
    const facToken = (await request("POST", "/api/auth/login", { role: "faculty", username: "r4b_faculty", password: pwd })).json?.token;

    // --- GROUP 1: Official Placement & Head Admin Authorization ---
    console.log("--- GROUP 1: Official Placement & Head Admin Authorization ---");

    // 1. Head Admin creates student -> verified official placement + aligned + admission ledger
    const headStuRes = await request("POST", "/api/users", {
      role: "student",
      name: "Head Verified Student",
      username: "r4b_stu_head",
      email: "r4b_stu_head@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    }, headToken);
    check(
      headStuRes.status === 201 &&
      headStuRes.json?.user?.placementState === "aligned" &&
      headStuRes.json?.user?.officialPlacement?.source === "admin_verified" &&
      headStuRes.json?.user?.officialPlacement?.academicYear === "2028–29" &&
      headStuRes.json?.user?.officialPlacement?.semester === "1st Semester",
      "1. Head Admin student creation assigns verified officialPlacement ('admin_verified', 'aligned')"
    );

    // 2. Round 4B.1: Public self-signup & Regular Admin intake get verified 'registration_verified' officialPlacement + ignore client year spoofing
    const pubStuRes = await request("POST", "/api/users", {
      role: "student",
      name: "Public Self Student",
      username: "r4b_stu_pub",
      email: "r4b_stu_pub@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div B",
      academicYear: "1999-00",
      admissionYear: "1995-96"
    });
    const pubStuToken = pubStuRes.json?.token;
    const regCreatedStuRes = await request("POST", "/api/users", {
      role: "student",
      name: "RegAdmin Student",
      username: "r4b_stu_regadm",
      email: "r4b_stu_regadm@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    }, regAdminToken);

    // Reject invalid division and invalid BCA combo on public signup without creating partial user
    const pubBadDivRes = await request("POST", "/api/users", {
      role: "student",
      name: "Bad Div Student",
      username: "r4b_stu_baddiv",
      email: "r4b_stu_baddiv@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div Z"
    });
    const pubEmptyDivRes = await request("POST", "/api/users", {
      role: "student",
      name: "Empty Div Student",
      username: "r4b_stu_emptydiv",
      email: "r4b_stu_emptydiv@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: ""
    });
    const pubBadComboRes = await request("POST", "/api/users", {
      role: "student",
      name: "Bad Combo Student",
      username: "r4b_stu_badcombo",
      email: "r4b_stu_badcombo@bcca.local",
      password: pwd,
      courseYear: "2nd Year",
      semester: "1st Semester",
      division: "Div A"
    });
    // Temporarily deactivate active year to verify fail-closed public signup
    await AcademicYear.updateOne({ yearCode: "2028–29" }, { $set: { status: "completed" } });
    const pubNoActiveYearRes = await request("POST", "/api/users", {
      role: "student",
      name: "No Active Year Student",
      username: "r4b_stu_noay",
      email: "r4b_stu_noay@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    await AcademicYear.updateOne({ yearCode: "2028–29" }, { $set: { status: "active" } });
    const partialLeakCount = await User.countDocuments({
      username: { $in: ["r4b_stu_baddiv", "r4b_stu_emptydiv", "r4b_stu_badcombo", "r4b_stu_noay"] }
    });

    check(
      pubStuRes.status === 201 &&
      pubStuRes.json?.user?.placementState === "aligned" &&
      pubStuRes.json?.user?.academicYear === "2028–29" &&
      pubStuRes.json?.user?.admissionYear === "2028–29" &&
      pubStuRes.json?.user?.officialPlacement?.source === "registration_verified" &&
      pubStuRes.json?.user?.officialPlacement?.courseYear === "1st Year" &&
      pubStuRes.json?.user?.officialPlacement?.semester === "1st Semester" &&
      pubStuRes.json?.user?.officialPlacement?.division === "Div B" &&
      pubStuRes.json?.user?.officialPlacement?.academicYear === "2028–29" &&
      regCreatedStuRes.status === 201 &&
      regCreatedStuRes.json?.user?.placementState === "aligned" &&
      regCreatedStuRes.json?.user?.officialPlacement?.source === "registration_verified" &&
      pubBadDivRes.status === 400 && pubBadDivRes.json?.code === "INVALID_DIVISION" &&
      pubEmptyDivRes.status === 400 && pubEmptyDivRes.json?.code === "INVALID_DIVISION" &&
      pubBadComboRes.status === 400 && pubBadComboRes.json?.code === "INVALID_STUDENT_PLACEMENT" &&
      pubNoActiveYearRes.status === 400 && pubNoActiveYearRes.json?.code === "ACTIVE_ACADEMIC_YEAR_REQUIRED" &&
      partialLeakCount === 0,
      "2. Public signup establishes 'registration_verified' aligned placement, ignores spoofed years, and fails closed on bad placement/division/missing AY"
    );

    // 3. Mass assignment rejection on POST & PUT
    const massAssignPost = await request("POST", "/api/users", {
      role: "student",
      name: "Mass Assign Post",
      username: "r4b_stu_mass",
      email: "r4b_stu_mass@bcca.local",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      officialPlacement: { courseYear: "3rd Year", semester: "6th Semester", source: "admin_verified" }
    });
    const massAssignPut = await request("PUT", "/api/users/student/r4b_stu_pub", {
      officialPlacement: { courseYear: "3rd Year", semester: "6th Semester", division: "Div A", academicYear: "2028–29", source: "admin_verified" }
    }, pubStuToken);
    check(
      massAssignPost.status === 403 && massAssignPost.json?.code === "FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION" &&
      massAssignPut.status === 403 && massAssignPut.json?.code === "FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION",
      "3. Direct mass-assignment of officialPlacement rejected with 403 on both POST and PUT"
    );

    // 4. Regular Admin, Faculty, and Student blocked from official placement reconciliation; fail-closed when unset
    const stuReconcile = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "approve_student_change",
      reason: "Student attempt"
    }, pubStuToken);
    const facReconcile = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "approve_student_change",
      reason: "Faculty attempt"
    }, facToken);
    const regReconcile = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "approve_student_change",
      reason: "Regular admin attempt"
    }, regAdminToken);
    const prevHeadEnv = process.env.HEAD_ADMIN_USERNAMES;
    delete process.env.HEAD_ADMIN_USERNAMES;
    const unsetEnvReconcile = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "approve_student_change",
      reason: "Unconfigured Head Admin test"
    }, headToken);
    process.env.HEAD_ADMIN_USERNAMES = prevHeadEnv;
    const regViewPlacement = await request("GET", "/api/users/student/r4b_stu_pub/placement", null, regAdminToken);
    check(
      stuReconcile.status === 403 &&
      facReconcile.status === 403 &&
      regReconcile.status === 403 && regReconcile.json?.code === "HEAD_ADMIN_REQUIRED" &&
      unsetEnvReconcile.status === 403 && unsetEnvReconcile.json?.code === "HEAD_ADMIN_NOT_CONFIGURED" &&
      regViewPlacement.status === 200 && regViewPlacement.json?.placement?.placementState === "aligned",
      "4. Non-Head Admin approvals blocked (403), unconfigured allowlist fails closed, Regular Admin view allowed"
    );

    // 5. Validation failures on Head Admin reconciliation (invalid BCA placement, invalid division, invalid/archived academicYear)
    const badBcaRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "verify_official_placement",
      targetPlacement: { courseYear: "1st Year", semester: "5th Semester", division: "Div B", academicYear: "2028–29" },
      reason: "Invalid combo"
    }, headToken);
    const badDivRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "verify_official_placement",
      targetPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div Z", academicYear: "2028–29" },
      reason: "Invalid division"
    }, headToken);
    const archivedYearRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "verify_official_placement",
      targetPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div B", academicYear: "2024–25" },
      reason: "Archived year"
    }, headToken);
    const missingYearRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "verify_official_placement",
      targetPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div B", academicYear: "2035–36" },
      reason: "Unknown year"
    }, headToken);
    check(
      badBcaRes.status === 400 && badBcaRes.json?.code === "INVALID_STUDENT_PLACEMENT" &&
      badDivRes.status === 400 && badDivRes.json?.code === "INVALID_DIVISION" &&
      archivedYearRes.status === 400 && archivedYearRes.json?.code === "INVALID_ACADEMIC_YEAR" &&
      missingYearRes.status === 400 && missingYearRes.json?.code === "INVALID_ACADEMIC_YEAR",
      "5. Head Admin reconciliation validates BCA semester/year, division catalog, and dynamic AcademicYear"
    );

    // 6. Later student self-edit leaves 'registration_verified' officialPlacement untouched + marks pending_review; Head Admin still reconciles
    const selfEditRes = await request("PUT", "/api/users/student/r4b_stu_pub", {
      courseYear: "2nd Year",
      semester: "3rd Semester",
      division: "Div A"
    }, pubStuToken);
    const afterSelfEditPlacement = await request("GET", "/api/users/student/r4b_stu_pub/placement", null, pubStuToken);
    const approveRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "verify_official_placement",
      targetPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div B", academicYear: "2028–29" },
      reason: "Confirm 1st Year Div B official placement before later self-edit"
    }, headToken);
    const selfEdit2Res = await request("PUT", "/api/users/student/r4b_stu_pub", {
      courseYear: "2nd Year",
      semester: "3rd Semester",
      division: "Div A"
    }, pubStuToken);
    check(
      selfEditRes.status === 200 &&
      selfEditRes.json?.user?.semester === "3rd Semester" &&
      selfEditRes.json?.user?.officialPlacement?.source === "registration_verified" &&
      selfEditRes.json?.user?.officialPlacement?.semester === "1st Semester" &&
      selfEditRes.json?.user?.officialPlacement?.division === "Div B" &&
      selfEditRes.json?.user?.placementState === "student_modified_pending_review" &&
      afterSelfEditPlacement.json?.placement?.differences?.length === 3 &&
      approveRes.status === 200 &&
      approveRes.json?.user?.placementState === "aligned" &&
      approveRes.json?.user?.officialPlacement?.source === "admin_verified" &&
      selfEdit2Res.status === 200 &&
      selfEdit2Res.json?.user?.placementState === "student_modified_pending_review",
      "6. Later student self-edits leave registration_verified/admin_verified officialPlacement untouched and flag exact 3-field differences"
    );

    // 7. Concurrent reconciliation protection (stale expectedPlacementState rejected 409) & enforce_official_to_editable
    const staleReconcile = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "enforce_official_to_editable",
      expectedPlacementState: "aligned",
      reason: "Stale state check"
    }, headToken);
    const enforceRes = await request("POST", "/api/users/student/r4b_stu_pub/official-placement/reconcile", {
      action: "enforce_official_to_editable",
      expectedPlacementState: "student_modified_pending_review",
      reason: "Revert unapproved self-edit back to Div B 1st Sem"
    }, headToken);
    check(
      staleReconcile.status === 409 && staleReconcile.json?.code === "CONCURRENT_PLACEMENT_CONFLICT" &&
      enforceRes.status === 200 &&
      enforceRes.json?.user?.semester === "1st Semester" &&
      enforceRes.json?.user?.division === "Div B" &&
      enforceRes.json?.user?.placementState === "aligned",
      "7. Concurrent state mismatch rejected (409); Head Admin enforce_official_to_editable resets editable placement"
    );

    // 8. Academic Roster Compatibility:
    // Verify newly publicly registered student ('registration_verified') immediately appears in Faculty Attendance, CIE/Marks,
    // and Assignment rosters, while pending self-edits stay isolated and 'legacy_verification_required' fails closed.
    const scriptSrc = fs.readFileSync(path.join(__dirname, "../public/script.js"), "utf8");
    const rosterStart = scriptSrc.indexOf("const VERIFIED_OFFICIAL_PLACEMENT_SOURCES");
    const rosterEnd = scriptSrc.indexOf("function getFacultySubjectDivision");
    assert(rosterStart >= 0 && rosterEnd > rosterStart, "Roster helper snippet must exist in script.js");

    const freshPublicStu = {
      ...pubStuRes.json.user,
      languageChoice: "Kannada",
      mathChoice: "Mathematics"
    };
    const rosterCtx = {
      ACADEMIC: {
        subjects: [
          { id: "cprog", name: "C Programming", semester: "1st Semester" },
          { id: "ds", name: "Data Structures", semester: "3rd Semester" }
        ]
      },
      SUBJECTS: [],
      getSemesterForSubject: (id) => (id === "ds" ? "3rd Semester" : "1st Semester"),
      USERS: {
        student: [
          freshPublicStu,
          {
            id: "s1",
            username: "verified_self_edited",
            status: "active",
            courseYear: "2nd Year",
            semester: "3rd Semester",
            division: "Div B",
            placementState: "student_modified_pending_review",
            officialPlacement: {
              courseYear: "1st Year",
              semester: "1st Semester",
              division: "Div A",
              academicYear: "2028–29",
              source: "admin_verified"
            }
          },
          {
            id: "s2",
            username: "legacy_unresolved",
            status: "active",
            courseYear: "1st Year",
            semester: "1st Semester",
            division: "Div A",
            placementState: "legacy_verification_required",
            officialPlacement: {
              courseYear: "",
              semester: "",
              division: "",
              academicYear: "",
              source: "legacy_unverified"
            }
          }
        ]
      }
    };
    vm.runInNewContext(scriptSrc.slice(rosterStart, rosterEnd), rosterCtx);

    // Attendance / CIE Marks roster queries (both use getStudentsForSubject + authoritative division match)
    const attDivBUsernames = rosterCtx.getStudentsForSubject("cprog", "Div B")
      .filter(s => rosterCtx.getAuthoritativeStudentPlacement(s)?.division === "Div B")
      .map(u => u.username);
    const cieDivAUsernames = rosterCtx.getStudentsForSubject("cprog", "Div A").map(u => u.username);
    const assignDivBPool = rosterCtx.USERS.student
      .filter(s => (s.status || "active") === "active" && rosterCtx.getAuthoritativeStudentPlacement(s)?.division === "Div B")
      .map(u => u.username);
    const dsDivB = rosterCtx.getStudentsForSubject("ds", "Div B").map(u => u.username);

    check(
      attDivBUsernames.includes("r4b_stu_pub") && !attDivBUsernames.includes("verified_self_edited") &&
      cieDivAUsernames.length === 1 && cieDivAUsernames[0] === "verified_self_edited" && !cieDivAUsernames.includes("legacy_unresolved") &&
      assignDivBPool.includes("r4b_stu_pub") && !assignDivBPool.includes("verified_self_edited") && !assignDivBPool.includes("legacy_unresolved") &&
      dsDivB.length === 0,
      "8. Faculty Attendance, CIE/Marks, and Assignment rosters immediately include public 'registration_verified' students, ignore self-edits, and exclude unverified legacy records"
    );

    // --- GROUP 2: Append-Only StudentLifecycleLedger Tests ---
    console.log("\n--- GROUP 2: Append-Only StudentLifecycleLedger Tests ---");

    // 9. Valid ledger creation including graduation_correction WITHOUT mandatory reason
    const gradCorrDoc = await new StudentLifecycleLedger({
      studentId: "stu-test-1",
      studentUsername: "r4b_stu_head",
      eventType: "graduation_correction",
      previousStatus: "graduated",
      newStatus: "active",
      actorUsername: "r4b_head_admin",
      actorRole: "head_admin",
      reason: "",
      metadata: { note: "Clerical reversal" }
    }).save();
    check(
      Boolean(gradCorrDoc.eventId) && gradCorrDoc.eventType === "graduation_correction" && gradCorrDoc.actorUsername === "r4b_head_admin",
      "9. StudentLifecycleLedger allows graduation_correction without mandatory reason and records actor/timestamp"
    );

    // 10. Invalid eventType, secret metadata key, and oversized metadata rejection
    let invalidEventErr = null;
    try {
      await new StudentLifecycleLedger({
        studentId: "stu-test-1",
        studentUsername: "r4b_stu_head",
        eventType: "fabricated_event_type",
        actorUsername: "r4b_head_admin",
        actorRole: "head_admin"
      }).save();
    } catch (e) { invalidEventErr = e; }

    let secretMetaErr = null;
    try {
      await new StudentLifecycleLedger({
        studentId: "stu-test-1",
        studentUsername: "r4b_stu_head",
        eventType: "official_placement_verified",
        actorUsername: "r4b_head_admin",
        actorRole: "head_admin",
        metadata: { passwordHash: "leaked_hash" }
      }).save();
    } catch (e) { secretMetaErr = e; }

    let hugeMetaErr = null;
    try {
      await new StudentLifecycleLedger({
        studentId: "stu-test-1",
        studentUsername: "r4b_stu_head",
        eventType: "official_placement_verified",
        actorUsername: "r4b_head_admin",
        actorRole: "head_admin",
        metadata: { blob: "x".repeat(2500) }
      }).save();
    } catch (e) { hugeMetaErr = e; }

    check(
      Boolean(invalidEventErr) && Boolean(secretMetaErr) && Boolean(hugeMetaErr),
      "10. Ledger rejects invalid eventType, forbidden secret keys, and oversized metadata (>2048B)"
    );

    // 11. Append-only immutability (updateOne, findOneAndUpdate, deleteOne, re-save prohibited)
    let updateBlocked = false;
    let deleteBlocked = false;
    let resaveBlocked = false;
    try { await StudentLifecycleLedger.updateOne({ eventId: gradCorrDoc.eventId }, { $set: { reason: "tamper" } }); } catch (e) { updateBlocked = e.code === "APPEND_ONLY_LEDGER"; }
    try { await StudentLifecycleLedger.deleteOne({ eventId: gradCorrDoc.eventId }); } catch (e) { deleteBlocked = e.code === "APPEND_ONLY_LEDGER"; }
    try { gradCorrDoc.reason = "tamper"; await gradCorrDoc.save(); } catch (e) { resaveBlocked = e.code === "APPEND_ONLY_LEDGER"; }
    check(
      updateBlocked && deleteBlocked && resaveBlocked,
      "11. StudentLifecycleLedger enforces append-only immutability (updateOne/deleteOne/re-save throw APPEND_ONLY_LEDGER)"
    );

    // 12. Ledger API RBAC & student isolation
    const selfLedgerRes = await request("GET", "/api/users/student/r4b_stu_pub/ledger", null, pubStuToken);
    const idorLedgerRes = await request("GET", "/api/users/student/r4b_stu_head/ledger", null, pubStuToken);
    const facLedgerRes = await request("GET", "/api/users/student/r4b_stu_pub/ledger", null, facToken);
    const adminLedgerRes = await request("GET", "/api/users/student/r4b_stu_pub/ledger", null, regAdminToken);
    check(
      selfLedgerRes.status === 200 && selfLedgerRes.json?.items?.length >= 2 &&
      idorLedgerRes.status === 403 &&
      facLedgerRes.status === 403 &&
      adminLedgerRes.status === 200 && adminLedgerRes.json?.items?.every(ev => !JSON.stringify(ev).includes("passwordHash")),
      "12. Ledger API allows owning student & admin (no secrets) while blocking student IDOR & faculty (403)"
    );

    // --- GROUP 3: Legacy Student Placement Backfill Tests ---
    console.log("\n--- GROUP 3: Legacy Student Placement Backfill Tests ---");

    const legIds = ["leg-v", "leg-u", "leg-m", "leg-c", "leg-inv", "leg-keep"];
    await User.collection.insertMany([
      {
        id: "leg-v",
        role: "student",
        name: "Legacy With Evidence",
        username: "leg_verified_ev",
        usernameLower: "leg_verified_ev",
        email: "leg_v@bcca.local",
        passwordHash: pwdHash,
        status: "active",
        courseYear: "2nd Year",
        semester: "3rd Semester",
        division: "Div A",
        academicYear: "2028–29",
        admissionYear: "2027–28",
        __v: 0
      },
      {
        id: "leg-u",
        role: "student",
        name: "Legacy Unverified",
        username: "leg_unverified",
        usernameLower: "leg_unverified",
        email: "leg_u@bcca.local",
        passwordHash: pwdHash,
        status: "active",
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2028–29",
        admissionYear: "",
        __v: 0
      },
      {
        id: "leg-m",
        role: "student",
        name: "Legacy Missing",
        username: "leg_missing",
        usernameLower: "leg_missing",
        email: "leg_m@bcca.local",
        passwordHash: pwdHash,
        status: "active",
        courseYear: "",
        semester: "",
        division: "",
        academicYear: "",
        admissionYear: "",
        __v: 0
      },
      {
        id: "leg-c",
        role: "student",
        name: "Legacy Conflict",
        username: "leg_conflict",
        usernameLower: "leg_conflict",
        email: "leg_c@bcca.local",
        passwordHash: pwdHash,
        status: "active",
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2028–29",
        admissionYear: "2027–28",
        __v: 0
      },
      {
        id: "leg-inv",
        role: "student",
        name: "Legacy Invalid",
        username: "leg_invalid",
        usernameLower: "leg_invalid",
        email: "leg_inv@bcca.local",
        passwordHash: pwdHash,
        status: "active",
        courseYear: "1st Year",
        semester: "5th Semester",
        division: "Div A",
        academicYear: "2028–29",
        __v: 0
      }
    ]);

    // Seed historical attendance & marks for leg_unverified to prove untouched preservation
    await Attendance.create({
      attendanceId: "att-leg-u-1",
      studentUsername: "leg_unverified",
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2028–29",
      date: "2028-08-01",
      isoDate: "2028-08-01",
      status: "P",
      records: { leg_unverified: "P" }
    });
    await Mark.create({
      markId: "2028–29_leg_unverified_cprog",
      studentUsername: "leg_unverified",
      subject: "cprog",
      academicYear: "2028–29",
      internal1: 18
    });

    const verifiedEvidenceMap = new Map([
      ["leg_verified_ev", { courseYear: "2nd Year", semester: "3rd Semester", division: "Div A", academicYear: "2028–29" }]
    ]);

    // 13. Dry-run executes zero DB mutations
    const dryRes = await runOfficialPlacementBackfill({
      apply: false,
      silent: true,
      verifiedEvidenceMap
    });
    const afterDryU = await User.findOne({ id: "leg-u" }).lean();
    check(
      dryRes.mode === "dry-run" &&
      dryRes.modifiedCount === 0 &&
      dryRes.summary.verifiedBackfillCount === 1 &&
      dryRes.summary.unverifiedLegacyCount === 1 &&
      dryRes.summary.missingPlacementCount === 1 &&
      dryRes.summary.conflictingCount >= 1 &&
      dryRes.summary.invalidPlacementCount === 1 &&
      afterDryU.placementState === undefined &&
      afterDryU.officialPlacement === undefined,
      "13. Backfill dry-run classifies all 5 legacy categories with zero DB mutations"
    );

    // 14. Static snapshot --apply rejected cleanly; Atlas SRV rejected without --allow-atlas
    let staticApplyErr = null;
    try {
      await runOfficialPlacementBackfill({
        apply: true,
        filePath: path.join(__dirname, "../data/database.json"),
        silent: true
      });
    } catch (e) { staticApplyErr = e; }

    let atlasBlockedErr = null;
    try {
      await mongoose.disconnect();
      await runOfficialPlacementBackfill({
        apply: false,
        uri: "mongodb+srv://invalid-example.mongodb.net/CampusSphere",
        silent: true
      });
    } catch (e) {
      atlasBlockedErr = e;
    } finally {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
      }
    }
    check(
      Boolean(staticApplyErr) && Boolean(atlasBlockedErr && atlasBlockedErr.message.includes("allow-atlas")),
      "14. Backfill enforces active DB for --apply and blocks Atlas SRV without explicit --allow-atlas"
    );

    // 15. Live --apply writes safely without fabricating admissionYear/academicYear or modifying records
    const applyRes1 = await runOfficialPlacementBackfill({
      apply: true,
      confirm: true,
      silent: true,
      verifiedEvidenceMap
    });
    const legVAfter = await User.findOne({ id: "leg-v" }).lean();
    const legUAfter = await User.findOne({ id: "leg-u" }).lean();
    const legMAfter = await User.findOne({ id: "leg-m" }).lean();
    const legInvAfter = await User.findOne({ id: "leg-inv" }).lean();
    const legAttPreserved = await Attendance.findOne({ attendanceId: "att-leg-u-1" }).lean();
    const legMarkPreserved = await Mark.findOne({ markId: "2028–29_leg_unverified_cprog" }).lean();

    check(
      applyRes1.applied === true &&
      applyRes1.modifiedCount >= 5 &&
      legVAfter.officialPlacement?.source === "legacy_backfill_verified" &&
      legVAfter.placementState === "aligned" &&
      legUAfter.placementState === "legacy_verification_required" &&
      legUAfter.officialPlacement?.source === "legacy_unverified" &&
      legUAfter.admissionYear === "" &&
      legMAfter.placementState === "legacy_verification_required" &&
      legMAfter.academicYear === "" &&
      legMAfter.semester === "" &&
      legInvAfter.placementState === "legacy_verification_required" &&
      legAttPreserved?.status === "P" &&
      legMarkPreserved?.internal1 === 18,
      "15. Backfill --apply verifies evidence, isolates unverified/missing/invalid without fabrication, preserves Attendance/Mark"
    );

    // 16. Idempotent rerun + CAS protection
    const applyRes2 = await runOfficialPlacementBackfill({
      apply: true,
      confirm: true,
      silent: true,
      verifiedEvidenceMap: new Map()
    });
    // Ensure Head Admin verified user (r4b_stu_head) was never overwritten by backfill
    const headStuAfter = await User.findOne({ username: "r4b_stu_head" }).lean();
    check(
      applyRes2.modifiedCount === 0 &&
      headStuAfter.officialPlacement?.source === "admin_verified" &&
      headStuAfter.placementState === "aligned",
      "16. Backfill rerun is idempotent (modifiedCount=0) and never overwrites admin_verified officialPlacement"
    );

    // Simulate concurrent CAS change during backfill classify->write window
    await User.collection.insertOne({
      id: "leg-cas",
      role: "student",
      name: "CAS Race Student",
      username: "leg_cas_race",
      usernameLower: "leg_cas_race",
      email: "leg_cas@bcca.local",
      passwordHash: pwdHash,
      status: "active",
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      academicYear: "2028–29",
      __v: 0
    });
    const origFindUpdate = User.findOneAndUpdate;
    let casIntercepted = false;
    User.findOneAndUpdate = function (filter, update, opts) {
      if (!casIntercepted && filter && String(filter._id || "").length > 0 && update?.$set?.placementState) {
        casIntercepted = true;
        // Return simulated null as if concurrent writer incremented __v first
        return { exec: async () => null };
      }
      return origFindUpdate.apply(this, arguments);
    };
    let casApplyRes;
    try {
      casApplyRes = await runOfficialPlacementBackfill({ apply: true, confirm: true, silent: true });
    } finally {
      User.findOneAndUpdate = origFindUpdate;
    }
    check(
      casApplyRes.conflictSkippedCount === 1 && casApplyRes.modifiedCount === 0,
      "17. Backfill compare-and-set skips concurrent modifications cleanly (conflictSkippedCount=1)"
    );

    console.log("\n======================================================================");
    console.log(`ROUND 4B FOUNDATION RESULTS: ${passed} Passed, ${failed} Failed`);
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
  console.error("Fatal Round 4B test error:", err);
  process.exit(1);
});
