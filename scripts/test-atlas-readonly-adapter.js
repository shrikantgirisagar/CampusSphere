// scripts/test-atlas-readonly-adapter.js
// Local & Synthetic Test Suite for the Separate Read-Only MongoDB Adapter
// CampusSphere — Phase 8 Section 3.3.3.20 (Round 3.28)
//
// Strictly uses synthetic fixtures, mocks, and an isolated disposable local MongoMemoryServer on 127.0.0.1.
// MongoDB Atlas access is strictly prohibited and blocked at runtime.

const assert = require("assert");
const crypto = require("crypto");
const { EventEmitter } = require("events");
const mongoose = require("mongoose");
const { MongoMemoryServer, MongoMemoryReplSet } = require("mongodb-memory-server");
const { spawnSync } = require("child_process");
const path = require("path");

process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST = "1";

const baselineConnCount = mongoose.connections.length;
const baselineReadyStates = mongoose.connections.map(c => c.readyState);

const adapter = require("./adapters/atlas-readonly-adapter");
const {
  LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
  APPROVED_COLLECTION_MAP,
  APPROVED_REAL_COLLECTION_NAMES,
  createScrubbedMongoError,
  isForbiddenIpAddress,
  validateConnectionTarget,
  verifySrvAndTxtRecords,
  createSafeDnsLookup,
  createSafeCheckServerIdentity,
  evaluateEffectivePrivileges,
  buildAcademicStoreMinimizationPipeline,
  reconstructAcademicStoreDocFromAggregation,
  createReadOnlyCollectionFacade,
  runReadOnlyAcademicStoreAudit
} = adapter;

const cliModule = require("./audit-academic-store-atlas");

const {
  PRIMARY_PROJECTIONS,
  RECONCILIATION_STATUSES,
  auditAcademicStoreConsistency
} = require("./audit-academic-store-consistency");

const TEST_HOST = "127.0.0.1";
const TEST_DB = "campussphere_readonly_adapter_test";

let passed = 0;
let failed = 0;
let mongod = null;
let seedConn = null;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    failed++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    failed++;
  }
}

function makeCleanPrivilegesDoc(overrides = {}) {
  return {
    ok: 1,
    authInfo: {
      authenticatedUsers: [{ user: "readonly_audit_svc", db: "admin" }],
      authenticatedUserRoles: [{ role: "campusAuditReadRole", db: TEST_DB }],
      authenticatedUserPrivileges: [
        { resource: { db: TEST_DB, collection: "" }, actions: ["listCollections"] },
        ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({
          resource: { db: TEST_DB, collection: col },
          actions: ["find", "killCursors"]
        }))
      ],
      ...(overrides.authInfo || {})
    }
  };
}

async function resetAllCollections(db) {
  for (const colName of APPROVED_REAL_COLLECTION_NAMES) {
    const exists = (await db.listCollections({ name: colName }, { nameOnly: true }).toArray()).length > 0;
    if (!exists) {
      await db.createCollection(colName);
    } else {
      await db.collection(colName).deleteMany({});
    }
  }
}

async function seedCleanBaselineData(db) {
  await resetAllCollections(db);
  const y1Id = new mongoose.Types.ObjectId();
  const y2Id = new mongoose.Types.ObjectId();

  await db.collection("academicyears").insertMany([
    { _id: y1Id, yearCode: "2025–26", status: "completed", startDate: new Date("2025-06-01"), endDate: new Date("2026-05-31") },
    { _id: y2Id, yearCode: "2026–27", status: "active", startDate: new Date("2026-06-01"), endDate: new Date("2027-05-31") }
  ]);
  await db.collection("users").insertOne({
    _id: new mongoose.Types.ObjectId(),
    id: "stu_1",
    role: "student",
    name: "Private Student Fullname",
    email: "private@campus.edu",
    passwordHash: "$2b$10$secret_hash_value",
    username: "alice_bca",
    usernameLower: "alice_bca",
    academicYear: "2026–27"
  });
  await db.collection("attendances").insertOne({
    _id: new mongoose.Types.ObjectId(),
    attendanceId: "att_1",
    academicYear: "2026–27",
    academicYearId: y2Id,
    subject: "cprog",
    division: "Div A",
    semester: "1st Semester",
    isoDate: "2026-08-10"
  });
  await db.collection("marks").insertOne({
    _id: new mongoose.Types.ObjectId(),
    markId: "2026–27_alice_bca_java",
    studentUsername: "alice_bca",
    subject: "java",
    internal1: 19,
    total: 48,
    academicYear: "2026–27",
    academicYearId: y2Id
  });
  await db.collection("assignments").insertOne({
    _id: new mongoose.Types.ObjectId(),
    assignmentId: "asgn_1_alice_bca",
    id: "asgn_1",
    student: "alice_bca",
    academicYear: "2026–27",
    academicYearId: y2Id
  });
  await db.collection("notes").insertOne({
    _id: new mongoose.Types.ObjectId(),
    noteId: "note_1",
    fileData: "SECRET_BASE64_NOTE_PAYLOAD",
    academicYear: "2026–27",
    academicYearId: y2Id
  });
  await db.collection("notices").insertOne({
    _id: new mongoose.Types.ObjectId(),
    noticeId: "notice_1",
    title: "Secret Notice Title",
    text: "Confidential Body",
    academicYear: "2026–27",
    academicYearId: y2Id
  });
  await db.collection("timetables").insertOne({
    _id: new mongoose.Types.ObjectId(),
    semester: "1st Semester",
    division: "Div A",
    days: ["Monday"],
    timeSlots: ["09:00 - 10:00"],
    cells: [{ dayIndex: 0, slotIndex: 0, subject: "Java" }],
    academicYear: "2026–27",
    academicYearId: y2Id
  });
  await db.collection("academicstores").insertOne({
    _id: new mongoose.Types.ObjectId(),
    storeKey: "default_academic_store",
    activeAcademicYear: "2026–27",
    academicYears: [
      { yearCode: "2025–26", status: "completed" },
      { yearCode: "2026–27", status: "active" }
    ],
    dailyAttendance: [{ attendanceId: "att_1", academicYear: "2026–27" }],
    assignments: [{ id: "asgn_1", student: "alice_bca", academicYear: "2026–27" }],
    notes: [{ noteId: "note_1", academicYear: "2026–27", fileData: "SECRET_STORE_NOTE_B64" }],
    notices: [{ noticeId: "notice_1", academicYear: "2026–27", text: "SECRET_STORE_NOTICE_TEXT" }],
    timetable: [{ semester: "1st Semester", division: "Div A", days: ["Monday"], timeSlots: ["09:00 - 10:00"], cells: [{ dayIndex: 0, slotIndex: 0, subject: "Java" }], academicYear: "2026–27" }],
    students: {
      alice_bca: {
        name: "Store Secret Student Name",
        email: "store_secret@campus.edu",
        academicYear: "2026–27",
        attendance: { java: { taken: 22, attended: 20 } },
        marks: {
          java: { internal1: 19, internal2: 20, assignment: 10, total: 49, grade: "O", academicYear: "2026–27" }
        }
      }
    },
    deletedAssignments: [],
    deletedDailyAttendance: []
  });
}

async function main() {
  console.log("====================================================================");
  console.log("ROUND 3.28 TESTS: SEPARATE READ-ONLY MONGODB ADAPTER");
  console.log("====================================================================\n");

  // 1. Module import creates no connection
  runTest("1. Importing adapter creates zero Mongoose connections", () => {
    assert.strictEqual(mongoose.connections.length, baselineConnCount);
    assert.deepStrictEqual(mongoose.connections.map(c => c.readyState), baselineReadyStates);
  });

  // 2. Missing explicit configuration rejected
  await runAsyncTest("2. Missing explicit configuration is rejected fail-closed", async () => {
    for (const badCfg of [undefined, null, {}, { uri: "mongodb://127.0.0.1:27017/test" }, { expectedHost: "127.0.0.1", expectedDb: "db" }]) {
      const res = await runReadOnlyAcademicStoreAudit(badCfg);
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.scanCompletedCompletely, false);
      assert.ok(res.errors.length >= 1);
    }
  });

  // 3. Wrong host/database rejected
  runTest("3. Wrong host, wrong DB, multi-host mismatch, and system DBs are rejected", () => {
    const mismatchHost = validateConnectionTarget({
      uri: "mongodb://127.0.0.2:27017/db1",
      expectedHost: "127.0.0.1",
      expectedDb: "db1",
      mode: "local_test"
    });
    assert.strictEqual(mismatchHost.ok, false);

    const mismatchDb = validateConnectionTarget({
      uri: "mongodb://127.0.0.1:27017/wrong_db",
      expectedHost: "127.0.0.1",
      expectedDb: "campussphere",
      mode: "local_test"
    });
    assert.strictEqual(mismatchDb.ok, false);
    assert.strictEqual(mismatchDb.code, "TARGET_DB_MISMATCH");

    const sysDb = validateConnectionTarget({
      uri: "mongodb://127.0.0.1:27017/admin",
      expectedHost: "127.0.0.1",
      expectedDb: "admin",
      mode: "local_test"
    });
    assert.strictEqual(sysDb.ok, false);

    const wrongAtlasHost = validateConnectionTarget({
      uri: "mongodb+srv://rogue.evil.mongodb.net/campus",
      expectedHost: "approved.cluster.mongodb.net",
      expectedDb: "campus",
      mode: "atlas_policy_check"
    });
    assert.strictEqual(wrongAtlasHost.ok, false);
    assert.strictEqual(wrongAtlasHost.code, "TARGET_HOST_MISMATCH");
  });

  // 4. TLS downgrade flags, private IP lookup & SRV redirect rejected
  await runAsyncTest("4. TLS downgrade flags, private/loopback DNS IPs, and bad SRV/TXT records are rejected", async () => {
    for (const badUri of [
      "mongodb+srv://c1.abc.mongodb.net/campus?tls=false",
      "mongodb+srv://c1.abc.mongodb.net/campus?ssl=false",
      "mongodb+srv://c1.abc.mongodb.net/campus?tlsInsecure=true",
      "mongodb+srv://c1.abc.mongodb.net/campus?tlsAllowInvalidCertificates=true",
      "mongodb+srv://c1.abc.mongodb.net/campus?tlsAllowInvalidHostnames=true",
      "mongodb+srv://c1.abc.mongodb.net/campus?directConnection=true"
    ]) {
      const check = validateConnectionTarget({
        uri: badUri,
        expectedHost: "c1.abc.mongodb.net",
        expectedDb: "campus",
        mode: "atlas_policy_check"
      });
      assert.strictEqual(check.ok, false, `Must reject: ${badUri}`);
      assert.strictEqual(check.code, "TLS_DOWNGRADE_FORBIDDEN");
    }

    assert.strictEqual(isForbiddenIpAddress("127.0.0.1"), true);
    assert.strictEqual(isForbiddenIpAddress("10.0.0.4"), true);
    assert.strictEqual(isForbiddenIpAddress("192.168.1.10"), true);
    assert.strictEqual(isForbiddenIpAddress("169.254.169.254"), true);
    assert.strictEqual(isForbiddenIpAddress("::ffff:127.0.0.1"), true);
    assert.strictEqual(isForbiddenIpAddress("52.22.100.15"), false);

    const lookup = createSafeDnsLookup({
      expectedHost: "c1.abc.mongodb.net",
      parentDomain: "abc.mongodb.net",
      dnsLookup: (_h, _o, cb) => cb(null, "127.0.0.1", 4)
    });
    const lookupErr = await new Promise(resolve => lookup("shard-00-00.abc.mongodb.net", {}, err => resolve(err)));
    assert.ok(lookupErr && lookupErr.message.includes("FORBIDDEN_PRIVATE_IP_RESOLUTION"));

    const srvBad = await verifySrvAndTxtRecords("c1.abc.mongodb.net", {
      dnsResolver: {
        resolveSrv: async () => [{ name: "evil-db.attacker.net", port: 27017 }],
        resolveTxt: async () => []
      }
    });
    assert.strictEqual(srvBad.ok, false);
    assert.strictEqual(srvBad.code, "UNAPPROVED_SRV_TARGET");

    const idErr = createSafeCheckServerIdentity({
      expectedHost: "c1.abc.mongodb.net",
      parentDomain: "abc.mongodb.net"
    })("evil.attacker.com", {});
    assert.ok(idErr && idErr.message.includes("UNAPPROVED_TLS_HOST"));
  });

  // 5. Excessive privileges rejected
  runTest("5. Excessive inherited or custom write/DDL/admin privileges are rejected without write probes", () => {
    const withWrite = makeCleanPrivilegesDoc();
    withWrite.authInfo.authenticatedUserPrivileges.push({
      resource: { db: TEST_DB, collection: "marks" },
      actions: ["find", "update", "createIndex"]
    });
    const res1 = evaluateEffectivePrivileges(withWrite, { targetDb: TEST_DB });
    assert.strictEqual(res1.ok, false);
    assert.strictEqual(res1.code, "EXCESSIVE_PRIVILEGES_REJECTED");

    const withBroadRole = makeCleanPrivilegesDoc({
      authInfo: { authenticatedUserRoles: [{ role: "readWrite", db: TEST_DB }] }
    });
    const res2 = evaluateEffectivePrivileges(withBroadRole, { targetDb: TEST_DB });
    assert.strictEqual(res2.ok, false);
    assert.strictEqual(res2.code, "FORBIDDEN_BUILT_IN_ROLE");
  });

  // 6. Wildcard/global privileges rejected
  runTest("6. Cluster, anyResource, all-DB, and wildcard collection find privileges are rejected", () => {
    const clusterPriv = makeCleanPrivilegesDoc();
    clusterPriv.authInfo.authenticatedUserPrivileges.push({ resource: { cluster: true }, actions: ["listDatabases"] });
    assert.strictEqual(evaluateEffectivePrivileges(clusterPriv, { targetDb: TEST_DB }).code, "WILDCARD_OR_CLUSTER_PRIVILEGE_REJECTED");

    const globalDb = makeCleanPrivilegesDoc();
    globalDb.authInfo.authenticatedUserPrivileges.push({ resource: { db: "", collection: "" }, actions: ["find"] });
    assert.strictEqual(evaluateEffectivePrivileges(globalDb, { targetDb: TEST_DB }).code, "GLOBAL_DB_PRIVILEGE_REJECTED");

    const dbWideFind = makeCleanPrivilegesDoc();
    dbWideFind.authInfo.authenticatedUserPrivileges.push({ resource: { db: TEST_DB, collection: "" }, actions: ["find"] });
    assert.strictEqual(evaluateEffectivePrivileges(dbWideFind, { targetDb: TEST_DB }).code, "WILDCARD_COLLECTION_PRIVILEGE_REJECTED");
  });

  // 7. Missing required find privilege rejected
  runTest("7. Missing find on any approved collection or missing listCollections fails closed", () => {
    const missingMarks = makeCleanPrivilegesDoc();
    missingMarks.authInfo.authenticatedUserPrivileges = missingMarks.authInfo.authenticatedUserPrivileges.filter(
      p => p.resource.collection !== "marks"
    );
    const res = evaluateEffectivePrivileges(missingMarks, { targetDb: TEST_DB });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.code, "MISSING_REQUIRED_READ_PRIVILEGE");

    const missingListCols = makeCleanPrivilegesDoc();
    missingListCols.authInfo.authenticatedUserPrivileges = missingListCols.authInfo.authenticatedUserPrivileges.filter(
      p => p.resource.collection !== ""
    );
    const res2 = evaluateEffectivePrivileges(missingListCols, { targetDb: TEST_DB });
    assert.strictEqual(res2.ok, false);
    assert.strictEqual(res2.code, "MISSING_REQUIRED_LIST_COLLECTIONS");
  });

  // 8. Collection-scoped killCursors handled properly; killAnyCursor rejected
  runTest("8. Collection-scoped killCursors passes privilege check while killAnyCursor fails closed", () => {
    const valid = makeCleanPrivilegesDoc();
    const resOk = evaluateEffectivePrivileges(valid, { targetDb: TEST_DB });
    assert.strictEqual(resOk.ok, true);
    assert.strictEqual(resOk.scopedKillCursorsCollections.length, APPROVED_REAL_COLLECTION_NAMES.length);

    const adminKill = makeCleanPrivilegesDoc();
    adminKill.authInfo.authenticatedUserPrivileges[1].actions.push("killAnyCursor");
    const resBad = evaluateEffectivePrivileges(adminKill, { targetDb: TEST_DB });
    assert.strictEqual(resBad.ok, false);
    assert.strictEqual(resBad.code, "EXCESSIVE_PRIVILEGES_REJECTED");
  });

  // 9. Approved collection list enforced
  runTest("9. Approved collection map enforces exact 9 collections and rejects unapproved collection facade creation", () => {
    assert.strictEqual(Object.keys(APPROVED_COLLECTION_MAP).length, 9);
    assert.throws(
      () => createReadOnlyCollectionFacade("pushSubscriptions", { find: () => {} }),
      /FORBIDDEN_COLLECTION/
    );
  });

  // 10-13. Arbitrary filters, projections, unbounded limits, unsupported sort rejected on facade
  runTest("10-13. Facade rejects arbitrary filters, projections, unbounded limits, and non-_id sort", () => {
    const facade = createReadOnlyCollectionFacade("users", { find: () => ({ toArray: async () => [], close: async () => {} }) });

    // 10. Arbitrary filters
    assert.throws(() => facade.find({ role: "admin" }), /FORBIDDEN_QUERY_FILTER/);
    assert.throws(() => facade.find({ $where: "true" }), /FORBIDDEN_QUERY_FILTER/);
    assert.throws(() => facade.find({ _id: { $ne: null } }), /FORBIDDEN_QUERY_FILTER/);
    assert.throws(() => facade.find({ _id: { $gt: "123" } }), /FORBIDDEN_QUERY_FILTER/);

    // 11. Arbitrary projections
    assert.throws(() => facade.find({}).select({ passwordHash: 1 }), /FORBIDDEN_PROJECTION_FIELD/);
    assert.throws(() => facade.find({}).select({ email: 1 }), /FORBIDDEN_PROJECTION_FIELD/);
    assert.throws(() => facade.find({}).select({ username: 0 }), /FORBIDDEN_PROJECTION_FIELD/);

    // 12. Unbounded limits
    assert.throws(() => facade.find({}).select(PRIMARY_PROJECTIONS.users).sort({ _id: 1 }).limit(0), /UNBOUNDED_LIMIT_REJECTED/);
    assert.throws(() => facade.find({}).select(PRIMARY_PROJECTIONS.users).sort({ _id: 1 }).limit(501), /UNBOUNDED_LIMIT_REJECTED/);
    const storeFacade = createReadOnlyCollectionFacade("academicStores", { aggregate: () => ({}) });
    assert.throws(() => storeFacade.find({}).select(PRIMARY_PROJECTIONS.academicStores).sort({ _id: 1 }).limit(3), /UNBOUNDED_LIMIT_REJECTED/);

    // 13. Unsupported sort
    assert.throws(() => facade.find({}).select(PRIMARY_PROJECTIONS.users).sort({ _id: -1 }), /FORBIDDEN_SORT_SPEC/);
    assert.throws(() => facade.find({}).select(PRIMARY_PROJECTIONS.users).sort({ username: 1 }), /FORBIDDEN_SORT_SPEC/);
  });

  // Spin up isolated local MongoMemoryServer for integration tests 14–24
  mongod = await MongoMemoryServer.create({
    instance: { ip: TEST_HOST, dbName: TEST_DB }
  });
  const localUri = `${mongod.getUri()}${TEST_DB}`;

  seedConn = mongoose.createConnection(localUri, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000
  });
  await seedConn.asPromise();
  const db = seedConn.db;

  try {
    // 14. Query timeout propagates as incomplete scan
    await runAsyncTest("14. Query error/timeout propagates as SCAN_INCOMPLETE without EMBEDDED_ONLY inflation", async () => {
      await seedCleanBaselineData(db);
      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "notices") return col;
          return {
            find: () => ({
              toArray: async () => { throw new Error("operation exceeded time limit"); },
              close: async () => {}
            })
          };
        }
      });
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.scanCompletedCompletely, false);
      assert.strictEqual(res.summary.domains.notices.completed, false);
      assert.strictEqual(res.summary.domains.notices.status, RECONCILIATION_STATUSES.SCAN_INCOMPLETE);
      assert.strictEqual(res.summary.domains.notices.counts.EMBEDDED_ONLY, 0);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
    });

    // 15. Missing collection fails closed
    await runAsyncTest("15. Missing required collection fails closed as SCAN_INCOMPLETE (never treated as empty)", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").drop();

      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.scanCompletedCompletely, false);
      assert.ok(res.adapterMetadata.missingRealCollections.includes("academicstores"));
      assert.ok(res.errors.some(e => e.collection === "academicStores" && e.code === "MISSING_MODEL"));
      assert.strictEqual(res.summary.domains.configuration.completed, false);
      assert.strictEqual(res.summary.domains.notes.completed, false);
    });

    // 16. Existing empty collection handled distinctly
    await runAsyncTest("16. Existing empty academicstores collection produces STORE_MISSING_WITH_ACTIVE_YEAR (not MISSING_MODEL)", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").deleteMany({});

      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(res.success, true, `Expected clean audit pass, got errors: ${JSON.stringify(res.errors)}`);
      assert.strictEqual(res.adapterMetadata.missingRealCollections.length, 0);
      assert.strictEqual(res.summary.domains.configuration.status, RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH);
      assert.ok(res.restrictedDetails.some(d => d.code === "STORE_MISSING_WITH_ACTIVE_YEAR"));
    });

    // 17. Multiple AcademicStore documents fail closed
    await runAsyncTest("17. Multiple AcademicStore documents fail closed with MULTIPLE_STORES", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").insertOne({
        _id: new mongoose.Types.ObjectId(),
        storeKey: "dup_store_2",
        activeAcademicYear: "2026–27"
      });
      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(res.success, false);
      assert.ok(res.errors.some(e => e.code === "MULTIPLE_STORES"));
      assert.strictEqual(res.summary.domains.notes.completed, false);
      assert.strictEqual(res.summary.domains.notes.counts.PRIMARY_ONLY, 0);
    });

    // 18. Missing / null / malformed students map handled safely without pipeline crashes
    await runAsyncTest("18. Missing, null, scalar, and array AcademicStore.students maps are handled fail-safe", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").updateOne({}, { $unset: { students: "" } });
      const resAbsent = await runReadOnlyAcademicStoreAudit({
        uri: localUri, expectedHost: TEST_HOST, expectedDb: TEST_DB, mode: "local_test", allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(resAbsent.success, true);

      await db.collection("academicstores").updateOne({}, { $set: { students: null } });
      const resNull = await runReadOnlyAcademicStoreAudit({
        uri: localUri, expectedHost: TEST_HOST, expectedDb: TEST_DB, mode: "local_test", allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(resNull.success, true);

      for (const badVal of ["corrupt_scalar", ["array_not_map"]]) {
        await db.collection("academicstores").updateOne({}, { $set: { students: badVal } });
        const resBad = await runReadOnlyAcademicStoreAudit({
          uri: localUri, expectedHost: TEST_HOST, expectedDb: TEST_DB, mode: "local_test", allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
        });
        assert.strictEqual(resBad.success, false);
        assert.ok(resBad.errors.some(e => e.message.includes("MALFORMED_STUDENTS_MAP")));
      }
    });

    // 19. Student-map limit enforced DB-side BEFORE transfer
    await runAsyncTest("19. Student-map limit is enforced DB-side ($size gate) BEFORE transferring student entries", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").updateOne({}, {
        $set: {
          students: {
            stu_1: { academicYear: "2026–27", name: "N1", marks: {} },
            stu_2: { academicYear: "2026–27", name: "N2", marks: {} },
            stu_3: { academicYear: "2026–27", name: "N3", marks: {} }
          }
        }
      });

      // Verify raw MongoDB aggregation payload carries ZERO entries when count > maxStudentMapEntries
      const pipe = buildAcademicStoreMinimizationPipeline({}, 2, 2);
      const rawAgg = await db.collection("academicstores").aggregate(pipe).toArray();
      assert.strictEqual(rawAgg.length, 1);
      assert.strictEqual(rawAgg[0].studentsAuditPayload.state, "LIMIT_EXCEEDED");
      assert.strictEqual(rawAgg[0].studentsAuditPayload.limitExceeded, true);
      assert.strictEqual(rawAgg[0].studentsAuditPayload.entries.length, 0);

      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        limits: { maxStudentMapEntries: 2 }
      });
      assert.strictEqual(res.success, false);
      assert.ok(res.errors.some(e => e.message.includes("STUDENT_MAP_LIMIT_EXCEEDED")));
    });

    // 20-21. Corrupt student & marks entries preserved AND names/emails/attendance/numeric marks never transferred
    await runAsyncTest("20-21. Corrupt student/mark entries preserved while names, emails, attendance counts, grades, and marks never cross DB wire", async () => {
      await seedCleanBaselineData(db);
      await db.collection("academicstores").updateOne({}, {
        $set: {
          "students.corrupt_stu": "not_an_object",
          "students.alice_bca.marks.bad_sub": 999
        }
      });

      // Inspect raw documents transferred over DB wire by native driver before reconstruction
      const transferredPayloads = [];
      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "academicStores") return {
            find: (f, opts) => {
              const cur = col.find(f, opts);
              const origToArr = cur.toArray.bind(cur);
              cur.toArray = async () => {
                const rows = await origToArr();
                transferredPayloads.push({ col: logicalName, rows });
                return rows;
              };
              return cur;
            }
          };
          return {
            aggregate: (p, opts) => {
              const cur = col.aggregate(p, opts);
              const origToArr = cur.toArray.bind(cur);
              cur.toArray = async () => {
                const rows = await origToArr();
                transferredPayloads.push({ col: logicalName, rows });
                return rows;
              };
              return cur;
            }
          };
        }
      });

      assert.strictEqual(res.success, true, `Expected clean audit pass, got errors: ${JSON.stringify(res.errors)}`);
      // Corrupt student & corrupt mark preserved (not silently dropped!)
      assert.strictEqual(res.summary.domains.studentsAndMarks.counts.AMBIGUOUS_IDENTIFIER, 2);
      assert.strictEqual(res.summary.domains.studentsAndMarks.counts.SYNCHRONIZED_MATCH, 1); // alice java

      const wireJson = JSON.stringify(transferredPayloads);
      for (const secret of [
        "Private Student Fullname",
        "private@campus.edu",
        "secret_hash_value",
        "Store Secret Student Name",
        "store_secret@campus.edu",
        "SECRET_BASE64_NOTE_PAYLOAD",
        "SECRET_STORE_NOTE_B64",
        "Secret Notice Title",
        "Confidential Body",
        "SECRET_STORE_NOTICE_TEXT",
        "\"internal1\"",
        "\"assignment\"",
        "\"grade\"",
        "\"taken\""
      ]) {
        assert.ok(!wireJson.includes(secret), `Forbidden field transferred over DB wire: ${secret}`);
      }
      assert.strictEqual(res.isReadOnly, true);
      assert.strictEqual(res.writesPerformed, 0);
    });

    // 22. Cursor cleanup verified on normal multi-batch completion AND interrupted/errored scan
    await runAsyncTest("22. Cursor cleanup runs on multi-batch completion and interrupted scans without singleBatch premature truncation", async () => {
      await seedCleanBaselineData(db);
      const extraNotes = Array.from({ length: 5 }, (_, i) => ({
        _id: new mongoose.Types.ObjectId(),
        noteId: `batch_note_${i}`,
        fileData: `B64_${i}`,
        academicYear: "2026–27"
      }));
      await db.collection("notes").insertMany(extraNotes);

      const usedOpts = [];
      let closesObserved = 0;
      const resMulti = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        limits: { primaryBatchSize: 2 },
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName === "academicStores") return col;
          return {
            find: (f, opts) => {
              usedOpts.push({ logicalName, opts });
              const cur = col.find(f, opts);
              const origClose = cur.close.bind(cur);
              cur.close = async () => { closesObserved++; return origClose(); };
              return cur;
            }
          };
        }
      });

      assert.strictEqual(resMulti.success, true);
      assert.strictEqual(resMulti.summary.domains.notes.counts.PRIMARY_ONLY, 5);
      assert.ok(usedOpts.every(u => u.opts.singleBatch !== true), "singleBatch must NOT be set to avoid <16MB truncation ambiguity");
      assert.ok(resMulti.adapterMetadata.stats.cursorCloses > 0 && closesObserved > 0);

      // Interrupted batch 2 cursor cleanup check
      let closeAfterErr = 0;
      let nCall = 0;
      const resErr = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        limits: { primaryBatchSize: 2 },
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "notes") return col;
          return {
            find: (f, opts) => {
              nCall++;
              const cur = col.find(f, opts);
              if (nCall === 2) {
                cur.toArray = async () => { throw new Error("Simulated mid-pagination disconnect"); };
              }
              const origClose = cur.close.bind(cur);
              cur.close = async () => { closeAfterErr++; return origClose(); };
              return cur;
            }
          };
        }
      });
      assert.strictEqual(resErr.success, false);
      assert.strictEqual(resErr.summary.domains.notes.completed, false);
      assert.strictEqual(resErr.summary.domains.notes.counts.PRIMARY_ONLY, 0);
      assert.ok(closeAfterErr >= 1);
    });

    // 23-24. No write/DDL methods exposed & adapter closes ONLY its own connection
    await runAsyncTest("23-24. Facade prohibits write/DDL methods and adapter closes ONLY its own connection (app connections stay open)", async () => {
      await seedCleanBaselineData(db);
      let checkedFacade = false;
      const facade = createReadOnlyCollectionFacade("marks", db.collection("marks"));
      assert.strictEqual(Object.isFrozen(facade), true);
      for (const m of ["save", "create", "insertOne", "updateOne", "deleteOne", "bulkWrite", "createIndex", "syncIndexes", "aggregate"]) {
        assert.throws(() => facade[m](), /FORBIDDEN_WRITE_OPERATION/);
        checkedFacade = true;
      }
      assert.ok(checkedFacade);

      // Concurrent unrelated connection `seedConn` MUST remain connected across adapter run & cleanup
      assert.strictEqual(seedConn.readyState, 1);
      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true, localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(res.success, true, `Expected clean audit pass, got errors: ${JSON.stringify(res.errors)}`);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      assert.strictEqual(seedConn.readyState, 1, "Adapter must NEVER close unrelated application connections");
      assert.strictEqual(mongoose.connection.readyState, 0, "Default mongoose.connection singleton must never be opened");
      const openConns = mongoose.connections.filter(c => c.readyState !== 0);
      assert.strictEqual(openConns.length, 1, "Only the unrelated test seedConn may remain open after adapter closes its owned connection");
    });

    // 25. Atlas connection impossible via adapter and CLI in Round 3.28
    await runAsyncTest("25. Atlas URIs are strictly blocked in both local_test/atlas modes and CLI wrapper", async () => {
      const blockedLocal = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://cluster0.abcde.mongodb.net/campussphere",
        expectedHost: "cluster0.abcde.mongodb.net",
        expectedDb: "campussphere",
        mode: "local_test"
      });
      assert.strictEqual(blockedLocal.success, false);
      assert.strictEqual(blockedLocal.errors[0].code, "ATLAS_CONNECTION_BLOCKED_IN_LOCAL_MODE");

      const blockedAtlas = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://cluster0.abcde.mongodb.net/campussphere",
        expectedHost: "cluster0.abcde.mongodb.net",
        expectedDb: "campussphere",
        mode: "atlas"
      });
      assert.strictEqual(blockedAtlas.success, false);
      assert.strictEqual(blockedAtlas.errors[0].code, "PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30");
      assert.ok(blockedAtlas.adapterMetadata && blockedAtlas.adapterMetadata.isolatedConnectionUsed === false);

      // Also confirm existing pure scanner still rejects live arguments
      let scannerBlocked = false;
      try {
        await auditAcademicStoreConsistency({ mongoUri: localUri });
      } catch (e) {
        scannerBlocked = e.message.includes("REAL_DB_CONNECTION_DISABLED");
      }
      assert.strictEqual(scannerBlocked, true);

      // CLI fails closed without explicit inputs & blocks Atlas URIs without connecting
      const cliPath = path.resolve(__dirname, "audit-academic-store-atlas.js");
      const noArgsCli = spawnSync(process.execPath, [cliPath], { encoding: "utf8" });
      assert.notStrictEqual(noArgsCli.status, 0);

      const atlasCli = spawnSync(process.execPath, [
        cliPath,
        "--target-host=cluster0.abcde.mongodb.net",
        "--target-db=campussphere",
        "--local-test-only",
        "--uri=mongodb+srv://cluster0.abcde.mongodb.net/campussphere"
      ], { encoding: "utf8" });
      assert.notStrictEqual(atlasCli.status, 0);
      assert.ok(atlasCli.stderr.includes("PRODUCTION ATLAS ACCESS PROHIBITED"));
    });

    // 26. Real connection-path invocation of SRV/DNS/TLS/Mongoose forwarding & fail-closed stripped-hook detection
    await runAsyncTest("26. Real connection path invokes SRV/TXT, lookup, checkServerIdentity, and verifies Mongoose forwards hooks to MongoClient", async () => {
      // Proof against real installed Mongoose 9 processConnectionOptions & MongoClient option forwarding
      const probeLookup = createSafeDnsLookup({ expectedHost: "c1.abc.mongodb.net", parentDomain: "abc.mongodb.net" });
      const probeCheckId = createSafeCheckServerIdentity({ expectedHost: "c1.abc.mongodb.net", parentDomain: "abc.mongodb.net" });
      const processConnectionOptions = require("mongoose/lib/helpers/processConnectionOptions");
      const processedOpts = processConnectionOptions("mongodb+srv://c1.abc.mongodb.net/campus", {
        autoIndex: false,
        autoCreate: false,
        tls: true,
        rejectUnauthorized: true,
        lookup: probeLookup,
        checkServerIdentity: probeCheckId,
        readPreference: "primary",
        readConcern: { level: "majority" }
      });
      // Mirrors NativeConnection.prototype.createClient (L261-268) stripping Mongoose-only keys before new MongoClient()
      delete processedOpts.autoIndex;
      delete processedOpts.autoCreate;
      const probeClient = new mongoose.mongo.MongoClient("mongodb+srv://c1.abc.mongodb.net/campus", processedOpts);
      assert.strictEqual(probeClient.options.lookup, probeLookup);
      assert.strictEqual(probeClient.options.checkServerIdentity, probeCheckId);
      assert.strictEqual(probeClient.options.tls, true);
      assert.strictEqual(probeClient.options.rejectUnauthorized, true);
      assert.strictEqual(probeClient.s.readConcern.level, "majority");
      await probeClient.close();

      // Connection-path simulation verifying SRV + lookup + checkServerIdentity + primary/majority commands
      let srvCalls = 0;
      let lookupCalls = 0;
      let checkIdCalls = 0;
      const commandOptsSeen = [];
      const listColOptsSeen = [];

      const simResult = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://c1.abc.mongodb.net/campus",
        expectedHost: "c1.abc.mongodb.net",
        expectedDb: "campus",
        expectedDbUser: "readonly_audit_svc",
        mode: "atlas",
        simulationHarnessToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        dnsResolver: {
          resolveSrv: async () => { srvCalls++; return [{ name: "c1-shard-00-00.abc.mongodb.net", port: 27017 }]; },
          resolveTxt: async () => [["authSource=admin"]]
        },
        dnsLookup: (host, opts, cb) => { lookupCalls++; cb(null, "52.22.100.15", 4); },
        checkServerIdentity: () => { checkIdCalls++; return undefined; },
        _internalCreateConnectionFn: (_uri, connOpts) => {
          const fakeClient = Object.assign(new EventEmitter(), {
            options: connOpts,
            topology: { description: { servers: new Map([["c1-shard-00-00.abc.mongodb.net:27017", {}]]) } }
          });
          // Simulate socket dial + reconnect dial + TLS handshake
          connOpts.lookup("c1-shard-00-00.abc.mongodb.net", {}, (err) => assert.ifError(err));
          assert.strictEqual(connOpts.checkServerIdentity("c1-shard-00-00.abc.mongodb.net", {}), undefined);

          const fakeConn = Object.assign(new EventEmitter(), {
            readyState: 1,
            getClient: () => fakeClient,
            asPromise: async () => fakeConn,
            close: async () => { fakeConn.readyState = 0; },
            db: {
              command: async (_cmd, opts) => {
                commandOptsSeen.push(opts);
                return makeCleanPrivilegesDoc({ authInfo: { authenticatedUserPrivileges: [
                  { resource: { db: "campus", collection: "" }, actions: ["listCollections"] },
                  ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({ resource: { db: "campus", collection: col }, actions: ["find", "killCursors"] }))
                ] } });
              },
              listCollections: (_f, opts) => {
                listColOptsSeen.push(opts);
                return { toArray: async () => APPROVED_REAL_COLLECTION_NAMES.map(name => ({ name })) };
              },
              collection: () => ({
                find: () => ({ toArray: async () => [], close: async () => {} }),
                aggregate: () => ({ toArray: async () => [], close: async () => {} })
              })
            }
          });
          return fakeConn;
        }
      });

      assert.strictEqual(simResult.success, true, `Simulated clean Atlas path failed: ${JSON.stringify(simResult.errors)}`);
      assert.strictEqual(srvCalls, 1);
      assert.strictEqual(lookupCalls, 1);
      assert.strictEqual(checkIdCalls, 1);
      assert.strictEqual(simResult.adapterMetadata.securityHooksVerified, true);
      assert.strictEqual(commandOptsSeen[0].readPreference, "primary");
      assert.deepStrictEqual(commandOptsSeen[0].readConcern, { level: "majority" });
      assert.strictEqual(listColOptsSeen[0].readPreference, "primary");

      // Stripped hook detection must fail closed BEFORE running any queries
      const strippedHookRes = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://c1.abc.mongodb.net/campus",
        expectedHost: "c1.abc.mongodb.net",
        expectedDb: "campus",
        mode: "atlas",
        simulationHarnessToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        dnsResolver: {
          resolveSrv: async () => [{ name: "c1-shard-00-00.abc.mongodb.net", port: 27017 }],
          resolveTxt: async () => []
        },
        _internalCreateConnectionFn: () => ({
          readyState: 1,
          getClient: () => ({ options: { tls: true, rejectUnauthorized: true, lookup: () => {} } }),
          close: async () => {}
        })
      });
      assert.strictEqual(strippedHookRes.success, false);
      assert.strictEqual(strippedHookRes.errors[0].code, "DRIVER_SECURITY_HOOK_NOT_FORWARDED");
    });

    // 27. Topology change introducing unapproved host & reconnection security
    await runAsyncTest("27. SDAM topology/server change or reconnect to unapproved host or private IP fails closed", async () => {
      let reconnectTriggered = false;
      const topoFailRes = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://c1.abc.mongodb.net/campus",
        expectedHost: "c1.abc.mongodb.net",
        expectedDb: "campus",
        mode: "atlas",
        simulationHarnessToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        dnsResolver: {
          resolveSrv: async () => [{ name: "c1-shard-00-00.abc.mongodb.net", port: 27017 }],
          resolveTxt: async () => []
        },
        _internalCreateConnectionFn: (_uri, connOpts) => {
          const fakeClient = Object.assign(new EventEmitter(), {
            options: connOpts,
            topology: { description: { servers: new Map([["c1-shard-00-00.abc.mongodb.net:27017", {}]]) } }
          });
          const fakeConn = Object.assign(new EventEmitter(), {
            readyState: 1,
            getClient: () => fakeClient,
            asPromise: async () => fakeConn,
            close: async () => { fakeConn.readyState = 0; },
            db: {
              command: async () => makeCleanPrivilegesDoc({ authInfo: { authenticatedUserPrivileges: [
                { resource: { db: "campus", collection: "" }, actions: ["listCollections"] },
                ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({ resource: { db: "campus", collection: col }, actions: ["find"] }))
              ] } }),
              listCollections: () => ({ toArray: async () => APPROVED_REAL_COLLECTION_NAMES.map(name => ({ name })) }),
              collection: (name) => ({
                find: () => ({
                  toArray: async () => {
                    if (!reconnectTriggered && name === "academicyears") {
                      reconnectTriggered = true;
                      // Inject rogue member into topology mid-scan & emit serverDescriptionChanged + reconnected
                      fakeClient.topology.description.servers.set("rogue.evil.net:27017", {});
                      fakeClient.emit("serverDescriptionChanged", { address: "rogue.evil.net:27017" });
                      fakeConn.emit("reconnected");
                    }
                    return [];
                  },
                  close: async () => {}
                }),
                aggregate: () => ({ toArray: async () => [], close: async () => {} })
              })
            }
          });
          return fakeConn;
        }
      });
      assert.strictEqual(topoFailRes.success, false);
      assert.strictEqual(topoFailRes.scanCompletedCompletely, false);
      assert.ok(topoFailRes.errors.some(e => e.code === "UNAPPROVED_TOPOLOGY_HOST" || String(e.message).includes("UNAPPROVED_TOPOLOGY_HOST")));
    });

    // 28. Unsafe URI query parameter allowlist enforcement
    runTest("28. Rejects unapproved MongoDB URI query parameters and restricted authSource values", () => {
      for (const badUri of [
        "mongodb+srv://c1.abc.mongodb.net/campus?srvServiceName=evil",
        "mongodb+srv://c1.abc.mongodb.net/campus?proxyHost=127.0.0.1&proxyPort=9050",
        "mongodb+srv://c1.abc.mongodb.net/campus?readPreference=secondaryPreferred",
        "mongodb+srv://c1.abc.mongodb.net/campus?readConcernLevel=local",
        "mongodb+srv://c1.abc.mongodb.net/campus?authMechanism=MONGODB-AWS",
        "mongodb+srv://c1.abc.mongodb.net/campus?authSource=otherdb",
        "mongodb+srv://c1.abc.mongodb.net/campus?authSource=admin&authSource=admin"
      ]) {
        const chk = validateConnectionTarget({
          uri: badUri,
          expectedHost: "c1.abc.mongodb.net",
          expectedDb: "campus",
          mode: "atlas_policy_check"
        });
        assert.strictEqual(chk.ok, false, `Must reject unsafe query URI: ${badUri}`);
        assert.ok(["FORBIDDEN_URI_QUERY_PARAMETER", "DUPLICATE_URI_QUERY_PARAMETER"].includes(chk.code));
      }

      const validSrv = validateConnectionTarget({
        uri: "mongodb+srv://c1.abc.mongodb.net/campus?authSource=admin&replicaSet=atlas-xyz&tls=true",
        expectedHost: "c1.abc.mongodb.net",
        expectedDb: "campus",
        mode: "atlas_policy_check"
      });
      assert.strictEqual(validSrv.ok, true);
    });

    // 29. Unauthenticated local bypass rejection outside authorized harness & expectedDbUser mismatch
    await runAsyncTest("29. Rejects allowUnauthenticatedLocalTest without harness authorization and rejects mismatched expectedDbUser", async () => {
      const noToken = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true
      });
      assert.strictEqual(noToken.success, false);
      assert.strictEqual(noToken.errors[0].code, "UNAUTHENTICATED_BYPASS_NOT_AUTHORIZED");

      const prevEnv = process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST;
      try {
        process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST = "0";
        const wrongEnv = await runReadOnlyAcademicStoreAudit({
          uri: localUri,
          expectedHost: TEST_HOST,
          expectedDb: TEST_DB,
          mode: "local_test",
          allowUnauthenticatedLocalTest: true,
          localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
        });
        assert.strictEqual(wrongEnv.success, false);
        assert.strictEqual(wrongEnv.errors[0].code, "UNAUTHENTICATED_BYPASS_NOT_AUTHORIZED");
      } finally {
        process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST = prevEnv;
      }

      const mismatchUser = evaluateEffectivePrivileges(makeCleanPrivilegesDoc(), {
        targetDb: TEST_DB,
        expectedDbUser: "wrong_service_user"
      });
      assert.strictEqual(mismatchUser.ok, false);
      assert.strictEqual(mismatchUser.code, "UNEXPECTED_AUTHENTICATED_USER");
    });

    // 30. P1 parity: malformed students[u].marks, assignment title tombstone parity, and scalar AcademicStore array elements
    await runAsyncTest("30. End-to-end MongoMemoryServer handles malformed stu.marks, assignment title tombstones, and corrupt array scalars accurately", async () => {
      await seedCleanBaselineData(db);
      await db.collection("assignments").updateOne({ id: "asgn_1" }, { $set: { title: "Special Title 1" } });
      await db.collection("academicstores").updateOne({}, {
        $set: {
          "students.alice_bca.marks": "corrupt_marks_string",
          deletedAssignments: ["alice_bca___Special Title 1"],
          dailyAttendance: ["corrupt_scalar_element", { attendanceId: "att_1", academicYear: "2026–27" }]
        }
      });

      const res = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true,
        localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN
      });
      assert.strictEqual(res.success, true, `Unexpected failure: ${JSON.stringify(res.errors)}`);
      assert.strictEqual(res.summary.domains.studentsAndMarks.counts.AMBIGUOUS_IDENTIFIER, 1);
      assert.ok(res.restrictedDetails.some(f => f.code === "MALFORMED_STUDENT_MARKS_MAP"));
      assert.strictEqual(res.summary.domains.tombstones.counts.CONFIGURATION_MISMATCH, 1);
      // Corrupt scalar element in dailyAttendance MUST register AMBIGUOUS_IDENTIFIER (never coerced to {} MISSING_IDENTIFIER)
      assert.strictEqual(res.summary.domains.dailyAttendance.counts.AMBIGUOUS_IDENTIFIER, 1);
      assert.strictEqual(res.summary.domains.dailyAttendance.counts.MISSING_IDENTIFIER, 0);
      assert.strictEqual(res.summary.domains.dailyAttendance.counts.SYNCHRONIZED_MATCH, 1);
    });

    // 31. CLI hardening: embedded creds rejected, invalid batch sizes, duplicate/unknown args, --uri-stdin secret silence
    await runAsyncTest("31. CLI rejects embedded credentials, invalid batch sizes, duplicate/unknown flags, and supports --uri-stdin silently", async () => {
      const cliPath = path.resolve(__dirname, "audit-academic-store-atlas.js");

      // Embedded credentials in --uri CLI argument rejected before connect
      const mockCliUser = "test_admin";
      const mockCliPass = "test_pw_fixture";
      const credArgv = spawnSync(process.execPath, [
        cliPath,
        "--target-host=127.0.0.1",
        `--target-db=${TEST_DB}`,
        "--local-test-only",
        `--uri=mongodb://${mockCliUser}:${mockCliPass}@127.0.0.1:27017/${TEST_DB}`
      ], { encoding: "utf8" });
      assert.notStrictEqual(credArgv.status, 0);
      assert.ok(credArgv.stderr.includes("CLI_CREDENTIALS_IN_ARGV_FORBIDDEN"));
      assert.ok(!credArgv.stderr.includes(mockCliPass) && !credArgv.stdout.includes(mockCliPass));

      // Invalid batch sizes rejected cleanly
      for (const badBatch of ["--batch-size=0", "--batch-size=-1", "--batch-size=abc", "--batch-size=501"]) {
        assert.throws(() => cliModule.parseCliArgs(["--target-host=127.0.0.1", `--target-db=${TEST_DB}`, badBatch]), /INVALID_CLI_BATCH_SIZE/);
      }
      // Duplicate & unknown CLI arguments rejected
      assert.throws(() => cliModule.parseCliArgs(["--target-host=127.0.0.1", "--target-host=localhost"]), /DUPLICATE_CLI_ARGUMENT/);
      assert.throws(() => cliModule.parseCliArgs(["--unknown-flag"]), /UNKNOWN_CLI_ARGUMENT/);

      // --uri-stdin reads secret URI cleanly without echoing URI/credentials to stdout/stderr
      const mockStdinUser = "test_audit_user";
      const mockStdinPass = "test_stdin_fixture";
      const secretUri = `mongodb://${mockStdinUser}:${mockStdinPass}@127.0.0.1:27017/${TEST_DB}`;
      const logs = [];
      const origLog = console.log;
      const origErr = console.error;
      console.log = (...m) => logs.push(m.join(" "));
      console.error = (...m) => logs.push(m.join(" "));
      try {
        await cliModule.main([
          "--target-host=127.0.0.1",
          `--target-db=${TEST_DB}`,
          "--local-test-only",
          "--uri-stdin"
        ], {
          readStdin: () => secretUri,
          runAudit: async (opts) => {
            assert.strictEqual(opts.uri, secretUri);
            assert.strictEqual(opts.allowUnauthenticatedLocalTest, undefined); // CLI does NOT force bypass!
            return {
              success: true,
              scanCompletedCompletely: true,
              isReadOnly: true,
              writesPerformed: 0,
              migrationAuthorized: false,
              durableReportPersisted: false,
              errors: [],
              summary: { totalFindingsByStatus: {} },
              adapterMetadata: { consistencyLevel: "NON_SNAPSHOT_MAJORITY_PRIMARY" }
            };
          }
        });
      } finally {
        console.log = origLog;
        console.error = origErr;
      }
      const joinedLogs = logs.join("\n");
      assert.ok(!joinedLogs.includes(mockStdinPass) && !joinedLogs.includes(secretUri));
    });

    // 32. SIGINT/SIGTERM cleanup, early-failure adapterMetadata consistency, and scrubbed error code retention
    await runAsyncTest("32. SIGINT/SIGTERM aborts cleanly, early failures include adapterMetadata, and scrubbed errors preserve Mongo code/codeName", async () => {
      // Scrubbed error retains safe numeric code and codeName while redacting URI & email
      const scrubbed = createScrubbedMongoError({
        code: 50,
        codeName: "MaxTimeMSExpired",
        message: "Failed against mongodb+srv://test_admin:TopSecret@cluster.mongodb.net/db for user@campus.edu"
      });
      assert.strictEqual(scrubbed.code, 50);
      assert.strictEqual(scrubbed.codeName, "MaxTimeMSExpired");
      assert.ok(!scrubbed.message.includes("TopSecret") && !scrubbed.message.includes("user@campus.edu"));

      // Early failure has consistent adapterMetadata
      const earlyBad = await runReadOnlyAcademicStoreAudit({});
      assert.strictEqual(earlyBad.success, false);
      assert.ok(earlyBad.adapterMetadata && earlyBad.adapterMetadata.isolatedConnectionUsed === false);

      // SIGINT during scan aborts cursors, closes ONLY owned connection, stops new batches, preserves exit code semantics
      await seedCleanBaselineData(db);
      const fakeSignalEmitter = new EventEmitter();
      let signalEmitted = false;
      const abortedRes = await runReadOnlyAcademicStoreAudit({
        uri: localUri,
        expectedHost: TEST_HOST,
        expectedDb: TEST_DB,
        mode: "local_test",
        allowUnauthenticatedLocalTest: true,
        localTestBypassToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
        _signalTarget: fakeSignalEmitter,
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "academicYears") return col;
          return {
            find: (f, opts) => {
              const cur = col.find(f, opts);
              const origToArr = cur.toArray.bind(cur);
              cur.toArray = async () => {
                const rows = await origToArr();
                if (!signalEmitted) {
                  signalEmitted = true;
                  fakeSignalEmitter.emit("SIGINT");
                }
                return rows;
              };
              return cur;
            }
          };
        }
      });
      assert.strictEqual(abortedRes.success, false);
      assert.strictEqual(abortedRes.abortedBySignal, "SIGINT");
      assert.strictEqual(abortedRes.adapterMetadata.ownedConnectionClosed, true);
      assert.strictEqual(seedConn.readyState, 1, "SIGINT abort must close ONLY adapter connection");
    });
  } finally {
    if (seedConn) {
      await seedConn.close(true);
    }
    if (mongod) {
      await mongod.stop();
    }
  }

  await runAuthenticatedReplicaSetTests();

  // Verify zero dangling open connections across entire suite
  const remainingOpenConns = mongoose.connections.filter(c => c.readyState !== 0);
  runTest("48. All test/adapter connections and instances are cleanly closed after harness teardown", () => {
    assert.strictEqual(remainingOpenConns.length, 0, `Expected 0 open Mongoose connections, found ${remainingOpenConns.length}`);
    assert.strictEqual(mongoose.connection.readyState, 0);
  });

  console.log("\n====================================================================");
  console.log(`ATLAS READ-ONLY ADAPTER TESTS COMPLETED: ${passed} PASSED, ${failed} FAILED`);
  console.log("====================================================================\n");

  if (failed > 0) process.exit(1);
}

async function runAuthenticatedReplicaSetTests() {
  console.log("\n--- Authenticated Local MongoMemoryReplSet Compatibility Suite ---");
  const rsDb = `cs_auth_rs_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const rootUser = "rs_ephemeral_admin";
  const rootPwd = crypto.randomBytes(16).toString("hex");
  const auditUser = "rs_audit_user";
  const auditPwd = crypto.randomBytes(16).toString("hex");
  const adminScopedAuditUser = "rs_admin_audit_user";
  const adminScopedAuditPwd = crypto.randomBytes(16).toString("hex");
  const missingFindUser = "rs_missing_find";
  const missingFindPwd = crypto.randomBytes(16).toString("hex");
  const missingListUser = "rs_missing_listcol";
  const missingListPwd = crypto.randomBytes(16).toString("hex");
  const noKillUser = "rs_no_killcursors";
  const noKillPwd = crypto.randomBytes(16).toString("hex");
  const extraColUser = "rs_extra_collection";
  const extraColPwd = crypto.randomBytes(16).toString("hex");
  const writePrivUser = "rs_write_priv";
  const writePrivPwd = crypto.randomBytes(16).toString("hex");
  const builtInRwUser = "rs_builtin_rw";
  const builtInRwPwd = crypto.randomBytes(16).toString("hex");
  const builtInReadUser = "rs_builtin_read";
  const builtInReadPwd = crypto.randomBytes(16).toString("hex");
  const wildcardCollUser = "rs_wildcard_coll";
  const wildcardCollPwd = crypto.randomBytes(16).toString("hex");

  let replSet = null;
  let rsAdminConn = null;
  let directAuditConn = null;
  let directAdminScopedConn = null;
  let directNoKillConn = null;

  try {
    replSet = await MongoMemoryReplSet.create({
      replSet: {
        count: 1,
        ip: TEST_HOST,
        dbName: rsDb,
        auth: {
          enable: true,
          customRootName: rootUser,
          customRootPwd: rootPwd
        }
      }
    });

    const rawUri = replSet.getUri(rsDb);
    const parsed = new URL(rawUri.replace("mongodb://", "http://"));
    const hostPort = `${parsed.hostname}:${parsed.port}`;
    const replSetName = parsed.searchParams.get("replicaSet");
    const makeUserUri = (u, p, authDb = rsDb) =>
      `mongodb://${encodeURIComponent(u)}:${encodeURIComponent(p)}@${hostPort}/${rsDb}?authSource=${authDb}&replicaSet=${replSetName}`;

    rsAdminConn = mongoose.createConnection(makeUserUri(rootUser, rootPwd, "admin"), {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 10000
    });
    await rsAdminConn.asPromise();
    const rsDbHandle = rsAdminConn.db;

    await seedCleanBaselineData(rsDbHandle);
    await rsDbHandle.collection("notes").insertMany([
      { _id: new mongoose.Types.ObjectId(), noteId: "auth_note_2", academicYear: "2026–27" },
      { _id: new mongoose.Types.ObjectId(), noteId: "auth_note_3", academicYear: "2026–27" },
      { _id: new mongoose.Types.ObjectId(), noteId: "auth_note_4", academicYear: "2026–27" }
    ]);
    await rsDbHandle.createCollection("unapproved_extra_col");
    await rsDbHandle.collection("unapproved_extra_col").insertOne({ marker: "extra" });

    // Create least-privilege custom role + test roles
    await rsDbHandle.command({
      createRole: "campusAuditReadRole",
      privileges: [
        { resource: { db: rsDb, collection: "" }, actions: ["listCollections"] },
        ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({
          resource: { db: rsDb, collection: col },
          actions: ["find", "killCursors"]
        }))
      ],
      roles: []
    });
    await rsDbHandle.command({
      createUser: auditUser,
      pwd: auditPwd,
      roles: [{ role: "campusAuditReadRole", db: rsDb }]
    });
    await rsDbHandle.admin().command({
      createUser: adminScopedAuditUser,
      pwd: adminScopedAuditPwd,
      roles: [{ role: "campusAuditReadRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditMissingFindRole",
      privileges: [
        { resource: { db: rsDb, collection: "" }, actions: ["listCollections"] },
        ...APPROVED_REAL_COLLECTION_NAMES.filter(c => c !== "notices").map(col => ({
          resource: { db: rsDb, collection: col },
          actions: ["find", "killCursors"]
        }))
      ],
      roles: []
    });
    await rsDbHandle.command({
      createUser: missingFindUser,
      pwd: missingFindPwd,
      roles: [{ role: "campusAuditMissingFindRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditMissingListColRole",
      privileges: APPROVED_REAL_COLLECTION_NAMES.map(col => ({
        resource: { db: rsDb, collection: col },
        actions: ["find", "killCursors"]
      })),
      roles: []
    });
    await rsDbHandle.command({
      createUser: missingListUser,
      pwd: missingListPwd,
      roles: [{ role: "campusAuditMissingListColRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditNoKillRole",
      privileges: [
        { resource: { db: rsDb, collection: "" }, actions: ["listCollections"] },
        ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({
          resource: { db: rsDb, collection: col },
          actions: ["find"]
        }))
      ],
      roles: []
    });
    await rsDbHandle.command({
      createUser: noKillUser,
      pwd: noKillPwd,
      roles: [{ role: "campusAuditNoKillRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditExtraColRole",
      privileges: [
        { resource: { db: rsDb, collection: "" }, actions: ["listCollections"] },
        ...[...APPROVED_REAL_COLLECTION_NAMES, "unapproved_extra_col"].map(col => ({
          resource: { db: rsDb, collection: col },
          actions: ["find", "killCursors"]
        }))
      ],
      roles: []
    });
    await rsDbHandle.command({
      createUser: extraColUser,
      pwd: extraColPwd,
      roles: [{ role: "campusAuditExtraColRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditWritePrivRole",
      privileges: [
        { resource: { db: rsDb, collection: "" }, actions: ["listCollections"] },
        ...APPROVED_REAL_COLLECTION_NAMES.map(col => ({
          resource: { db: rsDb, collection: col },
          actions: col === "marks" ? ["find", "killCursors", "insert", "update"] : ["find", "killCursors"]
        }))
      ],
      roles: []
    });
    await rsDbHandle.command({
      createUser: writePrivUser,
      pwd: writePrivPwd,
      roles: [{ role: "campusAuditWritePrivRole", db: rsDb }]
    });

    await rsDbHandle.command({
      createUser: builtInRwUser,
      pwd: builtInRwPwd,
      roles: [{ role: "readWrite", db: rsDb }]
    });
    await rsDbHandle.command({
      createUser: builtInReadUser,
      pwd: builtInReadPwd,
      roles: [{ role: "read", db: rsDb }]
    });

    await rsDbHandle.command({
      createRole: "campusAuditWildcardCollRole",
      privileges: [{ resource: { db: rsDb, collection: "" }, actions: ["listCollections", "find"] }],
      roles: []
    });
    await rsDbHandle.command({
      createUser: wildcardCollUser,
      pwd: wildcardCollPwd,
      roles: [{ role: "campusAuditWildcardCollRole", db: rsDb }]
    });

    // 33. Authenticated connectionStatus + showPrivileges + readConcern:majority + admin authSource verification
    await runAsyncTest("33. Real MongoMemoryReplSet connectionStatus(showPrivileges) + readConcern:majority works for custom least-privilege role", async () => {
      directAuditConn = mongoose.createConnection(makeUserUri(auditUser, auditPwd, rsDb), { serverSelectionTimeoutMS: 5000 });
      await directAuditConn.asPromise();

      const statusWithMajority = await directAuditConn.db.command(
        { connectionStatus: 1, showPrivileges: true },
        { readPreference: "primary", readConcern: { level: "majority" }, maxTimeMS: 5000 }
      );
      assert.strictEqual(statusWithMajority.ok, 1);
      const evalRes = evaluateEffectivePrivileges(statusWithMajority, { targetDb: rsDb, expectedDbUser: auditUser });
      assert.strictEqual(evalRes.ok, true);
      assert.strictEqual(evalRes.authenticatedUser, auditUser);
      assert.strictEqual(evalRes.dbListCollectionsGranted, true);
      assert.strictEqual(evalRes.scopedKillCursorsCollections.length, APPROVED_REAL_COLLECTION_NAMES.length);

      directAdminScopedConn = mongoose.createConnection(makeUserUri(adminScopedAuditUser, adminScopedAuditPwd, "admin"), { serverSelectionTimeoutMS: 5000 });
      await directAdminScopedConn.asPromise();
      const adminStatus = await directAdminScopedConn.db.command(
        { connectionStatus: 1, showPrivileges: true },
        { readPreference: "primary", readConcern: { level: "majority" }, maxTimeMS: 5000 }
      );
      const evalAdminScoped = evaluateEffectivePrivileges(adminStatus, { targetDb: rsDb, expectedDbUser: adminScopedAuditUser });
      assert.strictEqual(evalAdminScoped.ok, true);

      await directAuditConn.close(true);
      directAuditConn = null;
      await directAdminScopedConn.close(true);
      directAdminScopedConn = null;
    });

    // 34. Full authenticated end-to-end adapter run (no local bypass) + multi-batch cursor close
    await runAsyncTest("34. Full authenticated runReadOnlyAcademicStoreAudit (no bypass) succeeds with verified privileges and clean cursor close", async () => {
      const authUri = makeUserUri(auditUser, auditPwd, rsDb);
      const res = await runReadOnlyAcademicStoreAudit({
        uri: authUri,
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: auditUser,
        mode: "local_test",
        limits: { primaryBatchSize: 2 }
      });

      assert.strictEqual(res.success, true, `Unexpected authenticated audit errors: ${JSON.stringify(res.errors)}`);
      assert.strictEqual(res.scanCompletedCompletely, true);
      assert.strictEqual(res.isReadOnly, true);
      assert.strictEqual(res.writesPerformed, 0);
      assert.strictEqual(res.adapterMetadata.privilegeMode, "verified");
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
      assert.ok(res.adapterMetadata.stats.cursorCloses >= 10);
      assert.strictEqual(res.summary.domains.notes.completed, true);
      assert.strictEqual(res.summary.domains.notes.counts.PRIMARY_ONLY, 3);
      assert.strictEqual(res.summary.domains.studentsAndMarks.counts.SYNCHRONIZED_MATCH, 1);
    });

    // 35. Missing find privilege fails closed
    await runAsyncTest("35. Real authenticated account missing find on one approved collection fails closed", async () => {
      const res = await runReadOnlyAcademicStoreAudit({
        uri: makeUserUri(missingFindUser, missingFindPwd, rsDb),
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: missingFindUser,
        mode: "local_test"
      });
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.errors[0].code, "MISSING_REQUIRED_READ_PRIVILEGE");
      assert.strictEqual(res.adapterMetadata.stats.queriesExecuted, 0);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
    });

    // 36. Missing listCollections privilege fails closed
    await runAsyncTest("36. Real authenticated account missing listCollections fails closed", async () => {
      const res = await runReadOnlyAcademicStoreAudit({
        uri: makeUserUri(missingListUser, missingListPwd, rsDb),
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: missingListUser,
        mode: "local_test"
      });
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.errors[0].code, "MISSING_REQUIRED_LIST_COLLECTIONS");
      assert.strictEqual(res.adapterMetadata.stats.queriesExecuted, 0);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
    });

    // 37. Cursor close behavior without killCursors privilege
    await runAsyncTest("37. Account without killCursors verifies own-session non-zero cursor close compatibility", async () => {
      directNoKillConn = mongoose.createConnection(makeUserUri(noKillUser, noKillPwd, rsDb), { serverSelectionTimeoutMS: 5000 });
      await directNoKillConn.asPromise();
      const rawCur = directNoKillConn.db.collection("notes").find({}, { limit: 4, batchSize: 1, readPreference: "primary", readConcern: { level: "majority" } });
      await rawCur.next();
      assert.ok(rawCur.cursorId && !rawCur.cursorId.isZero(), "Expected open non-zero cursorId with batchSize=1");
      await rawCur.close();
      assert.strictEqual(rawCur.killed, true);
      await directNoKillConn.close(true);
      directNoKillConn = null;

      const res = await runReadOnlyAcademicStoreAudit({
        uri: makeUserUri(noKillUser, noKillPwd, rsDb),
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: noKillUser,
        mode: "local_test",
        limits: { primaryBatchSize: 2 }
      });
      assert.strictEqual(res.success, true, `Expected own-session close compatibility, got: ${JSON.stringify(res.errors)}`);
      assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
    });

    // 38. Extra collection, write/DDL actions, built-in readWrite/read, wildcard collection, wrong expectedDbUser fail closed
    await runAsyncTest("38. Real authenticated excess privileges (extra collection, write, readWrite, read, wildcard, wrong user) fail closed", async () => {
      const cases = [
        { user: extraColUser, pwd: extraColPwd, expectedUser: extraColUser, code: "UNAPPROVED_COLLECTION_PRIVILEGE" },
        { user: writePrivUser, pwd: writePrivPwd, expectedUser: writePrivUser, code: "EXCESSIVE_PRIVILEGES_REJECTED" },
        { user: builtInRwUser, pwd: builtInRwPwd, expectedUser: builtInRwUser, code: "FORBIDDEN_BUILT_IN_ROLE" },
        { user: builtInReadUser, pwd: builtInReadPwd, expectedUser: builtInReadUser, code: "WILDCARD_COLLECTION_PRIVILEGE_REJECTED" },
        { user: wildcardCollUser, pwd: wildcardCollPwd, expectedUser: wildcardCollUser, code: "WILDCARD_COLLECTION_PRIVILEGE_REJECTED" },
        { user: auditUser, pwd: auditPwd, expectedUser: "unexpected_other_user", code: "UNEXPECTED_AUTHENTICATED_USER" }
      ];
      for (const tc of cases) {
        const res = await runReadOnlyAcademicStoreAudit({
          uri: makeUserUri(tc.user, tc.pwd, rsDb),
          expectedHost: TEST_HOST,
          expectedDb: rsDb,
          expectedDbUser: tc.expectedUser,
          mode: "local_test"
        });
        assert.strictEqual(res.success, false, `Case ${tc.user}/${tc.expectedUser} should fail closed`);
        assert.strictEqual(res.errors[0].code, tc.code, `Expected ${tc.code} for ${tc.user}, got ${JSON.stringify(res.errors[0])}`);
        assert.strictEqual(res.adapterMetadata.stats.queriesExecuted, 0);
        assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      }
    });

    // 39. Auth failure scrubs secret & fails closed; Atlas production mode still disabled
    await runAsyncTest("39. Invalid password authentication failure fails closed cleanly and scrubs secrets; Atlas mode stays blocked", async () => {
      const wrongSecret = `WrongSecret_${crypto.randomBytes(8).toString("hex")}`;
      const res = await runReadOnlyAcademicStoreAudit({
        uri: makeUserUri(auditUser, wrongSecret, rsDb),
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: auditUser,
        mode: "local_test"
      });
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.scanCompletedCompletely, false);
      assert.ok(res.errors.length >= 1);
      assert.ok(!JSON.stringify(res).includes(wrongSecret), "Wrong password must never appear in adapter error report");
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);

      const atlasBlocked = await runReadOnlyAcademicStoreAudit({
        uri: "mongodb+srv://cluster0.abcde.mongodb.net/campussphere",
        expectedHost: "cluster0.abcde.mongodb.net",
        expectedDb: "campussphere",
        mode: "atlas"
      });
      assert.strictEqual(atlasBlocked.success, false);
      assert.strictEqual(atlasBlocked.errors[0].code, "PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30");
    });

    // Helper for Round 3.32.2 server-side zero idle-cursor & connection-closure assertions
    const assertZeroIdleCursorsAndClosed = async (label) => {
      const openConns = mongoose.connections.filter(c => c.readyState !== 0);
      assert.strictEqual(
        openConns.length,
        1,
        `[${label}] Expected only rsAdminConn open, found ${openConns.length}`
      );
      assert.strictEqual(openConns[0], rsAdminConn, `[${label}] Unexpected leftover open connection`);

      const currentOps = await rsAdminConn.getClient().db("admin").aggregate([
        { $currentOp: { allUsers: true, idleCursors: true } }
      ]).toArray();
      const leftoverIdleCursors = currentOps.filter(op =>
        op &&
        op.type === "idleCursor" &&
        op.ns &&
        String(op.ns).startsWith(`${rsDb}.`)
      );
      assert.strictEqual(
        leftoverIdleCursors.length,
        0,
        `[${label}] Expected 0 active/idle cursors on '${rsDb}', found ${leftoverIdleCursors.length}`
      );
    };

    const assertNoKillRoleVerified = async () => {
      const chkConn = mongoose.createConnection(makeUserUri(noKillUser, noKillPwd, rsDb), { serverSelectionTimeoutMS: 5000 });
      try {
        await chkConn.asPromise();
        const st = await chkConn.db.command({ connectionStatus: 1, showPrivileges: true });
        const ev = evaluateEffectivePrivileges(st, { targetDb: rsDb, expectedDbUser: noKillUser });
        assert.strictEqual(ev.ok, true);
        assert.strictEqual(ev.dbListCollectionsGranted, true);
        assert.deepStrictEqual(ev.scopedKillCursorsCollections, []);
      } finally {
        await chkConn.close(true);
      }
    };

    await assertNoKillRoleVerified();
    const noKillUri = makeUserUri(noKillUser, noKillPwd, rsDb);

    // 40. Closing non-zero find cursor before exhaustion without killCursors
    await runAsyncTest("40. [No killCursors] Closing non-zero find cursor before exhaustion succeeds cleanly", async () => {
      const conn = mongoose.createConnection(noKillUri, { serverSelectionTimeoutMS: 5000 });
      try {
        await conn.asPromise();
        const cur = conn.db.collection("notes").find({}, {
          limit: 4,
          batchSize: 1,
          readPreference: "primary",
          readConcern: { level: "majority" }
        });
        const doc = await cur.next();
        assert.ok(doc, "Expected first document from notes");
        assert.ok(cur.cursorId && !cur.cursorId.isZero(), "Expected live non-zero find cursorId before close");
        const cursorIdStr = cur.cursorId.toString();
        assert.ok(cursorIdStr !== "0", `Expected non-zero cursorId string, got ${cursorIdStr}`);
        await cur.close();
        assert.strictEqual(cur.killed, true);
      } finally {
        await conn.close(true);
      }
      await assertZeroIdleCursorsAndClosed("test40-find-close");
    });

    // 41. Closing non-zero academicstores aggregation cursor before exhaustion without killCursors
    await runAsyncTest("41. [No killCursors] Closing non-zero academicstores aggregation cursor before exhaustion succeeds cleanly", async () => {
      const tempStoreId = new mongoose.Types.ObjectId();
      await rsDbHandle.collection("academicstores").insertOne({
        _id: tempStoreId,
        storeKey: "temp_second_store_41",
        activeAcademicYear: "2026–27"
      });
      const conn = mongoose.createConnection(noKillUri, { serverSelectionTimeoutMS: 5000 });
      try {
        await conn.asPromise();
        const pipe = buildAcademicStoreMinimizationPipeline({}, 2, 100);
        const aggCur = conn.db.collection("academicstores").aggregate(pipe, {
          allowDiskUse: false,
          readPreference: "primary",
          readConcern: { level: "majority" },
          cursor: { batchSize: 1 }
        });
        const firstStore = await aggCur.next();
        assert.ok(firstStore, "Expected first aggregated academicstore doc");
        assert.ok(aggCur.cursorId && !aggCur.cursorId.isZero(), "Expected live non-zero aggregate cursorId before close");
        const cursorIdStr = aggCur.cursorId.toString();
        assert.ok(cursorIdStr !== "0", `Expected non-zero aggregate cursorId, got ${cursorIdStr}`);
        await aggCur.close();
        assert.strictEqual(aggCur.killed, true);
      } finally {
        await conn.close(true);
        await rsDbHandle.collection("academicstores").deleteOne({ _id: tempStoreId });
      }
      await assertZeroIdleCursorsAndClosed("test41-agg-close");
    });

    // 42. Adapter cleanup after interrupted find operation with live non-zero cursor (no killCursors)
    await runAsyncTest("42. [No killCursors] Adapter cleans up non-zero find cursor after mid-operation error", async () => {
      let seenNonZeroCursorId = null;
      let cursorCloseCalls = 0;
      let closedCursorRef = null;

      const res = await runReadOnlyAcademicStoreAudit({
        uri: noKillUri,
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: noKillUser,
        mode: "local_test",
        limits: { primaryBatchSize: 2 },
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "notes") return col;
          return {
            find: (f, opts) => {
              const cur = col.find(f, { ...opts, limit: 4, batchSize: 1 });
              const origClose = cur.close.bind(cur);
              cur.close = async () => {
                cursorCloseCalls++;
                return origClose();
              };
              cur.toArray = async () => {
                const first = await cur.next();
                assert.ok(first && cur.cursorId && !cur.cursorId.isZero(), "Expected live non-zero find cursor before interruption");
                seenNonZeroCursorId = cur.cursorId.toString();
                closedCursorRef = cur;
                throw new Error("Simulated interrupted find before exhaustion");
              };
              return cur;
            }
          };
        }
      });

      assert.strictEqual(res.success, false);
      assert.strictEqual(res.summary.domains.notes.completed, false);
      assert.ok(seenNonZeroCursorId && seenNonZeroCursorId !== "0");
      assert.strictEqual(cursorCloseCalls, 1);
      assert.strictEqual(closedCursorRef.killed, true);
      assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
      assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      await assertZeroIdleCursorsAndClosed("test42-interrupted-find");
    });

    // 43. Adapter cleanup after interrupted aggregation operation with live non-zero cursor (no killCursors)
    await runAsyncTest("43. [No killCursors] Adapter cleans up non-zero academicstores aggregate cursor after mid-operation error", async () => {
      const tempStoreId = new mongoose.Types.ObjectId();
      await rsDbHandle.collection("academicstores").insertOne({
        _id: tempStoreId,
        storeKey: "temp_second_store_43",
        activeAcademicYear: "2026–27"
      });
      let seenNonZeroAggCursorId = null;
      let aggCloseCalls = 0;
      let closedAggCursorRef = null;

      try {
        const res = await runReadOnlyAcademicStoreAudit({
          uri: noKillUri,
          expectedHost: TEST_HOST,
          expectedDb: rsDb,
          expectedDbUser: noKillUser,
          mode: "local_test",
          wrapCollectionHandle: (logicalName, col) => {
            if (logicalName !== "academicStores") return col;
            return {
              aggregate: (pipe, opts) => {
                const cur = col.aggregate(pipe, { ...opts, cursor: { batchSize: 1 } });
                const origClose = cur.close.bind(cur);
                cur.close = async () => {
                  aggCloseCalls++;
                  return origClose();
                };
                cur.toArray = async () => {
                  const first = await cur.next();
                  assert.ok(first && cur.cursorId && !cur.cursorId.isZero(), "Expected live non-zero aggregate cursor before interruption");
                  seenNonZeroAggCursorId = cur.cursorId.toString();
                  closedAggCursorRef = cur;
                  throw new Error("Simulated interrupted aggregate before exhaustion");
                };
                return cur;
              }
            };
          }
        });

        assert.strictEqual(res.success, false);
        assert.ok(seenNonZeroAggCursorId && seenNonZeroAggCursorId !== "0");
        assert.strictEqual(aggCloseCalls, 1);
        assert.strictEqual(closedAggCursorRef.killed, true);
        assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
        assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      } finally {
        await rsDbHandle.collection("academicstores").deleteOne({ _id: tempStoreId });
      }
      await assertZeroIdleCursorsAndClosed("test43-interrupted-agg");
    });

    // 44 & 45. SIGINT and SIGTERM while active non-zero cursor exists (no killCursors, deterministic barriers)
    for (const sigSpec of [
      { testNum: 44, signal: "SIGINT" },
      { testNum: 45, signal: "SIGTERM" }
    ]) {
      await runAsyncTest(`${sigSpec.testNum}. [No killCursors] ${sigSpec.signal} aborts and closes active non-zero cursor cleanly`, async () => {
        const fakeSignals = new EventEmitter();
        let capturedCursorId = null;
        let signalClosedCursor = null;
        let closeCount = 0;

        const res = await runReadOnlyAcademicStoreAudit({
          uri: noKillUri,
          expectedHost: TEST_HOST,
          expectedDb: rsDb,
          expectedDbUser: noKillUser,
          mode: "local_test",
          _signalTarget: fakeSignals,
          wrapCollectionHandle: (logicalName, col) => {
            if (logicalName !== "notes") return col;
            return {
              find: (f, opts) => {
                const cur = col.find(f, { ...opts, limit: 4, batchSize: 1 });
                let resolveClosed;
                const closedPromise = new Promise(resolve => { resolveClosed = resolve; });
                const origClose = cur.close.bind(cur);
                cur.close = async () => {
                  closeCount++;
                  try {
                    return await origClose();
                  } finally {
                    resolveClosed();
                  }
                };
                cur.toArray = async () => {
                  const first = await cur.next();
                  assert.ok(first && cur.cursorId && !cur.cursorId.isZero(), `Expected live non-zero cursor before ${sigSpec.signal}`);
                  capturedCursorId = cur.cursorId.toString();
                  signalClosedCursor = cur;
                  fakeSignals.emit(sigSpec.signal);
                  await closedPromise;
                  assert.strictEqual(cur.killed, true, `Cursor must be killed during ${sigSpec.signal} abort`);
                  return [first];
                };
                return cur;
              }
            };
          }
        });

        assert.strictEqual(res.success, false);
        assert.strictEqual(res.abortedBySignal, sigSpec.signal);
        assert.ok(capturedCursorId && capturedCursorId !== "0");
        assert.ok(closeCount >= 1);
        assert.strictEqual(signalClosedCursor.killed, true);
        assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
        assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
        assert.strictEqual(fakeSignals.listenerCount("SIGINT"), 0);
        assert.strictEqual(fakeSignals.listenerCount("SIGTERM"), 0);
        await assertZeroIdleCursorsAndClosed(`test${sigSpec.testNum}-${sigSpec.signal}`);
      });
    }

    // 46. SDAM/topology abort while real active non-zero cursor exists (no killCursors)
    await runAsyncTest("46. [No killCursors] SDAM topology abort closes active non-zero MongoDB cursor without killCursors", async () => {
      let capturedCursorId = null;
      let sdamCursor = null;
      let closeCount = 0;
      let realSdamConn = null;
      let activeFakeClient = null;

      try {
        const res = await runReadOnlyAcademicStoreAudit({
          uri: `mongodb+srv://c1.abc.mongodb.net/${rsDb}`,
          expectedHost: "c1.abc.mongodb.net",
          expectedDb: rsDb,
          expectedDbUser: noKillUser,
          mode: "atlas",
          simulationHarnessToken: LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
          dnsResolver: {
            resolveSrv: async () => [{ name: "c1-shard-00-00.abc.mongodb.net", port: 27017 }],
            resolveTxt: async () => []
          },
          _internalCreateConnectionFn: (_uri, connOpts) => {
            realSdamConn = mongoose.createConnection(noKillUri, {
              autoIndex: false,
              autoCreate: false,
              serverSelectionTimeoutMS: 5000,
              readPreference: "primary",
              readConcern: { level: "majority" }
            });
            activeFakeClient = Object.assign(new EventEmitter(), {
              options: connOpts,
              topology: { description: { servers: new Map([["c1-shard-00-00.abc.mongodb.net:27017", {}]]) } }
            });
            const proxyConn = Object.assign(new EventEmitter(), {
              readyState: 1,
              getClient: () => activeFakeClient,
              asPromise: async () => {
                await realSdamConn.asPromise();
                proxyConn.db = realSdamConn.db;
                return proxyConn;
              },
              close: async (force) => {
                proxyConn.readyState = 0;
                if (realSdamConn) await realSdamConn.close(force);
              },
              destroy: async (force) => {
                proxyConn.readyState = 0;
                if (realSdamConn && typeof realSdamConn.destroy === "function") await realSdamConn.destroy(force);
              },
              db: null
            });
            return proxyConn;
          },
          wrapCollectionHandle: (logicalName, col) => {
            if (logicalName !== "notes") return col;
            return {
              find: (f, opts) => {
                const cur = col.find(f, { ...opts, limit: 4, batchSize: 1 });
                let resolveClosed;
                const closedPromise = new Promise(resolve => { resolveClosed = resolve; });
                const origClose = cur.close.bind(cur);
                cur.close = async () => {
                  closeCount++;
                  try {
                    return await origClose();
                  } finally {
                    resolveClosed();
                  }
                };
                cur.toArray = async () => {
                  const first = await cur.next();
                  assert.ok(first && cur.cursorId && !cur.cursorId.isZero(), "Expected live non-zero cursor before SDAM abort");
                  capturedCursorId = cur.cursorId.toString();
                  sdamCursor = cur;
                  activeFakeClient.topology.description.servers.set("rogue.evil.net:27017", {});
                  activeFakeClient.emit("serverDescriptionChanged", { address: "rogue.evil.net:27017" });
                  await closedPromise;
                  assert.strictEqual(cur.killed, true, "Real non-zero cursor must be killed during SDAM abort");
                  return [first];
                };
                return cur;
              }
            };
          }
        });

        assert.strictEqual(res.success, false);
        assert.strictEqual(res.scanCompletedCompletely, false);
        assert.ok(capturedCursorId && capturedCursorId !== "0");
        assert.ok(closeCount >= 1);
        assert.strictEqual(sdamCursor.killed, true);
        assert.ok(res.errors.some(e => e.code === "UNAPPROVED_TOPOLOGY_HOST" || String(e.message).includes("UNAPPROVED_TOPOLOGY_HOST")));
        assert.deepStrictEqual(res.adapterMetadata.cleanupErrors, []);
        assert.strictEqual(res.adapterMetadata.ownedConnectionClosed, true);
      } finally {
        if (realSdamConn && realSdamConn.readyState !== 0) {
          await realSdamConn.close(true);
        }
      }
      await assertZeroIdleCursorsAndClosed("test46-sdam-abort");
    });

    // 47. Cleanup failure reporting, signal handler baseline restoration, and CLI process exit behavior
    await runAsyncTest("47. [No killCursors] Cleanup errors report cleanly, process signal handlers restore, and CLI exits accurately", async () => {
      const baseSigIntCount = process.listenerCount("SIGINT");
      const baseSigTermCount = process.listenerCount("SIGTERM");
      let seenCleanupErrCursorId = null;

      // Simulated cursor close failure still releases real underlying server cursor cleanly in test finally
      const cleanupErrRes = await runReadOnlyAcademicStoreAudit({
        uri: noKillUri,
        expectedHost: TEST_HOST,
        expectedDb: rsDb,
        expectedDbUser: noKillUser,
        mode: "local_test",
        wrapCollectionHandle: (logicalName, col) => {
          if (logicalName !== "notes") return col;
          return {
            find: (f, opts) => {
              const cur = col.find(f, { ...opts, limit: 4, batchSize: 1 });
              const origClose = cur.close.bind(cur);
              cur.close = async () => {
                try {
                  throw Object.assign(new Error("Simulated cursor close failure during cleanup"), { code: 13, codeName: "Unauthorized" });
                } finally {
                  await origClose();
                }
              };
              cur.toArray = async () => {
                const first = await cur.next();
                assert.ok(first && cur.cursorId && !cur.cursorId.isZero(), "Expected live non-zero cursor before simulated close error");
                seenCleanupErrCursorId = cur.cursorId.toString();
                return [first];
              };
              return cur;
            }
          };
        }
      });

      assert.ok(seenCleanupErrCursorId && seenCleanupErrCursorId !== "0");
      assert.strictEqual(cleanupErrRes.success, false);
      assert.strictEqual(cleanupErrRes.scanCompletedCompletely, false);
      assert.ok(cleanupErrRes.adapterMetadata.cleanupErrors.some(e => e.scope === "cursor" && e.collection === "notes" && e.code === 13));
      assert.ok(cleanupErrRes.errors.some(e => e.scope === "cursor" && e.code === 13));
      assert.strictEqual(cleanupErrRes.adapterMetadata.ownedConnectionClosed, true);
      assert.strictEqual(process.listenerCount("SIGINT"), baseSigIntCount, "Default process SIGINT listener must be restored");
      assert.strictEqual(process.listenerCount("SIGTERM"), baseSigTermCount, "Default process SIGTERM listener must be restored");
      await assertZeroIdleCursorsAndClosed("test47-cleanup-error");

      // Real CLI child process exit behavior with noKillUser (exit 0) and missingFindUser (non-zero exit, scrubbed secrets)
      const cliPath = path.resolve(__dirname, "audit-academic-store-atlas.js");
      const okCli = spawnSync(process.execPath, [
        cliPath,
        `--target-host=${TEST_HOST}`,
        `--target-db=${rsDb}`,
        `--expected-db-user=${noKillUser}`,
        "--local-test-only",
        "--uri-stdin"
      ], { input: noKillUri, encoding: "utf8" });
      assert.strictEqual(okCli.status, 0, `Expected CLI exit 0 for noKillUser, stderr: ${okCli.stderr}`);
      assert.ok(!okCli.stdout.includes(noKillPwd) && !okCli.stderr.includes(noKillPwd));

      const failCli = spawnSync(process.execPath, [
        cliPath,
        `--target-host=${TEST_HOST}`,
        `--target-db=${rsDb}`,
        `--expected-db-user=${missingFindUser}`,
        "--local-test-only",
        "--uri-stdin"
      ], { input: makeUserUri(missingFindUser, missingFindPwd, rsDb), encoding: "utf8" });
      assert.notStrictEqual(failCli.status, 0, "Expected non-zero CLI exit when required find privilege is missing");
      assert.ok(!failCli.stdout.includes(missingFindPwd) && !failCli.stderr.includes(missingFindPwd));
      await assertZeroIdleCursorsAndClosed("test47-cli-exit");
    });
  } finally {
    if (directNoKillConn) {
      try { await directNoKillConn.close(true); } catch (_e) {}
    }
    if (directAdminScopedConn) {
      try { await directAdminScopedConn.close(true); } catch (_e) {}
    }
    if (directAuditConn) {
      try { await directAuditConn.close(true); } catch (_e) {}
    }
    if (rsAdminConn) {
      try { await rsAdminConn.close(true); } catch (_e) {}
    }
    if (replSet) {
      await replSet.stop();
    }
  }
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch(async err => {
      console.error("Test suite fatal error:", err);
      try {
        if (seedConn) await seedConn.close(true);
      } catch (_e) {}
      try {
        if (mongod) await mongod.stop();
      } catch (_e) {}
      process.exit(1);
    });
}
