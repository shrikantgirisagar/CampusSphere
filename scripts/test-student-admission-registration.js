// scripts/test-student-admission-registration.js
// Comprehensive verification suite for Round 3: Student Admission & Registration
// Covers all 20 required Round 3 test scenarios across isolated MongoMemoryReplSet & frontend contracts.

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_round3_admission_registration_secret_32chars";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";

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
const utils = require("../public/js/utils");

const TEST_PORT = 3195;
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
  console.log("CAMPUSSPHERE ROUND 3: STUDENT ADMISSION & REGISTRATION SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_admission_test", storageEngine: "wiredTiger" }
  });
  const parsed = new URL(replSet.getUri());
  parsed.pathname = "/CampusSphere_admission_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  try {
    const pwd = "StudentPass@2026";
    const pwdHash = await hashPassword(pwd);

    // Seed baseline Admin + legacy student (without status field) + existing active student
    await User.create({
      id: "adm-reg-1",
      role: "admin",
      name: "Admission Admin",
      username: "reg_admin_1",
      email: "reg_admin_1@bcca.edu",
      passwordHash: pwdHash
    });
    await User.collection.insertOne({
      id: "leg-reg-stu",
      role: "student",
      name: "Legacy Student",
      username: "legacy_reg_stu",
      usernameLower: "legacy_reg_stu",
      email: "legacy_reg_stu@bcca.edu",
      passwordHash: pwdHash,
      courseYear: "2nd Year",
      semester: "3rd Semester",
      division: "Div A",
      academicYear: "2025–26",
      admissionYear: "2024–25",
      tokenVersion: 0
    });

    const adminToken = (await request("POST", "/api/auth/login", {
      role: "admin",
      username: "reg_admin_1",
      password: pwd
    })).json?.token;

    // 9. Missing active academic-year rejection
    const noActiveRes = await request("POST", "/api/users", {
      role: "student",
      name: "Missing Year Student",
      username: "miss_year_stu",
      email: "miss_year_stu@bcca.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    check(
      noActiveRes.status === 400 && noActiveRes.json?.code === "ACTIVE_ACADEMIC_YEAR_REQUIRED",
      "9. Missing active academic-year rejects student registration (400 ACTIVE_ACADEMIC_YEAR_REQUIRED)"
    );

    // 10. Invalid academic-year configuration rejection (both malformed blank yearCode and MULTIPLE_ACTIVE_YEARS)
    await AcademicYear.collection.insertOne({
      yearCode: "",
      title: "Malformed Empty YearCode",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-06-30"),
      status: "active"
    });
    const malformedYearRes = await request("POST", "/api/users", {
      role: "student",
      name: "Malformed Year Student",
      username: "mal_year_stu",
      email: "mal_year_stu@bcca.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    });
    const academicYearService = require("../services/academicYearService");
    const origGetActive = academicYearService.getActiveAcademicYear.bind(academicYearService);
    academicYearService.getActiveAcademicYear = async () => {
      const err = new Error("Data integrity error: Multiple academic years are marked active.");
      err.code = "MULTIPLE_ACTIVE_YEARS";
      throw err;
    };
    let multiYearRes;
    try {
      multiYearRes = await request("POST", "/api/users", {
        role: "student",
        name: "Multi Year Student",
        username: "multi_year_stu",
        email: "multi_year_stu@bcca.edu",
        password: pwd,
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A"
      });
    } finally {
      academicYearService.getActiveAcademicYear = origGetActive;
    }
    check(
      malformedYearRes.status === 400 &&
      malformedYearRes.json?.code === "ACTIVE_ACADEMIC_YEAR_REQUIRED" &&
      multiYearRes.status === 409 &&
      multiYearRes.json?.code === "INVALID_ACADEMIC_YEAR_CONFIGURATION",
      "10. Invalid academic-year config rejects registration (400 malformed yearCode; 409 MULTIPLE_ACTIVE_YEARS)"
    );

    // Clean and seed canonical single active AcademicYear "2026–27"
    await AcademicYear.deleteMany({});
    await AcademicYear.create({
      yearCode: "2026–27",
      title: "Academic Year 2026-27",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-06-30"),
      status: "active"
    });
    await AcademicStore.create({
      storeKey: "default_academic_store",
      activeAcademicYear: "2026–27",
      students: {},
      notices: [],
      assignments: [],
      dailyAttendance: []
    });

    // 1 & 4 & 5 & 6 & 7 & 8. First-year student registration + auto academicYear + admissionYear + spoofing rejection
    const stu1Res = await request("POST", "/api/users", {
      role: "student",
      name: "First Year Applicant",
      username: "adm_stu_y1",
      email: "adm_stu_y1@bcca.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A",
      languageChoice: "Kannada",
      mathChoice: "Mathematics",
      academicYear: "1998–99",
      admissionYear: "1990–91",
      status: "graduated"
    });
    check(
      stu1Res.status === 201 && stu1Res.json?.user?.courseYear === "1st Year" && stu1Res.json?.user?.semester === "1st Semester",
      "1. First-year student registration succeeds (201)"
    );
    check(
      stu1Res.json?.user?.academicYear === "2026–27",
      "4. Server automatically assigns academicYear='2026–27' from active AcademicYear"
    );
    check(
      stu1Res.json?.user?.admissionYear === "2026–27",
      "5. First-year intake assigns admissionYear='2026–27' from active AcademicYear"
    );
    check(
      stu1Res.json?.user?.academicYear !== "1998–99",
      "6. Client academicYear spoofing is ignored by server"
    );
    check(
      stu1Res.json?.user?.admissionYear !== "1990–91",
      "7. Client admissionYear spoofing is ignored by server"
    );
    check(
      stu1Res.json?.user?.status === "active",
      "8. Client lifecycle status spoofing is ignored (assigned status='active')"
    );

    // 15 & 16. Registration token/session establishment & immediate authenticated API access after signup
    const signupToken = stu1Res.json?.token;
    check(
      typeof signupToken === "string" && signupToken.length > 20,
      "15. Student registration returns valid session token"
    );
    const immProfileRes = await request("GET", "/api/users/student/adm_stu_y1", null, signupToken);
    const immDataRes = await request("GET", "/api/academic/data", null, signupToken);
    const immPublicRes = await request("GET", "/api/users/public", null, signupToken);
    check(
      immProfileRes.status === 200 &&
      immProfileRes.json?.user?.username === "adm_stu_y1" &&
      immDataRes.status === 200 &&
      immPublicRes.status === 200 &&
      immPublicRes.json?.users?.length === 1,
      "16. Token from signup immediately authenticates GET /api/users/student/:u, /api/academic/data, and /api/users/public"
    );

    // 2. Second-year student registration (no admissionYear fabrication)
    const stu2Res = await request("POST", "/api/users", {
      role: "student",
      name: "Second Year Applicant",
      username: "adm_stu_y2",
      email: "adm_stu_y2@bcca.edu",
      password: pwd,
      courseYear: "2nd Year",
      semester: "4th Semester",
      division: "Div B",
      languageChoice: "Hindi",
      admissionYear: "2022–23"
    });
    check(
      stu2Res.status === 201 &&
      stu2Res.json?.user?.courseYear === "2nd Year" &&
      stu2Res.json?.user?.academicYear === "2026–27" &&
      stu2Res.json?.user?.admissionYear === "",
      "2. Second-year registration assigns academicYear='2026–27' without fabricating admissionYear"
    );

    // 3. Third-year student registration (no admissionYear fabrication)
    const stu3Res = await request("POST", "/api/users", {
      role: "student",
      name: "Third Year Applicant",
      username: "adm_stu_y3",
      email: "adm_stu_y3@bcca.edu",
      password: pwd,
      courseYear: "3rd Year",
      semester: "6th Semester",
      division: "Div A",
      languageChoice: "Kannada",
      admissionYear: "2021–22"
    });
    check(
      stu3Res.status === 201 &&
      stu3Res.json?.user?.courseYear === "3rd Year" &&
      stu3Res.json?.user?.semester === "6th Semester" &&
      stu3Res.json?.user?.academicYear === "2026–27" &&
      stu3Res.json?.user?.admissionYear === "",
      "3. Third-year registration assigns academicYear='2026–27' without fabricating admissionYear"
    );

    // 11. Invalid BCA placement rejection (backend + shared frontend utils helper)
    const badCombo1 = await request("POST", "/api/users", {
      role: "student",
      name: "Invalid Combo",
      username: "adm_bad_combo",
      email: "adm_bad_combo@bcca.edu",
      password: pwd,
      courseYear: "3rd Year",
      semester: "2nd Semester",
      division: "Div A"
    });
    const clientPlacementErr = utils.validateStudentBcaPlacement("3rd Year", "2nd Semester");
    const clientPlacementOk = utils.validateStudentBcaPlacement("3rd Year", "6th Semester");
    check(
      badCombo1.status === 400 &&
      badCombo1.json?.code === "INVALID_STUDENT_PLACEMENT" &&
      typeof clientPlacementErr === "string" &&
      clientPlacementOk === null,
      "11. Invalid BCA placement rejected on backend (400) and shared frontend validator"
    );

    // 12. Duplicate username rejection
    const dupUser = await request("POST", "/api/users", {
      role: "student",
      name: "Dup User",
      username: "ADM_STU_Y1",
      email: "unique_mail@bcca.edu",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    check(dupUser.status === 409, "12. Duplicate username (case-insensitive) rejected with 409");

    // 13. Duplicate email rejection
    const dupEmail = await request("POST", "/api/users", {
      role: "student",
      name: "Dup Email",
      username: "adm_stu_unique",
      email: "ADM_STU_Y1@BCCA.EDU",
      password: pwd,
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    check(dupEmail.status === 409, "13. Duplicate email rejected with 409");

    // 14. Password length policy (6-128 chars, string & non-empty, no letter/number complexity requirement) across backend + frontend HTML/JS
    const shortPwd5Api = await request("POST", "/api/users", {
      role: "student",
      name: "Short Pwd 5",
      username: "adm_short_pwd5",
      email: "adm_short_pwd5@bcca.edu",
      password: "12345",
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    const overPwd129Api = await request("POST", "/api/users", {
      role: "student",
      name: "Long Pwd 129",
      username: "adm_long_pwd129",
      email: "adm_long_pwd129@bcca.edu",
      password: "a".repeat(129),
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    const validPwd6DigitsApi = await request("POST", "/api/users", {
      role: "student",
      name: "Min Pwd 6",
      username: "adm_valid_pwd6",
      email: "adm_valid_pwd6@bcca.edu",
      password: "123456",
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    const validPwd128LettersApi = await request("POST", "/api/users", {
      role: "student",
      name: "Max Pwd 128",
      username: "adm_valid_pwd128",
      email: "adm_valid_pwd128@bcca.edu",
      password: "a".repeat(128),
      courseYear: "1st Year",
      semester: "1st Semester"
    });
    const htmlSrc = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
    const scriptSrc = fs.readFileSync(path.join(__dirname, "../public/script.js"), "utf8");
    const utilsSrc = fs.readFileSync(path.join(__dirname, "../public/js/utils.js"), "utf8");
    check(
      shortPwd5Api.status === 400 &&
      overPwd129Api.status === 400 &&
      (validPwd6DigitsApi.status === 200 || validPwd6DigitsApi.status === 201) &&
      (validPwd128LettersApi.status === 200 || validPwd128LettersApi.status === 201) &&
      typeof utils.validatePasswordStrength("") === "string" &&
      typeof utils.validatePasswordStrength("12345") === "string" &&
      typeof utils.validatePasswordStrength("a".repeat(129)) === "string" &&
      utils.validatePasswordStrength("123456") === null &&
      utils.validatePasswordStrength("abcdef") === null &&
      utils.validatePasswordStrength("a".repeat(128)) === null &&
      htmlSrc.includes('id="pageSignupPassword" type="password" required minlength="6" maxlength="128"') &&
      !htmlSrc.includes('minlength="10"') &&
      !scriptSrc.includes('minlength="10"') &&
      !utilsSrc.includes("at least one letter and one number"),
      "14. Password length policy (6-128 chars, no letter/number requirement) enforced consistently across backend API, HTML, and JS"
    );

    // 17. Unauthorized faculty signup rejection (backend 403 + public UI has no faculty signup tab/form)
    const unauthFac = await request("POST", "/api/users", {
      role: "faculty",
      name: "Rogue Faculty",
      username: "rogue_fac_reg",
      email: "rogue_fac@bcca.edu",
      password: pwd,
      subject: "cprog"
    });
    const studentCreatingFac = await request("POST", "/api/users", {
      role: "faculty",
      name: "Student Escalate Fac",
      username: "esc_fac_reg",
      email: "esc_fac@bcca.edu",
      password: pwd,
      subject: "cprog"
    }, signupToken);
    check(
      unauthFac.status === 403 &&
      studentCreatingFac.status === 403 &&
      htmlSrc.includes('id="tabSignupFaculty"') &&
      htmlSrc.includes('id="pageFacultyFields"') &&
      scriptSrc.includes('/api/auth/register-faculty'),
      "17. Direct POST /api/users faculty creation blocked (403); public faculty signup uses pending-approval workflow"
    );

    // 18. Administrator-only faculty creation
    const adminFacRes = await request("POST", "/api/users", {
      role: "faculty",
      name: "Authorized New Faculty",
      username: "adm_fac_new",
      email: "adm_fac_new@bcca.edu",
      password: pwd,
      subject: "cprog",
      subjects: ["cprog"]
    }, adminToken);
    check(
      adminFacRes.status === 201 && adminFacRes.json?.user?.role === "faculty" && adminFacRes.json?.user?.status === "active",
      "18. Authorized administrator can create faculty accounts (201 Created)"
    );

    // 19. Existing student login regression & session bootstrap alignment
    const stuLogin = await request("POST", "/api/auth/login", {
      role: "student",
      username: "adm_stu_y1",
      password: pwd
    });
    check(
      stuLogin.status === 200 &&
      typeof stuLogin.json?.token === "string" &&
      stuLogin.json?.user?.admissionYear === "2026–27" &&
      scriptSrc.includes("establishSession: true"),
      "19. Existing student login succeeds (200) and public signup establishes authenticated session cleanly"
    );

    // 20. Legacy account compatibility (student without status field logs in as active)
    const legacyLogin = await request("POST", "/api/auth/login", {
      role: "student",
      username: "legacy_reg_stu",
      password: pwd
    });
    check(
      legacyLogin.status === 200 &&
      legacyLogin.json?.user?.status === "active" &&
      legacyLogin.json?.user?.admissionYear === "2024–25" &&
      legacyLogin.json?.user?.academicYear === "2025–26",
      "20. Legacy student document without status field authenticates as active preserving cohort fields"
    );

    // 21. Round 3.2 (QA-R3.1-01): Execute division pill & change listener in VM to prove zero recursion & correct active/ARIA states
    const cssSrc = fs.readFileSync(path.join(__dirname, "../public/style.css"), "utf8");
    let divisionRecursionCaught = null;
    let divisionEventsFired = 0;
    let divAState = null;
    let divBState = null;
    try {
      const makeBtn = (divName) => {
        const classes = new Set();
        const attrs = { "data-div": divName, "aria-checked": "false" };
        return {
          focusCalled: false,
          getAttribute: (k) => attrs[k] ?? null,
          setAttribute: (k, v) => { attrs[k] = String(v); },
          classList: {
            toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
            contains: (c) => classes.has(c)
          },
          focus() { this.focusCalled = true; },
          closest(sel) { return sel === ".div-pill-btn" ? this : null; }
        };
      };
      const btnA = makeBtn("Div A");
      const btnB = makeBtn("Div B");
      const mockInputListeners = {};
      const mockInput = {
        value: "",
        addEventListener: (type, fn) => {
          mockInputListeners[type] = mockInputListeners[type] || [];
          mockInputListeners[type].push(fn);
        },
        dispatchEvent: (evt) => {
          divisionEventsFired += 1;
          if (divisionEventsFired > 20) throw new RangeError("Excessive synthetic change dispatch loop");
          for (const fn of (mockInputListeners[evt.type] || [])) fn(evt);
        }
      };
      const toggleListeners = {};
      const mockToggle = {
        __hasDivisionDelegation: false,
        querySelectorAll: () => [btnA, btnB],
        addEventListener: (type, fn) => {
          toggleListeners[type] = toggleListeners[type] || [];
          toggleListeners[type].push(fn);
        }
      };
      const blockStart = scriptSrc.indexOf("const syncPageDivisionPillUI =");
      const blockEnd = scriptSrc.indexOf("const populatePageDivisionSelect =");
      const listenerStart = scriptSrc.indexOf("if (pageSignupDivision) {\n    pageSignupDivision.addEventListener(\"change\"") >= 0
        ? scriptSrc.indexOf("if (pageSignupDivision) {\n    pageSignupDivision.addEventListener(\"change\"")
        : scriptSrc.indexOf("if (pageSignupDivision) {\r\n    pageSignupDivision.addEventListener(\"change\"");
      const listenerEnd = scriptSrc.indexOf("const setPageSignupLanguageValue =", listenerStart);
      assert(blockStart >= 0 && blockEnd > blockStart && listenerStart >= 0 && listenerEnd > listenerStart, "Division controller snippets must exist");

      const ctx = {
        Event: class MockEvent { constructor(type) { this.type = type; } },
        document: { getElementById: (id) => (id === "pageDivisionSegmentedToggle" ? mockToggle : null) },
        pageSignupDivision: mockInput
      };
      vm.runInNewContext(
        scriptSrc.slice(blockStart, blockEnd) + "\n" + scriptSrc.slice(listenerStart, listenerEnd) + "\nwirePageDivisionPillEvents();",
        ctx
      );

      // Simulate clicking Div A, then Div B
      const fireClick = (btn) => {
        for (const fn of (toggleListeners.click || [])) {
          fn({ target: btn, preventDefault() {} });
        }
      };
      fireClick(btnA);
      const afterAVal = mockInput.value;
      const afterAActive = btnA.classList.contains("active") && !btnB.classList.contains("active") && btnA.getAttribute("aria-checked") === "true" && btnB.getAttribute("aria-checked") === "false";
      fireClick(btnB);
      divAState = { val: afterAVal, activeOk: afterAActive };
      divBState = {
        val: mockInput.value,
        activeOk: !btnA.classList.contains("active") && btnB.classList.contains("active") && btnA.getAttribute("aria-checked") === "false" && btnB.getAttribute("aria-checked") === "true"
      };
    } catch (divErr) {
      divisionRecursionCaught = divErr;
    }
    check(
      !divisionRecursionCaught &&
      divisionEventsFired === 2 &&
      divAState?.val === "Div A" && divAState?.activeOk &&
      divBState?.val === "Div B" && divBState?.activeOk,
      "21. Division pill selection updates value, .active class, and aria-checked cleanly with zero recursion"
    );

    // 22. Round 3.2 (QA-R3.1-02 / 03 / 04) updated for restored approval-protected faculty signup
    check(
      htmlSrc.includes("<strong>Faculty Registration</strong>") &&
      htmlSrc.includes("pending until approved by an Admin") &&
      scriptSrc.includes('<span class="sem-placeholder">Select Course Year first</span>') &&
      cssSrc.includes(".signup-card .semester-segmented-toggle .sem-placeholder") &&
      cssSrc.includes("grid-column: 1 / -1") &&
      scriptSrc.includes("function clearPendingNotificationPrompt()") &&
      scriptSrc.includes('document.querySelector(".notif-permission-toast")'),
      "22. Showcase copy (approval-protected faculty signup), full-width semester placeholder CSS, and notification prompt deduplication verified"
    );

    console.log("\n======================================================================");
    console.log(`ROUND 3 ADMISSION & REGISTRATION RESULTS: ${passed} Passed, ${failed} Failed`);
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
  console.error("Fatal Round 3 test suite error:", err);
  process.exit(1);
});
