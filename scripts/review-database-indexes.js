// scripts/review-database-indexes.js
// PRA-2-B: Safe Explicit Offline DBA Index-Review & Duplicate-Key Precheck Tool
//
// POLICY:
// - Strictly READ-ONLY by default (never drops, creates, or modifies any MongoDB index).
// - Never calls destructive syncIndexes().
// - Requires explicit confirmation flags (--apply --confirm "APPLY APPROVED INDEXES")
//   plus --allow-atlas if connecting to mongodb+srv://, and still NEVER drops existing indexes.
// - Designed for DBA offline inspection of existing indexes, missing critical indexes,
//   out-of-schema legacy indexes, and duplicate-data conflicts BEFORE any manual index change.

const mongoose = require("mongoose");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AuthSession = require("../models/AuthSession");
const AcademicStore = require("../models/AcademicStore");
const Attendance = require("../models/Attendance");
const Timetable = require("../models/Timetable");
const Mark = require("../models/Mark");
const StudentAdvancementRequest = require("../models/StudentAdvancementRequest");
const ProgressionBatch = require("../models/ProgressionBatch");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const Syllabus = require("../models/Syllabus");
const PushSubscription = require("../models/PushSubscription");
const Assignment = require("../models/Assignment");
const Note = require("../models/Note");
const Notice = require("../models/Notice");

const ALL_MODELS = [
  { name: "User", model: User },
  { name: "AcademicYear", model: AcademicYear },
  { name: "AuthSession", model: AuthSession, requiredIndexes: [{ key: { userId: 1, expiresAt: 1 } }] },
  { name: "AcademicStore", model: AcademicStore },
  { name: "Attendance", model: Attendance },
  { name: "Timetable", model: Timetable },
  { name: "Mark", model: Mark },
  { name: "StudentAdvancementRequest", model: StudentAdvancementRequest },
  { name: "ProgressionBatch", model: ProgressionBatch },
  { name: "StudentLifecycleLedger", model: StudentLifecycleLedger },
  { name: "Syllabus", model: Syllabus },
  { name: "PushSubscription", model: PushSubscription },
  { name: "Assignment", model: Assignment },
  { name: "Note", model: Note },
  { name: "Notice", model: Notice }
];

function canonicalKey(keyObj) {
  if (!keyObj || typeof keyObj !== "object") return "";
  return JSON.stringify(Object.entries(keyObj).map(([k, v]) => [k, v]));
}

function getSchemaDeclaredIndexes(Model) {
  const declared = [];
  const seen = new Set();

  if (Model.schema && typeof Model.schema.eachPath === "function") {
    Model.schema.eachPath((pathname, schemaType) => {
      if (schemaType && schemaType.options && schemaType.options.unique) {
        const key = { [pathname]: 1 };
        const sig = `${canonicalKey(key)}|1||`;
        if (!seen.has(sig)) {
          seen.add(sig);
          declared.push({ key, unique: true, partialFilterExpression: null, expireAfterSeconds: null });
        }
      }
    });
  }
  if (Model.schema && typeof Model.schema.indexes === "function") {
    for (const [key, opts] of Model.schema.indexes()) {
      const unique = Boolean(opts && opts.unique);
      const partial = opts && opts.partialFilterExpression ? opts.partialFilterExpression : null;
      const expireAfterSeconds = (opts && typeof opts.expireAfterSeconds === "number") ? opts.expireAfterSeconds : null;
      const sig = `${canonicalKey(key)}|${unique ? "1" : "0"}|${partial ? JSON.stringify(partial) : ""}|${expireAfterSeconds === null ? "" : expireAfterSeconds}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        declared.push({ key, unique, partialFilterExpression: partial, expireAfterSeconds });
      }
    }
  }
  return declared;
}

async function runReadOnlyIndexReview(conn = mongoose.connection) {
  const summary = {
    mode: "read_only_inspection",
    collections: [],
    duplicateChecks: {},
    missingCriticalCount: 0,
    outOfSchemaCount: 0,
    hasDuplicateCollisions: false
  };

  for (const target of ALL_MODELS) {
    const colSummary = {
      name: target.name,
      collectionName: target.model.collection.collectionName,
      liveIndexes: [],
      missingDeclaredIndexes: [],
      outOfSchemaIndexes: [],
      error: null
    };

    try {
      const col = conn.db.collection(target.model.collection.collectionName);
      const liveIndexes = await col.listIndexes().toArray();
      colSummary.liveIndexes = liveIndexes.map(idx => ({
        name: idx.name,
        key: idx.key,
        unique: Boolean(idx.unique),
        partialFilterExpression: idx.partialFilterExpression || null,
        expireAfterSeconds: typeof idx.expireAfterSeconds === "number" ? idx.expireAfterSeconds : null
      }));

      const declared = getSchemaDeclaredIndexes(target.model);
      const explicitRequired = Array.isArray(target.requiredIndexes) ? target.requiredIndexes : [];
      for (const exp of declared) {
        const expSig = canonicalKey(exp.key);
        const isExplicit = explicitRequired.some(reqIdx => canonicalKey(reqIdx.key) === expSig);
        const found = liveIndexes.find(live => {
          if (canonicalKey(live.key) !== expSig) return false;
          if (exp.unique && !live.unique) return false;
          if (exp.partialFilterExpression && !live.partialFilterExpression) return false;
          if (exp.expireAfterSeconds !== null && live.expireAfterSeconds !== exp.expireAfterSeconds) return false;
          return true;
        });
        if (!found) {
          colSummary.missingDeclaredIndexes.push(exp);
          if (exp.unique || exp.partialFilterExpression || exp.expireAfterSeconds !== null || isExplicit) {
            summary.missingCriticalCount++;
          }
        }
      }

      const declaredSigs = new Set([
        canonicalKey({ _id: 1 }),
        ...declared.map(d => canonicalKey(d.key))
      ]);
      for (const live of liveIndexes) {
        if (!declaredSigs.has(canonicalKey(live.key))) {
          colSummary.outOfSchemaIndexes.push({ name: live.name, key: live.key, unique: Boolean(live.unique) });
          summary.outOfSchemaCount++;
        }
      }
    } catch (err) {
      colSummary.error = err.message || String(err);
    }
    summary.collections.push(colSummary);
  }

  // Read-only duplicate checks before any DBA index build could ever be authorized
  const [userColls, activeYearCount, markDupes, syllabusDupes] = await Promise.all([
    User.aggregate([
      { $group: { _id: { $toLower: "$username" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]),
    AcademicYear.countDocuments({ status: "active" }),
    Mark.aggregate([
      { $match: { academicYear: { $type: "string", $gt: "" } } },
      { $group: { _id: { academicYear: "$academicYear", studentUsername: "$studentUsername", subject: "$subject" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]),
    Syllabus.aggregate([
      { $group: { _id: { academicYear: "$academicYear", yearLevel: "$yearLevel" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ])
  ]);

  summary.duplicateChecks = {
    usernameCaseCollisions: userColls.length,
    activeAcademicYearCount: activeYearCount,
    duplicateYearMarks: markDupes.length,
    duplicateYearSyllabi: syllabusDupes.length
  };
  summary.hasDuplicateCollisions =
    userColls.length > 0 || activeYearCount > 1 || markDupes.length > 0 || syllabusDupes.length > 0;

  return summary;
}

async function applyMissingIndexesSafely(reviewReport) {
  if (reviewReport.hasDuplicateCollisions) {
    throw new Error("ABORTED: Duplicate data collisions detected; resolve duplicate records before creating unique indexes.");
  }
  const created = [];
  for (const target of ALL_MODELS) {
    const colReport = reviewReport.collections.find(c => c.name === target.name);
    if (!colReport || !colReport.missingDeclaredIndexes.length) continue;
    // Non-destructive createIndexes only: NEVER calls syncIndexes() or drops any existing index.
    await target.model.createIndexes();
    created.push(target.name);
  }
  return created;
}

async function main() {
  const args = process.argv.slice(2);
  const applyRequested = args.includes("--apply");
  const confirmIdx = args.indexOf("--confirm");
  const confirmVal = confirmIdx >= 0 ? args[confirmIdx + 1] : "";
  const allowAtlas = args.includes("--allow-atlas");
  const uriFlagIdx = args.indexOf("--uri");
  const targetUri = (uriFlagIdx >= 0 && args[uriFlagIdx + 1]) ? args[uriFlagIdx + 1] : process.env.TEST_MONGODB_URI;

  if (!targetUri) {
    console.error("Usage: node scripts/review-database-indexes.js --uri <local-mongodb-uri> [--apply --confirm \"APPLY APPROVED INDEXES\"]");
    console.error("Safety: Refuses implicit .env connection. Provide explicit --uri (and --allow-atlas for SRV).");
    process.exit(1);
  }
  if (/mongodb\+srv:/i.test(targetUri) && !allowAtlas) {
    console.error("REFUSED: Atlas SRV URI requires explicit --allow-atlas authorization.");
    process.exit(1);
  }
  if (applyRequested && confirmVal !== "APPLY APPROVED INDEXES") {
    console.error("REFUSED: --apply requires exact confirmation flag: --confirm \"APPLY APPROVED INDEXES\"");
    process.exit(1);
  }

  await mongoose.connect(targetUri, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000
  });

  try {
    const report = await runReadOnlyIndexReview(mongoose.connection);
    console.log(JSON.stringify(report, null, 2));
    if (applyRequested) {
      const updated = await applyMissingIndexesSafely(report);
      console.log("Non-destructive createIndexes completed for:", updated);
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error("Index review error:", err.message || err);
    process.exit(1);
  });
}

module.exports = {
  ALL_MODELS,
  runReadOnlyIndexReview,
  applyMissingIndexesSafely,
  getSchemaDeclaredIndexes
};
