// scripts/test-courses-syllabus.js
// Automated verification suite for Courses & Syllabus Management (Admin + Student + Faculty + Security + Responsiveness)

process.env.NODE_ENV = "test";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/CoursesSyllabus_bootstrap_test";
const os = require("os");
const http = require("http");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const crypto = require("crypto");
const { setupTestDb, stopTestDb } = require("./lib/test-db");

const TEST_PORT = 3099;
const BASE_URL = `http://localhost:${TEST_PORT}`;

let serverProcess = null;
let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failedCount++;
  }
}

async function request(method, reqPath, body = null, token = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, BASE_URL);
    const headers = { ...extraHeaders };
    if (body !== null && typeof body === "object" && !Buffer.isBuffer(body) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    let payload = null;
    if (body !== null) {
      if (Buffer.isBuffer(body)) {
        payload = body;
        headers["Content-Length"] = body.length;
      } else if (typeof body === "string") {
        payload = body;
        headers["Content-Length"] = Buffer.byteLength(body);
      } else {
        payload = JSON.stringify(body);
        headers["Content-Length"] = Buffer.byteLength(payload);
      }
    }

    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on("data", chunk => { chunks.push(chunk); });
      res.on("end", () => {
        const fullBuffer = Buffer.concat(chunks);
        const text = fullBuffer.toString("utf8");
        let json = null;
        try {
          json = JSON.parse(text);
        } catch (_) {
          json = text;
        }
        resolve({ status: res.statusCode, headers: res.headers, body: json, buffer: fullBuffer });
      });
    });

    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function createMultipartPayload(fields, fileField) {
  const boundary = `----WebKitFormBoundary${crypto.randomBytes(16).toString("hex")}`;
  const crlf = "\r\n";
  const parts = [];

  for (const [name, val] of Object.entries(fields)) {
    parts.push(Buffer.from(
      `--${boundary}${crlf}` +
      `Content-Disposition: form-data; name="${name}"${crlf}${crlf}` +
      `${val}${crlf}`
    ));
  }

  if (fileField) {
    const filename = fileField.filename || "test.pdf";
    const contentType = fileField.contentType || "application/pdf";
    const header = `--${boundary}${crlf}` +
      `Content-Disposition: form-data; name="${fileField.name || "file"}"; filename="${filename}"${crlf}` +
      `Content-Type: ${contentType}${crlf}${crlf}`;
    parts.push(Buffer.from(header));
    parts.push(fileField.buffer);
    parts.push(Buffer.from(crlf));
  }

  parts.push(Buffer.from(`--${boundary}--${crlf}`));
  const body = Buffer.concat(parts);
  const headers = {
    "Content-Type": `multipart/form-data; boundary=${boundary}`,
    "Content-Length": body.length
  };
  return { body, headers };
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

async function main() {
  console.log("==================================================================");
  console.log("CAMPUSSPHERE COURSES & SYLLABUS AUTOMATED VERIFICATION SUITE");
  console.log("==================================================================\n");

  const tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "campussphere-syllabus-test-"));
  process.env.UPLOAD_DIR = tmpUploadDir;
  process.env.SESSION_SECRET = "courses_syllabus_isolated_test_secret_32chars";
  const mongoUri = await setupTestDb("CoursesSyllabus_test");
  console.log("✓ Connected to isolated in-memory MongoDB:", mongoUri);

  const User = require("../models/User");
  const Syllabus = require("../models/Syllabus");
  const AcademicYear = require("../models/AcademicYear");

  // Start isolated test server (zero .env DB / zero repo uploads mutation)
  process.env.PORT = String(TEST_PORT);
  process.env.NODE_ENV = "test";
  process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
  const app = require("../server.js");
  serverProcess = http.createServer(app);
  await new Promise(res => serverProcess.listen(TEST_PORT, "127.0.0.1", res));
  console.log(`✓ Test server running at ${BASE_URL}\n`);

  await Syllabus.init();
  await AcademicYear.init();

  // Create test accounts: Admin, Student, Faculty
  const timestamp = Date.now();
  const adminUsername = `test_syl_admin_${timestamp}`;
  const studentUsername = `test_syl_student_${timestamp}`;
  const facultyUsername = `test_syl_faculty_${timestamp}`;
  const testPassword = "Password@123";
  const hashedPwd = await hashPassword(testPassword);

  await User.create([
    {
      id: `id-${adminUsername}`,
      role: "admin",
      username: adminUsername,
      name: "Syllabus Admin",
      email: `${adminUsername}@test.edu`,
      passwordHash: hashedPwd
    },
    {
      id: `id-${studentUsername}`,
      role: "student",
      username: studentUsername,
      name: "Syllabus Student",
      email: `${studentUsername}@test.edu`,
      passwordHash: hashedPwd,
      courseYear: "1st Year",
      semester: "1st Semester",
      division: "Div A"
    },
    {
      id: `id-${facultyUsername}`,
      role: "faculty",
      username: facultyUsername,
      name: "Syllabus Faculty",
      email: `${facultyUsername}@test.edu`,
      passwordHash: hashedPwd,
      subject: "Data Structures",
      division: "Both Divisions"
    }
  ]);

  // Login to acquire auth tokens
  const adminLogin = await request("POST", "/api/auth/login", { role: "admin", username: adminUsername, password: testPassword });
  const adminToken = adminLogin.body?.token;
  assert(adminLogin.status === 200 && adminToken, "Admin logged in successfully and acquired token");

  const studentLogin = await request("POST", "/api/auth/login", { role: "student", username: studentUsername, password: testPassword });
  const studentToken = studentLogin.body?.token;
  assert(studentLogin.status === 200 && studentToken, "Student logged in successfully and acquired token");

  const facultyLogin = await request("POST", "/api/auth/login", { role: "faculty", username: facultyUsername, password: testPassword });
  const facultyToken = facultyLogin.body?.token;
  assert(facultyLogin.status === 200 && facultyToken, "Faculty logged in successfully and acquired token");

  // Sample valid PDF buffer (%PDF-1.4 header)
  const validPdfBuffer = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n" +
    "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n" +
    "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n187\n%%EOF\n"
  );

  // -------------------------------------------------------------
  // TEST SECTION 1: Public Listing & Protected Endpoint Security
  // -------------------------------------------------------------
  console.log("\n--- SECTION 1: Public Listing & Protected Endpoint Security ---");
  // GET /api/syllabus is intentionally public so visitors on courses.html can view availability
  // and dynamic academic-year labels without authentication; no fabricated years when unconfigured.
  const unauthGetList = await request("GET", "/api/syllabus");
  assert(
    unauthGetList.status === 200 && unauthGetList.body?.success && Array.isArray(unauthGetList.body?.syllabi),
    "Unauthenticated GET /api/syllabus returns 200 with public syllabus metadata"
  );
  assert(
    unauthGetList.body?.syllabi?.length === 3 &&
    !unauthGetList.body?.activeAcademicYear &&
    unauthGetList.body?.selectedAcademicYear === "" &&
    unauthGetList.body?.syllabi?.every(item => item.academicYear === "" && item.isUploaded === false),
    "Unconfigured AcademicYear returns honest empty year state without hardcoded defaults"
  );

  // Protected operations must remain strictly authenticated (401)
  const unauthGetSingle = await request("GET", "/api/syllabus/1");
  assert(unauthGetSingle.status === 401, "Unauthenticated GET /api/syllabus/1 returns 401");

  const unauthDownload = await request("GET", "/api/syllabus/1/download");
  assert(unauthDownload.status === 401, "Unauthenticated GET /api/syllabus/1/download returns 401");

  const unauthUpload = await request("POST", "/api/syllabus");
  assert(unauthUpload.status === 401, "Unauthenticated POST /api/syllabus returns 401");

  const unauthReplace = await request("PUT", "/api/syllabus/1");
  assert(unauthReplace.status === 401, "Unauthenticated PUT /api/syllabus/1 returns 401");

  const unauthDelete = await request("DELETE", "/api/syllabus/1");
  assert(unauthDelete.status === 401, "Unauthenticated DELETE /api/syllabus/1 returns 401");

  // Upload fails closed with 400 ACADEMIC_YEAR_REQUIRED when no AcademicYear is configured
  const noYearPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "no_year.pdf", buffer: validPdfBuffer });
  const noYearUpload = await request("POST", "/api/syllabus", noYearPayload.body, adminToken, noYearPayload.headers);
  assert(
    noYearUpload.status === 400 && noYearUpload.body?.code === "ACADEMIC_YEAR_REQUIRED",
    "Admin upload without configured AcademicYear fails closed with 400 ACADEMIC_YEAR_REQUIRED"
  );
  assert((await Syllabus.countDocuments({})) === 0, "Failed upload without AcademicYear leaves zero Syllabus records");

  // Seed dynamic synthetic AcademicYear records (no hardcoded institutional year defaults)
  const activeYearCode = "2090-91";
  const altYearCode = "2091-92";
  const archivedYearCode = "2089-90";
  await AcademicYear.create([
    {
      yearCode: archivedYearCode,
      title: "Synthetic Archived Year",
      startDate: new Date("2089-06-01T00:00:00.000Z"),
      endDate: new Date("2090-05-31T00:00:00.000Z"),
      status: "archived"
    },
    {
      yearCode: activeYearCode,
      title: "Synthetic Active Year",
      startDate: new Date("2090-06-01T00:00:00.000Z"),
      endDate: new Date("2091-05-31T00:00:00.000Z"),
      status: "active"
    },
    {
      yearCode: altYearCode,
      title: "Synthetic Alternate Year",
      startDate: new Date("2091-06-01T00:00:00.000Z"),
      endDate: new Date("2092-05-31T00:00:00.000Z"),
      status: "upcoming"
    }
  ]);

  // -------------------------------------------------------------
  // TEST SECTION 2: Role-Based Access Control (RBAC)
  // -------------------------------------------------------------
  console.log("\n--- SECTION 2: Role-Based Access Control (RBAC) ---");
  // Student read metadata: Allowed
  const studentGet = await request("GET", "/api/syllabus", null, studentToken);
  assert(studentGet.status === 200 && Array.isArray(studentGet.body?.syllabi), "Student can read GET /api/syllabus");
  assert(studentGet.body.syllabi.length === 3, "GET /api/syllabus returns exactly 3 year items (1 PDF per year card)");

  // Student upload: Forbidden (403)
  const studentUploadPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "test.pdf", buffer: validPdfBuffer });
  const studentUpload = await request("POST", "/api/syllabus", studentUploadPayload.body, studentToken, studentUploadPayload.headers);
  assert(studentUpload.status === 403, "Student upload POST /api/syllabus is rejected with 403 Forbidden");

  // Student replace: Forbidden (403)
  const studentReplace = await request("PUT", "/api/syllabus/1", studentUploadPayload.body, studentToken, studentUploadPayload.headers);
  assert(studentReplace.status === 403, "Student replace PUT /api/syllabus/1 is rejected with 403 Forbidden");

  // Student delete: Forbidden (403)
  const studentDelete = await request("DELETE", "/api/syllabus/1", null, studentToken);
  assert(studentDelete.status === 403, "Student delete DELETE /api/syllabus/1 is rejected with 403 Forbidden");

  // Faculty upload: Forbidden (403)
  const facultyUpload = await request("POST", "/api/syllabus", studentUploadPayload.body, facultyToken, studentUploadPayload.headers);
  assert(facultyUpload.status === 403, "Faculty upload POST /api/syllabus is rejected with 403 Forbidden");

  // Faculty replace: Forbidden (403)
  const facultyReplace = await request("PUT", "/api/syllabus/1", studentUploadPayload.body, facultyToken, studentUploadPayload.headers);
  assert(facultyReplace.status === 403, "Faculty replace PUT /api/syllabus/1 is rejected with 403 Forbidden");

  // Faculty delete: Forbidden (403)
  const facultyDelete = await request("DELETE", "/api/syllabus/1", null, facultyToken);
  assert(facultyDelete.status === 403, "Faculty delete DELETE /api/syllabus/1 is rejected with 403 Forbidden");

  // Faculty read metadata: Allowed
  const facultyGet = await request("GET", "/api/syllabus", null, facultyToken);
  assert(facultyGet.status === 200, "Faculty can read GET /api/syllabus");

  // -------------------------------------------------------------
  // TEST SECTION 3: Dynamic Academic Structure & Filtering
  // -------------------------------------------------------------
  console.log("\n--- SECTION 3: Dynamic Academic Structure & Filtering ---");
  const yearsData = studentGet.body.syllabi;
  const yr1 = yearsData.find(y => y.yearLevel === 1);
  const yr2 = yearsData.find(y => y.yearLevel === 2);
  const yr3 = yearsData.find(y => y.yearLevel === 3);

  assert(
    studentGet.body.activeAcademicYear === activeYearCode && studentGet.body.selectedAcademicYear === activeYearCode,
    `GET /api/syllabus resolves dynamically to active AcademicYear (${activeYearCode})`
  );
  assert(yr1 && yr1.yearTitle === "First Year BCA" && yr1.academicYear === activeYearCode, "Year 1 maps to First Year BCA using active dynamic academic year");
  assert(yr2 && yr2.yearTitle === "Second Year BCA" && yr2.academicYear === activeYearCode, "Year 2 maps to Second Year BCA using active dynamic academic year");
  assert(yr3 && yr3.yearTitle === "Third Year BCA" && yr3.academicYear === activeYearCode, "Year 3 maps to Third Year BCA using active dynamic academic year");

  const altGet = await request("GET", `/api/syllabus?academicYear=${encodeURIComponent(altYearCode)}`);
  assert(altGet.status === 200 && altGet.body?.selectedAcademicYear === altYearCode, "GET /api/syllabus?academicYear=... selects requested dynamic year");

  const emptyYearGet = await request("GET", "/api/syllabus?academicYear=");
  assert(emptyYearGet.status === 400 && emptyYearGet.body?.code === "ACADEMIC_YEAR_REQUIRED", "Empty academicYear query parameter rejected with 400");

  const unknownYearGet = await request("GET", "/api/syllabus?academicYear=unconfigured-9999");
  assert(unknownYearGet.status === 400 && unknownYearGet.body?.code === "INVALID_ACADEMIC_YEAR", "Unconfigured academicYear query parameter rejected with 400");

  // Rejection of invalid year level (e.g. year 7 or 0)
  const invalidSemPayload = createMultipartPayload({ yearLevel: "7" }, { filename: "test.pdf", buffer: validPdfBuffer });
  const invalidSemUpload = await request("POST", "/api/syllabus", invalidSemPayload.body, adminToken, invalidSemPayload.headers);
  assert(invalidSemUpload.status === 400, "Invalid year upload rejected with 400 Bad Request");

  // Missing file upload rejected with 400
  const missingFilePayload = createMultipartPayload({ yearLevel: "1" }, null);
  const missingFileUpload = await request("POST", "/api/syllabus", missingFilePayload.body, adminToken, missingFilePayload.headers);
  assert(missingFileUpload.status === 400, "Upload missing PDF file rejected with 400 Bad Request");

  // -------------------------------------------------------------
  // TEST SECTION 4: File Type and Magic Bytes Security
  // -------------------------------------------------------------
  console.log("\n--- SECTION 4: File Type & Magic Bytes Security ---");
  // Non-PDF extension (.txt)
  const txtPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "notes.txt", contentType: "text/plain", buffer: Buffer.from("Hello world") });
  const txtUpload = await request("POST", "/api/syllabus", txtPayload.body, adminToken, txtPayload.headers);
  assert(txtUpload.status === 415, "Non-PDF file extension (.txt) rejected with 415 Unsupported Media Type");

  // Fake PDF (named fake.pdf but containing plain text without %PDF- magic bytes)
  const fakePdfBuffer = Buffer.from("Not a real PDF file! Just random plain text pretending to be PDF.");
  const fakePdfPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "fake.pdf", contentType: "application/pdf", buffer: fakePdfBuffer });
  const fakePdfUpload = await request("POST", "/api/syllabus", fakePdfPayload.body, adminToken, fakePdfPayload.headers);
  assert(fakePdfUpload.status === 415, "Fake PDF missing %PDF- magic bytes rejected with 415");

  // Executable disguised as PDF
  const fakeExeBuffer = Buffer.from("MZ\x90\x00\x03\x00\x00\x00Windows Executable Binary");
  const fakeExePayload = createMultipartPayload({ yearLevel: "1" }, { filename: "malware.pdf", contentType: "application/pdf", buffer: fakeExeBuffer });
  const fakeExeUpload = await request("POST", "/api/syllabus", fakeExePayload.body, adminToken, fakeExePayload.headers);
  assert(fakeExeUpload.status === 415, "Executable binary disguised as PDF rejected with 415");

  // Path traversal attempt in yearLevel parameter
  const traversalDownload = await request("GET", "/api/syllabus/..%2F..%2Fpackage.json/download", null, adminToken);
  assert(traversalDownload.status === 400 || traversalDownload.status === 404, "Path traversal in syllabus parameter rejected");

  // Configurable max file size check
  assert(studentGet.body.maxFileSizeMb === 100, "Configurable maxFileSizeMb reported to clients (default 100MB)");

  // -------------------------------------------------------------
  // TEST SECTION 5: Admin Upload, Replace, View, Download, Delete
  // -------------------------------------------------------------
  console.log("\n--- SECTION 5: Admin Full Lifecycle ---");
  // 5a. Admin Upload Valid PDF for First Year BCA (Year 1) in active dynamic year
  const validPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "First_Year_BCA_Official_Syllabus.pdf", buffer: validPdfBuffer });
  const uploadRes = await request("POST", "/api/syllabus", validPayload.body, adminToken, validPayload.headers);
  assert(uploadRes.status === 200 && uploadRes.body?.success, "Admin uploads genuine PDF for First Year BCA successfully (200)");
  assert(uploadRes.body.syllabus?.originalFilename === "First_Year_BCA_Official_Syllabus.pdf", "Original filename preserved in response");
  assert(uploadRes.body.syllabus?.yearLevel === 1, "Correct yearLevel 1 in response");
  assert(uploadRes.body.syllabus?.academicYear === activeYearCode, `Correct dynamic academicYear ${activeYearCode} in response`);

  // Verify DB record
  const dbDoc = await Syllabus.findOne({ yearLevel: 1, academicYear: activeYearCode });
  assert(dbDoc !== null, "MongoDB record created for First Year BCA in active dynamic year");
  assert(dbDoc && dbDoc.storedFilename.endsWith(".pdf"), "Server-controlled storedFilename generated");
  assert(dbDoc && fs.existsSync(dbDoc.storagePath), "Physical file exists on disk in uploads/syllabi directory");

  // Verify no binary is stored in MongoDB
  const rawDoc = await Syllabus.findOne({ yearLevel: 1, academicYear: activeYearCode }).lean();
  assert(rawDoc && rawDoc.storagePath && !rawDoc.fileBuffer && !rawDoc.data && !rawDoc.buffer, "MongoDB stores file metadata only, no binary blobs");

  // 5a-2. Cross-year isolation & archived year read-only guard
  const altYearPayload = createMultipartPayload({ yearLevel: "1", academicYear: altYearCode }, { filename: "Year1_Alt_Syllabus.pdf", buffer: validPdfBuffer });
  const altUploadRes = await request("POST", "/api/syllabus", altYearPayload.body, adminToken, altYearPayload.headers);
  assert(altUploadRes.status === 200 && altUploadRes.body?.syllabus?.academicYear === altYearCode, "Admin uploads separate syllabus PDF scoped to alternate dynamic year");
  const altSingleGet = await request("GET", `/api/syllabus/1?academicYear=${encodeURIComponent(altYearCode)}`, null, studentToken);
  assert(altSingleGet.status === 200 && altSingleGet.body?.syllabus?.originalFilename === "Year1_Alt_Syllabus.pdf", "Alternate year query returns only alternate year record");
  const activeSingleGet = await request("GET", `/api/syllabus/1?academicYear=${encodeURIComponent(activeYearCode)}`, null, studentToken);
  assert(activeSingleGet.status === 200 && activeSingleGet.body?.syllabus?.originalFilename === "First_Year_BCA_Official_Syllabus.pdf", "Active year query remains isolated from alternate year record");

  const archivedUploadPayload = createMultipartPayload({ yearLevel: "1", academicYear: archivedYearCode }, { filename: "Archived_Attempt.pdf", buffer: validPdfBuffer });
  const archivedUpload = await request("POST", "/api/syllabus", archivedUploadPayload.body, adminToken, archivedUploadPayload.headers);
  assert(archivedUpload.status === 409 && archivedUpload.body?.code === "ARCHIVED_ACADEMIC_YEAR", "Upload to archived academic year is rejected with 409 ARCHIVED_ACADEMIC_YEAR");
  const archivedDelete = await request("DELETE", `/api/syllabus/1?academicYear=${encodeURIComponent(archivedYearCode)}`, null, adminToken);
  assert(archivedDelete.status === 409 && archivedDelete.body?.code === "ARCHIVED_ACADEMIC_YEAR", "Delete in archived academic year is rejected with 409 ARCHIVED_ACADEMIC_YEAR");

  // 5b. Authenticated Download by Student
  const studentDownload = await request("GET", "/api/syllabus/1/download", null, studentToken);
  assert(studentDownload.status === 200, "Student can download First Year BCA syllabus PDF (200)");
  assert(studentDownload.headers["content-type"] === "application/pdf", "Response has Content-Type: application/pdf");
  assert(studentDownload.headers["content-disposition"]?.includes("attachment"), "Content-Disposition specifies attachment");
  assert(studentDownload.buffer.slice(0, 5).toString() === "%PDF-", "Downloaded file stream begins with %PDF-");

  // 5c. Authenticated Inline View by Faculty
  const facultyView = await request("GET", "/api/syllabus/1/download?inline=1", null, facultyToken);
  assert(facultyView.status === 200, "Faculty can view First Year BCA syllabus inline (200)");
  assert(facultyView.headers["content-disposition"]?.includes("inline"), "Inline query param sets Content-Disposition: inline");

  // 5d. Token in query parameter is rejected (SEC-002 remediation)
  const queryTokenDownload = await request("GET", `/api/syllabus/1/download?token=${encodeURIComponent(studentToken)}`);
  assert(queryTokenDownload.status === 401, "Direct link with ?token=... is rejected with 401 Unauthorized");

  // 5e. Admin Replace Syllabus PDF (active year only; alternate year untouched)
  const replacePdfBuffer = Buffer.from(
    "%PDF-1.4\n% Replacement PDF\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n" +
    "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000076 00000 n \n0000000133 00000 n \n" +
    "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n205\n%%EOF\n"
  );
  const oldStoragePath = dbDoc.storagePath;
  const replacePayload = createMultipartPayload({}, { filename: "First_Year_BCA_Revised_v2.pdf", buffer: replacePdfBuffer });
  const replaceRes = await request("PUT", "/api/syllabus/1", replacePayload.body, adminToken, replacePayload.headers);
  assert(replaceRes.status === 200 && replaceRes.body?.success, "Admin replaces First Year BCA syllabus successfully (200)");
  assert(replaceRes.body.syllabus?.originalFilename === "First_Year_BCA_Revised_v2.pdf", "Updated originalFilename saved");

  // Verify only 1 record exists in DB for yearLevel 1 within activeYearCode
  const countYear1 = await Syllabus.countDocuments({ yearLevel: 1, academicYear: activeYearCode });
  assert(countYear1 === 1, "Exactly one database record exists for First Year BCA in active year after replacement");
  const altStillExists = await Syllabus.findOne({ yearLevel: 1, academicYear: altYearCode });
  assert(altStillExists && altStillExists.originalFilename === "Year1_Alt_Syllabus.pdf", "Alternate year syllabus remains untouched after active year replacement");

  // Verify old physical file was unlinked and new file exists
  const updatedDoc = await Syllabus.findOne({ yearLevel: 1, academicYear: activeYearCode });
  assert(updatedDoc.storagePath !== oldStoragePath, "New server-controlled file path assigned");
  assert(fs.existsSync(updatedDoc.storagePath), "New replacement file exists on disk");
  assert(!fs.existsSync(oldStoragePath), "Old physical file was cleanly unlinked from disk");

  // 5f. Direct static access protection
  const uploadsDirectReq = await request("GET", "/uploads/syllabi/first-year/" + path.basename(updatedDoc.storagePath));
  assert(uploadsDirectReq.status === 403, "Direct unauthenticated access to /uploads is blocked with 403 Forbidden");

  // 5g. Admin Delete Syllabus PDF (active year + alternate year cleanup)
  const deleteRes = await request("DELETE", "/api/syllabus/1", null, adminToken);
  assert(deleteRes.status === 200 && deleteRes.body?.success, "Admin deletes First Year BCA syllabus successfully (200)");

  // Verify DB record and file are removed
  const deletedDoc = await Syllabus.findOne({ yearLevel: 1, academicYear: activeYearCode });
  assert(deletedDoc === null, "MongoDB record for First Year BCA deleted");
  assert(!fs.existsSync(updatedDoc.storagePath), "Physical file deleted from disk on syllabus removal");

  const altDeleteRes = await request("DELETE", `/api/syllabus/1?academicYear=${encodeURIComponent(altYearCode)}`, null, adminToken);
  assert(altDeleteRes.status === 200 && altDeleteRes.body?.success, "Admin deletes alternate year syllabus record cleanly (200)");

  // -------------------------------------------------------------
  // TEST SECTION 5B: Step 2G-C Multer & Filesystem Error Sanitization
  // -------------------------------------------------------------
  console.log("\n--- SECTION 5B: Multer & Filesystem Error Sanitization (POST & PUT) ---");
  const { Writable } = require("stream");
  const buildRawMultipart = (boundary, parts) => {
    const crlf = "\r\n";
    const chunks = [];
    for (const part of parts) {
      chunks.push(Buffer.from(
        `--${boundary}${crlf}` +
        `Content-Disposition: form-data; name="${part.name}"` +
        (part.filename ? `; filename="${part.filename}"` : "") +
        crlf +
        (part.contentType ? `Content-Type: ${part.contentType}${crlf}` : "") +
        crlf
      ));
      chunks.push(Buffer.isBuffer(part.value) ? part.value : Buffer.from(String(part.value)));
      chunks.push(Buffer.from(crlf));
    }
    chunks.push(Buffer.from(`--${boundary}--${crlf}`));
    const body = Buffer.concat(chunks);
    return {
      body,
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": body.length
      }
    };
  };

  const uploadTargets = [
    { method: "POST", path: "/api/syllabus" },
    { method: "PUT", path: "/api/syllabus/1" }
  ];

  // 1-3. LIMIT_FILE_COUNT, LIMIT_UNEXPECTED_FILE, malformed multipart (no boundary & truncated body)
  for (const target of uploadTargets) {
    const twoFiles = buildRawMultipart(`----TwoFiles${crypto.randomBytes(6).toString("hex")}`, [
      { name: "yearLevel", value: "1" },
      { name: "file", filename: "a.pdf", contentType: "application/pdf", value: validPdfBuffer },
      { name: "file", filename: "b.pdf", contentType: "application/pdf", value: validPdfBuffer }
    ]);
    const rCount = await request(target.method, target.path, twoFiles.body, adminToken, twoFiles.headers);
    assert(
      rCount.status === 400 && rCount.body?.message === "Only one PDF file may be uploaded at a time.",
      `${target.method} ${target.path} LIMIT_FILE_COUNT returns safe 400`
    );

    const wrongField = buildRawMultipart(`----WrongField${crypto.randomBytes(6).toString("hex")}`, [
      { name: "yearLevel", value: "1" },
      { name: "avatar", filename: "a.pdf", contentType: "application/pdf", value: validPdfBuffer }
    ]);
    const rField = await request(target.method, target.path, wrongField.body, adminToken, wrongField.headers);
    assert(
      rField.status === 400 && rField.body?.message === "Unexpected upload field. Please submit the PDF using the file field.",
      `${target.method} ${target.path} LIMIT_UNEXPECTED_FILE returns safe 400`
    );

    const noBoundaryBody = Buffer.from("corrupted multipart data");
    const rNoBoundary = await request(target.method, target.path, noBoundaryBody, adminToken, {
      "Content-Type": "multipart/form-data",
      "Content-Length": noBoundaryBody.length
    });
    assert(
      rNoBoundary.status === 400 &&
      rNoBoundary.body?.message === "Invalid multipart upload request." &&
      !JSON.stringify(rNoBoundary.body).includes("Boundary not found"),
      `${target.method} ${target.path} missing multipart boundary returns safe 400`
    );

    const truncBoundary = `----Trunc${crypto.randomBytes(6).toString("hex")}`;
    const truncBody = Buffer.from(
      `--${truncBoundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="cut.pdf"\r\n` +
      `Content-Type: application/pdf\r\n\r\n%PDF-1.4\n`
    );
    const rTrunc = await request(target.method, target.path, truncBody, adminToken, {
      "Content-Type": `multipart/form-data; boundary=${truncBoundary}`,
      "Content-Length": truncBody.length
    });
    assert(
      rTrunc.status === 400 &&
      rTrunc.body?.message === "Invalid multipart upload request." &&
      !JSON.stringify(rTrunc.body).includes("Unexpected end of form"),
      `${target.method} ${target.path} truncated multipart body returns safe 400`
    );
  }

  // 4-6. Simulated filesystem errors (EACCES, ENOSPC with temp path) & unknown runtime error containing misleading keywords
  const origCreateWriteStream = fs.createWriteStream;
  const leakPathFragment = path.join(tmpUploadDir, "syllabi");
  const injectedErrors = [
    {
      name: "EACCES filesystem error",
      makeErr: () => {
        const e = new Error(`EACCES: permission denied, open '${path.join(leakPathFragment, "first-year", "secret.pdf")}'`);
        e.code = "EACCES";
        return e;
      }
    },
    {
      name: "ENOSPC filesystem error",
      makeErr: () => {
        const e = new Error(`ENOSPC: no space left on device, write '${path.join(leakPathFragment, "first-year", "disk.pdf")}'`);
        e.code = "ENOSPC";
        return e;
      }
    },
    {
      name: "Unknown runtime error containing boundary/unexpected/form words",
      makeErr: () => new Error(`Unexpected boundary form storage fault at '${leakPathFragment}'`)
    }
  ];
  try {
    for (const scenario of injectedErrors) {
      fs.createWriteStream = function (targetPath, ...args) {
        if (String(targetPath || "").startsWith(tmpUploadDir)) {
          return new Writable({
            write(_chunk, _enc, cb) {
              cb(scenario.makeErr());
            }
          });
        }
        return origCreateWriteStream.call(fs, targetPath, ...args);
      };
      for (const target of uploadTargets) {
        const payload = createMultipartPayload({ yearLevel: "1" }, { filename: "fs_fail.pdf", buffer: validPdfBuffer });
        const rFail = await request(target.method, target.path, payload.body, adminToken, payload.headers);
        const bodyStr = JSON.stringify(rFail.body || {});
        assert(
          rFail.status === 500 &&
          rFail.body?.message === "Failed to process uploaded file." &&
          !bodyStr.includes(tmpUploadDir) &&
          !bodyStr.includes("EACCES") &&
          !bodyStr.includes("ENOSPC") &&
          !bodyStr.includes("Unexpected boundary form"),
          `${target.method} ${target.path} ${scenario.name} returns sanitized 500 with zero path/internal leak`
        );
      }
    }
  } finally {
    fs.createWriteStream = origCreateWriteStream;
  }

  // 7. Existing LIMIT_FILE_SIZE -> 413 on an isolated secondary instance with 1 MB limit
  const prevMaxMb = process.env.SYLLABUS_MAX_FILE_SIZE_MB;
  let smallLimitServer = null;
  try {
    process.env.SYLLABUS_MAX_FILE_SIZE_MB = "1";
    delete require.cache[require.resolve("../server.js")];
    const smallLimitApp = require("../server.js");
    smallLimitServer = http.createServer(smallLimitApp);
    await new Promise((res) => smallLimitServer.listen(0, "127.0.0.1", res));
    const smallPort = smallLimitServer.address().port;
    const reqSmall = (method, reqPath, body, headers) => new Promise((resolve, reject) => {
      const r = http.request({
        host: "127.0.0.1",
        port: smallPort,
        path: reqPath,
        method,
        headers: { Authorization: `Bearer ${adminToken}`, ...headers }
      }, (resp) => {
        let txt = "";
        resp.on("data", (c) => { txt += c; });
        resp.on("end", () => {
          let json = null;
          try { json = JSON.parse(txt); } catch (_) { json = txt; }
          resolve({ status: resp.statusCode, body: json });
        });
      });
      r.on("error", reject);
      r.write(body);
      r.end();
    });
    const over1MbPdf = Buffer.concat([validPdfBuffer, Buffer.alloc(1024 * 1024 + 512, 0x20)]);
    for (const target of uploadTargets) {
      const overPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "too_big.pdf", buffer: over1MbPdf });
      const rBig = await reqSmall(target.method, target.path, overPayload.body, overPayload.headers);
      assert(
        rBig.status === 413 &&
        rBig.body?.message === "The selected PDF exceeds the maximum allowed size of 1 MB.",
        `${target.method} ${target.path} LIMIT_FILE_SIZE returns unchanged 413 message`
      );
    }
  } finally {
    if (smallLimitServer) await new Promise((res) => smallLimitServer.close(res));
    if (prevMaxMb === undefined) delete process.env.SYLLABUS_MAX_FILE_SIZE_MB; else process.env.SYLLABUS_MAX_FILE_SIZE_MB = prevMaxMb;
  }

  // 8-9. Post-stub restoration check: valid upload, replace, and cleanup still succeed
  const postPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "Post_Stub_Valid.pdf", buffer: validPdfBuffer });
  const postUp = await request("POST", "/api/syllabus", postPayload.body, adminToken, postPayload.headers);
  const postRepPayload = createMultipartPayload({}, { filename: "Post_Stub_Replaced.pdf", buffer: replacePdfBuffer });
  const postRep = await request("PUT", "/api/syllabus/1", postRepPayload.body, adminToken, postRepPayload.headers);
  const postDel = await request("DELETE", "/api/syllabus/1", null, adminToken);
  assert(
    postUp.status === 200 && postRep.status === 200 && postDel.status === 200,
    "Valid PDF upload, replace, and delete continue succeeding after error-sanitization tests"
  );

  // -------------------------------------------------------------
  // TEST SECTION 5C: Step 2G-E Post-Commit Cleanup Warning Sanitization
  // -------------------------------------------------------------
  console.log("\n--- SECTION 5C: Post-Commit Cleanup Warning Sanitization ---");
  const SAFE_CLEANUP_WARNING = "Previous syllabus file cleanup could not be completed and was logged for review.";
  const origUnlinkSync = fs.unlinkSync;
  const origSyllabusFind = Syllabus.find;
  try {
    // Seed a valid Year 1 PDF to replace and then delete while fs.unlinkSync fails
    const seedPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "Cleanup_Seed.pdf", buffer: validPdfBuffer });
    const seedRes = await request("POST", "/api/syllabus", seedPayload.body, adminToken, seedPayload.headers);
    assert(seedRes.status === 200 && seedRes.body?.success === true, "Cleanup test seed upload succeeds (200)");

    fs.unlinkSync = function (targetPath) {
      if (String(targetPath || "").startsWith(tmpUploadDir)) {
        const err = new Error(`EPERM: operation not permitted, unlink '${targetPath}'`);
        err.code = "EPERM";
        throw err;
      }
      return origUnlinkSync.call(fs, targetPath);
    };

    const putWarnPayload = createMultipartPayload({}, { filename: "Cleanup_Replaced.pdf", buffer: replacePdfBuffer });
    const putWarnRes = await request("PUT", "/api/syllabus/1", putWarnPayload.body, adminToken, putWarnPayload.headers);
    const putWarnBody = JSON.stringify(putWarnRes.body || {});
    assert(
      putWarnRes.status === 200 &&
      putWarnRes.body?.success === true &&
      putWarnRes.body?.fileCleanupWarning === SAFE_CLEANUP_WARNING &&
      !putWarnBody.includes(tmpUploadDir) &&
      !putWarnBody.includes("EPERM") &&
      !putWarnBody.includes("unlink"),
      "PUT /api/syllabus/1 preserves HTTP 200 with sanitized fileCleanupWarning on unlink failure"
    );

    const delWarnRes = await request("DELETE", "/api/syllabus/1", null, adminToken);
    const delWarnBody = JSON.stringify(delWarnRes.body || {});
    assert(
      delWarnRes.status === 200 &&
      delWarnRes.body?.success === true &&
      delWarnRes.body?.fileCleanupWarning === SAFE_CLEANUP_WARNING &&
      !delWarnBody.includes(tmpUploadDir) &&
      !delWarnBody.includes("EPERM") &&
      !delWarnBody.includes("unlink"),
      "DELETE /api/syllabus/1 preserves HTTP 200 with sanitized fileCleanupWarning on unlink failure"
    );
  } finally {
    fs.unlinkSync = origUnlinkSync;
  }

  try {
    // Seed a valid Year 1 PDF and simulate DB failure inside isSyllabusStoragePathReferenced() during DELETE cleanup
    const seedDbPayload = createMultipartPayload({ yearLevel: "1" }, { filename: "Cleanup_Db_Seed.pdf", buffer: validPdfBuffer });
    const seedDbRes = await request("POST", "/api/syllabus", seedDbPayload.body, adminToken, seedDbPayload.headers);
    assert(seedDbRes.status === 200 && seedDbRes.body?.success === true, "Cleanup DB-fault seed upload succeeds (200)");

    Syllabus.find = function () {
      const dbErr = new Error("MongoNetworkError: failed to connect to internal-db.local:27017 collection syllabi");
      dbErr.name = "MongoNetworkError";
      return { select: () => ({ lean: async () => { throw dbErr; } }) };
    };

    const delDbWarnRes = await request("DELETE", "/api/syllabus/1", null, adminToken);
    const delDbWarnBody = JSON.stringify(delDbWarnRes.body || {});
    assert(
      delDbWarnRes.status === 200 &&
      delDbWarnRes.body?.success === true &&
      delDbWarnRes.body?.fileCleanupWarning === SAFE_CLEANUP_WARNING &&
      !delDbWarnBody.includes("internal-db.local") &&
      !delDbWarnBody.includes("27017") &&
      !delDbWarnBody.includes("MongoNetworkError") &&
      !delDbWarnBody.includes("syllabi"),
      "DELETE /api/syllabus/1 preserves HTTP 200 with sanitized fileCleanupWarning on reference DB lookup failure"
    );
  } finally {
    Syllabus.find = origSyllabusFind;
  }

  // -------------------------------------------------------------
  // TEST SECTION 6: UI Files & Responsiveness Verification
  // -------------------------------------------------------------
  console.log("\n--- SECTION 6: UI Files & Responsiveness Verification ---");
  const coursesHtml = fs.existsSync(path.join(__dirname, "../public/courses.html")) ? fs.readFileSync(path.join(__dirname, "../public/courses.html"), "utf8") : fs.readFileSync(path.join(__dirname, "../courses.html"), "utf8");
  assert(coursesHtml.includes("First Year BCA"), "courses.html contains First Year BCA card");
  assert(coursesHtml.includes("Second Year BCA"), "courses.html contains Second Year BCA card");
  assert(coursesHtml.includes("Third Year BCA"), "courses.html contains Third Year BCA card");
  assert(coursesHtml.includes("coursesBtnSem1"), "courses.html contains Semester 1 download element");
  assert(coursesHtml.includes("coursesBtnSem6"), "courses.html contains Semester 6 download element");
  assert(coursesHtml.includes("coursesAdminBanner"), "courses.html contains admin banner element");
  assert(!coursesHtml.includes("_Syllabus.txt"), "courses.html dummy text download completely removed");

  const adminHtml = fs.existsSync(path.join(__dirname, "../public/admin-courses-syllabus.html"))
    ? fs.readFileSync(path.join(__dirname, "../public/admin-courses-syllabus.html"), "utf8")
    : fs.readFileSync(path.join(__dirname, "../admin-courses-syllabus.html"), "utf8");
  assert(adminHtml.includes("Courses &amp; Syllabus Management") || adminHtml.includes("COURSES &amp; SYLLABUS MANAGEMENT"), "admin-courses-syllabus.html header title verified");
  const adminJs = fs.readFileSync(path.join(__dirname, "../public/js/admin-courses-syllabus.js"), "utf8");
  assert(
    adminHtml.includes("openSyllabusUploadModal") ||
    (adminHtml.includes("/js/admin-courses-syllabus.js") && adminJs.includes("openSyllabusUploadModal")),
    "admin-courses-syllabus.html loads external script wiring openSyllabusUploadModal"
  );
  assert(adminHtml.includes("adminAuthGate"), "admin-courses-syllabus.html contains admin authentication gate");

  const scriptJs = fs.existsSync(path.join(__dirname, "../public/script.js")) ? fs.readFileSync(path.join(__dirname, "../public/script.js"), "utf8") : fs.readFileSync(path.join(__dirname, "../script.js"), "utf8");
  assert(scriptJs.includes('["syllabus", "book-open", "Courses & Syllabus"]') || scriptJs.includes('["syllabus", "📖", "Courses & Syllabus"]'), "script.js buildNav() contains syllabus navigation item");
  assert(scriptJs.includes("openSyllabusUploadModal"), "script.js includes openSyllabusUploadModal");
  assert(scriptJs.includes("confirmDeleteSyllabus"), "script.js includes confirmDeleteSyllabus");
  assert(scriptJs.includes("downloadSyllabusPdf"), "script.js includes downloadSyllabusPdf");

  const styleCss = fs.existsSync(path.join(__dirname, "../public/style.css")) ? fs.readFileSync(path.join(__dirname, "../public/style.css"), "utf8") : fs.readFileSync(path.join(__dirname, "../style.css"), "utf8");
  assert(styleCss.includes(".syllabus-mgmt-page"), "style.css contains .syllabus-mgmt-page");
  assert(styleCss.includes(".syllabus-sem-card"), "style.css contains .syllabus-sem-card");
  assert(styleCss.includes(".syllabus-dropzone"), "style.css contains .syllabus-dropzone");
  assert(styleCss.includes("@media (max-width: 768px)"), "style.css contains 768px responsive rules");
  assert(styleCss.includes("@media (max-width: 480px)"), "style.css contains 480px mobile screen-fit rules");

  // Verify no horizontal overflow issues in CSS
  assert(styleCss.includes("max-width: 100%"), "style.css enforces max-width: 100% on syllabus containers");

  // -------------------------------------------------------------
  // TEST SECTION 7: Cleanup Test Users
  // -------------------------------------------------------------
  console.log("\n--- SECTION 7: Cleanup Test Artifacts ---");
  await User.deleteMany({ username: { $in: [adminUsername, studentUsername, facultyUsername] } });
  await Syllabus.deleteMany({ $or: [{ yearLevel: { $in: [1, 2, 3] } }, { semester: { $in: [1, 2, 3, 4, 5, 6] } }] });
  await AcademicYear.deleteMany({ yearCode: { $in: [activeYearCode, altYearCode, archivedYearCode] } });
  console.log("✓ Cleaned up test database accounts and records");
}

main()
  .then(async () => {
    if (serverProcess && typeof serverProcess.close === "function") {
      await new Promise(resolve => serverProcess.close(resolve));
    }
    await stopTestDb();
    try { if (process.env.UPLOAD_DIR) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch (_) {}
    console.log("\n==================================================================");
    console.log(`FINAL RESULT: ${passedCount} PASSED, ${failedCount} FAILED.`);
    console.log("==================================================================");
    process.exit(failedCount === 0 ? 0 : 1);
  })
  .catch(async (err) => {
    console.error("Test execution fatal error:", err);
    if (serverProcess && typeof serverProcess.close === "function") {
      await new Promise(resolve => serverProcess.close(resolve));
    }
    await stopTestDb();
    try { if (process.env.UPLOAD_DIR) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch (_) {}
    process.exit(1);
  });
