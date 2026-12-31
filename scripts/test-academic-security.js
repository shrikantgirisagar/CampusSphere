const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
process.env.NODE_ENV = 'test';
process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/AcademicSecurity_bootstrap_test';
const { MongoMemoryReplSet, MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const AcademicStore = require('../models/AcademicStore');
const Timetable = require('../models/Timetable');
const Assignment = require('../models/Assignment');
const Note = require('../models/Note');
const Notice = require('../models/Notice');
const Attendance = require('../models/Attendance');
const Mark = require('../models/Mark');
const AcademicYear = require('../models/AcademicYear');
const StudentLifecycleLedger = require('../models/StudentLifecycleLedger');

const TEST_PORT = 3099;
const BASE_URL = `http://localhost:${TEST_PORT}`;

function request(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, body: json, raw: data });
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function run() {
  console.log('=== Academic Data APIs Security Test Suite ===\n');

  // 1. Connect to isolated replica-set in-memory MongoDB (enables ACID transaction routes)
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: 'AcademicSecurity_test', storageEngine: 'wiredTiger' }
  });
  const baseUri = replSet.getUri();
  const parsedUri = new URL(baseUri);
  if (parsedUri.hostname !== '127.0.0.1' && parsedUri.hostname !== 'localhost') {
    throw new Error('Refusing non-local test URI');
  }
  parsedUri.pathname = '/AcademicSecurity_test';
  const mongoUri = parsedUri.toString();
  process.env.MONGODB_URI = mongoUri;
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log('✓ Connected to isolated replica-set MongoDB at:', mongoUri);

  // 2. Start server instance on test port
  console.log(`Starting test server on port ${TEST_PORT}...`);
  const serverProc = spawn('node', ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(TEST_PORT), CAMPUSSPHERE_SKIP_STARTUP: '0' },
    stdio: 'pipe'
  });

  serverProc.stderr.on('data', d => {
    const str = d.toString();
    if (str.includes('Error')) console.error('Server proc stderr:', str);
  });

  // Wait for server to become responsive
  let online = false;
  for (let i = 0; i < 30; i++) {
    await wait(500);
    try {
      const res = await request('GET', '/api/status');
      if (res.status === 200 && res.body?.success) {
        online = true;
        break;
      }
    } catch (_) {}
  }

  if (!online) {
    serverProc.kill();
    throw new Error('Test server failed to start within 15 seconds.');
  }
  console.log(`✓ Test server responsive at ${BASE_URL}\n`);

  const timeTag = Date.now();
  const aliceUser = `alice_stu_${timeTag}`;
  const bobUser = `bob_stu_${timeTag}`;
  const facultyUser = `carol_fac_${timeTag}`;
  const adminUser = `dave_adm_${timeTag}`;
  const testPassword = 'Password123!';

  let testPassedCount = 0;
  let testTotalCount = 0;

  function assertTest(condition, name, details = '') {
    testTotalCount++;
    if (condition) {
      testPassedCount++;
      console.log(`  [PASS] Test ${testTotalCount}: ${name}`);
    } else {
      console.error(`  [FAIL] Test ${testTotalCount}: ${name} ${details ? '(' + details + ')' : ''}`);
    }
  }

  try {
    // 3. Create test accounts in MongoDB
    function hashPass(pwd) {
      return new Promise((resolve, reject) => {
        const salt = crypto.randomBytes(16);
        crypto.scrypt(pwd, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
          if (err) return reject(err);
          resolve(`scrypt$16384$8$1$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`);
        });
      });
    }

    const hashedPwd = await hashPass(testPassword);

    await User.create([
      {
        id: `id-${aliceUser}`, role: 'student', username: aliceUser, name: 'Alice Student', email: `${aliceUser}@test.edu`, passwordHash: hashedPwd,
        division: 'Div A', semester: '1st Semester', courseYear: '1st Year', academicYear: '2026–27',
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div A', academicYear: '2026–27', source: 'admin_verified' }
      },
      {
        id: `id-${bobUser}`, role: 'student', username: bobUser, name: 'Bob Student', email: `${bobUser}@test.edu`, passwordHash: hashedPwd,
        division: 'Div B', semester: '1st Semester', courseYear: '1st Year', academicYear: '2026–27',
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div B', academicYear: '2026–27', source: 'admin_verified' }
      },
      { id: `id-${facultyUser}`, role: 'faculty', username: facultyUser, name: 'Carol Faculty', email: `${facultyUser}@test.edu`, passwordHash: hashedPwd, subject: 'sub-bca101' },
      { id: `id-${adminUser}`, role: 'admin', username: adminUser, name: 'Dave Admin', email: `${adminUser}@test.edu`, passwordHash: hashedPwd }
    ]);

    // 4. Log in and get authentic tokens
    const aliceLogin = await request('POST', '/api/auth/login', {}, { role: 'student', username: aliceUser, password: testPassword });
    const bobLogin = await request('POST', '/api/auth/login', {}, { role: 'student', username: bobUser, password: testPassword });
    const facultyLogin = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: facultyUser, password: testPassword });
    const adminLogin = await request('POST', '/api/auth/login', {}, { role: 'admin', username: adminUser, password: testPassword });

    if (!aliceLogin.body?.token) {
      console.error('Alice login failed:', aliceLogin.status, aliceLogin.body);
    }
    if (!bobLogin.body?.token) {
      console.error('Bob login failed:', bobLogin.status, bobLogin.body);
    }
    if (!facultyLogin.body?.token) {
      console.error('Faculty login failed:', facultyLogin.status, facultyLogin.body);
    }
    if (!adminLogin.body?.token) {
      console.error('Admin login failed:', adminLogin.status, adminLogin.body);
    }

    const aliceToken = aliceLogin.body?.token;
    const bobToken = bobLogin.body?.token;
    const facultyToken = facultyLogin.body?.token;
    const adminToken = adminLogin.body?.token;

    if (!aliceToken || !bobToken || !facultyToken || !adminToken) {
      throw new Error('Failed to obtain auth tokens for test users.');
    }

    // 5. Seed test academic store
    let store = await AcademicStore.findOne({ storeKey: 'default_academic_store' });
    if (!store) {
      store = new AcademicStore({ storeKey: 'default_academic_store' });
    }

    if (!store.students) store.students = {};
    store.students[aliceUser] = {
      marks: { math: { internal1: 20, internal2: 19, final: 55, total: 94, grade: 'A+' } },
      attendance: { math: 95 }
    };
    store.students[bobUser] = {
      marks: { math: { internal1: 12, internal2: 11, final: 40, total: 63, grade: 'B' } },
      attendance: { math: 70 }
    };
    store.markModified('students');

    let activeYrDoc = await AcademicYear.findOne({ status: 'active' }).lean();
    if (!activeYrDoc) {
      activeYrDoc = await AcademicYear.create({
        yearCode: '2026-27',
        title: 'Academic Year 2026-27',
        startDate: new Date('2026-06-01'),
        endDate: new Date('2027-05-31'),
        status: 'active'
      });
    }
    const activeYear = activeYrDoc.yearCode;
    const academicYear = activeYear;
    await User.updateOne({ username: facultyUser }, { $set: { academicYear: activeYear } });

    if (!Array.isArray(store.dailyAttendance)) store.dailyAttendance = [];
    store.dailyAttendance.push({
      id: `att-${timeTag}`,
      date: '2026-09-18',
      subject: 'math',
      academicYear: activeYear,
      records: {
        [aliceUser]: 'present',
        [bobUser]: 'absent'
      }
    });
    store.markModified('dailyAttendance');

    if (!Array.isArray(store.assignments)) store.assignments = [];
    store.assignments.push(
      { id: `asgn-alice-${timeTag}`, title: 'Alice Private Homework', student: aliceUser, status: 'Submitted', academicYear: activeYear },
      { id: `asgn-bob-${timeTag}`, title: 'Bob Private Homework', student: bobUser, status: 'Submitted', academicYear: activeYear },
      { id: `asgn-broadcast-diva-${timeTag}`, title: 'Div A Broadcast Assignment', student: 'all', targetDivision: 'Div A', semester: '1st Semester', academicYear: activeYear },
      { id: `asgn-broadcast-divb-${timeTag}`, title: 'Div B Broadcast Assignment', student: 'all', targetDivision: 'Div B', semester: '1st Semester', academicYear: activeYear }
    );
    store.markModified('assignments');

    if (!Array.isArray(store.deletedAssignments)) store.deletedAssignments = [];
    store.deletedAssignments.push(
      `${aliceUser}___del-1`,
      `${bobUser}___del-2`
    );
    store.markModified('deletedAssignments');

    if (!Array.isArray(store.notes)) store.notes = [];
    store.notes.push(
      { id: `note-diva-${timeTag}`, title: 'Div A Exclusive Notes', division: 'Div A', semester: '1st Semester', academicYear: activeYear },
      { id: `note-divb-${timeTag}`, title: 'Div B Exclusive Notes', division: 'Div B', semester: '1st Semester', academicYear: activeYear },
      { id: `note-all-${timeTag}`, title: 'All Divisions Shared Notes', division: 'All Divisions', semester: '1st Semester', academicYear: activeYear },
      { id: `note-unver-${timeTag}`, title: 'Unversioned Legacy Note', division: 'Div A' }
    );
    store.markModified('notes');

    if (!Array.isArray(store.notices)) store.notices = [];
    store.notices.push(
      { id: `not-fac-${timeTag}`, title: 'Faculty Secret Notice', target: 'faculty' },
      { id: `not-diva-${timeTag}`, title: 'Div A Student Notice', target: 'student', targetDivision: 'Div A' },
      { id: `not-all-${timeTag}`, title: 'Campus General Notice', target: 'all' }
    );
    store.markModified('notices');

    await store.save();

    // Seed timetable collection
    await Timetable.deleteMany({});
    await Timetable.create([
      { division: 'Div A', semester: '1st Semester', day: 'Monday', time: '10:00 AM', subject: 'math', subjectText: 'Mathematics', faculty: facultyUser }
    ]);

    console.log('Running Security Checks:\n');

    // Test 1: GET /api/academic/data without token -> 401
    const t1 = await request('GET', '/api/academic/data');
    assertTest(t1.status === 401 && t1.body?.success === false, 'GET /api/academic/data without token returns 401 Unauthorized');

    // Test 2: GET /api/academic/data with invalid token -> 401
    const t2 = await request('GET', '/api/academic/data', { Authorization: 'Bearer forged.invalid.token' });
    assertTest(t2.status === 401 && t2.body?.success === false, 'GET /api/academic/data with invalid token returns 401');

    // Test 3: GET /api/academic/data with expired token -> 401
    const expiredPayload = Buffer.from(JSON.stringify({ id: 'any', role: 'student', username: aliceUser, exp: Date.now() - 10000 })).toString('base64url');
    const secret = process.env.AUTH_SECRET || process.env.SESSION_SECRET || 'campussphere_default_dev_secret_key_change_in_production';
    const expiredSig = crypto.createHmac('sha256', secret).update(expiredPayload).digest('base64url');
    const expiredToken = `${expiredPayload}.${expiredSig}`;
    const t3 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${expiredToken}` });
    assertTest(t3.status === 401 && t3.body?.success === false, 'GET /api/academic/data with expired token returns 401');

    // Test 4: GET /api/timetable without token -> 401
    const t4 = await request('GET', '/api/timetable');
    assertTest(t4.status === 401 && t4.body?.success === false, 'GET /api/timetable without token returns 401 Unauthorized');

    // Test 5: GET /api/timetable with invalid token -> 401
    const t5 = await request('GET', '/api/timetable', { Authorization: 'Bearer invalid.sig' });
    assertTest(t5.status === 401 && t5.body?.success === false, 'GET /api/timetable with invalid token returns 401');

    // Test 6: GET /api/timetable with expired token -> 401
    const t6 = await request('GET', '/api/timetable', { Authorization: `Bearer ${expiredToken}` });
    assertTest(t6.status === 401 && t6.body?.success === false, 'GET /api/timetable with expired token returns 401');

    // Test 7: GET /api/timetable with student token -> 200
    const t7 = await request('GET', '/api/timetable', { Authorization: `Bearer ${aliceToken}` });
    assertTest(t7.status === 200 && Array.isArray(t7.body?.timetable), 'GET /api/timetable with student token returns 200 OK');

    // Test 8: GET /api/timetable with faculty token -> 200
    const t8 = await request('GET', '/api/timetable', { Authorization: `Bearer ${facultyToken}` });
    assertTest(t8.status === 200 && Array.isArray(t8.body?.timetable), 'GET /api/timetable with faculty token returns 200 OK');

    // Test 9: GET /api/timetable with admin token -> 200
    const t9 = await request('GET', '/api/timetable', { Authorization: `Bearer ${adminToken}` });
    assertTest(t9.status === 200 && Array.isArray(t9.body?.timetable), 'GET /api/timetable with admin token returns 200 OK');

    // Test 10: GET /api/academic/data with student token (Alice, Div A)
    const t10 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${aliceToken}` });
    const d10 = t10.body?.data || {};

    const hasAliceStudent = !!d10.students?.[aliceUser];
    const hasBobStudent = !!d10.students?.[bobUser];
    const targetAtt = (d10.dailyAttendance || []).find(a => a && a.id === `att-${timeTag}`) || d10.dailyAttendance?.[0] || {};
    const attendanceRecords = targetAtt.records || {};
    const hasAliceAttendance = attendanceRecords[aliceUser] === 'present';
    const hasBobAttendance = attendanceRecords[bobUser] !== undefined;

    const asgns = d10.assignments || [];
    const hasAliceAsgn = asgns.some(a => a.student === aliceUser);
    const hasBobAsgn = asgns.some(a => a.student === bobUser);
    const hasDivAAsgn = asgns.some(a => a.targetDivision === 'Div A');
    const hasDivBAsgn = asgns.some(a => a.targetDivision === 'Div B');

    const notes = d10.notes || [];
    const hasDivANote = notes.some(n => n.division === 'Div A');
    const hasDivBNote = notes.some(n => n.division === 'Div B');
    const hasAllNote = notes.some(n => n.division === 'All Divisions');
    const hasUnverNoteLeak = notes.some(n => n.id === `note-unver-${timeTag}`);

    const notices = d10.notices || [];
    const hasActiveNoticeLeak = notices.length > 0;

    const delAsgns = d10.deletedAssignments || [];
    const hasAliceDel = delAsgns.some(k => k.startsWith(`${aliceUser}___`));
    const hasBobDel = delAsgns.some(k => k.startsWith(`${bobUser}___`));

    const studentIsolationPass = t10.status === 200 &&
      hasAliceStudent && !hasBobStudent &&
      hasAliceAttendance && !hasBobAttendance &&
      hasAliceAsgn && !hasBobAsgn && hasDivAAsgn && !hasDivBAsgn &&
      hasDivANote && !hasDivBNote && hasAllNote && !hasUnverNoteLeak &&
      !hasActiveNoticeLeak &&
      hasAliceDel && !hasBobDel;

    assertTest(studentIsolationPass, 'Student academic data isolation & redaction strictly enforced (unversioned notes & retired notices excluded)',
      `AliceStu:${hasAliceStudent} BobStu:${hasBobStudent} BobAtt:${hasBobAttendance} BobAsgn:${hasBobAsgn} DivBAsgn:${hasDivBAsgn} DivBNote:${hasDivBNote} UnverNote:${hasUnverNoteLeak} NoticesLen:${notices.length} BobDel:${hasBobDel}`);

    // Test 11: IDOR Attack Prevention: Alice tries to fetch Bob's data via query param
    const t11 = await request('GET', `/api/academic/data?username=${bobUser}&studentId=${bobUser}&role=admin`, { Authorization: `Bearer ${aliceToken}` });
    const d11 = t11.body?.data || {};
    const targetAtt11 = (d11.dailyAttendance || []).find(a => a && a.id === `att-${timeTag}`) || d11.dailyAttendance?.[0] || {};
    const idorPrevented = !d11.students?.[bobUser] && !!d11.students?.[aliceUser] && targetAtt11.records?.[bobUser] === undefined;
    assertTest(idorPrevented, 'IDOR attack blocked: Client query parameters (?username=bob) completely ignored');

    // Test 12: GET /api/academic/data with faculty token -> privacy-scoped data (S-6)
    const t12 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${facultyToken}` });
    const d12 = t12.body?.data || {};
    const facSeesUnassignedMath = Boolean(d12.students?.[aliceUser]?.marks?.math || d12.students?.[bobUser]?.marks?.math);
    const facSeesUnassignedAsgn = (d12.assignments || []).some(a => a.id === `asgn-alice-${timeTag}` || a.id === `asgn-bob-${timeTag}` || a.id === `asgn-broadcast-divb-${timeTag}`);
    const facNoticesCount = (d12.notices || []).length;
    const facultyPrivacyScoped = t12.status === 200 && !facSeesUnassignedMath && !facSeesUnassignedAsgn && facNoticesCount === 0;
    assertTest(facultyPrivacyScoped, 'Faculty GET /api/academic/data redacts unassigned marks & assignments and returns empty retired notices array');

    // Test 13: GET /api/academic/data with admin token -> full operational data
    const t13 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${adminToken}` });
    const d13 = t13.body?.data || {};
    const adminFullAccess = t13.status === 200 && !!d13.students?.[aliceUser] && !!d13.students?.[bobUser];
    assertTest(adminFullAccess, 'Admin receives complete operational academic store data');

    await User.updateOne({ username: facultyUser }, { $set: { academicYear: activeYear } });
    // Note: facultyUser updated above so Tests 8, 12, and 14 share activeYear scope

    // Test 14: POST /api/timetable/sync RBAC
    const t14_noAuth = await request('POST', '/api/timetable/sync', {}, { timetable: [], academicYear: activeYear });
    const t14_student = await request('POST', '/api/timetable/sync', { Authorization: `Bearer ${aliceToken}` }, { timetable: [], academicYear: activeYear });
    const t14_faculty = await request('POST', '/api/timetable/sync', { Authorization: `Bearer ${facultyToken}` }, { timetable: [], academicYear: activeYear });
    const t14_admin = await request('POST', '/api/timetable/sync', { Authorization: `Bearer ${adminToken}` }, { timetable: [], academicYear: activeYear });

    const timetableRbacPass = t14_noAuth.status === 401 && t14_student.status === 403 && t14_faculty.status === 200 && t14_admin.status === 200;
    assertTest(timetableRbacPass, 'POST /api/timetable/sync RBAC (Unauth=401, Student=403, Faculty=200, Admin=200)', `fac=${t14_faculty.status}:${t14_faculty.body?.code || t14_faculty.body?.message} adm=${t14_admin.status}`);

    // Test 15: POST /api/academic/sync RBAC & Notice Author Sanitization
    const t15_noAuth = await request('POST', '/api/academic/sync', {}, { data: {} });
    const t15_student = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${aliceToken}` }, { data: {} });
    const t15_faculty = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facultyToken}` }, {
      data: {
        academicYear: activeYear,
        notices: [{
          id: `not-spoof-${timeTag}`,
          title: 'Spoofed Admin Notice',
          authorRole: 'admin',
          postedBy: facultyUser,
          target: 'student',
          targetDivision: 'Div A',
          targetSemester: '1st Semester',
          academicYear: activeYear
        }]
      }
    });
    const t15_admin = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${adminToken}` }, { data: { academicYear: activeYear } });

    // Verify incoming retired notices payload in sync is ignored and never written to store
    const verifyStore = await AcademicStore.findOne({ storeKey: 'default_academic_store' });
    const spoofNotice = (verifyStore.notices || []).find(n => n.id === `not-spoof-${timeTag}`);
    const retiredNoticeIgnored = !spoofNotice;

    const academicSyncPass = t15_noAuth.status === 401 && t15_student.status === 403 && t15_faculty.status === 200 && t15_admin.status === 200 && retiredNoticeIgnored;
    assertTest(academicSyncPass, 'POST /api/academic/sync RBAC & retired notices payload ignored', `fac=${t15_faculty.status}:${t15_faculty.body?.code || t15_faculty.body?.message} adm=${t15_admin.status}`);

    // =========================================================================
    // FP1 Security Hardening Regression Checks (S-2 through S-7)
    // =========================================================================
    console.log('\n--- Running FP1 Faculty Security Hardening Checks ---');

    const stuDivCUser = `charlie_divc_${timeTag}`;
    const facDivAUser = `fac_diva_fp1_${timeTag}`;
    const facDivCUser = `fac_divc_fp1_${timeTag}`;

    await User.updateOne({ username: aliceUser }, {
      $set: {
        semester: '1st Semester',
        division: 'Div A',
        academicYear: activeYear,
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div A', academicYear: activeYear, source: 'admin_verified' }
      }
    });
    await User.updateOne({ username: bobUser }, {
      $set: {
        semester: '1st Semester',
        division: 'Div B',
        academicYear: activeYear,
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div B', academicYear: activeYear, source: 'admin_verified' }
      }
    });
    await User.create([
      {
        id: `id-${stuDivCUser}`, role: 'student', username: stuDivCUser, name: 'Charlie Div C', email: `${stuDivCUser}@test.edu`, passwordHash: hashedPwd,
        division: 'Div C', semester: '1st Semester', courseYear: '1st Year', academicYear: activeYear,
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div C', academicYear: activeYear, source: 'admin_verified' }
      },
      {
        id: `id-${facDivAUser}`,
        role: 'faculty',
        username: facDivAUser,
        name: 'Div A Multi-Subject Faculty',
        email: `${facDivAUser}@test.edu`,
        passwordHash: hashedPwd,
        division: 'Div A',
        subject: 'sub-bca101',
        subjects: ['sub-bca101', 'sub-bca201'],
        subjectDivisions: { 'sub-bca101': 'Div A', 'sub-bca201': 'Div A' },
        facultyAllocations: [
          { academicYear: activeYear, subject: 'sub-bca101', semester: '1st Semester', division: 'Div A' },
          { academicYear: activeYear, subject: 'sub-bca201', semester: '2nd Semester', division: 'Div A' }
        ]
      },
      {
        id: `id-${facDivCUser}`,
        role: 'faculty',
        username: facDivCUser,
        name: 'Div C Dynamic Faculty',
        email: `${facDivCUser}@test.edu`,
        passwordHash: hashedPwd,
        division: 'Div C',
        subject: 'sub-bca101',
        subjects: ['sub-bca101'],
        facultyAllocations: [
          { academicYear: activeYear, subject: 'sub-bca101', semester: '1st Semester', division: 'Div C' }
        ]
      }
    ]);

    const facDivALogin = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: facDivAUser, password: testPassword });
    const facDivCLogin = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: facDivCUser, password: testPassword });
    const facDivAToken = facDivALogin.body?.token;
    const facDivCToken = facDivCLogin.body?.token;

    // Test 16 (S-2): subjectMarksConfig authorization & validation
    const t16_unassigned = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        subjectMarksConfig: { 'sub-bca102': { maxInternal1: 40, maxInternal2: 20 } }
      }
    });
    const t16_malformed = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        subjectMarksConfig: { 'sub-bca101': { maxInternal1: 35, maxInternal2: 20 } }
      }
    });
    const t16_valid = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        subjectMarksConfig: { 'sub-bca101': { maxInternal1: 40, maxInternal2: 20 } }
      }
    });
    assertTest(
      t16_unassigned.status === 403 && t16_malformed.status === 400 && t16_valid.status === 200,
      'S-2: subjectMarksConfig blocks unassigned subjects (403), invalid max marks (400), and permits own subject 20/40 config (200)',
      `unassigned=${t16_unassigned.status}:${t16_unassigned.body?.code || t16_unassigned.body?.message} malformed=${t16_malformed.status}:${t16_malformed.body?.code || t16_malformed.body?.message} valid=${t16_valid.status}:${t16_valid.body?.code || t16_valid.body?.message}`
    );

    // Test 17 (S-3): Server-side marks bounds & final policy enforcement
    const t17_spoofCap = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [aliceUser]: {
            marks: { 'sub-bca101': { internal1: 45, maxInternal1: 100, internal2: 10, maxInternal2: 20, assignment: 8, maxAssignment: 10, academicYear } }
          }
        }
      }
    });
    const t17_negAssign = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [aliceUser]: {
            marks: { 'sub-bca101': { internal1: 25, internal2: 10, assignment: 11, academicYear } }
          }
        }
      }
    });
    const t17_finalMark = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [aliceUser]: {
            marks: { 'sub-bca101': { internal1: 25, final: 60, academicYear } }
          }
        }
      }
    });
    assertTest(
      t17_spoofCap.status === 400 && t17_negAssign.status === 400 && t17_finalMark.status === 400 && t17_finalMark.body?.code === 'FINAL_MARKS_POLICY_UNDEFINED',
      'S-3: CIE bounds reject spoofed maxInternal1 (400), over-max assignment >10 (400), and undefined final mark policy (400)',
      `spoof=${t17_spoofCap.status}:${t17_spoofCap.body?.code} assign=${t17_negAssign.status}:${t17_negAssign.body?.code} final=${t17_finalMark.status}:${t17_finalMark.body?.code}`
    );

    // Test 18 (S-3 null preservation): Missing marks remain null (never fabricated 0)
    const t18_nullMarks = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [aliceUser]: {
            marks: { 'sub-bca101': { internal1: null, internal2: null, assignment: null, academicYear } }
          }
        }
      }
    });
    const storeNullCheck = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const dbNullMark = await Mark.findOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear }).lean();
    const storeMarkEntry = storeNullCheck?.students?.[aliceUser]?.marks?.['sub-bca101'];
    assertTest(
      t18_nullMarks.status === 200 &&
      storeMarkEntry?.internal1 === null && storeMarkEntry?.total === null &&
      dbNullMark?.internal1 === null && dbNullMark?.total === null,
      'S-3: Missing/cleared marks preserve null without fabricating 0 in AcademicStore or Mark collection'
    );

    // Test 19 (S-4 targetDivision): Div A faculty cannot publish assignment to Div B via targetDivision
    const t19_targetDivB = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        assignments: [{
          id: `asgn_crossdiv_${timeTag}`,
          title: 'Cross Division Leak',
          subject: 'sub-bca101',
          semester: '1st Semester',
          division: 'Div A',
          targetDivision: 'Div B',
          student: 'all',
          academicYear
        }]
      }
    });
    const t19_onlyTargetDivB = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        assignments: [{
          id: `asgn_onlytarget_${timeTag}`,
          title: 'Target Div B Only',
          subject: 'sub-bca101',
          semester: '1st Semester',
          targetDivision: 'Div B',
          student: 'all',
          academicYear
        }]
      }
    });
    assertTest(
      t19_targetDivB.status === 403 && t19_onlyTargetDivB.status === 403,
      'S-4: Div A faculty cannot publish assignments targeting Div B via targetDivision (403)'
    );

    // Test 20 (S-5 cross-semester & omitted params): Subject X cannot borrow Subject Y's semester; omitted div/sem cannot bypass
    const t20_borrowSem = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        assignments: [{
          id: `asgn_borrowsem_${timeTag}`,
          title: 'Cross Semester Borrow',
          subject: 'sub-bca101',
          semester: '2nd Semester',
          targetDivision: 'Div A',
          student: 'all',
          academicYear
        }]
      }
    });
    const t20_omitDiv = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        assignments: [{
          id: `asgn_omitdiv_${timeTag}`,
          title: 'Missing Division Bypass',
          subject: 'sub-bca101',
          semester: '1st Semester',
          student: 'all',
          academicYear
        }]
      }
    });
    const t20_omitSem = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: {
        academicYear: activeYear,
        notes: [{
          id: `note_omitsem_${timeTag}`,
          title: 'Missing Semester Bypass',
          subject: 'sub-bca101',
          division: 'Div A',
          academicYear
        }]
      }
    });
    assertTest(
      t20_borrowSem.status === 403 && t20_omitDiv.status === 403 && t20_omitSem.status === 403,
      'S-5: Subject X cannot borrow Subject Y semester (403) and omitted division/semester cannot bypass (403)'
    );

    // Test 21 (S-5 dynamic divisions + S-6 cross-division redaction):
    const t21_divCMarks = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivCToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [stuDivCUser]: {
            marks: { 'sub-bca101': { internal1: 16, internal2: 17, assignment: 9, academicYear } }
          }
        }
      }
    });
    const t21_divCCross = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivCToken}` }, {
      data: {
        academicYear: activeYear,
        students: {
          [aliceUser]: {
            marks: { 'sub-bca101': { internal1: 18, academicYear } }
          }
        }
      }
    });
    const t21_facDivAFetch = await request('GET', '/api/academic/data', { Authorization: `Bearer ${facDivAToken}` });
    const d21 = t21_facDivAFetch.body?.data || {};
    const seesOwnAlice = !!d21.students?.[aliceUser]?.marks?.['sub-bca101'];
    const seesDivCCharlie = !!d21.students?.[stuDivCUser];
    assertTest(
      t21_divCMarks.status === 200 && t21_divCCross.status === 403 && seesOwnAlice && !seesDivCCharlie,
      'S-5/S-6: Dynamic Div C allocation permitted for Div C student, blocked for Div A student (403), and Div C marks redacted from Div A faculty'
    );

    // Test 22 (S-7 timetable whole-document deletion): Faculty blocked (403), Admin permitted (200)
    await Timetable.create({
      division: 'Div A',
      semester: '1st Semester',
      academicYear: activeYear,
      cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const t22_facDelete = await request('DELETE', `/api/timetable?semester=${encodeURIComponent('1st Semester')}&division=${encodeURIComponent('Div A')}&academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    const t22_admDelete = await request('DELETE', `/api/timetable?semester=${encodeURIComponent('1st Semester')}&division=${encodeURIComponent('Div A')}&academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${adminToken}`
    });
    const remainingTt = await Timetable.findOne({ semester: '1st Semester', division: 'Div A', academicYear: activeYear }).lean();
    assertTest(
      t22_facDelete.status === 403 && t22_admDelete.status === 200 && !remainingTt,
      'S-7: Faculty blocked from deleting shared timetable (403) while Admin retains deletion (200)',
      `fac=${t22_facDelete.status}:${t22_facDelete.body?.message} adm=${t22_admDelete.status}:${t22_admDelete.body?.message} rem=${!!remainingTt}`
    );

    // =========================================================================
    // FP2 Scoped Faculty Academic Sync Repair Checks (Replica Set Phase)
    // =========================================================================
    console.log('\n--- Running FP2 Scoped Synchronization Regression Checks (Replica Set) ---');

    // Seed unrelated unversioned historical records and peer faculty marks that MUST NOT block scoped faculty writes
    await AcademicStore.updateOne(
      { storeKey: 'default_academic_store' },
      {
        $push: {
          notices: { id: `hist-notice-${timeTag}`, title: 'Legacy Unversioned Notice', authorRole: 'admin', academicYear: '' },
          assignments: { id: `hist-asgn-${timeTag}`, title: 'Legacy Unversioned Asgn', subject: 'sub-bca102', academicYear: '' }
        },
        $set: {
          [`students.${aliceUser}.marks.math`]: { internal1: 20, internal2: 19, final: 55, total: 94 }
        }
      }
    );

    // Test 23 (FP2-A/B): Scoped marks config & marks save succeed without full ACADEMIC payload, preserve nulls & untouched peer/historical data
    const t23_cfg = await request('PUT', '/api/academic/marks-config', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      maxInternal1: 40,
      maxInternal2: 20,
      academicYear: activeYear
    });
    const t23_marks = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      academicYear: activeYear,
      entries: [
        { studentUsername: aliceUser, internal1: 31, internal2: null, assignment: null }
      ]
    });
    const t23_nullMarks = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      academicYear: activeYear,
      entries: [
        { studentUsername: aliceUser, internal1: null, internal2: null, assignment: null }
      ]
    });
    const store23 = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const dbMark23 = await Mark.findOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: activeYear }).lean();
    const peerMathPreserved = store23?.students?.[aliceUser]?.marks?.math?.internal1 === 20;
    const histNoticePreserved = (store23?.notices || []).some(n => n && n.id === `hist-notice-${timeTag}`);
    assertTest(
      t23_cfg.status === 200 && t23_marks.status === 200 && t23_nullMarks.status === 200 &&
      t23_marks.body?.updatedMarks?.[aliceUser]?.internal1 === 31 &&
      t23_marks.body?.updatedMarks?.[aliceUser]?.internal2 === null &&
      dbMark23?.internal1 === null && dbMark23?.total === null &&
      peerMathPreserved && histNoticePreserved,
      'FP2 Test 23: Scoped marks & config succeed alongside unversioned history, preserve nulls, and keep peer marks untouched'
    );

    // Test 24 (FP2-B): Unauthorized & malformed scoped marks/config writes rejected
    const t24_unauthSub = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca102',
      academicYear: activeYear,
      entries: [{ studentUsername: aliceUser, internal1: 10, internal2: 10, assignment: 8 }]
    });
    const t24_crossDiv = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      academicYear: activeYear,
      entries: [{ studentUsername: bobUser, internal1: 10, internal2: 10, assignment: 8 }]
    });
    const t24_massAssign = await request('PUT', '/api/academic/marks-config', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      maxInternal1: 20,
      maxInternal2: 20,
      role: 'admin'
    });
    const t24_overMax = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      academicYear: activeYear,
      entries: [{ studentUsername: aliceUser, internal1: 45, internal2: 10, assignment: 8 }]
    });
    assertTest(
      t24_unauthSub.status === 403 && t24_crossDiv.status === 403 && t24_massAssign.status === 400 && t24_overMax.status === 400,
      'FP2 Test 24: Scoped marks/config reject unassigned subject (403), cross-division student (403), mass assignment (400), and over-max (400)'
    );

    // Test 25 (FP2-B): Scoped assignments CRUD + cross-division/cross-owner blocks
    const t25_create = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_asgn_${timeTag}`,
      title: 'FP2 Scoped Assignment',
      subject: 'sub-bca101',
      targetDivision: 'Div A',
      semester: '1st Semester',
      due: '2026-11-20',
      students: [aliceUser],
      academicYear: activeYear
    });
    const t25_crossDivTarget = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_asgn_bad_${timeTag}`,
      title: 'Cross Div Target',
      subject: 'sub-bca101',
      targetDivision: 'Div B',
      semester: '1st Semester',
      due: '2026-11-20',
      students: [bobUser],
      academicYear: activeYear
    });
    const t25_crossStuLeak = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_asgn_badstu_${timeTag}`,
      title: 'Div B Student Inside Div A Target',
      subject: 'sub-bca101',
      targetDivision: 'Div A',
      semester: '1st Semester',
      due: '2026-11-20',
      students: [bobUser],
      academicYear: activeYear
    });
    const createdAsgnId = t25_create.body?.assignments?.[0]?.assignmentId || t25_create.body?.assignments?.[0]?.id;
    const t25_peerDel = await request('DELETE', `/api/academic/assignments/${encodeURIComponent(createdAsgnId)}?academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facultyToken}`
    });
    const t25_ownClear = await request('DELETE', `/api/academic/assignments/subject/sub-bca101?division=${encodeURIComponent('Div A')}&academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    const store25 = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const histAsgnStillIntact = (store25?.assignments || []).some(a => a && a.id === `hist-asgn-${timeTag}`);
    assertTest(
      t25_create.status === 200 && t25_crossDivTarget.status === 403 && t25_crossStuLeak.status === 403 &&
      t25_peerDel.status === 403 && t25_ownClear.status === 200 && histAsgnStillIntact,
      'FP2 Test 25: Scoped assignments enforce division/student/authorship isolation and preserve historical assignments on bulk clear'
    );

    // Test 26 (FP2-B): Scoped notes CRUD + cross-authorship/scope blocks
    const t26_create = await request('POST', '/api/academic/notes', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_note_${timeTag}`,
      subject: 'sub-bca101',
      semester: '1st Semester',
      title: 'FP2 Scoped Note',
      division: 'Div A',
      academicYear: activeYear
    });
    const t26_crossDiv = await request('POST', '/api/academic/notes', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_note_bad_${timeTag}`,
      subject: 'sub-bca101',
      semester: '1st Semester',
      title: 'Div B Note Attempt',
      division: 'Div B',
      academicYear: activeYear
    });
    const t26_peerDel = await request('DELETE', `/api/academic/notes/fp2_note_${timeTag}?academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facultyToken}`
    });
    const t26_ownDel = await request('DELETE', `/api/academic/notes/fp2_note_${timeTag}?academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    assertTest(
      t26_create.status === 200 && t26_crossDiv.status === 403 && t26_peerDel.status === 403 && t26_ownDel.status === 200,
      'FP2 Test 26: Scoped notes enforce division & authorship bounds across create and delete'
    );

    // Test 27 (FP2-B): Retired notices endpoints return 410 Gone (FEATURE_RETIRED) across all HTTP methods
    const t27_get = await request('GET', '/api/academic/notices', { Authorization: `Bearer ${facDivAToken}` });
    const t27_post = await request('POST', '/api/academic/notices', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp2_not_${timeTag}`, title: 'FP2 Faculty Notice', text: 'Retired', academicYear: activeYear
    });
    const t27_put = await request('PUT', `/api/academic/notices/fp2_not_${timeTag}`, { Authorization: `Bearer ${facDivAToken}` }, {
      title: 'Retired PUT', academicYear: activeYear
    });
    const t27_patch = await request('PATCH', `/api/academic/notices/fp2_not_${timeTag}`, { Authorization: `Bearer ${facDivAToken}` }, {
      title: 'Retired PATCH', academicYear: activeYear
    });
    const t27_del = await request('DELETE', `/api/academic/notices/fp2_not_${timeTag}?academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    const isRetired410 = (r) => r.status === 410 && r.body?.success === false && r.body?.code === 'FEATURE_RETIRED';
    assertTest(
      isRetired410(t27_get) && isRetired410(t27_post) && isRetired410(t27_put) && isRetired410(t27_patch) && isRetired410(t27_del),
      'FP2 Test 27: Retired /api/academic/notices endpoints return 410 FEATURE_RETIRED for GET/POST/PUT/PATCH/DELETE'
    );

    // Test 28 (FP2-C): Attendance GET/POST/PUT/DELETE/SubjectClear deduplicate retries & isolate divisions
    const t28_post1 = await request('POST', '/api/attendance', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      courseYear: '1st Year',
      date: '01-10-26',
      isoDate: '2026-10-01',
      records: { [aliceUser]: 'P' },
      academicYear: activeYear
    });
    // Repeat exact POST (simulating double-submit/retry) -> must upsert atomically without duplicate Attendance doc
    const t28_post2 = await request('POST', '/api/attendance', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      courseYear: '1st Year',
      date: '01-10-26',
      isoDate: '2026-10-01',
      records: { [aliceUser]: 'A' },
      academicYear: activeYear
    });
    // Admin creates a Div B attendance session for same subject; Div A bulk clear must NOT delete Div B!
    const t28_divBAdmin = await request('POST', '/api/attendance', { Authorization: `Bearer ${adminToken}` }, {
      subject: 'sub-bca101',
      division: 'Div B',
      semester: '1st Semester',
      courseYear: '1st Year',
      date: '01-10-26',
      isoDate: '2026-10-01',
      records: { [bobUser]: 'P' },
      academicYear: activeYear
    });
    const t28_get = await request('GET', `/api/attendance?subject=sub-bca101&academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    const attDivACount = await Attendance.countDocuments({ subject: 'sub-bca101', division: 'Div A', isoDate: '2026-10-01', academicYear: activeYear });
    const t28_facClear = await request('DELETE', `/api/attendance/subject/sub-bca101?academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivAToken}`
    });
    const divBStillExists = await Attendance.findOne({ subject: 'sub-bca101', division: 'Div B', isoDate: '2026-10-01', academicYear: activeYear }).lean();
    assertTest(
      t28_post1.status === 200 && t28_post2.status === 200 && t28_divBAdmin.status === 200 &&
      t28_get.status === 200 && Array.isArray(t28_get.body?.attendance) &&
      t28_get.body.attendance.length === 1 && t28_get.body.attendance[0].division === 'Div A' &&
      attDivACount === 1 && t28_facClear.status === 200 && Boolean(divBStillExists),
      'FP2 Test 28: Attendance GET/POST/clear deduplicate retries, enforce Div A isolation, and preserve Div B sessions'
    );

    // =========================================================================
    // ROUND FP3 TESTS: Timetable AcademicYear Handling, Subject Isolation & Authoritative Faculty View
    // =========================================================================
    // Test 29 (FP3-A): Create and update timetable with server active academicYear; reject missing/invalid/non-active years
    const fp3Days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const fp3Slots = ['09:00-10:00', '10:00-11:00'];
    const fp3CreateRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester',
      division: 'Div A',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const fp3UpdateRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester',
      division: 'Div A',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [
        { dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' },
        { dayIndex: 1, slotIndex: 1, subject: 'sub-bca101' }
      ]
    });
    const fp3SavedDoc = await Timetable.findOne({ semester: '1st Semester', division: 'Div A', academicYear: activeYear }).lean();
    const fp3DocCount = await Timetable.countDocuments({ semester: '1st Semester', division: 'Div A', academicYear: activeYear });

    const upcomingYr = `2097–98`;
    const completedYr = `2021–22`;
    await AcademicYear.create([
      { yearCode: upcomingYr, title: 'Upcoming FP3 Test', startDate: new Date('2097-06-01'), endDate: new Date('2098-05-31'), status: 'upcoming' },
      { yearCode: completedYr, title: 'Completed FP3 Test', startDate: new Date('2021-06-01'), endDate: new Date('2022-05-31'), status: 'completed' }
    ]);
    const fp3MissingYearRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester', division: 'Div A', days: fp3Days, timeSlots: fp3Slots, cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const fp3BogusYearRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester', division: 'Div A', academicYear: '2099-00', days: fp3Days, timeSlots: fp3Slots, cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const fp3UpcomingYearRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester', division: 'Div A', academicYear: upcomingYr, days: fp3Days, timeSlots: fp3Slots, cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const fp3CompletedYearRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${facDivAToken}` }, {
      semester: '1st Semester', division: 'Div A', academicYear: completedYr, days: fp3Days, timeSlots: fp3Slots, cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    // Simulate no active academic year configured on server
    await AcademicYear.updateOne({ yearCode: activeYear }, { $set: { status: 'upcoming' } });
    const fp3NoActiveServerRes = await request('PUT', '/api/timetable', { Authorization: `Bearer ${adminToken}` }, {
      semester: '1st Semester', division: 'Div A', academicYear: activeYear, days: fp3Days, timeSlots: fp3Slots, cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    await AcademicYear.updateOne({ yearCode: activeYear }, { $set: { status: 'active' } });

    assertTest(
      fp3CreateRes.status === 200 && fp3UpdateRes.status === 200 && fp3DocCount === 1 &&
      fp3SavedDoc?.academicYear === activeYear && (fp3SavedDoc?.cells || []).length === 2 &&
      fp3MissingYearRes.status === 400 && fp3MissingYearRes.body?.code === 'ACADEMIC_YEAR_REQUIRED' &&
      fp3BogusYearRes.status === 400 && fp3BogusYearRes.body?.code === 'ACADEMIC_YEAR_NOT_FOUND' &&
      fp3UpcomingYearRes.status === 403 && fp3UpcomingYearRes.body?.code === 'ACADEMIC_YEAR_NOT_ACTIVE' &&
      fp3CompletedYearRes.status === 403 && fp3CompletedYearRes.body?.code === 'ACADEMIC_YEAR_COMPLETED' &&
      fp3NoActiveServerRes.status === 400 && fp3NoActiveServerRes.body?.code === 'ACADEMIC_YEAR_REQUIRED',
      'FP3 Test 29: Timetable create/update enforces authoritative active academicYear & rejects missing/upcoming/completed/bogus years'
    );

    // Test 30 (FP3-B & FP3-C): Java vs Java Lab / Python vs Python Lab / OS vs OST & Division Isolation in faculty-view
    const fp3AdminDivA = await request('PUT', '/api/timetable', { Authorization: `Bearer ${adminToken}` }, {
      semester: '3rd Semester',
      division: 'Div A',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [
        { dayIndex: 0, slotIndex: 0, subject: 'Java' },
        { dayIndex: 0, slotIndex: 1, subject: 'Java Lab' },
        { dayIndex: 1, slotIndex: 0, subject: 'Python' }
      ]
    });
    const fp3AdminDivB = await request('PUT', '/api/timetable', { Authorization: `Bearer ${adminToken}` }, {
      semester: '3rd Semester',
      division: 'Div B',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [
        { dayIndex: 2, slotIndex: 0, subject: 'Java' },
        { dayIndex: 2, slotIndex: 1, subject: 'Java Lab' }
      ]
    });
    const fp3AdminSem4 = await request('PUT', '/api/timetable', { Authorization: `Bearer ${adminToken}` }, {
      semester: '4th Semester',
      division: 'Div A',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [
        { dayIndex: 0, slotIndex: 0, subject: 'Python' },
        { dayIndex: 0, slotIndex: 1, subject: 'Python Lab' },
        { dayIndex: 1, slotIndex: 0, subject: 'OS' },
        { dayIndex: 1, slotIndex: 1, subject: 'OST' }
      ]
    });

    const facSalt = crypto.randomBytes(16);
    const facHash = await new Promise((res, rej) => crypto.scrypt(testPassword, facSalt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(`scrypt$16384$8$1$${facSalt.toString('base64url')}$${k.toString('base64url')}`)));
    const fp3JavaFac = `fac_java_fp3_${timeTag}`;
    const fp3PyFac = `fac_py_fp3_${timeTag}`;
    await User.create([
      {
        id: `id-${fp3JavaFac}`, role: 'faculty', username: fp3JavaFac, name: 'Java Div A Faculty',
        email: `${fp3JavaFac}@test.edu`, passwordHash: facHash, division: 'Div A',
        subject: 'java', subjects: ['java'],
        facultyAllocations: [{ academicYear: activeYear, subject: 'java', semester: '3rd Semester', division: 'Div A' }]
      },
      {
        id: `id-${fp3PyFac}`, role: 'faculty', username: fp3PyFac, name: 'Python & OS Faculty',
        email: `${fp3PyFac}@test.edu`, passwordHash: facHash, division: 'Div A',
        subject: 'python', subjects: ['python', 'os'],
        facultyAllocations: [
          { academicYear: activeYear, subject: 'python', semester: '4th Semester', division: 'Div A' },
          { academicYear: activeYear, subject: 'os', semester: '4th Semester', division: 'Div A' }
        ]
      }
    ]);
    const javaLogin = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: fp3JavaFac, password: testPassword });
    const pyLogin = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: fp3PyFac, password: testPassword });
    const javaToken = javaLogin.body?.token;
    const pyToken = pyLogin.body?.token;

    const javaView = await request('GET', `/api/timetable/faculty-view?academicYear=${encodeURIComponent(activeYear)}`, { Authorization: `Bearer ${javaToken}` });
    const pyView = await request('GET', `/api/timetable/faculty-view?academicYear=${encodeURIComponent(activeYear)}`, { Authorization: `Bearer ${pyToken}` });
    const unauthSemGet = await request('GET', `/api/timetable?semester=3rd%20Semester&division=Div%20B&academicYear=${encodeURIComponent(activeYear)}`, { Authorization: `Bearer ${javaToken}` });
    const crossFacCellSave = await request('PUT', '/api/timetable', { Authorization: `Bearer ${javaToken}` }, {
      semester: '3rd Semester',
      division: 'Div A',
      academicYear: activeYear,
      days: fp3Days,
      timeSlots: fp3Slots,
      cells: [
        { dayIndex: 0, slotIndex: 0, subject: 'Java' },
        { dayIndex: 0, slotIndex: 1, subject: 'Python' } // Overwriting another faculty's cell -> 403
      ]
    });

    const javaItems = javaView.body?.facultyView || [];
    const pyItems = pyView.body?.facultyView || [];
    const javaHasOnlyJavaDivA = javaItems.length === 1 && javaItems[0].subject === 'Java' &&
      javaItems[0].divisions?.length === 1 && javaItems[0].divisions[0] === 'Div A';
    const pyNoLabNoOst = pyItems.length === 2 &&
      pyItems.some(x => x.subject === 'Python' && x.semester === '4th Semester') &&
      pyItems.some(x => x.subject === 'OS' && x.semester === '4th Semester') &&
      !pyItems.some(x => x.subject === 'Python Lab' || x.subject === 'OST' || x.semester === '3rd Semester');

    assertTest(
      fp3AdminDivA.status === 200 && fp3AdminDivB.status === 200 && fp3AdminSem4.status === 200 &&
      javaView.status === 200 && pyView.status === 200 &&
      javaHasOnlyJavaDivA && pyNoLabNoOst &&
      unauthSemGet.status === 403 && crossFacCellSave.status === 403,
      'FP3 Test 30: Faculty timetable view strictly isolates Java vs Java Lab, Python vs Python Lab, OS vs OST, Div A vs Div B, and blocks unauthorized cell/semester mutations'
    );

    // =========================================================================
    // ROUND FP4 TESTS: Notice Targeting, Push Scoping, Attachments, Null Marks & Year Consistency
    // =========================================================================
    const stuSem3User = `fp4_sem3_${timeTag}`;
    await User.create({
      id: `id-${stuSem3User}`, role: 'student', username: stuSem3User, name: 'Sem3 Student',
      email: `${stuSem3User}@test.edu`, passwordHash: hashedPwd, division: 'Div A', semester: '3rd Semester', courseYear: '2nd Year', academicYear: activeYear,
      placementState: 'aligned',
      officialPlacement: { courseYear: '2nd Year', semester: '3rd Semester', division: 'Div A', academicYear: activeYear, source: 'admin_verified' }
    });
    const stuSem3Login = await request('POST', '/api/auth/login', {}, { role: 'student', username: stuSem3User, password: testPassword });
    const stuSem3Token = stuSem3Login.body?.token;

    // FP4 Test 31 (Retired Notices API & Data Redaction): Notice publish attempts return 410 FEATURE_RETIRED and student feeds return empty notices array
    const fp4_notFac = await request('POST', '/api/academic/notices', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp4_not_diva_${timeTag}`,
      title: 'FP4 Div A Sem 1 Notice',
      text: 'Retired',
      target: 'student',
      targetDivision: 'Div A',
      targetSemester: '1st Semester',
      subject: 'sub-bca101',
      academicYear: activeYear
    });
    const fp4_notAdminAll = await request('POST', '/api/academic/notices', { Authorization: `Bearer ${adminToken}` }, {
      id: `fp4_adm_all_${timeTag}`,
      title: 'Admin Campus Broadcast',
      text: 'Retired',
      target: 'all',
      academicYear: activeYear
    });
    const aliceData31 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${aliceToken}` });
    const bobData31 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${bobToken}` });
    const sem3Data31 = await request('GET', '/api/academic/data', { Authorization: `Bearer ${stuSem3Token}` });
    const aNotices = aliceData31.body?.data?.notices || [];
    const bNotices = bobData31.body?.data?.notices || [];
    const s3Notices = sem3Data31.body?.data?.notices || [];

    assertTest(
      isRetired410(fp4_notFac) &&
      isRetired410(fp4_notAdminAll) &&
      aNotices.length === 0 &&
      bNotices.length === 0 &&
      s3Notices.length === 0,
      'FP4 Test 31: Retired notice publish returns 410 FEATURE_RETIRED for faculty & admin, and GET /api/academic/data returns empty notices for all students'
    );

    // FP4 Test 32 (H-3 & M-5 Push Notification Parity): Notice push recipients match division/semester; all-null & repeat marks send zero pushes
    const webpush = require('web-push');
    const pushService = require('../services/pushNotificationService');
    const PushSubscription = require('../models/PushSubscription');
    const origSetVapid = webpush.setVapidDetails;
    const origSendNotif = webpush.sendNotification;
    const origPubVapid = process.env.VAPID_PUBLIC_KEY;
    const origPrivVapid = process.env.VAPID_PRIVATE_KEY;
    const sentPushTargets = [];
    const ephemeralVapid = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = ephemeralVapid.publicKey;
    process.env.VAPID_PRIVATE_KEY = ephemeralVapid.privateKey;
    webpush.sendNotification = async (cfg, payloadStr) => {
      sentPushTargets.push({ endpoint: cfg.endpoint, payload: JSON.parse(payloadStr) });
      return { statusCode: 201 };
    };
    await PushSubscription.create([
      { userId: `id-${aliceUser}`, username: aliceUser, role: 'student', endpoint: `https://push.test/alice_${timeTag}`, keys: { p256dh: 'k1', auth: 'a1' } },
      { userId: `id-${bobUser}`, username: bobUser, role: 'student', endpoint: `https://push.test/bob_${timeTag}`, keys: { p256dh: 'k2', auth: 'a2' } },
      { userId: `id-${stuSem3User}`, username: stuSem3User, role: 'student', endpoint: `https://push.test/sem3_${timeTag}`, keys: { p256dh: 'k3', auth: 'a3' } },
      { userId: `id-${facDivAUser}`, username: facDivAUser, role: 'faculty', endpoint: `https://push.test/fac_${timeTag}`, keys: { p256dh: 'k4', auth: 'a4' } }
    ]);

    try {
      const notifyNoticeRetired = typeof pushService.notifyNotice === 'undefined';

      // M-5: All-null marks generate 0 pushes; mixed marks generate 1 push; identical re-save generates 0 duplicates
      const nullMarks = { internal1: null, internal2: null, assignment: null, total: null, academicYear: activeYear };
      await pushService.notifyMarks({ studentUsername: aliceUser, subject: 'sub-bca101', mark: nullMarks, prevMark: null });
      const nullMarkPushes = sentPushTargets.filter(x => x.payload.type === 'marks').length;

      const mixedMarks = { internal1: 16, internal2: null, assignment: 8, total: 24, academicYear: activeYear };
      await pushService.notifyMarks({ studentUsername: aliceUser, subject: 'sub-bca101', mark: mixedMarks, prevMark: nullMarks });
      await pushService.notifyMarks({ studentUsername: aliceUser, subject: 'sub-bca101', mark: mixedMarks, prevMark: mixedMarks });
      const mixedMarkPushes = sentPushTargets.filter(x => x.payload.type === 'marks');

      assertTest(
        notifyNoticeRetired &&
        nullMarkPushes === 0 &&
        mixedMarkPushes.length === 1 && mixedMarkPushes[0].endpoint.endsWith(`/alice_${timeTag}`),
        'FP4 Test 32: notifyNotice is retired while shared marks push notifications block all-null alerts and prevent duplicate alerts'
      );
    } finally {
      webpush.setVapidDetails = origSetVapid;
      webpush.sendNotification = origSendNotif;
      if (origPubVapid === undefined) delete process.env.VAPID_PUBLIC_KEY; else process.env.VAPID_PUBLIC_KEY = origPubVapid;
      if (origPrivVapid === undefined) delete process.env.VAPID_PRIVATE_KEY; else process.env.VAPID_PRIVATE_KEY = origPrivVapid;
      await PushSubscription.deleteMany({ endpoint: { $regex: String(timeTag) } });
    }

    // FP4 Test 33 (M-3 Attachments): Unsupported & spoofed attachments rejected clearly (400 INVALID_ATTACHMENT); valid PNG stored & notice attachments isolated
    const validPngData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const spoofedPdfData = 'data:application/pdf;base64,SGVsbG8gd29ybGQ='; // "Hello world" without %PDF- magic bytes
    const unsupportedTxtData = 'data:text/plain;base64,SGVsbG8gd29ybGQ=';

    const badAsgnAtt = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivAToken}` }, {
      title: 'Spoofed Attachment Asgn', subject: 'sub-bca101', targetDivision: 'Div A', semester: '1st Semester', due: '2026-11-30',
      students: [aliceUser], fileName: 'spoof.pdf', fileData: spoofedPdfData, academicYear: activeYear
    });
    const badNoteAtt = await request('POST', '/api/academic/notes', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101', semester: '1st Semester', division: 'Div A', title: 'Txt Note',
      fileName: 'notes.txt', fileData: unsupportedTxtData, academicYear: activeYear
    });
    const retiredNoticeAtt = await request('POST', '/api/academic/notices', { Authorization: `Bearer ${facDivAToken}` }, {
      title: 'Retired Notice File', text: 'Retired', target: 'student', targetDivision: 'Div A', targetSemester: '1st Semester',
      fileName: 'notice.png', fileData: validPngData, academicYear: activeYear
    });
    const goodNoteAtt = await request('POST', '/api/academic/notes', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp4_note_att_${timeTag}`, subject: 'sub-bca101', semester: '1st Semester', division: 'Div A',
      title: 'Div A PNG Note', fileName: 'note.png', fileData: validPngData, academicYear: activeYear
    });
    const noteAttUrl = goodNoteAtt.body?.note?.fileData || '';
    const aliceAttDl = await request('GET', noteAttUrl, { Authorization: `Bearer ${aliceToken}` });
    const bobAttDl = await request('GET', noteAttUrl, { Authorization: `Bearer ${bobToken}` });

    assertTest(
      badAsgnAtt.status === 400 && badAsgnAtt.body?.code === 'INVALID_ATTACHMENT' &&
      badNoteAtt.status === 400 && badNoteAtt.body?.code === 'INVALID_ATTACHMENT' &&
      isRetired410(retiredNoticeAtt) &&
      goodNoteAtt.status === 200 && noteAttUrl.startsWith('/api/academic/attachments/') &&
      aliceAttDl.status === 200 && bobAttDl.status === 403,
      'FP4 Test 33: Unsupported/spoofed attachments return 400 INVALID_ATTACHMENT, retired notices return 410, and note attachments enforce disk storage & division access'
    );

    // FP4 Test 34 (M-4 Assignment/Notes Targeting & Scoped Clear-All): Div C dynamic targeting & clear isolation
    const divCAsgnOmitDiv = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivCToken}` }, {
      title: 'Missing Div Bypass', subject: 'sub-bca101', semester: '1st Semester', due: '2026-11-30', students: ['all'], academicYear: activeYear
    });
    const divCAsgnOk = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivCToken}` }, {
      id: `fp4_divc_asgn_${timeTag}`, title: 'Div C Valid Homework', subject: 'sub-bca101', targetDivision: 'Div C',
      semester: '1st Semester', due: '2026-11-30', students: [stuDivCUser], academicYear: activeYear
    });
    const divCNoteOk = await request('POST', '/api/academic/notes', { Authorization: `Bearer ${facDivCToken}` }, {
      id: `fp4_divc_note_${timeTag}`, subject: 'sub-bca101', semester: '1st Semester', division: 'Div C',
      title: 'Div C Valid Notes', academicYear: activeYear
    });
    // Ensure clear-all on Div C removes Div C record without removing Div A assignment created by facDivA
    const divAAsgnBeforeClear = await request('POST', '/api/academic/assignments', { Authorization: `Bearer ${facDivAToken}` }, {
      id: `fp4_diva_keep_${timeTag}`, title: 'Div A Keep Homework', subject: 'sub-bca101', targetDivision: 'Div A',
      semester: '1st Semester', due: '2026-11-30', students: [aliceUser], academicYear: activeYear
    });
    const clearDivCRes = await request('DELETE', `/api/academic/assignments/subject/sub-bca101?division=Div%20C&academicYear=${encodeURIComponent(activeYear)}`, {
      Authorization: `Bearer ${facDivCToken}`
    });
    const divAStillPresent = await Assignment.findOne({ id: `fp4_diva_keep_${timeTag}_${aliceUser}`, academicYear: activeYear }).lean()
      || await Assignment.findOne({ title: 'Div A Keep Homework', targetDivision: 'Div A', academicYear: activeYear }).lean();
    const divCCleared = !(await Assignment.findOne({ title: 'Div C Valid Homework', targetDivision: 'Div C', academicYear: activeYear }).lean());

    assertTest(
      divCAsgnOmitDiv.status === 403 && divCAsgnOk.status === 200 && divCNoteOk.status === 200 &&
      divAAsgnBeforeClear.status === 200 && clearDivCRes.status === 200 &&
      Array.isArray(clearDivCRes.body?.deletedIds) && clearDivCRes.body.deletedIds.length >= 1 &&
      Boolean(divAStillPresent) && divCCleared,
      'FP4 Test 34: Assignments/notes honor dynamic division allocations, block omitted-division bypass (403), and scope clear-all exclusively to authorized targets'
    );

    // FP4 Test 35 (M-6 Attendance Year Scoping & Mixed/All-Null Mark DB Check):
    await User.updateOne({ username: aliceUser }, { $set: { academicYear: activeYear } });
    await AcademicStore.findOneAndUpdate(
      { storeKey: 'default_academic_store' },
      {
        $push: {
          dailyAttendance: {
            id: `hist_att_2024_${timeTag}`,
            subject: 'sub-bca101',
            division: 'Div A',
            semester: '1st Semester',
            courseYear: '1st Year',
            academicYear: '2024–25',
            date: '01-08-24',
            isoDate: '2024-08-01',
            records: { [aliceUser]: 'A' }
          }
        }
      }
    );
    const activeAttSave = await request('POST', '/api/attendance', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101', division: 'Div A', semester: '1st Semester', courseYear: '1st Year',
      date: '05-11-26', isoDate: '2026-11-05', records: { [aliceUser]: 'P' }, academicYear: activeYear
    });
    const storeAfterYearAgg = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const alicePctInActiveYear = storeAfterYearAgg?.students?.[aliceUser]?.attendance?.['sub-bca101'];

    // Also verify all-null + mixed marks persistence in Mark collection via scoped endpoint
    const mixedMarksSave = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101', division: 'Div A', semester: '1st Semester', academicYear: activeYear,
      entries: [{ studentUsername: aliceUser, internal1: 18, internal2: null, assignment: 9 }]
    });
    const dbMixedMark = await Mark.findOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: activeYear }).lean();

    const scriptSrcFp4 = require('fs').readFileSync(require('path').join(__dirname, '../public/script.js'), 'utf8');
    const clientFp4Parity =
      scriptSrcFp4.includes('getActiveFacultyAllocationsForYear') &&
      scriptSrcFp4.includes('countDistinctAssignments') &&
      scriptSrcFp4.includes('id="notesDivision"') &&
      scriptSrcFp4.includes('id="assignmentTargetDivision"') &&
      scriptSrcFp4.includes('CLIENT_SUPPORTED_ATTACHMENT_ACCEPT') &&
      !scriptSrcFp4.includes('|| "2nd Year"');

    assertTest(
      activeAttSave.status === 200 && alicePctInActiveYear === 100 &&
      mixedMarksSave.status === 200 && dbMixedMark?.internal1 === 18 && dbMixedMark?.internal2 === null &&
      dbMixedMark?.assignment === 9 && dbMixedMark?.total === 27 && clientFp4Parity,
      'FP4 Test 35: Attendance overall percentage scopes strictly to active academicYear, mixed null marks preserve components, and client parity helpers exist',
      `att=${activeAttSave.status} pct=${alicePctInActiveYear} mStatus=${mixedMarksSave.status} db=${JSON.stringify({ i1: dbMixedMark?.internal1, i2: dbMixedMark?.internal2, asgn: dbMixedMark?.assignment, tot: dbMixedMark?.total })} parity=${clientFp4Parity}`
    );

    // Phase 2 ADI-08: Faculty attachment download scoping (owner & admin 200; cross-division faculty facDivC 403)
    const facOwnerAttDl = await request('GET', noteAttUrl, { Authorization: `Bearer ${facDivAToken}` });
    const facCrossDivAttDl = await request('GET', noteAttUrl, { Authorization: `Bearer ${facDivCToken}` });
    const admAttDl = await request('GET', noteAttUrl, { Authorization: `Bearer ${adminToken}` });
    assertTest(
      facOwnerAttDl.status === 200 && facCrossDivAttDl.status === 403 && admAttDl.status === 200,
      'Phase 2 ADI-08: Faculty attachment downloads are strictly scoped (owner=200, cross-division faculty=403, admin=200)',
      `owner=${facOwnerAttDl.status} crossDiv=${facCrossDivAttDl.status} adm=${admAttDl.status}`
    );

    // Phase 2 ADI-01 & ADI-07: Cross-year marks overwrite preserves prior-year mark in MongoDB Mark & filters GET /api/academic/data
    const priorMarkStore = await AcademicStore.findOne({ storeKey: 'default_academic_store' });
    priorMarkStore.students[aliceUser] = {
      ...(priorMarkStore.students[aliceUser] || {}),
      marks: {
        ...(priorMarkStore.students[aliceUser]?.marks || {}),
        'sub-bca101': { internal1: 14, internal2: 15, assignment: 8, total: 37, academicYear: '2025-26' }
      }
    };
    priorMarkStore.markModified('students');
    await priorMarkStore.save();
    await Mark.deleteOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: activeYear });
    await Mark.deleteOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: '2025-26' });

    const saveCurYearMark = await request('PUT', '/api/academic/marks', { Authorization: `Bearer ${facDivAToken}` }, {
      subject: 'sub-bca101', division: 'Div A', semester: '1st Semester', academicYear: activeYear,
      entries: [{ studentUsername: aliceUser, internal1: 19, internal2: 20, assignment: 10 }]
    });
    const prevYrDbMark = await Mark.findOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: '2025-26' }).lean();
    const curYrDbMark = await Mark.findOne({ studentUsername: aliceUser, subject: 'sub-bca101', academicYear: activeYear }).lean();
    const aliceActiveData = await request('GET', '/api/academic/data', { Authorization: `Bearer ${aliceToken}` });
    const aliceCurMark = aliceActiveData.body?.data?.students?.[aliceUser]?.marks?.['sub-bca101'];
    assertTest(
      saveCurYearMark.status === 200 &&
      prevYrDbMark?.total === 37 &&
      curYrDbMark?.total === 49 &&
      aliceCurMark?.total === 49 && aliceCurMark?.academicYear === activeYear,
      'Phase 2 ADI-01/07: Cross-year marks update archives prior-year mark in Mark collection and scopes student read to active year',
      `save=${saveCurYearMark.status} prev=${prevYrDbMark?.total} cur=${curYrDbMark?.total} read=${JSON.stringify(aliceCurMark)}`
    );

    // Phase 2 ADI-02, ADI-09 & ADI-10: Registration admission ledger, status __v bump + ledger, and division cascade officialPlacement sync
    await request('POST', '/api/academic/divisions/cascade', { Authorization: `Bearer ${adminToken}` }, {
      action: 'add',
      courseYear: '1st Year',
      newDivision: 'Div T',
      academicYear: activeYear
    });
    const p2StuName = `p2_stu_${timeTag}`;
    const p2RegRes = await request('POST', '/api/users', {}, {
      role: 'student',
      name: 'Phase Two Student',
      username: p2StuName,
      password: 'Password@123',
      email: `${p2StuName}@test.edu`,
      division: 'Div T',
      semester: '1st Semester',
      courseYear: '1st Year',
      course: 'Bachelor of Computer Applications (BCA)',
      languageChoice: 'Kannada',
      mathChoice: 'Mathematics'
    });
    const p2StuDoc0 = await User.findOne({ username: p2StuName }).lean();
    const p2AdmLedger = p2StuDoc0
      ? await StudentLifecycleLedger.findOne({ studentId: p2StuDoc0.id, eventType: 'admission' }).lean()
      : null;

    const p2RenameRes = await request('POST', '/api/academic/divisions/cascade', { Authorization: `Bearer ${adminToken}` }, {
      action: 'rename',
      courseYear: '1st Year',
      oldDivision: 'Div T',
      newDivision: 'Div Z',
      academicYear: activeYear
    });
    const p2StuAfterRen = await User.findOne({ username: p2StuName }).lean();
    const p2RenLedger = p2StuDoc0
      ? await StudentLifecycleLedger.findOne({ studentId: p2StuDoc0.id, eventType: 'placement_reconciliation' }).lean()
      : null;

    const p2DelRes = await request('POST', '/api/academic/divisions/cascade', { Authorization: `Bearer ${adminToken}` }, {
      action: 'delete',
      courseYear: '1st Year',
      oldDivision: 'Div Z',
      fallbackDivision: 'Div A',
      academicYear: activeYear
    });
    const p2StuAfterDel = await User.findOne({ username: p2StuName }).lean();

    const p2StatusVBefore = p2StuAfterDel?.__v || 0;
    const p2SuspendRes = await request('PATCH', `/api/users/student/${p2StuName}/status`, { Authorization: `Bearer ${adminToken}` }, {
      toStatus: 'suspended',
      reason: 'Phase 2 ledger atomicity check'
    });
    const p2StuAfterSuspend = await User.findOne({ username: p2StuName }).lean();
    const p2SuspLedger = p2StuDoc0
      ? await StudentLifecycleLedger.findOne({ studentId: p2StuDoc0.id, eventType: 'suspension' }).lean()
      : null;

    assertTest(
      p2RegRes.status === 201 && Boolean(p2AdmLedger) &&
      p2RenameRes.status === 200 && p2StuAfterRen?.division === 'Div Z' &&
      p2StuAfterRen?.officialPlacement?.division === 'Div Z' && p2StuAfterRen?.placementState === 'aligned' && Boolean(p2RenLedger) &&
      p2DelRes.status === 200 && p2StuAfterDel?.division === 'Div A' &&
      p2StuAfterDel?.officialPlacement?.division === 'Div A' && p2StuAfterDel?.placementState === 'aligned' &&
      p2SuspendRes.status === 200 && (p2StuAfterSuspend?.__v || 0) === p2StatusVBefore + 1 && Boolean(p2SuspLedger),
      'Phase 2 ADI-02/09/10: Admission ledger atomic, division rename/delete sync officialPlacement+ledger, and status transition bumps __v+ledger',
      `reg=${p2RegRes.status} admL=${!!p2AdmLedger} ren=${p2RenameRes.status}:${p2StuAfterRen?.division}/${p2StuAfterRen?.officialPlacement?.division}/${p2StuAfterRen?.placementState} renL=${!!p2RenLedger} del=${p2DelRes.status}:${p2StuAfterDel?.division}/${p2StuAfterDel?.officialPlacement?.division} susp=${p2SuspendRes.status} v=${p2StatusVBefore}->${p2StuAfterSuspend?.__v} suspL=${!!p2SuspLedger}`
    );

    await User.deleteOne({ username: p2StuName });
    if (p2StuDoc0?.id) {
      await StudentLifecycleLedger.collection.deleteMany({ studentId: p2StuDoc0.id });
    }

    // Step 2F-B: Authentication-first 6 MiB JSON parser & preserved 5 MiB serialized-payload guard on POST /api/academic/sync
    const syncUnauthBig = await request('POST', '/api/academic/sync', {}, {
      data: { academicYear: activeYear, pad: 'X'.repeat(5.5 * 1024 * 1024) }
    });
    assertTest(
      syncUnauthBig.status === 401,
      `Step 2F-B: Unauthenticated >5 MiB sync rejected 401 before 6 MiB parser (got ${syncUnauthBig.status})`
    );

    const syncStuBig = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${aliceToken}` }, {
      data: { academicYear: activeYear, pad: 'X'.repeat(5.5 * 1024 * 1024) }
    });
    assertTest(
      syncStuBig.status === 403,
      `Step 2F-B: Unauthorized student >5 MiB sync rejected 403 before 6 MiB parser (got ${syncStuBig.status})`
    );

    const syncFacValid = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${facDivAToken}` }, {
      data: { academicYear: activeYear, students: {} }
    });
    assertTest(
      syncFacValid.status === 200,
      `Step 2F-B: Authenticated faculty valid sync passes auth-first parser & reaches handler (got ${syncFacValid.status})`
    );

    const syncAdmValid = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${adminToken}` }, {
      data: { academicYear: activeYear, students: {} }
    });
    assertTest(
      syncAdmValid.status === 200,
      `Step 2F-B: Authenticated admin valid sync preserves expected behavior (got ${syncAdmValid.status})`
    );

    const syncParser413 = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${adminToken}` }, {
      data: { academicYear: activeYear, pad: 'Y'.repeat(6 * 1024 * 1024 + 2048) }
    });
    assertTest(
      syncParser413.status === 413 && syncParser413.body?.success === false && String(syncParser413.body?.message || '').includes('6MB'),
      `Step 2F-B: Authenticated >6 MiB sync returns structured 413 from route parser (got ${syncParser413.status})`
    );

    const syncGuard413 = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${adminToken}` }, {
      data: { academicYear: activeYear, pad: 'Z'.repeat(5 * 1024 * 1024 + 128) }
    });
    assertTest(
      syncGuard413.status === 413 && syncGuard413.body?.success === false && String(syncGuard413.body?.message || '').includes('5MB'),
      `Step 2F-B: Payload within 6 MiB parser but >5 MiB serialized guard rejected with 5MB 413 (got ${syncGuard413.status})`
    );

    // Exact 5 MiB serialized payload boundary (must pass 6 MiB parser and 5 MiB guard; fails harmlessly at 400 unexpected structure, not 413)
    const exactBase = { academicYear: activeYear, students: {}, pad: '' };
    const exactBaseBytes = Buffer.byteLength(JSON.stringify(exactBase), 'utf8');
    exactBase.pad = 'P'.repeat(5 * 1024 * 1024 - exactBaseBytes);
    assertTest(
      Buffer.byteLength(JSON.stringify(exactBase), 'utf8') === 5 * 1024 * 1024,
      'Step 2F-B: Exact 5 MiB serialized sync boundary fixture constructed'
    );
    const syncExact5m = await request('POST', '/api/academic/sync', { Authorization: `Bearer ${adminToken}` }, { data: exactBase });
    assertTest(
      syncExact5m.status !== 413 && syncExact5m.status !== 401 && syncExact5m.status !== 403,
      `Step 2F-B: Exact 5 MiB serialized sync passes both 6 MiB parser and 5 MiB guard (got ${syncExact5m.status})`
    );

    // Step 2G-A: Academic-Year API Error Sanitization & Request-Body Hardening (all 6 mutation routes)
    // Run stubbed-error HTTP tests against an in-process server instance so stubs intercept the real Express route handlers
    const prevSkipEnv = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const prevUriEnv = process.env.MONGODB_URI;
    const prevSecEnv = process.env.SESSION_SECRET;
    process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
    process.env.MONGODB_URI = mongoUri;
    process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    const inProcApp = require('../server.js');
    const inProcServer = http.createServer(inProcApp);
    await new Promise(resolve => inProcServer.listen(0, '127.0.0.1', resolve));
    const inProcPort = inProcServer.address().port;
    const requestInProc = (method, reqPath, headers = {}, body = null) => new Promise((resolve, reject) => {
      const payload = body === null ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
      const req = http.request({
        host: '127.0.0.1',
        port: inProcPort,
        path: reqPath,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers
        }
      }, res => {
        let raw = '';
        res.on('data', c => raw += c);
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(raw); } catch (_) { parsed = raw; }
          resolve({ status: res.statusCode, body: parsed });
        });
      });
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
    const inProcLogin = await requestInProc('POST', '/api/auth/login', {}, {
      role: 'admin', username: adminUser, password: testPassword
    });
    const inProcAdminToken = inProcLogin.body?.token;
    if (inProcLogin.status !== 200 || !inProcAdminToken) {
      throw new Error(`In-process admin login failed (status ${inProcLogin.status}): ${JSON.stringify(inProcLogin.body)}`);
    }

    const ayService = require('../services/academicYearService');
    const leakedDbText = 'E11000 duplicate key error collection: CampusSphere.academicyears index: yearCode_1 dup key: { yearCode: "2099-00" }';
    const leakedTopoText = 'MongoNetworkError: failed to connect to server mongo-prod-01.internal:27017 on first connect';
    const leakedValText = 'AcademicYear validation failed: semesterConfiguration.0.status: `bad` is not a valid enum value for path `status`.';
    const leakedCastText = 'Cast to ObjectId failed for value "bad-id" (type string) at path "_id" for model "AcademicYear"';
    const leakedTypeText = 'Cannot read properties of undefined (reading "internalSecretField")';

    const ayMethods = [
      { method: 'createAcademicYear', http: 'POST', path: '/api/academic-years', body: { yearCode: '2090-91', startDate: '2090-06-01', endDate: '2091-05-31' } },
      { method: 'updateAcademicYear', http: 'PATCH', path: '/api/academic-years/2090-91', body: { title: 'Updated' } },
      { method: 'updateSemesterConfiguration', http: 'PATCH', path: '/api/academic-years/2090-91/semesters', body: { semesterConfiguration: [] } },
      { method: 'activateAcademicYear', http: 'PATCH', path: '/api/academic-years/2090-91/activate', body: {} },
      { method: 'completeAcademicYear', http: 'PATCH', path: '/api/academic-years/2090-91/complete', body: { intentionalDeactivation: true } },
      { method: 'archiveAcademicYear', http: 'PATCH', path: '/api/academic-years/2090-91/archive', body: {} }
    ];

    const leakTerms = ['academicyears', 'yearCode_1', 'mongo-prod-01', '27017', 'semesterConfiguration.0.status', 'path "_id"', 'internalSecretField', 'AcademicStore.activeAcademicYear'];
    const hasLeak = (bodyObj) => leakTerms.some(t => JSON.stringify(bodyObj || {}).includes(t));

    // 1. All 6 routes sanitize unexpected internal exceptions -> HTTP 500
    let allSixSanitized500 = true;
    const sixDetails = [];
    const savedAyFns = {};
    for (const cfg of ayMethods) savedAyFns[cfg.method] = ayService[cfg.method];
    try {
      for (const cfg of ayMethods) {
        ayService[cfg.method] = async () => { throw new Error('Internal failure on AcademicStore.activeAcademicYear'); };
        const r = await requestInProc(cfg.http, cfg.path, { Authorization: `Bearer ${inProcAdminToken}` }, cfg.body);
        sixDetails.push(`${cfg.http} ${cfg.path}=${r.status}:${JSON.stringify(r.body)}`);
        if (r.status !== 500 || hasLeak(r.body)) allSixSanitized500 = false;
        ayService[cfg.method] = savedAyFns[cfg.method];
      }
      assertTest(allSixSanitized500, 'Step 2G-A: All 6 /api/academic-years mutation routes return generic 500 on unexpected exceptions', sixDetails.join(' | '));

      // 2. Mongoose ValidationError & CastError -> safe 400 without schema paths
      ayService.createAcademicYear = async () => { const e = new Error(leakedValText); e.name = 'ValidationError'; throw e; };
      const valRes = await requestInProc('POST', '/api/academic-years', { Authorization: `Bearer ${inProcAdminToken}` }, ayMethods[0].body);
      ayService.updateAcademicYear = async () => { const e = new Error(leakedCastText); e.name = 'CastError'; throw e; };
      const castRes = await requestInProc('PATCH', '/api/academic-years/bad', { Authorization: `Bearer ${inProcAdminToken}` }, ayMethods[1].body);
      assertTest(
        valRes.status === 400 && !hasLeak(valRes.body) && castRes.status === 400 && !hasLeak(castRes.body),
        'Step 2G-A: Mongoose ValidationError and CastError sanitized to safe 400 without schema paths',
        `val=${valRes.status}:${JSON.stringify(valRes.body)} cast=${castRes.status}:${JSON.stringify(castRes.body)}`
      );

      // 3. MongoDB duplicate-key (11000 & non-operational LIFECYCLE_CONFLICT) -> safe 409 without collection/index names
      ayService.createAcademicYear = async () => { const e = new Error(leakedDbText); e.code = 11000; throw e; };
      const dupCreateRes = await requestInProc('POST', '/api/academic-years', { Authorization: `Bearer ${inProcAdminToken}` }, ayMethods[0].body);
      ayService.activateAcademicYear = async () => { const e = new Error(leakedDbText); e.code = 'LIFECYCLE_CONFLICT'; e.status = 409; throw e; };
      const dupActRes = await requestInProc('PATCH', '/api/academic-years/2090-91/activate', { Authorization: `Bearer ${inProcAdminToken}` }, {});
      assertTest(
        dupCreateRes.status === 409 && !hasLeak(dupCreateRes.body) &&
        dupActRes.status === 409 && dupActRes.body?.code === 'LIFECYCLE_CONFLICT' && !hasLeak(dupActRes.body),
        'Step 2G-A: MongoDB E11000 duplicate-key and non-operational LIFECYCLE_CONFLICT sanitized to safe 409',
        `dupCreate=${dupCreateRes.status}:${JSON.stringify(dupCreateRes.body)} dupAct=${dupActRes.status}:${JSON.stringify(dupActRes.body)}`
      );

      // 4. MongoDB connectivity error -> safe 503 without host/topology details
      ayService.updateSemesterConfiguration = async () => { const e = new Error(leakedTopoText); e.name = 'MongoNetworkError'; throw e; };
      const netRes = await requestInProc('PATCH', '/api/academic-years/2090-91/semesters', { Authorization: `Bearer ${inProcAdminToken}` }, ayMethods[2].body);
      assertTest(
        netRes.status === 503 && netRes.body?.code === 'SERVICE_UNAVAILABLE' && !hasLeak(netRes.body),
        'Step 2G-A: MongoDB connectivity error sanitized to safe 503 without host/topology details',
        `net=${netRes.status}:${JSON.stringify(netRes.body)}`
      );

      // 5. Unexpected TypeError -> safe 500 without raw V8 message
      ayService.archiveAcademicYear = async () => { throw new TypeError(leakedTypeText); };
      const typeRes = await requestInProc('PATCH', '/api/academic-years/2090-91/archive', { Authorization: `Bearer ${inProcAdminToken}` }, {});
      assertTest(
        typeRes.status === 500 && !hasLeak(typeRes.body),
        'Step 2G-A: Unexpected TypeError sanitized to safe 500 without internal details',
        `type=${typeRes.status}:${JSON.stringify(typeRes.body)}`
      );

      // Step 2G-I Finding B: POST /api/academic/sync safe error classification
      const origSyncGuard = ayService.runWithYearMutationGuard;
      const syncLeakTerms = ['academicstores', 'secret-sync-db', '27017', 'FORGED_SYNC_CODE', 'forged_sync_secret', 'raw_tx_secret', 'EACCES', 'raw_sync_crash'];
      const hasSyncLeak = (b) => syncLeakTerms.some(t => JSON.stringify(b || {}).includes(t));
      const syncBody = { data: { academicYear: activeYear, students: {} } };
      try {
        // B1. Duplicate-key 11000 -> safe 409 SYNC_CONFLICT
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('E11000 duplicate key error collection: CampusSphere.academicstores');
          e.code = 11000;
          throw e;
        };
        const syncDup = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncDup.status === 409 && syncDup.body?.code === 'SYNC_CONFLICT' && !hasSyncLeak(syncDup.body),
          'Step 2G-I: POST /api/academic/sync maps duplicate-key 11000 to safe 409 SYNC_CONFLICT',
          `got ${syncDup.status}:${JSON.stringify(syncDup.body)}`
        );

        // B2. MongoDB connectivity error -> safe 503 SERVICE_UNAVAILABLE
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('failed to connect to server secret-sync-db:27017');
          e.name = 'MongoNetworkError';
          throw e;
        };
        const syncNet = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncNet.status === 503 && syncNet.body?.code === 'SERVICE_UNAVAILABLE' && !hasSyncLeak(syncNet.body),
          'Step 2G-I: POST /api/academic/sync maps MongoNetworkError to safe 503 SERVICE_UNAVAILABLE',
          `got ${syncNet.status}:${JSON.stringify(syncNet.body)}`
        );

        // B3. Oversized payload (413) -> safe 413 PAYLOAD_TOO_LARGE
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('raw oversized detail secret-sync-db');
          e.status = 413;
          throw e;
        };
        const syncBigErr = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncBigErr.status === 413 && syncBigErr.body?.code === 'PAYLOAD_TOO_LARGE' && !hasSyncLeak(syncBigErr.body),
          'Step 2G-I: POST /api/academic/sync maps 413 error to safe 413 PAYLOAD_TOO_LARGE',
          `got ${syncBigErr.status}:${JSON.stringify(syncBigErr.body)}`
        );

        // B4. Explicit operational TRANSACTIONS_REQUIRED -> safe 503 with fixed message
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('raw_tx_secret internal replica detail');
          e.status = 503;
          e.code = 'TRANSACTIONS_REQUIRED';
          e.isOperational = true;
          throw e;
        };
        const syncTxErr = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncTxErr.status === 503 && syncTxErr.body?.code === 'TRANSACTIONS_REQUIRED' &&
          syncTxErr.body?.atomicTransactionsSupported === false && !hasSyncLeak(syncTxErr.body),
          'Step 2G-I: POST /api/academic/sync preserves TRANSACTIONS_REQUIRED with fixed safe message',
          `got ${syncTxErr.status}:${JSON.stringify(syncTxErr.body)}`
        );

        // B5. Forged non-operational status/code & non-integer status -> generic 500 SYNC_PERSISTENCE_FAILED
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('forged_sync_secret');
          e.status = 403;
          e.code = 'FORGED_SYNC_CODE';
          throw e;
        };
        const syncForged = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('forged_sync_secret');
          e.status = 400.5;
          throw e;
        };
        const syncFloat = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncForged.status === 500 && syncForged.body?.code === 'SYNC_PERSISTENCE_FAILED' && !hasSyncLeak(syncForged.body) &&
          syncFloat.status === 500 && syncFloat.body?.code === 'SYNC_PERSISTENCE_FAILED' && !hasSyncLeak(syncFloat.body),
          'Step 2G-I: POST /api/academic/sync ignores forged non-operational status/code and non-integer status',
          `forged=${syncForged.status}/${syncForged.body?.code} float=${syncFloat.status}/${syncFloat.body?.code}`
        );

        // B6. Unexpected error with raw code & null throw -> generic 500 SYNC_PERSISTENCE_FAILED
        ayService.runWithYearMutationGuard = async () => {
          const e = new Error('raw_sync_crash on secret-sync-db');
          e.code = 'EACCES';
          throw e;
        };
        const syncCrash = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        ayService.runWithYearMutationGuard = async () => { throw null; };
        const syncNull = await requestInProc('POST', '/api/academic/sync', { Authorization: `Bearer ${inProcAdminToken}` }, syncBody);
        assertTest(
          syncCrash.status === 500 && syncCrash.body?.code === 'SYNC_PERSISTENCE_FAILED' &&
          syncCrash.body?.message === 'Failed to synchronize academic data cleanly across persistent storage.' &&
          !hasSyncLeak(syncCrash.body) &&
          syncNull.status === 500 && syncNull.body?.code === 'SYNC_PERSISTENCE_FAILED' && !hasSyncLeak(syncNull.body),
          'Step 2G-I: POST /api/academic/sync sanitizes unexpected raw-code error and null throw to generic 500',
          `crash=${syncCrash.status}:${JSON.stringify(syncCrash.body)} null=${syncNull.status}:${JSON.stringify(syncNull.body)}`
        );
      } finally {
        ayService.runWithYearMutationGuard = origSyncGuard;
      }
    } finally {
      for (const cfg of ayMethods) ayService[cfg.method] = savedAyFns[cfg.method];
      await new Promise(resolve => inProcServer.close(resolve));
      if (prevSkipEnv === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = prevSkipEnv;
      if (prevUriEnv === undefined) delete process.env.MONGODB_URI; else process.env.MONGODB_URI = prevUriEnv;
      if (prevSecEnv === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = prevSecEnv;
    }

    // 6. Explicitly tagged operational domain validation message & lifecycle conflict preserved
    const badCodeRes = await request('POST', '/api/academic-years', { Authorization: `Bearer ${adminToken}` }, {
      yearCode: 'invalid', startDate: '2090-06-01', endDate: '2091-05-31'
    });
    assertTest(
      badCodeRes.status === 400 && String(badCodeRes.body?.message || '').includes('Invalid academic year code'),
      `Step 2G-A: Operational domain validation message preserved (got ${badCodeRes.status})`
    );

    const conflictActRes = await request('PATCH', `/api/academic-years/${encodeURIComponent(activeYear)}/activate`, { Authorization: `Bearer ${adminToken}` }, {
      expectedActiveYearCode: '2011–12'
    });
    assertTest(
      conflictActRes.status === 409 && conflictActRes.body?.code === 'LIFECYCLE_CONFLICT' && String(conflictActRes.body?.message || '').includes('Concurrent lifecycle transition'),
      `Step 2G-A: Operational LIFECYCLE_CONFLICT preserved with 409 (got ${conflictActRes.status})`
    );

    // 7. Missing/null/primitive bodies on semesters & complete + MongoDB operators on complete & archive
    const semEmptyRes = await request('PATCH', '/api/academic-years/2090-91/semesters', { Authorization: `Bearer ${adminToken}` }, null);
    const semNullRes = await request('PATCH', '/api/academic-years/2090-91/semesters', { Authorization: `Bearer ${adminToken}` }, 'null');
    const compEmptyRes = await request('PATCH', `/api/academic-years/${encodeURIComponent(activeYear)}/complete`, { Authorization: `Bearer ${adminToken}` }, null);
    const compNullRes = await request('PATCH', `/api/academic-years/${encodeURIComponent(activeYear)}/complete`, { Authorization: `Bearer ${adminToken}` }, 'null');
    const compOpRes = await request('PATCH', `/api/academic-years/${encodeURIComponent(activeYear)}/complete`, { Authorization: `Bearer ${adminToken}` }, { successorId: { $ne: '' } });
    const archOpRes = await request('PATCH', `/api/academic-years/${encodeURIComponent(activeYear)}/archive`, { Authorization: `Bearer ${adminToken}` }, { $set: { status: 'archived' } });
    assertTest(
      semEmptyRes.status === 400 && !String(semEmptyRes.body?.message || '').includes('Cannot read properties') &&
      semNullRes.status === 400 && !String(semNullRes.body?.message || '').includes('Cannot read properties') &&
      compEmptyRes.status === 400 && !String(compEmptyRes.body?.message || '').includes('Cannot read properties') &&
      compNullRes.status === 400 && !String(compNullRes.body?.message || '').includes('Cannot read properties') &&
      compOpRes.status === 400 && String(compOpRes.body?.message || '').includes('MongoDB operators') &&
      archOpRes.status === 400 && String(archOpRes.body?.message || '').includes('MongoDB operators'),
      `Step 2G-A: Missing/null bodies and MongoDB operators rejected cleanly with 400 (${semEmptyRes.status}/${semNullRes.status}/${compEmptyRes.status}/${compNullRes.status}/${compOpRes.status}/${archOpRes.status})`
    );

    // 8. Existing valid academic-year mutation flow (create -> update -> semesters -> archive)
    const testAyCode = '2094–95';
    await AcademicYear.deleteMany({ yearCode: testAyCode });
    const ayCreateOk = await request('POST', '/api/academic-years', { Authorization: `Bearer ${adminToken}` }, {
      yearCode: testAyCode, startDate: '2094-06-01', endDate: '2095-05-31'
    });
    const ayUpdOk = await request('PATCH', `/api/academic-years/${encodeURIComponent(testAyCode)}`, { Authorization: `Bearer ${adminToken}` }, {
      title: 'AY 2094-95 Updated'
    });
    const aySemOk = await request('PATCH', `/api/academic-years/${encodeURIComponent(testAyCode)}/semesters`, { Authorization: `Bearer ${adminToken}` }, {
      semesterConfiguration: [{ semester: '1st Semester', isOperational: true }]
    });
    const ayArchOk = await request('PATCH', `/api/academic-years/${encodeURIComponent(testAyCode)}/archive`, { Authorization: `Bearer ${adminToken}` }, {});
    await AcademicYear.deleteMany({ yearCode: testAyCode });
    assertTest(
      ayCreateOk.status === 201 && ayUpdOk.status === 200 && aySemOk.status === 200 && ayArchOk.status === 200,
      `Step 2G-A: Valid academic-year create/update/semesters/archive lifecycle intact (${ayCreateOk.status}/${ayUpdOk.status}/${aySemOk.status}/${ayArchOk.status})`
    );

    console.log(`\n==============================================`);
    console.log(`Replica-Set Phase Results: ${testPassedCount} / ${testTotalCount} tests passed.`);
    console.log(`==============================================\n`);

  } finally {
    // Clean up test data from Replica-Set MongoDB
    try {
      await User.deleteMany({ username: { $in: [aliceUser, bobUser, facultyUser, adminUser, `charlie_divc_${timeTag}`, `fac_diva_fp1_${timeTag}`, `fac_divc_fp1_${timeTag}`, `fac_java_fp3_${timeTag}`, `fac_py_fp3_${timeTag}`, `fp4_sem3_${timeTag}`] } });
      await Timetable.deleteMany({ semester: { $in: ['1st Semester', '3rd Semester', '4th Semester'] } });
      await AcademicYear.deleteMany({ yearCode: { $in: ['2097–98', '2021–22'] } });
      await Mark.deleteMany({ studentUsername: { $in: [aliceUser, bobUser, `charlie_divc_${timeTag}`] } });
      await Attendance.deleteMany({ subject: 'sub-bca101' });
      const store = await AcademicStore.findOne({ storeKey: 'default_academic_store' });
      if (store) {
        if (store.students) {
          delete store.students[aliceUser];
          delete store.students[bobUser];
          delete store.students[`charlie_divc_${timeTag}`];
          store.markModified('students');
        }
        if (store.dailyAttendance) {
          store.dailyAttendance = store.dailyAttendance.filter(a => a && a.id !== `att-${timeTag}`);
          store.markModified('dailyAttendance');
        }
        if (store.assignments) {
          store.assignments = store.assignments.filter(a => a && a.id && String(a.id).includes(String(timeTag)) === false);
          store.markModified('assignments');
        }
        if (store.deletedAssignments) {
          store.deletedAssignments = store.deletedAssignments.filter(k => k && String(k).includes(aliceUser) === false && String(k).includes(bobUser) === false);
          store.markModified('deletedAssignments');
        }
        if (store.notes) {
          store.notes = store.notes.filter(n => n && n.id && String(n.id).includes(String(timeTag)) === false);
          store.markModified('notes');
        }
        if (store.notices) {
          store.notices = store.notices.filter(n => n && n.id && String(n.id).includes(String(timeTag)) === false);
          store.markModified('notices');
        }
        await store.save();
      }
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await replSet.stop();
    } catch (cleanErr) {
      console.warn('Cleanup warning:', cleanErr.message);
    }
    serverProc.kill();
  }

  // =========================================================================
  // Phase 2: Standalone MongoDB Verification (FP2-C & Standalone-Capable APIs)
  // =========================================================================
  console.log('\n--- Running FP2 Standalone MongoDB Behavior Verification ---');
  const STANDALONE_PORT = 3098;
  const standaloneServer = await MongoMemoryServer.create({
    instance: { dbName: 'AcademicSecurityStandalone_test' }
  });
  const sUriObj = new URL(standaloneServer.getUri());
  if (sUriObj.hostname !== '127.0.0.1' && sUriObj.hostname !== 'localhost') {
    throw new Error('Refusing non-local standalone test URI');
  }
  sUriObj.pathname = '/AcademicSecurityStandalone_test';
  const standaloneUri = sUriObj.toString();
  process.env.MONGODB_URI = standaloneUri;
  await mongoose.connect(standaloneUri, { serverSelectionTimeoutMS: 10000 });

  const standaloneProc = spawn('node', ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, MONGODB_URI: standaloneUri, PORT: String(STANDALONE_PORT), CAMPUSSPHERE_SKIP_STARTUP: '0' },
    stdio: 'pipe'
  });

  function requestStandalone(method, path, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
      const url = new URL(path, `http://127.0.0.1:${STANDALONE_PORT}`);
      const req = http.request(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers }
      }, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(data); } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, body: json, raw: data });
        });
      });
      req.on('error', reject);
      if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
      req.end();
    });
  }

  try {
    let sOnline = false;
    for (let i = 0; i < 30; i++) {
      await wait(400);
      try {
        const st = await requestStandalone('GET', '/api/status');
        if (st.status === 200 && st.body?.success) { sOnline = true; break; }
      } catch (_) {}
    }
    if (!sOnline) throw new Error('Standalone test server failed to start');

    const sYr = await AcademicYear.findOne({ status: 'active' }).lean() || await AcademicYear.create({
      yearCode: '2026–27',
      title: 'Academic Year 2026–27',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2027-05-31'),
      status: 'active'
    });
    const sYear = sYr.yearCode;

    const salt = crypto.randomBytes(16);
    const sHash = await new Promise((res, rej) => crypto.scrypt(testPassword, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(`scrypt$16384$8$1$${salt.toString('base64url')}$${k.toString('base64url')}`)));
    const sStu = `standalone_stu_${timeTag}`;
    const sFac = `standalone_fac_${timeTag}`;

    await User.create([
      {
        id: `id-${sStu}`, role: 'student', username: sStu, name: 'Standalone Student', email: `${sStu}@test.edu`, passwordHash: sHash,
        division: 'Div A', semester: '1st Semester', courseYear: '1st Year', academicYear: sYear,
        placementState: 'aligned',
        officialPlacement: { courseYear: '1st Year', semester: '1st Semester', division: 'Div A', academicYear: sYear, source: 'admin_verified' }
      },
      { id: `id-${sFac}`, role: 'faculty', username: sFac, name: 'Standalone Faculty', email: `${sFac}@test.edu`, passwordHash: sHash, division: 'Div A', subject: 'sub-bca101', subjects: ['sub-bca101'], facultyAllocations: [{ academicYear: sYear, subject: 'sub-bca101', semester: '1st Semester', division: 'Div A' }] }
    ]);
    await AcademicStore.findOneAndUpdate(
      { storeKey: 'default_academic_store' },
      { $push: { notices: { id: `standalone-hist-${timeTag}`, title: 'Historical Unversioned Notice', academicYear: '' } } },
      { upsert: true }
    );

    const sFacLogin = await requestStandalone('POST', '/api/auth/login', {}, { role: 'faculty', username: sFac, password: testPassword });
    const sFacToken = sFacLogin.body?.token;

    // Test 29 (Standalone Attendance): GET/POST/subject clear succeed on standalone MongoDB
    const t29_attPost = await requestStandalone('POST', '/api/attendance', { Authorization: `Bearer ${sFacToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      courseYear: '1st Year',
      date: '02-10-26',
      isoDate: '2026-10-02',
      records: { [sStu]: 'P' },
      academicYear: sYear
    });
    const t29_attGet = await requestStandalone('GET', `/api/attendance?subject=sub-bca101&academicYear=${encodeURIComponent(sYear)}`, { Authorization: `Bearer ${sFacToken}` });
    const t29_attDel = await requestStandalone('DELETE', `/api/attendance/subject/sub-bca101?academicYear=${encodeURIComponent(sYear)}`, { Authorization: `Bearer ${sFacToken}` });
    assertTest(
      t29_attPost.status === 200 && t29_attGet.status === 200 && t29_attGet.body?.attendance?.length === 1 && t29_attDel.status === 200,
      'FP2 Standalone Test 29: Dedicated Attendance GET/POST/clear succeed on standalone MongoDB'
    );

    // Test 30 (Standalone Scoped Endpoints): Marks, Assignments, Notes, Notices succeed on standalone MongoDB despite historical store records
    const t30_marks = await requestStandalone('PUT', '/api/academic/marks', { Authorization: `Bearer ${sFacToken}` }, {
      subject: 'sub-bca101',
      division: 'Div A',
      semester: '1st Semester',
      academicYear: sYear,
      entries: [{ studentUsername: sStu, internal1: 18, internal2: null, assignment: 9 }]
    });
    const t30_asgn = await requestStandalone('POST', '/api/academic/assignments', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_asgn_${timeTag}`,
      title: 'Standalone Scoped Asgn',
      subject: 'sub-bca101',
      targetDivision: 'Div A',
      semester: '1st Semester',
      due: '2026-11-25',
      students: [sStu],
      academicYear: sYear
    });
    const t30_note = await requestStandalone('POST', '/api/academic/notes', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_note_${timeTag}`,
      subject: 'sub-bca101',
      semester: '1st Semester',
      title: 'Standalone Scoped Note',
      division: 'Div A',
      academicYear: sYear
    });
    const t30_notice = await requestStandalone('POST', '/api/academic/notices', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_not_${timeTag}`,
      title: 'Standalone Scoped Notice',
      text: 'Retired endpoint',
      target: 'student',
      targetDivision: 'Div A',
      targetSemester: '1st Semester',
      subject: 'sub-bca101',
      academicYear: sYear
    });
    assertTest(
      t30_marks.status === 200 && t30_asgn.status === 200 && t30_note.status === 200 &&
      t30_notice.status === 410 && t30_notice.body?.success === false && t30_notice.body?.code === 'FEATURE_RETIRED',
      'FP2 Standalone Test 30: Dedicated Marks, Assignments & Notes succeed on standalone MongoDB while retired Notices return 410 FEATURE_RETIRED'
    );

    // Test 31 (Standalone Monolithic Sync Distinction): POST /api/academic/sync fails closed with 503 TRANSACTIONS_REQUIRED
    const t31_monolithic = await requestStandalone('POST', '/api/academic/sync', { Authorization: `Bearer ${sFacToken}` }, {
      data: { academicYear: sYear, notices: [{ id: `s_mono_${timeTag}`, title: 'Monolithic', text: 'Should fail 503', target: 'student', targetDivision: 'Div A', targetSemester: '1st Semester', academicYear: sYear }] }
    });
    assertTest(
      t31_monolithic.status === 503 && t31_monolithic.body?.code === 'TRANSACTIONS_REQUIRED' && t31_monolithic.body?.atomicTransactionsSupported === false,
      'FP2 Standalone Test 31: Monolithic POST /api/academic/sync continues returning explicit 503 TRANSACTIONS_REQUIRED on standalone MongoDB'
    );

    // Test 32 (FP3 Standalone + Dashboard Integration Source Check): Faculty timetable save & faculty-view succeed on standalone MongoDB
    const sDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const sSlots = ['09:00-10:00'];
    const t32_ttPut = await requestStandalone('PUT', '/api/timetable', { Authorization: `Bearer ${sFacToken}` }, {
      semester: '1st Semester',
      division: 'Div A',
      academicYear: sYear,
      days: sDays,
      timeSlots: sSlots,
      cells: [{ dayIndex: 0, slotIndex: 0, subject: 'sub-bca101' }]
    });
    const t32_ttView = await requestStandalone('GET', `/api/timetable/faculty-view?academicYear=${encodeURIComponent(sYear)}`, { Authorization: `Bearer ${sFacToken}` });
    const scriptText = require('fs').readFileSync(require('path').join(__dirname, '../public/script.js'), 'utf8');
    const facDashStart = scriptText.indexOf('facultyDashboard() {');
    const facDashEnd = scriptText.indexOf('faculty-classes-panel', facDashStart);
    const facDashSnippet = scriptText.slice(facDashStart, facDashEnd);
    const dashboardReadsLegacyTimetable = facDashSnippet.includes('ACADEMIC.timetable');
    const saveSubmitsAcademicYear = scriptText.includes('academicYear: activeYear') && scriptText.includes('syncFacultyDashboardTimetableFromServer(true)');
    const noWindowGlobalSemBug = !scriptText.includes('window.activeTimetableSemester = sem');

    assertTest(
      t32_ttPut.status === 200 && t32_ttPut.body?.timetable?.academicYear === sYear &&
      t32_ttView.status === 200 && Array.isArray(t32_ttView.body?.facultyView) &&
      t32_ttView.body.facultyView.length === 1 && t32_ttView.body.facultyView[0].subject === 'sub-bca101' &&
      !dashboardReadsLegacyTimetable && saveSubmitsAcademicYear && noWindowGlobalSemBug,
      'FP3 Standalone Test 32: Timetable save/faculty-view work on standalone MongoDB and dashboard uses authoritative timetable API'
    );

    // Test 33 (Step 2F-A): Authenticated 4 MiB scoped JSON parser & 2 MiB decoded attachment contract
    const sMinPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n", "latin1");
    const sPngHdr = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]);
    const sJpgHdr = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]);
    const sTwoMiB = 2 * 1024 * 1024;
    const sSub2MiBPdf = Buffer.concat([sMinPdf, Buffer.alloc(1024 * 1024 - sMinPdf.length, 0x20)]); // 1 MiB (fails old 1 MiB JSON parser!)
    const sExact2MiBPdf = Buffer.concat([sMinPdf, Buffer.alloc(sTwoMiB - sMinPdf.length, 0x20)]);
    const sOver2MiBPdf = Buffer.concat([sMinPdf, Buffer.alloc(sTwoMiB - sMinPdf.length + 1, 0x20)]);
    const sHugePayload = "A".repeat(4 * 1024 * 1024 + 1024); // > 4 MiB raw JSON
    const sOver1MiBStr = "B".repeat(1024 * 1024 + 2048); // > 1 MiB raw JSON for global parser check

    // 1. Assignment upload with valid 1 MiB decoded attachment (previously failed 413)
    const sAsgn1m = await requestStandalone('POST', '/api/academic/assignments', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_asgn_1m_${timeTag}`, subject: 'sub-bca101', title: '1MiB Assignment', due: '2026-12-30',
      division: 'Div A', semester: '1st Semester', academicYear: sYear, student: 'all',
      fileName: 'lab.pdf', fileData: `data:application/pdf;base64,${sSub2MiBPdf.toString('base64')}`
    });
    assertTest(sAsgn1m.status === 200 || sAsgn1m.status === 201, `Step 2F-A Test 33a: Assignment upload with 1 MiB PDF succeeds (got ${sAsgn1m.status})`);

    // 2. Notes upload with valid 1 MiB decoded attachment (previously failed 413)
    const sNote1m = await requestStandalone('POST', '/api/academic/notes', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_note_1m_${timeTag}`, subject: 'sub-bca101', title: '1MiB Note',
      division: 'Div A', semester: '1st Semester', academicYear: sYear,
      fileName: 'unit1.pdf', fileData: `data:application/pdf;base64,${sSub2MiBPdf.toString('base64')}`
    });
    assertTest(sNote1m.status === 200 || sNote1m.status === 201, `Step 2F-A Test 33b: Note upload with 1 MiB PDF succeeds (got ${sNote1m.status})`);

    // 3. Exact 2 MiB decoded attachment boundary on assignment
    const sAsgnExact = await requestStandalone('POST', '/api/academic/assignments', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_asgn_2m_${timeTag}`, subject: 'sub-bca101', title: '2MiB Exact Assignment', due: '2026-12-30',
      division: 'Div A', semester: '1st Semester', academicYear: sYear, student: 'all',
      fileName: 'exact2m.pdf', fileData: `data:application/pdf;base64,${sExact2MiBPdf.toString('base64')}`
    });
    assertTest(sAsgnExact.status === 200 || sAsgnExact.status === 201, `Step 2F-A Test 33c: Assignment upload at exact 2 MiB decoded limit succeeds (got ${sAsgnExact.status})`);

    // 4. Exceeding 2 MiB by 1 byte rejected by decoded-size validator (HTTP 400, NOT 413)
    const sNoteOver = await requestStandalone('POST', '/api/academic/notes', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_note_over_${timeTag}`, subject: 'sub-bca101', title: 'Over 2MiB Note',
      division: 'Div A', semester: '1st Semester', academicYear: sYear,
      fileName: 'over2m.pdf', fileData: `data:application/pdf;base64,${sOver2MiBPdf.toString('base64')}`
    });
    assertTest(sNoteOver.status === 400 && String(sNoteOver.body?.message || '').includes('2 MB'), `Step 2F-A Test 33d: Note >2 MiB rejected with HTTP 400 max 2 MB message (got ${sNoteOver.status})`);

    // 5-7. Malformed Base64, MIME/signature mismatch, invalid PDF signature
    const sBadB64 = await requestStandalone('POST', '/api/academic/notes', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_bad64_${timeTag}`, subject: 'sub-bca101', title: 'Bad B64', division: 'Div A', semester: '1st Semester', academicYear: sYear,
      fileName: 'bad.pdf', fileData: 'data:application/pdf;base64,!!!not-base64!!!'
    });
    const sMismatch = await requestStandalone('POST', '/api/academic/notes', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_mm_${timeTag}`, subject: 'sub-bca101', title: 'MIME Mismatch', division: 'Div A', semester: '1st Semester', academicYear: sYear,
      fileName: 'fake.png', fileData: `data:image/png;base64,${sJpgHdr.toString('base64')}`
    });
    const sBadPdf = await requestStandalone('POST', '/api/academic/assignments', { Authorization: `Bearer ${sFacToken}` }, {
      id: `s_2fa_badpdf_${timeTag}`, subject: 'sub-bca101', title: 'Bad PDF', due: '2026-12-30', division: 'Div A', semester: '1st Semester', academicYear: sYear, student: 'all',
      fileName: 'poly.pdf', fileData: `data:application/pdf;base64,${Buffer.from('<html>%PDF-1.4</html>').toString('base64')}`
    });
    assertTest(
      sBadB64.status === 400 && sMismatch.status === 400 && sBadPdf.status === 400,
      `Step 2F-A Test 33e: Malformed Base64 (${sBadB64.status}), MIME mismatch (${sMismatch.status}), and HTML/%PDF polyglot (${sBadPdf.status}) rejected with HTTP 400`
    );

    // 8-9. Unauthenticated oversized requests rejected 401 before larger parser
    const sUnauthAsgn = await requestStandalone('POST', '/api/academic/assignments', {}, {
      title: 'Unauth', fileData: `data:application/pdf;base64,${sExact2MiBPdf.toString('base64')}`
    });
    const sUnauthNote = await requestStandalone('POST', '/api/academic/notes', {}, {
      title: 'Unauth', fileData: `data:application/pdf;base64,${sExact2MiBPdf.toString('base64')}`
    });
    assertTest(
      sUnauthAsgn.status === 401 && sUnauthNote.status === 401,
      `Step 2F-A Test 33f: Unauthenticated >2 MiB assignment (${sUnauthAsgn.status}) & note (${sUnauthNote.status}) rejected 401 before 4 MiB parser`
    );

    // 10. Authenticated request > 4 MiB JSON limit receives structured HTTP 413
    const sAsgn413 = await requestStandalone('POST', '/api/academic/assignments', { Authorization: `Bearer ${sFacToken}` }, {
      subject: 'sub-bca101', title: 'Too Large JSON', due: '2026-12-30', fileData: sHugePayload
    });
    assertTest(
      sAsgn413.status === 413 && sAsgn413.body?.success === false && String(sAsgn413.body?.message || '').includes('4MB'),
      `Step 2F-A Test 33g: Authenticated >4 MiB assignment receives structured HTTP 413 (got ${sAsgn413.status})`
    );

    // 11. Global 1 MiB limit preserved on unrelated routes (POST /api/users)
    const sUsers413 = await requestStandalone('POST', '/api/users', {}, {
      name: 'Oversized', username: 'oversized_2fa', role: 'student', padding: sOver1MiBStr
    });
    assertTest(
      sUsers413.status === 413 && sUsers413.body?.success === false,
      `Step 2F-A Test 33h: POST /api/users preserves global 1 MiB HTTP 413 limit (got ${sUsers413.status})`
    );

    console.log(`\n==============================================`);
    console.log(`Combined Results (Replica Set + Standalone): ${testPassedCount} / ${testTotalCount} tests passed.`);
    console.log(`==============================================\n`);
  } finally {
    try {
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
      await standaloneServer.stop();
    } catch (_) {}
    standaloneProc.kill();
  }

  if (testPassedCount !== testTotalCount) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
