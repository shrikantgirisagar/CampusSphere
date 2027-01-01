const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
process.env.NODE_ENV = 'test';
process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/UserApiSecurity_bootstrap_test';
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const AcademicStore = require('../models/AcademicStore');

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
  console.log('=== CampusSphere User API Security, Privacy & IDOR Test Suite ===\n');

  // 1. Connect to isolated replica-set MongoDB (enables ACID transaction verification for DELETE)
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: 'UserApiSecurity_test', storageEngine: 'wiredTiger' }
  });
  const baseUri = replSet.getUri();
  const parsedUri = new URL(baseUri);
  if (parsedUri.hostname !== '127.0.0.1' && parsedUri.hostname !== 'localhost') {
    throw new Error('Refusing non-local test URI');
  }
  parsedUri.pathname = '/UserApiSecurity_test';
  const mongoUri = parsedUri.toString();
  process.env.MONGODB_URI = mongoUri;
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log('✓ Connected to isolated replica-set MongoDB');

  const timeTag = Date.now();
  const headAdminUser = `headadm_${timeTag}`;
  const unregHeadAdminUser = `unreg_headadm_${timeTag}`;
  const reservedSlotUser = `res_slot_${timeTag}`;
  const headMigSlotUser = `res_mig_${timeTag}`;
  const secondaryAdminUser = `secadm_${timeTag}`;

  // 2. Start server instance on test port
  console.log(`Starting test server on port ${TEST_PORT}...`);
  const serverProc = spawn('node', ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      CAMPUSSPHERE_SKIP_STARTUP: '0',
      HEAD_ADMIN_USERNAMES: `${headAdminUser}, ${unregHeadAdminUser.toUpperCase()}, ${reservedSlotUser.toUpperCase()}, ${headMigSlotUser} `
    },
    stdio: 'pipe'
  });

  serverProc.stderr.on('data', d => {
    const str = d.toString();
    if (str.includes('Error')) console.error('Server stderr:', str);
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

  const studentA = `stu_a_${timeTag}`;
  const studentB = `stu_b_${timeTag}`;
  const facultyA = `fac_a_${timeTag}`;
  const facultyB = `fac_b_${timeTag}`;
  const adminUser = `adm_u_${timeTag}`;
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

  function hashPass(pwd) {
    return new Promise((resolve, reject) => {
      const salt = crypto.randomBytes(16);
      crypto.scrypt(pwd, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
        if (err) return reject(err);
        resolve(`scrypt$16384$8$1$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`);
      });
    });
  }

  try {
    const hashedPwd = await hashPass(testPassword);

    await User.create([
      { id: `id-${studentA}`, role: 'student', username: studentA, name: 'Student Alpha', email: `${studentA}@test.edu`, passwordHash: hashedPwd, division: 'Div A' },
      { id: `id-${studentB}`, role: 'student', username: studentB, name: 'Student Beta', email: `${studentB}@test.edu`, passwordHash: hashedPwd, division: 'Div B' },
      { id: `id-${facultyA}`, role: 'faculty', username: facultyA, name: 'Faculty Alpha', email: `${facultyA}@test.edu`, passwordHash: hashedPwd, subject: 'sub-cs101' },
      { id: `id-${facultyB}`, role: 'faculty', username: facultyB, name: 'Faculty Beta', email: `${facultyB}@test.edu`, passwordHash: hashedPwd, subject: 'sub-cs102' },
      { id: `id-${adminUser}`, role: 'admin', username: adminUser, name: 'Admin Master', email: `${adminUser}@test.edu`, passwordHash: hashedPwd }
    ]);

    // Acquire tokens
    const sLoginA = await request('POST', '/api/auth/login', {}, { role: 'student', username: studentA, password: testPassword });
    const sLoginB = await request('POST', '/api/auth/login', {}, { role: 'student', username: studentB, password: testPassword });
    const fLoginA = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: facultyA, password: testPassword });
    const fLoginB = await request('POST', '/api/auth/login', {}, { role: 'faculty', username: facultyB, password: testPassword });
    const aLogin = await request('POST', '/api/auth/login', {}, { role: 'admin', username: adminUser, password: testPassword });

    const tokenStudentA = sLoginA.body?.token;
    const tokenStudentB = sLoginB.body?.token;
    const tokenFacultyA = fLoginA.body?.token;
    const tokenFacultyB = fLoginB.body?.token;
    const tokenAdmin = aLogin.body?.token;

    console.log('--- 1. Authentication & Directory Enumeration Tests ---');

    // 1. Unauthenticated user-list request returns empty list
    const t1 = await request('GET', '/api/users/public');
    assertTest(t1.status === 200 && Array.isArray(t1.body?.users) && t1.body.users.length === 0, 'Unauthenticated user-list request returns empty list (no enumeration)');

    // 2. Invalid token rejected with 401
    const t2 = await request('GET', `/api/users/student/${studentA}`, { Authorization: 'Bearer invalid.token.signature' });
    assertTest(t2.status === 401, 'Invalid token returns 401 Unauthorized');

    // 3. Expired token rejected with 401
    const expiredPayload = Buffer.from(JSON.stringify({ id: `id-${studentA}`, role: 'student', username: studentA, exp: Date.now() - 10000 })).toString('base64url');
    const secret = process.env.SESSION_SECRET || 'campussphere_session_secret_key_2026_secure';
    const expiredSig = crypto.createHmac('sha256', secret).update(expiredPayload).digest('base64url');
    const t3 = await request('GET', `/api/users/student/${studentA}`, { Authorization: `Bearer ${expiredPayload}.${expiredSig}` });
    assertTest(t3.status === 401, 'Expired token returns 401 Unauthorized');

    // 4. Authenticated valid request succeeds
    const t4 = await request('GET', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t4.status === 200 && t4.body?.user?.username === studentA, 'Authenticated valid request succeeds');

    console.log('\n--- 2. IDOR Protection Tests ---');

    // 5. Student accessing own profile -> 200 OK
    const t5 = await request('GET', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t5.status === 200 && t5.body?.user?.username === studentA, 'Student accessing own profile -> 200 OK');

    // 6. Student accessing another student -> 403 Forbidden
    const t6 = await request('GET', `/api/users/student/${studentB}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t6.status === 403, 'Student accessing another student profile -> 403 Forbidden');

    // 7. Student accessing faculty -> 403 Forbidden
    const t7 = await request('GET', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t7.status === 403, 'Student accessing faculty account -> 403 Forbidden');

    // 8. Student accessing admin -> 403 Forbidden
    const t8 = await request('GET', `/api/users/admin/${adminUser}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t8.status === 403, 'Student accessing admin account -> 403 Forbidden');

    // 9. Faculty accessing unauthorized user (another faculty or admin) -> 403 Forbidden
    const t9_fac = await request('GET', `/api/users/faculty/${facultyB}`, { Authorization: `Bearer ${tokenFacultyA}` });
    const t9_adm = await request('GET', `/api/users/admin/${adminUser}`, { Authorization: `Bearer ${tokenFacultyA}` });
    assertTest(t9_fac.status === 403 && t9_adm.status === 403, 'Faculty accessing another faculty or admin -> 403 Forbidden');

    // 10. Admin accessing legitimate user -> 200 OK
    const t10 = await request('GET', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenAdmin}` });
    assertTest(t10.status === 200 && t10.body?.user?.username === studentA, 'Admin accessing any user -> 200 OK');

    console.log('\n--- 3. User Updates, Field Allowlists & Privilege Escalation Tests ---');

    // 11. Student updating own allowed fields succeeds
    const t11 = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      name: 'Student Alpha Renamed',
      division: 'Div A',
      semester: '2nd Semester'
    });
    const refreshedA = await User.findOne({ username: studentA });
    assertTest(t11.status === 200 && refreshedA.name === 'Student Alpha Renamed' && refreshedA.semester === '2nd Semester', 'Student updating own allowed fields succeeds');

    // 12. Student attempting to modify another user -> 403 Forbidden
    const t12 = await request('PUT', `/api/users/student/${studentB}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      name: 'Hijacked Student Beta'
    });
    const checkB = await User.findOne({ username: studentB });
    assertTest(t12.status === 403 && checkB.name === 'Student Beta', 'Student attempting to modify another user -> 403 Forbidden');

    // 13. Student attempting role escalation -> 403 Forbidden / role unchanged
    const t13 = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      role: 'admin',
      isAdmin: true,
      permissions: ['all']
    });
    const checkRoleA = await User.findOne({ username: studentA });
    assertTest(t13.status === 403 && checkRoleA.role === 'student', 'Student attempting role escalation -> 403 Forbidden and role untouched');

    // 14. Student attempting passwordHash injection -> ignored / hash not replaced with raw text
    const t14 = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      passwordHash: 'injected_plain_hash_value'
    });
    const checkHashA = await User.findOne({ username: studentA });
    assertTest(checkHashA.passwordHash !== 'injected_plain_hash_value', 'Direct passwordHash injection rejected/ignored');

    // 15. Student attempting MongoDB operator injection -> 400 Bad Request
    const t15 = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      $set: { role: 'admin' }
    });
    assertTest(t15.status === 400, 'MongoDB operator injection ($set) rejected with 400 Bad Request');

    // 16. Faculty attempting unauthorized role modification -> 403 Forbidden
    const t16 = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenFacultyA}` }, {
      role: 'admin'
    });
    const checkRoleFac = await User.findOne({ username: facultyA });
    assertTest(t16.status === 403 && checkRoleFac.role === 'faculty', 'Faculty attempting unauthorized role modification -> 403 Forbidden');

    // 17. Admin legitimate update succeeds
    const t17 = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      name: 'Student Alpha Admin-Edited'
    });
    const checkAdminEdit = await User.findOne({ username: studentA });
    assertTest(t17.status === 200 && checkAdminEdit.name === 'Student Alpha Admin-Edited', 'Admin legitimate update succeeds');

    console.log('\n--- 4. Password Security & Hash Leakage Tests ---');

    // 18. passwordHash never returned in API responses
    const t18 = await request('GET', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` });
    assertTest(t18.body?.user && t18.body.user.passwordHash === undefined && t18.body.user.password === undefined, 'passwordHash is NEVER returned in GET /api/users/:role/:username');

    // 19. plaintext password never returned in login or signup response
    assertTest(sLoginA.body?.user && sLoginA.body.user.password === undefined && sLoginA.body.user.passwordHash === undefined, 'Plaintext password and hash NEVER returned in login response');

    // 20. existing password hash preserved across regular profile updates
    const hashBeforeUpdate = checkAdminEdit.passwordHash;
    await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      name: 'Student Alpha Re-edited'
    });
    const docAfterUpdate = await User.findOne({ username: studentA });
    assertTest(docAfterUpdate.passwordHash === hashBeforeUpdate, 'Existing passwordHash preserved across non-password profile updates');

    // 21. password update requires currentPassword and updates hash securely
    const badPassUpdate = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      password: 'NewPassword999!',
      currentPassword: 'WrongPassword!'
    });
    const goodPassUpdate = await request('PUT', `/api/users/student/${studentA}`, { Authorization: `Bearer ${tokenStudentA}` }, {
      password: 'NewPassword999!',
      currentPassword: testPassword
    });
    const docAfterPassChange = await User.findOne({ username: studentA });
    const verifyNewPass = await User.findOne({ username: studentA });
    const testNewLogin = await request('POST', '/api/auth/login', {}, { role: 'student', username: studentA, password: 'NewPassword999!' });
    const freshTokenStudentA = testNewLogin.body?.token || tokenStudentA;
    assertTest(badPassUpdate.status === 400 && goodPassUpdate.status === 200 && testNewLogin.status === 200, 'Password update verifies currentPassword, re-hashes, and authenticates with new password');

    console.log('\n--- 5. User Deletion Security Tests ---');

    // 22. Student delete attempt -> 403 Forbidden
    const t22 = await request('DELETE', `/api/users/student/${studentB}`, { Authorization: `Bearer ${freshTokenStudentA}` });
    assertTest(t22.status === 403, 'Student delete attempt blocked with 403 Forbidden');

    // 23. Faculty delete attempt -> 403 Forbidden
    const t23 = await request('DELETE', `/api/users/student/${studentB}`, { Authorization: `Bearer ${tokenFacultyA}` });
    assertTest(t23.status === 403, 'Faculty delete attempt blocked with 403 Forbidden');

    // 24. Admin legitimate delete -> 200 OK
    const t24 = await request('DELETE', `/api/users/student/${studentB}`, { Authorization: `Bearer ${tokenAdmin}` });
    const checkDeleted = await User.findOne({ username: studentB });
    assertTest(t24.status === 200 && !checkDeleted, 'Admin legitimate delete removes user permanently');

    // 25. Deletion of admin accounts blocked -> 403 Forbidden
    const t25 = await request('DELETE', `/api/users/admin/${adminUser}`, { Authorization: `Bearer ${tokenAdmin}` });
    const checkAdminStillAlive = await User.findOne({ username: adminUser });
    assertTest((t25.status === 400 || t25.status === 403) && Boolean(checkAdminStillAlive), 'Admin account self-deletion strictly blocked (400 Bad Request)');

    console.log('\n--- 6. User Migration Security Tests ---');

    // 26. Unauthorized migration attempt -> 401
    const t26 = await request('POST', '/api/users/migrate', {}, { users: {} });
    assertTest(t26.status === 401, 'Unauthorized migration returns 401 Unauthorized');

    // 27. Student migration attempt -> 403
    const t27 = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${freshTokenStudentA}` }, { users: {} });
    assertTest(t27.status === 403, 'Student migration attempt blocked with 403 Forbidden');

    // 28. Admin migration succeeds
    const migStu = `mig_stu_${timeTag}`;
    const t28 = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [{ username: migStu, name: 'Migration Student', division: 'Div A' }]
      }
    });
    const checkMigStu = await User.findOne({ username: migStu });
    assertTest(t28.status === 200 && Boolean(checkMigStu), 'Admin user migration executes safely');

    // 29. Duplicate migration is idempotent
    const t29 = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [{ username: migStu, name: 'Migration Student (Updated)', division: 'Div A' }]
      }
    });
    const countMig = await User.countDocuments({ username: migStu });
    assertTest(t29.status === 200 && countMig === 1, 'Duplicate migration is idempotent (0 duplicate accounts created)');

    // 30. Cross-role collision in migration blocked
    const t30 = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [{ username: adminUser, name: 'Fake Hijacker' }]
      }
    });
    const checkAdminRole = await User.findOne({ username: adminUser });
    assertTest(t30.status === 200 && checkAdminRole.role === 'admin' && checkAdminRole.name !== 'Fake Hijacker', 'Cross-role collision blocked during migration (existing role protected)');

    console.log('\n--- 7. Privacy & Data Leakage Tests ---');

    // 31. Public endpoint does not expose sensitive user fields to Students (Students only receive own profile)
    const t31_student = await request('GET', '/api/users/public', { Authorization: `Bearer ${freshTokenStudentA}` });
    const studentPublicUsers = t31_student.body?.users || [];
    const hasOnlySelf = studentPublicUsers.length === 1 && studentPublicUsers[0].username === studentA;
    assertTest(hasOnlySelf, 'GET /api/users/public for Student returns ONLY their own profile (directory protected)');

    // 32. Faculty public user list redacts student emails and excludes admin accounts
    const t32_faculty = await request('GET', '/api/users/public', { Authorization: `Bearer ${tokenFacultyA}` });
    const facultyPublicUsers = t32_faculty.body?.users || [];
    const exposedAdmin = facultyPublicUsers.some(u => u.role === 'admin');
    const studentWithEmail = facultyPublicUsers.filter(u => u.role === 'student' && u.email);
    assertTest(!exposedAdmin && studentWithEmail.length === 0, 'GET /api/users/public for Faculty redacts student emails and excludes admin accounts');

    console.log('\n--- 8. FP1 Security Hardening: Faculty Division & Subject Allocation Isolation (S-1) ---');

    // 33. Faculty cannot modify own division
    const t33 = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenFacultyA}` }, {
      division: 'Div B'
    });
    const facAfterDiv = await User.findOne({ username: facultyA });
    assertTest(
      t33.status === 403 && t33.body?.code === 'FORBIDDEN_FACULTY_ALLOCATION_MODIFICATION' && facAfterDiv.division !== 'Div B',
      'Faculty cannot modify own division (rejected explicitly with 403)'
    );

    // 34. Faculty cannot modify own official subject allocations (subject, subjects, subjectDivisions, facultyAllocations)
    const t34_sub = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenFacultyA}` }, {
      subject: 'sub-bca999',
      subjects: ['sub-cs101', 'sub-bca999'],
      subjectDivisions: { 'sub-bca999': 'Both Divisions' }
    });
    const t34_alloc = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenFacultyA}` }, {
      facultyAllocations: [{ academicYear: '2026–27', subject: 'sub-bca999', semester: '1st Semester', division: 'Div B' }]
    });
    const facAfterAlloc = await User.findOne({ username: facultyA });
    assertTest(
      t34_sub.status === 403 && t34_alloc.status === 403 && facAfterAlloc.subject === 'sub-cs101' && (!facAfterAlloc.facultyAllocations || facAfterAlloc.facultyAllocations.length === 0),
      'Faculty cannot modify own subjects, subjectDivisions, or facultyAllocations (403 Forbidden)'
    );

    // 35. Legitimate faculty self-profile editing (name, department) still succeeds
    const t35 = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenFacultyA}` }, {
      name: 'Faculty Alpha Updated',
      department: 'Computer Applications'
    });
    const facAfterProfile = await User.findOne({ username: facultyA });
    assertTest(
      t35.status === 200 && facAfterProfile.name === 'Faculty Alpha Updated' && facAfterProfile.department === 'Computer Applications',
      'Faculty retains legitimate self-profile editing for name and department (200 OK)'
    );

    // 36. Admin can legitimately update faculty division, subjects, subjectDivisions, and facultyAllocations
    const t36 = await request('PUT', `/api/users/faculty/${facultyA}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      division: 'Div A',
      subjects: ['sub-cs101', 'sub-bca101'],
      subjectDivisions: { 'sub-cs101': 'Div A', 'sub-bca101': 'Div A' },
      facultyAllocations: [{ academicYear: '2026–27', subject: 'sub-bca101', semester: '1st Semester', division: 'Div A' }]
    });
    const facAfterAdmin = await User.findOne({ username: facultyA });
    assertTest(
      t36.status === 200 && facAfterAdmin.division === 'Div A' && Array.isArray(facAfterAdmin.subjects) && facAfterAdmin.subjects.includes('sub-bca101') && Array.isArray(facAfterAdmin.facultyAllocations) && facAfterAdmin.facultyAllocations.length === 1,
      'Administrator retains ability to update faculty division and allocations (200 OK)'
    );

    // -------------------------------------------------------------
    // 9. Step 2H-A: Designated Head Admin Account Protection
    // -------------------------------------------------------------
    console.log('\n--- 9. Step 2H-A: Designated Head Admin Account Protection ---');
    const headAdminPwd = 'HeadAdmin@12345';
    const headAdminHash = await hashPass(headAdminPwd);
    await User.create([
      {
        id: `id-${headAdminUser}`,
        role: 'admin',
        username: headAdminUser,
        usernameLower: headAdminUser.toLowerCase(),
        name: 'Designated Head Admin',
        email: `${headAdminUser}@test.edu`,
        passwordHash: headAdminHash,
        status: 'active',
        tokenVersion: 0
      },
      {
        id: `id-${secondaryAdminUser}`,
        role: 'admin',
        username: secondaryAdminUser,
        usernameLower: secondaryAdminUser.toLowerCase(),
        name: 'Secondary Regular Admin',
        email: `${secondaryAdminUser}@test.edu`,
        passwordHash: headAdminHash,
        status: 'active',
        tokenVersion: 0
      }
    ]);

    const headLogin = await request('POST', '/api/auth/login', {}, {
      role: 'admin',
      username: headAdminUser,
      password: headAdminPwd
    });
    const headToken = headLogin.body?.token;
    const headSetCookie = Array.isArray(headLogin.headers['set-cookie']) ? headLogin.headers['set-cookie'][0] : (headLogin.headers['set-cookie'] || '');
    const headCookiePair = String(headSetCookie).split(';')[0];
    const headBefore = await User.findOne({ username: headAdminUser }).lean();

    // 37. Regular Admin cannot reset Head Admin password
    const t37 = await request('PUT', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      password: 'HijackedPassword@999'
    });
    assertTest(
      t37.status === 403 && t37.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot reset Head Admin password (403 HEAD_ADMIN_REQUIRED)'
    );

    // 38. Regular Admin cannot change Head Admin username (or rename via body id)
    const t38 = await request('PUT', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      username: `renamed_${timeTag}`
    });
    const t38ById = await request('PUT', `/api/users/admin/nonexistent_${timeTag}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      id: headBefore.id,
      name: 'ID Bypass Attempt'
    });
    assertTest(
      t38.status === 403 && t38.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      t38ById.status === 403 && t38ById.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot change Head Admin username or bypass via body id (403 HEAD_ADMIN_REQUIRED)'
    );

    // 39. Regular Admin cannot change Head Admin email
    const t39 = await request('PUT', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      email: 'attacker@evil.example'
    });
    assertTest(
      t39.status === 403 && t39.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot change Head Admin email (403 HEAD_ADMIN_REQUIRED)'
    );

    // 40. Regular Admin cannot demote Head Admin
    const t40 = await request('PUT', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'student'
    });
    assertTest(
      t40.status === 403 && t40.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot demote Head Admin (403 HEAD_ADMIN_REQUIRED)'
    );

    // 41. Regular Admin cannot suspend or deactivate Head Admin
    const t41Susp = await request('PATCH', `/api/users/admin/${headAdminUser}/status`, { Authorization: `Bearer ${tokenAdmin}` }, {
      toStatus: 'suspended',
      reason: 'Unauthorized suspension'
    });
    const t41Inact = await request('PATCH', `/api/users/admin/${headAdminUser}/status`, { Authorization: `Bearer ${tokenAdmin}` }, {
      toStatus: 'inactive',
      reason: 'Unauthorized deactivation'
    });
    assertTest(
      t41Susp.status === 403 && t41Susp.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      t41Inact.status === 403 && t41Inact.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot suspend or deactivate Head Admin (403 HEAD_ADMIN_REQUIRED)'
    );

    // 42. Regular Admin cannot delete Head Admin
    const t42 = await request('DELETE', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` });
    assertTest(
      t42.status === 403 && t42.body?.code === 'HEAD_ADMIN_REQUIRED',
      'Regular Admin cannot delete Head Admin (403 HEAD_ADMIN_REQUIRED)'
    );

    // 43. Regular Admin cannot register an unregistered reserved Head Admin username (case-insensitive) or rename into it
    const t43Create = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'admin',
      name: 'Fake Head Admin',
      username: `  ${unregHeadAdminUser.toLowerCase()}  `,
      email: `${unregHeadAdminUser}@test.edu`,
      password: 'FakePassword@123'
    });
    const t43Rename = await request('PUT', `/api/users/admin/${secondaryAdminUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      username: unregHeadAdminUser.toLowerCase()
    });
    const t43Pub = await request('POST', '/api/users', {}, {
      role: 'student',
      name: 'Squatter Student',
      username: unregHeadAdminUser.toLowerCase(),
      email: `squat_${timeTag}@test.edu`,
      password: 'FakePassword@123',
      courseYear: '1st Year',
      semester: '1st Semester',
      division: 'Div A'
    });
    const unregExists = await User.findOne({ usernameLower: unregHeadAdminUser.toLowerCase() }).lean();
    assertTest(
      t43Create.status === 403 && t43Create.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      t43Rename.status === 403 && t43Rename.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      t43Pub.status === 403 && t43Pub.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      !unregExists,
      'Reserved Head Admin username cannot be created, renamed into, or squatted by non-Head Admins (403 HEAD_ADMIN_REQUIRED)'
    );

    // 44. Failed attempts do not modify Head Admin account or invalidate Head Admin sessions
    const headAfter = await User.findOne({ username: headAdminUser }).lean();
    const headSessionCheck = await request('GET', '/api/auth/session', { Cookie: headCookiePair });
    const headBearerCheck = await request('GET', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${headToken}` });
    assertTest(
      headAfter &&
      headAfter.passwordHash === headBefore.passwordHash &&
      headAfter.username === headBefore.username &&
      headAfter.email === headBefore.email &&
      headAfter.role === 'admin' &&
      headAfter.status === 'active' &&
      headAfter.tokenVersion === headBefore.tokenVersion &&
      headSessionCheck.status === 200 && headSessionCheck.body?.authenticated === true &&
      headBearerCheck.status === 200,
      'Failed takeover attempts leave Head Admin account, cookie session, and Bearer token intact'
    );

    // 45. Legitimate Head Admin operations continue working (update own name, create reserved Head Admin, suspend/delete regular secondary admin)
    const t45Self = await request('PUT', `/api/users/admin/${headAdminUser}`, { Authorization: `Bearer ${headToken}` }, {
      name: 'Designated Head Admin Updated'
    });
    const t45Provision = await request('POST', '/api/users', { Authorization: `Bearer ${headToken}` }, {
      role: 'admin',
      name: 'Provisioned Head Admin',
      username: unregHeadAdminUser.toLowerCase(),
      email: `${unregHeadAdminUser}@test.edu`,
      password: 'ValidPassword@123'
    });
    const t45SuspendSec = await request('PATCH', `/api/users/admin/${secondaryAdminUser}/status`, { Authorization: `Bearer ${headToken}` }, {
      toStatus: 'suspended',
      reason: 'Head Admin maintenance'
    });
    const t45DeleteSec = await request('DELETE', `/api/users/admin/${secondaryAdminUser}`, { Authorization: `Bearer ${headToken}` });
    assertTest(
      t45Self.status === 200 &&
      t45Provision.status === 201 &&
      t45SuspendSec.status === 200 &&
      t45DeleteSec.status === 200,
      'Legitimate Head Admin operations (self-update, reserved provisioning, secondary admin suspend/delete) succeed'
    );

    // 46. Ordinary Regular Admin management of non-Head Admin accounts remains unchanged
    const ordAdminName = `ordadm_${timeTag}`;
    const t46Create = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'admin',
      name: 'Ordinary Admin',
      username: ordAdminName,
      email: `${ordAdminName}@test.edu`,
      password: 'OrdinaryPassword@123'
    });
    const t46Upd = await request('PUT', `/api/users/admin/${ordAdminName}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      name: 'Ordinary Admin Updated'
    });
    const t46Del = await request('DELETE', `/api/users/admin/${ordAdminName}`, { Authorization: `Bearer ${tokenAdmin}` });
    assertTest(
      t46Create.status === 201 && t46Upd.status === 200 && t46Del.status === 200,
      'Regular Admin continues managing ordinary non-Head Admin accounts normally'
    );

    // -------------------------------------------------------------
    // 10. Step 2H-B: Persistent Session Revocation Cleanup
    // -------------------------------------------------------------
    console.log('\n--- 10. Step 2H-B: Persistent Session Revocation Cleanup ---');
    const sessUser = `sess_u_${timeTag}`;
    const sessPwdOld = 'SessionOld@123';
    const sessPwdNew = 'SessionNew@456';
    const sessHash = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');
    const extractCookiePair = (hdrs) => {
      const first = Array.isArray(hdrs?.['set-cookie']) ? hdrs['set-cookie'][0] : (hdrs?.['set-cookie'] || '');
      const pair = String(first).split(';')[0] || '';
      const eq = pair.indexOf('=');
      return { pair, value: eq >= 0 ? decodeURIComponent(pair.slice(eq + 1)) : '' };
    };

    const sessUserDoc = await User.create({
      id: `id-${sessUser}`,
      role: 'student',
      name: 'Session Test Student',
      username: sessUser,
      usernameLower: sessUser.toLowerCase(),
      email: `${sessUser}@test.edu`,
      passwordHash: await hashPass(sessPwdOld),
      courseYear: '1st Year',
      semester: '1st Semester',
      division: 'Div A',
      status: 'active',
      tokenVersion: 0
    });
    const sessUserId = sessUserDoc.id;
    const sessLoginStale = await request('POST', '/api/auth/login', {}, {
      role: 'student', username: sessUser, password: sessPwdOld
    });
    const staleCookie = extractCookiePair(sessLoginStale.headers);
    const staleBearer = sessLoginStale.body?.token;

    // Bump tokenVersion from 0 -> 1 via password change
    const sessPwdChange = await request('PUT', `/api/users/student/${sessUser}`, { Cookie: staleCookie.pair }, {
      currentPassword: sessPwdOld,
      password: sessPwdNew
    });

    // Create two newer valid sessions at tokenVersion 1
    const sessLoginNew1 = await request('POST', '/api/auth/login', {}, {
      role: 'student', username: sessUser, password: sessPwdNew
    });
    const sessLoginNew2 = await request('POST', '/api/auth/login', {}, {
      role: 'student', username: sessUser, password: sessPwdNew
    });
    const newCookie1 = extractCookiePair(sessLoginNew1.headers);
    const newCookie2 = extractCookiePair(sessLoginNew2.headers);

    const staleHash = sessHash(staleCookie.value);
    const newHash1 = sessHash(newCookie1.value);
    const newHash2 = sessHash(newCookie2.value);

    const dbBeforeStale = await AuthSession.find({ userId: sessUserId }).lean();
    assertTest(
      sessPwdChange.status === 200 &&
      dbBeforeStale.some(s => s.sessionIdHash === staleHash && s.tokenVersion === 0) &&
      dbBeforeStale.some(s => s.sessionIdHash === newHash1 && s.tokenVersion === 1) &&
      dbBeforeStale.some(s => s.sessionIdHash === newHash2 && s.tokenVersion === 1),
      'Test setup created 1 stale (v0) and 2 newer valid (v1) persistent sessions in MongoDB'
    );

    // 48. Stale session rejected (401) and deleted without deleting newer v1 sessions
    const staleTry = await request('GET', `/api/users/student/${sessUser}`, { Cookie: staleCookie.pair });
    const staleClearedHdr = Array.isArray(staleTry.headers['set-cookie']) ? staleTry.headers['set-cookie'].join(';') : String(staleTry.headers['set-cookie'] || '');
    const staleAfterDb = await AuthSession.findOne({ sessionIdHash: staleHash }).lean();
    const new1AfterDb = await AuthSession.findOne({ sessionIdHash: newHash1 }).lean();
    const new2AfterDb = await AuthSession.findOne({ sessionIdHash: newHash2 }).lean();
    assertTest(
      staleTry.status === 401 &&
      String(staleTry.body?.message || '').includes('revoked') &&
      staleClearedHdr.includes('Max-Age=0') &&
      !staleAfterDb &&
      Boolean(new1AfterDb) &&
      Boolean(new2AfterDb),
      'Presenting stale v0 cookie returns 401, deletes stale record, and preserves both newer v1 sessions'
    );

    // 49. Both newer v1 sessions continue authenticating successfully
    const new1Check = await request('GET', `/api/users/student/${sessUser}`, { Cookie: newCookie1.pair });
    const new2Check = await request('GET', '/api/auth/session', { Cookie: newCookie2.pair });
    assertTest(
      new1Check.status === 200 && new2Check.status === 200 && new2Check.body?.authenticated === true,
      'Both newer valid v1 sessions continue authenticating after stale session presentation'
    );

    // 50. Anomalous higher tokenVersion session (providedVersion > expectedVersion) deletes only itself
    const futureRaw = crypto.randomBytes(32).toString('base64url');
    const futureHash = sessHash(futureRaw);
    await AuthSession.create({
      sessionIdHash: futureHash,
      userId: sessUserId,
      role: 'student',
      username: sessUser,
      tokenVersion: 99,
      expiresAt: new Date(Date.now() + 86400000)
    });
    const futureTry = await request('GET', `/api/users/student/${sessUser}`, { Cookie: `cs_session=${futureRaw}` });
    const futureExists = await AuthSession.findOne({ sessionIdHash: futureHash }).lean();
    const validStillExist = await AuthSession.countDocuments({ sessionIdHash: { $in: [newHash1, newHash2] } });
    assertTest(
      futureTry.status === 401 && !futureExists && validStillExist === 2,
      'Anomalous future tokenVersion session is rejected (401), removes only itself, and keeps valid sessions intact'
    );

    // 51. Ordinary invalid and expired sessions rejected cleanly without touching valid sessions
    const expiredRaw = crypto.randomBytes(32).toString('base64url');
    const expiredHash = sessHash(expiredRaw);
    await AuthSession.create({
      sessionIdHash: expiredHash,
      userId: sessUserId,
      role: 'student',
      username: sessUser,
      tokenVersion: 1,
      expiresAt: new Date(Date.now() - 60000)
    });
    const badCookieRes = await request('GET', `/api/users/student/${sessUser}`, { Cookie: 'cs_session=nonexistent_cookie_value' });
    const expCookieRes = await request('GET', `/api/users/student/${sessUser}`, { Cookie: `cs_session=${expiredRaw}` });
    const validAfterBad = await AuthSession.countDocuments({ sessionIdHash: { $in: [newHash1, newHash2] } });
    assertTest(
      badCookieRes.status === 401 && expCookieRes.status === 401 && validAfterBad === 2,
      'Invalid and expired cookies return 401 without affecting valid persistent sessions'
    );

    // 52. Cookie logout revokes only current session; stale Bearer remains revoked (401)
    const logout1 = await request('POST', '/api/auth/logout', { Cookie: newCookie1.pair });
    const new1AfterLogout = await AuthSession.findOne({ sessionIdHash: newHash1 }).lean();
    const new2AfterLogout = await request('GET', '/api/auth/session', { Cookie: newCookie2.pair });
    const staleBearerCheck = await request('GET', `/api/users/student/${sessUser}`, { Authorization: `Bearer ${staleBearer}` });
    assertTest(
      logout1.status === 200 && !new1AfterLogout &&
      new2AfterLogout.status === 200 && new2AfterLogout.body?.authenticated === true &&
      staleBearerCheck.status === 401,
      'Cookie logout deletes only target session while keeping sibling session active and old Bearer revoked (401)'
    );

    // -------------------------------------------------------------
    // 11. Password Length Policy (6-128 chars, string & non-empty)
    // -------------------------------------------------------------
    console.log('\n--- 11. Password Length Policy (6-128 chars, string & non-empty) ---');
    const pwdUser = `pwd_u_${timeTag}`;
    const pwd5 = '12345';
    const pwd6Digits = '123456';
    const pwd6Letters = 'abcdef';
    const pwd128 = 'x'.repeat(128);
    const pwd129 = 'x'.repeat(129);
    const pwdUpdated = 'onlylettersupdated';

    const serverModuleForPwd = require('../server.js');
    assertTest(
      serverModuleForPwd.MIN_PASSWORD_LENGTH === 6 &&
      serverModuleForPwd.MAX_PASSWORD_LENGTH === 128 &&
      typeof serverModuleForPwd.validatePasswordStrength('') === 'string' &&
      typeof serverModuleForPwd.validatePasswordStrength(null) === 'string' &&
      typeof serverModuleForPwd.validatePasswordStrength(123456789012) === 'string' &&
      typeof serverModuleForPwd.validatePasswordStrength(pwd5) === 'string' &&
      serverModuleForPwd.validatePasswordStrength(pwd5).includes('6') &&
      serverModuleForPwd.validatePasswordStrength(pwd6Digits) === null &&
      serverModuleForPwd.validatePasswordStrength(pwd6Letters) === null &&
      serverModuleForPwd.validatePasswordStrength(pwd128) === null &&
      typeof serverModuleForPwd.validatePasswordStrength(pwd129) === 'string' &&
      serverModuleForPwd.validatePasswordStrength(pwd129).includes('128'),
      'validatePasswordStrength enforces 6-128 char bounds, rejects empty/non-string, and allows letters-only or digits-only'
    );

    // 5-char & 129-char passwords rejected on POST /api/users; 6-char & 128-char accepted
    const pwdCreate5 = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'faculty',
      name: 'Pwd Short5 Faculty',
      username: `${pwdUser}_5`,
      email: `${pwdUser}_5@test.edu`,
      subject: 'sub-cs101',
      password: pwd5
    });
    const pwdCreate129 = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'faculty',
      name: 'Pwd Boundary Faculty',
      username: `${pwdUser}_129`,
      email: `${pwdUser}_129@test.edu`,
      subject: 'sub-cs101',
      password: pwd129
    });
    const pwdCreate6 = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'faculty',
      name: 'Pwd Min6 Faculty',
      username: `${pwdUser}_6`,
      email: `${pwdUser}_6@test.edu`,
      subject: 'sub-cs101',
      password: pwd6Digits
    });
    const pwdCreate128 = await request('POST', '/api/users', { Authorization: `Bearer ${tokenAdmin}` }, {
      role: 'faculty',
      name: 'Pwd Boundary Faculty',
      username: pwdUser,
      email: `${pwdUser}@test.edu`,
      subject: 'sub-cs101',
      password: pwd128
    });
    assertTest(
      pwdCreate5.status === 400 && String(pwdCreate5.body?.message || '').includes('6') &&
      pwdCreate129.status === 400 && String(pwdCreate129.body?.message || '').includes('128') &&
      (pwdCreate6.status === 200 || pwdCreate6.status === 201) && pwdCreate6.body?.success === true &&
      (pwdCreate128.status === 200 || pwdCreate128.status === 201) && pwdCreate128.body?.success === true,
      'POST /api/users rejects 5-char and 129-char passwords (400) and accepts 6-char and 128-char passwords'
    );

    // Ensure minimal AcademicStore subject catalog exists before public faculty registration check
    const existingStorePwd = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    if (!existingStorePwd || !Array.isArray(existingStorePwd.subjects) || existingStorePwd.subjects.length === 0) {
      await AcademicStore.updateOne(
        { storeKey: 'default_academic_store' },
        {
          $setOnInsert: {
            storeKey: 'default_academic_store',
            divisions: { '1st Year': ['Div A', 'Div B'] },
            students: {},
            dailyAttendance: [],
            assignments: [],
            notes: [],
            notices: [],
            timetable: []
          },
          $set: {
            subjects: [{ id: 'sub-cs101', name: 'Computer Fundamentals', short: 'CS101', semester: '1st Semester' }]
          }
        },
        { upsert: true }
      );
    }
    const storeForPwdReg = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const pwdFacSubId = storeForPwdReg.subjects[0].id;

    // Public faculty registration enforces 6-128 policy (5 rejected, 6 accepted, 129 rejected)
    const facReg5 = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Reg Short5 Faculty',
      username: `${pwdUser}_r5`,
      email: `${pwdUser}_r5@test.edu`,
      subject: pwdFacSubId,
      password: pwd5
    });
    const facReg129 = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Reg Long129 Faculty',
      username: `${pwdUser}_r129`,
      email: `${pwdUser}_r129@test.edu`,
      subject: pwdFacSubId,
      password: pwd129
    });
    const facReg6 = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Reg Min6 Faculty',
      username: `${pwdUser}_r6`,
      email: `${pwdUser}_r6@test.edu`,
      subject: pwdFacSubId,
      password: pwd6Letters
    });
    assertTest(
      facReg5.status === 400 && String(facReg5.body?.message || '').includes('6') &&
      facReg129.status === 400 && String(facReg129.body?.message || '').includes('128') &&
      (facReg6.status === 200 || facReg6.status === 201) && facReg6.body?.success === true,
      'POST /api/auth/register-faculty rejects 5-char and 129-char passwords (400) and accepts 6-char password'
    );

    // 6-char & 128-char logins succeed; 129-char login rejected (400); existing valid login still succeeds
    const pwdLogin6 = await request('POST', '/api/auth/login', {}, {
      role: 'faculty', username: `${pwdUser}_6`, password: pwd6Digits
    });
    const pwdLogin128 = await request('POST', '/api/auth/login', {}, {
      role: 'faculty', username: pwdUser, password: pwd128
    });
    const pwdLogin129 = await request('POST', '/api/auth/login', {}, {
      role: 'faculty', username: pwdUser, password: pwd129
    });
    const pwdLoginExisting = await request('POST', '/api/auth/login', {}, {
      role: 'student', username: studentA, password: 'NewPassword999!'
    });
    assertTest(
      pwdLogin6.status === 200 && pwdLogin6.body?.success === true &&
      pwdLogin128.status === 200 && pwdLogin128.body?.success === true &&
      pwdLogin129.status === 400 && String(pwdLogin129.body?.message || '').includes('128') &&
      pwdLoginExisting.status === 200 && pwdLoginExisting.body?.success === true,
      'POST /api/auth/login accepts 6-char, 128-char, and existing valid passwords, rejects 129-char password (400)'
    );

    // PUT /api/users password change & admin reset enforce 6-128 bounds and reject 5/129
    const pwdCookie = extractCookiePair(pwdLogin128.headers);
    const pwdPutNew5 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: pwdCookie.pair }, {
      currentPassword: pwd128,
      password: pwd5
    });
    const pwdPutNew129 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: pwdCookie.pair }, {
      currentPassword: pwd128,
      password: pwd129
    });
    const pwdPutCur129 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: pwdCookie.pair }, {
      currentPassword: pwd129,
      password: pwdUpdated
    });
    const pwdPutCurNonStr = await request('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: pwdCookie.pair }, {
      currentPassword: 1234567890,
      password: pwdUpdated
    });
    const pwdPutValid6 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: pwdCookie.pair }, {
      currentPassword: pwd128,
      password: pwd6Letters
    });
    const pwdAdminReset5 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      password: pwd5
    });
    const pwdAdminReset129 = await request('PUT', `/api/users/faculty/${pwdUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      password: pwd129
    });
    const pwdAdminResetValid = await request('PUT', `/api/users/faculty/${pwdUser}`, { Authorization: `Bearer ${tokenAdmin}` }, {
      password: pwdUpdated
    });
    const pwdLoginUpdated = await request('POST', '/api/auth/login', {}, {
      role: 'faculty', username: pwdUser, password: pwdUpdated
    });
    assertTest(
      pwdPutNew5.status === 400 && String(pwdPutNew5.body?.message || '').includes('6') &&
      pwdPutNew129.status === 400 && String(pwdPutNew129.body?.message || '').includes('128') &&
      pwdPutCur129.status === 400 && String(pwdPutCur129.body?.message || '').includes('128') &&
      pwdPutCurNonStr.status === 400 &&
      pwdPutValid6.status === 200 && pwdPutValid6.body?.success === true &&
      pwdAdminReset5.status === 400 && String(pwdAdminReset5.body?.message || '').includes('6') &&
      pwdAdminReset129.status === 400 && String(pwdAdminReset129.body?.message || '').includes('128') &&
      pwdAdminResetValid.status === 200 && pwdAdminResetValid.body?.success === true &&
      pwdLoginUpdated.status === 200 && pwdLoginUpdated.body?.success === true,
      'PUT /api/users enforces 6-128 policy on self-change and admin reset (5/129 rejected, 6/letters-only accepted) and preserves login'
    );

    // Deterministic spy check: over-limit passwords are rejected BEFORE crypto.scrypt is invoked
    const origScrypt = crypto.scrypt;
    const prevSpySkip = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const prevSpySecret = process.env.SESSION_SECRET;
    let scryptCalls = 0;
    let spyServer = null;
    try {
      crypto.scrypt = (...args) => {
        scryptCalls += 1;
        return origScrypt(...args);
      };
      process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
      delete require.cache[require.resolve('../server.js')];
      const spyApp = require('../server.js');
      spyServer = http.createServer(spyApp);
      await new Promise(resolve => spyServer.listen(0, '127.0.0.1', resolve));
      const spyPort = spyServer.address().port;
      const spyReq = (method, reqPath, headers = {}, body = null) => new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1',
          port: spyPort,
          path: reqPath,
          method,
          headers: { 'Content-Type': 'application/json', ...headers }
        }, (res) => {
          let raw = '';
          res.on('data', c => { raw += c; });
          res.on('end', () => {
            let json = null;
            try { json = JSON.parse(raw); } catch (_) {}
            resolve({ status: res.statusCode, headers: res.headers, body: json });
          });
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
      });

      // Confirm spy captures real scrypt invocation on valid login and acquire cookies
      scryptCalls = 0;
      const spyAdminLogin = await spyReq('POST', '/api/auth/login', {}, {
        role: 'admin', username: adminUser, password: testPassword
      });
      const spyAdminCookie = extractCookiePair(spyAdminLogin.headers);
      const spyFacLogin = await spyReq('POST', '/api/auth/login', {}, {
        role: 'faculty', username: pwdUser, password: pwdUpdated
      });
      const spyFacCookie = extractCookiePair(spyFacLogin.headers);
      const validScryptCalls = scryptCalls;

      // Reset counter and test all over-limit password paths
      scryptCalls = 0;
      const spyLogin129 = await spyReq('POST', '/api/auth/login', {}, {
        role: 'faculty', username: pwdUser, password: pwd129
      });
      const spyLoginUnknown129 = await spyReq('POST', '/api/auth/login', {}, {
        role: 'student', username: 'nonexistent_long_pwd_user', password: pwd129
      });
      const spyCreate129 = await spyReq('POST', '/api/users', { Cookie: spyAdminCookie.pair }, {
        role: 'faculty',
        name: 'Spy Faculty',
        username: `spy_${timeTag}`,
        email: `spy_${timeTag}@test.edu`,
        subject: 'sub-cs101',
        password: pwd129
      });
      const spyPutCur129 = await spyReq('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: spyFacCookie.pair }, {
        currentPassword: pwd129,
        password: 'AnotherValid@123'
      });
      const spyPutNew129 = await spyReq('PUT', `/api/users/faculty/${pwdUser}`, { Cookie: spyFacCookie.pair }, {
        currentPassword: pwdUpdated,
        password: pwd129
      });

      assertTest(
        spyAdminLogin.status === 200 &&
        spyFacLogin.status === 200 &&
        validScryptCalls === 2 &&
        spyLogin129.status === 400 &&
        spyLoginUnknown129.status === 400 &&
        spyCreate129.status === 400 &&
        spyPutCur129.status === 400 &&
        spyPutNew129.status === 400 &&
        scryptCalls === 0,
        'Over-limit (129-char) login, creation, and password-change requests are rejected before invoking scrypt (0 calls)'
      );
    } finally {
      crypto.scrypt = origScrypt;
      if (spyServer) await new Promise(resolve => spyServer.close(resolve));
      if (prevSpySkip === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = prevSpySkip;
      if (prevSpySecret === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = prevSpySecret;
    }

    // -------------------------------------------------------------
    // 12. Step 2H-D: Session Attributes, Fixation, Sliding Refresh,
    //     Missing tokenVersion, CSRF & Mid-Request DB Outage
    // -------------------------------------------------------------
    console.log('\n--- 12. Step 2H-D: Session Lifecycle & CSRF Regression Coverage ---');
    const csrfUser = `csrf_u_${timeTag}`;
    const csrfPwd = 'CsrfSecure@123';
    const csrfUserDoc = await User.create({
      id: `id-${csrfUser}`,
      role: 'student',
      name: 'CSRF Test Student',
      username: csrfUser,
      usernameLower: csrfUser.toLowerCase(),
      email: `${csrfUser}@test.edu`,
      passwordHash: await hashPass(csrfPwd),
      courseYear: '1st Year',
      semester: '1st Semester',
      division: 'Div A',
      status: 'active',
      tokenVersion: 0
    });
    const csrfUserId = csrfUserDoc.id;

    // 12.1 Persistent session creation, Set-Cookie attributes, and hashed-only DB storage
    const sessLogin1 = await request('POST', '/api/auth/login', {
      'User-Agent': 'CampusSphere-TestAgent/1.0'
    }, {
      role: 'student', username: csrfUser, password: csrfPwd
    });
    const setCookieRaw1 = Array.isArray(sessLogin1.headers['set-cookie'])
      ? sessLogin1.headers['set-cookie'].find(c => String(c).startsWith('cs_session=')) || ''
      : String(sessLogin1.headers['set-cookie'] || '');
    const csrfCookie1 = extractCookiePair({ 'set-cookie': setCookieRaw1 });
    const csrfHash1 = sessHash(csrfCookie1.value);
    const dbSess1 = await AuthSession.findOne({ sessionIdHash: csrfHash1 }).lean();
    const maxAgeMatch = setCookieRaw1.match(/Max-Age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
    const expectedMaxDaysRaw = Number(process.env.SESSION_MAX_AGE_DAYS || 30);
    const expectedMaxDays = Number.isFinite(expectedMaxDaysRaw)
      ? Math.min(90, Math.max(1, Math.floor(expectedMaxDaysRaw)))
      : 30;
    const expectedMaxSec = expectedMaxDays * 86400;
    const hasSecureAttr = /;\s*Secure\b/i.test(setCookieRaw1);
    assertTest(
      sessLogin1.status === 200 &&
      csrfCookie1.value.length >= 32 &&
      /;\s*Path=\//i.test(setCookieRaw1) &&
      /;\s*HttpOnly\b/i.test(setCookieRaw1) &&
      /;\s*SameSite=Lax\b/i.test(setCookieRaw1) &&
      /;\s*Expires=/i.test(setCookieRaw1) &&
      maxAgeSec >= expectedMaxSec - 60 && maxAgeSec <= expectedMaxSec + 5 &&
      !hasSecureAttr &&
      Boolean(dbSess1) &&
      !JSON.stringify(dbSess1).includes(csrfCookie1.value) &&
      dbSess1.userId === csrfUserId &&
      dbSess1.role === 'student' &&
      dbSess1.username === csrfUser &&
      dbSess1.tokenVersion === 0 &&
      dbSess1.userAgent === 'CampusSphere-TestAgent/1.0' &&
      dbSess1.createdAt && dbSess1.lastActiveAt && dbSess1.expiresAt &&
      (new Date(dbSess1.expiresAt).getTime() - new Date(dbSess1.createdAt).getTime()) >= (expectedMaxSec - 60) * 1000,
      'Login emits hardened cs_session cookie (HttpOnly, SameSite=Lax, Path=/, Max-Age, Expires, no Secure on HTTP) and stores only SHA-256 hash in MongoDB'
    );

    // 12.2 Session fixation prevention: re-login with existing cookie replaces and deletes prior session
    const sessLogin2 = await request('POST', '/api/auth/login', {
      Cookie: csrfCookie1.pair
    }, {
      role: 'student', username: csrfUser, password: csrfPwd
    });
    const csrfCookie2 = extractCookiePair(sessLogin2.headers);
    const csrfHash2 = sessHash(csrfCookie2.value);
    const oldFixDoc = await AuthSession.findOne({ sessionIdHash: csrfHash1 }).lean();
    const newFixDoc = await AuthSession.findOne({ sessionIdHash: csrfHash2 }).lean();
    const oldFixTry = await request('GET', `/api/users/student/${csrfUser}`, { Cookie: csrfCookie1.pair });
    const oldFixClear = Array.isArray(oldFixTry.headers['set-cookie']) ? oldFixTry.headers['set-cookie'].join(';') : String(oldFixTry.headers['set-cookie'] || '');
    const newFixTry = await request('GET', `/api/users/student/${csrfUser}`, { Cookie: csrfCookie2.pair });
    assertTest(
      sessLogin2.status === 200 &&
      csrfCookie2.value &&
      csrfCookie2.value !== csrfCookie1.value &&
      !oldFixDoc &&
      Boolean(newFixDoc) &&
      oldFixTry.status === 401 &&
      /Max-Age=0/i.test(oldFixClear) &&
      newFixTry.status === 200,
      'Re-login with existing cs_session cookie deletes prior session, rotates cookie value, and invalidates old cookie (session fixation prevention)'
    );

    // 12.3 Expired session document is cleaned up from MongoDB and cookie is cleared
    const expCleanupRaw = crypto.randomBytes(32).toString('base64url');
    const expCleanupHash = sessHash(expCleanupRaw);
    await AuthSession.create({
      sessionIdHash: expCleanupHash,
      userId: csrfUserId,
      role: 'student',
      username: csrfUser,
      tokenVersion: 0,
      expiresAt: new Date(Date.now() - 60000)
    });
    const expCleanupRes = await request('GET', `/api/users/student/${csrfUser}`, { Cookie: `cs_session=${expCleanupRaw}` });
    const expCleanupHdr = Array.isArray(expCleanupRes.headers['set-cookie']) ? expCleanupRes.headers['set-cookie'].join(';') : String(expCleanupRes.headers['set-cookie'] || '');
    let expCleanupDoc = await AuthSession.findOne({ sessionIdHash: expCleanupHash }).lean();
    for (let i = 0; i < 10 && expCleanupDoc; i++) {
      await wait(50);
      expCleanupDoc = await AuthSession.findOne({ sessionIdHash: expCleanupHash }).lean();
    }
    assertTest(
      expCleanupRes.status === 401 && /Max-Age=0/i.test(expCleanupHdr) && !expCleanupDoc,
      'Expired session returns 401, emits Max-Age=0 cookie clear, and removes expired AuthSession document from MongoDB'
    );

    // 12.4 Sliding expiration refresh: skipped when lastActiveAt < 24h, applied when >= 24h
    const noRefreshRes = await request('GET', '/api/auth/session', { Cookie: csrfCookie2.pair });
    const docAfterNoRefresh = await AuthSession.findOne({ sessionIdHash: csrfHash2 }).lean();
    const noRefreshSetCookie = Boolean(noRefreshRes.headers['set-cookie']);

    const staleActiveDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const shortenedExpDate = new Date(Date.now() + (expectedMaxDays - 2) * 86400 * 1000);
    await AuthSession.updateOne(
      { sessionIdHash: csrfHash2 },
      { $set: { lastActiveAt: staleActiveDate, expiresAt: shortenedExpDate } }
    );
    const refreshBeforeMs = Date.now();
    const refreshRes = await request('GET', '/api/auth/session', { Cookie: csrfCookie2.pair });
    const refreshSetCookie = Array.isArray(refreshRes.headers['set-cookie'])
      ? refreshRes.headers['set-cookie'].find(c => String(c).startsWith('cs_session=')) || ''
      : String(refreshRes.headers['set-cookie'] || '');
    const docAfterRefresh = await AuthSession.findOne({ sessionIdHash: csrfHash2 }).lean();
    assertTest(
      noRefreshRes.status === 200 && noRefreshRes.body?.authenticated === true &&
      !noRefreshSetCookie &&
      new Date(docAfterNoRefresh.expiresAt).getTime() === new Date(newFixDoc.expiresAt).getTime() &&
      refreshRes.status === 200 && refreshRes.body?.authenticated === true &&
      refreshSetCookie.startsWith(`cs_session=${encodeURIComponent(csrfCookie2.value)}`) &&
      /;\s*HttpOnly\b/i.test(refreshSetCookie) &&
      /;\s*SameSite=Lax\b/i.test(refreshSetCookie) &&
      new Date(docAfterRefresh.lastActiveAt).getTime() >= refreshBeforeMs - 2000 &&
      new Date(docAfterRefresh.expiresAt).getTime() > shortenedExpDate.getTime() + 24 * 60 * 60 * 1000,
      'Sliding refresh skips reissuing within 24h and updates lastActiveAt/expiresAt + reissues cookie after >= 24h'
    );

    // 12.5 Legacy AuthSession missing tokenVersion field ($exists: false branch) is deleted without touching valid v1 sibling
    await User.updateOne({ id: csrfUserId }, { $set: { tokenVersion: 1 } });
    const v1Login = await request('POST', '/api/auth/login', {}, {
      role: 'student', username: csrfUser, password: csrfPwd
    });
    const v1Cookie = extractCookiePair(v1Login.headers);
    const v1Bearer = v1Login.body?.token;
    const v1Hash = sessHash(v1Cookie.value);
    const legacyNoVerRaw = crypto.randomBytes(32).toString('base64url');
    const legacyNoVerHash = sessHash(legacyNoVerRaw);
    await AuthSession.collection.insertOne({
      sessionIdHash: legacyNoVerHash,
      userId: csrfUserId,
      role: 'student',
      username: csrfUser,
      createdAt: new Date(),
      lastActiveAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000)
    });
    const legacyTry = await request('GET', `/api/users/student/${csrfUser}`, { Cookie: `cs_session=${legacyNoVerRaw}` });
    const legacyAfter = await AuthSession.findOne({ sessionIdHash: legacyNoVerHash }).lean();
    const v1AfterLegacy = await AuthSession.findOne({ sessionIdHash: v1Hash }).lean();
    const v1CheckAfterLegacy = await request('GET', `/api/users/student/${csrfUser}`, { Cookie: v1Cookie.pair });
    assertTest(
      v1Login.status === 200 &&
      legacyTry.status === 401 &&
      !legacyAfter &&
      Boolean(v1AfterLegacy) &&
      v1CheckAfterLegacy.status === 200,
      'Legacy AuthSession missing tokenVersion ($exists: false) is rejected (401), deleted, and preserves valid v1 sibling session'
    );

    // 12.6 Cookie-authenticated CSRF protection: Sec-Fetch-Site, Referer, Origin: null, safe GET, and Bearer exemption
    const csrfCrossSiteNoOrigin = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      'Sec-Fetch-Site': 'cross-site'
    }, { name: 'Blocked CrossSite 1' });
    const csrfCrossSiteWithOrigin = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      'Sec-Fetch-Site': 'cross-site',
      Origin: `http://localhost:${TEST_PORT}`
    }, { name: 'Blocked CrossSite 2' });
    const csrfEvilReferer = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      Referer: 'https://evil.example/attack'
    }, { name: 'Blocked Evil Referer' });
    const csrfMalformedReferer = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      Referer: 'not-a-valid-url'
    }, { name: 'Blocked Malformed Referer' });
    const csrfNullOrigin = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      Origin: 'null'
    }, { name: 'Blocked Null Origin' });
    const csrfEvilLogout = await request('POST', '/api/auth/logout', {
      Cookie: v1Cookie.pair,
      Referer: 'https://evil.example/logout'
    });
    const userAfterBlocked = await User.findOne({ id: csrfUserId }).lean();
    const v1AfterBlockedLogout = await AuthSession.findOne({ sessionIdHash: v1Hash }).lean();
    assertTest(
      csrfCrossSiteNoOrigin.status === 403 && csrfCrossSiteNoOrigin.body?.code === 'CSRF_ORIGIN_REJECTED' &&
      csrfCrossSiteWithOrigin.status === 403 && csrfCrossSiteWithOrigin.body?.code === 'CSRF_ORIGIN_REJECTED' &&
      csrfEvilReferer.status === 403 && csrfEvilReferer.body?.code === 'CSRF_ORIGIN_REJECTED' &&
      csrfMalformedReferer.status === 403 && csrfMalformedReferer.body?.code === 'CSRF_ORIGIN_REJECTED' &&
      csrfNullOrigin.status === 403 &&
      csrfEvilLogout.status === 403 && csrfEvilLogout.body?.code === 'CSRF_ORIGIN_REJECTED' &&
      userAfterBlocked.name === 'CSRF Test Student' &&
      Boolean(v1AfterBlockedLogout),
      'Cookie-authenticated mutations reject Sec-Fetch-Site: cross-site, untrusted/malformed Referer, Origin: null, and cross-site logout without mutating state'
    );

    const csrfSafeGet = await request('GET', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      'Sec-Fetch-Site': 'cross-site',
      Referer: 'https://evil.example/view'
    });
    const csrfSameOriginPut = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      'Sec-Fetch-Site': 'same-origin',
      Origin: `http://localhost:${TEST_PORT}`
    }, { name: 'CSRF SameOrigin OK' });
    const csrfSameRefererPut = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair,
      Referer: `http://localhost:${TEST_PORT}/portal`
    }, { name: 'CSRF SameReferer OK' });
    const csrfNoHeaderPut = await request('PUT', `/api/users/student/${csrfUser}`, {
      Cookie: v1Cookie.pair
    }, { name: 'CSRF NonBrowser OK' });
    const csrfBearerCrossSite = await request('PUT', `/api/users/student/${csrfUser}`, {
      Authorization: `Bearer ${v1Bearer}`,
      'Sec-Fetch-Site': 'cross-site',
      Referer: 'https://evil.example/api'
    }, { name: 'Bearer CrossSite OK' });
    assertTest(
      csrfSafeGet.status === 200 &&
      csrfSameOriginPut.status === 200 &&
      csrfSameRefererPut.status === 200 &&
      csrfNoHeaderPut.status === 200 &&
      csrfBearerCrossSite.status === 200,
      'CSRF check allows safe GET, same-origin Origin/Referer, non-browser cookie requests without Origin/Referer, and Bearer-authenticated mutations'
    );

    // 12.7 Mid-request MongoDB connectivity failure during AuthSession lookup returns 503 SERVICE_UNAVAILABLE without clearing cookie
    const origFindOne = AuthSession.findOne;
    const prevMidSkip = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const prevMidSec = process.env.SESSION_SECRET;
    let midServer = null;
    try {
      process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
      delete require.cache[require.resolve('../server.js')];
      const midApp = require('../server.js');
      midServer = http.createServer(midApp);
      await new Promise(resolve => midServer.listen(0, '127.0.0.1', resolve));
      const midPort = midServer.address().port;
      AuthSession.findOne = () => ({
        lean: async () => {
          const e = new Error('Simulated MongoDB network outage');
          e.name = 'MongoNetworkError';
          throw e;
        }
      });
      const midOutageResp = await new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1',
          port: midPort,
          path: `/api/users/student/${csrfUser}`,
          method: 'GET',
          headers: { Cookie: v1Cookie.pair }
        }, (res) => {
          let raw = '';
          res.on('data', c => { raw += c; });
          res.on('end', () => {
            let body = null;
            try { body = JSON.parse(raw); } catch (_) {}
            resolve({ status: res.statusCode, headers: res.headers, body });
          });
        });
        req.on('error', reject);
        req.end();
      });
      assertTest(
        midOutageResp.status === 503 &&
        midOutageResp.body?.code === 'SERVICE_UNAVAILABLE' &&
        !midOutageResp.headers['set-cookie'],
        'Mid-request MongoNetworkError during AuthSession lookup returns 503 SERVICE_UNAVAILABLE without clearing cs_session cookie'
      );
    } finally {
      AuthSession.findOne = origFindOne;
      if (midServer) await new Promise(resolve => midServer.close(resolve));
      if (prevMidSkip === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = prevMidSkip;
      if (prevMidSec === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = prevMidSec;
    }

    // -------------------------------------------------------------
    // 13. Step 2I-B: Reserved Head Admin Username Protection
    //     (Public Faculty Self-Registration & User Migration Preflight)
    // -------------------------------------------------------------
    console.log('\n--- 13. Step 2I-B: Reserved Head Admin Username Protection ---');
    const headSnapBefore = await User.findOne({ username: headAdminUser }).lean();
    const normalRegFacUser = `reg_fac_ok_${timeTag}`;
    const migBatchStu = `mig_b_stu_${timeTag}`;
    const migBatchFac = `mig_b_fac_${timeTag}`;
    const migBatchVarStu = `mig_bv_stu_${timeTag}`;
    const migEscStu = `mig_esc_stu_${timeTag}`;
    const migSkipOkStu = `mig_skok_${timeTag}`;
    const migHeadOkStu = `mig_hdok_${timeTag}`;

    // Ensure minimal AcademicStore catalog exists so normal faculty registration can be verified end-to-end
    const existingStore = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    if (!existingStore || !Array.isArray(existingStore.subjects) || existingStore.subjects.length === 0) {
      await AcademicStore.updateOne(
        { storeKey: 'default_academic_store' },
        {
          $setOnInsert: {
            storeKey: 'default_academic_store',
            divisions: { '1st Year': ['Div A', 'Div B'] },
            students: {},
            dailyAttendance: [],
            assignments: [],
            notes: [],
            notices: [],
            timetable: []
          },
          $set: {
            subjects: [{ id: 'sub-cs101', name: 'Computer Fundamentals', short: 'CS101', semester: '1st Semester' }]
          }
        },
        { upsert: true }
      );
    }
    const storeForFacReg = await AcademicStore.findOne({ storeKey: 'default_academic_store' }).lean();
    const validFacSubId = storeForFacReg.subjects[0].id;

    // 13.1 Public faculty registration rejects unregistered reserved username, mixed-case/whitespace variants, and already-registered Head Admin username (no 409 oracle)
    const regUnreg = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Squatter Faculty',
      username: reservedSlotUser,
      email: `${reservedSlotUser}@test.edu`,
      password: 'ValidPassword@123',
      subject: validFacSubId
    });
    const regMixedWs = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Squatter Faculty 2',
      username: `  ${reservedSlotUser.toUpperCase()}  `,
      email: `${reservedSlotUser}_2@test.edu`,
      password: 'ValidPassword@123',
      subject: validFacSubId
    });
    const regExistingHead = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Existing Head Probe',
      username: headAdminUser,
      email: `${headAdminUser}_probe@test.edu`,
      password: 'ValidPassword@123',
      subject: validFacSubId
    });
    const regExistingHeadVar = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Existing Head Probe 2',
      username: `  ${headAdminUser.toUpperCase()}  `,
      email: `${headAdminUser}_probe2@test.edu`,
      password: 'ValidPassword@123',
      subject: validFacSubId
    });
    const resSlotAfterReg = await User.findOne({ usernameLower: reservedSlotUser.toLowerCase() }).lean();
    assertTest(
      regUnreg.status === 403 && regUnreg.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      regMixedWs.status === 403 && regMixedWs.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      regExistingHead.status === 403 && regExistingHead.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      regExistingHeadVar.status === 403 && regExistingHeadVar.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      !resSlotAfterReg,
      'Public faculty registration blocks unregistered, mixed-case/whitespace, and already-registered reserved Head Admin usernames (403 HEAD_ADMIN_REQUIRED, no 409 oracle)'
    );

    // 13.2 Normal non-reserved public faculty registration still succeeds
    const regNormalFac = await request('POST', '/api/auth/register-faculty', {}, {
      name: 'Legit Pending Faculty',
      username: normalRegFacUser,
      email: `${normalRegFacUser}@test.edu`,
      password: 'ValidPassword@123',
      subjects: [validFacSubId]
    });
    const regNormalDoc = await User.findOne({ usernameLower: normalRegFacUser.toLowerCase() }).lean();
    assertTest(
      regNormalFac.status === 201 &&
      regNormalFac.body?.pendingApproval === true &&
      Boolean(regNormalDoc) &&
      regNormalDoc.role === 'faculty' &&
      regNormalDoc.status === 'pending',
      'Normal non-reserved public faculty registration still succeeds (201 pending faculty)'
    );

    // 13.3 Regular Admin migration batch preflight blocks reserved student/faculty & mixed-case/whitespace variants with zero DB writes
    const migResStu = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [
          { name: 'Valid First Student', username: migBatchStu, email: `${migBatchStu}@test.edu` },
          { name: 'Reserved Student', username: reservedSlotUser, email: `${reservedSlotUser}_ms@test.edu` }
        ]
      }
    });
    const migResFac = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        faculty: [
          { name: 'Valid First Faculty', username: migBatchFac, email: `${migBatchFac}@test.edu`, subject: validFacSubId },
          { name: 'Reserved Faculty', username: reservedSlotUser, email: `${reservedSlotUser}_mf@test.edu`, subject: validFacSubId }
        ]
      }
    });
    const migResVar = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [
          { name: 'Valid Var Student', username: migBatchVarStu, email: `${migBatchVarStu}@test.edu` },
          { name: 'Reserved Var Student', username: `  ${reservedSlotUser.toUpperCase()}  `, email: `${reservedSlotUser}_mv@test.edu` }
        ]
      }
    });
    const partialWriteCount = await User.countDocuments({
      usernameLower: {
        $in: [migBatchStu, migBatchFac, migBatchVarStu, reservedSlotUser].map(u => u.toLowerCase())
      }
    });
    assertTest(
      migResStu.status === 403 && migResStu.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      migResFac.status === 403 && migResFac.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      migResVar.status === 403 && migResVar.body?.code === 'HEAD_ADMIN_REQUIRED' &&
      partialWriteCount === 0,
      'Regular Admin migration rejects reserved student, faculty, and mixed-case/whitespace batches before any writes (403 HEAD_ADMIN_REQUIRED, 0 DB writes)'
    );

    // 13.4 Existing admin migration prohibitions remain intact with zero partial writes on role escalation
    const migAdminArr = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: { admin: [{ name: 'Bad Admin', username: `bad_mig_adm_${timeTag}`, email: `bad_mig_adm_${timeTag}@test.edu` }] }
    });
    const migRoleEsc = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [
          { name: 'Valid Before Escalation', username: migEscStu, email: `${migEscStu}@test.edu` },
          { name: 'Escalated Admin', username: `esc_mig_${timeTag}`, role: 'admin', email: `esc_mig_${timeTag}@test.edu` }
        ]
      }
    });
    const escWriteCount = await User.countDocuments({
      usernameLower: { $in: [migEscStu, `bad_mig_adm_${timeTag}`, `esc_mig_${timeTag}`].map(u => u.toLowerCase()) }
    });
    assertTest(
      migAdminArr.status === 403 && migAdminArr.body?.code === 'ADMIN_MIGRATION_PROHIBITED' &&
      migRoleEsc.status === 403 && migRoleEsc.body?.code === 'ROLE_ESCALATION_PROHIBITED' &&
      escWriteCount === 0,
      'Admin migration prohibitions (users.admin and item.role=admin) remain enforced with zero partial writes'
    );

    // 13.5 Regular Admin migration safely skips already-registered Head Admin while inserting valid non-reserved rows
    const migSkipExisting = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${tokenAdmin}` }, {
      users: {
        student: [
          { name: 'Collision Overwrite Attempt', username: headAdminUser, email: `collide_${timeTag}@test.edu` },
          { name: 'Valid After Skip', username: migSkipOkStu, email: `${migSkipOkStu}@test.edu` }
        ]
      }
    });
    const migSkipDoc = await User.findOne({ usernameLower: migSkipOkStu.toLowerCase() }).lean();
    assertTest(
      migSkipExisting.status === 200 && migSkipExisting.body?.success === true &&
      migSkipExisting.body?.added === 1 &&
      Boolean(migSkipDoc),
      'Regular Admin migration safely skips already-registered Head Admin and creates valid non-reserved records'
    );

    // 13.6 Designated Head Admin provisioning & migration remain functional and existing Head Admin record is untouched
    const headSnapAfterRejected = await User.findOne({ username: headAdminUser }).lean();
    const headMigrate = await request('POST', '/api/users/migrate', { Authorization: `Bearer ${headToken}` }, {
      users: {
        student: [
          { name: 'Head Admin Valid Student', username: migHeadOkStu, email: `${migHeadOkStu}@test.edu` },
          { name: 'Head Admin Reserved Entry', username: headMigSlotUser, email: `${headMigSlotUser}@test.edu` }
        ]
      }
    });
    const headProvisionRes = await request('POST', '/api/users', { Authorization: `Bearer ${headToken}` }, {
      role: 'admin',
      name: 'Provisioned Reserved Admin',
      username: reservedSlotUser,
      email: `${reservedSlotUser}@test.edu`,
      password: 'HeadProvision@123'
    });
    const headMigDoc = await User.findOne({ usernameLower: headMigSlotUser.toLowerCase() }).lean();
    const headProvDoc = await User.findOne({ usernameLower: reservedSlotUser.toLowerCase() }).lean();
    assertTest(
      Boolean(headSnapBefore) && Boolean(headSnapAfterRejected) &&
      headSnapAfterRejected.role === headSnapBefore.role &&
      headSnapAfterRejected.name === headSnapBefore.name &&
      headSnapAfterRejected.email === headSnapBefore.email &&
      headSnapAfterRejected.passwordHash === headSnapBefore.passwordHash &&
      headSnapAfterRejected.status === headSnapBefore.status &&
      headSnapAfterRejected.tokenVersion === headSnapBefore.tokenVersion &&
      headMigrate.status === 200 && headMigrate.body?.added === 2 && Boolean(headMigDoc) &&
      (headProvisionRes.status === 200 || headProvisionRes.status === 201) &&
      headProvDoc?.role === 'admin',
      'Existing Head Admin record remains intact after all rejected attempts; designated Head Admin migration and reserved provisioning continue working'
    );

    // 53. MongoDB disconnection still fails closed with 503 SERVICE_UNAVAILABLE without clearing cookie
    const prevSkipEnv = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const prevSecEnv = process.env.SESSION_SECRET;
    process.env.CAMPUSSPHERE_SKIP_STARTUP = '1';
    process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    let outageServer = null;
    try {
      await User.deleteMany({
        username: {
          $in: [studentA, studentB, facultyA, facultyB, adminUser, headAdminUser, unregHeadAdminUser.toLowerCase(), reservedSlotUser.toLowerCase(), headMigSlotUser.toLowerCase(), secondaryAdminUser, `ordadm_${timeTag}`, `mig_stu_${timeTag}`, sessUser, `pwd_u_${timeTag}`, `spy_${timeTag}`, `csrf_u_${timeTag}`, `reg_fac_ok_${timeTag}`, `mig_b_stu_${timeTag}`, `mig_b_fac_${timeTag}`, `mig_bv_stu_${timeTag}`, `mig_esc_stu_${timeTag}`, `mig_skok_${timeTag}`, `mig_hdok_${timeTag}`]
        }
      });
      await AuthSession.deleteMany({ userId: { $in: [sessUserId, csrfUserId] } });
      await mongoose.disconnect();
      const outageApp = require('../server.js');
      outageServer = http.createServer(outageApp);
      await new Promise(resolve => outageServer.listen(0, '127.0.0.1', resolve));
      const outagePort = outageServer.address().port;
      const outageResp = await new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1',
          port: outagePort,
          path: '/api/auth/session',
          method: 'GET',
          headers: { Cookie: newCookie2.pair }
        }, (res) => {
          let raw = '';
          res.on('data', c => { raw += c; });
          res.on('end', () => {
            let body = null;
            try { body = JSON.parse(raw); } catch (_) {}
            resolve({ status: res.statusCode, headers: res.headers, body });
          });
        });
        req.on('error', reject);
        req.end();
      });
      assertTest(
        outageResp.status === 503 && !outageResp.headers['set-cookie'],
        'MongoDB outage fails closed with 503 without clearing cs_session cookie'
      );
      const outageProtectedCookie = await new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1',
          port: outagePort,
          path: `/api/users/student/${csrfUser}`,
          method: 'GET',
          headers: { Cookie: v1Cookie.pair }
        }, (res) => {
          res.resume();
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
        });
        req.on('error', reject);
        req.end();
      });
      const outageProtectedBearer = await new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1',
          port: outagePort,
          path: `/api/users/student/${csrfUser}`,
          method: 'GET',
          headers: { Authorization: `Bearer ${v1Bearer}` }
        }, (res) => {
          res.resume();
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
        });
        req.on('error', reject);
        req.end();
      });
      assertTest(
        outageProtectedCookie.status === 503 && !outageProtectedCookie.headers['set-cookie'] &&
        outageProtectedBearer.status === 503,
        'MongoDB outage returns 503 (not 401) on protected routes for both cookie (without clearing) and Bearer auth'
      );
    } finally {
      if (outageServer) await new Promise(resolve => outageServer.close(resolve));
      if (prevSkipEnv === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = prevSkipEnv;
      if (prevSecEnv === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = prevSecEnv;
    }

    console.log(`\n==============================================`);
    console.log(`Results: ${testPassedCount} / ${testTotalCount} tests passed.`);
    console.log(`==============================================\n`);

  } finally {
    // Clean up test users
    try {
      if (mongoose.connection.readyState !== 0) {
        await User.deleteMany({
          username: {
            $in: [studentA, studentB, facultyA, facultyB, adminUser, headAdminUser, unregHeadAdminUser.toLowerCase(), reservedSlotUser.toLowerCase(), headMigSlotUser.toLowerCase(), secondaryAdminUser, `ordadm_${timeTag}`, `mig_stu_${timeTag}`, `sess_u_${timeTag}`, `pwd_u_${timeTag}`, `spy_${timeTag}`, `csrf_u_${timeTag}`, `reg_fac_ok_${timeTag}`, `mig_b_stu_${timeTag}`, `mig_b_fac_${timeTag}`, `mig_bv_stu_${timeTag}`, `mig_esc_stu_${timeTag}`, `mig_skok_${timeTag}`, `mig_hdok_${timeTag}`]
          }
        });
        await AuthSession.deleteMany({ username: { $in: [`sess_u_${timeTag}`, `csrf_u_${timeTag}`] } });
        await mongoose.disconnect();
      }
      await replSet.stop();
    } catch (cleanErr) {
      console.warn('Cleanup warning:', cleanErr.message);
    }
    serverProc.kill();
  }

  if (testPassedCount !== testTotalCount) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
