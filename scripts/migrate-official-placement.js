// scripts/migrate-official-placement.js
// Round 4B Controlled Legacy Student Placement Backfill & Classification Engine.
//
// Safety Guarantees:
// - Defaults strictly to --dry-run (read-only). Live DB writes require --apply.
// - Never connects automatically to production MongoDB Atlas (requires explicit --uri or TEST_MONGODB_URI).
// - Never overwrites an already-verified officialPlacement.
// - Never fabricates admissionYear, academicYear, courseYear, semester, or division.
// - Never silently promotes unverified legacy fields into verified officialPlacement.
// - Never modifies academic records (Attendance, Mark, Assignment, Note, Notice, Timetable, AcademicStore).

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");

const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const {
  normalizePlacementTuple,
  normalizeOfficialPlacement,
  hasVerifiedOfficialPlacement
} = require("../services/placementService");

const YEAR_CODE_REGEX = /^(\d{4})([–-])(\d{2,4})$/;

function isValidDynamicYearCode(rawYear) {
  if (typeof rawYear !== "string") return false;
  const trimmed = rawYear.trim();
  const match = trimmed.match(YEAR_CODE_REGEX);
  if (!match) return false;
  const startYear = parseInt(match[1], 10);
  const endToken = match[3];
  const endYear = endToken.length === 4
    ? parseInt(endToken, 10)
    : (Math.floor(startYear / 100) * 100 + parseInt(endToken, 10));
  return startYear >= 1900 && startYear <= 2200 && endYear - startYear === 1;
}

function classifyLegacyStudents(students, options = {}) {
  const verifiedEvidenceMap = options.verifiedEvidenceMap instanceof Map
    ? options.verifiedEvidenceMap
    : new Map();
  const knownYearCodes = options.knownYearCodes instanceof Set
    ? options.knownYearCodes
    : null;
  const permittedDivisionsByYear = options.permittedDivisionsByYear || null;

  const summary = {
    totalStudents: students.length,
    alreadyVerifiedCount: 0,
    alreadyClassifiedUnverifiedCount: 0,
    verifiedBackfillCount: 0,
    unverifiedLegacyCount: 0,
    conflictingCount: 0,
    missingPlacementCount: 0,
    invalidPlacementCount: 0,
    duplicateUsernameCount: 0,
    operations: [],
    classifications: []
  };

  // Detect case-insensitive username duplicates across input set
  const seenLower = new Map();
  const duplicateLower = new Set();
  for (const s of students) {
    const uLower = String(s?.username || "").trim().toLowerCase();
    if (!uLower) continue;
    if (seenLower.has(uLower)) duplicateLower.add(uLower);
    seenLower.set(uLower, true);
  }
  summary.duplicateUsernameCount = duplicateLower.size;

  for (const s of students) {
    const uName = String(s?.username || "").trim();
    const uLower = uName.toLowerCase();
    const editable = normalizePlacementTuple(s);
    const official = normalizeOfficialPlacement(s);
    const hasVerified = hasVerifiedOfficialPlacement(s);
    const curState = String(s?.placementState || "").trim().toLowerCase();
    const admYear = String(s?.admissionYear || "").trim();

    if (duplicateLower.has(uLower)) {
      summary.conflictingCount += 1;
      summary.classifications.push({
        id: s?.id || String(s?._id || ""),
        username: uName || "(unknown)",
        category: "conflicting",
        reason: "Duplicate case-insensitive student username detected."
      });
      continue;
    }

    // 1. Existing verified officialPlacement is NEVER overwritten
    if (hasVerified) {
      const differsFromEditable = (
        editable.courseYear !== official.courseYear ||
        editable.semester !== official.semester ||
        editable.division !== official.division ||
        editable.academicYear !== official.academicYear
      );
      if (differsFromEditable || curState === "student_modified_pending_review") {
        summary.conflictingCount += 1;
        summary.classifications.push({
          id: s?.id || String(s?._id || ""),
          username: uName,
          category: "conflicting",
          reason: "Verified official placement differs from student-editable fields (preserving verified officialPlacement)."
        });
      } else {
        summary.alreadyVerifiedCount += 1;
        summary.classifications.push({
          id: s?.id || String(s?._id || ""),
          username: uName,
          category: "already_verified",
          reason: `Already verified (${official.source}).`
        });
      }
      continue;
    }

    // 2. Check missing fields (never fabricate)
    if (!editable.courseYear || !editable.semester || !editable.division || !editable.academicYear) {
      summary.missingPlacementCount += 1;
      const needsWrite = curState !== "legacy_verification_required" || official.source !== "legacy_unverified";
      if (!needsWrite) summary.alreadyClassifiedUnverifiedCount += 1;
      const rec = {
        id: s?.id || String(s?._id || ""),
        _id: s?._id || null,
        __v: typeof s?.__v === "number" ? s.__v : 0,
        username: uName,
        category: "missing_placement",
        reason: "One or more required placement fields (courseYear, semester, division, academicYear) are missing.",
        targetState: "legacy_verification_required",
        targetSource: "legacy_unverified",
        needsWrite
      };
      summary.classifications.push(rec);
      if (needsWrite) summary.operations.push(rec);
      continue;
    }

    // 3. Structural validation (BCA year/sem, academicYear syntax, known divisions/years if supplied)
    const bcaCheck = User.validateBcaPlacement(editable.courseYear, editable.semester);
    const validYearFmt = isValidDynamicYearCode(editable.academicYear) &&
      (!knownYearCodes || knownYearCodes.has(editable.academicYear));
    const validAdmPair = !admYear || isValidDynamicYearCode(admYear);
    const divAllowed = !permittedDivisionsByYear || !Array.isArray(permittedDivisionsByYear[editable.courseYear])
      ? true
      : permittedDivisionsByYear[editable.courseYear].some(d => d.toLowerCase() === editable.division.toLowerCase());

    if (!bcaCheck.valid || !validYearFmt || !validAdmPair || !divAllowed) {
      summary.invalidPlacementCount += 1;
      const needsWrite = curState !== "legacy_verification_required" || official.source !== "legacy_unverified";
      if (!needsWrite) summary.alreadyClassifiedUnverifiedCount += 1;
      const reasons = [];
      if (!bcaCheck.valid) reasons.push(bcaCheck.message);
      if (!validYearFmt) reasons.push(`Invalid/unknown academicYear '${editable.academicYear}'.`);
      if (!validAdmPair) reasons.push(`Malformed admissionYear '${admYear}'.`);
      if (!divAllowed) reasons.push(`Unrecognized division '${editable.division}' for ${editable.courseYear}.`);
      const rec = {
        id: s?.id || String(s?._id || ""),
        _id: s?._id || null,
        __v: typeof s?.__v === "number" ? s.__v : 0,
        username: uName,
        category: "invalid_placement",
        reason: reasons.join(" "),
        targetState: "legacy_verification_required",
        targetSource: "legacy_unverified",
        needsWrite
      };
      summary.classifications.push(rec);
      if (needsWrite) summary.operations.push(rec);
      continue;
    }

    // 4. Explicit conflict detection (e.g. partial officialPlacement or 1st Year cohort mismatch)
    const hasPartialOfficial = Boolean(
      official.courseYear || official.semester || official.division || official.academicYear
    );
    const yearIntakeMismatch = bcaCheck.courseYear === "1st Year" && admYear && admYear !== editable.academicYear;
    if (hasPartialOfficial || yearIntakeMismatch || curState === "student_modified_pending_review") {
      summary.conflictingCount += 1;
      const needsWrite = curState !== "legacy_verification_required" || official.source !== "legacy_unverified";
      if (!needsWrite) summary.alreadyClassifiedUnverifiedCount += 1;
      const rec = {
        id: s?.id || String(s?._id || ""),
        _id: s?._id || null,
        __v: typeof s?.__v === "number" ? s.__v : 0,
        username: uName,
        category: "conflicting",
        reason: yearIntakeMismatch
          ? `1st Year operational academicYear '${editable.academicYear}' conflicts with admissionYear '${admYear}'.`
          : (hasPartialOfficial ? "Incomplete/conflicting officialPlacement metadata present." : "Student placement marked pending review without verified baseline."),
        targetState: "legacy_verification_required",
        targetSource: "legacy_unverified",
        needsWrite
      };
      summary.classifications.push(rec);
      if (needsWrite) summary.operations.push(rec);
      continue;
    }

    // 5. Explicit verified institutional evidence vs unverified legacy fields
    const evidence = verifiedEvidenceMap.get(uLower);
    if (
      evidence &&
      evidence.courseYear === bcaCheck.courseYear &&
      evidence.semester === bcaCheck.semester &&
      evidence.division === editable.division &&
      evidence.academicYear === editable.academicYear
    ) {
      summary.verifiedBackfillCount += 1;
      const rec = {
        id: s?.id || String(s?._id || ""),
        _id: s?._id || null,
        __v: typeof s?.__v === "number" ? s.__v : 0,
        username: uName,
        category: "verified_backfill",
        reason: "Corroborated by authorized institutional verification evidence.",
        targetState: "aligned",
        targetSource: "legacy_backfill_verified",
        targetPlacement: {
          courseYear: bcaCheck.courseYear,
          semester: bcaCheck.semester,
          division: editable.division,
          academicYear: editable.academicYear
        },
        needsWrite: true
      };
      summary.classifications.push(rec);
      summary.operations.push(rec);
      continue;
    }

    // Default safe classification: NEVER silently promote unverified self-editable fields to verified
    summary.unverifiedLegacyCount += 1;
    const needsWrite = curState !== "legacy_verification_required" || official.source !== "legacy_unverified";
    if (!needsWrite) summary.alreadyClassifiedUnverifiedCount += 1;
    const rec = {
      id: s?.id || String(s?._id || ""),
      _id: s?._id || null,
      __v: typeof s?.__v === "number" ? s.__v : 0,
      username: uName,
      category: "unverified_legacy",
      reason: "Legacy student placement lacks institutional Head Admin verification; requires manual verification.",
      targetState: "legacy_verification_required",
      targetSource: "legacy_unverified",
      needsWrite
    };
    summary.classifications.push(rec);
    if (needsWrite) summary.operations.push(rec);
  }

  return summary;
}

async function runOfficialPlacementBackfill(options = {}) {
  const argv = Array.isArray(options.argv) ? options.argv : process.argv.slice(2);
  const isApply = options.apply !== undefined ? Boolean(options.apply) : argv.includes("--apply");
  const isConfirm = options.confirm !== undefined ? Boolean(options.confirm) : argv.includes("--confirm");
  const allowAtlas = options.allowAtlas !== undefined ? Boolean(options.allowAtlas) : argv.includes("--allow-atlas");
  const fileArgIdx = argv.indexOf("--file");
  const filePath = options.filePath || (fileArgIdx !== -1 ? argv[fileArgIdx + 1] : null);
  const uriArgIdx = argv.indexOf("--uri");
  const explicitUri = options.uri || (uriArgIdx !== -1 ? argv[uriArgIdx + 1] : null) || process.env.TEST_MONGODB_URI || null;
  const log = options.silent ? () => {} : console.log;

  const operationRef = options.operationRef || `backfill-${crypto.randomBytes(6).toString("hex")}`;
  const actorUsername = options.actorUsername || "cli:migrate-official-placement";

  log("==================================================================");
  log("CAMPUSSPHERE ROUND 4B — LEGACY OFFICIAL PLACEMENT BACKFILL");
  log(`MODE: ${isApply ? "LIVE EXECUTION (--apply)" : "DRY-RUN (default, read-only)"}`);
  log("==================================================================\n");

  let students = [];
  let knownYearCodes = null;
  let openedOwnConnection = false;

  if (filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Snapshot file not found: ${resolved}`);
    }
    const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
    const users = Array.isArray(raw) ? raw : (Array.isArray(raw.users) ? raw.users : []);
    students = users.filter(u => String(u?.role || "").trim().toLowerCase() === "student");
    log(`Loaded ${students.length} student record(s) from snapshot file: ${resolved}\n`);
  } else if (mongoose.connection.readyState === 1) {
    students = await User.find({ role: "student" }).lean();
    const yrs = await AcademicYear.find({}).select("yearCode").lean();
    if (yrs.length > 0) knownYearCodes = new Set(yrs.map(y => y.yearCode));
  } else if (explicitUri) {
    if (String(explicitUri).includes("mongodb+srv://") && !allowAtlas) {
      throw new Error("Refusing automatic connection to Atlas SRV URI without explicit --allow-atlas authorization.");
    }
    await mongoose.connect(explicitUri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
    openedOwnConnection = true;
    students = await User.find({ role: "student" }).lean();
    const yrs = await AcademicYear.find({}).select("yearCode").lean();
    if (yrs.length > 0) knownYearCodes = new Set(yrs.map(y => y.yearCode));
  } else {
    // Offline fallback exclusively reads local file snapshot; never auto-connects to Atlas
    const dbFile = path.resolve(__dirname, "../data/database.json");
    if (fs.existsSync(dbFile)) {
      const raw = JSON.parse(fs.readFileSync(dbFile, "utf8"));
      const users = Array.isArray(raw.users) ? raw.users : [];
      students = users.filter(u => String(u?.role || "").trim().toLowerCase() === "student");
      log(`Loaded ${students.length} student record(s) from offline local snapshot: ${dbFile}\n`);
    }
  }

  try {
    const summary = classifyLegacyStudents(students, {
      verifiedEvidenceMap: options.verifiedEvidenceMap,
      knownYearCodes: options.knownYearCodes || knownYearCodes,
      permittedDivisionsByYear: options.permittedDivisionsByYear
    });

    log(`Total students inspected              : ${summary.totalStudents}`);
    log(`Already verified (untouched)          : ${summary.alreadyVerifiedCount}`);
    log(`Verified backfill candidates          : ${summary.verifiedBackfillCount}`);
    log(`Unverified legacy (review required)   : ${summary.unverifiedLegacyCount}`);
    log(`Missing placement fields              : ${summary.missingPlacementCount}`);
    log(`Invalid placement data                : ${summary.invalidPlacementCount}`);
    log(`Conflicting placement/cohort data     : ${summary.conflictingCount}`);
    log(`Pending state writes on --apply       : ${summary.operations.length}`);

    if (!isApply) {
      log("\n[DRY-RUN COMPLETE] Zero database documents modified.");
      return {
        mode: "dry-run",
        applied: false,
        modifiedCount: 0,
        conflictSkippedCount: 0,
        ledgerEventsWritten: 0,
        summary
      };
    }

    if (filePath || mongoose.connection.readyState !== 1) {
      throw new Error("Live --apply execution requires an active MongoDB connection (not a static snapshot file).");
    }

    if (process.env.NODE_ENV === "production" && !isConfirm) {
      throw new Error("Refusing --apply in production without explicit --confirm flag.");
    }

    const now = new Date();
    let modifiedCount = 0;
    let conflictSkippedCount = 0;
    let ledgerEventsWritten = 0;

    for (const op of summary.operations) {
      if (!op.needsWrite || !op._id) continue;

      const casFilter = {
        _id: op._id,
        role: "student",
        __v: op.__v,
        "officialPlacement.source": { $nin: User.VERIFIED_OFFICIAL_PLACEMENT_SOURCES }
      };

      const nextOfficial = op.targetSource === "legacy_backfill_verified" && op.targetPlacement
        ? {
            courseYear: op.targetPlacement.courseYear,
            semester: op.targetPlacement.semester,
            division: op.targetPlacement.division,
            academicYear: op.targetPlacement.academicYear,
            updatedAt: now,
            updatedBy: actorUsername,
            source: "legacy_backfill_verified"
          }
        : {
            courseYear: "",
            semester: "",
            division: "",
            academicYear: "",
            updatedAt: now,
            updatedBy: actorUsername,
            source: "legacy_unverified"
          };

      const updated = await User.findOneAndUpdate(
        casFilter,
        {
          $set: {
            officialPlacement: nextOfficial,
            placementState: op.targetState
          },
          $inc: { __v: 1 }
        },
        { returnDocument: "after", runValidators: true }
      ).exec();

      if (!updated) {
        conflictSkippedCount += 1;
        continue;
      }

      modifiedCount += 1;
      await new StudentLifecycleLedger({
        eventId: `ledger-${crypto.randomBytes(12).toString("hex")}`,
        studentId: updated.id,
        studentUsername: updated.username,
        eventType: "legacy_verification",
        previousPlacement: null,
        newPlacement: {
          courseYear: nextOfficial.courseYear,
          semester: nextOfficial.semester,
          division: nextOfficial.division,
          academicYear: nextOfficial.academicYear,
          source: nextOfficial.source
        },
        previousStatus: User.getEffectiveAccountStatus(updated),
        newStatus: User.getEffectiveAccountStatus(updated),
        actorUsername,
        actorRole: "migration",
        eventAt: now,
        operationRef,
        reason: op.reason,
        metadata: {
          category: op.category,
          placementState: op.targetState
        }
      }).save();
      ledgerEventsWritten += 1;
    }

    log(`\n[APPLY COMPLETE] Modified: ${modifiedCount}, CAS skipped: ${conflictSkippedCount}, Ledger events: ${ledgerEventsWritten}.`);
    return {
      mode: "apply",
      applied: true,
      modifiedCount,
      conflictSkippedCount,
      ledgerEventsWritten,
      summary
    };
  } finally {
    if (openedOwnConnection) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  runOfficialPlacementBackfill()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[BACKFILL ERROR]", err.message);
      process.exit(1);
    });
}

module.exports = {
  isValidDynamicYearCode,
  classifyLegacyStudents,
  runOfficialPlacementBackfill
};
