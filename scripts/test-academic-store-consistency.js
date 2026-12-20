// scripts/test-academic-store-consistency.js
// Synthetic Test Suite for CampusSphere Phase 8 Section 3.3.3.18 (Round 3.17):
// AcademicStore Historical Data & Configuration Consistency Reconciliation Engine

const assert = require("assert");
const {
  RECONCILIATION_STATUSES,
  VALUE_STATES,
  DEFAULT_SCAN_LIMITS,
  PRIMARY_PROJECTIONS,
  isValidAcademicYearSyntax,
  normalizeAcademicYearCode,
  areEquivalentYearCodes,
  resolveScannerLimits,
  compareKeysetIds,
  sanitizeStudentMapAtIngestion,
  reconcileConfiguration,
  reconcileDailyAttendance,
  reconcileAssignments,
  reconcileNotes,
  reconcileNotices,
  reconcileStudentsAndMarks,
  reconcileTimetable,
  reconcileTombstones,
  auditAcademicStoreConsistency
} = require("./audit-academic-store-consistency");

let passed = 0;
let failed = 0;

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

function makeBoundedMock(docs, hooks = {}) {
  return {
    find: (filter = {}) => {
      let projection = null;
      let sortSpec = null;
      let limitCount = null;
      const api = {
        select: (p) => { projection = p; return api; },
        sort: (s) => { sortSpec = s; return api; },
        limit: (n) => { limitCount = n; return api; },
        lean: async () => {
          if (hooks.onQuery) hooks.onQuery({ filter, projection, sortSpec, limitCount });
          let list = docs.slice();
          if (filter && filter._id && filter._id.$gt !== undefined) {
            list = list.filter(d => String(d._id) > String(filter._id.$gt));
          }
          if (sortSpec && sortSpec._id === 1) {
            list.sort((a, b) => (String(a._id) < String(b._id) ? -1 : (String(a._id) > String(b._id) ? 1 : 0)));
          }
          if (typeof limitCount === "number") list = list.slice(0, limitCount);
          return list;
        }
      };
      return api;
    }
  };
}

function makeCleanModels(overrides = {}) {
  const baseYears = [
    { _id: "y1", yearCode: "2025–26", status: "completed", startDate: new Date("2025-06-01"), endDate: new Date("2026-05-31") },
    { _id: "y2", yearCode: "2026–27", status: "active", startDate: new Date("2026-06-01"), endDate: new Date("2027-05-31") }
  ];
  return {
    academicYears: makeBoundedMock(baseYears),
    users: makeBoundedMock([]),
    attendance: makeBoundedMock([]),
    marks: makeBoundedMock([]),
    assignments: makeBoundedMock([]),
    notes: makeBoundedMock([]),
    notices: makeBoundedMock([]),
    timetables: makeBoundedMock([]),
    academicStores: makeBoundedMock([{
      _id: "store_1",
      storeKey: "default_academic_store",
      activeAcademicYear: "2026–27",
      academicYears: [],
      dailyAttendance: [],
      assignments: [],
      notes: [],
      notices: [],
      timetable: [],
      students: {},
      deletedAssignments: [],
      deletedDailyAttendance: []
    }]),
    ...overrides
  };
}

async function main() {
  console.log("====================================================================");
  console.log("ROUND 3.17 TESTS: ACADEMICSTORE CONSISTENCY RECONCILIATION ENGINE");
  console.log("====================================================================\n");

  // 1. Matching active-year configuration
  runTest("1. Matching active-year configuration reports SYNCHRONIZED_MATCH", () => {
    const years = [
      { _id: "y1", yearCode: "2025–26", status: "completed" },
      { _id: "y2", yearCode: "2026–27", status: "active" }
    ];
    const res = reconcileConfiguration({ activeAcademicYear: "2026–27", academicYears: [] }, years);
    assert.strictEqual(res.status, RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH);
    assert.strictEqual(res.counts.CONFIGURATION_MISMATCH, 0);
  });

  // 2. Missing and multiple active years
  runTest("2. Missing and multiple active years report CONFIGURATION_MISMATCH", () => {
    const zeroActive = reconcileConfiguration({ activeAcademicYear: "2026–27" }, [{ _id: "y1", yearCode: "2026–27", status: "completed" }]);
    assert.strictEqual(zeroActive.status, RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH);
    assert.ok(zeroActive.findings.some(f => f.code === "STALE_STORE_ACTIVE_YEAR_WITHOUT_ACTIVE_DOC"));

    const multiActive = reconcileConfiguration({ activeAcademicYear: "2026–27" }, [
      { _id: "y1", yearCode: "2025–26", status: "active" },
      { _id: "y2", yearCode: "2026–27", status: "active" }
    ]);
    assert.strictEqual(multiActive.status, RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH);
    assert.ok(multiActive.findings.some(f => f.code === "MULTIPLE_ACTIVE_YEARS"));
  });

  // 3. Stale AcademicStore configuration mirrors
  runTest("3. Stale AcademicStore activeAcademicYear and academicYears mirrors are detected", () => {
    const years = [
      { _id: "y1", yearCode: "2025–26", status: "completed" },
      { _id: "y2", yearCode: "2026–27", status: "active" }
    ];
    const res = reconcileConfiguration({
      activeAcademicYear: "2025–26",
      academicYears: [
        { yearCode: "2025–26", status: "active" },
        { yearCode: "2029–30", status: "upcoming" }
      ]
    }, years);
    assert.strictEqual(res.status, RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH);
    assert.ok(res.counts.CONFIGURATION_MISMATCH >= 3);
  });

  // 4. Attendance matching and conflicting academic years
  runTest("4. Attendance reconciles synchronized matches and detects YEAR_CONFLICT on matching IDs", () => {
    const storeAtt = [
      { id: "att_1", attendanceId: "att_1", academicYear: "2026–27" },
      { id: "att_2", attendanceId: "att_2", academicYear: "2025–26" }
    ];
    const primAtt = [
      { _id: "a1", attendanceId: "att_1", academicYear: "2026–27" },
      { _id: "a2", attendanceId: "att_2", academicYear: "2026–27" }
    ];
    const res = reconcileDailyAttendance(storeAtt, primAtt);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 1);
    assert.strictEqual(res.counts.YEAR_CONFLICT, 1);
  });

  // 5. Heuristic attendance matching
  runTest("5. Attendance missing explicit ID uses HEURISTIC_MATCH only and never SYNCHRONIZED_MATCH", () => {
    const storeAtt = [{ subject: "cprog", division: "Div A", semester: "1st Semester", isoDate: "2026-08-10", academicYear: "2026–27" }];
    const primAtt = [{ _id: "p1", attendanceId: "att_hash_1", subject: "cprog", division: "Div A", semester: "1st Semester", isoDate: "2026-08-10", academicYear: "2026–27" }];
    const res = reconcileDailyAttendance(storeAtt, primAtt);
    assert.strictEqual(res.counts.HEURISTIC_MATCH, 1);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 0);
  });

  // 6. Assignment and submission identity distinctions
  runTest("6. Assignment matches base/student IDs properly without confusing submission usernames as assignment IDs", () => {
    const storeAsgn = [
      { id: "asgn1", student: "alice_bca", academicYear: "2026–27", submissions: [{ studentUsername: "sub_only_id" }] },
      { academicYear: "2026–27", submissions: [{ studentUsername: "sub_only_id" }] } // lacks assignmentId/id
    ];
    const primAsgn = [
      { _id: "p1", assignmentId: "asgn1_alice_bca", id: "asgn1", student: "alice_bca", academicYear: "2026–27" }
    ];
    const res = reconcileAssignments(storeAsgn, primAsgn);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 1);
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 1);
  });

  // 7. Note and Notice reconciliation (and author usernames never matched as student identities)
  runTest("7. Note and Notice reconciliation matches IDs, detects conflicts, and ignores authorUsername", () => {
    const noteRes = reconcileNotes(
      [{ noteId: "nt1", uploadedBy: "student1", academicYear: "2026–27" }],
      [{ _id: "np1", noteId: "nt1", academicYear: "2025–26" }]
    );
    assert.strictEqual(noteRes.counts.YEAR_CONFLICT, 1);

    const noticeRes = reconcileNotices(
      [{ noticeId: "n1", authorUsername: "alice_bca", postedBy: "alice_bca", academicYear: "2026–27" }],
      [{ _id: "n_p1", noticeId: "n1", academicYear: "2026–27" }]
    );
    assert.strictEqual(noticeRes.counts.SYNCHRONIZED_MATCH, 1);
  });

  // 8. Duplicate embedded identifiers
  runTest("8. Duplicate embedded identifiers inside AcademicStore report DUPLICATE_IN_STORE", () => {
    const res = reconcileNotices(
      [
        { noticeId: "dup_n", academicYear: "2026–27" },
        { noticeId: "dup_n", academicYear: "2026–27" }
      ],
      [{ _id: "p1", noticeId: "dup_n", academicYear: "2026–27" }]
    );
    assert.strictEqual(res.counts.DUPLICATE_IN_STORE, 1);
  });

  // 9. Duplicate primary identifiers
  runTest("9. Duplicate primary identifiers report DUPLICATE_IN_PRIMARY", () => {
    const res = reconcileNotes(
      [{ noteId: "nt_dup", academicYear: "2026–27" }],
      [
        { _id: "p1", noteId: "nt_dup", academicYear: "2026–27" },
        { _id: "p2", noteId: "nt_dup", academicYear: "2026–27" }
      ]
    );
    assert.strictEqual(res.counts.DUPLICATE_IN_PRIMARY, 1);
  });

  // 10. Embedded-only and primary-only records
  runTest("10. Embedded-only and primary-only records are tracked distinctly", () => {
    const res = reconcileDailyAttendance(
      [{ attendanceId: "only_store", academicYear: "2026–27" }],
      [{ _id: "p1", attendanceId: "only_primary", academicYear: "2026–27" }]
    );
    assert.strictEqual(res.counts.EMBEDDED_ONLY, 1);
    assert.strictEqual(res.counts.PRIMARY_ONLY, 1);
  });

  // 11. Student mark entries missing academicYear
  runTest("11. Nested student marks missing academicYear report UNVERSIONED + MISSING_IDENTIFIER without inferring active year", () => {
    const studentsMap = {
      alice_bca: {
        academicYear: "2026–27",
        marks: {
          python: { internal1: 18, internal2: 19, total: 45 }, // missing mark academicYear
          java: { internal1: 15, academicYear: "2026–27" }
        }
      }
    };
    const primStudents = [{ _id: "u1", role: "student", username: "alice_bca", usernameLower: "alice_bca", academicYear: "2026–27" }];
    const primMarks = [{ _id: "m1", markId: "2026–27_alice_bca_java", studentUsername: "alice_bca", subject: "java", academicYear: "2026–27" }];
    const res = reconcileStudentsAndMarks(studentsMap, primStudents, primMarks);
    assert.strictEqual(res.counts.UNVERSIONED, 1);
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 1);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 1);
  });

  // 12. Student-map processing limit exceeded
  runTest("12. Exceeding maxStudentMapEntries fails closed with SCAN_INCOMPLETE", () => {
    const bigMap = {
      stu1: { marks: {} },
      stu2: { marks: {} },
      stu3: { marks: {} }
    };
    const res = reconcileStudentsAndMarks(bigMap, [], [], { maxStudentMapEntries: 2 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, RECONCILIATION_STATUSES.SCAN_INCOMPLETE);
    assert.strictEqual(res.counts.SCAN_INCOMPLETE, 1);
  });

  // 13. Timetable without reliable identifiers
  runTest("13. Timetable entries without synced IDs report MISSING_IDENTIFIER / HEURISTIC_MATCH only", () => {
    const storeTt = [
      { semester: "1st Semester", division: "Div A", day: "Monday", time: "09:00 - 10:00", academicYear: "" },
      { semester: "1st Semester", division: "Div A", day: "Tuesday", time: "10:00 - 11:00", academicYear: "2026–27" }
    ];
    const primTt = [
      { _id: "tt1", semester: "1st Semester", division: "Div A", day: "Monday", time: "09:00 - 10:00", academicYear: "" }
    ];
    const res = reconcileTimetable(storeTt, primTt);
    assert.strictEqual(res.counts.HEURISTIC_MATCH, 1);
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 1);
    assert.strictEqual(res.counts.UNVERSIONED, 1);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 0);
  });

  // 14. Tombstone inventory inconsistencies
  runTest("14. Tombstone inventory detects conflicts with live records, duplicates, and empty tombstones", () => {
    const store = {
      assignments: [{ id: "asgn1", student: "stu1", title: "Lab 1", academicYear: "2026–27" }],
      dailyAttendance: [{ id: "att_live", academicYear: "2026–27" }],
      deletedAssignments: ["stu1___Lab 1", "stu1___Lab 1", ""],
      deletedDailyAttendance: ["att_live", "att_gone"]
    };
    const res = reconcileTombstones(store, [], []);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.counts.CONFIGURATION_MISMATCH, 2); // stu1___Lab 1 & att_live
    assert.strictEqual(res.counts.DUPLICATE_IN_STORE, 1);
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 1);
  });

  // 15. Sensitive-data leakage prevention
  await runAsyncTest("15. Scanner outputs exclude raw usernames, names, emails, fileData, attendance statuses, and numeric marks", async () => {
    const models = makeCleanModels({
      users: makeBoundedMock([{ _id: "u1", role: "student", username: "secret_student_user", usernameLower: "secret_student_user", name: "Secret Fullname", email: "stu@secret.edu", academicYear: "2026–27" }]),
      academicStores: makeBoundedMock([{
        _id: "store_priv",
        storeKey: "default_academic_store",
        activeAcademicYear: "2026–27",
        students: {
          secret_student_user: {
            name: "Secret Student Name",
            academicYear: "2025–26", // conflict triggers finding
            attendance: { python: { taken: 10, attended: 9 } },
            marks: { python: { internal1: 19, internal2: 20, assignment: 10, total: 49 } } // unversioned triggers finding
          }
        },
        notices: [{ noticeId: "nt_leak", academicYear: "", title: "Secret Notice Title", text: "Secret Notice Body", postedByName: "Secret Author", fileData: "BASE64_NOTICE_DATA" }],
        notes: [{ noteId: "n_leak", academicYear: "", title: "Secret Note", fileData: "BASE64_NOTE_DATA", uploadedByName: "Dr Secret" }],
        assignments: [{ assignmentId: "a_leak", academicYear: "", fileData: "BASE64_ASGN_DATA", submissions: [{ studentUsername: "secret_student_user", notes: "SUB_SECRET_NOTE" }] }],
        dailyAttendance: [{ attendanceId: "att_leak", academicYear: "", records: { secret_student_user: "Present" }, facultyUsername: "fac_secret" }],
        timetable: [],
        deletedAssignments: [],
        deletedDailyAttendance: []
      }])
    });

    const report = await auditAcademicStoreConsistency({ models });
    assert.strictEqual(report.isReadOnly, true);
    assert.strictEqual(report.writesPerformed, 0);
    assert.strictEqual(report.durableReportPersisted, false);
    const json = JSON.stringify(report);
    for (const marker of [
      "secret_student_user",
      "Secret Fullname",
      "stu@secret.edu",
      "Secret Student Name",
      "Secret Notice Title",
      "Secret Notice Body",
      "Secret Author",
      "BASE64_NOTICE_DATA",
      "Secret Note",
      "BASE64_NOTE_DATA",
      "Dr Secret",
      "BASE64_ASGN_DATA",
      "SUB_SECRET_NOTE",
      "fac_secret"
    ]) {
      assert.ok(!json.includes(marker), `Output must not contain sensitive value: ${marker}`);
    }
    assert.ok(report.restrictedDetails.every(d => !d.opaqueRef || d.opaqueRef.startsWith("ref_")));
  });

  // 16. Missing models and failed primary scans
  await runAsyncTest("16. Missing models and failed primary scans fail closed with SCAN_INCOMPLETE", async () => {
    const modelsMissing = makeCleanModels();
    delete modelsMissing.notices;
    const resMissing = await auditAcademicStoreConsistency({ models: modelsMissing });
    assert.strictEqual(resMissing.success, false);
    assert.strictEqual(resMissing.scanCompletedCompletely, false);

    const modelsBroken = makeCleanModels({
      marks: { find: () => { throw new Error("Simulated DB read error"); } }
    });
    const resErr = await auditAcademicStoreConsistency({ models: modelsBroken });
    assert.strictEqual(resErr.success, false);
    assert.strictEqual(resErr.scanCompletedCompletely, false);
  });

  // 17. Partial scans and bounded pagination
  await runAsyncTest("17. Partial primary batch failure reports SCAN_INCOMPLETE while multi-batch keyset succeeds", async () => {
    let calls = 0;
    const failingBatchAtt = {
      find: () => {
        const c = ++calls;
        const api = {
          select: () => api,
          sort: () => api,
          limit: () => api,
          lean: async () => {
            if (c === 1) return [{ _id: "a1", attendanceId: "att1", academicYear: "2026–27" }, { _id: "a2", attendanceId: "att2", academicYear: "2026–27" }];
            throw new Error("Batch 2 error");
          }
        };
        return api;
      }
    };
    const resFail = await auditAcademicStoreConsistency({
      models: makeCleanModels({ attendance: failingBatchAtt }),
      limits: { primaryBatchSize: 2 }
    });
    assert.strictEqual(resFail.success, false);
    assert.strictEqual(resFail.scanCompletedCompletely, false);

    const manyNotes = Array.from({ length: 5 }, (_, i) => ({ _id: `n_${i}`, noteId: `note_${i}`, academicYear: "2026–27" }));
    const resPaged = await auditAcademicStoreConsistency({
      models: makeCleanModels({ notes: makeBoundedMock(manyNotes) }),
      limits: { primaryBatchSize: 2 }
    });
    assert.strictEqual(resPaged.success, true);
    assert.strictEqual(resPaged.summary.domains.notes.counts.PRIMARY_ONLY, 5);
  });

  // 18. ABSENT versus NULL versus EMPTY_STRING handling
  runTest("18. Distinguishes ABSENT, NULL, and EMPTY_STRING explicitly in config & year checks", () => {
    const years = [{ _id: "y1", yearCode: "2026–27", status: "active" }];
    const absentRes = reconcileConfiguration({}, years);
    assert.strictEqual(absentRes.storeActiveYearState, VALUE_STATES.ABSENT);

    const nullRes = reconcileConfiguration({ activeAcademicYear: null }, years);
    assert.strictEqual(nullRes.storeActiveYearState, VALUE_STATES.NULL);

    const emptyRes = reconcileConfiguration({ activeAcademicYear: "" }, years);
    assert.strictEqual(emptyRes.storeActiveYearState, VALUE_STATES.EMPTY_STRING);
  });

  // 19. No automatic active-year assignment
  runTest("19. Reconciler never automatically assigns active year to unversioned store entries", () => {
    const storeStudents = { stu_unv: { marks: { cprog: { internal1: 12 } } } };
    const primMarks = [{ _id: "m1", markId: "2026–27_stu_unv_cprog", studentUsername: "stu_unv", subject: "cprog", academicYear: "2026–27" }];
    const res = reconcileStudentsAndMarks(storeStudents, [], primMarks);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 0);
    assert.strictEqual(res.counts.UNVERSIONED, 1);
    assert.strictEqual(res.counts.PRIMARY_ONLY, 1);
  });

  // 20. Confirmation that reconciliation never produces migration writes or DB connects
  await runAsyncTest("20. Reconciliation enforces zero writes, migrationAuthorized:false, and blocks live DB attempts", async () => {
    const report = await auditAcademicStoreConsistency({ models: makeCleanModels() });
    assert.strictEqual(report.isReadOnly, true);
    assert.strictEqual(report.writesPerformed, 0);
    assert.strictEqual(report.migrationAuthorized, false);

    let dbBlocked = false;
    try {
      await auditAcademicStoreConsistency({ mongoUri: "mongodb://127.0.0.1:27017/CampusSphere" });
    } catch (err) {
      dbBlocked = err.message.includes("REAL_DB_CONNECTION_DISABLED");
    }
    assert.strictEqual(dbBlocked, true);
  });

  // 21. Critical A — Primary scan failure fails closed dependent domains with zero EMBEDDED_ONLY/PRIMARY_ONLY inflation
  await runAsyncTest("21. Failed/missing primary scans fail closed dependent domains without EMBEDDED_ONLY inflation and preserve exact count agreement", async () => {
    const models = makeCleanModels({
      academicStores: makeBoundedMock([{
        _id: "store_1",
        storeKey: "default_academic_store",
        activeAcademicYear: "2026–27",
        academicYears: [],
        dailyAttendance: [{ attendanceId: "att_store_1", academicYear: "2026–27" }],
        assignments: [{ assignmentId: "asgn_1", academicYear: "2026–27" }],
        notes: [{ noteId: "note_1", academicYear: "2026–27" }],
        notices: [{ noticeId: "notice_store_secret_title", title: "Confidential Title", academicYear: "2026–27" }],
        timetable: [],
        students: {
          stu_secret: { name: "Hidden Name", academicYear: "2026–27", marks: { java: { internal1: 19, academicYear: "2026–27" } } }
        },
        deletedAssignments: ["asgn_del"],
        deletedDailyAttendance: []
      }]),
      assignments: makeBoundedMock([{ _id: "65f000000000000000000101", assignmentId: "asgn_1", academicYear: "2026–27" }]),
      notes: makeBoundedMock([{ _id: "65f000000000000000000102", noteId: "note_1", academicYear: "2026–27" }]),
      notices: {
        find: () => ({
          select: () => ({ sort: () => ({ limit: () => ({ lean: async () => { throw new Error("notices read timeout"); } }) }) })
        })
      }
    });
    delete models.attendance;

    const report = await auditAcademicStoreConsistency({ models });
    assert.strictEqual(report.success, false);
    assert.strictEqual(report.scanCompletedCompletely, false);

    // Affected domains fail closed and never emit EMBEDDED_ONLY/PRIMARY_ONLY from []
    for (const dName of ["notices", "dailyAttendance", "tombstones"]) {
      const dom = report.summary.domains[dName];
      assert.strictEqual(dom.completed, false, `${dName} must not be completed`);
      assert.strictEqual(dom.status, RECONCILIATION_STATUSES.SCAN_INCOMPLETE);
      assert.strictEqual(dom.counts.SCAN_INCOMPLETE, 1);
      assert.strictEqual(dom.counts.EMBEDDED_ONLY, 0, `${dName} must not inflate EMBEDDED_ONLY`);
      assert.strictEqual(dom.counts.PRIMARY_ONLY, 0, `${dName} must not inflate PRIMARY_ONLY`);
    }

    // Unaffected domains still reconcile normally
    assert.strictEqual(report.summary.domains.notes.completed, true);
    assert.strictEqual(report.summary.domains.notes.counts.SYNCHRONIZED_MATCH, 1);
    assert.strictEqual(report.summary.domains.assignments.completed, true);
    assert.strictEqual(report.summary.domains.assignments.counts.SYNCHRONIZED_MATCH, 1);

    // Top-level summary counts must exactly match the sum of domain summary counts
    for (const key of Object.keys(report.summary.totalFindingsByStatus)) {
      const summed = Object.values(report.summary.domains).reduce((acc, d) => acc + (d.counts[key] || 0), 0);
      assert.strictEqual(report.summary.totalFindingsByStatus[key], summed, `Mismatch for status ${key}`);
    }

    // Genuine embedded records exist only in restrictedDiagnosticEvidence without leaking PII/titles
    assert.ok(Array.isArray(report.restrictedDiagnosticEvidence) && report.restrictedDiagnosticEvidence.length >= 2);
    assert.ok(report.restrictedDiagnosticEvidence.every(ev => ev.diagnosticOnly === true && ev.opaqueRef.startsWith("ref_")));
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes("Confidential Title"));
    assert.ok(!serialized.includes("Hidden Name"));
    assert.ok(!serialized.includes("stu_secret"));
  });

  // 22. Critical B — Modern Timetable grid reconciliation (match, cross-year conflict, content conflict, primary-only, duplicate)
  runTest("22. Timetable supports modern grids (SYNCHRONIZED_MATCH, YEAR_CONFLICT, content conflict, PRIMARY_ONLY, duplicates)", () => {
    assert.ok(PRIMARY_PROJECTIONS.timetables.days === 1 && PRIMARY_PROJECTIONS.timetables.timeSlots === 1);
    assert.ok(PRIMARY_PROJECTIONS.timetables["cells.subject"] === 1 && PRIMARY_PROJECTIONS.timetables.academicYearId === 1);

    const years = [
      { _id: "65f000000000000000000001", yearCode: "2025–26", status: "completed" },
      { _id: "65f000000000000000000002", yearCode: "2026–27", status: "active" }
    ];
    const baseGrid = {
      days: ["Monday", "Tuesday"],
      timeSlots: ["09:00 - 10:00"],
      cells: [{ dayIndex: 0, slotIndex: 0, subject: "DBMS" }]
    };

    const storeTt = [
      { ...baseGrid, semester: "1st Semester", division: "Div A", academicYear: "2026–27" },
      { ...baseGrid, semester: "2nd Semester", division: "Div A", academicYear: "2025–26" }, // year conflict vs 2026-27 primary
      { semester: "3rd Semester", division: "Div A", days: ["Monday"], timeSlots: ["09:00 - 10:00"], cells: [{ dayIndex: 0, slotIndex: 0, subject: "Java" }], academicYear: "2026–27" }, // content conflict
      { ...baseGrid, semester: "5th Semester", division: "Div A", academicYear: "2026–27" } // embedded only
    ];
    const primTt = [
      { _id: "g1", ...baseGrid, semester: "1st Semester", division: "Div A", academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "g1h", ...baseGrid, semester: "1st Semester", division: "Div A", academicYear: "2025–26", academicYearId: "65f000000000000000000001" }, // multi-year historical primary only
      { _id: "g2", ...baseGrid, semester: "2nd Semester", division: "Div A", academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "g3", semester: "3rd Semester", division: "Div A", days: ["Monday"], timeSlots: ["09:00 - 10:00"], cells: [{ dayIndex: 0, slotIndex: 0, subject: "Python" }], academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "g4", ...baseGrid, semester: "4th Semester", division: "Div B", academicYear: "2026–27", academicYearId: "65f000000000000000000002" }, // primary only
      { _id: "gd1", ...baseGrid, semester: "6th Semester", division: "Div A", academicYear: "2026–27" },
      { _id: "gd2", ...baseGrid, semester: "6th Semester", division: "Div A", academicYear: "2026–27" } // duplicate same-year primary
    ];

    const res = reconcileTimetable(storeTt, primTt, { knownYears: years });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 1);
    assert.strictEqual(res.counts.YEAR_CONFLICT, 1);
    assert.strictEqual(res.counts.CONFIGURATION_MISMATCH, 1);
    assert.strictEqual(res.counts.EMBEDDED_ONLY, 1);
    assert.strictEqual(res.counts.PRIMARY_ONLY, 2); // g1h (2025-26) + g4 (4th Sem Div B)
    assert.strictEqual(res.counts.DUPLICATE_IN_PRIMARY, 1);
    assert.strictEqual(res.referenceIntegrity.verifiedCount, 5); // g1, g1h, g2, g3, g4
  });

  // 23. Critical B — Malformed timetable grids & legacy coexistence
  runTest("23. Malformed timetable grids fail safely without inventing IDs while preserving legacy slot compatibility", () => {
    const storeTt = [
      { semester: "1st Semester", division: "Div A", days: [], timeSlots: ["09:00"], academicYear: "2026–27" }, // empty days -> MISSING_IDENTIFIER
      { semester: "1st Semester", division: "Div B", days: ["Mon"], timeSlots: ["09:00"], cells: [{ dayIndex: 5, slotIndex: 0, subject: "DBMS" }], academicYear: "2026–27" }, // bad cell bounds -> AMBIGUOUS_IDENTIFIER
      { semester: "2nd Semester", division: "Div A", day: "Monday", time: "09:00 - 10:00", academicYear: "2026–27" }
    ];
    const primTt = [
      { _id: "lt1", semester: "2nd Semester", division: "Div A", day: "Monday", time: "09:00 - 10:00", academicYear: "2026–27" },
      { _id: "lt2", semester: "2nd Semester", division: "Div A", day: "Friday", time: "11:00 - 12:00", academicYear: "2026–27" },
      { _id: "bad_p", semester: "1st Semester", division: "Div A", days: "not-an-array", timeSlots: ["09:00"], academicYear: "2026–27" }
    ];
    const res = reconcileTimetable(storeTt, primTt);
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 2); // empty days store + bad_p primary
    assert.strictEqual(res.counts.AMBIGUOUS_IDENTIFIER, 1); // out-of-bounds cell index
    assert.strictEqual(res.counts.HEURISTIC_MATCH, 1); // Monday legacy slot
    assert.strictEqual(res.counts.PRIMARY_ONLY, 1); // Friday primary-only legacy slot
  });

  // 24. Critical C — Marks YEAR_CONFLICT across academic years, admissionYear non-substitution, duplicates & ambiguous markId
  runTest("24. Marks classifies same student+subject cross-year mismatch as YEAR_CONFLICT and rejects admissionYear substitution & conflicting markId", () => {
    const years = [
      { _id: "65f000000000000000000001", yearCode: "2025–26", status: "completed" },
      { _id: "65f000000000000000000002", yearCode: "2026–27", status: "active" }
    ];
    const storeStudents = {
      stu_a: {
        admissionYear: "2024–25", // must NEVER count as academicYear
        marks: {
          dbms: { academicYear: "2025–26" }, // conflicts with primary 2026–27
          java: { academicYear: "2026-27" }, // hyphen matches en-dash 2026–27
          Python: { academicYear: "2026–27" },
          python: { academicYear: "2026–27" } // duplicate case-folded subject in store
        }
      }
    };
    const primUsers = [
      { _id: "u1", role: "student", username: "stu_a", usernameLower: "stu_a", academicYear: "2026–27" }
    ];
    const primMarks = [
      { _id: "m1", markId: "2026–27_stu_a_dbms", studentUsername: "stu_a", subject: "dbms", academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "m2", markId: "2026–27_stu_a_java", studentUsername: "stu_a", subject: "java", academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "m3", markId: "2026–27_stu_a_python", studentUsername: "stu_a", subject: "python", academicYear: "2026–27", academicYearId: "65f000000000000000000002" },
      { _id: "m4", markId: "2025–26_other_student_ai", studentUsername: "stu_a", subject: "ai", academicYear: "2026–27" }, // conflicting markId components -> AMBIGUOUS_IDENTIFIER
      { _id: "m5a", markId: "2026–27_stu_a_cn", studentUsername: "stu_a", subject: "cn", academicYear: "2026–27" },
      { _id: "m5b", markId: "2026–27_stu_a_cn", studentUsername: "stu_a", subject: "cn", academicYear: "2026–27" } // duplicate in primary
    ];

    const res = reconcileStudentsAndMarks(storeStudents, primUsers, primMarks, { knownYears: years });
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 2); // java + python
    assert.strictEqual(res.counts.YEAR_CONFLICT, 2); // stu_a user missing academicYear (only admissionYear) + dbms cross-year conflict
    assert.strictEqual(res.counts.EMBEDDED_ONLY, 0); // dbms must NOT report EMBEDDED_ONLY
    assert.strictEqual(res.counts.PRIMARY_ONLY, 0); // dbms must NOT report PRIMARY_ONLY
    assert.strictEqual(res.counts.DUPLICATE_IN_STORE, 1); // Python/python
    assert.strictEqual(res.counts.DUPLICATE_IN_PRIMARY, 1); // m5a/m5b
    assert.strictEqual(res.counts.AMBIGUOUS_IDENTIFIER, 1); // m4 conflicting markId
    assert.strictEqual(res.referenceIntegrity.verifiedCount, 3);
  });

  // 25. Critical D — academicYearId reference integrity across all 6 collections + null schema defaults + unverifiable vs conflict separation
  await runAsyncTest("25. Verifies academicYearId across all 6 collections, respects null defaults, and separates unverifiable refs from confirmed conflicts", async () => {
    const y2025 = "65f000000000000000000001";
    const y2026 = "65f000000000000000000002";
    const yUnknown = "65f000000000000000000999";
    const years = [
      { _id: y2025, yearCode: "2025–26", status: "completed" },
      { _id: y2026, yearCode: "2026–27", status: "active" }
    ];

    // All 6 collections verified cleanly with matching 24-hex ObjectId
    const validModels = makeCleanModels({
      academicYears: makeBoundedMock(years),
      users: makeBoundedMock([{ _id: "u1", role: "student", username: "s1", usernameLower: "s1", academicYear: "2026–27" }]),
      attendance: makeBoundedMock([{ _id: "65f000000000000000000101", attendanceId: "att1", academicYear: "2026–27", academicYearId: y2026 }]),
      marks: makeBoundedMock([{ _id: "65f000000000000000000102", markId: "2026–27_s1_java", studentUsername: "s1", subject: "java", academicYear: "2026–27", academicYearId: y2026 }]),
      assignments: makeBoundedMock([{ _id: "65f000000000000000000103", assignmentId: "asgn1_s1", id: "asgn1", student: "s1", academicYear: "2026–27", academicYearId: y2026 }]),
      notes: makeBoundedMock([{ _id: "65f000000000000000000104", noteId: "note1", academicYear: "2026–27", academicYearId: y2026 }]),
      notices: makeBoundedMock([{ _id: "65f000000000000000000105", noticeId: "notice1", academicYear: "2026–27", academicYearId: y2026 }]),
      timetables: makeBoundedMock([{ _id: "65f000000000000000000106", semester: "1st Semester", division: "Div A", days: ["Mon"], timeSlots: ["09:00"], cells: [], academicYear: "2026–27", academicYearId: y2026 }]),
      academicStores: makeBoundedMock([{
        _id: "store_1",
        storeKey: "default_academic_store",
        activeAcademicYear: "2026–27",
        dailyAttendance: [{ attendanceId: "att1", academicYear: "2026–27" }],
        assignments: [{ id: "asgn1", student: "s1", academicYear: "2026–27" }],
        notes: [{ noteId: "note1", academicYear: "2026–27" }],
        notices: [{ noticeId: "notice1", academicYear: "2026–27" }],
        timetable: [{ semester: "1st Semester", division: "Div A", days: ["Mon"], timeSlots: ["09:00"], cells: [], academicYear: "2026–27" }],
        students: { s1: { academicYear: "2026–27", marks: { java: { academicYear: "2026–27" } } } }
      }])
    });

    const okReport = await auditAcademicStoreConsistency({ models: validModels });
    assert.strictEqual(okReport.success, true);
    assert.strictEqual(okReport.summary.referenceIntegrity.verifiedCount, 6);
    assert.strictEqual(okReport.summary.referenceIntegrity.conflictCount, 0);
    assert.strictEqual(okReport.summary.referenceIntegrity.unverifiableCount, 0);

    // Malformed ("" / invalid oid), unresolved (yUnknown), null (schema default), and confirmed conflict (y2025 vs "2026–27")
    const mixedNotes = reconcileNotes(
      [
        { noteId: "n_null", academicYear: "2026–27" },
        { noteId: "n_bad", academicYear: "2026–27" },
        { noteId: "n_unres", academicYear: "2026–27" },
        { noteId: "n_conf", academicYear: "2026–27" }
      ],
      [
        { _id: "1", noteId: "n_null", academicYear: "2026–27", academicYearId: null },
        { _id: "2", noteId: "n_bad", academicYear: "2026–27", academicYearId: "not-a-hex-oid" },
        { _id: "3", noteId: "n_unres", academicYear: "2026–27", academicYearId: yUnknown },
        { _id: "4", noteId: "n_conf", academicYear: "2026–27", academicYearId: y2025 }
      ],
      { knownYears: years }
    );
    assert.strictEqual(mixedNotes.counts.SYNCHRONIZED_MATCH, 1); // ONLY n_null (schema default)
    assert.strictEqual(mixedNotes.counts.UNVERIFIABLE_REFERENCE, 2); // n_bad + n_unres
    assert.strictEqual(mixedNotes.counts.YEAR_CONFLICT, 1); // ONLY n_conf
    assert.strictEqual(mixedNotes.referenceIntegrity.missingReferenceCount, 1);
    assert.strictEqual(mixedNotes.referenceIntegrity.malformedReferenceCount, 1);
    assert.strictEqual(mixedNotes.referenceIntegrity.unresolvedReferenceCount, 1);
    assert.strictEqual(mixedNotes.referenceIntegrity.conflictCount, 1);
  });

  // 26. Critical E — Strict academicYear syntax validation (identical malformed != SYNCHRONIZED_MATCH)
  runTest("26. Strict academicYear syntax rejects identical malformed strings in activeAcademicYear, mirrors, and all domains while normalizing hyphen/en-dash/4-digit years", () => {
    assert.strictEqual(isValidAcademicYearSyntax("2026–27"), true);
    assert.strictEqual(isValidAcademicYearSyntax("2026-2027"), true);
    assert.strictEqual(normalizeAcademicYearCode("2026-2027"), "2026–27");
    assert.strictEqual(isValidAcademicYearSyntax("2026/27"), false);
    assert.strictEqual(isValidAcademicYearSyntax("2025-026"), false); // 3-digit suffix rejected
    assert.strictEqual(isValidAcademicYearSyntax("2025–28"), false); // non-consecutive rejected
    assert.strictEqual(areEquivalentYearCodes("2026/27", "2026/27"), false);
    assert.strictEqual(areEquivalentYearCodes("2026-27", "2026–27"), true);

    // Config activeAcademicYear validation
    const badCfg = reconcileConfiguration(
      { activeAcademicYear: "2026/27", academicYears: [] },
      [{ _id: "y1", yearCode: "2026/27", status: "active" }]
    );
    assert.strictEqual(badCfg.status, RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH);
    assert.strictEqual(badCfg.counts.SYNCHRONIZED_MATCH, 0);

    // Identical malformed record strings must NOT become SYNCHRONIZED_MATCH
    const badNotices = reconcileNotices(
      [
        { noticeId: "nt_bad", academicYear: "2026/27" },
        { noticeId: "nt_norm", academicYear: "2026-2027" },
        { noticeId: "nt_empty", academicYear: "" },
        { noticeId: "nt_conf", academicYear: "2025–26" }
      ],
      [
        { _id: "1", noticeId: "nt_bad", academicYear: "2026/27" },
        { _id: "2", noticeId: "nt_norm", academicYear: "2026–27" },
        { _id: "3", noticeId: "nt_empty", academicYear: null },
        { _id: "4", noticeId: "nt_conf", academicYear: "2026–27" }
      ]
    );
    assert.strictEqual(badNotices.counts.SYNCHRONIZED_MATCH, 1); // nt_norm ONLY
    assert.strictEqual(badNotices.counts.UNVERSIONED, 1); // nt_empty
    assert.strictEqual(badNotices.counts.YEAR_CONFLICT, 2); // nt_bad + nt_conf
  });

  // 27. Assignment primary-vs-store identity & broadcast student: "all"
  runTest("27. Assignments enforce primary assignmentId requirement and match broadcast student:'all' without merging individual students", () => {
    const storeAsgn = [
      { id: "asgn_all", student: "all", academicYear: "2026–27" },
      { id: "asgn_stu", student: "alice_bca", academicYear: "2026–27" }
    ];
    const primAsgn = [
      { _id: "p1", assignmentId: "asgn_all", id: "asgn_all", student: "all", academicYear: "2026–27" },
      { _id: "p2", id: "asgn_no_aid", student: "bob_bca", academicYear: "2026–27" } // missing assignmentId in primary
    ];
    const res = reconcileAssignments(storeAsgn, primAsgn);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 1); // broadcast asgn_all matched
    assert.strictEqual(res.counts.EMBEDDED_ONLY, 1); // asgn_stu did not falsely match asgn_all
    assert.strictEqual(res.counts.MISSING_IDENTIFIER, 1); // primary p2 missing assignmentId
  });

  // 28. Daily attendance composite canonical subject alias matching
  runTest("28. Daily attendance composite fallback normalizes canonical subject aliases safely", () => {
    const res = reconcileDailyAttendance(
      [{ subject: "cprog", division: "Div A", semester: "1st Semester", isoDate: "2026-08-10", academicYear: "2026–27" }],
      [{ _id: "p1", attendanceId: "att_alias_1", subject: "C Programming", division: "Div A", semester: "1st Semester", isoDate: "2026-08-10", academicYear: "2026–27" }]
    );
    assert.strictEqual(res.counts.HEURISTIC_MATCH, 1);
    assert.strictEqual(res.counts.SYNCHRONIZED_MATCH, 0);
    assert.strictEqual(res.counts.PRIMARY_ONLY, 0);
  });

  // 29. Privacy ingestion stripping for AcademicStore.students
  runTest("29. sanitizeStudentMapAtIngestion strips student PII, scores, and attendance statuses at boundary", () => {
    const raw = {
      alice_bca: {
        name: "Alice Sensitive",
        email: "alice@example.edu",
        academicYear: "2026–27",
        attendance: { python: { taken: 20, attended: 18 } },
        marks: {
          python: { internal1: 18, internal2: 19, assignment: 10, total: 47, grade: "A+", academicYear: "2026–27" }
        }
      }
    };
    const sanitized = sanitizeStudentMapAtIngestion(raw, 100);
    assert.strictEqual(sanitized.ok, true);
    const json = JSON.stringify(sanitized.sanitizedMap);
    for (const secret of ["Alice Sensitive", "alice@example.edu", "taken", "internal1", "47", "A+"]) {
      assert.ok(!json.includes(secret), `Sanitized student map must omit ${secret}`);
    }
    assert.strictEqual(sanitized.sanitizedMap.alice_bca.academicYear, "2026–27");
    assert.strictEqual(sanitized.sanitizedMap.alice_bca.marks.python.academicYear, "2026–27");
  });

  // 30. Singleton single-query check, missing AcademicStore model, and MULTIPLE_STORES
  await runAsyncTest("30. AcademicStore singleton avoids redundant second query and fails closed on MISSING_MODEL or MULTIPLE_STORES", async () => {
    let storeQueryCount = 0;
    const oneStoreModel = makeCleanModels({
      academicStores: makeBoundedMock([{ _id: "s1", storeKey: "default_academic_store", activeAcademicYear: "2026–27" }], {
        onQuery: () => { storeQueryCount++; }
      })
    });
    const okRes = await auditAcademicStoreConsistency({ models: oneStoreModel });
    assert.strictEqual(okRes.success, true);
    assert.strictEqual(storeQueryCount, 1, "Singleton AcademicStore scan must run in 1 query without a redundant second pagination call");

    const missingStoreModel = makeCleanModels();
    delete missingStoreModel.academicStores;
    const missingRes = await auditAcademicStoreConsistency({ models: missingStoreModel });
    assert.strictEqual(missingRes.success, false);
    assert.ok(missingRes.errors.some(e => e.collection === "academicStores" && e.code === "MISSING_MODEL"));
    assert.strictEqual(missingRes.summary.domains.configuration.completed, false);
    assert.strictEqual(missingRes.summary.domains.notices.completed, false);

    const multiStoreModels = makeCleanModels({
      academicStores: makeBoundedMock([
        { _id: "s1", storeKey: "default_academic_store", activeAcademicYear: "2026–27" },
        { _id: "s2", storeKey: "dup_store", activeAcademicYear: "2025–26" }
      ]),
      notes: makeBoundedMock([{ _id: "n1", noteId: "note_1", academicYear: "2026–27" }])
    });
    const multiRes = await auditAcademicStoreConsistency({ models: multiStoreModels });
    assert.strictEqual(multiRes.success, false);
    assert.ok(multiRes.errors.some(e => e.code === "MULTIPLE_STORES"));
    assert.strictEqual(multiRes.summary.domains.notes.completed, false);
    assert.strictEqual(multiRes.summary.domains.notes.counts.PRIMARY_ONLY, 0);
  });

  // 31. Scanner limit validation, clamping, and embedded-array overflow across domains
  await runAsyncTest("31. Validates invalid scanner limits, clamps excessive limits, and fails closed on embedded array limits", async () => {
    for (const badLimits of [{ primaryBatchSize: 0 }, { maxEmbeddedArrayLength: -1 }, { maxStudentMapEntries: "10" }, { primaryBatchSize: NaN }, "bad"]) {
      const r = await auditAcademicStoreConsistency({ models: makeCleanModels(), limits: badLimits });
      assert.strictEqual(r.success, false);
      assert.strictEqual(r.errors[0].code, "INVALID_LIMITS");
      assert.strictEqual(r.summary.totalFindingsByStatus.SCAN_INCOMPLETE, 1);
    }

    const clamped = resolveScannerLimits({ primaryBatchSize: 9999, maxEmbeddedArrayLength: 99999, maxStudentMapEntries: 99999 });
    assert.strictEqual(clamped.ok, true);
    assert.strictEqual(clamped.clamped, true);
    assert.strictEqual(clamped.primaryBatchSize, DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize);
    assert.strictEqual(clamped.maxEmbeddedArrayLength, DEFAULT_SCAN_LIMITS.maxEmbeddedArrayLimit);
    assert.strictEqual(clamped.maxStudentMapEntries, DEFAULT_SCAN_LIMITS.maxStudentMapLimit);

    const overArr = [{ id: "1" }, { id: "2" }, { id: "3" }];
    for (const fn of [reconcileDailyAttendance, reconcileAssignments, reconcileNotes, reconcileNotices, reconcileTimetable]) {
      const out = fn(overArr, [], { maxEmbeddedArrayLength: 2 });
      assert.strictEqual(out.ok, false);
      assert.strictEqual(out.status, RECONCILIATION_STATUSES.SCAN_INCOMPLETE);
    }
    const overTomb = reconcileTombstones({ deletedAssignments: ["a", "b", "c"], deletedDailyAttendance: [] }, [], [], { maxEmbeddedArrayLength: 2 });
    assert.strictEqual(overTomb.ok, false);
    assert.strictEqual(overTomb.status, RECONCILIATION_STATUSES.SCAN_INCOMPLETE);
  });

  // 32. Keyset _id comparison safety and rejection of unsafe variable-length/mixed types
  await runAsyncTest("32. Keyset pagination safely compares numeric/ObjectId/fixed-length keys and rejects variable-length/mixed/unsupported _id types", async () => {
    assert.strictEqual(compareKeysetIds(2, 10).cmp, -1);
    assert.strictEqual(compareKeysetIds("65f000000000000000000001", "65f00000000000000000000a").cmp, -1);
    assert.strictEqual(compareKeysetIds("2", "10").ok, false);
    assert.strictEqual(compareKeysetIds("doc_2", "doc_10").ok, false);
    assert.strictEqual(compareKeysetIds(1, "1").ok, false);
    assert.strictEqual(compareKeysetIds({}, "a").ok, false);

    // Numeric _id multi-batch succeeds (2 < 10)
    const numericNotes = [
      { _id: 1, noteId: "n1", academicYear: "2026–27" },
      { _id: 2, noteId: "n2", academicYear: "2026–27" },
      { _id: 10, noteId: "n10", academicYear: "2026–27" }
    ];
    const numericMock = {
      find: (filter = {}) => {
        const api = {
          select: () => api,
          sort: () => api,
          limit: (n) => { api._n = n; return api; },
          lean: async () => {
            let list = numericNotes.slice().sort((a, b) => a._id - b._id);
            if (filter._id && filter._id.$gt !== undefined) list = list.filter(x => x._id > filter._id.$gt);
            return list.slice(0, api._n);
          }
        };
        return api;
      }
    };
    const numRes = await auditAcademicStoreConsistency({
      models: makeCleanModels({ notes: numericMock }),
      limits: { primaryBatchSize: 2 }
    });
    assert.strictEqual(numRes.success, true);
    assert.strictEqual(numRes.summary.domains.notes.counts.PRIMARY_ONLY, 3);

    // Unsafe pure numeric strings "2", "10" fail closed during pagination
    const unsafeStringRes = await auditAcademicStoreConsistency({
      models: makeCleanModels({
        notes: makeBoundedMock([
          { _id: "2", noteId: "n2", academicYear: "2026–27" },
          { _id: "10", noteId: "n10", academicYear: "2026–27" }
        ])
      }),
      limits: { primaryBatchSize: 1 }
    });
    assert.strictEqual(unsafeStringRes.success, false);
    assert.ok(unsafeStringRes.errors.some(e => e.collection === "notes" && e.code === "UNSUPPORTED_PAGINATION_KEY_TYPE"));
  });

  // 33. Live DB option blocks & zero write-method invocation verification
  await runAsyncTest("33. Blocks mongoUri, mongooseClient, and allowLiveDb and never invokes any model write/index methods", async () => {
    for (const opt of [{ mongoUri: "mongodb://127.0.0.1/test" }, { mongooseClient: {} }, { allowLiveDb: true }]) {
      let blocked = false;
      try {
        await auditAcademicStoreConsistency(opt);
      } catch (err) {
        blocked = err.message.includes("REAL_DB_CONNECTION_DISABLED");
      }
      assert.strictEqual(blocked, true, `Live DB option should be blocked: ${JSON.stringify(opt)}`);
    }

    let writeCalls = 0;
    const trapWrites = (mock) => {
      for (const m of ["save", "create", "insertMany", "updateOne", "updateMany", "deleteOne", "deleteMany", "bulkWrite", "findOneAndUpdate", "createIndex", "syncIndexes"]) {
        mock[m] = () => {
          writeCalls++;
          throw new Error(`FORBIDDEN_WRITE_${m}`);
        };
      }
      return mock;
    };
    const guardedModels = makeCleanModels();
    for (const k of Object.keys(guardedModels)) {
      trapWrites(guardedModels[k]);
    }
    const res = await auditAcademicStoreConsistency({ models: guardedModels });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.writesPerformed, 0);
    assert.strictEqual(writeCalls, 0);
  });

  // 34. Malformed non-object student marks map & assignments.title tombstone projection parity
  runTest("34. Detects non-object students[u].marks explicitly and projects assignments.title for tombstone parity", () => {
    assert.strictEqual(PRIMARY_PROJECTIONS.assignments.title, 1);
    assert.strictEqual(PRIMARY_PROJECTIONS.academicStores["assignments.title"], 1);

    const res = reconcileStudentsAndMarks(
      {
        stu_bad_marks: { academicYear: "2026–27", marks: "corrupt_string" },
        stu_arr_marks: { academicYear: "2026–27", marks: ["array_invalid"] }
      },
      [
        { _id: "u1", role: "student", username: "stu_bad_marks", usernameLower: "stu_bad_marks", academicYear: "2026–27" },
        { _id: "u2", role: "student", username: "stu_arr_marks", usernameLower: "stu_arr_marks", academicYear: "2026–27" }
      ],
      []
    );
    assert.strictEqual(res.counts.AMBIGUOUS_IDENTIFIER, 2);
    assert.strictEqual(res.findings.filter(f => f.code === "MALFORMED_STUDENT_MARKS_MAP").length, 2);

    const tombRes = reconcileTombstones(
      { deletedAssignments: ["alice___Lab 1"], deletedDailyAttendance: [], assignments: [], dailyAttendance: [] },
      [{ assignmentId: "a_p", id: "other_id", student: "alice", title: "Lab 1", academicYear: "2026–27" }],
      []
    );
    assert.strictEqual(tombRes.counts.CONFIGURATION_MISMATCH, 1);
    assert.strictEqual(tombRes.findings[0].stillInPrimary, true);
  });

  console.log("\n====================================================================");
  console.log(`ACADEMICSTORE CONSISTENCY TESTS COMPLETED: ${passed} PASSED, ${failed} FAILED`);
  console.log("====================================================================\n");

  if (failed > 0) process.exit(1);
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch(err => {
      console.error("Test suite error:", err);
      process.exit(1);
    });
}
