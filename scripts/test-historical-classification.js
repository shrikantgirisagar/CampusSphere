// scripts/test-historical-classification.js
// Acceptance Test Suite for CampusSphere Phase 8 Section 3.3.3.6:
// Safe Historical Academic-Year Data Classification & Migration (Finding R-04)

const assert = require("assert");
const {
  CLASSIFICATION_STATES,
  MODEL_MAP,
  AUDIT_COLLECTION_FIELD_ALLOWLISTS,
  buildStudentLookupIndex,
  resolveRecordStudentIdentity,
  classifyRecord,
  runDryRunAudit,
  validateHumanApprovals,
  generateMigrationId,
  buildControlledExecutionPlan,
  runMigration,
  generateRollbackManifest,
  rollbackExecution
} = require("./migrate-academic-years");

const mockKnownYears = [
  {
    yearCode: "2025–26",
    title: "Academic Year 2025–26",
    status: "completed",
    startDate: new Date("2025-06-01T00:00:00.000Z"),
    endDate: new Date("2026-05-31T23:59:59.999Z")
  },
  {
    yearCode: "2026–27",
    title: "Academic Year 2026–27",
    status: "active",
    startDate: new Date("2026-06-01T00:00:00.000Z"),
    endDate: new Date("2027-05-31T23:59:59.999Z")
  },
  {
    yearCode: "2027–28",
    title: "Academic Year 2027–28",
    status: "upcoming",
    startDate: new Date("2027-06-01T00:00:00.000Z"),
    endDate: new Date("2028-05-31T23:59:59.999Z")
  }
];

let passed = 0;
let failed = 0;

function runTest(testName, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${testName}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${testName}`);
    console.error(`    Error: ${err.message}`);
    failed++;
  }
}

async function runAsyncTest(testName, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${testName}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${testName}`);
    console.error(`    Error: ${err.message}`);
    failed++;
  }
}

async function main() {
  console.log("====================================================================");
  console.log("ACCEPTANCE TEST SUITE: SECTION 3.3.3.6 HISTORICAL DATA CLASSIFICATION");
  console.log("====================================================================\n");

  // Test 1: Explicitly associated historical record remains associated with original year
  runTest("1. Explicitly associated historical record remains associated with original year", () => {
    const historicalRec = {
      _id: "rec1",
      academicYear: "2024–25",
      subject: "cprog",
      studentId: "student1"
    };
    const res = classifyRecord("attendance", historicalRec, { knownYears: mockKnownYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.CONFIRMED);
    assert.strictEqual(res.resolvedYear, "2024–25");
    assert.strictEqual(historicalRec.academicYear, "2024–25", "Original record must not be mutated");
  });

  // Test 2: Record without academic-year association is NOT assigned to active year
  runTest("2. Record without academic-year association is NOT assigned to active year", () => {
    const unassignedRec = {
      _id: "rec2",
      subject: "cprog",
      studentId: "student2"
    };
    const res = classifyRecord("attendance", unassignedRec, { knownYears: mockKnownYears });
    assert.notStrictEqual(res.state, CLASSIFICATION_STATES.CONFIRMED);
    assert.strictEqual(res.state, CLASSIFICATION_STATES.UNVERSIONED);
    assert.strictEqual(res.resolvedYear, null, "Must never automatically assign active year");
  });

  // Test 3: Student's admission year is NOT automatically used for every historical record
  runTest("3. Student's admission year is NOT automatically used for every historical record", () => {
    const student = { username: "student1", admissionYear: "2025–26", academicYear: "2026–27" };
    const rec = {
      _id: "rec3",
      subject: "java",
      studentId: "student1",
      semester: "3rd Semester"
    };
    const res = classifyRecord("attendance", rec, { knownYears: mockKnownYears, student });
    assert.notStrictEqual(res.state, CLASSIFICATION_STATES.CONFIRMED);
    assert.strictEqual(res.state, CLASSIFICATION_STATES.UNVERSIONED);
    assert.strictEqual(res.resolvedYear, null);
  });

  // Test 4: Record with conflicting evidence is classified as CONFLICTING
  runTest("4. Record with conflicting evidence is classified as CONFLICTING", () => {
    const conflictingRec = {
      _id: "rec4",
      academicYear: "2025–26",
      date: new Date("2026-11-15T10:00:00.000Z"), // Falls in 2026–27, contradicts 2025–26
      subject: "cprog"
    };
    const res = classifyRecord("attendance", conflictingRec, { knownYears: mockKnownYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.strictEqual(res.resolvedYear, "2025–26");
    assert.ok(res.reason.includes("contradiction"), "Reason must articulate contradiction");
  });

  // Test 5: Record with multiple plausible years is classified as AMBIGUOUS
  runTest("5. Record with multiple plausible years is classified as AMBIGUOUS", () => {
    // Mock overlapping year intervals
    const overlappingYears = [
      {
        yearCode: "2025–26",
        startDate: new Date("2025-06-01"),
        endDate: new Date("2026-07-01") // overlaps with next
      },
      {
        yearCode: "2026–27",
        startDate: new Date("2026-06-01"),
        endDate: new Date("2027-05-31")
      }
    ];
    const ambiguousRec = {
      _id: "rec5",
      date: new Date("2026-06-15"),
      subject: "ds"
    };
    const res = classifyRecord("attendance", ambiguousRec, { knownYears: overlappingYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.AMBIGUOUS);
    assert.strictEqual(res.resolvedYear, null);
    assert.ok(res.evidence.matchedYears.length > 1);
  });

  // Test 6: Record with no reliable evidence is classified as UNVERSIONED
  runTest("6. Record with no reliable evidence is classified as UNVERSIONED", () => {
    const unversionedRec = {
      _id: "rec6",
      semester: "1st Semester",
      subject: "kannada"
    };
    const res = classifyRecord("attendance", unversionedRec, { knownYears: mockKnownYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.UNVERSIONED);
    assert.strictEqual(res.resolvedYear, null);
  });

  // Test 7: Date alone does NOT produce an unsupported confirmed association
  runTest("7. Date alone does NOT produce an unsupported confirmed association (yields EVIDENCE_REQUIRED)", () => {
    const datedRec = {
      _id: "rec7",
      date: new Date("2026-08-20T10:00:00.000Z"),
      subject: "os"
    };
    const res = classifyRecord("attendance", datedRec, { knownYears: mockKnownYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.notStrictEqual(res.state, CLASSIFICATION_STATES.CONFIRMED, "Date alone must NEVER yield CONFIRMED");
    assert.strictEqual(res.resolvedYear, "2026–27");
  });

  const mockDbModels = {
    academicYears: { find: () => ({ sort: () => ({ lean: async () => mockKnownYears }) }) },
    users: { find: () => ({ lean: async () => [{ username: "student1", role: "student", admissionYear: "2025–26" }] }) },
    attendance: { find: () => ({ lean: async () => [{ _id: "att1", academicYear: "2026–27" }, { _id: "att2", date: new Date("2026-08-01") }] }) },
    marks: { find: () => ({ lean: async () => [{ _id: "mk1", academicYear: "2026–27" }] }) },
    timetables: { find: () => ({ lean: async () => [] }) },
    assignments: { find: () => ({ lean: async () => [] }) },
    notes: { find: () => ({ lean: async () => [] }) },
    notices: { find: () => ({ lean: async () => [] }) },
    syllabi: { find: () => ({ lean: async () => [] }) }
  };

  // Test 8: Dry-run performs zero database writes
  await runAsyncTest("8. Dry-run performs zero database writes", async () => {
    const auditRes = await runDryRunAudit({ models: mockDbModels });
    assert.strictEqual(auditRes.isDryRun, true);
    assert.strictEqual(auditRes.writesPerformed, 0);
  });

  // Test 9: Dry-run does NOT create academic-year records
  await runAsyncTest("9. Dry-run does NOT create academic-year records", async () => {
    const auditRes = await runDryRunAudit({ models: mockDbModels });
    assert.strictEqual(auditRes.createdYears, 0);
  });

  // Test 10: Dry-run does NOT activate an academic year
  await runAsyncTest("10. Dry-run does NOT activate an academic year", async () => {
    const auditRes = await runDryRunAudit({ models: mockDbModels });
    assert.strictEqual(auditRes.activatedYears, 0);
  });

  // Test 11: Existing associations are never overwritten by classification
  runTest("11. Existing associations are never overwritten by classification", () => {
    const doc = { _id: "doc11", academicYear: "2025–26", subject: "java" };
    const originalDoc = JSON.stringify(doc);
    classifyRecord("marks", doc, { knownYears: mockKnownYears });
    assert.strictEqual(JSON.stringify(doc), originalDoc, "Input document must remain completely unmutated");
  });

  // Test 12: Classification output explains why each record received its classification
  runTest("12. Classification output explains why each record received its classification", () => {
    const records = [
      { rec: { academicYear: "2026–27" }, expected: CLASSIFICATION_STATES.CONFIRMED },
      { rec: { academicYear: "2026/27-invalid" }, expected: CLASSIFICATION_STATES.INVALID },
      { rec: { date: new Date("2026-09-01") }, expected: CLASSIFICATION_STATES.EVIDENCE_REQUIRED },
      { rec: { semester: "2nd Semester" }, expected: CLASSIFICATION_STATES.UNVERSIONED },
      { rec: { academicYear: "2025–26", markId: "2026-27_sem3_java" }, expected: CLASSIFICATION_STATES.CONFLICTING }
    ];

    for (const item of records) {
      const res = classifyRecord("marks", item.rec, { knownYears: mockKnownYears });
      assert.strictEqual(res.state, item.expected);
      assert.ok(typeof res.reason === "string" && res.reason.length > 10, "Reason must be descriptive string");
    }
  });

  // Test 13: Existing migration behavior cannot silently backfill records to current active year
  await runAsyncTest("13. Existing migration behavior cannot silently backfill records to current active year", async () => {
    // Calling runMigration without flags must run dry-run audit only
    const res = await runMigration({ dryRun: true, models: mockDbModels });
    assert.strictEqual(res.isDryRun, true);
    assert.strictEqual(res.writesPerformed, 0);
  });

  // Test 14: Any future migration mechanism requires explicit authorization
  await runAsyncTest("14. Any future migration mechanism requires explicit authorization", async () => {
    let errorThrown = false;
    try {
      // Attempt live migration without flags
      await runMigration({ liveExecuteAuthorized: false, dryRun: false });
    } catch (err) {
      errorThrown = true;
      assert.ok(err.message.includes("MIGRATION_BLOCKED"));
    }
    assert.ok(errorThrown, "Live migration must fail without explicit authorization");

    let adminError = false;
    try {
      // Attempt live migration with authorization but without adminUser
      await runMigration({ liveExecuteAuthorized: true, adminUser: null, dryRun: false });
    } catch (err) {
      adminError = true;
      assert.ok(err.message.includes("admin-user"));
    }
    assert.ok(adminError, "Live migration must fail without adminUser specified");
  });

  // Test 15: Rollback design preserves unrelated updates
  await runAsyncTest("15. Rollback design preserves unrelated updates", async () => {
    const mockStorage = {
      doc_clean: { _id: "doc_clean", academicYear: "2026–27" },
      doc_modified: { _id: "doc_modified", academicYear: "2027–28_intervening_update" }
    };

    const mockModel = {
      findById: async (id) => mockStorage[id]
    };

    const manifest = generateRollbackManifest("TEST_EXEC_1", [
      { collection: "testCol", documentId: "doc_clean", field: "academicYear", originalValue: null, newValue: "2026–27" },
      { collection: "testCol", documentId: "doc_modified", field: "academicYear", originalValue: null, newValue: "2026–27" }
    ]);

    const rollbackResult = await rollbackExecution(manifest, {
      dryRun: true,
      models: { testCol: mockModel }
    });

    assert.strictEqual(rollbackResult.totalItems, 2);
    assert.strictEqual(rollbackResult.restoredCount, 1, "doc_clean must be restored");
    assert.strictEqual(rollbackResult.preservedCount, 1, "doc_modified must be preserved");

    const cleanDetail = rollbackResult.details.find(d => d.documentId === "doc_clean");
    assert.strictEqual(cleanDetail.status, "RESTORED");

    const modifiedDetail = rollbackResult.details.find(d => d.documentId === "doc_modified");
    assert.strictEqual(modifiedDetail.status, "PRESERVED_INTERVENING_UPDATE");
    assert.ok(modifiedDetail.reason.includes("Intervening update preserved"));
  });

  // Test 16: WP-A Schema-accurate student lookup & admission contradiction for Attendance, Mark, and Assignment
  await runAsyncTest("16. Attendance/Mark/Assignment resolve real identity fields and detect admission contradictions", async () => {
    const schemaMockModels = {
      academicYears: { find: () => ({ sort: () => ({ lean: async () => mockKnownYears }) }) },
      users: {
        find: () => ({
          lean: async () => [
            { username: "Alice_Bca", usernameLower: "alice_bca", id: "stu-01", role: "student", admissionYear: "2026–27" },
            { username: "bob_bca", usernameLower: "bob_bca", id: "stu-02", role: "student", admissionYear: "2024–25" }
          ]
        })
      },
      attendance: {
        find: () => ({
          lean: async () => [
            { _id: "att_u", academicYear: "2025–26", studentUsername: "alice_bca" }, // 2025-26 < admissionYear 2026-27 => CONFLICTING
            { _id: "att_map", academicYear: "2026–27", records: { Alice_Bca: "P", bob_bca: "A" } }, // valid multi-student
            { _id: "att_ghost", academicYear: "2026–27", studentUsername: "ghost_student" } // UNRESOLVABLE => EVIDENCE_REQUIRED
          ]
        })
      },
      marks: {
        find: () => ({
          lean: async () => [
            { _id: "mk_ok", academicYear: "2026–27", studentUsername: "ALICE_BCA", subject: "python" }, // CONFIRMED
            { _id: "mk_contra", academicYear: "2025–26", studentUsername: "alice_bca", subject: "cprog" }, // CONFLICTING admission
            { _id: "mk_missing_stu", academicYear: "2026–27", subject: "dbms" } // MISSING student => EVIDENCE_REQUIRED
          ]
        })
      },
      assignments: {
        find: () => ({
          lean: async () => [
            { _id: "asgn_stu", academicYear: "2025–26", student: "alice_bca", subject: "cprog" }, // CONFLICTING admission
            { _id: "asgn_all", academicYear: "2026–27", student: "all", subject: "python" }, // CONFIRMED class-wide
            { _id: "asgn_sub", academicYear: "2025–26", student: "all", submissions: [{ studentUsername: "alice_bca" }] } // CONFLICTING admission in submission
          ]
        })
      },
      timetables: { find: () => ({ lean: async () => [] }) },
      notes: { find: () => ({ lean: async () => [] }) },
      notices: { find: () => ({ lean: async () => [] }) },
      syllabi: { find: () => ({ lean: async () => [] }) }
    };

    const audit = await runDryRunAudit({ models: schemaMockModels });
    assert.strictEqual(audit.writesPerformed, 0);

    const queueById = new Map(audit.reviewQueue.map(q => [q.documentId, q]));
    assert.strictEqual(queueById.get("att_u")?.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.strictEqual(queueById.get("att_ghost")?.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(queueById.get("mk_contra")?.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.strictEqual(queueById.get("mk_missing_stu")?.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(queueById.get("asgn_stu")?.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.strictEqual(queueById.get("asgn_sub")?.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.ok(!queueById.has("att_map"), "Verified multi-student class session must be CONFIRMED");
    assert.ok(!queueById.has("mk_ok"), "Case-insensitive Mark student lookup must be CONFIRMED");
    assert.ok(!queueById.has("asgn_all"), "Class-wide assignment ('student: all') must be CONFIRMED");
  });

  // Test 17: WP-A Conflicting student identifiers & duplicate student account collisions
  runTest("17. Conflicting identifiers on record or duplicate student accounts classify as CONFLICTING", () => {
    const idx = buildStudentLookupIndex([
      { username: "alice_1", usernameLower: "alice_1", role: "student", admissionYear: "2025–26" },
      { username: "DupUser", usernameLower: "dupuser", role: "student", admissionYear: "2025–26" },
      { username: "dupuser", usernameLower: "dupuser", role: "student", admissionYear: "2026–27" }
    ]);

    const fieldMismatchRes = resolveRecordStudentIdentity("assignments", {
      _id: "asgn_conflict_fields",
      academicYear: "2026–27",
      student: "alice_1",
      studentUsername: "bob_2"
    }, idx);
    assert.strictEqual(fieldMismatchRes.status, "CONFLICTING");

    const classifiedMismatch = classifyRecord("assignments", {
      _id: "asgn_conflict_fields",
      academicYear: "2026–27",
      student: "alice_1",
      studentUsername: "bob_2"
    }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(classifiedMismatch.state, CLASSIFICATION_STATES.CONFLICTING);

    const classifiedDup = classifyRecord("marks", {
      _id: "mk_dup_user",
      academicYear: "2026–27",
      studentUsername: "dupuser"
    }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(classifiedDup.state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 18: WP-B Human approval validation, wildcard rejection, and stale-record rejection
  await runAsyncTest("18. Human approval validation rejects wildcards, missing metadata, duplicates, and stale records", async () => {
    const liveRecords = {
      doc_ready: { _id: "doc_ready", academicYear: null, updatedAt: "2026-10-01T10:00:00.000Z" },
      doc_stale: { _id: "doc_stale", academicYear: "2025–26", updatedAt: "2026-10-02T10:00:00.000Z" }
    };
    const models = { attendance: { findById: async (id) => liveRecords[id] || null } };

    const wildcardRes = await validateHumanApprovals([{
      collection: "attendance",
      documentId: "*",
      field: "academicYear",
      originalValue: null,
      proposedValue: "2026–27",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    }], { models });
    assert.strictEqual(wildcardRes.valid, false);

    const staleRes = await validateHumanApprovals([{
      collection: "attendance",
      documentId: "doc_stale",
      field: "academicYear",
      originalValue: null,
      proposedValue: "2026–27",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    }], { models });
    assert.strictEqual(staleRes.valid, false);
    assert.ok(staleRes.errors.some(e => e.includes("STALE_RECORD")));

    const validRes = await validateHumanApprovals([{
      collection: "attendance",
      documentId: "doc_ready",
      field: "academicYear",
      originalValue: null,
      proposedValue: "2026–27",
      expectedUpdatedAt: "2026-10-01T10:00:00.000Z",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    }], { models });
    assert.strictEqual(validRes.valid, true);
    assert.strictEqual(validRes.approvedItems.length, 1);
  });

  // Test 19: WP-B & WP-C Controlled execution plan, unique/duplicate migrationId, and live stub disabled check
  await runAsyncTest("19. Controlled execution plan enforces unique/duplicate IDs, disabled live executor, and manifest honesty", async () => {
    const id1 = generateMigrationId();
    const id2 = generateMigrationId();
    assert.notStrictEqual(id1, id2, "Migration IDs must be unique");

    let liveDisabledErr = false;
    try {
      await runMigration({ liveExecuteAuthorized: true, adminUser: "admin_integ", dryRun: false });
    } catch (err) {
      liveDisabledErr = err.message.includes("MIGRATION_LIVE_EXECUTOR_DISABLED");
    }
    assert.strictEqual(liveDisabledErr, true, "Authorization flags alone must NOT perform historical writes");

    const liveRecords = { doc_plan: { _id: "doc_plan", academicYear: null } };
    const models = { attendance: { findById: async (id) => liveRecords[id] || null } };
    const approvals = [{
      collection: "attendance",
      documentId: "doc_plan",
      field: "academicYear",
      originalValue: null,
      proposedValue: "2026–27",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    }];

    const plan = await buildControlledExecutionPlan(approvals, { migrationId: id1, models, batchSize: 10 });
    assert.strictEqual(plan.liveExecutorEnabled, false);
    assert.strictEqual(plan.writesPerformed, 0);
    assert.strictEqual(plan.migrationId, id1);
    assert.strictEqual(plan.rollbackManifest.migrationId, id1);
    assert.strictEqual(plan.rollbackManifest.durablePersistence.persisted, false);
    assert.strictEqual(plan.rollbackManifest.items[0].originalValue, null);
    assert.strictEqual(plan.rollbackManifest.items[0].newValue, "2026–27");
    assert.strictEqual(plan.rollbackManifest.items[0].approvedBy, "admin_integ");

    let dupExecErr = false;
    try {
      await buildControlledExecutionPlan(approvals, {
        migrationId: id1,
        executedMigrationIds: new Set([id1]),
        models
      });
    } catch (err) {
      dupExecErr = err.message.includes("DUPLICATE_MIGRATION_EXECUTION");
    }
    assert.strictEqual(dupExecErr, true);
  });

  // Test 20: WP-C Rollback rejects foreign migration ID, duplicate rollback, and intervening/other-migration updates
  await runAsyncTest("20. Rollback enforces migrationId scope, duplicate rollback guard, and foreign-migration preservation", async () => {
    const manifest = generateRollbackManifest("MIG_TARGET_1", [
      { collection: "attendance", documentId: "doc_same", field: "academicYear", originalValue: null, newValue: "2026–27", approvedBy: "admin_integ", approvedAt: "2026-11-26T10:00:00.000Z" },
      { collection: "attendance", documentId: "doc_other_mig", field: "academicYear", originalValue: null, newValue: "2026–27", approvedBy: "admin_integ", approvedAt: "2026-11-26T10:00:00.000Z" }
    ]);

    const storage = {
      doc_same: { _id: "doc_same", academicYear: "2026–27", appliedMigrationId: "MIG_TARGET_1" },
      doc_other_mig: { _id: "doc_other_mig", academicYear: "2026–27", appliedMigrationId: "MIG_OTHER_2" }
    };
    const models = { attendance: { findById: async (id) => storage[id] || null } };

    let mismatchErr = false;
    try {
      await rollbackExecution(manifest, { targetMigrationId: "MIG_WRONG", dryRun: true, models });
    } catch (err) {
      mismatchErr = err.message.includes("MIGRATION_ID_MISMATCH");
    }
    assert.strictEqual(mismatchErr, true);

    let dupRbErr = false;
    try {
      await rollbackExecution(manifest, { completedRollbackIds: new Set(["MIG_TARGET_1"]), dryRun: true, models });
    } catch (err) {
      dupRbErr = err.message.includes("DUPLICATE_ROLLBACK");
    }
    assert.strictEqual(dupRbErr, true);

    const res = await rollbackExecution(manifest, { targetMigrationId: "MIG_TARGET_1", dryRun: true, models });
    assert.strictEqual(res.migrationId, "MIG_TARGET_1");
    assert.strictEqual(res.restoredCount, 1);
    assert.strictEqual(res.preservedCount, 1);
    assert.strictEqual(res.durableReportPersisted, false);
    assert.strictEqual(res.details.find(d => d.documentId === "doc_other_mig").status, "PRESERVED_OTHER_MIGRATION");
  });

  // Test 21: Round 3.11 WP-A (F-ID-02) Same student identified by username and ID resolves cleanly
  runTest("21. Same student identified by studentUsername and studentId resolves cleanly without false CONFLICTING", () => {
    const idx = buildStudentLookupIndex([
      { _id: "507f1f77bcf86cd799439011", id: "stu-01", username: "Alice_Bca", usernameLower: "alice_bca", role: "student", admissionYear: "2025–26" }
    ]);
    const rec = { _id: "mk_same_1", academicYear: "2026–27", studentUsername: "alice_bca", studentId: "stu-01" };
    const idRes = resolveRecordStudentIdentity("marks", rec, idx);
    assert.strictEqual(idRes.status, "RESOLVED");
    assert.strictEqual(idRes.matchedStudents.length, 1);

    const clsRes = classifyRecord("marks", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.CONFIRMED);
  });

  // Test 22: Round 3.11 WP-A (F-ID-02) Username and ID resolving to different students is CONFLICTING
  runTest("22. studentUsername and studentId resolving to different students classify as CONFLICTING", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", id: "stu-01", username: "alice_bca", usernameLower: "alice_bca", role: "student", admissionYear: "2025–26" },
      { _id: "u2", id: "stu-02", username: "bob_bca", usernameLower: "bob_bca", role: "student", admissionYear: "2025–26" }
    ]);
    const rec = { _id: "mk_diff_1", academicYear: "2026–27", studentUsername: "alice_bca", studentId: "stu-02" };
    const clsRes = classifyRecord("marks", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 23: Round 3.11 WP-A (F-ID-03) Duplicate student IDs collide cleanly as CONFLICTING
  runTest("23. Duplicate student IDs reject resolution and classify as CONFLICTING", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", id: "stu-dup", username: "alice_1", usernameLower: "alice_1", role: "student" },
      { _id: "u2", id: "stu-dup", username: "bob_2", usernameLower: "bob_2", role: "student" }
    ]);
    const clsRes = classifyRecord("attendance", { _id: "att_dup_id", academicYear: "2026–27", studentId: "stu-dup" }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 24: Round 3.11 WP-A (F-ID-03) Duplicate _id or inconsistent user identity metadata
  runTest("24. Duplicate _id and inconsistent username/usernameLower metadata classify as CONFLICTING", () => {
    const idx = buildStudentLookupIndex([
      { _id: "same_oid", id: "s1", username: "user_one", usernameLower: "user_one", role: "student" },
      { _id: "same_oid", id: "s2", username: "user_two", usernameLower: "user_two", role: "student" },
      { _id: "u_bad", id: "s3", username: "Charlie", usernameLower: "other_lower", role: "student" }
    ]);
    const dupOidRes = classifyRecord("marks", { _id: "mk_oid", academicYear: "2026–27", studentId: "same_oid" }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(dupOidRes.state, CLASSIFICATION_STATES.CONFLICTING);

    const mismatchUserRes = classifyRecord("marks", { _id: "mk_incons", academicYear: "2026–27", studentUsername: "charlie" }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(mismatchUserRes.state, CLASSIFICATION_STATES.CONFLICTING);

    const userDocRes = classifyRecord("users", { _id: "u_bad", role: "student", username: "Charlie", usernameLower: "other_lower", academicYear: "2026–27" }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(userDocRes.state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 25: Round 3.11 WP-A (F-ID-03) Student account with missing role is rejected
  runTest("25. User record with missing role is rejected from student lookup index and flagged", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u_no_role", id: "stu-norole", username: "norole_stu", usernameLower: "norole_stu" }
    ]);
    assert.strictEqual(idx.byUsername.has("norole_stu"), false);
    const idRes = resolveRecordStudentIdentity("marks", { _id: "mk_nr", academicYear: "2026–27", studentUsername: "norole_stu" }, idx);
    assert.strictEqual(idRes.status, "CONFLICTING");
    assert.strictEqual(idRes.primaryStudent, null);
  });

  // Test 26: Round 3.11 WP-A (F-ID-03) Faculty and administrator accounts are never matched as students
  runTest("26. Faculty and administrator identities are rejected as student owners", () => {
    const idx = buildStudentLookupIndex([
      { _id: "f1", id: "fac-01", username: "prof_sharma", usernameLower: "prof_sharma", role: "faculty" },
      { _id: "a1", id: "adm-01", username: "admin_sys", usernameLower: "admin_sys", role: "admin" }
    ]);
    assert.strictEqual(idx.byUsername.size, 0);
    const facCls = classifyRecord("marks", { _id: "mk_fac", academicYear: "2026–27", studentUsername: "prof_sharma" }, { knownYears: mockKnownYears, studentIndex: idx });
    const admCls = classifyRecord("attendance", { _id: "att_adm", academicYear: "2026–27", studentUsername: "admin_sys" }, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(facCls.state, CLASSIFICATION_STATES.CONFLICTING);
    assert.strictEqual(admCls.state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 27: Round 3.11 WP-A (F-ID-03) Non-string malformed identity values do not coerce via String(value)
  runTest("27. Non-string malformed identity values never coerce to '[object Object]' and require evidence", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", username: "[object Object]", usernameLower: "[object object]", role: "student" }
    ]);
    const rec = { _id: "mk_obj", academicYear: "2026–27", studentUsername: { $ne: null } };
    const idRes = resolveRecordStudentIdentity("marks", rec, idx);
    assert.strictEqual(idRes.matchedStudents.length, 0);
    assert.ok(idRes.malformedIdentifiers && idRes.malformedIdentifiers.length > 0);
    const clsRes = classifyRecord("marks", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
  });

  // Test 28: Round 3.11 WP-A Missing identity in Attendance triggers MISSING / EVIDENCE_REQUIRED
  runTest("28. Missing student identity in Attendance requires evidence", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", username: "alice_bca", usernameLower: "alice_bca", role: "student" }
    ]);
    const rec = { _id: "att_no_id", academicYear: "2026–27", subject: "cprog", records: {} };
    const clsRes = classifyRecord("attendance", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(clsRes.evidence.identityResolution.status, "MISSING");
  });

  // Test 29: Round 3.11 WP-A Missing identity in Assignment (non-class-wide) triggers MISSING / EVIDENCE_REQUIRED
  runTest("29. Missing student identity in Assignment requires evidence", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", username: "alice_bca", usernameLower: "alice_bca", role: "student" }
    ]);
    const rec = { _id: "asgn_no_id", academicYear: "2026–27", subject: "python" };
    const clsRes = classifyRecord("assignments", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(clsRes.evidence.identityResolution.status, "MISSING");
  });

  // Test 30: Round 3.11 WP-A Multiple assignment submissions with mixed identity completeness
  runTest("30. Assignment submissions with mixed valid and empty studentUsername do not silently pass as CONFIRMED", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", username: "alice_bca", usernameLower: "alice_bca", role: "student", admissionYear: "2025–26" }
    ]);
    const rec = {
      _id: "asgn_mixed_subs",
      academicYear: "2026–27",
      student: "all",
      submissions: [
        { studentUsername: "alice_bca", grade: "A" },
        { studentUsername: "", grade: "B" }
      ]
    };
    const clsRes = classifyRecord("assignments", rec, { knownYears: mockKnownYears, studentIndex: idx });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(clsRes.evidence.identityResolution.missingSubmissionCount, 1);
  });

  // Test 31: Round 3.11 WP-A/B Class-wide assignment remains distinguishable from student-specific assignment
  runTest("31. Class-wide assignment ('student: all') remains distinguishable from student-specific missing assignment", () => {
    const idx = buildStudentLookupIndex([
      { _id: "u1", username: "alice_bca", usernameLower: "alice_bca", role: "student", admissionYear: "2025–26" }
    ]);
    const classWide = { _id: "asgn_cw", academicYear: "2026–27", student: "all", submissions: [] };
    const missingStu = { _id: "asgn_ms", academicYear: "2026–27", student: "", submissions: [] };
    assert.strictEqual(classifyRecord("assignments", classWide, { knownYears: mockKnownYears, studentIndex: idx }).state, CLASSIFICATION_STATES.CONFIRMED);
    assert.strictEqual(classifyRecord("assignments", missingStu, { knownYears: mockKnownYears, studentIndex: idx }).state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
  });

  // Test 32: Round 3.11 WP-B (F-ID-04) requireIdentityVerification without studentIndex fails closed
  runTest("32. requireIdentityVerification without studentIndex returns EVIDENCE_REQUIRED instead of CONFIRMED", () => {
    const rec = { _id: "mk_noidx", academicYear: "2026–27", studentUsername: "alice_bca" };
    const clsRes = classifyRecord("marks", rec, { knownYears: mockKnownYears, requireIdentityVerification: true });
    assert.strictEqual(clsRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(clsRes.evidence.identityResolution.status, "UNVERIFIED_NO_INDEX");
  });

  // Test 33: Round 3.11 WP-C (F-CLS-02) Ambiguous non-ISO dates are never guessed and require evidence
  runTest("33. Ambiguous non-ISO numeric dates (DD-MM-YY vs MM-DD-YY) require evidence and never confirm", () => {
    const recNoYear = { _id: "att_amb_date", date: "05-06-26" };
    const res1 = classifyRecord("attendance", recNoYear, { knownYears: mockKnownYears });
    assert.strictEqual(res1.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(res1.resolvedYear, null);

    const recExplicitISO = { _id: "att_iso_date", isoDate: "2026-08-20" };
    const res2 = classifyRecord("attendance", recExplicitISO, { knownYears: mockKnownYears });
    assert.strictEqual(res2.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(res2.resolvedYear, "2026–27");

    // Explicit year with ambiguous non-ISO date must also require evidence rather than guessing
    const recYearPlusAmbDate = { _id: "att_yr_amb", academicYear: "2026–27", date: "12-08-26" };
    const res3 = classifyRecord("attendance", recYearPlusAmbDate, { knownYears: mockKnownYears });
    assert.strictEqual(res3.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
  });

  // Test 34: Round 3.11 WP-C (F-CLS-02) Invalid or chronologically impossible year ranges classify as INVALID
  runTest("34. Chronologically invalid or impossible academic-year ranges classify as INVALID", () => {
    for (const badYear of ["2026–25", "2025–25", "2025–29", "2025–2024", "0000–01"]) {
      const res = classifyRecord("marks", { _id: `bad_${badYear}`, academicYear: badYear }, { knownYears: mockKnownYears });
      assert.strictEqual(res.state, CLASSIFICATION_STATES.INVALID, `Expected INVALID for "${badYear}", got ${res.state}`);
    }
  });

  // Test 35: Round 3.11 WP-C (F-CLS-02) Equivalent hyphen and en-dash year separators reconcile cleanly
  runTest("35. Equivalent hyphen and en-dash academic-year codes do not cause false CONFLICTING mismatches", () => {
    const rec = {
      _id: "mk_dash",
      academicYear: "2026-27",
      markId: "2026–27_alice_python",
      isoDate: "2026-09-10"
    };
    const res = classifyRecord("marks", rec, { knownYears: mockKnownYears });
    assert.strictEqual(res.state, CLASSIFICATION_STATES.CONFIRMED);

    const realMismatch = {
      _id: "mk_mismatch",
      academicYear: "2025-26",
      markId: "2026–27_alice_python"
    };
    assert.strictEqual(classifyRecord("marks", realMismatch, { knownYears: mockKnownYears }).state, CLASSIFICATION_STATES.CONFLICTING);
  });

  // Test 36: Round 3.11 WP-D (F-CLS-03) Missing required model reported as audit failure
  await runAsyncTest("36. Missing required model in runDryRunAudit is reported as audit error and never treated as empty collection", async () => {
    const partialModels = {
      academicYears: { find: () => ({ sort: () => ({ lean: async () => mockKnownYears }) }) },
      users: { find: () => ({ lean: async () => [] }) },
      attendance: { find: () => ({ lean: async () => [] }) },
      marks: { find: () => ({ lean: async () => [] }) },
      // timetables omitted intentionally
      assignments: { find: () => ({ lean: async () => [] }) },
      notes: { find: () => ({ lean: async () => [] }) },
      notices: { find: () => ({ lean: async () => [] }) },
      syllabi: { find: () => ({ lean: async () => [] }) }
    };
    const audit = await runDryRunAudit({ models: partialModels });
    assert.strictEqual(audit.success, false);
    assert.strictEqual(audit.auditCompletedCompletely, false);
    assert.strictEqual(audit.summary.byCollection.timetables.auditStatus, "FAILED_MISSING_MODEL");
    assert.strictEqual(audit.summary.byCollection.timetables.succeeded, false);
    assert.ok(audit.failedCollections.includes("timetables"));
    assert.ok(audit.skippedCollections.some(s => s.collection === "timetables"));
  });

  // Test 37: Round 3.11 WP-D (F-CLS-03) Failed/null query handling and single sort invocation
  await runAsyncTest("37. Null query results and throwing queries are reported cleanly and sort() runs only once", async () => {
    let sortCount = 0;
    const errorModels = {
      academicYears: {
        find: () => ({
          sort: () => {
            sortCount++;
            return Promise.resolve(mockKnownYears);
          }
        })
      },
      users: { find: () => ({ lean: async () => [] }) },
      attendance: { find: () => ({ lean: async () => null }) }, // invalid null result
      marks: { find: () => { throw new Error("Simulated connection timeout"); } },
      timetables: { find: () => ({ lean: async () => [] }) },
      assignments: { find: () => ({ lean: async () => [] }) },
      notes: { find: () => ({ lean: async () => [] }) },
      notices: { find: () => ({ lean: async () => [] }) },
      syllabi: { find: () => ({ lean: async () => [] }) }
    };
    const audit = await runDryRunAudit({ models: errorModels });
    assert.strictEqual(sortCount, 1, "sort() must execute only once");
    assert.strictEqual(audit.success, false);
    assert.strictEqual(audit.auditCompletedCompletely, false);
    assert.strictEqual(audit.summary.byCollection.attendance.auditStatus, "FAILED_INVALID_RESULT");
    assert.strictEqual(audit.summary.byCollection.marks.auditStatus, "FAILED_QUERY_ERROR");
    assert.strictEqual(audit.summary.byCollection.timetables.auditStatus, "AUDITED");
  });

  // Test 38: Round 3.11 WP-D (F-CLS-03) Identity failure counts broken down separately in audit summary
  await runAsyncTest("38. Audit summary reports separate MISSING, UNRESOLVABLE, and CONFLICTING identity failure counts", async () => {
    const models = {
      academicYears: { find: () => ({ sort: () => ({ lean: async () => mockKnownYears }) }) },
      users: {
        find: () => ({
          lean: async () => [
            { _id: "u1", id: "stu-1", username: "alice_bca", usernameLower: "alice_bca", role: "student", admissionYear: "2025–26" },
            { _id: "u2", id: "stu-2", username: "dup_u", usernameLower: "dup_u", role: "student" },
            { _id: "u3", id: "stu-3", username: "dup_u", usernameLower: "dup_u", role: "student" }
          ]
        })
      },
      attendance: {
        find: () => ({
          lean: async () => [
            { _id: "a_miss", academicYear: "2026–27" },
            { _id: "a_unres", academicYear: "2026–27", studentUsername: "ghost_1" }
          ]
        })
      },
      marks: {
        find: () => ({
          lean: async () => [
            { _id: "m_conf", academicYear: "2026–27", studentUsername: "dup_u" },
            { _id: "m_ok", academicYear: "2026–27", studentUsername: "alice_bca" }
          ]
        })
      },
      timetables: { find: () => ({ lean: async () => [] }) },
      assignments: { find: () => ({ lean: async () => [] }) },
      notes: { find: () => ({ lean: async () => [] }) },
      notices: { find: () => ({ lean: async () => [] }) },
      syllabi: { find: () => ({ lean: async () => [] }) }
    };
    const audit = await runDryRunAudit({ models });
    assert.strictEqual(audit.success, true);
    assert.strictEqual(audit.summary.identityFailureCounts.MISSING, 1);
    assert.strictEqual(audit.summary.identityFailureCounts.UNRESOLVABLE, 1);
    // 1 in marks (m_conf) + 2 duplicate-username student records in users (u2, u3)
    assert.strictEqual(audit.summary.identityFailureCounts.CONFLICTING, 3);
    assert.strictEqual(audit.summary.byCollection.attendance.identityFailures.MISSING, 1);
    assert.strictEqual(audit.summary.byCollection.attendance.identityFailures.UNRESOLVABLE, 1);
    assert.strictEqual(audit.summary.byCollection.marks.identityFailures.CONFLICTING, 1);
    assert.strictEqual(audit.summary.byCollection.users.identityFailures.CONFLICTING, 2);
  });

  // Test 39: Round 3.12 F-APP-01 Empty-string, null, absent, asymmetric mismatch, and missing metadata
  await runAsyncTest("39. Approval validation distinguishes absent vs null vs empty string symmetrically", async () => {
    const storage = {
      doc_empty: { _id: "doc_empty", academicYear: "", updatedAt: "2026-10-01T10:00:00.000Z" },
      doc_null: { _id: "doc_null", academicYear: null, updatedAt: "2026-10-01T10:00:00.000Z" },
      doc_absent: { _id: "doc_absent", updatedAt: "2026-10-01T10:00:00.000Z" },
      doc_changed: { _id: "doc_changed", academicYear: "2025–26", updatedAt: "2026-10-01T10:00:00.000Z" }
    };
    const models = { attendance: { findById: async (id) => storage[id] || null } };
    const base = {
      collection: "attendance",
      field: "academicYear",
      proposedValue: "2026–27",
      expectedUpdatedAt: "2026-10-01T10:00:00.000Z",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    };

    const resEmpty = await validateHumanApprovals([{ ...base, documentId: "doc_empty", originalValue: "" }], { models });
    assert.strictEqual(resEmpty.valid, true, '"" matching "" must succeed');
    assert.strictEqual(resEmpty.approvedItems[0].originalValue, "");

    const resNull = await validateHumanApprovals([{ ...base, documentId: "doc_null", originalValue: null }], { models });
    assert.strictEqual(resNull.valid, true, "null matching null must succeed");
    assert.strictEqual(resNull.approvedItems[0].originalValue, null);

    const resAbsent = await validateHumanApprovals([{ ...base, documentId: "doc_absent", originalAbsent: true }], { models });
    assert.strictEqual(resAbsent.valid, true, "absent matching absent must succeed");
    assert.strictEqual(resAbsent.approvedItems[0].originalFieldMissing, true);

    const resEmptyVsNull = await validateHumanApprovals([{ ...base, documentId: "doc_null", originalValue: "" }], { models });
    assert.strictEqual(resEmptyVsNull.valid, false, 'original "" vs current null must fail');

    const resNullVsEmpty = await validateHumanApprovals([{ ...base, documentId: "doc_empty", originalValue: null }], { models });
    assert.strictEqual(resNullVsEmpty.valid, false, 'original null vs current "" must fail');

    const resChanged = await validateHumanApprovals([{ ...base, documentId: "doc_changed", originalValue: "" }], { models });
    assert.strictEqual(resChanged.valid, false, "genuinely changed value must fail");

    const resMissingMeta = await validateHumanApprovals([{
      collection: "attendance",
      documentId: "doc_empty",
      field: "academicYear",
      proposedValue: "2026–27"
    }], { models });
    assert.strictEqual(resMissingMeta.valid, false, "missing approvedBy/approvedAt/originalValue must fail");
  });

  // Test 40: Round 3.12 F-APP-02 Explicit field, own-property allowlist, timestamp checks, and model requirement
  await runAsyncTest("40. Approval enforces explicit field, own-property allowlist, timestamp checks, and model access", async () => {
    const storage = {
      doc_ts: { _id: "doc_ts", academicYear: "", updatedAt: "2026-10-01T10:00:00.000Z" }
    };
    const models = { attendance: { findById: async (id) => storage[id] || null } };
    const validBase = {
      collection: "attendance",
      documentId: "doc_ts",
      field: "academicYear",
      originalValue: "",
      proposedValue: "2026–27",
      expectedUpdatedAt: "2026-10-01T10:00:00.000Z",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    };

    // Missing item.field must NOT default to academicYear
    const missingField = { ...validBase };
    delete missingField.field;
    assert.strictEqual((await validateHumanApprovals([missingField], { models })).valid, false);

    // Unknown field
    assert.strictEqual((await validateHumanApprovals([{ ...validBase, field: "semester" }], { models })).valid, false);

    // Unknown collection
    assert.strictEqual((await validateHumanApprovals([{ ...validBase, collection: "evilCollection" }], { models })).valid, false);

    // Prototype / inherited model property
    assert.strictEqual((await validateHumanApprovals([{ ...validBase, collection: "toString" }], { models })).valid, false);

    // Missing expectedUpdatedAt when doc supports updatedAt
    const noTs = { ...validBase };
    delete noTs.expectedUpdatedAt;
    const noTsRes = await validateHumanApprovals([noTs], { models });
    assert.strictEqual(noTsRes.valid, false);
    assert.ok(noTsRes.errors.some(e => e.includes("STALE_CHECK_FAILED")));

    // Stale expectedUpdatedAt
    const staleTsRes = await validateHumanApprovals([{ ...validBase, expectedUpdatedAt: "2026-09-01T00:00:00.000Z" }], { models });
    assert.strictEqual(staleTsRes.valid, false);
    assert.ok(staleTsRes.errors.some(e => e.includes("STALE_RECORD")));

    // Missing model access must NOT skip verification
    const noModelRes = await validateHumanApprovals([validBase], {});
    assert.strictEqual(noModelRes.valid, false);
    assert.ok(noModelRes.errors.some(e => e.includes("MODEL_ACCESS_UNAVAILABLE")));
  });

  // Test 41: Round 3.12 F-APP-02 Deep-frozen execution plans keep shared source objects unfrozen
  await runAsyncTest("41. Controlled execution plan deep-freezes batch items/manifests without freezing caller sources", async () => {
    const storage = { doc_f: { _id: "doc_f", academicYear: "", updatedAt: "2026-10-01T10:00:00.000Z" } };
    const models = { attendance: { findById: async (id) => storage[id] || null } };
    const sourceApproval = {
      collection: "attendance",
      documentId: "doc_f",
      field: "academicYear",
      originalValue: "",
      proposedValue: "2026–27",
      expectedUpdatedAt: "2026-10-01T10:00:00.000Z",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    };
    const plan = await buildControlledExecutionPlan([sourceApproval], { models, batchSize: 10 });

    assert.strictEqual(plan.verification.verifiedAgainstDatabase, false);
    assert.strictEqual(plan.verification.mode, "SYNTHETIC_FIXTURE_VERIFIED");
    assert.strictEqual(Object.isFrozen(sourceApproval), false, "Caller source object must remain unfrozen");
    assert.strictEqual(Object.isFrozen(plan), true);
    assert.strictEqual(Object.isFrozen(plan.batches), true);
    assert.strictEqual(Object.isFrozen(plan.batches[0]), true);
    assert.strictEqual(Object.isFrozen(plan.batches[0][0]), true);
    assert.strictEqual(Object.isFrozen(plan.rollbackManifest), true);
    assert.strictEqual(Object.isFrozen(plan.rollbackManifest.items[0]), true);

    // Verify nested manifest object + nested array inside manifest cloning/freezing
    const nestedManifest = generateRollbackManifest("MIG_NEST_1", [
      {
        collection: "attendance",
        documentId: "doc_n",
        field: "records",
        originalValue: { stu1: "P", nested: { tags: ["a", "b"] } },
        newValue: { stu1: "A", nested: { tags: ["a", "b"] } }
      }
    ]);
    assert.strictEqual(Object.isFrozen(nestedManifest.items[0].originalValue), true);
    assert.strictEqual(Object.isFrozen(nestedManifest.items[0].originalValue.nested), true);
    assert.strictEqual(Object.isFrozen(nestedManifest.items[0].originalValue.nested.tags), true);
  });

  // Test 42: Round 3.12 F-RBK-01 Rollback internal authorization gate & default dry-run
  await runAsyncTest("42. Rollback defaults to dry-run and fails closed without authorization or execution intent", async () => {
    const manifest = generateRollbackManifest("MIG_GATE_1", [
      { collection: "attendance", documentId: "doc_g", field: "academicYear", originalValue: "", newValue: "2026–27" }
    ]);
    const storage = { doc_g: { _id: "doc_g", academicYear: "2026–27" } };
    const models = { attendance: { findById: async (id) => storage[id] || null } };

    // Default (omitted dryRun) -> safe dry-run simulation
    const defRes = await rollbackExecution(manifest, { models });
    assert.strictEqual(defRes.isDryRun, true);
    assert.strictEqual(defRes.writesPerformed, 0);
    assert.strictEqual(defRes.liveExecutorEnabled, false);

    // Authorized dry-run
    const authDryRes = await rollbackExecution(manifest, { dryRun: true, adminUser: "admin_integ", models });
    assert.strictEqual(authDryRes.isDryRun, true);

    // dryRun: false without authorization -> ROLLBACK_BLOCKED
    let unauthErr = "";
    try {
      await rollbackExecution(manifest, { dryRun: false, models });
    } catch (err) {
      unauthErr = err.message;
    }
    assert.ok(unauthErr.includes("ROLLBACK_BLOCKED"));

    // Live authorization flags without explicit dryRun execution intent -> ROLLBACK_BLOCKED
    let noIntentErr = "";
    try {
      await rollbackExecution(manifest, { liveExecuteAuthorized: true, adminUser: "admin_integ", models });
    } catch (err) {
      noIntentErr = err.message;
    }
    assert.ok(noIntentErr.includes("ROLLBACK_BLOCKED"));

    // Even with dryRun: false + valid admin auth -> live rollback remains disabled
    let liveDisabledErr = "";
    try {
      await rollbackExecution(manifest, { dryRun: false, liveExecuteAuthorized: true, adminUser: "admin_integ", models });
    } catch (err) {
      liveDisabledErr = err.message;
    }
    assert.ok(liveDisabledErr.includes("ROLLBACK_LIVE_EXECUTOR_DISABLED"));
  });

  // Test 43: Round 3.12 F-RBK-01 Absent vs null restoration, nested/date comparison, and partial failures
  await runAsyncTest("43. Rollback handles absent vs null, nested/Date structural equality, and partial item failures", async () => {
    const dt1 = new Date("2026-08-01T10:00:00.000Z");
    const dt2 = new Date("2026-08-01T10:00:00.000Z");

    const manifest = generateRollbackManifest("MIG_RBK_ADV_1", [
      { collection: "attendance", documentId: "doc_abs", field: "academicYear", originalFieldMissing: true, newValue: "2026–27" },
      { collection: "attendance", documentId: "doc_null", field: "academicYear", originalValue: null, newValue: "2026–27" },
      { collection: "attendance", documentId: "doc_obj", field: "meta", originalValue: { tags: ["x"] }, newValue: { b: 2, a: [1, 2] } },
      { collection: "attendance", documentId: "doc_date", field: "sessionDt", originalValue: null, newValue: dt1 },
      { collection: "attendance", documentId: "doc_err", field: "academicYear", originalValue: null, newValue: "2026–27" },
      { collection: "attendance", documentId: "doc_unsup", field: "badField", originalValue: null, newValue: "2026–27" }
    ]);

    const storage = {
      doc_abs: { _id: "doc_abs", academicYear: "2026–27" },
      doc_null: { _id: "doc_null", academicYear: "2026–27" },
      doc_obj: { _id: "doc_obj", meta: { a: [1, 2], b: 2 } },
      doc_date: { _id: "doc_date", sessionDt: dt2 },
      doc_unsup: { _id: "doc_unsup", badField: new RegExp("unsupported") }
    };
    const models = {
      attendance: {
        findById: async (id) => {
          if (id === "doc_err") throw new Error("Simulated lookup read failure");
          return storage[id] || null;
        }
      }
    };

    const res = await rollbackExecution(manifest, { dryRun: true, models });
    assert.strictEqual(res.totalItems, 6);
    assert.strictEqual(res.restoredCount, 4);
    assert.strictEqual(res.succeededCount, 4);
    assert.strictEqual(res.failedCount, 2);
    assert.strictEqual(res.rollbackComplete, false);
    assert.strictEqual(res.appliedMigrationIdSchemaSupported, false);

    const absDetail = res.details.find(d => d.documentId === "doc_abs");
    assert.strictEqual(absDetail.restorationAction, "UNSET_ABSENT_FIELD");
    assert.strictEqual(absDetail.originalFieldMissing, true);
    assert.strictEqual(absDetail.restoredHasField, false);

    const nullDetail = res.details.find(d => d.documentId === "doc_null");
    assert.strictEqual(nullDetail.restorationAction, "RESTORE_EXPLICIT_NULL");
    assert.strictEqual(nullDetail.originalFieldMissing, false);
    assert.strictEqual(nullDetail.originalValue, null);

    assert.strictEqual(res.details.find(d => d.documentId === "doc_obj").status, "RESTORED");
    assert.strictEqual(res.details.find(d => d.documentId === "doc_date").status, "RESTORED");
    assert.strictEqual(res.details.find(d => d.documentId === "doc_err").status, "FAILED");
    assert.strictEqual(res.details.find(d => d.documentId === "doc_unsup").status, "FAILED");
  });

  // Helper: create a mock Mongoose-style queryable collection supporting filter, select, sort, limit, lean
  function createBoundedMockCollection(initialDocs, hooks = {}) {
    return {
      syncIndexes: () => { throw new Error("FORBIDDEN_INDEX_OP: syncIndexes called"); },
      createIndexes: () => { throw new Error("FORBIDDEN_INDEX_OP: createIndexes called"); },
      createIndex: () => { throw new Error("FORBIDDEN_INDEX_OP: createIndex called"); },
      dropIndex: () => { throw new Error("FORBIDDEN_INDEX_OP: dropIndex called"); },
      diffIndexes: () => { throw new Error("FORBIDDEN_INDEX_OP: diffIndexes called"); },
      createCollection: () => { throw new Error("FORBIDDEN_COLLECTION_OP: createCollection called"); },
      find: (filter = {}) => {
        let projection = null;
        let sortSpec = null;
        let limitCount = null;
        let batchCallIndex = ++(hooks.findCountRef ? hooks.findCountRef.count : { count: 0 }).count;
        const api = {
          select: (proj) => { projection = proj; if (hooks.onSelect) hooks.onSelect(proj); return api; },
          sort: (s) => { sortSpec = s; if (hooks.onSort) hooks.onSort(s); return api; },
          limit: (n) => { limitCount = n; if (hooks.onLimit) hooks.onLimit(n); return api; },
          lean: async () => {
            if (hooks.onBeforeExecute) hooks.onBeforeExecute({ batchCallIndex, filter, projection, sortSpec, limitCount });
            let list = initialDocs.slice();
            if (filter && filter.role) {
              list = list.filter(d => d.role === filter.role);
            }
            if (filter && filter._id && filter._id.$gt !== undefined) {
              const gtVal = String(filter._id.$gt);
              list = list.filter(d => String(d._id) > gtVal);
            }
            if (sortSpec && sortSpec._id === 1) {
              list.sort((a, b) => (String(a._id) < String(b._id) ? -1 : (String(a._id) > String(b._id) ? 1 : 0)));
            } else if (sortSpec && sortSpec.startDate === 1) {
              list.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
            }
            if (typeof limitCount === "number") {
              list = list.slice(0, limitCount);
            }
            if (projection && typeof projection === "object") {
              list = list.map(doc => {
                const out = {};
                for (const key of Object.keys(projection)) {
                  if (key === "submissions.studentUsername" && Array.isArray(doc.submissions)) {
                    out.submissions = doc.submissions.map(s => (s && typeof s === "object" ? { studentUsername: s.studentUsername } : s));
                  } else if (Object.prototype.hasOwnProperty.call(doc, key)) {
                    out[key] = doc[key];
                  }
                }
                return out;
              });
            }
            return list;
          }
        };
        return api;
      }
    };
  }

  // Test 44: Round 3.13 F-DRY-01 Connection lifecycle disables autoIndex/autoCreate and preserves shared connections
  await runAsyncTest("44. Dry-run audit enforces autoIndex:false, autoCreate:false, cleanup on success/failure, and never closes shared connection", async () => {
    const cleanModels = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([{ _id: "u_1", id: "s1", username: "stu1", usernameLower: "stu1", role: "student" }]),
      attendance: createBoundedMockCollection([{ _id: "a_1", academicYear: "2026–27", studentUsername: "stu1" }]),
      marks: createBoundedMockCollection([]),
      timetables: createBoundedMockCollection([]),
      assignments: createBoundedMockCollection([]),
      notes: createBoundedMockCollection([]),
      notices: createBoundedMockCollection([]),
      syllabi: createBoundedMockCollection([])
    };

    // Case 1: Audit owns connection -> connect receives autoIndex: false, autoCreate: false, and disconnects cleanly
    let capturedConnOpts = null;
    let disconnectCount = 0;
    const ownedClient = {
      connection: { readyState: 0 },
      connect: async (uri, opts) => { capturedConnOpts = opts; ownedClient.connection.readyState = 1; },
      disconnect: async () => { disconnectCount++; ownedClient.connection.readyState = 0; }
    };
    const resOwned = await runDryRunAudit({ models: cleanModels, mongooseClient: ownedClient, mongoUri: "mongodb://test_user:test_pass@localhost:27017/db" });
    assert.strictEqual(resOwned.success, true);
    assert.strictEqual(capturedConnOpts.autoIndex, false);
    assert.strictEqual(capturedConnOpts.autoCreate, false);
    assert.strictEqual(disconnectCount, 1);
    assert.strictEqual(resOwned.connectionLifecycle.disconnectedByAudit, true);

    // Case 2: Audit cleanup still occurs on collection query failure
    let failDisconnects = 0;
    const ownedClient2 = {
      connection: { readyState: 0 },
      connect: async () => { ownedClient2.connection.readyState = 1; },
      disconnect: async () => { failDisconnects++; ownedClient2.connection.readyState = 0; }
    };
    const failingModels = { ...cleanModels, marks: { find: () => { throw new Error("Simulated query crash"); } } };
    const resFail = await runDryRunAudit({ models: failingModels, mongooseClient: ownedClient2 });
    assert.strictEqual(resFail.success, false);
    assert.strictEqual(failDisconnects, 1, "Must disconnect owned connection even when audit fails");

    // Case 3: Pre-existing shared connection must NOT be closed
    let sharedClosed = false;
    const sharedClient = {
      connection: { readyState: 1 },
      connect: async () => { throw new Error("Should not reconnect"); },
      disconnect: async () => { sharedClosed = true; }
    };
    const resShared = await runDryRunAudit({ models: cleanModels, mongooseClient: sharedClient });
    assert.strictEqual(resShared.success, true);
    assert.strictEqual(sharedClosed, false);
    assert.strictEqual(resShared.connectionLifecycle.reusedExistingConnection, true);

    // Case 4: Connection failure reported accurately with sanitized credentials
    const brokenClient = {
      connection: { readyState: 0 },
      connect: async () => { throw new Error("connect failed for mongodb+srv://test_admin:topSecret99@cluster.example/db"); },
      disconnect: async () => {}
    };
    const resConnFail = await runDryRunAudit({ models: cleanModels, mongooseClient: brokenClient });
    assert.strictEqual(resConnFail.success, false);
    assert.strictEqual(resConnFail.auditCompletedCompletely, false);
    assert.ok(!JSON.stringify(resConnFail).includes("topSecret99"), "Connection error must redact URI credentials");
  });

  // Test 45: Round 3.13 F-DRY-02 Explicit allowlists & strict sensitive field exclusion in audit outputs
  await runAsyncTest("45. Audit uses explicit field allowlists and excludes sensitive fields from all outputs and reviewQueue", async () => {
    const selectedByCol = {};
    const sensitiveUser = {
      _id: "u_priv_1",
      id: "stu-priv-1",
      role: "student",
      username: "priv_stu",
      usernameLower: "priv_stu",
      admissionYear: "2026–27",
      academicYear: "2025–26", // triggers CONFLICTING admission in reviewQueue
      password: "PlaintextPassword!1",
      passwordHash: "$2b$10$SuperSecretHashValue",
      email: "private.student@example.edu",
      authToken: "jwt_secret_token_xyz",
      resetToken: "reset_abc_123",
      sessionId: "sess_999",
      profilePic: "data:image/png;base64,SENSITIVE_IMAGE"
    };
    const sensitiveAssignment = {
      _id: "asgn_priv_1",
      academicYear: "",
      dueDate: new Date("2026-09-15T00:00:00.000Z"),
      student: "priv_stu",
      fileData: "JVBERi0xLjQK_SENSITIVE_BASE64_PDF",
      privateContent: "SECRET_EXAM_TEXT",
      submissions: [
        {
          studentUsername: "priv_stu",
          studentName: "Secret Full Name",
          notes: "PRIVATE_SUBMISSION_NOTE",
          fileUrl: "https://private.bucket/sub.pdf",
          grade: "A+"
        }
      ]
    };

    const models = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([sensitiveUser], { onSelect: (p) => { selectedByCol.users = Object.keys(p); } }),
      attendance: createBoundedMockCollection([{
        _id: "att_priv_1",
        isoDate: "2026-08-15",
        studentUsername: "unknown_priv_ghost",
        studentName: "Hidden Student Name",
        facultyUsername: "hidden_faculty_ref",
        passwordHash: "leak_test_hash"
      }], { onSelect: (p) => { selectedByCol.attendance = Object.keys(p); } }),
      marks: createBoundedMockCollection([], { onSelect: (p) => { selectedByCol.marks = Object.keys(p); } }),
      timetables: createBoundedMockCollection([], { onSelect: (p) => { selectedByCol.timetables = Object.keys(p); } }),
      assignments: createBoundedMockCollection([sensitiveAssignment], { onSelect: (p) => { selectedByCol.assignments = Object.keys(p); } }),
      notes: createBoundedMockCollection([{
        _id: "note_priv_1",
        date: "2026-09-01",
        fileData: "SECRET_NOTE_BASE64",
        uploadedByName: "Dr Confidential"
      }], { onSelect: (p) => { selectedByCol.notes = Object.keys(p); } }),
      notices: createBoundedMockCollection([], { onSelect: (p) => { selectedByCol.notices = Object.keys(p); } }),
      syllabi: createBoundedMockCollection([], { onSelect: (p) => { selectedByCol.syllabi = Object.keys(p); } })
    };

    const audit = await runDryRunAudit({ models, batchSize: 10 });
    assert.strictEqual(audit.success, true);

    // .select() must have been invoked with allowlists excluding sensitive keys
    assert.ok(selectedByCol.users && !selectedByCol.users.includes("passwordHash") && !selectedByCol.users.includes("email"));
    assert.ok(selectedByCol.notes && !selectedByCol.notes.includes("fileData"));
    assert.ok(selectedByCol.assignments && !selectedByCol.assignments.includes("fileData"));

    const serialized = JSON.stringify(audit);
    for (const secretMarker of [
      "PlaintextPassword!1",
      "$2b$10$SuperSecretHashValue",
      "private.student@example.edu",
      "jwt_secret_token_xyz",
      "reset_abc_123",
      "sess_999",
      "SENSITIVE_IMAGE",
      "JVBERi0xLjQK_SENSITIVE_BASE64_PDF",
      "SECRET_EXAM_TEXT",
      "PRIVATE_SUBMISSION_NOTE",
      "https://private.bucket/sub.pdf",
      "Secret Full Name",
      "Hidden Student Name",
      "hidden_faculty_ref",
      "leak_test_hash",
      "SECRET_NOTE_BASE64",
      "Dr Confidential"
    ]) {
      assert.ok(!serialized.includes(secretMarker), `Audit output must not expose sensitive value: ${secretMarker}`);
    }

    // Confirm raw User objects are absent from reviewQueue while identity states remain clear
    const attQueue = audit.reviewQueue.find(q => q.documentId === "att_priv_1");
    assert.strictEqual(attQueue.identityStatus, "UNRESOLVABLE");
    assert.strictEqual(attQueue.evidence.identityResolution.matchedStudents, undefined);
    assert.strictEqual(attQueue.evidence.identityResolution.unresolvedCount, 1);
  });

  // Test 46: Round 3.13 Bounded reads — empty, < batch, == batch, multi-batch, partial final, clamp, stable order, no duplicates
  await runAsyncTest("46. Bounded collection scans handle empty, exact, partial, multi-batch, clamped batchSize, and stable ordering", async () => {
    const seenIds = [];
    const perCallBatchLengths = [];
    const unsortedDocs = [];
    for (let i = 12; i >= 1; i--) {
      const id = `doc_${String(i).padStart(3, "0")}`;
      unsortedDocs.push({ _id: id, academicYear: "2026–27", studentUsername: "stu1" });
    }
    const equalBatchDocs = [
      { _id: "eq_1", academicYear: "2026–27", studentUsername: "stu1" },
      { _id: "eq_2", academicYear: "2026–27", studentUsername: "stu1" },
      { _id: "eq_3", academicYear: "2026–27", studentUsername: "stu1" },
      { _id: "eq_4", academicYear: "2026–27", studentUsername: "stu1" },
      { _id: "eq_5", academicYear: "2026–27", studentUsername: "stu1" }
    ];
    const smallBatchDocs = [
      { _id: "sm_1", academicYear: "2026–27", studentUsername: "stu1" },
      { _id: "sm_2", academicYear: "2026–27", studentUsername: "stu1" }
    ];

    const attWrap = createBoundedMockCollection(unsortedDocs, {
      onBeforeExecute: ({ limitCount }) => perCallBatchLengths.push(limitCount)
    });
    const origAttFind = attWrap.find;
    attWrap.find = (filter) => {
      const q = origAttFind(filter);
      const origLean = q.lean;
      q.lean = async () => {
        const res = await origLean();
        for (const r of res) seenIds.push(r._id);
        return res;
      };
      return q;
    };

    const models = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([{ _id: "u_1", id: "s1", username: "stu1", usernameLower: "stu1", role: "student" }]),
      attendance: attWrap, // 12 docs, batchSize 5 => 2 full + 1 partial (2 docs) = 3 batches
      marks: createBoundedMockCollection(equalBatchDocs), // exact 5 docs
      timetables: createBoundedMockCollection(smallBatchDocs), // 2 docs < batch
      assignments: createBoundedMockCollection([]), // empty 0 docs
      notes: createBoundedMockCollection([]),
      notices: createBoundedMockCollection([]),
      syllabi: createBoundedMockCollection([])
    };

    const audit = await runDryRunAudit({ models, batchSize: 5 });
    assert.strictEqual(audit.success, true);
    assert.strictEqual(audit.summary.byCollection.attendance.recordsExamined, 12);
    assert.strictEqual(audit.summary.byCollection.attendance.batchesProcessed, 3);
    assert.strictEqual(audit.summary.byCollection.marks.recordsExamined, 5);
    assert.strictEqual(audit.summary.byCollection.marks.batchesProcessed, 1);
    assert.strictEqual(audit.summary.byCollection.timetables.recordsExamined, 2);
    assert.strictEqual(audit.summary.byCollection.timetables.batchesProcessed, 1);
    assert.strictEqual(audit.summary.byCollection.assignments.recordsExamined, 0);
    assert.strictEqual(audit.summary.byCollection.assignments.batchesProcessed, 0);
    assert.strictEqual(audit.summary.byCollection.assignments.completelyAudited, true);

    // No duplicates and sorted monotonically doc_001..doc_012
    assert.strictEqual(seenIds.length, 12);
    assert.strictEqual(new Set(seenIds).size, 12);
    assert.strictEqual(seenIds[0], "doc_001");
    assert.strictEqual(seenIds[11], "doc_012");
    assert.ok(perCallBatchLengths.every(l => l <= 5));

    // Excessive batchSize is clamped to MAX_DRY_RUN_BATCH_SIZE (500)
    const clampedAudit = await runDryRunAudit({ models, batchSize: 999999 });
    assert.strictEqual(clampedAudit.summary.effectiveBatchSize, 500);
    assert.strictEqual(clampedAudit.summary.batchSizeClamped, true);
  });

  // Test 47: Round 3.13 Partial later-batch failure & unbounded interface fail-closed check
  await runAsyncTest("47. Later-batch query failure marks collection and overall audit incomplete; unbounded interface rejected when required", async () => {
    let attCalls = 0;
    const partialFailAttendance = {
      find: () => {
        const callNum = ++attCalls;
        const api = {
          select: () => api,
          sort: () => api,
          limit: () => api,
          lean: async () => {
            if (callNum === 1) {
              return [
                { _id: "p_1", academicYear: "2026–27", studentUsername: "stu1" },
                { _id: "p_2", academicYear: "2026–27", studentUsername: "stu1" }
              ];
            }
            throw new Error("Mid-cursor network failure in batch 2");
          }
        };
        return api;
      }
    };

    const models = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([{ _id: "u_1", id: "s1", username: "stu1", usernameLower: "stu1", role: "student" }]),
      attendance: partialFailAttendance,
      marks: createBoundedMockCollection([]),
      timetables: createBoundedMockCollection([]),
      assignments: createBoundedMockCollection([]),
      notes: createBoundedMockCollection([]),
      notices: createBoundedMockCollection([]),
      syllabi: createBoundedMockCollection([])
    };

    const partialRes = await runDryRunAudit({ models, batchSize: 2 });
    assert.strictEqual(partialRes.success, false);
    assert.strictEqual(partialRes.auditCompletedCompletely, false);
    assert.strictEqual(partialRes.summary.byCollection.attendance.batchesProcessed, 1);
    assert.strictEqual(partialRes.summary.byCollection.attendance.failedBatches, 1);
    assert.strictEqual(partialRes.summary.byCollection.attendance.recordsExamined, 2);
    assert.strictEqual(partialRes.summary.byCollection.attendance.completelyAudited, false);
    assert.strictEqual(partialRes.summary.byCollection.attendance.succeeded, false);
    assert.strictEqual(partialRes.summary.byCollection.attendance.auditStatus, "FAILED_PARTIAL_READ");

    // Interface lacking .limit() when requireBoundedQueryInterface is true must fail closed
    const unboundedMockModels = {
      ...models,
      attendance: { find: () => ({ lean: async () => [{ _id: "u1" }] }) }
    };
    const strictBoundedRes = await runDryRunAudit({
      models: unboundedMockModels,
      requireBoundedQueryInterface: true
    });
    assert.strictEqual(strictBoundedRes.success, false);
    assert.strictEqual(strictBoundedRes.auditCompletedCompletely, false);
    assert.strictEqual(strictBoundedRes.summary.byCollection.attendance.succeeded, false);
  });

  // Test 48: Round 3.15 Notice mapping, explicit schema-strict allowlist, and AcademicStore exclusion
  await runAsyncTest("48. Notice has correct model/allowlist mapping, excludes sensitive fields, and AcademicStore stays excluded", async () => {
    const NoticeModel = require("../models/Notice");
    assert.strictEqual(MODEL_MAP.notices, NoticeModel);
    assert.ok(Array.isArray(AUDIT_COLLECTION_FIELD_ALLOWLISTS.notices));
    for (const allowedKey of AUDIT_COLLECTION_FIELD_ALLOWLISTS.notices) {
      assert.ok(Object.prototype.hasOwnProperty.call(NoticeModel.schema.paths, allowedKey), `Allowlist key '${allowedKey}' must exist on Notice schema`);
    }
    for (const excludedKey of ["fileData", "fileName", "title", "text", "content", "postedBy", "postedByName", "authorName", "authorUsername", "authorRole", "updatedAt"]) {
      assert.strictEqual(AUDIT_COLLECTION_FIELD_ALLOWLISTS.notices.includes(excludedKey), false, `Must exclude sensitive/unnecessary field '${excludedKey}'`);
    }

    assert.strictEqual(Object.prototype.hasOwnProperty.call(AUDIT_COLLECTION_FIELD_ALLOWLISTS, "academicStores"), false);

    const selectedByCol = {};
    const sensitiveNotice = {
      _id: "nt_priv_1",
      academicYear: "",
      title: "SECRET NOTICE TITLE",
      text: "CONFIDENTIAL NOTICE BODY",
      content: "CONFIDENTIAL HTML CONTENT",
      postedBy: "admin_creator_id",
      postedByName: "Principal Private Name",
      authorName: "Author Confidential Name",
      authorUsername: "faculty_writer",
      authorRole: "faculty",
      fileName: "secret_circular.pdf",
      fileData: "JVBERi0xLjQK_NOTICE_BASE64_PAYLOAD",
      updatedAt: new Date("2026-09-10T00:00:00.000Z"),
      nestedAttachment: { fileUrl: "https://private.notice/doc.pdf" }
    };

    const models = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([{ _id: "u_1", id: "s1", username: "faculty_writer", usernameLower: "faculty_writer", role: "student" }]),
      attendance: createBoundedMockCollection([]),
      marks: createBoundedMockCollection([]),
      timetables: createBoundedMockCollection([]),
      assignments: createBoundedMockCollection([]),
      notes: createBoundedMockCollection([]),
      notices: createBoundedMockCollection([sensitiveNotice], { onSelect: (p) => { selectedByCol.notices = Object.keys(p); } }),
      syllabi: createBoundedMockCollection([])
    };

    const audit = await runDryRunAudit({ models, batchSize: 10 });
    assert.strictEqual(audit.success, true);
    assert.ok(audit.summary.byCollection.notices, "notices must appear in per-collection summary");
    assert.strictEqual(audit.summary.byCollection.academicStores, undefined, "AcademicStore must remain excluded from row-level target collections");
    assert.ok(selectedByCol.notices && !selectedByCol.notices.includes("fileData") && !selectedByCol.notices.includes("title") && !selectedByCol.notices.includes("postedByName"));

    const serialized = JSON.stringify(audit);
    for (const marker of [
      "SECRET NOTICE TITLE",
      "CONFIDENTIAL NOTICE BODY",
      "CONFIDENTIAL HTML CONTENT",
      "admin_creator_id",
      "Principal Private Name",
      "Author Confidential Name",
      "secret_circular.pdf",
      "JVBERi0xLjQK_NOTICE_BASE64_PAYLOAD",
      "https://private.notice/doc.pdf"
    ]) {
      assert.ok(!serialized.includes(marker), `Notice audit output must not leak '${marker}'`);
    }

    // Notice author ('faculty_writer') must NEVER trigger student identity resolution
    const ntQueue = audit.reviewQueue.find(q => q.documentId === "nt_priv_1");
    assert.strictEqual(ntQueue.identityStatus, "NOT_APPLICABLE");
    assert.strictEqual(ntQueue.state, CLASSIFICATION_STATES.UNVERSIONED);
  });

  // Test 49: Round 3.15 Notice classification states (valid, missing, conflicting academicYear vs academicYearId, invalid, malformed)
  runTest("49. Notice records classify valid, missing, conflicting academicYearId, invalid, and malformed evidence safely", () => {
    const yearsWithIds = [
      { _id: "yr_2526", yearCode: "2025–26", startDate: new Date("2025-06-01"), endDate: new Date("2026-05-31") },
      { _id: "yr_2627", yearCode: "2026–27", startDate: new Date("2026-06-01"), endDate: new Date("2027-05-31") }
    ];
    const stuIdx = buildStudentLookupIndex([
      { _id: "u1", username: "fac_or_stu", usernameLower: "fac_or_stu", role: "student", admissionYear: "2026–27" }
    ]);

    // Author matches username in index yet Notice is institutional -> NOT treated as student ownership (stays CONFIRMED)
    const validNotice = { _id: "n_ok", academicYear: "2025–26", academicYearId: "yr_2526", postedBy: "fac_or_stu", authorUsername: "fac_or_stu" };
    assert.strictEqual(classifyRecord("notices", validNotice, { knownYears: yearsWithIds, studentIndex: stuIdx }).state, CLASSIFICATION_STATES.CONFIRMED);

    // Missing academicYear and no date/yearRef -> UNVERSIONED
    const unversionedNotice = { _id: "n_unv", academicYear: "", date: "", postedBy: "fac_or_stu" };
    assert.strictEqual(classifyRecord("notices", unversionedNotice, { knownYears: yearsWithIds, studentIndex: stuIdx }).state, CLASSIFICATION_STATES.UNVERSIONED);

    // Missing academicYear with ISO date -> EVIDENCE_REQUIRED (never CONFIRMED)
    const datedNotice = { _id: "n_dated", academicYear: "", date: "2026-08-15" };
    const datedRes = classifyRecord("notices", datedNotice, { knownYears: yearsWithIds });
    assert.strictEqual(datedRes.state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
    assert.strictEqual(datedRes.resolvedYear, "2026–27");

    // Conflicting academicYear vs academicYearId -> CONFLICTING
    const conflictNotice = { _id: "n_conf_ref", academicYear: "2025–26", academicYearId: "yr_2627" };
    assert.strictEqual(classifyRecord("notices", conflictNotice, { knownYears: yearsWithIds }).state, CLASSIFICATION_STATES.CONFLICTING);

    // Invalid academicYear & invalid range -> INVALID
    assert.strictEqual(classifyRecord("notices", { _id: "n_inv", academicYear: "2026–25" }, { knownYears: yearsWithIds }).state, CLASSIFICATION_STATES.INVALID);

    // Malformed non-string academicYear and malformed academicYearId -> INVALID / EVIDENCE_REQUIRED (never CONFIRMED)
    assert.strictEqual(classifyRecord("notices", { _id: "n_mal_yr", academicYear: { bad: 1 } }, { knownYears: yearsWithIds }).state, CLASSIFICATION_STATES.INVALID);
    assert.strictEqual(classifyRecord("notices", { _id: "n_mal_ref", academicYear: "2026–27", academicYearId: { bad: 1 } }, { knownYears: yearsWithIds }).state, CLASSIFICATION_STATES.EVIDENCE_REQUIRED);
  });

  // Test 50: Round 3.15 Notice missing model, query failure, bounded multi-batch pagination, and partial batch failure
  await runAsyncTest("50. Notice bounded pagination, missing model, query failure, and partial batch failure are reported accurately", async () => {
    const baseModels = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([]),
      attendance: createBoundedMockCollection([]),
      marks: createBoundedMockCollection([]),
      timetables: createBoundedMockCollection([]),
      assignments: createBoundedMockCollection([]),
      notes: createBoundedMockCollection([]),
      syllabi: createBoundedMockCollection([])
    };

    // Case 1: Bounded multi-batch Notice pagination (7 notices, batchSize: 3 => 3 batches)
    const manyNotices = [];
    for (let i = 1; i <= 7; i++) {
      manyNotices.push({ _id: `nt_${String(i).padStart(3, "0")}`, academicYear: "2026–27" });
    }
    const resPaginated = await runDryRunAudit({
      models: { ...baseModels, notices: createBoundedMockCollection(manyNotices) },
      batchSize: 3
    });
    assert.strictEqual(resPaginated.success, true);
    assert.strictEqual(resPaginated.summary.byCollection.notices.recordsExamined, 7);
    assert.strictEqual(resPaginated.summary.byCollection.notices.batchesProcessed, 3);
    assert.strictEqual(resPaginated.summary.byCollection.notices.CONFIRMED, 7);
    assert.strictEqual(resPaginated.summary.byCollection.notices.completelyAudited, true);

    // Case 2: Missing Notice model
    const resMissing = await runDryRunAudit({ models: baseModels });
    assert.strictEqual(resMissing.success, false);
    assert.strictEqual(resMissing.summary.byCollection.notices.auditStatus, "FAILED_MISSING_MODEL");
    assert.ok(resMissing.failedCollections.includes("notices"));

    // Case 3: Partial later-batch Notice failure marks audit incomplete
    let ntCalls = 0;
    const partialFailNotices = {
      find: () => {
        const call = ++ntCalls;
        const api = {
          select: () => api,
          sort: () => api,
          limit: () => api,
          lean: async () => {
            if (call === 1) return [{ _id: "nt_1", academicYear: "2026–27" }, { _id: "nt_2", academicYear: "2026–27" }];
            throw new Error("Notice batch 2 read error");
          }
        };
        return api;
      }
    };
    const resPartial = await runDryRunAudit({
      models: { ...baseModels, notices: partialFailNotices },
      batchSize: 2
    });
    assert.strictEqual(resPartial.success, false);
    assert.strictEqual(resPartial.auditCompletedCompletely, false);
    assert.strictEqual(resPartial.summary.byCollection.notices.auditStatus, "FAILED_PARTIAL_READ");
    assert.strictEqual(resPartial.summary.byCollection.notices.batchesProcessed, 1);
    assert.strictEqual(resPartial.summary.byCollection.notices.failedBatches, 1);
  });

  // Test 51: Round 3.15.2 Notice remains auditable in dry-run while approval/execution-plan validation rejects notices
  await runAsyncTest("51. Notice remains in read-only audit while approval and execution-plan validation reject notices and allow permitted collections", async () => {
    const modelsWithRecords = {
      academicYears: createBoundedMockCollection(mockKnownYears.map((y, i) => ({ _id: `y_${i}`, ...y }))),
      users: createBoundedMockCollection([]),
      attendance: createBoundedMockCollection([]),
      marks: createBoundedMockCollection([]),
      timetables: createBoundedMockCollection([]),
      assignments: createBoundedMockCollection([]),
      notes: createBoundedMockCollection([]),
      notices: createBoundedMockCollection([
        { _id: "nt_aud_1", academicYear: "2026–27" },
        { _id: "nt_aud_2", academicYear: "" }
      ]),
      syllabi: createBoundedMockCollection([])
    };

    // 1. Notice stays included in read-only historical auditing and classifies accurately
    const audit = await runDryRunAudit({ models: modelsWithRecords });
    assert.strictEqual(audit.success, true);
    assert.strictEqual(audit.summary.byCollection.notices.auditStatus, "AUDITED");
    assert.strictEqual(audit.summary.byCollection.notices.CONFIRMED, 1);
    assert.strictEqual(audit.summary.byCollection.notices.UNVERSIONED, 1);

    // 2. Approval targeting 'notices' must be rejected cleanly
    const mockFind = (doc) => ({ findById: async () => doc });
    const noticeApproval = [{
      collection: "notices",
      documentId: "nt_aud_2",
      field: "academicYear",
      originalValue: "",
      proposedValue: "2026–27",
      approvedBy: "admin_integ",
      approvedAt: "2026-11-26T10:00:00.000Z"
    }];
    const noticeApprRes = await validateHumanApprovals(noticeApproval, { models: { notices: mockFind({ _id: "nt_aud_2", academicYear: "" }) } });
    assert.strictEqual(noticeApprRes.valid, false);
    assert.ok(noticeApprRes.errors.some(e => e.includes("disallowed collection 'notices'")));

    let planRejected = false;
    try {
      await buildControlledExecutionPlan(noticeApproval, { models: { notices: mockFind({ _id: "nt_aud_2", academicYear: "" }) } });
    } catch (err) {
      planRejected = err.message.includes("APPROVAL_VALIDATION_FAILED") && err.message.includes("disallowed collection 'notices'");
    }
    assert.strictEqual(planRejected, true, "Execution plan targeting 'notices' must be rejected");

    // 3. Existing permitted collections retain approval-validation behavior
    for (const permittedCol of ["attendance", "marks", "timetables", "assignments", "notes", "syllabi", "users"]) {
      const doc = permittedCol === "syllabi" ? { _id: "doc_p" } : { _id: "doc_p", academicYear: "" };
      const appr = permittedCol === "syllabi"
        ? [{ collection: permittedCol, documentId: "doc_p", field: "academicYear", originalAbsent: true, proposedValue: "2026–27", approvedBy: "admin_integ", approvedAt: "2026-11-26T10:00:00.000Z" }]
        : [{ collection: permittedCol, documentId: "doc_p", field: "academicYear", originalValue: "", proposedValue: "2026–27", approvedBy: "admin_integ", approvedAt: "2026-11-26T10:00:00.000Z" }];
      const res = await validateHumanApprovals(appr, { models: { [permittedCol]: mockFind(doc) } });
      assert.strictEqual(res.valid, true, `Permitted collection '${permittedCol}' must remain valid for approval`);
    }
  });

  console.log("\n====================================================================");
  console.log(`SECTION 3.3.3.6 TESTS COMPLETED: ${passed} PASSED, ${failed} FAILED`);
  console.log("====================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch(err => {
      console.error("Test execution failed:", err);
      process.exit(1);
    });
}
