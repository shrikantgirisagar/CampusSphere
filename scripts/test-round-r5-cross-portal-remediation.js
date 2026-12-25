// scripts/test-round-r5-cross-portal-remediation.js
// Round R5 Verification Suite: Cross-Portal Canonical Alignment, Syllabus Repair,
// Graduated/Academic-Year Isolation, Status/Ledger Integrity, Logout, Dashboard CIE,
// Faculty Subject Switcher Sync, Legacy Faculty Fail-Closed Auth, and Attendance Summary Honesty.

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test_round_r5_cross_portal_secret_key_32_chars";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.HEAD_ADMIN_USERNAMES = "r5_head_admin";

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
const Assignment = require("../models/Assignment");
const Note = require("../models/Note");
const Notice = require("../models/Notice");
const Timetable = require("../models/Timetable");
const Syllabus = require("../models/Syllabus");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const PushSubscription = require("../models/PushSubscription");
const pushNotificationService = require("../services/pushNotificationService");

const TEST_PORT = 3198;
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
      if (Buffer.isBuffer(body)) {
        payload = body;
        if (!headers["Content-Length"]) headers["Content-Length"] = body.length;
      } else {
        payload = typeof body === "string" ? body : JSON.stringify(body);
        if (!headers["Content-Type"]) headers["Content-Type"] = "application/json";
        headers["Content-Length"] = Buffer.byteLength(payload);
      }
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        const raw = buffer.toString("utf8");
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, json, raw, buffer });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function createMultipartPdf(fields, fileInfo) {
  const boundary = "----R5Boundary" + crypto.randomBytes(6).toString("hex");
  const parts = [];
  for (const [k, v] of Object.entries(fields || {})) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (fileInfo) {
    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileInfo.filename}"\r\n` +
      `Content-Type: ${fileInfo.contentType || "application/pdf"}\r\n\r\n`
    ));
    parts.push(fileInfo.buffer);
    parts.push(Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(parts);
  return {
    body,
    headers: {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": body.length
    }
  };
}

async function main() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE ROUND R5: CROSS-PORTAL REMEDIATION & SECURITY SUITE");
  console.log("======================================================================\n");

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: "CampusSphere_r5_test", storageEngine: "wiredTiger" }
  });
  const parsed = new URL(replSet.getUri());
  parsed.pathname = "/CampusSphere_r5_test";
  const mongoUri = parsed.toString();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await Promise.all([
    User.syncIndexes(),
    Syllabus.syncIndexes(),
    StudentLifecycleLedger.syncIndexes(),
    Timetable.syncIndexes()
  ]);

  const app = require("../server");
  const serverInstance = http.createServer(app);
  await new Promise(resolve => serverInstance.listen(TEST_PORT, "127.0.0.1", resolve));

  const createdUploadFiles = [];
  try {
    const pwd = "R5Secure@2026";
    const pwdHash = await hashPassword(pwd);

    // Seed Academic Years: 2025–26 (completed), 2026–27 (active), 2024–25 (historical/archived)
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
      },
      {
        yearCode: "2024–25",
        title: "Academic Year 2024-25",
        startDate: new Date("2024-07-01"),
        endDate: new Date("2025-06-30"),
        status: "completed"
      }
    ]);

    const pdfAttachmentBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n").toString("base64");
    const attachDir = path.resolve(__dirname, "../uploads/attachments");
    fs.mkdirSync(attachDir, { recursive: true });
    const divBAttachName = `r5_divb_attach_${Date.now()}.pdf`;
    const divBAttachPath = path.join(attachDir, divBAttachName);
    fs.writeFileSync(divBAttachPath, "%PDF-1.4\n%Div B Attachment\n%%EOF\n");
    createdUploadFiles.push(divBAttachPath);

    const divAAttachName = `r5_diva_attach_${Date.now()}.pdf`;
    const divAAttachPath = path.join(attachDir, divAAttachName);
    fs.writeFileSync(divAAttachPath, "%PDF-1.4\n%Div A Attachment\n%%EOF\n");
    createdUploadFiles.push(divAAttachPath);

    await AcademicStore.create({
      storeKey: "default_academic_store",
      activeAcademicYear: "2026–27",
      divisions: {
        "1st Year": ["Div A", "Div B"],
        "2nd Year": ["Div A", "Div B"],
        "3rd Year": ["Div A", "Div B"]
      },
      students: {
        r5_stu_diva: {
          name: "R5 Student Div A",
          division: "Div A",
          semester: "1st Semester",
          academicYear: "2026–27",
          marks: { cprog: { internal1: 18, internal2: null, assignment: 9, maxInternal1: 20, maxInternal2: 20, academicYear: "2026–27" } },
          attendance: {}
        },
        r5_grad_stu: {
          name: "R5 Graduated Student",
          division: "Div A",
          semester: "6th Semester",
          academicYear: "2025–26",
          marks: { majorproject: { internal1: 19, internal2: 20, assignment: 10, academicYear: "2025–26" } },
          attendance: {}
        }
      },
      notices: [
        {
          id: "r5_not_diva_active",
          noticeId: "r5_not_diva_active",
          title: "Div A Official Active Notice",
          text: "Only for official Div A 1st Sem",
          authorRole: "faculty",
          authorUsername: "r5_fac_diva",
          postedBy: "r5_fac_diva",
          target: "student",
          targetDivision: "Div A",
          targetSemester: "1st Semester",
          academicYear: "2026–27"
        },
        {
          id: "r5_not_divb_active",
          noticeId: "r5_not_divb_active",
          title: "Div B Restricted Active Notice",
          text: "Only for official Div B 1st Sem",
          authorRole: "faculty",
          authorUsername: "r5_fac_divb",
          postedBy: "r5_fac_divb",
          target: "student",
          targetDivision: "Div B",
          targetSemester: "1st Semester",
          academicYear: "2026–27",
          fileName: "divb.pdf",
          fileData: `/api/academic/attachments/${divBAttachName}`,
          attachmentPath: divBAttachName
        },
        {
          id: "r5_not_diva_attach",
          noticeId: "r5_not_diva_attach",
          title: "Div A Official Attachment Notice",
          text: "Div A study circular",
          authorRole: "faculty",
          authorUsername: "r5_fac_diva",
          postedBy: "r5_fac_diva",
          target: "student",
          targetDivision: "Div A",
          targetSemester: "1st Semester",
          academicYear: "2026–27",
          fileName: "diva.pdf",
          fileData: `/api/academic/attachments/${divAAttachName}`,
          attachmentPath: divAAttachName
        },
        {
          id: "r5_not_hist_2025",
          noticeId: "r5_not_hist_2025",
          title: "2025-26 Archive Broadcast Notice",
          text: "Historical year notice",
          authorRole: "admin",
          authorUsername: "r5_head_admin",
          postedBy: "r5_head_admin",
          target: "student",
          targetDivision: "All Divisions",
          targetSemester: "All Semesters",
          academicYear: "2025–26"
        },
        {
          id: "r5_not_fac_hist_2025",
          noticeId: "r5_not_fac_hist_2025",
          title: "2025-26 Faculty Historical Circular",
          text: "Old year faculty circular",
          authorRole: "admin",
          authorUsername: "r5_head_admin",
          postedBy: "r5_head_admin",
          target: "faculty",
          academicYear: "2025–26"
        },
        {
          id: "r5_not_fac_active_2026",
          noticeId: "r5_not_fac_active_2026",
          title: "2026-27 Active Faculty Circular",
          text: "Active year faculty circular",
          authorRole: "admin",
          authorUsername: "r5_head_admin",
          postedBy: "r5_head_admin",
          target: "faculty",
          academicYear: "2026–27"
        },
        {
          id: "r5_not_univ_broadcast",
          noticeId: "r5_not_univ_broadcast",
          title: "2026-27 Admin Verified-Student Broadcast",
          text: "Campus-wide student broadcast for verified active students",
          authorRole: "admin",
          authorUsername: "r5_head_admin",
          postedBy: "r5_head_admin",
          target: "student",
          targetDivision: "All Divisions",
          targetSemester: "All Semesters",
          academicYear: "2026–27"
        }
      ],
      timetable: [
        { division: "Div A", semester: "1st Semester", academicYear: "2026–27", day: "Monday", time: "09:00-10:00", subject: "cprog", subjectText: "C Programming" },
        { division: "Div B", semester: "1st Semester", academicYear: "2026–27", day: "Monday", time: "09:00-10:00", subject: "cprog", subjectText: "Div B Secret Slot" },
        { division: "Div A", semester: "1st Semester", academicYear: "2025–26", day: "Tuesday", time: "10:00-11:00", subject: "dbms", subjectText: "Past Year Slot" }
      ],
      assignments: [],
      notes: [
        {
          id: "r5_note_diva_active",
          noteId: "r5_note_diva_active",
          title: "Div A Official Attachment Note",
          subject: "cprog",
          division: "Div A",
          semester: "1st Semester",
          uploadedBy: "r5_fac_diva",
          academicYear: "2026–27",
          fileName: "diva.pdf",
          fileData: `/api/academic/attachments/${divAAttachName}`,
          attachmentPath: divAAttachName
        },
        {
          id: "r5_note_divb_active",
          noteId: "r5_note_divb_active",
          title: "Div B Restricted Attachment Note",
          subject: "cprog",
          division: "Div B",
          semester: "1st Semester",
          uploadedBy: "r5_fac_divb",
          academicYear: "2026–27",
          fileName: "divb.pdf",
          fileData: `/api/academic/attachments/${divBAttachName}`,
          attachmentPath: divBAttachName
        }
      ],
      dailyAttendance: [
        {
          id: "att_2026_present",
          subject: "cprog",
          division: "Div A",
          semester: "1st Semester",
          academicYear: "2026–27",
          date: "05-08-26",
          isoDate: "2026-08-05",
          records: { r5_stu_diva: "P", r5_other_stu: "A" }
        },
        {
          id: "att_2026_absent_from_records",
          subject: "cprog",
          division: "Div A",
          semester: "1st Semester",
          academicYear: "2026–27",
          date: "06-08-26",
          isoDate: "2026-08-06",
          records: { r5_other_stu: "P" }
        },
        {
          id: "att_2025_hist",
          subject: "cprog",
          division: "Div A",
          semester: "1st Semester",
          academicYear: "2025–26",
          date: "05-08-25",
          isoDate: "2025-08-05",
          records: { r5_stu_diva: "P" }
        }
      ]
    });

    await Timetable.create([
      {
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27",
        days: ["Monday"],
        timeSlots: ["09:00 - 10:00"],
        cells: [{ dayIndex: 0, slotIndex: 0, subject: "cprog" }]
      },
      {
        semester: "1st Semester",
        division: "Div B",
        academicYear: "2026–27",
        days: ["Monday"],
        timeSlots: ["09:00 - 10:00"],
        cells: [{ dayIndex: 0, slotIndex: 0, subject: "cprog" }]
      },
      {
        semester: "6th Semester",
        division: "Div A",
        academicYear: "2025–26",
        days: ["Monday"],
        timeSlots: ["10:00 - 11:00"],
        cells: [{ dayIndex: 0, slotIndex: 0, subject: "majorproject" }]
      }
    ]);

    await Attendance.create({
      id: "att_2025_grad_hist",
      attendanceId: "att_2025_grad_hist",
      subject: "majorproject",
      division: "Div A",
      semester: "6th Semester",
      academicYear: "2025–26",
      date: "10-08-25",
      isoDate: "2025-08-10",
      records: { r5_grad_stu: "P" },
      facultyUsername: "r5_fac_diva"
    });

    await User.create([
      { id: "r5-adm-head", role: "admin", name: "R5 Head Admin", username: "r5_head_admin", email: "r5_head@bcca.local", passwordHash: pwdHash },
      { id: "r5-adm-reg", role: "admin", name: "R5 Regular Admin", username: "r5_reg_admin", email: "r5_reg@bcca.local", passwordHash: pwdHash },
      {
        id: "r5-fac-diva",
        role: "faculty",
        name: "R5 Faculty Div A",
        username: "r5_fac_diva",
        email: "r5_faca@bcca.local",
        passwordHash: pwdHash,
        subject: "cprog",
        subjects: ["cprog"],
        division: "Div A",
        facultyAllocations: [{ academicYear: "2026–27", subject: "cprog", semester: "1st Semester", division: "Div A", status: "active" }]
      },
      {
        id: "r5-fac-divb",
        role: "faculty",
        name: "R5 Faculty Div B",
        username: "r5_fac_divb",
        email: "r5_facb@bcca.local",
        passwordHash: pwdHash,
        subject: "cprog",
        subjects: ["cprog"],
        division: "Div B",
        facultyAllocations: [{ academicYear: "2026–27", subject: "cprog", semester: "1st Semester", division: "Div B", status: "active" }]
      },
      {
        id: "r5-fac-leg-unscoped",
        role: "faculty",
        name: "R5 Legacy Unscoped Faculty",
        username: "r5_fac_leg_unscoped",
        email: "r5_facleg@bcca.local",
        passwordHash: pwdHash,
        subject: "cprog",
        subjects: ["cprog"],
        division: "Div A"
      },
      {
        id: "r5-stu-diva",
        role: "student",
        name: "R5 Student Div A",
        username: "r5_stu_diva",
        email: "r5_stua@bcca.local",
        passwordHash: pwdHash,
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27",
        admissionYear: "2026–27",
        placementState: "aligned",
        officialPlacement: {
          courseYear: "1st Year",
          semester: "1st Semester",
          division: "Div A",
          academicYear: "2026–27",
          source: "registration_verified"
        }
      },
      {
        id: "r51-stu-missing",
        role: "student",
        name: "R5.1 Missing Placement Student",
        username: "r51_stu_missing",
        email: "r51_miss@bcca.local",
        passwordHash: pwdHash,
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27"
      },
      {
        id: "r51-stu-legacy",
        role: "student",
        name: "R5.1 Legacy Unverified Student",
        username: "r51_stu_legacy",
        email: "r51_leg@bcca.local",
        passwordHash: pwdHash,
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27",
        placementState: "legacy_verification_required",
        officialPlacement: {
          courseYear: "",
          semester: "",
          division: "",
          academicYear: "",
          source: "legacy_unverified"
        }
      },
      {
        id: "r5-stu-grad",
        role: "student",
        name: "R5 Graduated Student",
        username: "r5_grad_stu",
        email: "r5_grad@bcca.local",
        passwordHash: pwdHash,
        status: "graduated",
        exitAcademicYear: "2025–26",
        courseYear: "3rd Year",
        semester: "6th Semester",
        division: "Div A",
        academicYear: "2025–26",
        admissionYear: "2023–24",
        placementState: "aligned",
        officialPlacement: {
          courseYear: "3rd Year",
          semester: "6th Semester",
          division: "Div A",
          academicYear: "2025–26",
          source: "admin_verified"
        }
      },
      {
        id: "r5-stu-rename",
        role: "student",
        name: "R5 Rename Student",
        username: "r5_stu_rename_src",
        email: "r5_ren@bcca.local",
        passwordHash: pwdHash,
        courseYear: "1st Year",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27",
        admissionYear: "2026–27",
        placementState: "aligned",
        officialPlacement: {
          courseYear: "1st Year",
          semester: "1st Semester",
          division: "Div A",
          academicYear: "2026–27",
          source: "registration_verified"
        }
      }
    ]);

    await StudentLifecycleLedger.create([
      {
        eventId: `ledger-r5-init-${Date.now()}`,
        studentId: "r5-stu-diva",
        studentUsername: "r5_stu_diva",
        eventType: "admission",
        newPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div A", academicYear: "2026–27", source: "registration_verified" },
        previousStatus: "",
        newStatus: "active",
        actorUsername: "system",
        actorRole: "system"
      },
      {
        eventId: `ledger-r5-ren-${Date.now()}`,
        studentId: "r5-stu-rename",
        studentUsername: "r5_stu_rename_src",
        eventType: "admission",
        newPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div A", academicYear: "2026–27", source: "registration_verified" },
        previousStatus: "",
        newStatus: "active",
        actorUsername: "system",
        actorRole: "system"
      }
    ]);

    const headToken = (await request("POST", "/api/auth/login", { role: "admin", username: "r5_head_admin", password: pwd })).json?.token;
    const regAdminToken = (await request("POST", "/api/auth/login", { role: "admin", username: "r5_reg_admin", password: pwd })).json?.token;
    const facAToken = (await request("POST", "/api/auth/login", { role: "faculty", username: "r5_fac_diva", password: pwd })).json?.token;
    const facBToken = (await request("POST", "/api/auth/login", { role: "faculty", username: "r5_fac_divb", password: pwd })).json?.token;
    const facLegToken = (await request("POST", "/api/auth/login", { role: "faculty", username: "r5_fac_leg_unscoped", password: pwd })).json?.token;
    let stuAToken = (await request("POST", "/api/auth/login", { role: "student", username: "r5_stu_diva", password: pwd })).json?.token;
    const gradToken = (await request("POST", "/api/auth/login", { role: "student", username: "r5_grad_stu", password: pwd })).json?.token;

    // -------------------------------------------------------------------------
    // R5-A: Syllabus Upload, Multi-Year Isolation & Scoped Delete
    // -------------------------------------------------------------------------
    console.log("--- 1. R5-A: Syllabus Upload, Multi-Year Isolation & Scoped Delete ---");
    const pdfBuf2025 = Buffer.from("%PDF-1.4\n% 2025-26 Syllabus\n%%EOF\n");
    const pdfBuf2026 = Buffer.from("%PDF-1.4\n% 2026-27 Syllabus\n%%EOF\n");

    const up2025 = createMultipartPdf({ yearLevel: "1", academicYear: "2025–26" }, { filename: "syl_2025.pdf", buffer: pdfBuf2025 });
    const up2026 = createMultipartPdf({ yearLevel: "1", academicYear: "2026–27" }, { filename: "syl_2026.pdf", buffer: pdfBuf2026 });

    const post2025 = await request("POST", "/api/syllabus", up2025.body, headToken, up2025.headers);
    const post2026 = await request("POST", "/api/syllabus", up2026.body, headToken, up2026.headers);
    if (post2025.json?.syllabus?.academicYear) {
      const d25 = await Syllabus.findOne({ yearLevel: 1, academicYear: "2025–26" }).lean();
      if (d25?.storagePath) createdUploadFiles.push(d25.storagePath);
    }
    if (post2026.json?.syllabus?.academicYear) {
      const d26 = await Syllabus.findOne({ yearLevel: 1, academicYear: "2026–27" }).lean();
      if (d26?.storagePath) createdUploadFiles.push(d26.storagePath);
    }

    const get2025 = await request("GET", "/api/syllabus/1?academicYear=2025%E2%80%9326", null, stuAToken);
    const dl2025 = await request("GET", "/api/syllabus/1/download?academicYear=2025%E2%80%9326", null, stuAToken);
    const dl2026 = await request("GET", "/api/syllabus/1/download?academicYear=2026%E2%80%9327", null, stuAToken);

    check(
      post2025.status === 200 && post2026.status === 200 &&
      post2026.json?.message === "First Year BCA syllabus uploaded successfully." &&
      get2025.status === 200 && get2025.json?.syllabus?.originalFilename === "syl_2025.pdf" &&
      dl2025.status === 200 && dl2025.raw.includes("2025-26 Syllabus") &&
      dl2026.status === 200 && dl2026.raw.includes("2026-27 Syllabus"),
      "R5-A.1: POST /api/syllabus (config->courseMeta fixed), multi-year GET & download isolated by academicYear"
    );

    const del2025 = await request("DELETE", "/api/syllabus/1?academicYear=2025%E2%80%9326", null, headToken);
    const remaining2025 = await Syllabus.findOne({ yearLevel: 1, academicYear: "2025–26" }).lean();
    const remaining2026 = await Syllabus.findOne({ yearLevel: 1, academicYear: "2026–27" }).lean();
    const emptyYrDel = await request("DELETE", "/api/syllabus/1?academicYear=", null, headToken);

    check(
      del2025.status === 200 &&
      remaining2025 === null &&
      remaining2026 !== null &&
      fs.existsSync(remaining2026.storagePath) &&
      emptyYrDel.status === 400,
      "R5-A.2: DELETE /api/syllabus/:yearLevel deletes ONLY target academicYear and preserves other years' DB + file"
    );

    // -------------------------------------------------------------------------
    // R5-B: Authoritative officialPlacement vs Unapproved Self-Edits
    // -------------------------------------------------------------------------
    console.log("\n--- 2. R5-B: Authoritative officialPlacement Cross-Portal Enforcement ---");
    const badDivEdit = await request("PUT", "/api/users/student/r5_stu_diva", { division: "Div Rogue" }, stuAToken);
    const pendingEdit = await request("PUT", "/api/users/student/r5_stu_diva", {
      division: "Div B",
      semester: "3rd Semester",
      courseYear: "2nd Year"
    }, stuAToken);
    const stuAfterEdit = await User.findOne({ username: "r5_stu_diva" }).lean();

    check(
      badDivEdit.status === 400 && badDivEdit.json?.code === "INVALID_DIVISION" &&
      pendingEdit.status === 200 &&
      stuAfterEdit.placementState === "student_modified_pending_review" &&
      stuAfterEdit.division === "Div B" &&
      stuAfterEdit.officialPlacement?.division === "Div A" &&
      stuAfterEdit.officialPlacement?.semester === "1st Semester",
      "R5-B.1: Student division catalog validated (400 INVALID_DIVISION); valid edit enters pending review without mutating officialPlacement"
    );

    const stuDataPending = await request("GET", "/api/academic/data", null, stuAToken);
    const stuNoticesIds = (stuDataPending.json?.data?.notices || []).map(n => n.id);
    const stuNotesIds = (stuDataPending.json?.data?.notes || []).map(n => n.id);
    const stuTtPending = await request("GET", "/api/timetable", null, stuAToken);
    const attDivBFetch = await request("GET", `/api/academic/attachments/${encodeURIComponent(divBAttachName)}`, null, stuAToken);
    const attDivAFetch = await request("GET", `/api/academic/attachments/${encodeURIComponent(divAAttachName)}`, null, stuAToken);

    check(
      stuDataPending.status === 200 &&
      stuNoticesIds.length === 0 &&
      stuNotesIds.includes("r5_note_diva_active") &&
      !stuNotesIds.includes("r5_note_divb_active") &&
      stuTtPending.status === 200 &&
      stuTtPending.json?.division === "Div A" &&
      stuTtPending.json?.semester === "1st Semester" &&
      attDivBFetch.status === 403 &&
      attDivAFetch.status === 200,
      "R5-B.2: Unapproved edit cannot access Div B/3rd Sem academic data, timetable, or attachments (notices retired [])",
      `data=${stuDataPending.status} notices=${JSON.stringify(stuNoticesIds)} notes=${JSON.stringify(stuNotesIds)} tt=${stuTtPending.status}:${stuTtPending.json?.division}/${stuTtPending.json?.semester} attB=${attDivBFetch.status} attA=${attDivAFetch.status}:${attDivAFetch.json?.message || ""}`
    );

    // Faculty Div B cannot write marks or assignments to officially-Div-A student; Faculty Div A retains scope
    const facBMarks = await request("PUT", "/api/academic/marks", {
      subject: "cprog",
      division: "Div B",
      semester: "1st Semester",
      academicYear: "2026–27",
      entries: [{ studentUsername: "r5_stu_diva", internal1: 15, internal2: null, assignment: 8 }]
    }, facBToken);
    const facAMarks = await request("PUT", "/api/academic/marks", {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      entries: [{ studentUsername: "r5_stu_diva", internal1: 18, internal2: null, assignment: 9 }]
    }, facAToken);
    const facBAsgn = await request("POST", "/api/academic/assignments", {
      id: `r5_bad_asgn_${Date.now()}`,
      title: "Div B Target Attempt",
      subject: "cprog",
      targetDivision: "Div B",
      semester: "1st Semester",
      due: "2026-10-10",
      students: ["r5_stu_diva"],
      academicYear: "2026–27"
    }, facBToken);

    check(
      facBMarks.status === 403 && facBAsgn.status === 403 && facAMarks.status === 200,
      "R5-B.3: Faculty marks & assignments obey officialPlacement (Div B blocked 403; Div A allowed 200)"
    );

    // Push notifications respect officialPlacement (Div B note must NOT dispatch to official-Div-A student; retired notifyNotice removed)
    await PushSubscription.create({
      userId: "r5-stu-diva",
      username: "r5_stu_diva",
      role: "student",
      endpoint: "https://push.local/r5-stua",
      keys: { p256dh: "pk", auth: "ak" }
    });
    const origFindSub = PushSubscription.find.bind(PushSubscription);
    const pushedRecipients = [];
    PushSubscription.find = function (query, ...args) {
      if (query && query.username && query.username.$in) {
        pushedRecipients.push(...query.username.$in);
      }
      return origFindSub(query, ...args);
    };
    await pushNotificationService.notifyNote({
      id: `r5_push_divb_${Date.now()}`,
      title: "Div B Note Push Test",
      subject: "cprog",
      division: "Div B",
      semester: "1st Semester",
      academicYear: "2026–27"
    });
    PushSubscription.find = origFindSub;
    check(
      typeof pushNotificationService.notifyNotice === "undefined" &&
      !pushedRecipients.includes("r5_stu_diva"),
      "R5-B.4: Push notifications exclude student with pending Div B self-edit whose officialPlacement is Div A (notifyNotice retired)"
    );

    // -------------------------------------------------------------------------
    // R5-C: Graduation Status Transitions & Lifecycle Ledger
    // -------------------------------------------------------------------------
    console.log("\n--- 3. R5-C: Regular Admin Blocked & Head Admin Ledger Enforcement ---");
    const regGradBlock = await request("PATCH", "/api/users/student/r5_stu_diva/status", {
      toStatus: "graduated",
      reason: "Unauthorized regular admin graduation attempt"
    }, regAdminToken);
    const regReactivateBlock = await request("PATCH", "/api/users/student/r5_grad_stu/status", {
      toStatus: "active",
      reason: "Unauthorized regular admin reactivation attempt",
      confirmReactivation: true
    }, regAdminToken);
    const headPendingConflict = await request("PATCH", "/api/users/student/r5_stu_diva/status", {
      toStatus: "graduated",
      reason: "Attempt graduate with unresolved placement edit"
    }, headToken);

    // Enforce official back to aligned via Head Admin, then graduate via Head Admin + check ledger & revocation
    await request("POST", "/api/users/student/r5_stu_diva/official-placement/reconcile", {
      action: "enforce_official_to_editable",
      reason: "Reset self-edit to official placement"
    }, headToken);

    const headSusp = await request("PATCH", "/api/users/student/r5_stu_diva/status", {
      toStatus: "suspended",
      reason: "Short suspension ledger check"
    }, headToken);
    const oldTokCheckAfterSusp = await request("GET", "/api/users/student/r5_stu_diva", null, stuAToken);
    await request("PATCH", "/api/users/student/r5_stu_diva/status", {
      toStatus: "active",
      reason: "Restore active after suspension"
    }, headToken);
    stuAToken = (await request("POST", "/api/auth/login", { role: "student", username: "r5_stu_diva", password: pwd })).json?.token;

    const ledgerEventsAfterSusp = await StudentLifecycleLedger.find({ studentId: "r5-stu-diva" }).lean();
    check(
      regGradBlock.status === 403 && regGradBlock.json?.code === "HEAD_ADMIN_REQUIRED" &&
      regReactivateBlock.status === 403 && regReactivateBlock.json?.code === "HEAD_ADMIN_REQUIRED" &&
      headPendingConflict.status === 409 && headPendingConflict.json?.code === "PLACEMENT_RECONCILIATION_REQUIRED" &&
      headSusp.status === 200 && oldTokCheckAfterSusp.status === 401 &&
      ledgerEventsAfterSusp.some(e => e.eventType === "suspension") &&
      ledgerEventsAfterSusp.some(e => e.eventType === "reactivation"),
      "R5-C: Regular Admin blocked from graduated/reactivation (403); pending edit blocks graduation (409); Head Admin transitions revoke tokens & write ledger"
    );

    // -------------------------------------------------------------------------
    // R5-D: Academic-Year & Graduated-Student Isolation
    // -------------------------------------------------------------------------
    console.log("\n--- 4. R5-D: Academic-Year & Graduated-Student Isolation ---");
    const gradDataNoYear = await request("GET", "/api/academic/data", null, gradToken);
    const gradDataHistYear = await request("GET", "/api/academic/data?academicYear=2025%E2%80%9326", null, gradToken);
    const gradUnauthYear = await request("GET", "/api/academic/data?academicYear=2024%E2%80%9325", null, gradToken);
    const stuUnauthHistYear = await request("GET", "/api/timetable?academicYear=2024%E2%80%9325", null, stuAToken);
    const facData2026 = await request("GET", "/api/academic/data", null, facAToken);
    const stuDataActive = await request("GET", "/api/academic/data", null, stuAToken);

    const facNoticeIds = (facData2026.json?.data?.notices || []).map(n => n.id);
    const stuAttIds = (stuDataActive.json?.data?.dailyAttendance || []).map(a => a.id);
    const stuLegacyTtYears = (stuDataActive.json?.data?.timetable || []).map(t => `${t.academicYear}:${t.division}`);

    check(
      gradDataNoYear.status === 200 && (gradDataNoYear.json?.data?.notices || []).length === 0 &&
      gradDataHistYear.status === 200 && (gradDataHistYear.json?.data?.notices || []).length === 0 &&
      gradUnauthYear.status === 403 && stuUnauthHistYear.status === 403 &&
      facNoticeIds.length === 0 &&
      stuAttIds.includes("att_2026_present") && !stuAttIds.includes("att_2026_absent_from_records") && !stuAttIds.includes("att_2025_hist") &&
      stuLegacyTtYears.includes("2026–27:Div A") && !stuLegacyTtYears.includes("2026–27:Div B") && !stuLegacyTtYears.includes("2025–26:Div A"),
      "R5-D: Retired notices always return []; historical entitlement enforced (403); student attendance/timetable year-isolated"
    );

    // -------------------------------------------------------------------------
    // R5-E: Server Logout Token Revocation & R5-H: Ledger Identity + Legacy Faculty
    // -------------------------------------------------------------------------
    console.log("\n--- 5. R5-E & R5-H: Logout Revocation, Renamed Ledger Lookup & Legacy Faculty Fail-Closed ---");
    // R5-H1: Rename r5_stu_rename_src -> r5_stu_renamed and verify ledger remains intact via studentId
    const renameRes = await request("PUT", "/api/users/student/r5_stu_rename_src", { newUsername: "r5_stu_renamed" }, headToken);
    const renamedLedgerRes = await request("GET", "/api/users/student/r5_stu_renamed/ledger", null, headToken);
    const legFacData = await request("GET", "/api/academic/data", null, facLegToken);
    const legFacMarks = await request("PUT", "/api/academic/marks", {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      academicYear: "2026–27",
      entries: [{ studentUsername: "r5_stu_renamed", internal1: 17, internal2: null, assignment: 9 }]
    }, facLegToken);

    check(
      renameRes.status === 200 &&
      renamedLedgerRes.status === 200 &&
      (renamedLedgerRes.json?.items || []).some(e => e.eventType === "admission") &&
      legFacData.status === 200 && Object.keys(legFacData.json?.data?.students || {}).length === 0 &&
      legFacMarks.status === 403 && legFacMarks.json?.code === "FACULTY_YEAR_REQUIRED",
      "R5-H: Renamed student ledger stays intact via studentId; legacy faculty without academicYear/allocations fails closed (403 FACULTY_YEAR_REQUIRED)",
      `rename=${renameRes.status}:${renameRes.json?.message || ""} ledger=${renamedLedgerRes.status}:${renamedLedgerRes.json?.items?.length} facMarks=${legFacMarks.status}:${legFacMarks.json?.code}`
    );

    // R5-E: Login -> POST /api/auth/logout -> old JWT rejected (401)
    const freshStuToken = (await request("POST", "/api/auth/login", { role: "student", username: "r5_stu_renamed", password: pwd })).json?.token;
    const logoutRes = await request("POST", "/api/auth/logout", {}, freshStuToken);
    const afterLogoutFetch = await request("GET", "/api/academic/data", null, freshStuToken);
    check(
      logoutRes.status === 200 && afterLogoutFetch.status === 401,
      "R5-E: Server logout revokes JWT immediately via tokenVersion (subsequent request 401)"
    );

    // -------------------------------------------------------------------------
    // R5.1 Security & Fail-Closed Placement / Attendance / Notes / Syllabus Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 5B. R5.1: Fail-Closed Placement, Dedicated Attendance, Notes, Assignment Clear, Sync & Syllabus File Safety ---");
    const missingToken = (await request("POST", "/api/auth/login", { role: "student", username: "r51_stu_missing", password: pwd })).json?.token;
    const legacyToken = (await request("POST", "/api/auth/login", { role: "student", username: "r51_stu_legacy", password: pwd })).json?.token;

    // Seed unverified legacy record in AcademicStore.students so we can confirm faculty GET /api/academic/data redacts it
    await AcademicStore.updateOne(
      { storeKey: "default_academic_store" },
      {
        $set: {
          "students.r51_stu_legacy": {
            name: "R5.1 Legacy Unverified Student",
            division: "Div A",
            semester: "1st Semester",
            academicYear: "2026–27",
            marks: { cprog: { internal1: 11, internal2: null, assignment: 7, academicYear: "2026–27" } },
            attendance: {}
          }
        }
      }
    );

    // R5.1-1..5: Missing/legacy placement fail closed on timetable, academic/data, attendance, and faculty roster; pending student keeps official Div A
    await User.updateOne(
      { username: "r5_stu_diva" },
      { $set: { division: "Div B", semester: "3rd Semester", courseYear: "2nd Year", placementState: "student_modified_pending_review" } }
    );
    const missingTt = await request("GET", "/api/timetable", null, missingToken);
    const legacyTt = await request("GET", "/api/timetable", null, legacyToken);
    const pendingTt = await request("GET", "/api/timetable", null, stuAToken);
    const missingData = await request("GET", "/api/academic/data", null, missingToken);
    const legacyData = await request("GET", "/api/academic/data", null, legacyToken);
    const pendingData = await request("GET", "/api/academic/data", null, stuAToken);
    const facDataCheck = await request("GET", "/api/academic/data", null, facAToken);
    const missingAttGet = await request("GET", "/api/attendance", null, missingToken);
    const legacyAttGet = await request("GET", "/api/attendance", null, legacyToken);

    check(
      missingTt.status === 403 && missingTt.json?.code === "OFFICIAL_PLACEMENT_REQUIRED" &&
      legacyTt.status === 403 && legacyTt.json?.code === "OFFICIAL_PLACEMENT_REQUIRED" &&
      pendingTt.status === 200 && pendingTt.json?.division === "Div A" && pendingTt.json?.semester === "1st Semester" &&
      missingData.status === 200 && missingData.json?.placementVerificationRequired === true &&
      (missingData.json?.data?.notices || []).length === 0 &&
      (missingData.json?.data?.assignments || []).length === 0 &&
      (missingData.json?.data?.notes || []).length === 0 &&
      (missingData.json?.data?.timetable || []).length === 0 &&
      (missingData.json?.data?.dailyAttendance || []).length === 0 &&
      Object.keys(missingData.json?.data?.students || {}).length === 0 &&
      legacyData.status === 200 && legacyData.json?.placementVerificationRequired === true &&
      (legacyData.json?.data?.notices || []).length === 0 &&
      (pendingData.json?.data?.notices || []).length === 0 &&
      (pendingData.json?.data?.notes || []).some(n => n.id === "r5_note_diva_active") &&
      !Object.prototype.hasOwnProperty.call(facDataCheck.json?.data?.students || {}, "r51_stu_legacy") &&
      missingAttGet.status === 403 && legacyAttGet.status === 403,
      "R5.1-A: Missing & legacy_verification_required placements fail closed across timetable, academic/data (0 records), attendance, and faculty rosters while pending self-edit keeps official Div A (notices retired [])"
    );

    // R5.1-6: Push notifications (notifyAssignment, notifyNote, notifyAttendance) never deliver to unverified students; notifyNotice retired
    // Note: R5-C suspension purged r5_stu_diva's prior subscription on status change, so ensure active Div A student has a live subscription here.
    await PushSubscription.create([
      { userId: "r5-stu-diva", username: "r5_stu_diva", role: "student", endpoint: "https://push.local/r5-stua", keys: { p256dh: "pk", auth: "ak" } },
      { userId: "r51-stu-missing", username: "r51_stu_missing", role: "student", endpoint: "https://push.local/r51-miss", keys: { p256dh: "pm", auth: "am" } },
      { userId: "r51-stu-legacy", username: "r51_stu_legacy", role: "student", endpoint: "https://push.local/r51-leg", keys: { p256dh: "pl", auth: "al" } }
    ]);
    const webpush = require("web-push");
    const origVapidPub = process.env.VAPID_PUBLIC_KEY;
    const origVapidPriv = process.env.VAPID_PRIVATE_KEY;
    const origSendPush = webpush.sendNotification;
    const pushDispatchedEndpoints = [];
    const vapidKeys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = vapidKeys.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapidKeys.privateKey;
    pushNotificationService.initWebPush();
    webpush.sendNotification = async (cfg, payloadStr) => {
      pushDispatchedEndpoints.push({ endpoint: cfg.endpoint, tag: JSON.parse(payloadStr).tag });
      return { statusCode: 201 };
    };
    try {
      const tagSeed = Date.now();
      await pushNotificationService.notifyAssignment({
        id: `r51_push_asgn_${tagSeed}`,
        title: "Broadcast Assignment",
        subject: "cprog",
        semester: "1st Semester",
        targetDivision: "All Divisions",
        academicYear: "2026–27"
      });
      await pushNotificationService.notifyNote({
        id: `r51_push_note_${tagSeed}`,
        title: "Div A Note",
        subject: "cprog",
        semester: "1st Semester",
        division: "Div A",
        academicYear: "2026–27"
      });
      await pushNotificationService.notifyAttendance({
        subject: "cprog",
        division: "Div A",
        semester: "1st Semester",
        academicYear: "2026–27",
        date: "11-08-26",
        isoDate: "2026-08-11",
        attendanceId: `r51_push_att_${tagSeed}`,
        records: { r5_stu_diva: "P", r51_stu_missing: "P", r51_stu_legacy: "P" }
      });

      const unverifiedPushHits = pushDispatchedEndpoints.filter(
        x => x.endpoint.endsWith("/r51-miss") || x.endpoint.endsWith("/r51-leg")
      );
      const verifiedDivAHits = pushDispatchedEndpoints.filter(x => x.endpoint.endsWith("/r5-stua"));
      check(
        typeof pushNotificationService.notifyNotice === "undefined" &&
        unverifiedPushHits.length === 0 && verifiedDivAHits.length === 3,
        "R5.1-A: notifyAssignment, notifyNote, and notifyAttendance deliver strictly to verified official Div A student and exclude missing/legacy students (notifyNotice retired)",
        `unverified=${unverifiedPushHits.length} verified=${verifiedDivAHits.length}`
      );
    } finally {
      webpush.sendNotification = origSendPush;
      if (origVapidPub === undefined) delete process.env.VAPID_PUBLIC_KEY; else process.env.VAPID_PUBLIC_KEY = origVapidPub;
      if (origVapidPriv === undefined) delete process.env.VAPID_PRIVATE_KEY; else process.env.VAPID_PRIVATE_KEY = origVapidPriv;
      pushNotificationService.initWebPush();
    }

    // R5.1-7 & R5.1-8: DELETE /api/academic/assignments/subject/:subject + POST /api/academic/sync use officialPlacement
    await User.updateOne(
      { username: "r5_stu_diva" },
      { $set: { division: "Div A", semester: "1st Semester", courseYear: "1st Year", placementState: "aligned" } }
    );
    const asgnCreateRes = await request("POST", "/api/academic/assignments", {
      id: `r51_clear_target_${Date.now()}`,
      title: "Official Div A Assignment",
      subject: "cprog",
      targetDivision: "Div A",
      semester: "1st Semester",
      due: "2026-10-20",
      students: ["r5_stu_diva"],
      academicYear: "2026–27"
    }, facAToken);
    // Re-apply pending Div B edit on r5_stu_diva BEFORE delete & sync checks
    await User.updateOne(
      { username: "r5_stu_diva" },
      { $set: { division: "Div B", semester: "3rd Semester", courseYear: "2nd Year", placementState: "student_modified_pending_review" } }
    );
    const delAsgnDivB = await request("DELETE", "/api/academic/assignments/subject/cprog?division=Div%20B", null, facBToken);
    const delAsgnFacACross = await request("DELETE", "/api/academic/assignments/subject/cprog?division=Div%20B", null, facAToken);
    const stillExistsAfterDivB = await Assignment.findOne({ student: "r5_stu_diva", title: "Official Div A Assignment", academicYear: "2026–27" }).lean();
    const delAsgnDivA = await request("DELETE", "/api/academic/assignments/subject/cprog?division=Div%20A", null, facAToken);
    const removedAfterDivA = await Assignment.findOne({ student: "r5_stu_diva", title: "Official Div A Assignment", academicYear: "2026–27" }).lean();

    const syncFacBPendingMarks = await request("POST", "/api/academic/sync", {
      data: {
        academicYear: "2026–27",
        students: { r5_stu_diva: { division: "Div B", marks: { cprog: { internal1: 12, academicYear: "2026–27" } } } }
      }
    }, facBToken);
    const syncFacALegacyMarks = await request("POST", "/api/academic/sync", {
      data: {
        academicYear: "2026–27",
        students: { r51_stu_legacy: { marks: { cprog: { internal1: 12, academicYear: "2026–27" } } } }
      }
    }, facAToken);
    const syncFacBPendingAsgn = await request("POST", "/api/academic/sync", {
      data: {
        academicYear: "2026–27",
        assignments: [{
          id: `r51_sync_asgn_${Date.now()}`,
          title: "Sync Pending Bypass Attempt",
          subject: "cprog",
          targetDivision: "Div B",
          semester: "1st Semester",
          due: "2026-10-20",
          student: "r5_stu_diva",
          academicYear: "2026–27"
        }]
      }
    }, facBToken);

    check(
      asgnCreateRes.status === 200 &&
      delAsgnDivB.status === 200 && delAsgnDivB.json?.deletedCount === 0 && Boolean(stillExistsAfterDivB) &&
      delAsgnFacACross.status === 403 &&
      delAsgnDivA.status === 200 && removedAfterDivA === null &&
      syncFacBPendingMarks.status === 403 &&
      syncFacALegacyMarks.status === 403 && syncFacALegacyMarks.json?.code === "OFFICIAL_PLACEMENT_REQUIRED" &&
      syncFacBPendingAsgn.status === 403,
      "R5.1-B: Assignment subject bulk delete and legacy POST /api/academic/sync obey officialPlacement and fail closed on unverified legacy students",
      `create=${asgnCreateRes.status} delB=${delAsgnDivB.status}:${delAsgnDivB.json?.deletedCount} delACross=${delAsgnFacACross.status} delA=${delAsgnDivA.status} syncBM=${syncFacBPendingMarks.status} syncLeg=${syncFacALegacyMarks.status}:${syncFacALegacyMarks.json?.code} syncBAs=${syncFacBPendingAsgn.status}`
    );

    // R5.1-9, R5.1-10, R5.1-12: Dedicated Attendance GET/POST/PUT placement + graduated historical checks
    const attPostWrongDiv = await request("POST", "/api/attendance", {
      subject: "cprog",
      division: "Div B",
      semester: "1st Semester",
      courseYear: "1st Year",
      date: "12-08-26",
      isoDate: "2026-08-12",
      records: { r5_stu_diva: "P" },
      academicYear: "2026–27"
    }, facBToken);
    const attPostLegacy = await request("POST", "/api/attendance", {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      courseYear: "1st Year",
      date: "12-08-26",
      isoDate: "2026-08-12",
      records: { r51_stu_legacy: "P" },
      academicYear: "2026–27"
    }, facAToken);
    const attPostGrad = await request("POST", "/api/attendance", {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      courseYear: "1st Year",
      date: "12-08-26",
      isoDate: "2026-08-12",
      records: { r5_grad_stu: "P" },
      academicYear: "2026–27"
    }, facAToken);
    const attPostValidA = await request("POST", "/api/attendance", {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      courseYear: "1st Year",
      date: "12-08-26",
      isoDate: "2026-08-12",
      records: { r5_stu_diva: "P" },
      academicYear: "2026–27"
    }, facAToken);
    const attPutWrongStudent = await request("PUT", `/api/attendance/${attPostValidA.json?.attendance?.attendanceId || "att_missing"}`, {
      subject: "cprog",
      division: "Div A",
      semester: "1st Semester",
      courseYear: "1st Year",
      date: "12-08-26",
      isoDate: "2026-08-12",
      records: { r5_stu_diva: "P", r51_stu_missing: "A" },
      academicYear: "2026–27"
    }, facAToken);

    const gradAttOmit = await request("GET", "/api/attendance", null, gradToken);
    const gradAttAuthHist = await request("GET", "/api/attendance?academicYear=2025%E2%80%9326", null, gradToken);
    const gradAttUnauthHist = await request("GET", "/api/attendance?academicYear=2024%E2%80%9325", null, gradToken);
    const gradAttUnauthActive = await request("GET", "/api/attendance?academicYear=2026%E2%80%9327", null, gradToken);
    const gradTtOmit = await request("GET", "/api/timetable", null, gradToken);
    const gradTtAuthHist = await request("GET", "/api/timetable?academicYear=2025%E2%80%9326", null, gradToken);
    const gradTtUnauthHist = await request("GET", "/api/timetable?academicYear=2024%E2%80%9325", null, gradToken);

    check(
      attPostWrongDiv.status === 403 &&
      attPostLegacy.status === 403 && attPostLegacy.json?.code === "OFFICIAL_PLACEMENT_REQUIRED" &&
      attPostGrad.status === 403 && attPostGrad.json?.code === "INACTIVE_STUDENT" &&
      attPostValidA.status === 200 &&
      attPutWrongStudent.status === 403 && attPutWrongStudent.json?.code === "OFFICIAL_PLACEMENT_REQUIRED" &&
      gradAttOmit.status === 200 && (gradAttOmit.json?.attendance || []).some(a => a.attendanceId === "att_2025_grad_hist") &&
      gradAttAuthHist.status === 200 && (gradAttAuthHist.json?.attendance || []).some(a => a.attendanceId === "att_2025_grad_hist") &&
      gradAttUnauthHist.status === 403 && gradAttUnauthActive.status === 403 &&
      gradTtOmit.status === 200 && gradTtOmit.json?.academicYear === "2025–26" &&
      gradTtAuthHist.status === 200 && gradTtAuthHist.json?.academicYear === "2025–26" &&
      gradTtUnauthHist.status === 403,
      "R5.1-C: Dedicated Attendance GET/POST/PUT validate every student key's officialPlacement & enforce graduated historical-year entitlement (attendance & timetable)"
    );

    // R5.1-11: Student Notes read/write and note attachment download respect officialPlacement
    const noteResA = await request("POST", "/api/academic/notes", {
      id: `r51_note_diva_${Date.now()}`,
      subject: "cprog",
      title: "Official Div A Note",
      division: "Div A",
      semester: "1st Semester",
      fileName: "diva_notes.pdf",
      fileData: `data:application/pdf;base64,${pdfAttachmentBytes}`,
      academicYear: "2026–27"
    }, facAToken);
    const noteResB = await request("POST", "/api/academic/notes", {
      id: `r51_note_divb_${Date.now()}`,
      subject: "cprog",
      title: "Restricted Div B Note",
      division: "Div B",
      semester: "1st Semester",
      fileName: "divb_notes.pdf",
      fileData: `data:application/pdf;base64,${pdfAttachmentBytes}`,
      academicYear: "2026–27"
    }, facBToken);
    if (noteResA.json?.note?.attachmentPath) createdUploadFiles.push(path.join(attachDir, noteResA.json.note.attachmentPath));
    if (noteResB.json?.note?.attachmentPath) createdUploadFiles.push(path.join(attachDir, noteResB.json.note.attachmentPath));

    const stuPendingNotesData = await request("GET", "/api/academic/data", null, stuAToken);
    const stuPendingNoteTitles = (stuPendingNotesData.json?.data?.notes || []).map(n => n.title);
    const noteAttachAFetchPending = await request("GET", noteResA.json?.note?.fileData, null, stuAToken);
    const noteAttachBFetchPending = await request("GET", noteResB.json?.note?.fileData, null, stuAToken);
    const noteAttachAFetchLegacy = await request("GET", noteResA.json?.note?.fileData, null, legacyToken);

    check(
      noteResA.status === 200 && noteResB.status === 200 &&
      stuPendingNoteTitles.includes("Official Div A Note") &&
      !stuPendingNoteTitles.includes("Restricted Div B Note") &&
      noteAttachAFetchPending.status === 200 &&
      noteAttachBFetchPending.status === 403 &&
      noteAttachAFetchLegacy.status === 403,
      "R5.1-A: Study notes read/write & note attachment downloads use officialPlacement (pending Div-B self-edit sees only Div A; legacy student blocked 403)"
    );

    // R5.1-13, R5.1-14, R5.1-15: PUT /api/syllabus/:yearLevel isolation, shared storagePath protection & failure preservation
    const upSharedSrc = createMultipartPdf({ yearLevel: "1", academicYear: "2025–26" }, { filename: "syl_2025_shared.pdf", buffer: Buffer.from("%PDF-1.4\n% 2025 Put Initial\n%%EOF\n") });
    await request("POST", "/api/syllabus", upSharedSrc.body, headToken, upSharedSrc.headers);
    const syl25Init = await Syllabus.findOne({ yearLevel: 1, academicYear: "2025–26" }).lean();
    if (syl25Init?.storagePath) createdUploadFiles.push(syl25Init.storagePath);

    // PUT on 2025–26 replaces ONLY 2025–26 and leaves 2026–27 untouched
    const put25Payload = createMultipartPdf({ academicYear: "2025–26" }, { filename: "syl_2025_v2.pdf", buffer: Buffer.from("%PDF-1.4\n% 2025 Put V2\n%%EOF\n") });
    const put25Res = await request("PUT", "/api/syllabus/1", put25Payload.body, headToken, put25Payload.headers);
    const syl25AfterPut = await Syllabus.findOne({ yearLevel: 1, academicYear: "2025–26" }).lean();
    if (syl25AfterPut?.storagePath) createdUploadFiles.push(syl25AfterPut.storagePath);
    const syl26Intact = await Syllabus.findOne({ yearLevel: 1, academicYear: "2026–27" }).lean();

    // Seed an additional Syllabus doc (Year 2, 2025–26) referencing the exact same storagePath as Year 1, 2025–26
    // Deleting Year 1, 2025–26 MUST NOT unlink that shared file!
    await Syllabus.create({
      yearLevel: 2,
      semester: 2,
      yearTitle: "Second Year BCA",
      semesterLabel: "Semester III & IV",
      academicYear: "2025–26",
      originalFilename: "shared_ref.pdf",
      storedFilename: syl25AfterPut.storedFilename,
      storagePath: syl25AfterPut.storagePath,
      fileSize: syl25AfterPut.fileSize,
      mimeType: "application/pdf",
      uploadedBy: "r5_head_admin"
    });
    const delSharedYear1 = await request("DELETE", "/api/syllabus/1?academicYear=2025%E2%80%9326", null, headToken);
    const sharedFileStillOnDisk = fs.existsSync(syl25AfterPut.storagePath);

    // Failed PUT/POST on 2026–27 (invalid PDF magic bytes -> 415) preserves valid 2026–27 DB record & valid PDF file on disk
    const prev26Content = fs.readFileSync(syl26Intact.storagePath, "utf8");
    const badPut26 = createMultipartPdf({ academicYear: "2026–27" }, { filename: "corrupt_2026.pdf", buffer: Buffer.from("NOT_A_PDF_PAYLOAD") });
    const badPut26Res = await request("PUT", "/api/syllabus/1", badPut26.body, headToken, badPut26.headers);
    const syl26AfterFailedPut = await Syllabus.findOne({ yearLevel: 1, academicYear: "2026–27" }).lean();

    check(
      put25Res.status === 200 &&
      syl25AfterPut.originalFilename === "syl_2025_v2.pdf" &&
      syl26Intact.originalFilename === "syl_2026.pdf" &&
      delSharedYear1.status === 200 &&
      sharedFileStillOnDisk === true &&
      badPut26Res.status === 415 &&
      syl26AfterFailedPut.storedFilename === syl26Intact.storedFilename &&
      fs.existsSync(syl26AfterFailedPut.storagePath) &&
      fs.readFileSync(syl26AfterFailedPut.storagePath, "utf8") === prev26Content,
      "R5.1-D: PUT /api/syllabus/:yearLevel isolated per academicYear, shared storagePath preserved on delete, and failed update preserves previous valid record & file"
    );

    // -------------------------------------------------------------------------
    // R5-F, R5-G, R5-I, R5-J: Frontend Helper & State Regression Checks
    // -------------------------------------------------------------------------
    console.log("\n--- 6. R5-F, R5-G, R5-I, R5-J: Frontend Static & Logic Verification ---");
    const scriptSrc = fs.readFileSync(path.resolve(__dirname, "../public/script.js"), "utf8");
    const authSrc = fs.readFileSync(path.resolve(__dirname, "../public/js/auth.js"), "utf8");

    // Extract and test pure/semi-pure helper functions in isolated vm context
    const fnNames = [
      "getSubjectMarksConfig",
      "computeCieMarkSummary",
      "getEffectiveStudentDisplayPlacement",
      "getAuthoritativeStudentPlacement",
      "getFacultyUiSubjectStorageKey",
      "getStoredFacultyUiSubject",
      "setStoredFacultyUiSubject",
      "clearStoredFacultyUiSubject",
      "getSubjectClassesSummary"
    ];
    const mockStorage = new Map();
    const sandbox = {
      ACADEMIC: {
        subjectMarksConfig: { cprog: { maxInternal1: 20, maxInternal2: 20 } },
        dailyAttendance: [
          { subject: "cprog", semester: "1st Semester", academicYear: "2026–27", records: { stu_1: "P" } },
          { subject: "cprog", semester: "1st Semester", academicYear: "2025–26", records: { stu_1: "A" } },
          { subject: "cprog", semester: "3rd Semester", academicYear: "2026–27", records: { stu_1: "A" } }
        ],
        students: {
          stu_legacy: { attendance: { dbms: 82 }, marks: {} }
        }
      },
      USERS: {
        student: [
          {
            username: "stu_1",
            placementState: "aligned",
            officialPlacement: { courseYear: "1st Year", semester: "1st Semester", division: "Div A", academicYear: "2026–27", source: "registration_verified" }
          },
          {
            username: "stu_legacy",
            courseYear: "1st Year",
            semester: "1st Semester",
            division: "Div A",
            academicYear: "2026–27",
            placementState: "legacy_verification_required"
          }
        ]
      },
      VERIFIED_OFFICIAL_PLACEMENT_SOURCES: new Set(["admin_verified", "admin_approved_student_change", "legacy_backfill_verified", "registration_verified"]),
      currentUser: null,
      getActiveOperationalAcademicYear: () => "2026–27",
      isSameClientSubject: (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase(),
      getStudentRecord: (u) => sandbox.ACADEMIC.students[u] || { attendance: {}, marks: {} },
      sessionStorage: {
        getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
        setItem: (k, v) => mockStorage.set(k, String(v)),
        removeItem: (k) => mockStorage.delete(k)
      }
    };
    vm.createContext(sandbox);

    const extractFunctionSource = (src, name) => {
      const start = src.indexOf(`function ${name}(`);
      if (start < 0) throw new Error(`Missing function ${name}`);
      let depth = 0;
      let inBrace = false;
      for (let i = start; i < src.length; i++) {
        if (src[i] === "{") { depth++; inBrace = true; }
        else if (src[i] === "}") {
          depth--;
          if (inBrace && depth === 0) return src.slice(start, i + 1);
        }
      }
      throw new Error(`Unclosed function ${name}`);
    };
    for (const fn of fnNames) {
      vm.runInContext(extractFunctionSource(scriptSrc, fn), sandbox);
    }

    const cieNull = sandbox.computeCieMarkSummary({ internal1: null, internal2: null, assignment: null }, "cprog");
    const ciePartial = sandbox.computeCieMarkSummary({ internal1: 18, internal2: null, assignment: 8 }, "cprog");
    const cieComplete = sandbox.computeCieMarkSummary({ internal1: 18, internal2: 19, assignment: 9 }, "cprog");
    check(
      cieNull.hasMarks === false && cieNull.display === "Awaiting Marks" &&
      ciePartial.hasMarks === true && ciePartial.display === "26/50" &&
      cieComplete.hasMarks === true && cieComplete.display === "46/50",
      "R5-F: computeCieMarkSummary renders Awaiting Marks for all-null and computes partial/complete object CIE totals"
    );

    const attScoped = sandbox.getSubjectClassesSummary("stu_1", "cprog");
    const attLegacy = sandbox.getSubjectClassesSummary("stu_legacy", "dbms");
    check(
      attScoped.classesTaken === 1 && attScoped.classesAttended === 1 && attScoped.overallPct === 100 &&
      attLegacy.hasData === true && attLegacy.hasSessionCount === false && attLegacy.classesTaken === null && attLegacy.overallPct === 82,
      "R5-I: getSubjectClassesSummary filters by year+semester and removes synthetic classesTaken=20 fallback"
    );

    sandbox.setStoredFacultyUiSubject("fac_multi", "dbms");
    const storedSub = sandbox.getStoredFacultyUiSubject("fac_multi");
    sandbox.clearStoredFacultyUiSubject("fac_multi");
    const clearedSub = sandbox.getStoredFacultyUiSubject("fac_multi");
    check(
      storedSub === "dbms" && clearedSub === "" &&
      scriptSrc.includes("Alumni Archive (Read-Only)") &&
      scriptSrc.includes("window.logoutUser({ skipNavigate: true })") &&
      authSrc.includes("/api/auth/logout") &&
      scriptSrc.includes("loadStudentAdvancementData({ silent: true })") &&
      scriptSrc.includes("signupFacultySubjectDivisions = {};") &&
      !scriptSrc.includes('saveAcademicData();\n          saveUsers();\n\n          try {\n            await hydrateUsersFromServer();'),
      "R5-E/G/I/J: UI logout revocation, faculty UI subject persistence, advancement background refresh, graduated controls, and signup cleanup verified"
    );
  } finally {
    for (const fp of createdUploadFiles) {
      try { if (fp && fs.existsSync(fp)) fs.unlinkSync(fp); } catch (_) {}
    }
    if (serverInstance) {
      await new Promise(resolve => serverInstance.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (replSet) {
      await replSet.stop();
    }
  }

  console.log("\n======================================================================");
  console.log(`ROUND R5 REMEDIATION RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log("======================================================================");
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("Fatal Round R5 suite error:", err);
  process.exit(1);
});
